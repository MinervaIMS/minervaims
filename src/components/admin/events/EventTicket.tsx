import { CheckCircle2, Hourglass, Landmark, MapPin, Mic2, Ticket as TicketIcon, Video } from 'lucide-react';
import seal from '@/assets/logo-white.svg';
import { JoinMeetingLink } from '@/components/shared/JoinMeetingLink';
import { formatDay, formatTime, romeYmd } from '@/lib/event-time';
import { eventTypeLabel } from '@/lib/events-api';
import { divisionLabels, type OrgDivision } from '@/lib/roles';
import {
  TICKET_KIND_LABELS, TICKET_LEVELS, platformOf, ticketKind, ticketLevel, ticketQrUrl,
  type MyTicket, type TicketKind,
} from '@/lib/tickets';

// =====================================================================
// AN EVENT, AS A TICKET (Step 122, Events > My Events).
// ---------------------------------------------------------------------
// The Society's purple card with the seal, the event and its holder, the
// entry code of the confirmation email in a white square (the same image
// the door scans), and a stub below a perforation with three short
// facts. Four designs, by what the event is (src/lib/tickets.ts):
//   in person      the event's poster behind the top, when it has one;
//   guest speaker  the speaker's name leads, under a large quotation mark;
//   online         a fine grid of dots, and the way in instead of a code;
//   meeting        the seal pressed into the paper, formal.
// Collected tickets are drawn small, as stubs, in the member's collection.
// Colours are the accent and white only; nothing moves.
// =====================================================================

const KIND_ICON: Record<TicketKind, typeof MapPin> = {
  in_person: MapPin, speaker: Mic2, virtual: Video, meeting: Landmark,
};

function guestsOf(t: Pick<MyTicket, 'guest'>): string {
  const g = (t.guest ?? []).map((x) => x.trim()).filter(Boolean);
  if (g.length <= 2) return g.join(' and ');
  return `${g.slice(0, -1).join(', ')} and ${g[g.length - 1]}`;
}

/** "Today", "Tomorrow", "In 5 days", or the day itself. */
function whenWords(t: MyTicket): string {
  const ymd = t.start_at ? romeYmd(t.start_at) : t.date;
  if (t.state === 'upcoming' && ymd) {
    const today = romeYmd(new Date());
    const days = Math.round((Date.parse(`${ymd}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000);
    if (days === 0) return 'Today';
    if (days === 1) return 'Tomorrow';
    if (days > 1 && days < 14) return `In ${days} days`;
  }
  return formatDay(t.start_at || t.date, { weekday: false, month: 'short' });
}

function shortDay(t: MyTicket): string {
  const d = new Date(t.start_at || `${t.date}T12:00:00Z`);
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', day: 'numeric', month: 'short' }).format(d);
}

function StatePill({ state }: { state: MyTicket['state'] }) {
  const map = {
    upcoming: { Icon: TicketIcon, text: 'Registered' },
    attended: { Icon: CheckCircle2, text: 'Admitted' },
    awaiting: { Icon: Hourglass, text: 'Awaiting attendance' },
  } as const;
  const { Icon, text } = map[state];
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-accent-foreground/15 px-2.5 py-1 font-body text-[11px] uppercase tracking-[0.12em] text-accent-foreground">
      <Icon aria-hidden className="h-3.5 w-3.5" />{text}
    </span>
  );
}

/** Behind the top of the ticket: the poster, or the kind's own motif. */
function TicketArt({ kind, poster }: { kind: TicketKind; poster: string | null }) {
  if (kind === 'in_person' && poster) {
    return (
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <img src={poster} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover opacity-40" />
        <div className="absolute inset-0 bg-gradient-to-b from-accent/40 via-accent/85 to-accent" />
      </div>
    );
  }
  if (kind === 'speaker') {
    return (
      <span aria-hidden className="pointer-events-none absolute -right-2 -top-10 select-none font-serif text-[11rem] leading-none text-accent-foreground/[0.08]">
        &ldquo;
      </span>
    );
  }
  if (kind === 'virtual') {
    return (
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-70 [background-image:radial-gradient(hsl(var(--accent-foreground)/0.16)_1px,transparent_1.2px)] [background-size:14px_14px] [mask-image:linear-gradient(to_bottom,black,transparent_85%)]"
      />
    );
  }
  if (kind === 'meeting') {
    return <img aria-hidden src={seal} alt="" className="pointer-events-none absolute -right-10 top-4 h-48 w-48 select-none opacity-[0.07]" />;
  }
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_88%_0%,hsl(var(--accent-foreground)/0.16),transparent_58%)]" />
  );
}

/** The perforation between the ticket and its stub. */
function Perforation({ vertical = false }: { vertical?: boolean }) {
  if (vertical) {
    return (
      <>
        <span aria-hidden className="absolute -left-2 -top-2 h-4 w-4 rounded-full bg-background" />
        <span aria-hidden className="absolute -bottom-2 -left-2 h-4 w-4 rounded-full bg-background" />
      </>
    );
  }
  return (
    <div aria-hidden className="relative h-0">
      <span className="absolute -left-3 -top-3 h-6 w-6 rounded-full bg-background" />
      <span className="absolute -right-3 -top-3 h-6 w-6 rounded-full bg-background" />
      <span className="absolute inset-x-6 top-0 border-t-2 border-dashed border-accent-foreground/25" />
    </div>
  );
}

/** A ticket in full: an event still to come, or one just held. */
export function EventTicket({ ticket: t, holder }: { ticket: MyTicket; holder: string | null }) {
  const kind = ticketKind(t);
  const KindIcon = KIND_ICON[kind];
  const guests = guestsOf(t);
  const division = t.division ? divisionLabels[t.division as OrgDivision] ?? null : null;
  const kindLine = [kind === 'meeting' ? eventTypeLabel(t.event_type) : TICKET_KIND_LABELS[kind], division].filter(Boolean).join(' · ');
  const start = t.start_at && !t.date_tbc ? formatTime(t.start_at, false) : 'TBC';
  const end = t.end_at && !t.date_tbc ? formatTime(t.end_at, false) : null;
  const platform = platformOf(t.join_url);
  const stub: { label: string; value: string }[] = kind === 'virtual'
    ? [{ label: 'Date', value: shortDay(t) }, { label: 'Live', value: start }, { label: 'On', value: platform ? platform.replace('Microsoft ', '') : 'Online' }]
    : [{ label: 'Date', value: shortDay(t) }, { label: kind === 'speaker' ? 'Talk' : kind === 'meeting' ? 'Starts' : 'Doors', value: start }, { label: 'No.', value: t.number.slice(-4) }];
  const qr = t.state === 'upcoming' && t.token ? ticketQrUrl(t.token) : null;

  return (
    <article
      className="relative flex w-full flex-1 flex-col overflow-hidden rounded-[1.4rem] bg-accent font-body text-accent-foreground shadow-[0_26px_50px_-28px_hsl(var(--overlay)/0.6)]"
      aria-label={`Ticket: ${t.title}`}
      data-ticket={kind}
      data-ticket-state={t.state}
    >
      <div className="relative flex flex-1 flex-col px-5 pb-6 pt-5">
        <TicketArt kind={kind} poster={t.poster_url} />
        <header className="relative flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <img src={seal} alt="" aria-hidden className="h-8 w-8 shrink-0" />
            <div className="min-w-0">
              <p className="truncate text-[11px] uppercase tracking-[0.16em] text-accent-foreground/70">{whenWords(t)}</p>
              <p className="font-serif text-[1.05rem] leading-tight">{end ? `${start} to ${end}` : start}</p>
            </div>
          </div>
          <StatePill state={t.state} />
        </header>

        <div className="relative mt-6">
          <p className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.18em] text-accent-foreground/65">
            <KindIcon aria-hidden className="h-3.5 w-3.5" />{kindLine}
          </p>
          {kind === 'speaker' && guests ? (
            <>
              <p className="mt-2 text-[13px] text-accent-foreground/75">In conversation with</p>
              <h3 className="font-serif text-[1.65rem] leading-[1.1]">{guests}</h3>
              <p className="mt-1.5 text-[15px] leading-snug text-accent-foreground/85">{t.title}</p>
            </>
          ) : (
            <h3 className="mt-2 font-serif text-[1.65rem] leading-[1.1]">{t.title}</h3>
          )}
          {kind !== 'speaker' && guests && <p className="mt-1.5 text-[14px] text-accent-foreground/80">With {guests}</p>}
          {t.moderator && <p className="mt-1 text-[13px] text-accent-foreground/70">Moderated by {t.moderator}</p>}
        </div>

        <div className="relative mt-auto flex items-end justify-between gap-4 pt-6">
          <dl className="min-w-0 space-y-3">
            <div>
              <dt className="text-[10px] uppercase tracking-[0.18em] text-accent-foreground/60">Ticket holder</dt>
              <dd className="truncate font-serif text-[1.15rem] leading-tight">{holder || 'Member'}</dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase tracking-[0.18em] text-accent-foreground/60">{kind === 'virtual' ? 'Where' : 'Place'}</dt>
              <dd className="text-[14px] leading-snug text-accent-foreground/90">{kind === 'virtual' ? (platform ? `Online, on ${platform}` : 'Online') : (t.place || 'To be announced')}</dd>
            </div>
          </dl>
          {qr ? (
            <div className="shrink-0 rounded-2xl bg-white p-2 shadow-[0_10px_24px_-14px_hsl(var(--overlay)/0.7)]">
              <img src={qr} alt="Your entry code: show it at the door" width={112} height={112} className="h-28 w-28" />
            </div>
          ) : t.state === 'attended' ? (
            <img src={seal} alt="" aria-hidden className="h-20 w-20 shrink-0 -rotate-12 opacity-80" />
          ) : null}
        </div>

        {kind === 'virtual' && t.state === 'upcoming' && (
          <div className="relative mt-5">
            {t.join_url ? (
              <JoinMeetingLink url={t.join_url} variant="button" className="!h-11 w-full !rounded-full !bg-accent-foreground !text-accent hover:!bg-accent-foreground/90" />
            ) : (
              <p className="text-[13px] text-accent-foreground/75">The way in will be here and in your emails once the organisers add it. It is yours alone.</p>
            )}
          </div>
        )}
      </div>

      <Perforation />

      <div className="grid grid-cols-3 bg-[hsl(var(--overlay)/0.24)] px-2 pb-4 pt-5 text-center">
        {stub.map((s) => (
          <div key={s.label} className="min-w-0 px-1">
            <p className="text-[10px] uppercase tracking-[0.16em] text-accent-foreground/60">{s.label}</p>
            <p className="mt-1 truncate font-serif text-[1.2rem] leading-tight">{s.value}</p>
          </div>
        ))}
      </div>
    </article>
  );
}

/** A collected ticket, drawn small: the event on the left, the stamped stub on the right. */
export function TicketStub({ ticket: t }: { ticket: MyTicket }) {
  const kind = ticketKind(t);
  const KindIcon = KIND_ICON[kind];
  const guests = guestsOf(t);
  const attended = t.state === 'attended';
  return (
    <article
      className={`relative flex min-h-[7.5rem] overflow-hidden rounded-xl font-body text-accent-foreground ${attended ? 'bg-accent' : 'bg-accent/75'}`}
      aria-label={`${attended ? 'Collected ticket' : 'Ticket awaiting attendance'}: ${t.title}`}
      data-ticket-stub={t.state}
    >
      <div className="relative min-w-0 flex-1 p-3.5">
        <p className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.16em] text-accent-foreground/65">
          <KindIcon aria-hidden className="h-3 w-3" />{TICKET_KIND_LABELS[kind]} · {shortDay(t)}
        </p>
        <p className="mt-1 line-clamp-2 font-serif text-[1.05rem] leading-snug">{t.title}</p>
        {guests && <p className="mt-0.5 truncate text-[12px] text-accent-foreground/75">With {guests}</p>}
        <p className="mt-1 text-[11px] tracking-wide text-accent-foreground/55">{t.number}</p>
      </div>
      <div className="relative flex w-[5.75rem] shrink-0 flex-col items-center justify-center gap-1.5 border-l-2 border-dashed border-accent-foreground/25 bg-[hsl(var(--overlay)/0.24)] px-2 text-center">
        <Perforation vertical />
        {attended ? (
          <>
            <img src={seal} alt="" aria-hidden className="h-9 w-9 -rotate-12 opacity-90" />
            <span className="text-[10px] uppercase tracking-[0.14em]">Admitted</span>
          </>
        ) : (
          <>
            <Hourglass aria-hidden className="h-5 w-5 text-accent-foreground/80" />
            <span className="text-[10px] uppercase leading-tight tracking-[0.12em]">Awaiting attendance</span>
          </>
        )}
      </div>
    </article>
  );
}

/** Where a member's collection stands: the count, the level, the next milestone and what it holds. */
export function TicketCollectionHeader({ collected }: { collected: MyTicket[] }) {
  const n = collected.length;
  const { level, next, progress } = ticketLevel(n);
  const byKind = (['in_person', 'speaker', 'virtual', 'meeting'] as TicketKind[])
    .map((k) => ({ k, count: collected.filter((t) => ticketKind(t) === k).length }))
    .filter((x) => x.count > 0);
  return (
    <div className="border border-separator bg-background p-4 sm:p-5" data-ticket-collection>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
        <div className="flex items-center gap-3">
          <span className="font-serif text-[2.75rem] leading-none text-accent tabular-nums">{n}</span>
          <span className="text-[12px] uppercase leading-tight tracking-wider text-muted-foreground">{n === 1 ? 'ticket' : 'tickets'}<br />collected</span>
        </div>
        <div className="min-w-[12rem] flex-1">
          <p className="font-serif text-lg leading-tight text-foreground">{level ? level.name : 'Your first ticket is one event away'}</p>
          <div className="mt-2 h-1.5 w-full overflow-hidden bg-muted" role="progressbar" aria-label="To the next milestone" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
            <div className="h-full bg-accent" style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
          <p className="mt-1.5 text-[13px] text-muted-foreground">
            {next ? `${next.at - n} more to ${next.name}.` : 'Every milestone reached. Thank you for always being there.'}
          </p>
        </div>
      </div>
      <ol className="mt-4 flex flex-wrap gap-1.5" aria-label="Milestones">
        {TICKET_LEVELS.map((l) => {
          const reached = n >= l.at;
          return (
            <li key={l.at} className={`inline-flex items-center gap-1.5 border px-2.5 py-1 text-[12px] ${reached ? 'border-accent bg-accent text-accent-foreground' : 'border-separator text-muted-foreground'}`}>
              {reached && <CheckCircle2 aria-hidden className="h-3.5 w-3.5" />}{l.name}<span className={reached ? 'text-accent-foreground/70' : 'text-muted-foreground/70'}>{l.at}</span>
            </li>
          );
        })}
      </ol>
      {byKind.length > 0 && (
        <p className="mt-3 text-[13px] text-muted-foreground">
          {byKind.map(({ k, count }) => `${count} ${TICKET_KIND_LABELS[k].toLowerCase()}`).join(' · ')}
        </p>
      )}
    </div>
  );
}
