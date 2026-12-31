# RosenZu · Windows x64

RosenZu is a local roadmap editor. Start with a template or a blank canvas, break stages into tasks and subtasks, and track deadlines and progress. Present a map with F5 or export it to PNG or JSON.

## Installation

Install Microsoft Edge WebView2 Runtime if it is missing. Choose one package.

- **setup.exe** — standard Windows installer.
- **MSI** — Windows Installer package.
- **RosenZu-portable.zip** — extract the entire folder and run `rosenzu.exe`. The same executable runs the MCP server with `--mcp`.

If you tested a preview, save a copy of your SQLite library and quit RosenZu from the system tray before upgrading. Close any MCP clients still running the executable before replacing it. Portable mode still stores preferences and recovery data in your Windows profile.

## Установка

RosenZu хранит дорожные карты локально. Начните с шаблона или пустого холста, разбейте этапы на задачи и подзадачи, следите за сроками и прогрессом. Нажмите F5 для презентации или экспортируйте карту в PNG или JSON.

Для Windows x64 нужен Microsoft Edge WebView2 Runtime. Выберите один вариант установки. Для обычной установки запустите **setup.exe**, для Windows Installer используйте **MSI**. Чтобы работать без установки, распакуйте **RosenZu-portable.zip** целиком и запустите `rosenzu.exe`. Для MCP используется этот же файл с аргументом `--mcp`.

Если вы тестировали предварительную сборку, сохраните копию библиотеки SQLite и полностью закройте RosenZu через трей. Перед заменой файла закройте MCP-клиенты, которые его используют. Портативная версия сохраняет настройки и данные восстановления в профиле Windows.
