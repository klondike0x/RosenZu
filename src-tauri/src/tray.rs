use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager,
};

const ID: &str = "rosenzu-main";

pub fn restore(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        if window.show().is_err() {
            return;
        }
        let _ = window.unminimize();
        let _ = window.set_focus();
        if let Some(icon) = app.tray_by_id(ID) {
            let _ = icon.set_visible(false);
        }
    }
}

fn hide(app: &AppHandle, russian: bool) -> tauri::Result<()> {
    let open = MenuItem::with_id(
        app,
        "restore",
        if russian {
            "Открыть RosenZu"
        } else {
            "Open RosenZu"
        },
        true,
        None::<&str>,
    )?;
    let quit = MenuItem::with_id(
        app,
        "quit",
        if russian {
            "Выйти из RosenZu"
        } else {
            "Quit RosenZu"
        },
        true,
        None::<&str>,
    )?;
    let menu = Menu::with_items(app, &[&open, &quit])?;
    if let Some(icon) = app.tray_by_id(ID) {
        icon.set_menu(Some(menu))?;
        icon.set_visible(true)?;
    } else {
        let mut builder = TrayIconBuilder::with_id(ID)
            .tooltip("RosenZu")
            .menu(&menu)
            .show_menu_on_left_click(false)
            .on_tray_icon_event(|icon, event| {
                if matches!(
                    event,
                    TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    }
                ) {
                    restore(icon.app_handle());
                }
            })
            .on_menu_event(|app, event| match event.id().as_ref() {
                "restore" => restore(app),
                "quit" => {
                    restore(app);
                    let _ = app.emit_to(tauri::EventTarget::window("main"), "rosenzu-quit", ());
                }
                _ => {}
            });
        if let Some(icon) = app.default_window_icon() {
            builder = builder.icon(icon.clone());
        }
        builder.build(app)?;
    }
    if let Some(window) = app.get_webview_window("main") {
        if let Err(error) = window.hide() {
            restore(app);
            return Err(error);
        }
    }
    Ok(())
}

#[tauri::command]
pub fn hide_to_tray(app: AppHandle, russian: bool) -> Result<(), String> {
    hide(&app, russian).map_err(|e| e.to_string())
}
