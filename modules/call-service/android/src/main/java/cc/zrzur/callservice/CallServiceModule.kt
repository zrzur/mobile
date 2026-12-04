package cc.zrzur.callservice

import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactContext
import com.facebook.react.bridge.UiThreadUtil
import com.facebook.react.jstasks.HeadlessJsTaskConfig
import com.facebook.react.jstasks.HeadlessJsTaskContext
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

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

  override fun definition() = ModuleDefinition {
    Name("ZrzurCallService")

    Events("onLeave")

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
