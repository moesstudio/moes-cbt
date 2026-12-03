fn main() {
    println!("cargo:rerun-if-changed=assets/moes-cbt.ico");
    #[cfg(target_os = "windows")]
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows") {
        let mut res = winresource::WindowsResource::new();
        res.set_icon("assets/moes-cbt.ico");
        res.set("ProductName", "Moes CBT Offline Server");
        res.set("FileDescription", "Moes CBT — Server Ujian Offline LAN Sekolah");
        res.set("CompanyName", "MoesTech");
        res.set("LegalCopyright", "Copyright (c) 2026 Ujang Mustamar");
        if let Err(e) = res.compile() {
            panic!("Failed to compile Windows icon resource: {e}");
        }
    }
}
