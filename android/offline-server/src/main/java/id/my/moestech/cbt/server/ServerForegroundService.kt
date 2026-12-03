package id.my.moestech.cbt.server

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.wifi.WifiManager
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.io.File

class ServerForegroundService : Service() {

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var wakeLock: PowerManager.WakeLock? = null
    private var wifiLock: WifiManager.WifiLock? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        ensureNotificationChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                stopEmbeddedServerAndService()
                return START_NOT_STICKY
            }
            else -> {
                startForegroundWithNotification("Memulai server Moes CBT Offline...")
                startEmbeddedServerAsync()
                return START_STICKY
            }
        }
    }

    private fun startEmbeddedServerAsync() {
        serviceScope.launch {
            acquireLocks()

            val dataDir = File(filesDir, "moes-cbt-data").apply { mkdirs() }
            val networkEndpoints = NetworkHelper.getLocalIpv4Endpoints()
            val primaryIp = networkEndpoints.firstOrNull()?.ip.orEmpty()

            val rawResult = runCatching {
                RustServerBridge.nativeStart(
                    host = "0.0.0.0",
                    port = 8080,
                    dataDir = dataDir.absolutePath,
                    lanIp = primaryIp
                )
            }.getOrElse { err ->
                """{"ok":false,"error":"${err.message ?: "Native bridge error"}"}"""
            }

            val parsed = runCatching { JSONObject(rawResult) }.getOrNull()
            val ok = parsed?.optBoolean("ok", false) == true
            if (!ok) {
                val errMsg = parsed?.optString("error").orEmpty().ifBlank { "Gagal memulai server." }
                ServerStateHolder.update {
                    it.copy(
                        running = false,
                        endpoints = emptyList(),
                        errorMessage = errMsg,
                        dataDir = dataDir.absolutePath
                    )
                }
                releaseLocks()
                ServiceCompat.stopForeground(this@ServerForegroundService, ServiceCompat.STOP_FOREGROUND_REMOVE)
                stopSelf()
                return@launch
            }

            val boundPort = parsed?.optInt("port", 8080) ?: 8080
            val uiEndpoints = buildList {
                for (ep in networkEndpoints) {
                    add(ServerUiEndpoint(label = "${ep.label} (${ep.ip})", url = "http://${ep.ip}:$boundPort"))
                }
                if (isEmpty()) {
                    add(ServerUiEndpoint(label = "Lokal Perangkat", url = "http://127.0.0.1:$boundPort"))
                }
            }

            ServerStateHolder.update {
                it.copy(
                    running = true,
                    port = boundPort,
                    endpoints = uiEndpoints,
                    selectedIndex = 0,
                    errorMessage = null,
                    dataDir = dataDir.absolutePath
                )
            }

            val primaryUrl = uiEndpoints.firstOrNull()?.url ?: "http://127.0.0.1:$boundPort"
            updateNotification("Aktif di $primaryUrl · Siswa siap terhubung")
        }
    }

    private fun stopEmbeddedServerAndService() {
        serviceScope.launch {
            runCatching { RustServerBridge.nativeStop() }
            releaseLocks()
            ServerStateHolder.update {
                it.copy(
                    running = false,
                    endpoints = emptyList(),
                    errorMessage = null
                )
            }
            ServiceCompat.stopForeground(this@ServerForegroundService, ServiceCompat.STOP_FOREGROUND_REMOVE)
            stopSelf()
        }
    }

    private fun acquireLocks() {
        runCatching {
            val pm = getSystemService(Context.POWER_SERVICE) as? PowerManager
            if (pm != null && wakeLock?.isHeld != true) {
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "MoesCBT::ServerWakeLock").apply {
                    setReferenceCounted(false)
                    acquire()
                }
            }
        }
        runCatching {
            val wm = applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
            if (wm != null && wifiLock?.isHeld != true) {
                val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    WifiManager.WIFI_MODE_FULL_LOW_LATENCY
                } else {
                    @Suppress("DEPRECATION")
                    WifiManager.WIFI_MODE_FULL_HIGH_PERF
                }
                wifiLock = wm.createWifiLock(mode, "MoesCBT::ServerWifiLock").apply {
                    setReferenceCounted(false)
                    acquire()
                }
            }
        }
    }

    private fun releaseLocks() {
        runCatching {
            if (wakeLock?.isHeld == true) wakeLock?.release()
        }
        runCatching {
            if (wifiLock?.isHeld == true) wifiLock?.release()
        }
    }

    private fun ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Server Offline Moes CBT",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Menjaga server ujian Moes CBT tetap aktif di latar belakang"
                setShowBadge(false)
            }
            nm.createNotificationChannel(channel)
        }
    }

    private fun buildNotification(statusText: String): Notification {
        val openIntent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val openPi = PendingIntent.getActivity(
            this,
            0,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val stopIntent = Intent(this, ServerForegroundService::class.java).apply {
            action = ACTION_STOP
        }
        val stopPi = PendingIntent.getService(
            this,
            1,
            stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_moes_logo)
            .setContentTitle("Moes CBT Server Mini Aktif")
            .setContentText(statusText)
            .setOngoing(true)
            .setContentIntent(openPi)
            .addAction(0, "Hentikan Server", stopPi)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .build()
    }

    private fun startForegroundWithNotification(statusText: String) {
        val notification = buildNotification(statusText)
        val fgsType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
        } else {
            0
        }
        ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, fgsType)
    }

    private fun updateNotification(statusText: String) {
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.notify(NOTIFICATION_ID, buildNotification(statusText))
    }

    override fun onDestroy() {
        runCatching { RustServerBridge.nativeStop() }
        releaseLocks()
        serviceScope.cancel()
        super.onDestroy()
    }

    companion object {
        const val ACTION_START = "id.my.moestech.cbt.server.ACTION_START"
        const val ACTION_STOP = "id.my.moestech.cbt.server.ACTION_STOP"
        private const val CHANNEL_ID = "moes_cbt_server_channel"
        private const val NOTIFICATION_ID = 1042

        fun start(context: Context) {
            val intent = Intent(context, ServerForegroundService::class.java).apply {
                action = ACTION_START
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
        }

        fun stop(context: Context) {
            val intent = Intent(context, ServerForegroundService::class.java).apply {
                action = ACTION_STOP
            }
            context.startService(intent)
        }
    }
}
