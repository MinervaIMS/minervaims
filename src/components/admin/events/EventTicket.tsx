import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CheckCircle2, Hourglass, Landmark, MapPin, Mic2, Ticket as TicketIcon, Video } from 'lucide-react';
import seal from '@/assets/logo-white.svg';
import { useTiltLight } from '@/components/admin/motion/useTiltLight';
import { JoinMeetingLink } from '@/components/shared/JoinMeetingLink';
import { formatDay, formatTime, romeYmd } from '@/lib/event-time';
import { eventTypeLabel } from '@/lib/events-api';
import { divisionLabels, type OrgDivision } from '@/lib/roles';
import {
  DECK_LIFT, DECK_LIFT_SCALE, DECK_PIVOT, DECK_REST, DECK_REST_STEP, DECK_SHOWN, TICKET_KIND_LABELS, deckLayout, platformOf, ticketKind, ticketQrUrl,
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
// Since Step 123 the paper catches the light (a gloss, and on a computer
// a glare that follows the pointer as the ticket tilts a little), with
// deeper, layered shadows; and the tickets of events attended are kept
// as a deck that fans out, each one with its stub torn off at the door.
// Colours are the accent and white only.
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

/**
 * The perforation between the ticket and its stub: a dashed line, nothing
 * more (Step 123). The round notches drawn at its ends were white discs, which
 * showed as white circles wherever a ticket lay over anything but white.
 */
function Perforation() {
  return (
    <div aria-hidden className="relative h-0">
      <span className="absolute inset-x-4 top-0 border-t-2 border-dashed border-accent-foreground/25" />
    </div>
  );
}

/** A ticket in full: an event still to come, or one just held. */
export function EventTicket({ ticket: t, holder }: { ticket: MyTicket; holder: string | null }) {
  const paper = useRef<HTMLElement>(null);
  useTiltLight(paper, true);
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
      ref={paper}
      className="ticket-paper relative flex w-full flex-1 flex-col overflow-hidden rounded-[1.4rem] bg-accent font-body text-accent-foreground"
      aria-label={`Ticket: ${t.title}`}
      data-ticket={kind}
      data-ticket-state={t.state}
      data-motion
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
      {/* The light on the paper: a gloss, and a glare that follows the pointer. */}
      <div aria-hidden className="ticket-gloss" />
      <div aria-hidden className="ticket-glare" />
    </article>
  );
}

function longDay(t: MyTicket): string {
  const d = new Date(t.start_at || `${t.date}T12:00:00Z`);
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', day: 'numeric', month: 'long', year: 'numeric' }).format(d);
}

/**
 * A ticket of an event attended, kept for good (Step 123): upright, the
 * event and its day, the seal pressed on it, and no stub, torn off at the
 * door along the perforation. Few words, on purpose.
 */
export function UsedTicket({ ticket: t }: { ticket: MyTicket }) {
  const kind = ticketKind(t);
  const KindIcon = KIND_ICON[kind];
  const guests = guestsOf(t);
  return (
    <div className="ticket-torn relative flex h-full w-full flex-col overflow-hidden rounded-t-[1.1rem] bg-accent font-body text-accent-foreground" data-ticket-used>
      <TicketArt kind={kind} poster={t.poster_url} />
      <div className="relative flex flex-1 flex-col px-4 pb-6 pt-4 text-left">
        <div className="flex items-center justify-between">
          <img src={seal} alt="" aria-hidden className="h-7 w-7" />
          <KindIcon aria-hidden className="h-4 w-4 text-accent-foreground/70" />
        </div>
        <p className="mt-5 text-[10px] uppercase tracking-[0.18em] text-accent-foreground/65">{TICKET_KIND_LABELS[kind]}</p>
        <p className="mt-1 line-clamp-4 font-serif text-[1.12rem] leading-[1.15]">{t.title}</p>
        {guests && <p className="mt-1.5 line-clamp-2 text-[12px] leading-snug text-accent-foreground/75">With {guests}</p>}
        <p className="mt-auto pt-3 text-[12px] text-accent-foreground/80">{longDay(t)}</p>
      </div>
      <div aria-hidden className="ticket-gloss" />
    </div>
  );
}

/** A ticket whose event is over while its attendance is being taken: still whole, waiting. */
export function AwaitingTicket({ ticket: t }: { ticket: MyTicket }) {
  const kind = ticketKind(t);
  const KindIcon = KIND_ICON[kind];
  return (
    <div className="ticket-shadow relative flex w-36 flex-col overflow-hidden rounded-[1rem] bg-accent/80 font-body text-accent-foreground" data-ticket-awaiting>
      <div className="relative flex flex-1 flex-col px-3.5 pb-4 pt-3.5">
        <div className="flex items-center justify-between">
          <img src={seal} alt="" aria-hidden className="h-6 w-6 opacity-90" />
          <KindIcon aria-hidden className="h-3.5 w-3.5 text-accent-foreground/70" />
        </div>
        <p className="mt-3 line-clamp-3 font-serif text-[0.98rem] leading-[1.15]">{t.title}</p>
        <p className="mt-auto pt-2 text-[11px] text-accent-foreground/75">{shortDay(t)}</p>
      </div>
      <Perforation />
      <div className="flex items-center justify-center gap-1.5 bg-[hsl(var(--overlay)/0.24)] px-2 pb-2.5 pt-3 text-[10px] uppercase tracking-[0.12em]">
        <Hourglass aria-hidden className="h-3.5 w-3.5" />Awaiting
      </div>
      <div aria-hidden className="ticket-gloss" />
    </div>
  );
}

/**
 * THE DECK (Step 123): one semester's used tickets, newest on top. It
 * rests stacked; pointed at on a computer, or tapped on a phone, it fans
 * out like a hand of cards, and the ticket pointed at or tapped lifts so
 * it can be read. Pointing away, tapping outside or Escape gathers it
 * again. Transform only; under reduced motion the cards move without
 * travelling.
 */
export function TicketDeck({ tickets, label }: { tickets: MyTicket[]; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(320);
  const [open, setOpen] = useState(false);
  const [lifted, setLifted] = useState<string | null>(null);
  // While the deck opens or gathers, the cards follow one another; a lift answers at once.
  const [fanning, setFanning] = useState(false);
  const shown = tickets.slice(0, DECK_SHOWN);
  const n = shown.length;

  // The cards' size follows the space the deck has, in its own units.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const measure = () => { if (el.offsetWidth) setWidth(el.offsetWidth); };
    measure();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    ro?.observe(el);
    return () => ro?.disconnect();
  }, []);
  const cardW = Math.round(Math.min(176, Math.max(132, width * 0.42)));
  const cardH = Math.round(cardW * 1.5);
  const { angles, top, height } = deckLayout(n, width, cardW, cardH);

  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return undefined; }
    setFanning(true);
    const id = window.setTimeout(() => setFanning(false), 520 + n * 18);
    return () => window.clearTimeout(id);
  }, [open, n]);

  const gather = () => { setOpen(false); setLifted(null); };
  // A tap outside, or Escape, gathers the deck again.
  useEffect(() => {
    if (!open) return undefined;
    const away = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) gather(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') gather(); };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', key); };
  }, [open]);

  // Which card a point falls on, read from its angle about the fan's pivot
  // (each card's own turn), so pointing travels card by card both ways and a
  // tap finds the card whose edge shows there, even beside a lifted one.
  const cardAt = (clientX: number, clientY: number): number | null => {
    const el = box.current;
    if (!el || n === 0) return null;
    const rect = el.getBoundingClientRect();
    const scale = rect.width / (el.offsetWidth || rect.width || 1);
    const x = (clientX - rect.left) / scale - width / 2;
    const y = top + DECK_PIVOT * cardH - (clientY - rect.top) / scale;
    const r = Math.hypot(x, y);
    if (r < (DECK_PIVOT - 1) * cardH - 4 || r > DECK_PIVOT * cardH + DECK_LIFT + 8) return null;
    const theta = (Math.atan2(x, y) * 180) / Math.PI;
    const half = (Math.asin(Math.min(1, cardW / 2 / r)) * 180) / Math.PI;
    if (theta < angles[0] - half || theta > angles[n - 1] + half) return null;
    let best = 0;
    angles.forEach((a, j) => { if (Math.abs(a - theta) < Math.abs(angles[best] - theta)) best = j; });
    return n - 1 - best;
  };
  const keyboard = (e: React.FocusEvent) => (e.target as HTMLElement).matches?.(':focus-visible') ?? false;
  const mouse = (e: React.PointerEvent) => e.pointerType === 'mouse';
  const pivot = `50% ${DECK_PIVOT * 100}%`;
  return (
    <div
      ref={box}
      role="group"
      aria-label={`${label}: ${tickets.length} ${tickets.length === 1 ? 'ticket' : 'tickets'}`}
      className="ticket-deck relative mx-auto w-full"
      style={{ height }}
      data-open={open ? '' : undefined}
      data-ticket-deck
      onPointerEnter={(e) => { if (mouse(e)) setOpen(true); }}
      onPointerMove={(e) => {
        if (!mouse(e) || !open) return;
        const i = cardAt(e.clientX, e.clientY);
        const id = i === null ? null : shown[i].id;
        setLifted((l) => (l === id ? l : id));
      }}
      onPointerLeave={(e) => { if (mouse(e)) gather(); }}
      onClick={(e) => {
        // A tap opens the deck, then lifts the card it falls on, or lays it back.
        if (e.detail === 0 || (e.nativeEvent as PointerEvent).pointerType === 'mouse') return;
        if (!open) { setOpen(true); return; }
        const i = cardAt(e.clientX, e.clientY);
        const id = i === null ? null : shown[i].id;
        setLifted((l) => (l === id ? null : id));
      }}
      onFocus={(e) => { if (keyboard(e)) setOpen(true); }}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) gather(); }}
    >
      {shown.map((t, i) => {
        // The newest lies on top, and at the right end of the fan.
        const angle = angles[n - 1 - i] ?? 0;
        const up = open && lifted === t.id;
        // The card turns in place; only its paper is drawn out of the hand.
        const transform = open
          ? `translateX(-50%) rotate(${angle}deg)`
          : `translateX(-50%) translateY(${i * DECK_REST_STEP}px) rotate(${DECK_REST[i] ?? 0}deg)`;
        return (
          <button
            key={t.id}
            type="button"
            data-ro
            data-motion
            className="ticket-deck__card absolute left-1/2 rounded-t-[1.1rem] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
            style={{
              top, width: cardW, height: cardH, transform, transformOrigin: pivot,
              zIndex: up ? 60 : n - i,
              transitionDelay: fanning ? `${(open ? n - 1 - i : i) * 18}ms` : '0ms',
            }}
            aria-label={`${t.title}, ${longDay(t)}`}
            aria-pressed={up}
            onFocus={(e) => { if (keyboard(e)) setLifted(t.id); }}
            onClick={(e) => {
              // From the keyboard (Enter or Space), the focused card is laid back or lifted.
              if (e.detail !== 0) return;
              setOpen(true);
              setLifted((l) => (l === t.id ? null : t.id));
            }}
          >
            <span
              className="ticket-deck__lift ticket-shadow block h-full w-full"
              data-motion
              data-lifted={up ? '' : undefined}
              style={{ transform: up ? `translateY(-${DECK_LIFT}px) scale(${DECK_LIFT_SCALE})` : 'translateY(0) scale(1)', transformOrigin: pivot }}
            >
              <UsedTicket ticket={t} />
            </span>
          </button>
        );
      })}
    </div>
  );
}
