use serde::Serialize;
use tauri::{ipc::Channel, AppHandle};

#[derive(Serialize)]
pub struct Release {
    version: String,
    notes: String,
}

fn repository(url: &str) -> Option<&str> {
    let path = url
        .strip_prefix("https://github.com/")?
        .trim_end_matches('/');
    let (owner, name) = path.split_once('/')?;
    let valid = |part: &str| {
        !matches!(part, "" | "." | "..")
            && part
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b"-_.".contains(&b))
    };
    (valid(owner) && valid(name)).then_some(url.trim_end_matches('/'))
}

#[cfg(windows)]
async fn latest(app: &AppHandle) -> Result<Option<tauri_plugin_updater::Update>, &'static str> {
    use tauri_plugin_updater::UpdaterExt;
    let links: serde_json::Value =
        serde_json::from_str(include_str!("../../src/project-links.json"))
            .map_err(|_| "unconfigured")?;
    let repo = links["repository"]
        .as_str()
        .and_then(repository)
        .ok_or("unconfigured")?;
    let config = app
        .config()
        .plugins
        .0
        .get("updater")
        .ok_or("unconfigured")?;
    if config["pubkey"]
        .as_str()
        .unwrap_or_default()
        .trim()
        .is_empty()
        || config["requireSignedVersion"] != true
    {
        return Err("unconfigured");
    }
    let endpoint = format!("{repo}/releases/latest/download/latest.json")
        .parse()
        .map_err(|_| "unconfigured")?;
    let updater = app
        .updater_builder()
        .endpoints(vec![endpoint])
        .map_err(|_| "unconfigured")?
        .timeout(std::time::Duration::from_secs(15))
        .build()
        .map_err(|_| "unconfigured")?;
    let release = updater.check().await.map_err(|_| "check")?;
    if let Some(update) = &release {
        let prefix = format!("{repo}/releases/download/v{}/", update.version);
        if !update.download_url.as_str().starts_with(&prefix) || update.signature.trim().is_empty()
        {
            return Err("invalid");
        }
    }
    Ok(release)
}

#[tauri::command]
pub async fn check_update(app: AppHandle) -> Result<Option<Release>, &'static str> {
    #[cfg(windows)]
    return Ok(latest(&app).await?.map(|update| Release {
        version: update.version,
        notes: update.body.unwrap_or_default().chars().take(2400).collect(),
    }));
    #[cfg(not(windows))]
    {
        let _ = app;
        Err("unsupported")
    }
}

#[tauri::command]
pub async fn install_update(
    app: AppHandle,
    version: String,
    progress: Channel<u8>,
) -> Result<(), &'static str> {
    #[cfg(windows)]
    {
        // Never take a URL, signature or installer bytes from the webview.
        let mut update = latest(&app)
            .await?
            .filter(|u| u.version == version)
            .ok_or("changed")?;
        update.timeout = Some(std::time::Duration::from_secs(120));
        let mut received = 0u64;
        let mut last = 0;
        let bytes = update
            .download(
                |n, total| {
                    received += n as u64;
                    if let Some(size) = total.filter(|s| *s > 0) {
                        let pct = (received.saturating_mul(100) / size).min(99) as u8;
                        if pct != last {
                            last = pct;
                            let _ = progress.send(pct);
                        }
                    }
                },
                || {},
            )
            .await
            .map_err(|_| "download")?;
        let _ = progress.send(100);
        update.install(bytes).map_err(|_| "install")
    }
    #[cfg(not(windows))]
    {
        let _ = (app, version, progress);
        Err("unsupported")
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_github_repository_roots() {
        assert_eq!(
            repository("https://github.com/example/app/"),
            Some("https://github.com/example/app")
        );
        for invalid in [
            "",
            "http://github.com/a/b",
            "https://github.com.example/a/b",
            "https://github.com/a/b/releases",
            "https://github.com/a/..",
            "https://github.com/a/b?x",
        ] {
            assert!(repository(invalid).is_none());
        }
    }
}
