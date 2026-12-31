import { isTauri } from '@tauri-apps/api/core';
import { useTraySetting, setTraySetting } from './desktop';
import { PanelBottomClose, Download } from 'lucide-react';
import { say } from './road-tools';
import { FolderClock, PanelTop, BarChart3, Play, LayoutGrid } from 'lucide-react';
import { tr, useLanguage, setLanguage } from '@/i18n';
import { BoardPalette } from './BoardPalette';
import type { PaletteRef } from './board-theme';
import { AboutProject } from './AboutProject';
import {
  FolderOpen,
  FilePlus,
  Save,
  SaveAll,
  History,
  Trash2,
  Keyboard,
  Upload,
  FileJson,
  Image,
  Map,
  CalendarRange,
  UserRound,
  Settings2,
  Bot,
  ChevronRight,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from './components/ui/dropdown-menu';
import { DialogTitle, DialogDescription } from './components/ui/dialog';
import * as Switch from '@radix-ui/react-switch';

type MenuProps = {
  busy: boolean;
  empty: boolean;
  action: (command: string) => void;
  remove: () => void;
  help: () => void;
};
export function BoardMenus({ busy, empty, action, remove, help }: MenuProps) {
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger className="file-trigger" disabled={busy}>
          {tr('Файл')}
        </DropdownMenuTrigger>
        <DropdownMenuContent className="board-menu file-actions" align="end" sideOffset={7}>
          <DropdownMenuItem onSelect={() => action('new')}>
            <FilePlus />
            {tr('Новая библиотека')}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => action('open')}>
            <FolderOpen />
            {tr('Открыть…')}
            <kbd>Ctrl + O</kbd>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => action('recent')}>
            <FolderClock />
            {say('Недавние файлы', 'Recent files')}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => action('save')}>
            <Save />
            {tr('Сохранить')}
            <kbd>Ctrl + S</kbd>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => action('as')}>
            <SaveAll />
            {tr('Сохранить как…')}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => action('versions')}>
            <History />
            {tr('Резервные копии')}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => action('bin')}>
            <Trash2 />
            {say('Корзина', 'Trash')}
          </DropdownMenuItem>
          <DropdownMenuSeparator className="menu-rule" />
          <DropdownMenuItem onSelect={() => action('templates')}>
            <PanelTop />
            {say('Шаблоны', 'Templates')}
          </DropdownMenuItem>
          <DropdownMenuItem disabled={empty} onSelect={() => action('layout')}>
            <LayoutGrid />
            {say('Расставить этапы', 'Arrange stages')}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => action('stats')}>
            <BarChart3 />
            {say('Статистика', 'Statistics')}
          </DropdownMenuItem>
          <DropdownMenuItem disabled={empty} onSelect={() => action('play')}>
            <Play />
            {say('Презентация', 'Present')}
            <kbd>F5</kbd>
          </DropdownMenuItem>
          <DropdownMenuSeparator className="menu-rule" />
          <DropdownMenuItem className="remove-map" onSelect={remove}>
            <Trash2 />
            {tr('Удалить карту…')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <button className="shortcut-key" title={tr('Сочетания клавиш (F1)')} onClick={help}>
        <Keyboard />
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger disabled={busy} className="export">
          <Upload size={11} strokeWidth={2.2} />
          {tr('Экспорт')}
        </DropdownMenuTrigger>
        <DropdownMenuContent className="board-menu export-menu" align="end" sideOffset={7}>
          <DropdownMenuItem onSelect={() => action('json')}>
            <FileJson />
            {tr('Данные карты')}
            <kbd>JSON</kbd>
          </DropdownMenuItem>
          <DropdownMenuItem disabled={empty} onSelect={() => action('png')}>
            <Image />
            {tr('Изображение')}
            <kbd>PNG</kbd>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}

type Preferences = {
  updates: () => void;
  available?: string;
  agents: () => void;
  agentStatus: string;
  palette: PaletteRef;
  profile: string;
  rename: (name: string) => void;
  mini: boolean;
  setMini: (value: boolean) => void;
  timeline: boolean;
  setTimeline: (value: boolean) => void;
};
export function SettingsPanel({
  updates,
  available,
  agents,
  agentStatus,
  palette,
  profile,
  rename,
  mini,
  setMini,
  timeline,
  setTimeline,
}: Preferences) {
  const language = useLanguage();
  const tray = useTraySetting();
  return (
    <>
      <DialogTitle className="pref-title">
        <Settings2 />
        {tr('Локальные настройки')}
      </DialogTitle>
      <DialogDescription className="pref-hint">
        {tr('Имя и параметры обзора сохраняются на устройстве.')}
      </DialogDescription>
      <div className="pref-language">
        <span>{tr('Язык интерфейса')}</span>
        <div role="group" aria-label="English / Русский" className="theme-choice">
          <button
            type="button"
            lang="en"
            aria-pressed={language === 'en'}
            onClick={() => setLanguage('en')}
          >
            English
          </button>
          <button
            type="button"
            lang="ru"
            aria-pressed={language === 'ru'}
            onClick={() => setLanguage('ru')}
          >
            Русский
          </button>
        </div>
      </div>
      <label className="pref-name">
        {tr('Имя профиля')}
        <span>
          <UserRound />
          <input
            maxLength={32}
            placeholder={tr('Мой профиль')}
            value={profile}
            onChange={(e) => {
              rename(e.target.value);
              localStorage.setItem('localName', e.target.value);
            }}
          />
        </span>
      </label>
      <div className="pref-options">
        {isTauri() && (
          <label>
            <PanelBottomClose />
            {tr('Сворачивать в трей при закрытии')}
            <Switch.Root
              className="pref-switch"
              checked={tray}
              aria-label={tr('Сворачивать в трей при закрытии')}
              onCheckedChange={setTraySetting}
            >
              <Switch.Thumb />
            </Switch.Root>
          </label>
        )}
        {[
          { id: 'mini', icon: Map, title: tr('Мини-карта'), checked: mini, set: setMini },
          {
            id: 'timeline',
            icon: CalendarRange,
            title: tr('Шкала сроков'),
            checked: timeline,
            set: setTimeline,
          },
        ].map(({ id, icon: Icon, title, checked, set }) => (
          <label key={id}>
            <Icon />
            {title}
            <Switch.Root
              className="pref-switch"
              checked={checked}
              aria-label={title}
              onCheckedChange={(v) => {
                localStorage.setItem(id, v ? 'on' : 'off');
                set(v);
              }}
            >
              <Switch.Thumb />
            </Switch.Root>
          </label>
        ))}
      </div>
      <button className="agent-entry" onClick={agents}>
        <Bot size={16} />
        {tr('ИИ-агенты')} <small role="status">{agentStatus}</small>
        <ChevronRight size={14} />
      </button>
      <BoardPalette session={palette} />
      {isTauri() && (
        <button className="agent-entry" onClick={updates}>
          <Download size={16} />
          {say('Обновления', 'Updates')} <small>{available || 'GitHub Releases'}</small>
          <ChevronRight size={14} />
        </button>
      )}
      <AboutProject />
    </>
  );
}
