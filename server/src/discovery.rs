use crate::db;
use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use std::{
    net::SocketAddr,
    sync::{Arc, Mutex},
    time::Duration,
};
use tokio::{net::UdpSocket, sync::watch};

pub const DISCOVERY_PORT: u16 = 41235;
pub const DISCOVERY_MAGIC_REQ: &str = "MOES_CBT_DISCOVER_V1";
pub const DISCOVERY_MAGIC_RES: &str = "MOES_CBT_SERVER_V1";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct DiscoveryAnnouncement {
    #[serde(rename = "type")]
    pub r#type: String,
    pub name: String,
    pub port: u16,
    pub version: String,
    pub platform: String,
}

pub fn current_platform() -> &'static str {
    if cfg!(target_os = "android") {
        "android"
    } else if cfg!(target_os = "windows") {
        "windows"
    } else if cfg!(target_os = "macos") {
        "macos"
    } else {
        "linux"
    }
}

pub fn build_announcement_json(school_name: &str, http_port: u16) -> String {
    let trimmed = school_name.trim();
    let payload = DiscoveryAnnouncement {
        r#type: DISCOVERY_MAGIC_RES.to_string(),
        name: if trimmed.is_empty() {
            "Moes CBT Server".to_string()
        } else {
            trimmed.to_string()
        },
        port: http_port,
        version: env!("CARGO_PKG_VERSION").to_string(),
        platform: current_platform().to_string(),
    };
    serde_json::to_string(&payload).unwrap_or_default()
}

fn read_school_name(db: &Arc<Mutex<Connection>>) -> String {
    if let Ok(conn) = db.lock() {
        if let Ok(settings) = db::load_school_settings(&conn) {
            if !settings.school_name.trim().is_empty() {
                return settings.school_name;
            }
        }
    }
    "Moes CBT Server".to_string()
}

pub fn spawn_discovery_responder(
    db: Arc<Mutex<Connection>>,
    http_port: u16,
    mut shutdown_rx: watch::Receiver<bool>,
) {
    tokio::spawn(async move {
        let Ok(socket) = UdpSocket::bind(("0.0.0.0", DISCOVERY_PORT)).await else {
            return;
        };
        let _ = socket.set_broadcast(true);

        let broadcast_target: SocketAddr = ([255, 255, 255, 255], DISCOVERY_PORT).into();
        let mut buf = [0u8; 512];
        let mut interval = tokio::time::interval(Duration::from_secs(3));
        interval.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Delay);

        loop {
            tokio::select! {
                _ = shutdown_rx.changed() => {
                    if *shutdown_rx.borrow() {
                        break;
                    }
                }
                recv = socket.recv_from(&mut buf) => {
                    if let Ok((len, src_addr)) = recv {
                        let msg = String::from_utf8_lossy(&buf[..len]);
                        if msg.trim() == DISCOVERY_MAGIC_REQ {
                            let school_name = read_school_name(&db);
                            let json = build_announcement_json(&school_name, http_port);
                            let _ = socket.send_to(json.as_bytes(), src_addr).await;
                        }
                    }
                }
                _ = interval.tick() => {
                    let school_name = read_school_name(&db);
                    let json = build_announcement_json(&school_name, http_port);
                    let _ = socket.send_to(json.as_bytes(), broadcast_target).await;
                }
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn announcement_json_contains_expected_fields() {
        let raw = build_announcement_json("SMAN 1 Moes", 8080);
        let parsed: DiscoveryAnnouncement =
            serde_json::from_str(&raw).expect("valid announcement JSON");
        assert_eq!(parsed.r#type, DISCOVERY_MAGIC_RES);
        assert_eq!(parsed.name, "SMAN 1 Moes");
        assert_eq!(parsed.port, 8080);
        assert_eq!(parsed.version, env!("CARGO_PKG_VERSION"));
        assert!(!parsed.platform.is_empty());
    }

    #[test]
    fn empty_school_name_falls_back_cleanly() {
        let raw = build_announcement_json("   ", 8081);
        let parsed: DiscoveryAnnouncement =
            serde_json::from_str(&raw).expect("valid announcement JSON");
        assert_eq!(parsed.name, "Moes CBT Server");
        assert_eq!(parsed.port, 8081);
    }
}
