package com.fisher.chess

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import java.io.File
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

class ReviewService : Service() {
    private val worker = Executors.newSingleThreadExecutor()
    private val main = Handler(Looper.getMainLooper())
    @Volatile private var canceled = false
    private var running = false
    private var batchId: String? = null
    @Volatile private var succeeded = false
    @Volatile private var failure = "Analysis stopped"
    private var engine: StockfishProcess? = null
    private var wakeLock: PowerManager.WakeLock? = null
    private val timeout = Runnable { cancel("Analysis exceeded the 2-hour limit") }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        ReviewStore.initialize(this)
        if (Build.VERSION.SDK_INT >= 26) {
            getSystemService(NotificationManager::class.java).createNotificationChannel(
                NotificationChannel(CHANNEL, if (english()) "Chess analysis" else "Разбор партий", NotificationManager.IMPORTANCE_LOW))
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_CANCEL) {
            if (intent.getStringExtra("id") == ReviewStore.liveId) cancel("Analysis canceled")
            if (!running) stopSelf()
            return START_NOT_STICKY
        }
        if (running) return START_NOT_STICKY
        if (ReviewStore.liveId == null) { stopSelf(); return START_NOT_STICKY }
        batchId = ReviewStore.liveId
        try {
            val notification = notification(0, ReviewStore.state().optInt("total"))
            if (Build.VERSION.SDK_INT >= 34) startForeground(NOTIFICATION, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
            else startForeground(NOTIFICATION, notification)
            val power = getSystemService(POWER_SERVICE) as PowerManager
            wakeLock = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Caissa:review").apply {
                setReferenceCounted(false)
                acquire(TimeUnit.HOURS.toMillis(2))
            }
            main.postDelayed(timeout, TimeUnit.HOURS.toMillis(2))
            running = true
            worker.execute { runBatch() }
        } catch (e: Exception) {
            failure = e.message ?: "Unable to start background analysis"
            release()
            stopSelf()
        }
        return START_NOT_STICKY
    }

    private fun runBatch() {
        val binary = File(applicationInfo.nativeLibraryDir, "libstockfish.so").absolutePath
        val process = StockfishProcess(binary)
        engine = process
        try {
            val request = ReviewStore.request()
            val settings = deviceSettings(this, request.optInt("threads"), request.optInt("hash"))
            val threads = minOf(settings.threads, (Runtime.getRuntime().availableProcessors() - 1).coerceAtLeast(1))
            val queries = request.getJSONArray("queries")
            var lastNotification = 0L
            for (i in 0 until queries.length()) {
                if (canceled) break
                val q = queries.getJSONObject(i)
                val result = process.searchBlocking(q.getString("fen"), q.optInt("multipv", 1),
                    q.optInt("depth"), q.optInt("movetime"), q.optInt("skill", -1),
                    q.optInt("elo").takeIf { it > 0 }, threads, settings.hash)
                if (canceled) break
                check(result != null) { "Engine did not answer at position ${i + 1}" }
                ReviewStore.append(request.getString("id"), i, result.toJson(q.optString("id", i.toString())))
                val now = android.os.SystemClock.elapsedRealtime()
                if (now - lastNotification >= 500 || i + 1 == queries.length()) {
                    getSystemService(NotificationManager::class.java).notify(NOTIFICATION, notification(i + 1, queries.length()))
                    lastNotification = now
                }
            }
            if (!canceled) succeeded = true
        } catch (e: Exception) {
            if (!canceled) failure = e.message ?: "Analysis failed"
        } finally {
            process.shutdown()
            engine = null
            main.post { release(); stopSelf() }
        }
    }

    private fun cancel(reason: String) {
        canceled = true
        failure = reason
        engine?.shutdown()
        release()
        stopSelf()
    }

    private fun release() {
        main.removeCallbacks(timeout)
        wakeLock?.let { if (it.isHeld) it.release() }
        wakeLock = null
        stopForeground(STOP_FOREGROUND_REMOVE)
    }

    override fun onDestroy() {
        canceled = true
        engine?.shutdown()
        worker.shutdownNow()
        release()
        super.onDestroy()
        batchId?.let { ReviewStore.finish(succeeded, if (succeeded) null else failure, it) }
    }

    override fun onTimeout(startId: Int, fgsType: Int) { cancel("Android stopped background analysis") }

    private fun notification(completed: Int, total: Int): Notification {
        val en = english()
        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val cancel = PendingIntent.getService(this, 1, Intent(this, ReviewService::class.java)
            .setAction(ACTION_CANCEL).putExtra("id", ReviewStore.liveId), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val builder = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, CHANNEL) else Notification.Builder(this)
        return builder.setSmallIcon(R.drawable.ic_launcher_foreground).setContentTitle(if (en) "Caissa · Analysis" else "Caissa · Разбор")
            .setContentText("$completed / $total · " + if (en) "Analysis continues in the background" else "Разбор продолжается в фоне")
            .setContentIntent(open).setOngoing(true).setOnlyAlertOnce(true)
            .setProgress(total, completed, false)
            .addAction(Notification.Action.Builder(null, if (en) "Cancel" else "Отменить", cancel).build()).build()
    }

    private fun english() = getSharedPreferences("caissa", MODE_PRIVATE).getString("language", "ru") == "en"

    companion object {
        private const val CHANNEL = "chess-analysis"
        private const val NOTIFICATION = 153
        const val ACTION_CANCEL = "com.fisher.chess.CANCEL_REVIEW"
    }
}
