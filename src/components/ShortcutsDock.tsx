import React from 'react';
import { ExternalLink } from 'lucide-react';
import { SOCIAL_SHORTCUTS, getCopy } from '../data/i18n';
import type { UiLanguage } from '../types/jarvis';

function BrandMark({ id }: { id: string }) {
  switch (id) {
    case 'youtube':
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current text-rose-400" aria-hidden="true">
          <path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31.2 31.2 0 0 0 0 12a31.2 31.2 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31.2 31.2 0 0 0 24 12a31.2 31.2 0 0 0-.5-5.8ZM9.6 15.6V8.4l6.3 3.6-6.3 3.6Z" />
        </svg>
      );
    case 'instagram':
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5 stroke-current text-fuchsia-400" fill="none" strokeWidth="1.9" aria-hidden="true">
          <rect x="2.5" y="2.5" width="19" height="19" rx="5" />
          <circle cx="12" cy="12" r="4.2" />
          <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'telegram':
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current text-sky-400" aria-hidden="true">
          <path d="M21.9 4.4c.3-1.2-.5-1.8-1.6-1.4L2.4 9.9c-1.2.5-1.2 1.2-.2 1.5l4.6 1.4 10.6-6.7c.5-.3 1-.1.6.2l-8.6 7.8-.3 4.8c.5 0 .7-.2 1-.5l2.3-2.2 4.7 3.5c.9.5 1.5.2 1.7-.8l3.1-14.5Z" />
        </svg>
      );
    case 'discord':
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current text-indigo-400" aria-hidden="true">
          <path d="M20.3 4.4A19.8 19.8 0 0 0 15.4 3l-.2.5a13.5 13.5 0 0 1 3.7 1.7 14 14 0 0 0-13.8 0A13.5 13.5 0 0 1 8.8 3.5L8.6 3a19.8 19.8 0 0 0-4.9 1.4C.6 9 .1 13.4.3 17.8a19.9 19.9 0 0 0 6 3l.8-1.3c-1.1-.4-2.1-.9-3-1.6l.7-.5a14.2 14.2 0 0 0 14.4 0l.7.5c-.9.7-1.9 1.2-3 1.6l.8 1.3a19.9 19.9 0 0 0 6-3c.4-5.1-.7-9.5-3.4-13.4ZM8.5 15.1c-1.2 0-2.1-1.1-2.1-2.4s.9-2.4 2.1-2.4 2.2 1.1 2.1 2.4c0 1.3-.9 2.4-2.1 2.4Zm7 0c-1.2 0-2.1-1.1-2.1-2.4s.9-2.4 2.1-2.4 2.2 1.1 2.1 2.4c0 1.3-.9 2.4-2.1 2.4Z" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current text-blue-400" aria-hidden="true">
          <path d="M13.6 21v-8.2h2.8l.4-3.2h-3.2v-2c0-.9.3-1.6 1.6-1.6h1.7V3.1c-.3 0-1.3-.1-2.5-.1-2.5 0-4.1 1.5-4.1 4.2v2.4H7.5v3.2h2.8V21h3.3Z" />
        </svg>
      );
  }
}

export const ShortcutsDock: React.FC<{ uiLanguage: UiLanguage; layout?: 'grid' | 'list' }> = ({
  uiLanguage,
  layout = 'grid',
}) => {
  const copy = getCopy(uiLanguage);

  return (
    <section className="hud-panel rounded-xl p-4" aria-label={copy.shortcutsTitle}>
      <h3 className="font-display text-sm font-semibold text-cyan-100 mb-3">
        {copy.shortcutsTitle}
      </h3>
      <div className={layout === 'grid' ? 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5' : 'space-y-2'}>
        {SOCIAL_SHORTCUTS.map((sc) => (
          <a
            key={sc.id}
            href={sc.url}
            target="_blank"
            rel="noopener noreferrer"
            className={`group flex min-h-[48px] items-center justify-between gap-2.5 rounded-lg border border-slate-700/60 bg-slate-900/55 px-3 py-2.5 text-slate-200 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 ${sc.accentClass}`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <BrandMark id={sc.id} />
              <div className="min-w-0">
                <div className="text-sm font-medium leading-tight truncate">{sc.label}</div>
                {layout === 'list' && (
                  <div className="text-[11px] text-slate-400 truncate">
                    {uiLanguage === 'mn' ? sc.descriptionMn : sc.descriptionEn}
                  </div>
                )}
              </div>
            </div>
            <ExternalLink className="h-3.5 w-3.5 text-slate-500 group-hover:text-cyan-300 shrink-0" />
          </a>
        ))}
      </div>
    </section>
  );
};
