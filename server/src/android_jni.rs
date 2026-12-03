use jni::{
    objects::{JClass, JString},
    sys::{jboolean, jint, jstring, JNI_FALSE, JNI_TRUE},
    JNIEnv,
};
use crate::{start_embedded_server, RunningServerConfig, ServerHandle};
use serde_json::json;
use std::{
    path::PathBuf,
    sync::{Mutex, OnceLock},
};

static SERVER_STATE: OnceLock<Mutex<Option<ServerHandle>>> = OnceLock::new();

fn state_lock() -> &'static Mutex<Option<ServerHandle>> {
    SERVER_STATE.get_or_init(|| Mutex::new(None))
}

fn read_jstring(env: &mut JNIEnv, input: &JString) -> Option<String> {
    env.get_string(input).ok().map(|s| s.into())
}

fn to_jstring(env: &mut JNIEnv, value: &str) -> jstring {
    match env.new_string(value) {
        Ok(s) => s.into_raw(),
        Err(_) => std::ptr::null_mut(),
    }
}

#[no_mangle]
pub extern "system" fn Java_id_my_moestech_cbt_server_RustServerBridge_nativeStart(
    mut env: JNIEnv,
    _class: JClass,
    host: JString,
    port: jint,
    data_dir: JString,
    lan_ip: JString,
) -> jstring {
    let host_str = read_jstring(&mut env, &host).unwrap_or_else(|| "0.0.0.0".to_string());
    let data_dir_str = match read_jstring(&mut env, &data_dir) {
        Some(v) if !v.trim().is_empty() => v,
        _ => {
            let err = json!({ "ok": false, "error": "Folder data Android kosong." }).to_string();
            return to_jstring(&mut env, &err);
        }
    };
    let lan_ip_str = read_jstring(&mut env, &lan_ip).unwrap_or_default();

    let mut guard = match state_lock().lock() {
        Ok(g) => g,
        Err(_) => {
            let err = json!({ "ok": false, "error": "Gagal mengunci state server." }).to_string();
            return to_jstring(&mut env, &err);
        }
    };

    if let Some(existing) = guard.as_ref() {
        let res = json!({
            "ok": true,
            "port": existing.port,
            "alreadyRunning": true
        })
        .to_string();
        return to_jstring(&mut env, &res);
    }

    let requested_port = if port > 0 { Some(port as u16) } else { None };
    let extra_lan_urls = if !lan_ip_str.trim().is_empty() && requested_port.is_some() {
        vec![format!(
            "http://{}:{}",
            lan_ip_str.trim(),
            requested_port.unwrap_or(8080)
        )]
    } else {
        Vec::new()
    };

    let cfg = RunningServerConfig {
        host: if host_str.trim().is_empty() {
            "0.0.0.0".to_string()
        } else {
            host_str
        },
        port: requested_port,
        data_dir: PathBuf::from(data_dir_str),
        extra_lan_urls,
    };

    match start_embedded_server(cfg) {
        Ok(handle) => {
            let bound_port = handle.port;
            *guard = Some(handle);
            let res = json!({
                "ok": true,
                "port": bound_port,
                "alreadyRunning": false
            })
            .to_string();
            to_jstring(&mut env, &res)
        }
        Err(err) => {
            let res = json!({ "ok": false, "error": err }).to_string();
            to_jstring(&mut env, &res)
        }
    }
}

#[no_mangle]
pub extern "system" fn Java_id_my_moestech_cbt_server_RustServerBridge_nativeStop(
    _env: JNIEnv,
    _class: JClass,
) -> jboolean {
    let handle = match state_lock().lock() {
        Ok(mut guard) => guard.take(),
        Err(_) => None,
    };
    if let Some(h) = handle {
        h.stop();
        JNI_TRUE
    } else {
        JNI_FALSE
    }
}

#[no_mangle]
pub extern "system" fn Java_id_my_moestech_cbt_server_RustServerBridge_nativeIsRunning(
    _env: JNIEnv,
    _class: JClass,
) -> jboolean {
    match state_lock().lock() {
        Ok(guard) if guard.is_some() => JNI_TRUE,
        _ => JNI_FALSE,
    }
}

#[no_mangle]
pub extern "system" fn Java_id_my_moestech_cbt_server_RustServerBridge_nativeGetPort(
    _env: JNIEnv,
    _class: JClass,
) -> jint {
    match state_lock().lock() {
        Ok(guard) => guard.as_ref().map(|h| h.port as jint).unwrap_or(0),
        Err(_) => 0,
    }
}
