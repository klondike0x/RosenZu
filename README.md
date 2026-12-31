<div align="center">

<img src="src-tauri/icons/128x128@2x.png" width="96" alt="RosenZu icon" />

# RosenZu

**An open-source desktop app for roadmaps you can hand over as a file.**

[Русская версия](docs/README.ru.md) · [GPL-3.0-or-later](LICENSE)

</div>

A local roadmap editor for Windows. Organize a project into stages, branch tasks into parallel work and track completion. No account is required.

[![RosenZu demo — open a stage, complete subtasks and explore export options](examples/rosenzu-demo.gif)](examples/sky-post.png)

**Windows x64** · **EN / RU** · [GitHub Releases](https://github.com/klondike0x/RosenZu/releases) · [Changelog](docs/CHANGELOG.md)

Install WebView2 Runtime before using RosenZu. Choose the MSI installer, NSIS installer or portable ZIP. The packages do not download the runtime.

[Documentation](docs/README.md) · [Connect Codex](docs/MCP.md) · [Security](docs/SECURITY.md) · [Contributing](docs/CONTRIBUTING.md)

## Getting started

On Windows, the close button and Alt+F4 hide RosenZu in the system tray by default. Click the tray icon to restore the window or right-click and choose **Quit RosenZu** to exit. You can turn off **Minimize to tray on close** in Settings.

Choose Example or Templates to explore a game, an app, a learning plan or a product launch.

| Action                   | Shortcut       |
| ------------------------ | -------------- |
| Find a command or stage  | Ctrl + K       |
| Box select               | Shift + drag   |
| Skip snapping            | Alt + drag     |
| Toggle focus             | Ctrl + .       |
| Present, navigate, leave | F5, ← / →, Esc |
| Full screen              | F11            |

1. Extract the archive to a permanent folder. Run `rosenzu.exe` to open the editor. MCP clients use the same executable with `--mcp`.
2. English is the default. Change it in **Settings → Interface language**. The app remembers your choice.
3. Click **Add stage**. Add tasks, a deadline and a priority. Use **File → Save as** to choose a `.sqlite` library file.
4. Share the library file to transfer every roadmap. JSON and PNG export only the active roadmap.

## Controls

- Drag empty space to pan, scroll to zoom and use Fit to screen for an overview.
- Right-click a stage, task or shape for editing commands. Right-click empty space to add a stage or paste an object.
- Ctrl+C and Ctrl+V use an internal clipboard for objects. Text fields keep normal clipboard behavior. Ctrl+D duplicates the selected object with its nested tasks.
- Ctrl+Z and Ctrl+Y undo and redo changes. F1 opens keyboard shortcuts.

## Saving and recovery

RosenZu saves the open SQLite file after 1.5 seconds of inactivity. Without a file, changes go into a local draft. Wait for the save indicator before closing the app.

On startup the app reopens the last library and selected roadmap. Use **File → New library** to start fresh. If the file is unavailable, the app tries to open the latest local snapshot.

**File → Backups** opens saved snapshots. Select a version, review it and use Save as. Restoring opens a separate draft and leaves the original file untouched.

Open **File** to arrange stages, inspect statistics, reopen recent files or recover a copy from Trash. Trash entries remain until explicitly removed. Statistics count the children of a task in place of their parent. Activity counts saved changes including the initial snapshot.

The local history database at `%LOCALAPPDATA%\app.rosenzu.desktop\history.db` stores 11 recent snapshots per file and for drafts, plus daily snapshots for 14 days, local Trash and activity. Snapshots can retain deleted roadmaps. Keep a separate copy on another device for protection against disk failure.

## AI access

[MCP setup](docs/MCP.md). Access is off by default. Allow reading and proposals separately, then review the plan before applying it. Cloud clients may send shared text to their model.

## Windows updates

Open **Settings → Updates**. Builds with a configured channel check GitHub Releases at startup. You can turn off startup checks and use **Check for updates** at any time. GitHub receives the network request, including your IP address. Maps stay on your device. Save your changes before confirming installation. Portable builds start the standard Windows installer.

If this build has no update channel, install the first configured release manually. [Release setup](docs/UPDATES.md).

## Build and test

Windows, Node.js 22, Rust, MSVC and WebView2.

```powershell
npm ci
npm run build:exe
./scripts/portable.ps1
npm run typecheck
npm test
npm run build
cargo build --manifest-path src-tauri/Cargo.toml --release --features custom-protocol --bins
cargo test --manifest-path src-tauri/Cargo.toml --release --lib
```

## License

© 2026 klondike0x. RosenZu is free software distributed under the [GNU General Public License](LICENSE), version 3 or (at your option) any later version. It comes without warranty.

[Third-party notices](THIRD_PARTY_NOTICES.md) cover the Caveat and Manrope fonts, application libraries and build tools.

[Support RosenZu on Donatr.ee](https://donatr.ee/klondike0x)
