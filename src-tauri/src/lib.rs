mod bridge;
mod library;
mod recovery;
mod tray;
mod updates;

#[tauri::command]
fn open_project_link(key: String) -> Result<(), String> {
    let links: serde_json::Value =
        serde_json::from_str(include_str!("../../src/project-links.json"))
            .map_err(|e| e.to_string())?;
    let url = links[&key]
        .as_str()
        .filter(|url| url.starts_with("https://"))
        .ok_or("Ссылка пока недоступна")?;
    #[cfg(target_os = "windows")]
    let launcher = "explorer.exe";
    #[cfg(target_os = "macos")]
    let launcher = "open";
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    let launcher = "xdg-open";
    std::process::Command::new(launcher)
        .arg(url)
        .spawn()
        .map_err(|e| e.to_string())?;
    Ok(())
}
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();
    #[cfg(target_os = "windows")]
    let builder = builder.plugin(tauri_plugin_updater::Builder::new().build());
    #[cfg(target_os = "windows")]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, _, _| {
        use tauri::Emitter;
        tray::restore(app);
        let _ = app.emit_to(tauri::EventTarget::window("main"), "rosenzu-launch", ());
    }));
    builder
        // The fs plugin is restricted to paths the user picked in a dialog, see
        // capabilities/default.json and the note in README.md.
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .manage(bridge::Access::default())
        .manage(library::LastFile::default())
        .invoke_handler(tauri::generate_handler![
            open_project_link,
            updates::check_update,
            updates::install_update,
            tray::hide_to_tray,
            library::library,
            recovery::map_bin,
            recovery::map_activity,
            recovery::recent_files,
            recovery::open_recent,
            recovery::save_draft,
            recovery::list_versions,
            recovery::restore_version,
            bridge::mcp_open,
            bridge::mcp_close,
            bridge::mcp_poll,
            bridge::mcp_path,
            bridge::mcp_control
        ])
        .run(tauri::generate_context!())
        .expect("failed to start RosenZu");
}
