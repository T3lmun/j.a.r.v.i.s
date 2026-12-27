import React, { useState } from 'react';
import {
  ArrowUpRight,
  Atom,
  Calculator,
  Cpu,
  Globe2,
  Landmark,
  Languages,
  ScrollText,
  Trophy,
} from 'lucide-react';
import { KNOWLEDGE_DOMAINS, getCopy } from '../data/i18n';
import type { UiLanguage } from '../types/jarvis';

interface KnowledgeHubProps {
  uiLanguage: UiLanguage;
  onSelectPrompt: (prompt: string, forceSearch?: boolean) => void;
}

function DomainIcon({ id, className }: { id: string; className?: string }) {
  switch (id) {
    case 'math':
      return <Calculator className={className} />;
    case 'mongolian':
      return <Languages className={className} />;
    case 'mn_history':
      return <ScrollText className={className} />;
    case 'science':
      return <Atom className={className} />;
    case 'geography':
      return <Globe2 className={className} />;
    case 'history':
      return <Landmark className={className} />;
    case 'sports':
      return <Trophy className={className} />;
    default:
      return <Cpu className={className} />;
  }
}

export const KnowledgeHub: React.FC<KnowledgeHubProps> = ({ uiLanguage, onSelectPrompt }) => {
  const copy = getCopy(uiLanguage);
  const [activeId, setActiveId] = useState<string>('math');
  const activeDomain = KNOWLEDGE_DOMAINS.find((d) => d.id === activeId) ?? KNOWLEDGE_DOMAINS[0];
  const prompts = uiLanguage === 'mn' ? activeDomain.promptsMn : activeDomain.promptsEn;

  return (
    <section className="hud-panel rounded-xl p-4 sm:p-5" aria-label={copy.knowledgeTitle}>
      <div className="flex items-center justify-between gap-2 mb-3">
        <h3 className="font-display text-sm font-semibold text-cyan-100">{copy.knowledgeTitle}</h3>
        <span className="text-[11px] text-slate-400">
          {uiLanguage === 'mn'
            ? `${KNOWLEDGE_DOMAINS.length} салбар`
            : `${KNOWLEDGE_DOMAINS.length} domains`}
        </span>
      </div>

      {/* Interactive domain tabs */}
      <div className="flex flex-wrap gap-1.5 mb-4" role="tablist">
        {KNOWLEDGE_DOMAINS.map((domain) => {
          const isActive = domain.id === activeDomain.id;
          return (
            <button
              key={domain.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveId(domain.id)}
              className={`flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isActive
                  ? 'bg-cyan-500/20 text-cyan-100 border border-cyan-400/45'
                  : 'bg-slate-900/60 text-slate-300 border border-slate-700/50 hover:border-cyan-500/30 hover:text-cyan-100'
              }`}
            >
              <DomainIcon id={domain.id} className="h-3.5 w-3.5" />
              <span>{uiLanguage === 'mn' ? domain.titleMn : domain.titleEn}</span>
            </button>
          );
        })}
      </div>

      <p className="text-xs text-slate-400 mb-3">
        {uiLanguage === 'mn' ? activeDomain.subtitleMn : activeDomain.subtitleEn}
      </p>

      <div className="grid gap-2 sm:grid-cols-3">
        {prompts.map((prompt) => {
          const wantsSearch = /latest|search|хайж|сүүлийн үеийн/i.test(prompt);
          return (
            <button
              key={prompt}
              type="button"
              onClick={() => onSelectPrompt(prompt, wantsSearch)}
              className="group flex min-h-[68px] flex-col justify-between rounded-lg border border-slate-700/55 bg-slate-900/55 p-3 text-left text-xs leading-relaxed text-slate-200 transition-colors hover:border-cyan-400/45 hover:bg-cyan-950/25 cursor-pointer"
            >
              <span className="line-clamp-3">{prompt}</span>
              <span className="mt-2 flex items-center gap-1 text-[11px] font-medium text-cyan-300/90">
                <span>
                  {wantsSearch
                    ? uiLanguage === 'mn'
                      ? 'Вэб хайлтаар асуух'
                      : 'Ask with search'
                    : uiLanguage === 'mn'
                      ? 'Асуух'
                      : 'Ask J.A.R.V.I.S.'}
                </span>
                <ArrowUpRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
};
