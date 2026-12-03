package id.my.moestech.cbt.server

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

data class ServerUiEndpoint(
    val label: String,
    val url: String
)

data class ServerUiState(
    val running: Boolean = false,
    val port: Int = 8080,
    val endpoints: List<ServerUiEndpoint> = emptyList(),
    val selectedIndex: Int = 0,
    val errorMessage: String? = null,
    val dataDir: String = ""
) {
    val activeUrl: String?
        get() = endpoints.getOrNull(selectedIndex)?.url ?: endpoints.firstOrNull()?.url
}

object ServerStateHolder {
    private val _state = MutableStateFlow(ServerUiState())
    val state: StateFlow<ServerUiState> = _state.asStateFlow()

    fun update(transform: (ServerUiState) -> ServerUiState) {
        _state.value = transform(_state.value)
    }

    fun selectUrl(index: Int) {
        _state.value = _state.value.copy(selectedIndex = index)
    }
}
