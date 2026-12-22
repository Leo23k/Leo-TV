package com.leotv.app

import android.app.Activity
import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.webkit.JavascriptInterface
import org.json.JSONObject

/** window.LeoNative. Các hàm chạy trên luồng riêng của WebView nên chuyển việc về luồng chính. */
class NativeBridge(
    private val activity: Activity,
    private val player: PlayerController,
    private val http: HttpFetcher,
) {
    @JavascriptInterface
    fun open(token: Int, url: String, userAgent: String, gentle: Boolean) {
        activity.runOnUiThread { player.open(token, url, userAgent, gentle) }
    }

    @JavascriptInterface
    fun close() {
        activity.runOnUiThread { player.close() }
    }

    @JavascriptInterface
    fun isOnline(): Boolean {
        val manager = activity.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        val network = manager.activeNetwork ?: return false
        return manager.getNetworkCapabilities(network)
            ?.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) == true
    }

    @JavascriptInterface
    fun httpGet(id: Int, url: String, timeoutMs: Int) {
        http.get(id, url, timeoutMs)
    }

    @JavascriptInterface
    fun exit() {
        activity.runOnUiThread { activity.finish() }
    }
}

/** Câu lệnh gọi window.leoHost, chuỗi được mã hoá JSON. */
fun hostScript(name: String, args: Array<out Any>): String {
    val list = args.joinToString(",") { if (it is String) JSONObject.quote(it) else it.toString() }
    return "window.leoHost&&window.leoHost.$name($list)"
}
