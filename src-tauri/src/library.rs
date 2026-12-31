use rusqlite::{params, Connection, OpenFlags};
use serde::{Deserialize, Serialize};
use tauri::Manager;
use tauri_plugin_fs::FsExt;
#[derive(Default)]
pub struct LastFile(std::sync::Mutex<Option<(std::path::PathBuf, Vec<u8>)>>);

pub fn remember(
    app: &tauri::AppHandle,
    path: &std::path::Path,
    roads: &[Road],
) -> Result<(), String> {
    let baseline = serde_json::to_vec(roads).map_err(|e| e.to_string())?;
    *app.state::<LastFile>().0.lock().unwrap() = Some((path.to_owned(), baseline));
    Ok(())
}

#[derive(Deserialize, Serialize, Debug, PartialEq)]
pub struct Road {
    pub(crate) id: String,
    pub(crate) title: String,
    stages: Vec<Stage>,
    #[serde(default)]
    annotations: Vec<serde_json::Value>,
    #[serde(default)]
    wires: Vec<serde_json::Value>,
}
#[derive(Deserialize, Serialize, Debug, PartialEq)]
struct Stage {
    id: String,
    title: String,
    description: String,
    #[serde(default)]
    deadline: String,
    #[serde(default)]
    priority: String,
    #[serde(default)]
    label: String,
    #[serde(default)]
    width: Option<f64>,
    x: f64,
    y: f64,
    tasks: Vec<Task>,
}
#[derive(Deserialize, Serialize, Debug, PartialEq)]
struct Task {
    #[serde(default)]
    subtasks: Vec<Subtask>,
    id: String,
    title: String,
    status: String,
    note: String,
    url: String,
    date: String,
}
#[derive(Deserialize, Serialize, Debug, PartialEq)]
struct Subtask {
    id: String,
    title: String,
    status: String,
    note: String,
    url: String,
    date: String,
}

#[cfg(test)]
fn write(db: &mut Connection, roads: &[Road]) -> rusqlite::Result<()> {
    let tx = db.transaction()?;
    replace(&tx, roads)?;
    tx.commit()
}
fn replace(tx: &rusqlite::Transaction<'_>, roads: &[Road]) -> rusqlite::Result<()> {
    tx.execute_batch("CREATE TABLE IF NOT EXISTS maps(id TEXT PRIMARY KEY,title TEXT,pos INTEGER);
CREATE TABLE IF NOT EXISTS stages(id TEXT PRIMARY KEY,map_id TEXT REFERENCES maps(id),title TEXT,description TEXT,x REAL,y REAL,pos INTEGER);
CREATE TABLE IF NOT EXISTS tasks(id TEXT PRIMARY KEY,stage_id TEXT REFERENCES stages(id),title TEXT,status TEXT CHECK(status IN ('План','В работе','Готово')),note TEXT,url TEXT,date TEXT,pos INTEGER);
CREATE INDEX IF NOT EXISTS stage_order ON stages(map_id,pos);
CREATE INDEX IF NOT EXISTS task_order ON tasks(stage_id,pos);
PRAGMA application_id=732902;
CREATE TABLE IF NOT EXISTS stage_details(id TEXT PRIMARY KEY REFERENCES stages(id),deadline TEXT,priority TEXT,label TEXT,width REAL);
CREATE TABLE IF NOT EXISTS drawings(id TEXT PRIMARY KEY REFERENCES maps(id),items TEXT);
CREATE TABLE IF NOT EXISTS subtasks(id TEXT PRIMARY KEY,task_id TEXT REFERENCES tasks(id),title TEXT,status TEXT CHECK(status IN ('План','В работе','Готово')),note TEXT,url TEXT,date TEXT,pos INTEGER);
CREATE INDEX IF NOT EXISTS subtask_order ON subtasks(task_id,pos);
CREATE TABLE IF NOT EXISTS wires(id TEXT PRIMARY KEY REFERENCES maps(id),items TEXT);
PRAGMA user_version=4;
DELETE FROM wires;
DELETE FROM subtasks;
DELETE FROM drawings; DELETE FROM stage_details;
DELETE FROM tasks; DELETE FROM stages; DELETE FROM maps;")?;
    for (i, r) in roads.iter().enumerate() {
        tx.execute("INSERT INTO maps VALUES(?,?,?)", params![r.id, r.title, i])?;
        tx.execute(
            "INSERT INTO drawings VALUES(?,?)",
            params![
                r.id,
                serde_json::Value::Array(r.annotations.clone()).to_string()
            ],
        )?;
        tx.execute(
            "INSERT INTO wires VALUES(?,?)",
            params![r.id, serde_json::Value::Array(r.wires.clone()).to_string()],
        )?;
        for (j, s) in r.stages.iter().enumerate() {
            tx.execute(
                "INSERT INTO stages VALUES(?,?,?,?,?,?,?)",
                params![s.id, r.id, s.title, s.description, s.x, s.y, j],
            )?;
            tx.execute(
                "INSERT INTO stage_details VALUES(?,?,?,?,?)",
                params![s.id, s.deadline, s.priority, s.label, s.width],
            )?;
            for (k, t) in s.tasks.iter().enumerate() {
                tx.execute(
                    "INSERT INTO tasks VALUES(?,?,?,?,?,?,?,?)",
                    params![t.id, s.id, t.title, t.status, t.note, t.url, t.date, k],
                )?;
                for (pos, child) in t.subtasks.iter().enumerate() {
                    tx.execute(
                        "INSERT INTO subtasks VALUES(?,?,?,?,?,?,?,?)",
                        params![
                            child.id,
                            t.id,
                            child.title,
                            child.status,
                            child.note,
                            child.url,
                            child.date,
                            pos
                        ],
                    )?;
                }
            }
        }
    }
    Ok(())
}
fn read(db: &Connection) -> rusqlite::Result<Vec<Road>> {
    let version = db.query_row("PRAGMA user_version", [], |r| r.get::<_, i32>(0))?;
    let old = version == 1;
    let mut sub = if version >= 3 {
        Some(db.prepare(
            "SELECT id,title,status,note,url,date FROM subtasks WHERE task_id=? ORDER BY pos",
        )?)
    } else {
        None
    };
    let mut maps = db.prepare(if old {
        "SELECT id,title,'[]','[]' FROM maps ORDER BY pos"
    } else if version<4{
        "SELECT id,title,COALESCE(items,'[]'),'[]' FROM maps LEFT JOIN drawings USING(id) ORDER BY pos"
    }else{
        "SELECT id,title,COALESCE(drawings.items,'[]'),COALESCE(wires.items,'[]') FROM maps LEFT JOIN drawings USING(id) LEFT JOIN wires USING(id) ORDER BY pos"
    })?;
    let mut stages =
        db.prepare(if old {"SELECT id,title,description,x,y,'','','',360.0 FROM stages WHERE map_id=? ORDER BY pos"} else {"SELECT id,title,description,x,y,COALESCE(deadline,''),COALESCE(priority,''),COALESCE(label,''),width FROM stages LEFT JOIN stage_details USING(id) WHERE map_id=? ORDER BY pos"})?;
    let mut tasks = db
        .prepare("SELECT id,title,status,note,url,date FROM tasks WHERE stage_id=? ORDER BY pos")?;
    let rows: Vec<Road> = maps
        .query_map([], |r| {
            let id: String = r.get(0)?;
            let children = stages
                .query_map([&id], |s| {
                    let sid: String = s.get(0)?;
                    let cards = tasks
                        .query_map([&sid], |t| {
                            let tid: String = t.get(0)?;
                            let subtasks = if let Some(stmt) = sub.as_mut() {
                                stmt.query_map([&tid], |c| {
                                    Ok(Subtask {
                                        id: c.get(0)?,
                                        title: c.get(1)?,
                                        status: c.get(2)?,
                                        note: c.get(3)?,
                                        url: c.get(4)?,
                                        date: c.get(5)?,
                                    })
                                })?
                                .collect::<rusqlite::Result<_>>()?
                            } else {
                                Vec::new()
                            };
                            Ok(Task {
                                subtasks,
                                id: t.get(0)?,
                                title: t.get(1)?,
                                status: t.get(2)?,
                                note: t.get(3)?,
                                url: t.get(4)?,
                                date: t.get(5)?,
                            })
                        })?
                        .collect::<rusqlite::Result<_>>()?;
                    Ok(Stage {
                        id: sid,
                        title: s.get(1)?,
                        description: s.get(2)?,
                        x: s.get(3)?,
                        y: s.get(4)?,
                        deadline: s.get(5)?,
                        priority: s.get(6)?,
                        label: s.get(7)?,
                        width: s.get(8)?,
                        tasks: cards,
                    })
                })?
                .collect::<rusqlite::Result<_>>()?;
            Ok(Road {
                id,
                title: r.get(1)?,
                wires: serde_json::from_str(&r.get::<_, String>(3)?)
                    .map_err(|_| rusqlite::Error::InvalidQuery)?,
                annotations: serde_json::from_str(&r.get::<_, String>(2)?)
                    .map_err(|_| rusqlite::Error::InvalidQuery)?,
                stages: children,
            })
        })?
        .collect::<rusqlite::Result<_>>()?;
    // Reject partial relational reads before a later autosave could erase orphaned rows.
    let stages = rows.iter().flat_map(|r| &r.stages);
    let tasks = stages.clone().flat_map(|s| &s.tasks);
    let counts: [(&str, usize); 3] = [
        ("SELECT count(*) FROM stages", stages.count()),
        ("SELECT count(*) FROM tasks", tasks.clone().count()),
        (
            "SELECT count(*) FROM subtasks",
            tasks.map(|t| t.subtasks.len()).sum(),
        ),
    ];
    for (sql, expected) in &counts[..if version >= 3 { 3 } else { 2 }] {
        if db.query_row(sql, [], |r| r.get::<_, usize>(0))? != *expected {
            return Err(rusqlite::Error::InvalidQuery);
        }
    }
    for road in &rows {
        let mut ids = std::collections::HashSet::new();
        for s in &road.stages {
            if !ids.insert(s.id.as_str()) || !s.x.is_finite() || !s.y.is_finite() {
                return Err(rusqlite::Error::InvalidQuery);
            }
        }
        for mark in &road.annotations {
            let id = mark["id"].as_str().ok_or(rusqlite::Error::InvalidQuery)?;
            if !ids.insert(id)
                || !mark["kind"].is_string()
                || !mark["content"].is_string()
                || ["x", "y", "w", "h"]
                    .iter()
                    .any(|key| !mark[*key].is_number())
                || ["label", "fill", "stroke"]
                    .iter()
                    .any(|key| !mark[*key].is_null() && !mark[*key].is_string())
                || ["rotation", "weight"]
                    .iter()
                    .any(|key| !mark[*key].is_null() && !mark[*key].is_number())
            {
                return Err(rusqlite::Error::InvalidQuery);
            }
        }
        for wire in &road.wires {
            if ["source", "target"]
                .iter()
                .any(|key| !wire[*key].is_string())
                || ["from", "to"].iter().any(|key| {
                    !matches!(
                        wire[*key].as_str(),
                        Some("top" | "bottom" | "left" | "right")
                    )
                })
            {
                return Err(rusqlite::Error::InvalidQuery);
            }
        }
    }
    Ok(rows)
}
#[tauri::command]
pub async fn library(
    app: tauri::AppHandle,
    path: std::path::PathBuf,
    roads: Option<Vec<Road>>,
    autosave: Option<bool>,
) -> Result<Vec<Road>, String> {
    if !app.fs_scope().is_allowed(&path)
        || !path.to_string_lossy().to_lowercase().ends_with(".sqlite")
    {
        return Err("Выберите файл .sqlite через меню Файл".into());
    }
    let mut history = crate::recovery::database(&app)?;
    if let Some(data) = roads {
        let state = app.state::<LastFile>();
        let guard = state.0.lock().unwrap();
        let same = guard.as_ref().filter(|(p, _)| p == &path);
        let baseline = if autosave == Some(true) || same.is_some() {
            Some(same.ok_or(CONFLICT)?.1.as_slice())
        } else {
            None
        };
        save_checked(&path, &data, baseline, &mut history)?;
        drop(guard);
        remember(&app, &path, &data)?;
        crate::recovery::record(&mut history, &path.to_string_lossy(), &data)?;
        Ok(vec![])
    } else {
        let data = load_existing(&path)?;
        crate::recovery::record(&mut history, &path.to_string_lossy(), &data)?;
        remember(&app, &path, &data)?;
        Ok(data)
    }
}
const CONFLICT: &str = "Файл изменён или перемещён. Используйте «Сохранить как».";
fn save_checked(
    path: &std::path::Path,
    data: &[Road],
    baseline: Option<&[u8]>,
    history: &mut Connection,
) -> Result<(), String> {
    if data.is_empty() {
        return Err("В файле нет карт".into());
    }
    let exists = path.exists();
    if baseline.is_some() && !exists {
        return Err(CONFLICT.into());
    }
    let mut db = connect(path, true)?;
    let err = |e: rusqlite::Error| e.to_string();
    // Check and replace under one SQLite writer lock, including WAL changes.
    let tx = db
        .transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)
        .map_err(err)?;
    if exists {
        let previous = read(&tx).map_err(err)?;
        if let Some(expected) = baseline {
            if serde_json::to_vec(&previous).map_err(|e| e.to_string())? != expected {
                return Err(CONFLICT.into());
            }
        }
        if !previous.is_empty() {
            crate::recovery::record(history, &path.to_string_lossy(), &previous)?;
        }
    }
    replace(&tx, data).map_err(err)?;
    tx.commit().map_err(err)
}
pub fn load_existing(path: &std::path::Path) -> Result<Vec<Road>, String> {
    let mut db = connect(path, false)?;
    let tx = db.transaction().map_err(|e| e.to_string())?;
    read(&tx).map_err(|e| e.to_string())
}
fn connect(path: &std::path::Path, writable: bool) -> Result<Connection, String> {
    let fresh = !path.exists();
    let flags = if writable {
        OpenFlags::SQLITE_OPEN_READ_WRITE | OpenFlags::SQLITE_OPEN_CREATE
    } else {
        OpenFlags::SQLITE_OPEN_READ_ONLY
    };
    let err = |e: rusqlite::Error| e.to_string();
    let db = Connection::open_with_flags(path, flags).map_err(err)?;
    db.execute_batch("PRAGMA trusted_schema=OFF; PRAGMA foreign_keys=ON;")
        .map_err(err)?;
    if !fresh
        && (db
            .query_row("PRAGMA application_id", [], |r| r.get::<_, i32>(0))
            .map_err(err)?
            != 732902
            || !(1..=4).contains(
                &db.query_row("PRAGMA user_version", [], |r| r.get::<_, i32>(0))
                    .map_err(err)?,
            ))
    {
        return Err("Неизвестный формат библиотеки".into());
    }
    Ok(db)
}
#[test]
fn roundtrip() {
    let mut db = Connection::open_in_memory().unwrap();
    let mut roads:Vec<Road>=serde_json::from_str(r#"[{"id":"a","title":"Путь","wires":[{"source":"b","target":"diamond","from":"top","to":"left","dashed":true}],"annotations":[{"id":"diamond","kind":"3","x":10,"y":20,"w":180,"h":110,"content":"","label":"Запуск?"}],"stages":[{"id":"b","title":"Шаг","deadline":"2026-10-23","priority":"Высокий","label":"Автор","width":536,"description":"Д","x":-5,"y":1.5,"tasks":[{"id":"c","title":"Т","status":"Готово","note":"н","url":"u","date":"2026-01-02","subtasks":[{"id":"d","title":"Проверка","status":"Готово","note":"текст","url":"url","date":"2026-01-01"}]}]}]}]"#).unwrap();
    write(&mut db, &roads).unwrap();
    assert_eq!(read(&db).unwrap(), roads);
    db.execute_batch("DELETE FROM wires; DELETE FROM drawings; DELETE FROM stage_details;")
        .unwrap();
    let recovered = read(&db).unwrap();
    assert_eq!(recovered[0].stages[0].tasks, roads[0].stages[0].tasks);
    assert!(recovered[0].wires.is_empty());
    db.execute_batch("INSERT INTO drawings VALUES('a','[null]')")
        .unwrap();
    assert!(read(&db).is_err());
    db.execute_batch("DELETE FROM drawings").unwrap();
    roads.push(serde_json::from_str(r#"{"id":"a","title":"","stages":[]}"#).unwrap());
    assert!(write(&mut db, &roads).is_err());
    assert_eq!(read(&db).unwrap().len(), 1);
}
#[test]
fn conflict_and_crash_recovery() {
    let dir = std::env::temp_dir().join(format!("rosenzu-audit-{}", std::process::id()));
    let mut history = crate::recovery::open(dir.clone()).unwrap();
    let path = dir.join("map.sqlite");
    let mut roads: Vec<Road> =
        serde_json::from_str(r#"[{"id":"a","title":"First","stages":[]}]"#).unwrap();
    save_checked(&path, &roads, None, &mut history).unwrap();
    let initial = serde_json::to_vec(&roads).unwrap();
    {
        let db = connect(&path, true).unwrap();
        db.execute_batch("BEGIN IMMEDIATE; DELETE FROM maps;")
            .unwrap_err();
    }
    // Simulate process termination after an uncommitted edit.
    {
        let db = connect(&path, true).unwrap();
        db.execute_batch("BEGIN IMMEDIATE; UPDATE maps SET title='Lost';")
            .unwrap();
    }
    assert_eq!(load_existing(&path).unwrap(), roads);
    roads[0].title = "Second".into();
    save_checked(&path, &roads, Some(&initial), &mut history).unwrap();
    assert_eq!(
        save_checked(&path, &roads, Some(&initial), &mut history).unwrap_err(),
        CONFLICT
    );
    assert_eq!(load_existing(&path).unwrap(), roads);
    drop(history);
    std::fs::remove_file(&path).unwrap();
    std::fs::remove_file(dir.join("history.db")).unwrap();
    std::fs::remove_dir(dir).unwrap();
}
#[test]
fn existing_examples_roundtrip_in_memory() {
    let dir = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../examples");
    if !dir.is_dir() {
        return;
    }
    for path in std::fs::read_dir(dir)
        .unwrap()
        .flatten()
        .map(|f| f.path())
        .filter(|p| p.extension().is_some_and(|x| x == "sqlite"))
    {
        let original = load_existing(&path).unwrap_or_else(|e| panic!("{}: {e}", path.display()));
        let mut copy = Connection::open_in_memory().unwrap();
        write(&mut copy, &original).unwrap();
        assert!(read(&copy).unwrap() == original, "{}", path.display());
    }
}
#[test]
fn legacy_upgrade() {
    let mut db = Connection::open_in_memory().unwrap();
    db.execute_batch("PRAGMA user_version=1;
CREATE TABLE maps(id TEXT PRIMARY KEY,title TEXT,pos INTEGER);
CREATE TABLE stages(id TEXT PRIMARY KEY,map_id TEXT,title TEXT,description TEXT,x REAL,y REAL,pos INTEGER);
CREATE TABLE tasks(id TEXT PRIMARY KEY,stage_id TEXT,title TEXT,status TEXT,note TEXT,url TEXT,date TEXT,pos INTEGER);
INSERT INTO maps VALUES('m','Map',0); INSERT INTO stages VALUES('a','m','A','',0,0,0);").unwrap();
    let mut data = read(&db).unwrap();
    assert_eq!(data[0].stages[0].width, Some(360.0));
    data[0].stages[0].priority = "Высокий".into();
    write(&mut db, &data).unwrap();
    assert_eq!(read(&db).unwrap(), data);
    db.execute_batch("DROP TABLE wires; PRAGMA user_version=3;")
        .unwrap();
    assert_eq!(read(&db).unwrap(), data);
    write(&mut db, &data).unwrap();
    assert_eq!(read(&db).unwrap(), data);
    db.execute_batch("DROP TABLE subtasks; PRAGMA user_version=2;")
        .unwrap();
    assert_eq!(read(&db).unwrap(), data);
    write(&mut db, &data).unwrap();
    assert_eq!(read(&db).unwrap(), data);
}
