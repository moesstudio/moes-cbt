package id.my.moestech.cbt.exambrowser

import android.content.Context
import android.net.wifi.WifiManager
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.HttpURLConnection
import java.net.Inet4Address
import java.net.InetAddress
import java.net.NetworkInterface
import java.net.SocketTimeoutException
import java.net.URL

data class DiscoveredServer(
    val name: String,
    val url: String,
    val platform: String,
    val version: String
)

object LanDiscoveryClient {
    private const val DISCOVERY_PORT = 41235
    private const val DISCOVERY_MAGIC_REQ = "MOES_CBT_DISCOVER_V1"
    private const val DISCOVERY_MAGIC_RES = "MOES_CBT_SERVER_V1"

    suspend fun discoverServers(
        context: Context,
        timeoutMs: Long = 2200L
    ): List<DiscoveredServer> = withContext(Dispatchers.IO) {
        val found = LinkedHashMap<String, DiscoveredServer>()
        val wifiManager = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
        val multicastLock = wifiManager?.createMulticastLock("MoesCbtLanDiscovery")?.apply {
            setReferenceCounted(false)
            runCatching { acquire() }
        }

        val gatewayIp = wifiManager?.let { resolveGatewayIpv4(it) }
        val targets = buildBroadcastTargets(gatewayIp)

        try {
            DatagramSocket().use { socket ->
                socket.broadcast = true
                socket.soTimeout = 450

                val reqBytes = DISCOVERY_MAGIC_REQ.toByteArray(Charsets.UTF_8)
                sendDiscoveryBurst(socket, reqBytes, targets)

                val deadline = System.currentTimeMillis() + timeoutMs
                var secondBurstSent = false
                val buf = ByteArray(1024)

                while (System.currentTimeMillis() < deadline) {
                    if (!secondBurstSent && deadline - System.currentTimeMillis() < timeoutMs / 2) {
                        sendDiscoveryBurst(socket, reqBytes, targets)
                        secondBurstSent = true
                    }
                    val packet = DatagramPacket(buf, buf.size)
                    try {
                        socket.receive(packet)
                        parseDiscoveryPacket(packet)?.let { server ->
                            found.putIfAbsent(server.url, server)
                        }
                    } catch (_: SocketTimeoutException) {
                        // Continue until overall deadline expires
                    }
                }
            }
        } catch (_: Exception) {
            // Fall through to HTTP gateway probe
        } finally {
            runCatching {
                if (multicastLock?.isHeld == true) {
                    multicastLock.release()
                }
            }
        }

        // HTTP gateway probe fallback (crucial for Android hotspot / router AP isolation)
        if (!gatewayIp.isNullOrBlank()) {
            for (port in listOf(8080, 8081)) {
                val candidateUrl = "http://$gatewayIp:$port"
                if (!found.containsKey(candidateUrl)) {
                    probeHttpServerInfo(candidateUrl)?.let { found[it.url] = it }
                }
            }
        }

        found.values.toList()
    }

    private fun sendDiscoveryBurst(
        socket: DatagramSocket,
        payload: ByteArray,
        targets: List<InetAddress>
    ) {
        for (addr in targets) {
            runCatching {
                val pkt = DatagramPacket(payload, payload.size, addr, DISCOVERY_PORT)
                socket.send(pkt)
            }
        }
    }

    private fun parseDiscoveryPacket(packet: DatagramPacket): DiscoveredServer? {
        val text = String(packet.data, 0, packet.length, Charsets.UTF_8).trim()
        if (!text.startsWith("{")) return null
        val json = runCatching { JSONObject(text) }.getOrNull() ?: return null
        if (json.optString("type") != DISCOVERY_MAGIC_RES) return null
        val port = json.optInt("port", 8080)
        val ip = packet.address?.hostAddress ?: return null
        val name = json.optString("name", "Moes CBT Server").ifBlank { "Moes CBT Server" }
        val platform = json.optString("platform", "server")
        val version = json.optString("version", "")
        return DiscoveredServer(
            name = name,
            url = "http://$ip:$port",
            platform = platform,
            version = version
        )
    }

    private fun probeHttpServerInfo(baseUrl: String): DiscoveredServer? {
        return try {
            val conn = (URL("$baseUrl/api/server-info").openConnection() as HttpURLConnection).apply {
                connectTimeout = 550
                readTimeout = 550
                requestMethod = "GET"
            }
            if (conn.responseCode != 200) {
                conn.disconnect()
                return null
            }
            val body = conn.inputStream.bufferedReader().use { it.readText() }
            conn.disconnect()
            val json = JSONObject(body)
            if (json.optString("mode") != "local-server") return null
            val name = json.optString("school_name", "Moes CBT Server").ifBlank { "Moes CBT Server" }
            val platform = json.optString("platform", "server")
            val version = json.optString("version", "")
            DiscoveredServer(name = name, url = baseUrl, platform = platform, version = version)
        } catch (_: Exception) {
            null
        }
    }

    private fun resolveGatewayIpv4(wifiManager: WifiManager): String? {
        return try {
            @Suppress("DEPRECATION")
            val gw = wifiManager.dhcpInfo?.gateway ?: 0
            if (gw == 0) return null
            String.format(
                "%d.%d.%d.%d",
                gw and 0xff,
                gw shr 8 and 0xff,
                gw shr 16 and 0xff,
                gw shr 24 and 0xff
            )
        } catch (_: Exception) {
            null
        }
    }

    private fun buildBroadcastTargets(gatewayIp: String?): List<InetAddress> {
        val addresses = LinkedHashMap<String, InetAddress>()
        runCatching {
            val global = InetAddress.getByName("255.255.255.255")
            addresses[global.hostAddress ?: "255.255.255.255"] = global
        }
        if (!gatewayIp.isNullOrBlank()) {
            runCatching {
                val gw = InetAddress.getByName(gatewayIp)
                addresses[gatewayIp] = gw
            }
        }
        runCatching {
            val interfaces = NetworkInterface.getNetworkInterfaces()
            while (interfaces.hasMoreElements()) {
                val iface = interfaces.nextElement()
                if (!iface.isUp || iface.isLoopback) continue
                for (ifaceAddr in iface.interfaceAddresses) {
                    val bcast = ifaceAddr.broadcast
                    if (bcast is Inet4Address) {
                        val key = bcast.hostAddress ?: continue
                        addresses[key] = bcast
                    }
                }
            }
        }
        return addresses.values.toList()
    }
}
