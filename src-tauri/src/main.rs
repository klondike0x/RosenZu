// Prevents an extra console window on Windows in release builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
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
        return;
    }
    rosenzu_lib::run()
}
