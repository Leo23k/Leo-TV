package com.leotv.app

import android.content.Context
import android.net.Uri
import android.os.SystemClock
import android.view.SurfaceView
import android.view.View
import android.view.ViewGroup
import androidx.annotation.OptIn
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.VideoSize
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.exoplayer.DefaultRenderersFactory
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.exoplayer.upstream.DefaultBandwidthMeter

/** Băng thông giả định lúc mở: rất cao để vào thẳng mức nét nhất, sau đó tự hạ nếu mạng không kham. */
private const val EAGER_BITRATE = 200_000_000L
private const val GENTLE_BITRATE = 2_500_000L
private const val BEHIND_WINDOW_GAP = 30_000L

/** Một ExoPlayer cho mỗi luồng. Mọi hàm chỉ được gọi trên luồng chính. */
@OptIn(UnstableApi::class)
class PlayerController(
    private val context: Context,
    private val frame: ViewGroup,
    private val surface: SurfaceView,
    private val emit: (name: String, args: Array<out Any>) -> Unit,
) {
    var foreground = false
    private var player: ExoPlayer? = null
    private var aspect = 0f

    init {
        frame.addOnLayoutChangeListener { _, _, _, _, _, _, _, _, _ -> frame.post(::fit) }
    }

    fun open(token: Int, url: String, userAgent: String, gentle: Boolean) {
        release()
        if (!foreground) return
        surface.visibility = View.VISIBLE

        val source = DefaultHttpDataSource.Factory()
            .setAllowCrossProtocolRedirects(true)
            .setUserAgent(userAgent.ifEmpty { null })
        val next = ExoPlayer.Builder(context)
            .setRenderersFactory(DefaultRenderersFactory(context).setEnableDecoderFallback(true))
            .setMediaSourceFactory(DefaultMediaSourceFactory(context).setDataSourceFactory(source))
            .setBandwidthMeter(
                DefaultBandwidthMeter.Builder(context)
                    .setInitialBitrateEstimate(if (gentle) GENTLE_BITRATE else EAGER_BITRATE)
                    .build(),
            )
            .build()
        player = next
        next.setAudioAttributes(
            AudioAttributes.Builder()
                .setUsage(C.USAGE_MEDIA)
                .setContentType(C.AUDIO_CONTENT_TYPE_MOVIE)
                .build(),
            true,
        )
        next.addListener(Events(next, token))
        next.setVideoSurfaceView(surface)
        next.setMediaItem(mediaItem(url))
        next.playWhenReady = true
        next.prepare()
    }

    fun close() {
        release()
        surface.visibility = View.INVISIBLE // bỏ khung hình cuối còn đọng lại
    }

    /** Mất quyền âm thanh hẳn thì ExoPlayer tạm dừng; phát tiếp khi app được chọn lại. */
    fun resume() {
        player?.play()
    }

    private fun release() {
        val old = player ?: return
        player = null
        old.release()
    }

    /** Nhiều địa chỉ HLS không có đuôi .m3u8 (chuyển hướng), nên mặc định coi là HLS. */
    private fun mediaItem(url: String): MediaItem {
        val uri = Uri.parse(url)
        val path = uri.path.orEmpty().lowercase()
        val type = when {
            path.endsWith(".mpd") -> MimeTypes.APPLICATION_MPD
            path.endsWith(".mp4") || path.endsWith(".ts") -> null
            else -> MimeTypes.APPLICATION_M3U8
        }
        return MediaItem.Builder().setUri(uri).setMimeType(type).build()
    }

    /** Thu khung hình cho vừa màn hình, giữ tỉ lệ (viền đen). */
    private fun fit() {
        val w = frame.width
        val h = frame.height
        if (aspect <= 0f || w == 0 || h == 0) return
        val wide = w > h * aspect
        val width = if (wide) Math.round(h * aspect) else w
        val height = if (wide) h else Math.round(w / aspect)
        val params = surface.layoutParams
        if (params.width == width && params.height == height) return
        params.width = width
        params.height = height
        surface.layoutParams = params
    }

    private inner class Events(private val owner: ExoPlayer, private val token: Int) : Player.Listener {
        private var shown = false
        private var buffering = false
        private var height = -1
        private var recoveredAt = -BEHIND_WINDOW_GAP

        /** Bỏ sự kiện của trình phát đã bị thay. */
        private val stale get() = owner !== player

        private fun send(name: String, vararg args: Any) {
            if (!stale) emit(name, args)
        }

        private fun playing(h: Int) {
            if (shown && h == height) return
            shown = true
            height = h
            send("onPlaying", token, h)
        }

        override fun onRenderedFirstFrame() {
            if (!stale) playing(owner.videoSize.height)
        }

        override fun onVideoSizeChanged(videoSize: VideoSize) {
            if (stale || videoSize.width == 0 || videoSize.height == 0) return
            aspect = videoSize.width * videoSize.pixelWidthHeightRatio / videoSize.height
            fit()
            if (shown) playing(videoSize.height)
        }

        override fun onPlaybackStateChanged(state: Int) {
            if (stale) return
            when (state) {
                Player.STATE_BUFFERING -> if (shown && !buffering) {
                    buffering = true
                    send("onBuffering", token, true)
                }
                Player.STATE_READY -> {
                    ready()
                    if (buffering) {
                        buffering = false
                        send("onBuffering", token, false)
                    }
                }
                Player.STATE_ENDED -> send("onError", token, "ended")
                else -> Unit
            }
        }

        /** Luồng chỉ có tiếng không bao giờ có khung hình, nên báo đang phát khi đã sẵn sàng. */
        private fun ready() {
            val tracks = owner.currentTracks
            if (!tracks.containsType(C.TRACK_TYPE_VIDEO)) {
                surface.visibility = View.INVISIBLE
                playing(0)
            } else if (!tracks.isTypeSupported(C.TRACK_TYPE_VIDEO)) {
                // Có hình nhưng máy không giải mã được: để web thử luồng khác.
                send("onError", token, "video-unsupported")
            }
        }

        override fun onPlayerError(error: PlaybackException) {
            if (stale) return
            val now = SystemClock.elapsedRealtime()
            if (error.errorCode == PlaybackException.ERROR_CODE_BEHIND_LIVE_WINDOW &&
                now - recoveredAt > BEHIND_WINDOW_GAP
            ) {
                recoveredAt = now
                owner.seekToDefaultPosition()
                owner.prepare()
                return
            }
            send("onError", token, error.errorCodeName)
        }
    }
}
