package id.my.moestech.cbt.exambrowser

import android.content.Context

data class SavedServer(
    val url: String,
    val label: String
)

class ServerPrefs(context: Context) {
    private val prefs = context.getSharedPreferences("moes_cbt_exam_prefs", Context.MODE_PRIVATE)

    fun getLastServer(): SavedServer? {
        val url = prefs.getString(KEY_LAST_URL, null)?.trim().orEmpty()
        if (url.isEmpty()) return null
        val label = prefs.getString(KEY_LAST_LABEL, null)?.trim().orEmpty().ifEmpty { "Server Ujian Sekolah" }
        return SavedServer(url = url, label = label)
    }

    fun saveLastServer(url: String, label: String?) {
        val cleanLabel = label?.trim().orEmpty().ifEmpty {
            ServerUrlUtils.extractHost(url).ifEmpty { "Server Ujian Sekolah" }
        }
        prefs.edit()
            .putString(KEY_LAST_URL, url)
            .putString(KEY_LAST_LABEL, cleanLabel)
            .apply()
    }

    fun clearLastServer() {
        prefs.edit()
            .remove(KEY_LAST_URL)
            .remove(KEY_LAST_LABEL)
            .apply()
    }

    companion object {
        private const val KEY_LAST_URL = "last_url"
        private const val KEY_LAST_LABEL = "last_label"
    }
}
