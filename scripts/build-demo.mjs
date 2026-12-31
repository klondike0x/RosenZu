import { DatabaseSync } from 'node:sqlite';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { build } from 'vite';
export async function buildDemo(library, slug, title, html = slug) {
  const path = 'examples/' + slug + '.sqlite';
  if (!existsSync(path)) {
    const db = new DatabaseSync(path);
    const sql = readFileSync('src-tauri/src/library.rs', 'utf8').match(
      /CREATE TABLE IF NOT EXISTS maps[^"]+/,
    )[0];
    db.exec('BEGIN;' + sql);
    library.forEach((road, index) => {
      db.prepare('INSERT INTO maps VALUES (?,?,?)').run(road.id, road.title, index);
      db.prepare('INSERT INTO wires VALUES(?,?)').run(road.id, JSON.stringify(road.wires ?? []));
      db.prepare('INSERT INTO drawings VALUES(?,?)').run(road.id, JSON.stringify(road.annotations));
      road.stages.forEach((s, i) => {
        db.prepare('INSERT INTO stages VALUES (?,?,?,?,?,?,?)').run(
          s.id,
          road.id,
          s.title,
          s.description,
          s.x,
          s.y,
          i,
        );
        db.prepare('INSERT INTO stage_details VALUES(?,?,?,?,?)').run(
          s.id,
          s.deadline,
          s.priority,
          s.label,
          s.width ?? 510,
        );
        s.tasks.forEach((t, j) => {
          db.prepare('INSERT INTO tasks VALUES (?,?,?,?,?,?,?,?)').run(
            t.id,
            s.id,
            t.title,
            t.status,
            t.note,
            t.url,
            t.date,
            j,
          );
          t.subtasks?.forEach((c, k) =>
            db
              .prepare('INSERT INTO subtasks VALUES(?,?,?,?,?,?,?,?)')
              .run(c.id, t.id, c.title, c.status, c.note, c.url, c.date, k),
          );
        });
      });
    });
    db.exec('COMMIT');
    console.log(
      db.prepare('select count(*) n from tasks').get(),
      db.prepare('pragma integrity_check').get(),
    );
    db.close();
  }
  const result = await build({
    configFile: false,
    resolve: { alias: { '@': process.cwd() + '/src' } },
    esbuild: { jsx: 'automatic' },
    plugins: [
      {
        name: 'example',
        enforce: 'pre',
        transform(src, id) {
          if (id.endsWith('/Board.tsx'))
            return src
              .replace('createHistory([blank()])', 'createHistory(' + JSON.stringify(library) + ')')
              .replace("const [path, file] = useState('')", "const [path, file] = useState('')")
              .replace("'Без файла'", "'Демо · без записи'")
              .replace('maxZoom: 1', 'maxZoom: 1, padding: 0.06');
        },
      },
    ],
    build: {
      assetsInlineLimit: 100000,
      write: false,
      rollupOptions: { input: 'src/main.tsx', output: { inlineDynamicImports: true } },
    },
  });
  const js = result.output.find((x) => x.type === 'chunk').code;
  const css = result.output.find((x) => x.fileName.endsWith('.css')).source;
  writeFileSync(
    'examples/' + html + '.html',
    '<!doctype html><meta charset=utf-8><title>' +
      title +
      ' • Демо</title><style>' +
      css +
      '</style><div id=root></div><script type=module>' +
      js.replaceAll('</script', '<\\/script') +
      ';if(location.hash==="#detail")setTimeout(()=>document.querySelector(".sub")?.click(),500)</script>',
  );
}
