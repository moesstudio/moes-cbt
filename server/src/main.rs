mod auth;
mod db;
mod grading;
mod models;
mod routes;

use routes::AppState;
use std::{
    env,
    net::{IpAddr, SocketAddr, TcpListener, UdpSocket},
    path::PathBuf,
    process::Command,
    sync::{Arc, Mutex},
};
use tokio::sync::broadcast;
use tower_http::compression::CompressionLayer;

struct CliArgs {
    host: String,
    port: Option<u16>,
    data_dir: Option<PathBuf>,
    no_open: bool,
}

fn parse_args() -> CliArgs {
    let mut host = env::var("MOES_CBT_HOST").unwrap_or_else(|_| "0.0.0.0".to_string());
    let mut port = env::var("PORT").ok().and_then(|v| v.parse::<u16>().ok());
    let mut data_dir = env::var("MOES_CBT_DATA_DIR").ok().map(PathBuf::from);
    let mut no_open = matches!(
        env::var("MOES_CBT_NO_OPEN").ok().as_deref(),
        Some("1" | "true" | "TRUE" | "yes")
    );

    let args: Vec<String> = env::args().collect();
    let mut i = 1;
    while i < args.len() {
        match args[i].as_str() {
            "--help" | "-h" => {
                println!(
                    "Moes CBT Offline LAN Server v{}\n\n\
                     Penggunaan:\n  \
                       moes-cbt-server [OPSI]\n\n\
                     Opsi:\n  \
                       --port <PORT>         Port server (default: 8080, otomatis cari 8081..8090 jika terpakai)\n  \
                       --host <IP>           Alamat bind (default: 0.0.0.0)\n  \
                       --data-dir <FOLDER>   Folder penyimpanan moes-cbt.db & media\n  \
                       --no-open             Jangan buka browser otomatis saat start\n  \
                       -h, --help            Tampilkan bantuan ini",
                    env!("CARGO_PKG_VERSION")
                );
                std::process::exit(0);
            }
            "--port" if i + 1 < args.len() => {
                port = args[i + 1].parse::<u16>().ok();
                i += 1;
            }
            "--host" if i + 1 < args.len() => {
                host = args[i + 1].clone();
                i += 1;
            }
            "--data-dir" if i + 1 < args.len() => {
                data_dir = Some(PathBuf::from(&args[i + 1]));
                i += 1;
            }
            "--no-open" => {
                no_open = true;
            }
            _ => {}
        }
        i += 1;
    }

    CliArgs {
        host,
        port,
        data_dir,
        no_open,
    }
}

fn resolve_data_dir(custom: Option<PathBuf>) -> PathBuf {
    if let Some(dir) = custom {
        return dir;
    }
    if let Ok(exe) = env::current_exe() {
        if let Some(parent) = exe.parent() {
            let candidate = parent.join("moes-cbt-data");
            if std::fs::create_dir_all(&candidate).is_ok() {
                return candidate;
            }
        }
    }
    env::current_dir()
        .unwrap_or_else(|_| PathBuf::from("."))
        .join("moes-cbt-data")
}

fn detect_lan_ip() -> Option<String> {
    let socket = UdpSocket::bind("0.0.0.0:0").ok()?;
    // UDP connect only determines the outbound interface route; no packets are sent.
    socket.connect("192.0.2.1:80").ok()?;
    let addr = socket.local_addr().ok()?;
    match addr.ip() {
        IpAddr::V4(ip) if !ip.is_loopback() => Some(ip.to_string()),
        _ => None,
    }
}

fn bind_listener(host: &str, requested_port: Option<u16>) -> std::io::Result<(TcpListener, u16)> {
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

fn open_browser(url: &str) {
    #[cfg(target_os = "macos")]
    {
        let _ = Command::new("open").arg(url).spawn();
    }
    #[cfg(target_os = "windows")]
    {
        let _ = Command::new("cmd").args(["/C", "start", "", url]).spawn();
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        let _ = Command::new("xdg-open").arg(url).spawn();
    }
}

#[tokio::main]
async fn main() {
    let args = parse_args();
    let data_dir = resolve_data_dir(args.data_dir);
    let media_dir = data_dir.join("media");

    if let Err(e) = std::fs::create_dir_all(&media_dir) {
        eprintln!("Gagal membuat folder data {:?}: {}", data_dir, e);
        std::process::exit(1);
    }

    let db_path = data_dir.join("moes-cbt.db");
    let conn = match db::init_database(&db_path) {
        Ok(c) => c,
        Err(e) => {
            eprintln!("Gagal inisialisasi database SQLite {:?}: {}", db_path, e);
            std::process::exit(1);
        }
    };

    let (std_listener, port) = match bind_listener(&args.host, args.port) {
        Ok(res) => res,
        Err(e) => {
            eprintln!("Gagal membuka port server: {}", e);
            std::process::exit(1);
        }
    };

    let local_url = format!("http://localhost:{port}");
    let mut lan_urls = Vec::new();
    if let Some(ip) = detect_lan_ip() {
        lan_urls.push(format!("http://{ip}:{port}"));
    }

    println!("============================================================");
    println!("  MOES CBT — SERVER OFFLINE LAN SEKOLAH v{}", env!("CARGO_PKG_VERSION"));
    println!("============================================================");
    println!("  Akses di PC Server  : {local_url}");
    println!("  Login Admin         : {local_url}/#/admin-login");
    if lan_urls.is_empty() {
        println!("  Akses Siswa (LAN)   : http://<IP-PC-SERVER>:{port}");
    } else {
        for url in &lan_urls {
            println!("  Akses Siswa (LAN)   : {url}");
        }
    }
    println!("------------------------------------------------------------");
    println!("  Akun Awal Admin     : admin@moescbt.local / admin123");
    println!("  Akun Awal Pengawas  : pengawas@moescbt.local / pengawas123");
    println!("  Database SQLite     : {}", db_path.display());
    println!("  Tekan Ctrl+C untuk menghentikan server.");
    println!("============================================================");

    let (violation_tx, _) = broadcast::channel(128);
    let state = AppState {
        db: Arc::new(Mutex::new(conn)),
        media_dir,
        violation_tx,
        lan_urls,
        port,
    };

    let app = routes::build_router(state).layer(CompressionLayer::new());
    let listener = tokio::net::TcpListener::from_std(std_listener)
        .expect("convert std TcpListener to tokio");

    if !args.no_open {
        let url_clone = local_url.clone();
        tokio::spawn(async move {
            tokio::time::sleep(std::time::Duration::from_millis(350)).await;
            open_browser(&url_clone);
        });
    }

    axum::serve(listener, app)
        .with_graceful_shutdown(async {
            let _ = tokio::signal::ctrl_c().await;
            println!("\nMenghentikan server Moes CBT Offline...");
        })
        .await
        .expect("server error");
}
