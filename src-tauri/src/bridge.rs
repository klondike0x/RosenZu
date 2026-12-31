use serde_json::{json, Value};
use std::{
    fs,
    io::{self, BufRead, BufReader, Read, Write},
    net::{TcpListener, TcpStream},
    path::PathBuf,
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};

struct Session {
    token: String,
    snapshot: Value,
    proposal: Option<Value>,
    writable: bool,
    expires: Instant,
    descriptor: PathBuf,
}
impl Drop for Session {
    fn drop(&mut self) {
        if fs::read_to_string(&self.descriptor).is_ok_and(|s| s.ends_with(&self.token)) {
            let _ = fs::remove_file(&self.descriptor);
        }
    }
}
type Shared = Arc<Mutex<Option<Session>>>;
#[derive(Default)]
pub struct Access(Shared);

#[tauri::command]
pub fn mcp_path() -> Result<String, String> {
    let path = std::env::current_exe()
        .map_err(|e| e.to_string())?
        .with_file_name(if cfg!(windows) {
            "rosenzu-mcp.exe"
        } else {
            "rosenzu-mcp"
        });
    if !path.is_file() {
        return Err("Рядом с программой не найден rosenzu-mcp.exe".into());
    }
    Ok(path.display().to_string())
}

#[tauri::command]
pub fn mcp_open(
    access: tauri::State<Access>,
    preferred_port: u16,
    token: String,
    snapshot: Value,
) -> Result<u16, String> {
    start(
        &access.0,
        preferred_port,
        token,
        snapshot,
        std::env::var_os("LOCALAPPDATA")
            .map(PathBuf::from)
            .ok_or("Нет папки LocalAppData")?
            .join("app.rosenzu.desktop"),
    )
    .map_err(|e| e.to_string())
}
fn start(
    shared: &Shared,
    preferred: u16,
    token: String,
    snapshot: Value,
    dir: PathBuf,
) -> io::Result<u16> {
    if token.len() != 36 || snapshot.to_string().len() > 1_500_000 {
        return Err(io::Error::other("Карта слишком велика для доступа по MCP"));
    }
    fs::create_dir_all(&dir)?;
    let descriptor = dir.join("mcp.session");
    let mut state = shared.lock().unwrap();
    if let Ok(old) = fs::read_to_string(&descriptor) {
        if let Some((p, _)) = old.split_once(' ') {
            if let Ok(port) = p.parse::<u16>() {
                if TcpStream::connect_timeout(
                    &([127, 0, 0, 1], port).into(),
                    Duration::from_millis(100),
                )
                .is_ok()
                {
                    return Err(io::Error::other("В другом окне уже открыт доступ к карте"));
                }
            }
        }
    }
    let listener = TcpListener::bind(("127.0.0.1", preferred))?;
    listener.set_nonblocking(true)?;
    let port = listener.local_addr()?.port();
    fs::write(&descriptor, format!("{port} {token}"))?;
    *state = Some(Session {
        token: token.clone(),
        snapshot,
        proposal: None,
        writable: false,
        expires: Instant::now() + Duration::from_secs(900),
        descriptor,
    });
    drop(state);
    let shared = shared.clone();
    std::thread::spawn(move || loop {
        {
            let mut lock = shared.lock().unwrap();
            let Some(s) = lock.as_ref() else { break };
            if s.token != token {
                break;
            }
            if s.expires <= Instant::now() {
                *lock = None;
                break;
            }
        }
        match listener.accept() {
            Ok((mut stream, _)) => {
                let _ = answer(&mut stream, &shared, &token);
            }
            Err(_) => std::thread::sleep(Duration::from_millis(65)),
        }
    });
    Ok(port)
}
#[tauri::command]
pub fn mcp_control(
    access: tauri::State<Access>,
    token: String,
    enabled: bool,
) -> Result<(), String> {
    let mut lock = access.0.lock().unwrap();
    let s = lock
        .as_mut()
        .filter(|s| s.token == token)
        .ok_or("Сеанс завершён")?;
    if s.expires <= Instant::now() {
        return Err("Сеанс завершён".into());
    }
    s.writable = enabled;
    if !enabled {
        s.proposal = None
    }
    Ok(())
}
fn answer(stream: &mut TcpStream, shared: &Shared, token: &str) -> io::Result<()> {
    stream.set_read_timeout(Some(Duration::from_secs(2)))?;
    stream.set_write_timeout(Some(Duration::from_secs(2)))?;
    let mut line = String::new();
    BufReader::new(stream.take(512_000)).read_line(&mut line)?;
    let req: Value = serde_json::from_str(&line)?;
    if req["token"] != token {
        return Ok(());
    }
    let result = {
        let mut lock = shared.lock().unwrap();
        let Some(s) = lock.as_mut() else {
            return Ok(());
        };
        if s.token != token || Instant::now() >= s.expires {
            return Ok(());
        }
        match req["name"].as_str() {
            Some("read_map") => json!({"map":s.snapshot,"canPropose":s.writable}),
            Some("propose_plan") if !s.writable => {
                json!({"error":"Включено только чтение. Владелец карты может разрешить предложения в окне ИИ-агенты."})
            }
            Some("propose_plan") if req["arguments"]["revision"] != s.snapshot["revision"] => {
                json!({"error":"Сессия изменилась. Сначала вызовите read_map."})
            }
            Some("propose_plan")
                if s.proposal.is_none() && req["arguments"]["stages"].is_array() =>
            {
                s.proposal = Some(req["arguments"].clone());
                json!({"status":"Передано в RosenZu для проверки. Изменения ещё не применены."})
            }
            _ => json!({"error":"План уже передан или запрос некорректен."}),
        }
    };
    writeln!(stream, "{result}")
}
#[tauri::command]
pub fn mcp_close(access: tauri::State<Access>, token: String) {
    let mut lock = access.0.lock().unwrap();
    if lock.as_ref().is_some_and(|s| s.token == token) {
        *lock = None
    }
}
#[tauri::command]
pub fn mcp_poll(access: tauri::State<Access>, token: String) -> Result<Option<Value>, String> {
    let lock = access.0.lock().unwrap();
    lock.as_ref()
        .filter(|s| s.token == token && s.expires > Instant::now())
        .map(|s| s.proposal.clone())
        .ok_or_else(|| "Сеанс завершён. Откройте доступ повторно.".into())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::process::{Command, Stdio};
    #[test]
    #[ignore = "requires a built rosenzu-mcp supplied in ROSENZU_TEST_MCP"]
    fn stdio_session() {
        let tmp = std::env::temp_dir().join(format!("rosenzu-test-{}", std::process::id()));
        let mut client = Command::new(std::env::var_os("ROSENZU_TEST_MCP").unwrap())
            .env("LOCALAPPDATA", &tmp)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .spawn()
            .unwrap();
        let mut stdin = client.stdin.take().unwrap();
        let mut reader = BufReader::new(client.stdout.take().unwrap());
        let mut request = |method: &str, params: Value| {
            writeln!(
                stdin,
                "{}",
                json!({"jsonrpc":"2.0","id":1,"method":method,"params":params})
            )
            .unwrap();
            let mut line = String::new();
            reader.read_line(&mut line).unwrap();
            serde_json::from_str::<Value>(&line).unwrap()["result"].clone()
        };
        assert_eq!(
            request("initialize", json!({"protocolVersion":"2025-06-18"}))["serverInfo"]["name"],
            "rosenzu"
        );
        assert_eq!(
            request("tools/list", json!({}))["tools"]
                .as_array()
                .unwrap()
                .len(),
            2
        );
        let read = json!({"name":"read_map","arguments":{}});
        let plan = json!({"name":"propose_plan","arguments":{"revision":"test","stages":[{"key":"a","title":"Старт"}]}});
        assert_eq!(request("tools/call", read.clone())["isError"], true);
        let shared = Shared::default();
        let dir = tmp.join("app.rosenzu.desktop");
        start(
            &shared,
            0,
            "f".repeat(36),
            json!({"revision":"test","title":"Пример"}),
            dir.clone(),
        )
        .unwrap();
        assert!(request("tools/call", read.clone())["content"][0]["text"]
            .as_str()
            .unwrap()
            .contains("Пример"));
        assert_eq!(request("tools/call", plan.clone())["isError"], true);
        shared.lock().unwrap().as_mut().unwrap().writable = true;
        let mut stale = plan.clone();
        stale["arguments"]["revision"] = json!("previous");
        assert_eq!(request("tools/call", stale)["isError"], true);
        assert!(shared.lock().unwrap().as_ref().unwrap().proposal.is_none());
        assert_eq!(request("tools/call", plan.clone())["isError"], false);
        assert_eq!(request("tools/call", plan)["isError"], true);
        assert!(shared.lock().unwrap().as_ref().unwrap().proposal.is_some());
        *shared.lock().unwrap() = None;
        assert_eq!(request("tools/call", read)["isError"], true);
        drop(stdin);
        assert!(client.wait().unwrap().success());
        fs::remove_dir(dir).unwrap();
        fs::remove_dir(tmp).unwrap();
    }
}
