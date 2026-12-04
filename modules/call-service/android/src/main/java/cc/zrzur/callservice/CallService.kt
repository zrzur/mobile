package cc.zrzur.callservice

import android.Manifest
import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat

/**
 * The "in a call" foreground service: while it runs, Android keeps the app
 * alive and lets it use the microphone from the background (Discord shows
 * the same ongoing notification). Tapping the notification opens the app;
 * "Disconnect" leaves the call.
 */
class CallService : Service() {
  private var wakeLock: PowerManager.WakeLock? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == ACTION_LEAVE) {
      CallServiceModule.instance?.leavePressed()
      return START_NOT_STICKY
    }
    val texts = Texts(
      intent?.getStringExtra(EXTRA_TITLE) ?: "",
      intent?.getStringExtra(EXTRA_TEXT) ?: "",
      intent?.getStringExtra(EXTRA_LEAVE) ?: "",
      intent?.getStringExtra(EXTRA_GROUP) ?: "",
    )
    val since = intent?.getLongExtra(EXTRA_SINCE, 0L) ?: 0L
    try {
      ServiceCompat.startForeground(this, NOTIFICATION_ID, notification(texts, since), serviceType())
    } catch (_: Exception) {
      // Android refused the service (started from the background): the call
      // still runs while the app is on screen
      stopSelf()
      return START_NOT_STICKY
    }
    holdWakeLock()
    // the process died: the call is gone with it, do not come back on our own
    return START_NOT_STICKY
  }

  override fun onTaskRemoved(rootIntent: Intent?) {
    // swiped away from the recent apps: the call ends with the app
    CallServiceModule.instance?.leavePressed()
    stopSelf()
  }

  override fun onDestroy() {
    wakeLock?.let { if (it.isHeld) it.release() }
    wakeLock = null
    super.onDestroy()
  }

  /** Microphone when the app may use it (Android 14 refuses the type without the permission), else playback only */
  private fun serviceType(): Int {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return 0
    val mic = ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
    return if (mic) {
      ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE or ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
    } else {
      ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
    }
  }

  /** Keeps the CPU awake with the screen off, so the call's audio and pings go on */
  @SuppressLint("WakelockTimeout")
  private fun holdWakeLock() {
    if (wakeLock?.isHeld == true) return
    val power = getSystemService(Context.POWER_SERVICE) as PowerManager
    wakeLock = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "zrzur:call").apply {
      setReferenceCounted(false)
      acquire()
    }
  }

  private fun notification(texts: Texts, since: Long): Notification {
    val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      // low importance: always shown, never makes a sound (creating it again renames it to the app's language)
      manager.createNotificationChannel(NotificationChannel(CHANNEL_ID, texts.group.ifEmpty { "Voice" }, NotificationManager.IMPORTANCE_LOW))
    }
    val immutable = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) PendingIntent.FLAG_IMMUTABLE else 0
    val open = packageManager.getLaunchIntentForPackage(packageName)?.let {
      it.flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
      PendingIntent.getActivity(this, 0, it, PendingIntent.FLAG_UPDATE_CURRENT or immutable)
    }
    val hangUp = PendingIntent.getService(
      this,
      1,
      Intent(this, CallService::class.java).setAction(ACTION_LEAVE),
      PendingIntent.FLAG_UPDATE_CURRENT or immutable,
    )
    // the launcher icon is a full-colour picture, which the status bar shows as a blank circle
    val icon = R.drawable.zrzur_call_notification
    return NotificationCompat.Builder(this, CHANNEL_ID)
      .setSmallIcon(icon)
      .setContentTitle(texts.title)
      .setContentText(texts.text)
      .setContentIntent(open)
      .setOngoing(true)
      .setSilent(true)
      // the call's time, counting up from when it was joined
      .setWhen(if (since > 0) since else System.currentTimeMillis())
      .setShowWhen(true)
      .setUsesChronometer(true)
      .setCategory(NotificationCompat.CATEGORY_CALL)
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
      .addAction(0, texts.leave, hangUp)
      .build()
  }

  /** The notification's words, in the app's language (from JS) */
  data class Texts(val title: String, val text: String, val leave: String, val group: String)

  companion object {
    private const val CHANNEL_ID = "voice-call"
    private const val NOTIFICATION_ID = 7201
    private const val ACTION_LEAVE = "cc.zrzur.callservice.LEAVE"
    private const val EXTRA_TITLE = "title"
    private const val EXTRA_TEXT = "text"
    private const val EXTRA_LEAVE = "leave"
    private const val EXTRA_GROUP = "group"
    private const val EXTRA_SINCE = "since"

    fun start(context: Context, texts: Texts, since: Long) {
      val intent = Intent(context, CallService::class.java)
        .putExtra(EXTRA_TITLE, texts.title)
        .putExtra(EXTRA_TEXT, texts.text)
        .putExtra(EXTRA_LEAVE, texts.leave)
        .putExtra(EXTRA_GROUP, texts.group)
        .putExtra(EXTRA_SINCE, since)
      try {
        ContextCompat.startForegroundService(context, intent)
      } catch (_: Exception) {
        // not allowed from the background (Android 12+): nothing to keep yet
      }
    }

    fun stop(context: Context) {
      context.stopService(Intent(context, CallService::class.java))
    }
  }
}
