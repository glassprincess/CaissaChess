package com.fisher.chess

import android.app.Activity
import android.content.Intent
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.webkit.JavascriptInterface
import android.webkit.WebView
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URI
import java.security.MessageDigest
import java.util.concurrent.Executors

class AppUpdate(private val activity: Activity, private val webView: WebView) {
    private val worker = Executors.newSingleThreadExecutor()
    private val apk = File(activity.cacheDir, "caissa-update.apk")
    private val preferences = activity.getSharedPreferences("caissa-updates", Activity.MODE_PRIVATE)
    init {
        if (preferences.getString("downloadedVersion", null) == BuildConfig.VERSION_NAME) {
            apk.delete()
            preferences.edit().remove("downloadedVersion").apply()
        }
    }
    private var readyUrl: String? = null
    private var active = false
    private var foreground = false
    private var waitingForPermission = false
    private var ready = false
    @Volatile private var closed = false

    @JavascriptInterface
    fun install(url: String, digest: String) {
        activity.runOnUiThread {
            if (closed || active) return@runOnUiThread
            val match = RELEASE.matchEntire(url)
            val abi = Build.SUPPORTED_ABIS.firstOrNull { it == "arm64-v8a" || it == "armeabi-v7a" }
            if (match == null || match.groupValues[3] != abi ||
                match.groupValues[1] != match.groupValues[2] ||
                !DIGEST.matches(digest)) {
                state("error")
                return@runOnUiThread
            }
            active = true
            state("downloading", 0)
            worker.execute {
                try {
                    if (url != readyUrl || !apk.isFile || sha256(apk) != digest) download(url, digest)
                    verifyPackage(match.groupValues[1])
                    preferences.edit().putString("downloadedVersion", match.groupValues[1]).commit()
                    readyUrl = url
                    activity.runOnUiThread {
                        if (!closed) {
                            ready = true
                            launchWhenReady()
                        }
                    }
                } catch (_: Exception) {
                    apk.delete()
                    readyUrl = null
                    activity.runOnUiThread {
                        active = false
                        state("error")
                    }
                }
            }
        }
    }

    private fun download(url: String, digest: String) {
        val temp = File.createTempFile("update-", ".part", activity.cacheDir)
        try {
            var next = URI(url)
            val deadline = android.os.SystemClock.elapsedRealtime() + 10 * 60_000
            repeat(5) {
                val connection = next.toURL().openConnection() as HttpURLConnection
                connection.instanceFollowRedirects = false
                connection.connectTimeout = 15_000
                connection.readTimeout = 25_000
                try {
                    val status = connection.responseCode
                    if (status in setOf(301, 302, 303, 307, 308)) {
                        next = next.resolve(connection.getHeaderField("Location") ?: error("No redirect"))
                        check(next.scheme == "https" && next.userInfo == null &&
                            next.port in listOf(-1, 443) && next.host in ASSET_HOSTS)
                        return@repeat
                    }
                    check(status == 200)
                    val size = connection.getHeaderField("Content-Length")?.toLongOrNull() ?: -1
                    check(size <= MAX_BYTES)
                    val checksum = MessageDigest.getInstance("SHA-256")
                    connection.inputStream.use { input ->
                        temp.outputStream().use { output ->
                            val buffer = ByteArray(64 * 1024)
                            var downloaded = 0L
                            var lastPercent = -5
                            while (true) {
                                check(!closed && !Thread.currentThread().isInterrupted && android.os.SystemClock.elapsedRealtime() < deadline)
                                val count = input.read(buffer)
                                if (count < 0) break
                                downloaded += count
                                check(downloaded <= MAX_BYTES)
                                checksum.update(buffer, 0, count)
                                output.write(buffer, 0, count)
                                if (size > 0) {
                                    val percent = (100 * downloaded / size).toInt().coerceAtMost(99)
                                    if (percent >= lastPercent + 5) {
                                        lastPercent = percent
                                        activity.runOnUiThread { state("downloading", percent) }
                                    }
                                }
                            }
                            check(size < 0 || size == downloaded)
                        }
                    }
                    check(hex(checksum.digest()) == digest)
                    apk.delete()
                    check(temp.renameTo(apk))
                    return
                } finally {
                    connection.disconnect()
                }
            }
            error("Too many redirects")
        } finally {
            temp.delete()
        }
    }

    @Suppress("DEPRECATION")
    private fun verifyPackage(version: String) {
        val flags = if (Build.VERSION.SDK_INT >= 28) PackageManager.GET_SIGNING_CERTIFICATES else PackageManager.GET_SIGNATURES
        val pm = activity.packageManager
        val installed = pm.getPackageInfo(activity.packageName, flags)
        val candidate = pm.getPackageArchiveInfo(apk.absolutePath, flags) ?: error("Invalid APK")
        fun signatures(pkg: PackageInfo) =
            (if (Build.VERSION.SDK_INT >= 28) pkg.signingInfo?.apkContentsSigners else pkg.signatures)?.toSet().orEmpty()
        fun code(pkg: PackageInfo) = if (Build.VERSION.SDK_INT >= 28) pkg.longVersionCode else pkg.versionCode.toLong()
        val expected = signatures(installed)
        check(candidate.packageName == installed.packageName && candidate.versionName == version &&
            code(candidate) > code(installed) && expected.isNotEmpty() && signatures(candidate) == expected)
    }

    @Suppress("DEPRECATION")
    private fun launchWhenReady() {
        if (!foreground || !ready || waitingForPermission || closed) return
        try {
            if (Build.VERSION.SDK_INT >= 26 && !activity.packageManager.canRequestPackageInstalls()) {
                waitingForPermission = true
                state("permission")
                activity.startActivityForResult(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:${activity.packageName}")), PERMISSION)
                return
            }
            ready = false
            state("installing")
            val uri = Uri.parse("content://${activity.packageName}.update/package.apk")
            activity.startActivityForResult(Intent(Intent.ACTION_INSTALL_PACKAGE, uri)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                .putExtra(Intent.EXTRA_RETURN_RESULT, true), INSTALL)
        } catch (_: Exception) {
            ready = false
            waitingForPermission = false
            active = false
            state("error")
        }
    }

    fun onResume() { foreground = true; launchWhenReady() }
    fun onPause() { foreground = false }
    fun onResult(code: Int, result: Int) {
        when (code) {
            PERMISSION -> {
                waitingForPermission = false
                if (Build.VERSION.SDK_INT >= 26 && activity.packageManager.canRequestPackageInstalls()) launchWhenReady()
                else { ready = false; active = false; state("permissionDenied") }
            }
            INSTALL -> {
                active = false
                if (result == Activity.RESULT_OK) {
                    activity.packageManager.getLaunchIntentForPackage(activity.packageName)?.let {
                        runCatching { activity.startActivity(it) }
                    }
                    state("installed")
                } else state("cancelled")
            }
        }
    }

    fun close() { closed = true; worker.shutdownNow() }

    private fun state(name: String, percent: Int = 0) {
        if (!closed) webView.evaluateJavascript("window.CaissaUpdateStatus && window.CaissaUpdateStatus(${JSONObject.quote(name)},$percent)", null)
    }

    private fun sha256(file: File): String {
        val checksum = MessageDigest.getInstance("SHA-256")
        file.inputStream().use { input ->
            val buffer = ByteArray(64 * 1024)
            while (true) {
                val count = input.read(buffer)
                if (count < 0) break
                checksum.update(buffer, 0, count)
            }
        }
        return hex(checksum.digest())
    }

    private fun hex(bytes: ByteArray) = bytes.joinToString("") { "%02x".format(it) }

    companion object {
        private const val PERMISSION = 1541
        private const val INSTALL = 1542
        private const val MAX_BYTES = 160L * 1024 * 1024
        private val RELEASE = Regex("https://github\\.com/glassprincess/CaissaChess/releases/download/v([0-9.]+)/Caissa-([0-9.]+)-(arm64-v8a|armeabi-v7a)-debug\\.apk")
        private val DIGEST = Regex("[0-9a-f]{64}")
        private val ASSET_HOSTS = setOf("github.com", "release-assets.githubusercontent.com", "objects.githubusercontent.com")
    }
}
