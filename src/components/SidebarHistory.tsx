import React, { useMemo, useState } from 'react';
import { Download, MessageSquare, Plus, Search, Trash2 } from 'lucide-react';
import { getCopy } from '../data/i18n';
import type { Conversation, UiLanguage } from '../types/jarvis';

interface SidebarHistoryProps {
  uiLanguage: UiLanguage;
  conversations: Conversation[];
  activeId: string;
  onSelect: (id: string) => void;
  onNewChat: () => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
  onExport: () => void;
}

export const SidebarHistory: React.FC<SidebarHistoryProps> = ({
  uiLanguage,
  conversations,
  activeId,
  onSelect,
  onNewChat,
  onDelete,
  onClearAll,
  onExport,
}) => {
  const copy = getCopy(uiLanguage);
  const [query, setQuery] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...conversations].sort((a, b) => b.updatedAt - a.updatedAt);
    if (!q) return sorted;
    return sorted.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.messages.some((m) => m.content.toLowerCase().includes(q))
    );
  }, [conversations, query]);

  return (
    <div className="hud-panel flex h-full flex-col rounded-xl overflow-hidden">
      <div className="p-3.5 border-b border-cyan-500/12">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h3 className="font-display text-sm font-semibold text-cyan-100">{copy.historyTitle}</h3>
          <button
            type="button"
            onClick={onNewChat}
            className="flex min-h-[36px] items-center gap-1.5 rounded-lg bg-cyan-500/20 border border-cyan-400/40 px-3 py-1.5 text-xs font-medium text-cyan-100 hover:bg-cyan-500/30 transition-colors cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{copy.newChat}</span>
          </button>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={copy.searchHistory}
            className="w-full min-h-[40px] rounded-lg border border-slate-700/60 bg-slate-950/70 pl-9 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
          />
        </div>
      </div>

      <div className="hud-scroll flex-1 overflow-y-auto p-2.5 space-y-1.5">
        {filtered.length === 0 ? (
          <p className="px-2 py-8 text-center text-xs text-slate-400">{copy.noHistory}</p>
        ) : (
          filtered.map((conv) => {
            const isActive = conv.id === activeId;
            const dateLabel = new Date(conv.updatedAt).toLocaleDateString(
              uiLanguage === 'mn' ? 'mn-MN' : 'en-US',
              { month: 'short', day: 'numeric' }
            );
            return (
              <div
                key={conv.id}
                className={`group flex items-center gap-2 rounded-lg border px-2.5 py-2 transition-colors ${
                  isActive
                    ? 'border-cyan-400/45 bg-cyan-500/12 text-cyan-50'
                    : 'border-transparent bg-transparent text-slate-300 hover:border-slate-700/60 hover:bg-slate-900/60'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelect(conv.id)}
                  className="flex min-w-0 flex-1 items-start gap-2.5 text-left min-h-[36px] cursor-pointer"
                >
                  <MessageSquare
                    className={`mt-0.5 h-4 w-4 shrink-0 ${isActive ? 'text-cyan-300' : 'text-slate-500'}`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-medium">{conv.title}</div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-400">
                      <span>{dateLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{conv.messages.length}</span>
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(conv.id)}
                  aria-label="Delete conversation"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-rose-500/15 hover:text-rose-300 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })
        )}
      </div>

      {conversations.length > 0 && (
        <div className="border-t border-cyan-500/12 p-3">
          {confirmClear ? (
            <div className="space-y-2">
              <p className="text-xs text-amber-200">{copy.confirmClear}</p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClearAll();
                    setConfirmClear(false);
                  }}
                  className="flex-1 min-h-[36px] rounded-lg bg-rose-500/20 border border-rose-400/40 text-xs font-medium text-rose-100 hover:bg-rose-500/30 cursor-pointer"
                >
                  {copy.confirm}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="flex-1 min-h-[36px] rounded-lg border border-slate-700 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
                >
                  {copy.cancel}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onExport}
                className="flex flex-1 min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-slate-700/70 bg-slate-900/60 px-2.5 text-xs text-slate-200 hover:border-cyan-400/40 hover:text-cyan-100 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{copy.exportHistory}</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="flex min-h-[38px] items-center justify-center rounded-lg border border-slate-700/70 bg-slate-900/60 px-3 text-xs text-slate-300 hover:border-rose-400/40 hover:text-rose-200 cursor-pointer"
              >
                {copy.clearAll}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
