'use client';

import { ChevronRight } from 'lucide-react';
import { cn, FOCUS, ModeSwitch, MORE_TOOLS, RESEARCH_MODULES } from '@vanilla/ui';
import { fieldLink, useFieldAppMode, useSwitchMode } from './AppNav';

/**
 * "Me" additions (UI redesign M3.4): app mode switch + the pages that are not tabs.
 * Field mode lists field tools; analyst mode lists the research modules.
 */
export default function MeShortcuts() {
  const [mode] = useFieldAppMode();
  const switchMode = useSwitchMode();
  const items = mode === 'field' ? MORE_TOOLS : RESEARCH_MODULES;

  return (
    <section aria-labelledby="me-shortcuts" className="flex flex-col gap-4 rounded-card border border-line bg-card p-4 font-ui">
      <div className="flex flex-col gap-2">
        <h2 id="me-shortcuts" className="text-body font-semibold text-ink">App mode</h2>
        <ModeSwitch mode={mode} onChange={switchMode} />
        <p className="text-small text-ink-muted">
          {mode === 'field' ? "Field: today's work, map and big buttons." : 'Analyst: dashboards and research modules.'}
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <h3 className="text-small font-semibold text-ink-muted">{mode === 'field' ? 'More tools' : 'Research modules'}</h3>
        <div className="overflow-hidden rounded-card border border-line">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <span key={item.href} className="contents">
                {fieldLink({
                  href: item.href,
                  className: cn('flex min-h-14 items-center gap-3 border-b border-line px-4 text-body text-ink no-underline last:border-b-0 hover:bg-inset', FOCUS),
                  children: (
                    <>
                      <Icon aria-hidden className="size-5 shrink-0 text-brand-600" />
                      <span className="flex-1">{item.label}</span>
                      <ChevronRight aria-hidden className="size-5 text-ink-muted" />
                    </>
                  ),
                })}
              </span>
            );
          })}
        </div>
      </div>
    </section>
  );
}
