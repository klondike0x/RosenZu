import React from 'react';
import ReactDOM from 'react-dom/client';
import '@xyflow/react/dist/style.css';
import '@fontsource-variable/manrope';
import '@fontsource-variable/caveat';
import './index.css';
import { Board } from './Board';
import { WindowBar } from './WindowBar';
import { AppProviders } from './app/providers';

import { rememberWindow } from './window-state';
import { isTauri } from '@tauri-apps/api/core';
if (isTauri()) {
  const listener = rememberWindow().catch(console.warn);
  import.meta.hot?.dispose(() => void listener.then((stop) => stop?.()));
}

const container = document.getElementById('root');
if (!container) {
  throw new Error('Не найден корневой элемент #root');
}

ReactDOM.createRoot(container).render(
  <React.StrictMode>
    <AppProviders>
      <WindowBar />
      <Board />
    </AppProviders>
  </React.StrictMode>,
);
