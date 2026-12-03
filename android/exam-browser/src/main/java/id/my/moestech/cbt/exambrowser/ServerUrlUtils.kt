package id.my.moestech.cbt.exambrowser

import java.net.URI
import java.util.Locale

data class ParsedServerQr(
    val url: String,
    val label: String?
)

object ServerUrlUtils {
    private val IPV4_START_REGEX = Regex("""^\d{1,3}(\.\d{1,3}){3}(:\d{1,5})?(/.*)?$""")
    private val LOCALHOST_REGEX = Regex("""^localhost(:\d{1,5})?(/.*)?$""", RegexOption.IGNORE_CASE)
    private val JSON_URL_REGEX = Regex(""""url"\s*:\s*"([^"]+)"""")
    private val JSON_NAME_REGEX = Regex(""""name"\s*:\s*"([^"]+)"""")

    fun parseQrPayload(raw: String): ParsedServerQr? {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) return null

        if (trimmed.startsWith("{")) {
            val rawUrl = JSON_URL_REGEX.find(trimmed)?.groupValues?.getOrNull(1)?.trim() ?: return null
            val normalized = normalizeServerUrl(rawUrl) ?: return null
            val label = JSON_NAME_REGEX.find(trimmed)?.groupValues?.getOrNull(1)?.trim()?.takeIf { it.isNotEmpty() }
            return ParsedServerQr(url = normalized, label = label)
        }

        val normalized = normalizeServerUrl(trimmed) ?: return null
        return ParsedServerQr(url = normalized, label = null)
    }

    fun normalizeServerUrl(raw: String): String? {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) return null

        val lower = trimmed.lowercase(Locale.US)
        if (lower.startsWith("javascript:") || lower.startsWith("file:") || lower.startsWith("data:") || lower.startsWith("content:")) {
            return null
        }

        val withScheme = when {
            lower.startsWith("http://") || lower.startsWith("https://") -> trimmed
            lower.contains("://") -> return null
            IPV4_START_REGEX.matches(trimmed) || LOCALHOST_REGEX.matches(trimmed) -> "http://$trimmed"
            trimmed.startsWith("[") -> "http://$trimmed"
            else -> "https://$trimmed"
        }

        val uri = try {
            URI(withScheme)
        } catch (_: Exception) {
            return null
        }

        val scheme = uri.scheme?.lowercase(Locale.US) ?: return null
        if (scheme != "http" && scheme != "https") return null
        val host = uri.host ?: return null
        if (host.isBlank()) return null

        val portPart = if (uri.port != -1) ":${uri.port}" else ""
        val rawPath = uri.rawPath?.trimEnd('/') ?: ""
        val queryPart = uri.rawQuery?.let { "?$it" } ?: ""
        return "$scheme://$host$portPart$rawPath$queryPart"
    }

    fun extractHost(url: String): String {
        return try {
            URI(url).host?.lowercase(Locale.US).orEmpty()
        } catch (_: Exception) {
            ""
        }
    }

    fun isAllowedExamNavigation(targetUrl: String, serverHost: String): Boolean {
        val trimmed = targetUrl.trim()
        if (trimmed.isEmpty()) return false

        val lower = trimmed.lowercase(Locale.US)
        if (lower == "about:blank" || lower.startsWith("blob:") || lower.startsWith("data:")) {
            return true
        }
        if (!lower.startsWith("http://") && !lower.startsWith("https://")) {
            return false
        }

        val targetHost = extractHost(trimmed)
        if (targetHost.isEmpty() || serverHost.isBlank()) return false
        return targetHost.equals(serverHost, ignoreCase = true)
    }

    fun buildStudentPortalUrl(baseUrl: String): String {
        val clean = baseUrl.trim().trimEnd('/')
        if (clean.contains("#/")) return clean
        return "$clean/#/login"
    }
}
