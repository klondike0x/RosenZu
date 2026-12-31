use crate::library::Road;
use rusqlite::{params, Connection, OptionalExtension};
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use tauri::Manager;
use tauri_plugin_fs::FsExt;

pub(crate) fn open(dir: PathBuf) -> Result<Connection, String> {
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let db = Connection::open(dir.join("history.db")).map_err(|e| e.to_string())?;
    db.execute_batch("PRAGMA trusted_schema=off;
 CREATE TABLE IF NOT EXISTS versions(id INTEGER PRIMARY KEY AUTOINCREMENT,path TEXT NOT NULL, stamp INTEGER NOT NULL,title TEXT NOT NULL,content TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS trash(id INTEGER PRIMARY KEY AUTOINCREMENT,stamp INTEGER NOT NULL,title TEXT NOT NULL,content TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS activity(road TEXT,day TEXT,edits INTEGER,PRIMARY KEY(road,day));
 CREATE TABLE IF NOT EXISTS recent(path TEXT PRIMARY KEY,stamp INTEGER);
 CREATE TABLE IF NOT EXISTS session(id INTEGER PRIMARY KEY CHECK(id=1),version INTEGER NOT NULL);").map_err(|e|e.to_string())?;
    Ok(db)
}
pub fn database(app: &tauri::AppHandle) -> Result<Connection, String> {
    open(app.path().app_local_data_dir().map_err(|e| e.to_string())?)
}
pub fn record(db: &mut Connection, path: &str, data: &[Road]) -> Result<(), String> {
    if data.is_empty() {
        return Err("В файле нет карт".into());
    }
    let content = serde_json::to_string(data).map_err(|e| e.to_string())?;
    let err = |e: rusqlite::Error| e.to_string();
    let tx = db.transaction().map_err(err)?;
    let same = tx
        .query_row(
            "SELECT id,content=? FROM versions WHERE path=? ORDER BY id DESC LIMIT 1",
            params![content, path],
            |r| Ok((r.get::<_, i64>(0)?, r.get::<_, bool>(1)?)),
        )
        .optional()
        .map_err(err)?;
    let version = if let Some((id, true)) = same {
        id
    } else {
        let previous: Option<String> = tx
            .query_row(
                "SELECT content FROM versions WHERE path=? ORDER BY id DESC LIMIT 1",
                [path],
                |r| r.get(0),
            )
            .optional()
            .map_err(err)?;
        let prior: Vec<Road> = previous
            .as_deref()
            .and_then(|s| serde_json::from_str(s).ok())
            .unwrap_or_default();
        for road in data.iter().filter(|road| !prior.contains(road)) {
            tx.execute("INSERT INTO activity VALUES(?,date('now','localtime'),1) ON CONFLICT(road,day) DO UPDATE SET edits=edits+1", [&road.id]).map_err(err)?;
        }
        tx.execute(
            "INSERT INTO versions(path,stamp,title,content) VALUES(?,unixepoch(),?,?)",
            params![path, data[0].title, content],
        )
        .map_err(err)?;
        tx.last_insert_rowid()
    };
    tx.execute("INSERT OR REPLACE INTO session VALUES(1,?)", [version])
        .map_err(err)?;
    if !path.is_empty() {
        tx.execute(
            "INSERT OR REPLACE INTO recent VALUES(?,unixepoch())",
            [path],
        )
        .map_err(err)?;
    }
    tx.execute("DELETE FROM versions WHERE path=?1 AND id NOT IN (SELECT id FROM versions WHERE path=?1 ORDER BY id DESC LIMIT 11)
 AND id NOT IN (SELECT MAX(id) FROM versions WHERE path=?1 AND stamp>=unixepoch('-14 days') GROUP BY date(stamp,'unixepoch','localtime'))",[path]).map_err(err)?;
    tx.commit().map_err(err)
}
#[tauri::command]
pub async fn save_draft(app: tauri::AppHandle, roads: Vec<Road>) -> Result<(), String> {
    record(&mut database(&app)?, "", &roads)
}
#[tauri::command]
pub async fn list_versions(app: tauri::AppHandle) -> Result<Vec<Value>, String> {
    let db = database(&app)?;
    let mut stmt = db
        .prepare("SELECT id,path,stamp,title FROM versions ORDER BY id DESC")
        .map_err(|e| e.to_string())?;
    let rows=stmt.query_map([],|r|Ok(json!({"id":r.get::<_,i64>(0)?,"path":r.get::<_,String>(1)?,"stamp":r.get::<_,i64>(2)?,"title":r.get::<_,String>(3)?}))).map_err(|e|e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())
}
fn snapshot(db: &Connection, id: Option<i64>) -> Result<Option<(String, Vec<Road>)>, String> {
    let row=db.query_row("SELECT path,content FROM versions WHERE id=COALESCE(?1,(SELECT version FROM session WHERE id=1))",[id],|r|Ok((r.get::<_,String>(0)?,r.get::<_,String>(1)?))).optional().map_err(|e|e.to_string())?;
    row.map(|(path, data)| {
        serde_json::from_str(&data)
            .map(|roads| (path, roads))
            .map_err(|e| e.to_string())
    })
    .transpose()
}
#[tauri::command]
pub async fn restore_version(
    app: tauri::AppHandle,
    id: Option<i64>,
) -> Result<Option<Value>, String> {
    let Some((path, roads)) = snapshot(&database(&app)?, id)? else {
        return Ok(None);
    };
    if id.is_none() && !path.is_empty() {
        let p = Path::new(&path);
        if p.is_file()
            && p.extension()
                .is_some_and(|s| s.eq_ignore_ascii_case("sqlite"))
        {
            if let Ok(actual) = crate::library::load_existing(p) {
                if !actual.is_empty() {
                    app.fs_scope().allow_file(p).map_err(|e| e.to_string())?;
                    crate::library::remember(&app, p, &actual)?;
                    return Ok(Some(json!({"path":path,"roads":actual})));
                }
            }
        }
    }
    Ok(Some(
        json!({"path":"","roads":roads,"missing":id.is_none()&&!path.is_empty()}),
    ))
}

#[tauri::command]
pub fn recent_files(app: tauri::AppHandle) -> Result<Vec<Value>, String> {
    let db = database(&app)?;
    let mut stmt=db.prepare("SELECT MAX(v.id),v.path FROM versions v LEFT JOIN recent r ON r.path=v.path WHERE v.path<>'' GROUP BY v.path ORDER BY COALESCE(r.stamp,MAX(v.stamp)) DESC,MAX(v.id) DESC LIMIT 10").map_err(|e|e.to_string())?;
    let rows = stmt
        .query_map([], |r| {
            Ok(json!({"id":r.get::<_,i64>(0)?,"path":r.get::<_,String>(1)?}))
        })
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())
}
#[tauri::command]
pub async fn open_recent(app: tauri::AppHandle, id: i64) -> Result<Value, String> {
    let mut db = database(&app)?;
    let path: String = db
        .query_row(
            "SELECT path FROM versions WHERE id=? AND path<>''",
            [id],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;
    let p = Path::new(&path);
    if !p.is_file()
        || !p
            .extension()
            .is_some_and(|s| s.eq_ignore_ascii_case("sqlite"))
    {
        return Err("Файл недоступен. Проверьте резервные копии.".into());
    }
    let roads = crate::library::load_existing(p)?;
    app.fs_scope().allow_file(p).map_err(|e| e.to_string())?;
    record(&mut db, &path, &roads)?;
    crate::library::remember(&app, p, &roads)?;
    Ok(json!({"path":path,"roads":roads}))
}
#[tauri::command]
pub fn map_activity(app: tauri::AppHandle, id: String) -> Result<Value, String> {
    let db = database(&app)?;
    db.query_row("SELECT json_group_object(day,edits) FROM activity WHERE road=? AND day>=date('now','localtime','-6 days')",[id],|r|r.get::<_,String>(0)).map_err(|e|e.to_string()).and_then(|s|serde_json::from_str(&s).map_err(|e|e.to_string()))
}
fn bin(db: &Connection, op: &str, id: Option<i64>, road: Option<Road>) -> Result<Value, String> {
    let err = |e: rusqlite::Error| e.to_string();
    match op {
        "put" => {
            let r = road.ok_or("Missing map")?;
            db.execute(
                "INSERT INTO trash VALUES(NULL,unixepoch(),?,?)",
                params![
                    r.title,
                    serde_json::to_string(&r).map_err(|e| e.to_string())?
                ],
            )
            .map_err(err)?;
            Ok(Value::Null)
        }
        "list" => {
            let mut stmt = db
                .prepare("SELECT id,stamp,title FROM trash ORDER BY id DESC")
                .map_err(err)?;
            let rows=stmt.query_map([],|r|Ok(json!({"id":r.get::<_,i64>(0)?,"stamp":r.get::<_,i64>(1)?,"title":r.get::<_,String>(2)?}))).map_err(err)?;
            Ok(Value::Array(
                rows.collect::<Result<Vec<_>, _>>().map_err(err)?,
            ))
        }
        "get" => {
            let data: String = db
                .query_row("SELECT content FROM trash WHERE id=?", [id], |r| r.get(0))
                .map_err(err)?;
            serde_json::from_str(&data).map_err(|e| e.to_string())
        }
        "purge" => {
            db.execute("DELETE FROM trash WHERE id=?", [id])
                .map_err(err)?;
            Ok(Value::Null)
        }
        _ => Err("Unknown operation".into()),
    }
}
#[tauri::command]
pub async fn map_bin(
    app: tauri::AppHandle,
    op: String,
    id: Option<i64>,
    road: Option<Road>,
) -> Result<Value, String> {
    bin(&database(&app)?, &op, id, road)
}
#[test]
fn trash_roundtrip() {
    let dir = std::env::temp_dir().join(format!("rosenzu-bin-{}", std::process::id()));
    let db = open(dir.clone()).unwrap();
    let road: Road = serde_json::from_str(r#"{"id":"a","title":"Test","stages":[]}"#).unwrap();
    bin(&db, "put", None, Some(road)).unwrap();
    drop(db);
    let db = open(dir.clone()).unwrap();
    let id = bin(&db, "list", None, None).unwrap()[0]["id"].as_i64();
    assert_eq!(bin(&db, "get", id, None).unwrap()["title"], "Test");
    bin(&db, "purge", id, None).unwrap();
    assert_eq!(bin(&db, "list", None, None).unwrap(), json!([]));
    drop(db);
    std::fs::remove_file(dir.join("history.db")).unwrap();
    std::fs::remove_dir(dir).unwrap();
}
#[test]
fn history_is_bounded_and_restorable() {
    let dir = std::env::temp_dir().join(format!("rosenzu-history-test-{}", std::process::id()));
    let mut db = open(dir.clone()).unwrap();
    let mut roads: Vec<Road> =
        serde_json::from_str(r#"[{"id":"a","title":"draft","stages":[]}]"#).unwrap();
    record(&mut db, "", &roads).unwrap();
    for i in 0..15 {
        roads[0].title = i.to_string();
        record(&mut db, "a.sqlite", &roads).unwrap();
    }
    record(&mut db, "a.sqlite", &roads).unwrap();
    assert_eq!(snapshot(&db, None).unwrap().unwrap().1, roads);
    assert_eq!(snapshot(&db, Some(1)).unwrap().unwrap().1[0].title, "draft");
    assert!(snapshot(&db, Some(2)).unwrap().is_none());
    assert_eq!(
        db.query_row("SELECT count(*) FROM versions", [], |r| r.get::<_, i64>(0))
            .unwrap(),
        12
    );
    drop(db);
    std::fs::remove_file(dir.join("history.db")).unwrap();
    std::fs::remove_dir(dir).unwrap();
}
