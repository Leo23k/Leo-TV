# Trang web gọi các hàm này theo tên.
-keepclassmembers class com.leotv.app.** {
    @android.webkit.JavascriptInterface <methods>;
}
-keepattributes JavascriptInterface
