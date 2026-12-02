import { useRef, type KeyboardEvent } from 'react';
import { Inbox, Mail, Send } from 'lucide-react';
import AutoEmails from '@/components/admin/AutoEmails';
import NewsletterManagement from '@/components/admin/NewsletterManagement';

// =====================================================================
// SETTINGS > EMAILS (Step 116).
// ---------------------------------------------------------------------
// One page for everything the workspace writes to people, in three tabs:
//
//   Automatic Emails        what the workspace can send, and when (Step 110)
//   Sent Emails             what it has sent, to whom, with the outcome
//   Newsletter Subscribers  who subscribed to the newsletter on the website
//                           (it was Website > Newsletter)
//
// EACH TAB KEEPS ITS OWN PERMISSION (MERGED_SUBSECTIONS in workspace-nav,
// COMBINED_RESOURCES in the access matrix): a reader sees only the tabs
// their role opens, and the page opens at the highest level of them. Each
// tab is the page it was, heading included, so nothing is said twice.
// The old addresses open their tab.
// =====================================================================

const ICONS: Record<string, typeof Mail> = { automatic: Mail, sent: Send, subscribers: Inbox };

export default function EmailsPage({ tabs, activeTab, onTab }: {
  /** The tabs this reader may open, in order. */
  tabs: { tab: string; resource: string; label: string }[];
  activeTab: string | null;
  onTab: (tab: string) => void;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const current = tabs.find((t) => t.tab === activeTab) ?? tabs[0] ?? null;

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = tabs.findIndex((t) => t.tab === current?.tab);
    let next = -1;
    if (e.key === 'ArrowRight') next = (i + 1) % tabs.length;
    if (e.key === 'ArrowLeft') next = (i - 1 + tabs.length) % tabs.length;
    if (e.key === 'Home') next = 0;
    if (e.key === 'End') next = tabs.length - 1;
    if (next < 0) return;
    e.preventDefault();
    onTab(tabs[next].tab);
    requestAnimationFrame(() => listRef.current?.querySelector<HTMLButtonElement>(`[data-tab="${tabs[next].tab}"]`)?.focus());
  };

  return (
    <div>
      {tabs.length > 1 && (
        <div ref={listRef} role="tablist" aria-label="Emails" onKeyDown={onKey}
          className="-mx-1 mb-6 flex gap-1 overflow-x-auto border-b border-separator px-1" data-emails-tabs>
          {tabs.map((t) => {
            const Icon = ICONS[t.tab] ?? Mail;
            const selected = t.tab === current?.tab;
            return (
              <button
                key={t.tab} type="button" role="tab" data-tab={t.tab} data-ro
                id={`emails-tab-${t.tab}`} aria-controls={`emails-panel-${t.tab}`}
                aria-selected={selected} tabIndex={selected ? 0 : -1}
                onClick={() => onTab(t.tab)}
                className={`-mb-px inline-flex h-11 shrink-0 items-center gap-2 border-b-2 px-3 font-body text-[15px] transition-colors sm:px-4 ${
                  selected ? 'border-accent text-accent' : 'border-transparent text-muted-foreground hover:text-accent'
                }`}
              >
                <Icon aria-hidden className="h-4 w-4" />
                {t.label}
              </button>
            );
          })}
        </div>
      )}
      {current && (
        <div role={tabs.length > 1 ? 'tabpanel' : undefined} id={`emails-panel-${current.tab}`} aria-labelledby={tabs.length > 1 ? `emails-tab-${current.tab}` : undefined}>
          {current.tab === 'automatic' && <AutoEmails key="automatic" />}
          {current.tab === 'sent' && <AutoEmails key="sent" view="register" />}
          {current.tab === 'subscribers' && <NewsletterManagement key="subscribers" />}
        </div>
      )}
    </div>
  );
}
