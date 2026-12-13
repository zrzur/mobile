package cc.zrzur.callservice

import android.app.Activity
import android.app.Application
import android.os.Bundle
import android.app.PictureInPictureParams
import android.content.pm.PackageManager
import android.os.Build
import android.util.Rational
import androidx.core.app.OnPictureInPictureModeChangedProvider
import androidx.core.app.PictureInPictureModeChangedInfo
import androidx.core.util.Consumer
import com.facebook.react.ReactApplication
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactContext
import com.facebook.react.bridge.UiThreadUtil
import com.facebook.react.jstasks.HeadlessJsTaskConfig
import com.facebook.react.jstasks.HeadlessJsTaskContext
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.lang.ref.WeakReference

/**
 * Keeps a voice call going while the app is in the background (Android).
 *
 * Two things stop a call there, and with it the gateway (the "whole app
 * disconnects" the owner saw on 2026-12-04):
 * - Android freezes and later kills a background app that runs no
 *   foreground service, and stops giving it the microphone: [CallService]
 *   runs for as long as the call, with its "in a call" notification;
 * - React Native stops every JS timer when the app leaves the screen
 *   (JavaTimerManager pauses on onHostPause), so the gateway's heartbeat and
 *   LiveKit's pings stop and both servers drop the connection. A running
 *   headless JS task keeps the timers going: one runs (KEEP_ALIVE_TASK, see
 *   src/voice/keepAlive.ts) from `start` until the call ends.
 */
class CallServiceModule : Module() {
  private var taskId: Int? = null

  // picture-in-picture for a screen share being watched (like a video app):
  // wanted while someone else shares in the call; the window keeps its shape
  private var pipWanted = false
  private var pipWidth = 16
  private var pipHeight = 9
  private var pipListening: WeakReference<Activity>? = null
  private val pipListener = Consumer<PictureInPictureModeChangedInfo> { info ->
    val activity = pipListening?.get()
    if (activity != null) {
      if (info.isInPictureInPictureMode) keepDrawing(activity) else if (!activity.hasWindowFocus()) stopDrawing(activity)
    }
    sendEvent("onPictureInPicture", mapOf("active" to info.isInPictureInPictureMode))
  }

  // Android pauses the activity while it is the small window, and React
  // Native stops drawing while its host is paused: the window would freeze on
  // the last frame of the full screen. While small, the host is resumed again
  // after each pause (as video apps do); it pauses when the window closes.
  private val pauseWatch = object : Application.ActivityLifecycleCallbacks {
    override fun onActivityPaused(activity: Activity) {
      if (activity === pipListening?.get() && inPip(activity)) keepDrawing(activity)
    }
    override fun onActivityCreated(activity: Activity, state: Bundle?) {}
    override fun onActivityStarted(activity: Activity) {}
    override fun onActivityResumed(activity: Activity) {}
    override fun onActivityStopped(activity: Activity) {}
    override fun onActivitySaveInstanceState(activity: Activity, state: Bundle) {}
    override fun onActivityDestroyed(activity: Activity) {}
  }

  override fun definition() = ModuleDefinition {
    Name("ZrzurCallService")

    Events("onLeave", "onPictureInPicture")

    /**
     * Picture-in-picture while a shared screen is watched: on (with the
     * video's shape) or off. Android 12+ enters it by itself when the app is
     * left; older versions on the user's leave (below). False where the phone
     * has no picture-in-picture.
     */
    Function("setPictureInPicture") { enabled: Boolean, width: Int, height: Int ->
      pipWanted = enabled
      if (width > 0 && height > 0) {
        pipWidth = width
        pipHeight = height
      }
      val activity = appContext.currentActivity ?: return@Function false
      if (!pipSupported(activity)) return@Function false
      listenForPip(activity)
      UiThreadUtil.runOnUiThread {
        try {
          activity.setPictureInPictureParams(pipParams(enabled))
        } catch (_: Exception) {}
      }
      true
    }

    /** Whether the app shows as the small window now */
    Function("isInPictureInPicture") {
      val activity = appContext.currentActivity ?: return@Function false
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.N && activity.isInPictureInPictureMode
    }

    // Android 8 to 11 have no auto-enter: the small window opens when the
    // user leaves the app (Home, Recents) while a share is watched
    OnUserLeavesActivity {
      if (!pipWanted || Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) return@OnUserLeavesActivity
      val activity = appContext.currentActivity ?: return@OnUserLeavesActivity
      if (!pipSupported(activity)) return@OnUserLeavesActivity
      try {
        activity.enterPictureInPictureMode(pipParams(true))
      } catch (_: Exception) {}
    }

    OnCreate { instance = this@CallServiceModule }

    OnDestroy {
      if (instance === this@CallServiceModule) instance = null
    }

    /** The call started (or its name changed): show the notification, keep the timers going */
    Function("start") { title: String, text: String, leave: String, group: String, since: Double ->
      val context = appContext.reactContext ?: return@Function false
      CallService.start(context, CallService.Texts(title, text, leave, group), since.toLong())
      (context as? ReactContext)?.let { keepTimers(it) }
      true
    }

    /** The call ended */
    Function("stop") {
      val context = appContext.reactContext ?: return@Function false
      CallService.stop(context)
      (context as? ReactContext)?.let { releaseTimers(it) }
      true
    }
  }

  private fun pipSupported(activity: Activity) =
    Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
      activity.packageManager.hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE)

  /** The small window's shape, kept inside what Android allows (1:2.39 to 2.39:1) */
  private fun pipParams(autoEnter: Boolean): PictureInPictureParams {
    val ratio = (pipWidth.toDouble() / pipHeight.toDouble()).coerceIn(1 / 2.39 + 0.01, 2.39 - 0.01)
    val builder = PictureInPictureParams.Builder().setAspectRatio(Rational((ratio * 1000).toInt(), 1000))
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      builder.setAutoEnterEnabled(autoEnter)
      builder.setSeamlessResizeEnabled(true)
    }
    return builder.build()
  }

  /** Tell JS when the small window opens and closes (once per activity) */
  private fun listenForPip(activity: Activity) {
    if (pipListening?.get() === activity) return
    val provider = activity as? OnPictureInPictureModeChangedProvider ?: return
    UiThreadUtil.runOnUiThread {
      provider.addOnPictureInPictureModeChangedListener(pipListener)
      activity.application.unregisterActivityLifecycleCallbacks(pauseWatch)
      activity.application.registerActivityLifecycleCallbacks(pauseWatch)
    }
    pipListening = WeakReference(activity)
  }

  private fun inPip(activity: Activity) =
    Build.VERSION.SDK_INT >= Build.VERSION_CODES.N && activity.isInPictureInPictureMode

  /** Resume React Native's host after the pause that comes with the small window */
  private fun keepDrawing(activity: Activity) {
    val host = (activity.application as? ReactApplication)?.reactHost ?: return
    UiThreadUtil.runOnUiThread {
      if (inPip(activity)) {
        try {
          host.onHostResume(activity)
        } catch (_: Exception) {}
      }
    }
  }

  /** The small window closed without the app coming back: pause as Android would */
  private fun stopDrawing(activity: Activity) {
    val host = (activity.application as? ReactApplication)?.reactHost ?: return
    UiThreadUtil.runOnUiThread {
      try {
        host.onHostPause(activity)
      } catch (_: Exception) {}
    }
  }

  private fun keepTimers(context: ReactContext) {
    UiThreadUtil.runOnUiThread {
      val tasks = HeadlessJsTaskContext.getInstance(context)
      val running = taskId
      if (running != null && tasks.isTaskRunning(running)) return@runOnUiThread
      taskId =
        try {
          // no timeout: it lasts as long as the call; allowed while the app is on screen
          tasks.startTask(HeadlessJsTaskConfig(KEEP_ALIVE_TASK, Arguments.createMap(), 0, true))
        } catch (_: Exception) {
          null
        }
    }
  }

  private fun releaseTimers(context: ReactContext) {
    val running = taskId ?: return
    taskId = null
    // finishing twice (the JS task also ends when the call does) is harmless
    HeadlessJsTaskContext.getInstance(context).finishTask(running)
  }

  /** "Disconnect" was pressed on the notification */
  internal fun leavePressed() {
    sendEvent("onLeave", emptyMap<String, Any>())
  }

  companion object {
    const val KEEP_ALIVE_TASK = "ZrzurCallKeepAlive"

    @Volatile internal var instance: CallServiceModule? = null
  }
}
