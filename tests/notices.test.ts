import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const read = (file: string) => readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const notices = read('THIRD_PARTY_NOTICES.md');
const [index, texts] = notices.split('## License texts and credits\n');

it('lists every locked npm and Cargo dependency with a link to its notices', () => {
  const expected = new Set<string>();
  const packages: Record<string, { version: string }> = JSON.parse(
    read('package-lock.json'),
  ).packages;
  for (const [path, { version }] of Object.entries(packages)) {
    if (path)
      expected.add(
        'https://www.npmjs.com/package/' + path.split('node_modules/').pop() + '/v/' + version,
      );
  }
  for (const entry of read('src-tauri/Cargo.lock').split('[[package]]').slice(1)) {
    const name = entry.match(/^name = "(.+)"/m)?.[1];
    const version = entry.match(/^version = "(.+)"/m)?.[1];
    if (name !== 'rosenzu') expected.add('https://crates.io/crates/' + name + '/' + version);
  }
  const links = Array.from(
    index.matchAll(/^\| \[.+?\]\((https:\/\/(?:www\.npmjs\.com|crates\.io)\/[^)]+)\) .*\[N\d+\]/gm),
    (m) => m[1],
  );
  expect(links.sort()).toEqual([...expected].sort());
  const anchors = new Set(Array.from(texts.matchAll(/^### (N\d+)$/gm), (m) => m[1]));
  const references = new Set(Array.from(index.matchAll(/\[(N\d+)\]\(#n\d+\)/g), (m) => m[1]));
  expect(anchors).toEqual(references);
});

it('keeps both font attributions and a single copy of their shared terms', () => {
  for (const name of ['caveat', 'manrope']) {
    const [credit, ...terms] = read('node_modules/@fontsource-variable/' + name + '/LICENSE')
      .trim()
      .split('\n');
    expect(texts).toContain(credit);
    expect(texts).toContain(
      terms
        .join('\n')
        .replace(/[ \t]+$/gm, '')
        .trim(),
    );
  }
  expect(texts.match(/^SIL OPEN FONT LICENSE Version 1\.1/gm)).toHaveLength(1);
});
