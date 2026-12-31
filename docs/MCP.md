# RosenZu MCP · Codex

## English

1. Keep both executables in the same folder. Open **Settings → AI agents** and copy the registration command shown for this installation.
2. Run the command in PowerShell once, then restart the client. Registration does not grant access.
3. Select a roadmap and enable reading in **AI agents**. Allow proposals only if you want a plan. You can return to Settings and reopen AI agents without changing the port or permissions. Keep the settings dialog open. In 0.1.0, stay on the AI agents page.
4. Ask Codex to call `read_map`, keep existing stages and propose a plan with `propose_plan`. Review the changes, then apply or cancel.
5. The session ends on close, after a proposal or after 15 minutes. Reopen sharing to provide an updated snapshot.

## Русский

1. Оставьте оба EXE в одной папке. Откройте **Настройки → ИИ-агенты** и скопируйте команду регистрации для установленной версии.
2. Выполните команду в PowerShell один раз и перезапустите клиент. Доступ к данным открывается отдельно.
3. Выберите карту и разрешите чтение в разделе **ИИ-агенты**. При необходимости разрешите предложения. Кнопка «К настройкам» сохраняет порт и разрешения. Оставьте окно настроек открытым. В версии 0.1.0 оставайтесь в разделе «ИИ-агенты».
4. Попросите Codex вызвать `read_map`, сохранить существующие этапы и предложить план через `propose_plan`. Проверьте предложение и примените или отклоните его.
5. Сеанс закроется через 15 минут, при закрытии окна или поступлении предложения. Для обновления снимка откройте доступ повторно.

Клиент видит названия карты, этапов, задач и подзадач, статусы задач и связи этапов. Заметки, ссылки, даты, изображения и путь к файлу в снимок не входят. Внешний клиент может передавать полученные данные своему провайдеру.

**Example / Пример**

> Read the current roadmap. Preserve all stages and tasks. Propose parallel art and code branches that join before testing.

> Прочитай текущую карту. Сохрани все этапы и задачи. Предложи параллельную работу над графикой и кодом с объединением перед тестированием.
