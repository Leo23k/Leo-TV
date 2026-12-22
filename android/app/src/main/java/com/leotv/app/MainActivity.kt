package com.leotv.app

import android.annotation.SuppressLint
import android.app.Activity
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.view.Gravity
import android.view.KeyEvent
import android.view.SurfaceView
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.webkit.WebViewAssetLoader

private const val HOST = "appassets.androidplatform.net"
private const val PAGE = "https://$HOST/assets/www/index.html"
private const val MATCH = ViewGroup.LayoutParams.MATCH_PARENT

class MainActivity : Activity() {
    private var web: WebView? = null
    private lateinit var player: PlayerController
    private lateinit var http: HttpFetcher

    /** Trang đã có window.leoHost; trước đó phím để hệ thống xử lý (Back thoát được app). */
    private var ready = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)

        // Hình nằm dưới, giao diện web trong suốt nằm trên.
        val root = FrameLayout(this).apply { setBackgroundColor(Color.BLACK) }
        val video = FrameLayout(this)
        val surface = SurfaceView(this)
        video.addView(surface, FrameLayout.LayoutParams(MATCH, MATCH, Gravity.CENTER))
        root.addView(video, FrameLayout.LayoutParams(MATCH, MATCH))

        player = PlayerController(this, video, surface) { name, args -> callHost(name, *args) }
        http = HttpFetcher { id, status, url, body -> runOnUiThread { callHost("onHttp", id, status, url, body) } }

        val view = createWebView()
        web = view
        root.addView(view, FrameLayout.LayoutParams(MATCH, MATCH))
        setContentView(root)
        view.requestFocus()
        view.loadUrl(PAGE)
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun createWebView(): WebView {
        val assets = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()
        val view = WebView(this)
        view.setBackgroundColor(Color.TRANSPARENT)
        view.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
            useWideViewPort = true
            loadWithOverviewMode = true
            textZoom = 100 // cỡ chữ hệ thống không được làm vỡ bố cục
        }
        view.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(v: WebView, request: WebResourceRequest): WebResourceResponse? =
                assets.shouldInterceptRequest(request.url)

            // Không cho rời trang của app, nhờ vậy cầu nối chỉ lộ cho trang này.
            override fun shouldOverrideUrlLoading(v: WebView, request: WebResourceRequest): Boolean {
                val u = request.url
                return !(u.scheme == "https" && u.host == HOST && u.path?.startsWith("/assets/") == true)
            }

            override fun onPageFinished(v: WebView, url: String) = checkReady(v, 20)

            // Tiến trình vẽ chết (thường do thiếu bộ nhớ): dựng lại màn hình thay vì sập app.
            override fun onRenderProcessGone(v: WebView, detail: RenderProcessGoneDetail): Boolean {
                destroyWeb()
                player.close()
                recreate()
                return true
            }
        }
        view.addJavascriptInterface(NativeBridge(this, player, http), "LeoNative")
        return view
    }

    private fun checkReady(view: WebView, tries: Int) {
        if (view !== web) return
        view.evaluateJavascript("!!window.leoHost") { result ->
            if (result == "true") ready = true
            else if (tries > 0) view.postDelayed({ checkReady(view, tries - 1) }, 250)
        }
    }

    /** Gọi window.leoHost.<name>(...); chỉ dùng trên luồng chính. */
    private fun callHost(name: String, vararg args: Any) {
        web?.evaluateJavascript(hostScript(name, args), null)
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        val code = webKeyCode(event.keyCode)
        val down = event.action == KeyEvent.ACTION_DOWN
        if (code == null || !ready || (!down && event.action != KeyEvent.ACTION_UP)) {
            return super.dispatchKeyEvent(event)
        }
        callHost("onKey", code, down, down && event.repeatCount > 0)
        return true
    }

    override fun onStart() {
        super.onStart()
        player.foreground = true
        web?.onResume()
    }

    override fun onStop() {
        // Dừng ngay ở phía gốc; web nhận visibilitychange và tự mở lại khi quay về.
        player.foreground = false
        player.close()
        web?.onPause()
        super.onStop()
    }

    override fun onDestroy() {
        player.close()
        http.shutdown()
        destroyWeb()
        super.onDestroy()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (!hasFocus) return
        hideSystemBars()
        player.resume()
    }

    private fun destroyWeb() {
        val view = web ?: return
        web = null
        ready = false
        (view.parent as? ViewGroup)?.removeView(view)
        view.destroy()
    }

    private fun hideSystemBars() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.setDecorFitsSystemWindows(false)
            window.insetsController?.let {
                it.systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                it.hide(WindowInsets.Type.systemBars())
            }
        } else {
            @Suppress("DEPRECATION")
            window.decorView.systemUiVisibility = (View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                or View.SYSTEM_UI_FLAG_FULLSCREEN or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                or View.SYSTEM_UI_FLAG_LAYOUT_STABLE or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION)
        }
    }
}
