fn main() {
    println!("cargo:rerun-if-env-changed=SNIP_SETUP");
    println!("cargo:rerun-if-changed=ui/index.html");
    std::fs::copy("../ui/lib/geist.woff2", "ui/geist.woff2").expect("font");
    tauri_build::build()
}
