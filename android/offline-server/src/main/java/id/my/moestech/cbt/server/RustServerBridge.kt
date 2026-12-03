package id.my.moestech.cbt.server

object RustServerBridge {
    init {
        System.loadLibrary("moes_cbt_server")
    }

    external fun nativeStart(host: String, port: Int, dataDir: String, lanIp: String): String
    external fun nativeStop(): Boolean
    external fun nativeIsRunning(): Boolean
    external fun nativeGetPort(): Int
}
