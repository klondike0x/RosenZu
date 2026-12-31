# RosenZu

[Release archive / Описания выпусков](https://github.com/klondike0x/RosenZu/tree/main/.github/changelog) · [0.1.0](https://github.com/klondike0x/RosenZu/blob/main/.github/changelog/0.1.0.md)

## [0.1.2](https://github.com/klondike0x/RosenZu/blob/main/.github/changelog/0.1.2.md) · MCP access on the canvas

Closing Settings now keeps the current MCP session open. Click MCP on the canvas to review a proposal or × beside it to disconnect.

## [0.1.1](https://github.com/klondike0x/RosenZu/blob/main/.github/changelog/0.1.1.md) · MCP session fix

Returning from AI agents to Settings keeps the MCP connection open with the same port and permissions. Closing Settings still ends the session.

## 0.1.0 · First public release

Build a roadmap from a blank canvas or a template. Group tasks into stages, add subtasks, track deadlines and progress, and show your plan in presentation mode.

- Keep maps in a local SQLite library with autosave, snapshots and Trash.
- Organize the canvas with shapes, notes, images and connections. Export a PNG or JSON file.
- Choose English or Russian, light or dark mode and a custom accent color.
- Optionally share a snapshot with an MCP client and review proposed edits before applying them.

Windows x64 requires Microsoft Edge WebView2 Runtime. See the [release notes](RELEASE.md) for installation and upgrade instructions.

## 0.1.0 · Release candidate 4

- Added optional startup checks and a manual Windows update panel. The channel stays offline until a GitHub repository and public signing key are configured.
- Added signed MSI and NSIS update packaging for Windows x64 release tags.

## 0.1.0 · Release candidate 3

- Added a short animated launch screen with reduced motion support.
- Restored the ⌘ command palette icon and centered it in the header button, including on hover.
- On Windows, closing the window can hide it in the tray. Launching RosenZu again restores the existing window.

## 0.1.0 · Release candidate 2

- Check the saved library under a SQLite write lock before overwriting it.
- Recover maps with missing auxiliary rows, reject incomplete task trees and malformed drawing records.
- Protect against browser reloads during editing, update deadline markers at midnight and expand stages for task search results.
- Limit MCP input sizes and reject permission changes after the session expires.

## 0.1.0 · Release candidate 1

- Create an offline SQLite library from a blank map, an example or four project templates.
- Search task notes, select groups with Shift, align objects and arrange stages in one action.
- Run commands with Ctrl+K. Present with F5, focus with Ctrl+Period and enter full screen with F11.
- Review deadlines, progress and seven days of saved activity.
- Reopen recent libraries, restore deleted maps as copies and review daily snapshots.
- Restore the window position and size on supported displays.
- Use English or Russian, light or dark themes and an optional local MCP bridge.

### Windows

Use Windows x64 with Microsoft Edge WebView2 Runtime already installed. The installers and portable build do not download the runtime. No changes to the shared SQLite library format are required.
