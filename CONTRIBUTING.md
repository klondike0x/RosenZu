# Contributing to RosenZu

Use Windows x64, WebView2, Node.js 22, Rust stable and the MSVC build tools. Start from the root of the project.

```powershell
npm ci
npm run typecheck
npm run lint
npm run format:check
npm test
npm run build
cargo test --locked --manifest-path src-tauri/Cargo.toml --release --lib
```

Run `npm run tauri dev` for the desktop editor. The React entry point is `src/main.tsx` and the current workspace lives in `src/Board.tsx`. File ownership and transactions live in `src-tauri/src/library.rs`. Local history and Trash live in `src-tauri/src/recovery.rs`.

- Reproduce issues on a disposable copy. Describe expected and actual behavior and include a regression test when possible.
- Check keyboard navigation, both languages, both themes and reduced motion. Keep user text unchanged when switching languages.
- For storage changes, test older SQLite versions, interrupted writes, reopening and conflicts between windows. Never commit personal files, session descriptors or build output.
- For agent changes, verify denied access, read-only mode, stale revisions, review and revocation. See [MCP setup](MCP.md).
- Include screenshots for visual changes. Remove personal data and paths before sharing.

By contributing you agree to distribute your changes under GPL-3.0-or-later.
