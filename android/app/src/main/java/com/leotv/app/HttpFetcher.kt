package com.leotv.app

import java.io.ByteArrayOutputStream
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.SocketTimeoutException
import java.net.URL
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledThreadPoolExecutor
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

private const val MAX_BODY = 8 * 1024 * 1024
private const val MAX_REDIRECTS = 8

/** Tải văn bản ở luồng nền, không vướng CORS. status 0 = không tới được máy chủ hoặc quá hạn. */
class HttpFetcher(private val done: (id: Int, status: Int, finalUrl: String, body: String) -> Unit) {
    private val pool = Executors.newFixedThreadPool(4)
    private val watchdog = ScheduledThreadPoolExecutor(1).apply { removeOnCancelPolicy = true }

    fun get(id: Int, url: String, timeoutMs: Int) {
        if (pool.isShutdown) return
        pool.execute { Request(id, url, if (timeoutMs > 0) timeoutMs else 20000).run() }
    }

    fun shutdown() {
        pool.shutdownNow()
        watchdog.shutdownNow()
    }

    /** timeout tính cho cả lượt tải, gồm chuyển hướng: có luồng video không bao giờ kết thúc. */
    private inner class Request(private val id: Int, url: String, timeout: Int) {
        private val answered = AtomicBoolean()
        private val deadline = System.nanoTime() + timeout * 1_000_000L
        @Volatile private var current = url
        @Volatile private var connection: HttpURLConnection? = null

        fun run() {
            val alarm = try {
                watchdog.schedule(::expire, remaining().toLong(), TimeUnit.MILLISECONDS)
            } catch (e: Exception) {
                return // app đang đóng
            }
            try {
                load()
            } catch (e: Exception) {
                answer(0, "")
            } finally {
                alarm.cancel(false)
            }
        }

        private fun expire() {
            answer(0, "")
            connection?.disconnect()
        }

        private fun answer(status: Int, body: String) {
            if (answered.compareAndSet(false, true)) done(id, status, current, body)
        }

        private fun remaining(): Int = ((deadline - System.nanoTime()) / 1_000_000L).toInt().coerceAtLeast(1)

        private fun checkTime() {
            if (answered.get() || System.nanoTime() > deadline) throw SocketTimeoutException()
        }

        private fun load() {
            // Tự theo chuyển hướng vì HttpURLConnection không nhảy giữa http và https.
            repeat(MAX_REDIRECTS) {
                checkTime()
                val address = URL(current)
                require(address.protocol == "http" || address.protocol == "https")
                val c = address.openConnection() as HttpURLConnection
                connection = c
                try {
                    c.instanceFollowRedirects = false
                    c.connectTimeout = remaining()
                    c.readTimeout = remaining()
                    val status = c.responseCode
                    val location = c.getHeaderField("Location")
                    if (status in 300..399 && location != null) {
                        current = URL(address, location).toString()
                    } else {
                        answer(status, if (status in 200..299) c.inputStream.use(::read) else "")
                        return
                    }
                } finally {
                    c.disconnect()
                }
            }
            answer(0, "")
        }

        /** Đọc tối đa MAX_BODY byte. */
        private fun read(input: InputStream): String {
            val out = ByteArrayOutputStream()
            val buffer = ByteArray(16 * 1024)
            while (out.size() < MAX_BODY) {
                checkTime()
                val n = input.read(buffer, 0, minOf(buffer.size, MAX_BODY - out.size()))
                if (n < 0) break
                out.write(buffer, 0, n)
            }
            checkTime()
            return out.toString("UTF-8")
        }
    }
}
