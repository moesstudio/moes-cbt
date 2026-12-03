package id.my.moestech.cbt.server

import java.net.Inet4Address
import java.net.NetworkInterface
import java.util.Locale

data class NetworkEndpoint(
    val ip: String,
    val label: String,
    val priority: Int
)

object NetworkHelper {

    fun classifyInterface(ifaceName: String, ip: String): Pair<String, Int> {
        val lower = ifaceName.lowercase(Locale.US)
        return when {
            lower.startsWith("ap") || lower.contains("rndis") || ip.startsWith("192.168.43.") ->
                "Hotspot" to 1
            lower.startsWith("wlan") || lower.startsWith("swlan") ->
                "Wi-Fi" to 2
            lower.startsWith("eth") || lower.startsWith("usb") ->
                "LAN" to 3
            ip.startsWith("192.168.") || ip.startsWith("10.") ->
                "LAN" to 4
            else ->
                "Jaringan" to 5
        }
    }

    fun getLocalIpv4Endpoints(): List<NetworkEndpoint> {
        val results = mutableListOf<NetworkEndpoint>()
        runCatching {
            val interfaces = NetworkInterface.getNetworkInterfaces()
            while (interfaces.hasMoreElements()) {
                val iface = interfaces.nextElement()
                if (!iface.isUp || iface.isLoopback) continue
                val addrs = iface.inetAddresses
                while (addrs.hasMoreElements()) {
                    val addr = addrs.nextElement()
                    if (addr is Inet4Address && !addr.isLoopbackAddress) {
                        val ip = addr.hostAddress ?: continue
                        val (label, priority) = classifyInterface(iface.name.orEmpty(), ip)
                        results.add(NetworkEndpoint(ip = ip, label = label, priority = priority))
                    }
                }
            }
        }
        return results
            .distinctBy { it.ip }
            .sortedBy { it.priority }
    }
}
