package com.fisher.chess

import android.os.Handler
import android.os.Looper
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.app.Activity
import android.view.View
import android.webkit.WebView
import org.json.JSONObject

class EngineBridge(
    private val webView: WebView,
    private val engine: StockfishProcess,
    private val files: PgnFiles
) {
    private val main = Handler(Looper.getMainLooper())
    private var foreground = true
    private val reviewListener: () -> Unit = { main.post { if (foreground) drainReview() } }

    init {
        ReviewStore.initialize(webView.context.applicationContext)
        ReviewStore.listener = reviewListener
    }

    @android.webkit.JavascriptInterface
    fun request(json: String) {
        val o = try { JSONObject(json) } catch (e: Exception) { return }
        val id = o.optString("id")
        val fen = o.optString("fen", START_FEN)
        val multipv = o.optInt("multipv", 1)
        val depth = o.optInt("depth", 0)
        val movetime = o.optInt("movetime", 0)
        val skill = o.optInt("skill", -1)
        val elo = if (o.has("elo") && !o.isNull("elo")) o.optInt("elo", 0).takeIf { it > 0 } else null
        val settings = deviceSettings(webView.context, o.optInt("threads", 1), o.optInt("hash", 64))
        val threads = if (ReviewStore.liveId != null) 1 else settings.threads
        engine.search(fen, multipv, depth, movetime, skill, elo, threads, settings.hash) { result ->
            val payload = if (result != null) {
                result.toJson(id)
            } else {
                JSONObject().apply {
                    put("ok", false)
                    put("id", id)
                    put("error", "Движок не ответил")
                }
            }
            main.post {
                val js = "window.Engine.onResult(" + JSONObject.quote(id) + "," +
                    JSONObject.quote(payload.toString()) + ")"
                webView.evaluateJavascript(js, null)
            }
        }
    }

    @android.webkit.JavascriptInterface
    fun stop() {
        engine.stop()
    }

    @android.webkit.JavascriptInterface
    fun monotonicNow(): Double = android.os.SystemClock.elapsedRealtime().toDouble()

    @android.webkit.JavascriptInterface
    fun deviceInfo(): String = deviceSettings(webView.context).let {
        JSONObject().put("threads", it.threads).put("hash", it.hash)
            .put("maxThreads", it.maxThreads).put("maxHash", it.maxHash).toString()
    }

    @android.webkit.JavascriptInterface
    fun reviewBatch(json: String) {
        var id = ""
        try {
            require(json.length <= 8 * 1024 * 1024) { "Batch is too large" }
            val request = JSONObject(json)
            id = request.getString("id")
            ReviewStore.prepare(request)
            main.post {
                try {
                    check(foreground) { "Open Caissa to start analysis" }
                    val activity = webView.context as? Activity
                    if (Build.VERSION.SDK_INT >= 33 && activity != null &&
                        activity.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                        activity.requestPermissions(arrayOf(android.Manifest.permission.POST_NOTIFICATIONS), 153)
                    }
                    val intent = Intent(webView.context, ReviewService::class.java)
                    if (Build.VERSION.SDK_INT >= 26) webView.context.startForegroundService(intent)
                    else webView.context.startService(intent)
                } catch (e: Exception) { ReviewStore.finish(false, e.message ?: "Unable to start analysis") }
            }
        } catch (e: Exception) {
            val payload = JSONObject().put("id", id).put("ok", false).put("results", org.json.JSONArray())
                .put("error", e.message ?: "Invalid batch")
            main.post { publish("onBatchResult", id, payload) }
        }
    }

    @android.webkit.JavascriptInterface
    fun cancelReview(id: String) {
        if (ReviewStore.liveId != id) return
        main.post {
            webView.context.startService(Intent(webView.context, ReviewService::class.java)
                .setAction(ReviewService.ACTION_CANCEL).putExtra("id", id))
        }
    }

    @android.webkit.JavascriptInterface
    fun reviewState(): String = ReviewStore.state().toString()

    @android.webkit.JavascriptInterface
    fun acknowledgeReview(id: String) = ReviewStore.acknowledge(id)

    @android.webkit.JavascriptInterface
    fun drainReview() {
        main.post {
            val state = ReviewStore.state()
            val id = state.optString("id")
            if (id.isEmpty()) return@post
            publish("onBatchProgress", id, state)
            ReviewStore.result()?.let { publish("onBatchResult", id, it) }
        }
    }

    private fun publish(callback: String, id: String, payload: JSONObject) {
        webView.evaluateJavascript("window.Engine&&window.Engine.$callback&&window.Engine.$callback(" +
            JSONObject.quote(id) + "," + JSONObject.quote(payload.toString()) + ")", null)
    }

    fun onResume() { foreground = true; drainReview() }
    fun onPause() { foreground = false }

    @android.webkit.JavascriptInterface
    @Suppress("DEPRECATION")
    fun vibrate(event: String) {
        val pattern = when (event) {
            "check" -> longArrayOf(0, 90)
            "mate" -> longArrayOf(0, 72, 155, 72)
            else -> return
        }
        main.post {
            val vibrator = webView.context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
            if (vibrator?.hasVibrator() == true) {
                if (event == "mate") vibrator.cancel()
                if (Build.VERSION.SDK_INT >= 26) {
                    vibrator.vibrate(VibrationEffect.createWaveform(pattern, -1))
                } else {
                    vibrator.vibrate(pattern, -1)
                }
            }
        }
    }

    @android.webkit.JavascriptInterface
    fun getAbi(): String = Build.SUPPORTED_ABIS.firstOrNull { it == "arm64-v8a" || it == "armeabi-v7a" } ?: ""

    @android.webkit.JavascriptInterface
    fun setLanguage(language: String) {
        files.language = if (language == "en") "en" else "ru"
        webView.context.getSharedPreferences("caissa", Context.MODE_PRIVATE).edit().putString("language", files.language).apply()
    }

    @android.webkit.JavascriptInterface
    @Suppress("DEPRECATION")
    fun setTheme(name: String) {
        val background = when (name) {
            "gruvbox" -> 0xFF282828.toInt()
            "catppuccin" -> 0xFF1E1E2E.toInt()
            else -> 0xFF302E2B.toInt()
        }
        main.post {
            webView.setBackgroundColor(background)
            (webView.parent as? View)?.setBackgroundColor(background)
            (webView.context as? Activity)?.window?.let { window ->
                window.statusBarColor = background
                window.navigationBarColor = background
                window.decorView.setBackgroundColor(background)
            }
        }
    }

    @android.webkit.JavascriptInterface
    fun pastePgn() {
        main.post { files.paste() }
    }

    @android.webkit.JavascriptInterface
    fun pickPgn() {
        main.post { files.pick() }
    }

    @android.webkit.JavascriptInterface
    fun savePgn(name: String, text: String) {
        main.post { files.save(name, text) }
    }

    fun shutdown() {
        if (ReviewStore.listener === reviewListener) ReviewStore.listener = null
        engine.shutdown()
    }

    companion object {
        const val START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
    }
}
