# RosenZu MCP · Codex

## English

1. The MCP server is built into `rosenzu.exe`. Use stdio with `--mcp` as a separate argument. If your client still points to `rosenzu-mcp.exe`, update the registration after upgrading. Open **Settings → AI agents** and copy the registration command shown for this installation.
2. Run the command in PowerShell once, then restart the client. Registration does not grant access.
3. Select a roadmap and enable reading in **AI agents**. Allow proposals only if you want a plan. Close Settings and use the MCP indicator in the top bar to return. In 0.1.1 keep Settings open. In 0.1.0 stay on the AI agents page.
4. Ask Codex to call `read_map`, keep existing stages and propose a plan with `propose_plan`. Review the changes, then apply or cancel.
5. Use × next to MCP to disconnect. Switching maps, hiding the app in the tray, receiving a plan or reaching 15 minutes ends sharing. Reopen access after editing to share a fresh snapshot.

## Русский

1. Сервер MCP встроен в `rosenzu.exe`. Для stdio передайте `--mcp` отдельным аргументом. Если клиент указывает на `rosenzu-mcp.exe`, после обновления замените старую регистрацию. Откройте **Настройки → ИИ-агенты** и скопируйте команду регистрации для установленной версии.
2. Выполните команду в PowerShell один раз и перезапустите клиент. Доступ к данным открывается отдельно.
3. Выберите карту и разрешите чтение в разделе **ИИ-агенты**. При необходимости разрешите предложения. Закройте настройки. Вернуться к сеансу можно через индикатор MCP на верхней панели. В 0.1.1 оставьте настройки открытыми, а в 0.1.0 оставайтесь в разделе «ИИ-агенты».
4. Попросите Codex вызвать `read_map`, сохранить существующие этапы и предложить план через `propose_plan`. Проверьте предложение и примените или отклоните его.
5. Нажмите × рядом с MCP, чтобы отключить доступ. Сеанс завершится при смене карты, сворачивании в трей, получении плана или через 15 минут. После правок откройте доступ повторно для передачи свежего снимка.

Клиент видит названия карты, этапов, задач и подзадач, статусы задач и связи этапов. Заметки, ссылки, даты, изображения и путь к файлу в снимок не входят. Внешний клиент может передавать полученные данные своему провайдеру.

**Example / Пример**

> Read the current roadmap. Preserve all stages and tasks. Propose parallel art and code branches that join before testing.

> Прочитай текущую карту. Сохрани все этапы и задачи. Предложи параллельную работу над графикой и кодом с объединением перед тестированием.
