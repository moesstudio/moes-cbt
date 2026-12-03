pub mod auth;
pub mod db;
pub mod discovery;
pub mod grading;
pub mod models;
pub mod routes;

#[cfg(target_os = "android")]
pub mod android_jni;

use routes::AppState;
use std::{
    net::{IpAddr, SocketAddr, TcpListener, UdpSocket},
    path::PathBuf,
    sync::{mpsc, Arc, Mutex},
    thread::JoinHandle,
};
use tokio::sync::{broadcast, oneshot, watch};
use tower_http::compression::CompressionLayer;

pub struct RunningServerConfig {
    pub host: String,
    pub port: Option<u16>,
    pub data_dir: PathBuf,
    pub extra_lan_urls: Vec<String>,
}

pub struct ServerHandle {
    pub port: u16,
    pub lan_urls: Vec<String>,
    pub db_path: PathBuf,
    shutdown_tx: Option<oneshot::Sender<()>>,
    join_handle: Option<JoinHandle<()>>,
}

impl ServerHandle {
    pub fn stop(mut self) {
        if let Some(tx) = self.shutdown_tx.take() {
            let _ = tx.send(());
        }
        if let Some(handle) = self.join_handle.take() {
            let _ = handle.join();
        }
    }
}

pub fn detect_lan_ip() -> Option<String> {
    let socket = UdpSocket::bind("0.0.0.0:0").ok()?;
    // UDP connect only determines the outbound interface route; no packets are sent.
    socket.connect("192.0.2.1:80").ok()?;
    let addr = socket.local_addr().ok()?;
    match addr.ip() {
        IpAddr::V4(ip) if !ip.is_loopback() => Some(ip.to_string()),
        _ => None,
    }
}

pub fn bind_listener(host: &str, requested_port: Option<u16>) -> std::io::Result<(TcpListener, u16)> {
    if let Some(p) = requested_port {
        let addr: SocketAddr = format!("{host}:{p}")
            .parse()
            .map_err(|e| std::io::Error::new(std::io::ErrorKind::InvalidInput, e))?;
        let std_listener = TcpListener::bind(addr)?;
        std_listener.set_nonblocking(true)?;
        return Ok((std_listener, p));
    }

    for p in 8080..=8090 {
        let addr: SocketAddr = format!("{host}:{p}")
            .parse()
            .map_err(|e| std::io::Error::new(std::io::ErrorKind::InvalidInput, e))?;
        if let Ok(std_listener) = TcpListener::bind(addr) {
            std_listener.set_nonblocking(true)?;
            return Ok((std_listener, p));
        }
    }

    Err(std::io::Error::new(
        std::io::ErrorKind::AddrInUse,
        "Port 8080..8090 sedang terpakai semua. Gunakan --port <PORT>.",
    ))
}

pub struct PreparedServer {
    pub port: u16,
    pub lan_urls: Vec<String>,
    pub db_path: PathBuf,
    pub std_listener: TcpListener,
    pub state: AppState,
}

pub fn prepare_server(cfg: &RunningServerConfig) -> Result<PreparedServer, String> {
    let media_dir = cfg.data_dir.join("media");
    std::fs::create_dir_all(&media_dir)
        .map_err(|e| format!("Gagal membuat folder data {:?}: {}", cfg.data_dir, e))?;

    let db_path = cfg.data_dir.join("moes-cbt.db");
    let conn = db::init_database(&db_path)
        .map_err(|e| format!("Gagal inisialisasi database SQLite {:?}: {}", db_path, e))?;

    let (std_listener, port) = bind_listener(&cfg.host, cfg.port)
        .map_err(|e| format!("Gagal membuka port server: {}", e))?;

    let mut lan_urls = cfg.extra_lan_urls.clone();
    if let Some(ip) = detect_lan_ip() {
        let url = format!("http://{ip}:{port}");
        if !lan_urls.contains(&url) {
            lan_urls.push(url);
        }
    }

    let (violation_tx, _) = broadcast::channel(128);
    let state = AppState {
        db: Arc::new(Mutex::new(conn)),
        media_dir,
        violation_tx,
        lan_urls: lan_urls.clone(),
        port,
    };

    Ok(PreparedServer {
        port,
        lan_urls,
        db_path,
        std_listener,
        state,
    })
}

pub async fn run_prepared_server<F>(prepared: PreparedServer, shutdown_future: F) -> Result<(), String>
where
    F: std::future::Future<Output = ()> + Send + 'static,
{
    let (disc_tx, disc_rx) = watch::channel(false);
    discovery::spawn_discovery_responder(Arc::clone(&prepared.state.db), prepared.port, disc_rx);

    let app = routes::build_router(prepared.state).layer(CompressionLayer::new());
    let listener = tokio::net::TcpListener::from_std(prepared.std_listener)
        .map_err(|e| format!("Gagal mengikat listener Tokio: {}", e))?;

    let res = axum::serve(listener, app)
        .with_graceful_shutdown(async move {
            shutdown_future.await;
            let _ = disc_tx.send(true);
        })
        .await;

    res.map_err(|e| format!("Server error: {}", e))
}

pub fn start_embedded_server(cfg: RunningServerConfig) -> Result<ServerHandle, String> {
    let (tx, rx) = mpsc::sync_channel::<Result<(u16, Vec<String>, PathBuf, oneshot::Sender<()>), String>>(1);

    let join_handle = std::thread::Builder::new()
        .name("moes-cbt-server".to_string())
        .spawn(move || {
            let rt = match tokio::runtime::Builder::new_multi_thread()
                .worker_threads(4)
                .enable_all()
                .build()
            {
                Ok(rt) => rt,
                Err(e) => {
                    let _ = tx.send(Err(format!("Gagal inisialisasi runtime Tokio: {e}")));
                    return;
                }
            };

            rt.block_on(async move {
                let prepared = match prepare_server(&cfg) {
                    Ok(p) => p,
                    Err(e) => {
                        let _ = tx.send(Err(e));
                        return;
                    }
                };
                let port = prepared.port;
                let lan_urls = prepared.lan_urls.clone();
                let db_path = prepared.db_path.clone();
                let (shutdown_tx, shutdown_rx) = oneshot::channel::<()>();

                if tx.send(Ok((port, lan_urls, db_path, shutdown_tx))).is_err() {
                    return;
                }

                let _ = run_prepared_server(prepared, async move {
                    let _ = shutdown_rx.await;
                })
                .await;
            });
        })
        .map_err(|e| format!("Gagal memulai thread server: {e}"))?;

    match rx.recv() {
        Ok(Ok((port, lan_urls, db_path, shutdown_tx))) => Ok(ServerHandle {
            port,
            lan_urls,
            db_path,
            shutdown_tx: Some(shutdown_tx),
            join_handle: Some(join_handle),
        }),
        Ok(Err(err)) => {
            let _ = join_handle.join();
            Err(err)
        }
        Err(e) => {
            let _ = join_handle.join();
            Err(format!("Gagal menerima status server: {e}"))
        }
    }
}
