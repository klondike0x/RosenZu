import { tr } from '@/i18n';
import { useState } from 'react';
import { BookOpen, ChevronDown, Heart, Star, ExternalLink } from 'lucide-react';
import { invoke, isTauri } from '@tauri-apps/api/core';
import license from '../LICENSE?raw';
import { author, version } from '../package.json';
import links from './project-links.json';
import './about.css';
import icon from '../src-tauri/icons/32x32.png';

export function AboutProject() {
  const [failed, setFailed] = useState('');
  function link(key: keyof typeof links) {
    return {
      href: links[key],
      target: '_blank',
      rel: 'noopener noreferrer',
      onClick: (e: React.MouseEvent<HTMLAnchorElement>) => {
        if (!isTauri()) return;
        e.preventDefault();
        setFailed('');
        void invoke('open_project_link', { key }).catch(() => setFailed(links[key]));
      },
    };
  }
  return (
    <section className="project-info" aria-label={tr('О проекте')}>
      <h3>
        {tr('О проекте')}{' '}
        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <img src={icon} width={18} height={18} alt="" />
          RosenZu · {version}
        </span>
      </h3>
      <p>
        {tr('Автор')} <strong>{author}</strong>
      </p>
      <details
        onToggle={(e) => {
          if (e.currentTarget.open) e.currentTarget.scrollIntoView?.({ block: 'nearest' });
        }}
      >
        <summary>
          <BookOpen size={15} />
          {tr('GNU GPL версии 3 или более поздней')}
          <ChevronDown size={14} />
        </summary>
        <p>{tr('Свободное программное обеспечение · GPL-3.0-or-later')}</p>
        <pre tabIndex={0} lang="en">
          {license}
        </pre>
      </details>
      <div className="project-actions">
        {links.repository ? (
          <a {...link('repository')}>
            <Star />
            {tr('Поставить звезду')}
          </a>
        ) : (
          <button disabled>
            <Star />
            {tr('Поставить звезду')}
            <small>{tr('После публикации на GitHub')}</small>
          </button>
        )}
        <a {...link('support')}>
          <Heart />
          {tr('Поддержать')}
          <ExternalLink size={12} />
          <small>Donatr.ee</small>
        </a>
      </div>
      {failed && (
        <p role="alert">
          {tr('Откройте ссылку в браузере')} <code>{failed}</code>
        </p>
      )}
    </section>
  );
}
