// Prevents an extra console window on Windows in release builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod mcp;

fn main() -> std::io::Result<()> {
    // A stdio client owns this process. Never initialize WebView2 or the GUI instance lock.
    if std::env::args_os().nth(1).as_deref() == Some(std::ffi::OsStr::new("--mcp")) {
        return mcp::serve();
    }
    #[cfg(target_os = "windows")]
    if tauri::webview_version().is_err() {
        rfd::MessageDialog::new()
            .set_level(rfd::MessageLevel::Warning)
            .set_title("RosenZu • WebView2")
            .set_description(concat!(
                "Install or repair Microsoft Edge WebView2 Runtime (x64), then reopen RosenZu. ",
                "For offline setup, use the Evergreen Standalone Installer.\n\n",
                "Установите или восстановите Microsoft Edge WebView2 Runtime (x64) и снова откройте RosenZu. ",
                "Для установки без сети подойдёт Evergreen Standalone Installer."
            ))
            .show();
        return Ok(());
    }
    rosenzu_lib::run();
    Ok(())
}
