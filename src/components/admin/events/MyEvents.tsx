import { scrollerViewport, workspaceScroller } from '@/lib/workspace-scroll';
import { prefersLessMotion } from '@/lib/motion';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Award, CalendarCheck, CalendarDays, CalendarX2, History, Loader2, Mail, MessageCircle, Ticket } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useAuth } from '@/contexts/AuthContext';
import { useAccess } from '@/hooks/useAccess';
import { useToast } from '@/hooks/use-toast';
import { WorkspacePageHeader } from '@/components/admin/WorkspacePageHeader';
import { WorkspaceLoader } from '@/components/admin/WorkspaceLoader';
import { HelpDot } from '@/components/admin/help/HelpSystem';
import { DateBlock, RegBadge } from '@/components/admin/calendar/CalendarItems';
import { EmptyState } from '@/components/admin/calendar/CalendarKit';
import { JoinMeetingLink } from '@/components/shared/JoinMeetingLink';
import { friendlyError } from '@/lib/errors';
import { formatDay, formatTime, romeYmd } from '@/lib/event-time';
import { currentSemester, previousSemester, type Semester } from '@/lib/semester';
import {
  AUDIENCE_LABELS, cancelMyRegistration, myEvents, myTickets, registerForEvent,
  type MyEventsData, type MyHistoryStatus, type MyOpenEvent, eventTypeLabel
} from '@/lib/events-api';
import { collectionOf, type MyTicket, type MyTicketsData } from '@/lib/tickets';
import { semesterOf } from '@/lib/semester';
import { AwaitingTicket, EventTicket, TicketDeck } from './EventTicket';
import { DeckRail } from './DeckRail';
import { AttendanceStatus } from './attendance-status';
import { formatClosing, interestOpen } from '@/lib/company-visits-api';

// =====================================================================
// Events > My events: one member's own record of the semester's events.
// ---------------------------------------------------------------------
// Three questions, in the order a member asks them:
//   1. What can I still sign up for?   Open events, registered in one
//      click (the same registration as the website, with its emails),
//      cancelled in one click, and the way in to an online event once a
//      place is held: its link is private and reaches only them.
//   2. How have I done this semester?  The events held so far where
//      attendance was taken, each attended or missed, counted as People >
//      Members counts them, so the two never disagree.
//   3. Is something wrong?             Who to tell, and how, while the
//      list can still be corrected (until the end of the semester).
//
// Every action here is the member's own, so it stays live where the page
// is read-only (data-ro), as signing up for Association on Display does.
// =====================================================================

const OPS_EMAIL = 'as.minerva@unibocconi.it';

// Step 124 (proposal N): the newest ticket collected, while its event is
// less than FRESH_DAYS old, arrives in its deck with its stub torn, once a
// session (kept in memory only, nothing written to the browser).
const TORN = new Set<string>();
const FRESH_DAYS = 14;

type Filter = 'all' | 'attended' | 'missed';

/** Where a member's interest in a company visit stands (Step 93B). */
function InterestBadge({ state }: { state: NonNullable<MyOpenEvent['interest']> }) {
  const map = {
    received: { cls: 'border-accent/30 bg-accent/5 text-accent', text: 'Interest received' },
    invited: { cls: 'border-emerald-600/40 bg-emerald-50 text-emerald-800', text: 'Invited' },
    not_selected: { cls: 'border-separator bg-muted/40 text-foreground', text: 'Reserve' },
    withdrawn: { cls: 'border-separator bg-muted/40 text-muted-foreground', text: 'Withdrawn' },
  } as const;
  const m = map[state];
  return <span className={`inline-flex h-6 shrink-0 items-center border px-2 font-body text-[12px] ${m.cls}`}>{m.text}</span>;
}

/** Whether every place is taken. The server says so to everybody; the numbers reach an organiser only (Step 105). */
function isFull(e: MyOpenEvent): boolean {
  if (typeof e.full === 'boolean') return e.full;
  return e.capacity !== null && e.taken !== null && e.taken >= e.capacity;
}

function placesLeft(e: MyOpenEvent): string {
  if (e.selection) return 'Places by selection';
  if (e.capacity !== null && e.taken !== null) {
    const left = Math.max(0, e.capacity - e.taken);
    return left > 0 ? `${left} of ${e.capacity} places left` : `Full${e.waiting ? `, ${e.waiting} waiting` : ''}`;
  }
  if (isFull(e)) return 'Full';
  return e.limited ? 'Limited places' : '';
}

export default function MyEvents({ onNavigate }: { onNavigate?: (section: string, sub: string | null) => void }) {
  const { session } = useAuth();
  const access = useAccess();
  const { toast } = useToast();
  const semester = useMemo(() => currentSemester(), []);
  const [data, setData] = useState<MyEventsData | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState<MyOpenEvent | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  // STEP 127: AN EARLIER SEMESTER. The list below shows this semester; a
  // small button under it opens an earlier one (its own record, read as
  // this one is), and This semester brings the page back.
  const [viewing, setViewing] = useState<Semester | null>(null);
  const [earlier, setEarlier] = useState<{ key: string; history: MyEventsData['history'] } | null>(null);
  const [earlierBusy, setEarlierBusy] = useState(false);
  // Step 122: the member's tickets, at any time. Read beside the semester's
  // record; if they cannot be read, the page shows its list as before.
  const [tickets, setTickets] = useState<MyTicketsData | null>(null);
  // Step 123 (M): the ticket of the event just registered for is
  // brought into view, then printed. `printed` waits for the ticket to be
  // drawn; `printing` starts its motion once it is in view.
  const [printed, setPrinted] = useState<string | null>(null);
  const [printing, setPrinting] = useState<string | null>(null);
  useEffect(() => {
    if (!printed) return undefined;
    const li = document.querySelector<HTMLElement>(`[data-ticket-for="${printed}"]`);
    if (!li) return undefined;
    const rail = li.parentElement as HTMLElement | null;
    const scroller = workspaceScroller(li);
    const box = li.getBoundingClientRect();
    const view = scrollerViewport(scroller);
    if (box.top < view.top + 80 || box.bottom > view.bottom - 80) {
      const y = box.top - view.top - 96;
      scroller.scrollBy({ top: y, behavior: prefersLessMotion() ? 'auto' : 'smooth' });
    }
    if (rail && rail.scrollWidth > rail.clientWidth) rail.scrollTo({ left: li.offsetLeft - (rail.clientWidth - li.offsetWidth) / 2, behavior: 'smooth' });
    const t1 = window.setTimeout(() => { setPrinting(printed); setPrinted(null); }, 520);
    return () => window.clearTimeout(t1);
  }, [printed, tickets]);
  useEffect(() => {
    if (!printing) return undefined;
    const t = window.setTimeout(() => setPrinting(null), 1500);
    return () => window.clearTimeout(t);
  }, [printing]);

  const load = useCallback(async () => {
    const [events, held] = await Promise.allSettled([myEvents(session, semester.start, semester.end), myTickets(session)]);
    if (events.status === 'fulfilled') { setData(events.value); setFailed(null); }
    else setFailed(friendlyError(events.reason));
    setTickets(held.status === 'fulfilled' && held.value && Array.isArray(held.value.tickets) ? held.value : null);
  }, [session, semester.start, semester.end]);
  useEffect(() => { load(); }, [load]);

  const register = async (e: MyOpenEvent) => {
    setBusyId(e.id);
    try {
      const res = await registerForEvent(session, { event_id: e.id }) as { waitlisted?: boolean; position?: number | null; alreadyRegistered?: boolean };
      if (res?.waitlisted) {
        toast({ title: 'You are on the waiting list', description: `${e.title} is full${res.position ? `: you are number ${res.position}` : ''}. If a place opens up you are registered and emailed at once.` });
      } else {
        if (!res?.alreadyRegistered && !prefersLessMotion()) setPrinted(e.id);
        toast({
          title: res?.alreadyRegistered ? 'You were already registered' : `Registered for ${e.title}`,
          description: e.online
            ? 'Your confirmation, with the link to join, is on its way to your inbox. The link is also here and on your Dashboard.'
            : 'Your confirmation, with your entry code, is on its way to your inbox.',
        });
      }
      await load();
    } catch (err) {
      toast({ title: 'Could not register', description: friendlyError(err), variant: 'destructive' });
    } finally { setBusyId(null); }
  };

  const cancel = async (e: MyOpenEvent) => {
    setBusyId(e.id);
    try {
      const res = await cancelMyRegistration(session, e.id);
      toast({
        title: res?.cancelled === 'waitlist' ? 'You have left the waiting list' : 'Registration cancelled',
        description: res?.cancelled === 'waitlist' ? undefined : 'Your place goes to the next person waiting, if there is one. Thank you for letting us know.',
      });
      await load();
    } catch (err) {
      toast({ title: 'Could not cancel', description: friendlyError(err), variant: 'destructive' });
    } finally { setBusyId(null); setConfirmCancel(null); }
  };

  // The semesters to look back on: the one before this, and every earlier
  // one a ticket of the member's was issued in, newest first.
  const earlierSemesters = useMemo(() => {
    const seen = new Map<string, Semester>();
    const prev = previousSemester(semester);
    seen.set(prev.key, prev);
    for (const t of tickets?.tickets ?? []) {
      const s = semesterOf(t.start_at || t.date);
      if (s.sort < semester.sort) seen.set(s.key, s);
    }
    return [...seen.values()].sort((a, b) => b.sort - a.sort);
  }, [tickets, semester]);
  const openEarlier = async (s: Semester) => {
    setViewing(s);
    setFilter('all');
    if (earlier?.key === s.key) return;
    setEarlierBusy(true);
    try {
      const r = await myEvents(session, s.start, s.end);
      setEarlier({ key: s.key, history: r.history ?? [] });
    } catch (err) {
      toast({ title: 'That semester could not be read', description: friendlyError(err), variant: 'destructive' });
      setViewing(null);
    } finally { setEarlierBusy(false); }
  };

  const history = (viewing && earlier?.key === viewing.key ? earlier.history : viewing ? [] : data?.history) ?? [];
  const attended = history.filter((h) => h.status === 'attended').length;
  const missed = history.length - attended;
  const registeredAbsent = viewing ? 0 : history.filter((h) => h.status === 'registered_absent').length;
  const shown = history.filter((h) => filter === 'all' || (filter === 'attended' ? h.status === 'attended' : h.status !== 'attended'));
  const upcoming = data?.upcoming ?? [];
  // The events still to come, as tickets (Step 122); a place on a waiting
  // list, or a registration the tickets could not show, stays a row.
  const upcomingTickets: MyTicket[] = (tickets?.tickets ?? []).filter((t) => t.state === 'upcoming');
  const ticketed = new Set(upcomingTickets.map((t) => t.event_id));
  const mine = upcoming.filter((u) => u.status !== 'none' && !(u.status === 'registered' && ticketed.has(u.id)));
  const collection = tickets ? collectionOf(tickets.tickets) : null;
  // How to open a deck: pointing at it on a computer, tapping it elsewhere.
  const finePointer = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const bySemester = useMemo(() => {
    const groups = new Map<string, { label: string; sort: number; list: MyTicket[] }>();
    for (const t of collection?.attended ?? []) {
      const s = semesterOf(t.start_at || t.date);
      const g = groups.get(s.key) ?? { label: s.label, sort: s.sort, list: [] };
      g.list.push(t);
      groups.set(s.key, g);
    }
    return [...groups.values()].sort((a, b) => b.sort - a.sort);
  }, [collection?.attended]);
  const newest = collection?.attended[0] ?? null;
  const fresh = newest && !TORN.has(newest.id)
    && Date.now() - new Date(newest.start_at || `${newest.date}T12:00:00Z`).getTime() < FRESH_DAYS * 86_400_000 ? newest.id : null;
  const [arriving, setArriving] = useState<string | null>(null);
  useEffect(() => { if (fresh && !prefersLessMotion()) setArriving(fresh); }, [fresh]);
  /** What can be done about a ticket for an event still to come. */
  const ticketActions = (t: MyTicket) => {
    const e = upcoming.find((u) => u.id === t.event_id);
    if (e?.selection || !e) {
      return (
        <p className="text-[13px] text-muted-foreground">
          Can&rsquo;t come? Write to <a data-ro className="text-accent underline" href={`mailto:${OPS_EMAIL}?subject=${encodeURIComponent(`Can't make it: ${t.title}`)}`}>{OPS_EMAIL}</a> at once, so your place can go to somebody else.
        </p>
      );
    }
    return (
      <Button data-ro variant="outline" size="sm" className="h-11 w-full lg:h-9 lg:w-auto" disabled={busyId === e.id} onClick={() => setConfirmCancel(e)}>
        {busyId === e.id ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        Can&rsquo;t make it
      </Button>
    );
  };
  // A company visit that selects (Step 93B) stays in "to join" while its
  // form is open, or once the member has registered their interest.
  const toJoin = upcoming.filter((u) => u.status === 'none'
    && (!u.selection || !!u.interest || interestOpen({ registration_enabled: true, interest_closes_at: u.interest_closes_at })));

  if (!data && !failed) return <div className="h-full"><WorkspaceLoader /></div>;

  return (
    <div className="font-body">
      <WorkspacePageHeader
        title="My Events"
        description={`Your tickets, the events you can still register for, and your attendance this semester (${semester.label}).`}
      />

      {failed && (
        <div role="alert" className="mb-6 border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {failed} <button type="button" data-ro onClick={load} className="ml-1 underline underline-offset-4">Try again</button>
        </div>
      )}

      {data && (
        <div className="space-y-8">
          {/* ---- 1. Coming up ---------------------------------------- */}
          <section aria-labelledby="my-upcoming" className="space-y-3">
            <h2 id="my-upcoming" className="flex items-center gap-2 font-serif text-xl text-accent">
              <Ticket aria-hidden className="h-5 w-5" />Coming up
              <HelpDot page="events-mine" topic="register" />
            </h2>

            {upcomingTickets.length > 0 && (
              <ul className="flex snap-x snap-mandatory items-start gap-4 overflow-x-auto pb-2 lg:grid lg:items-stretch lg:grid-cols-[repeat(auto-fill,minmax(20rem,1fr))] lg:gap-5 lg:overflow-visible" aria-label="Your tickets for the events to come" data-ticket-rail>
                {upcomingTickets.map((t) => (
                  <li key={t.id} className="flex w-[min(22rem,86%)] shrink-0 snap-center flex-col lg:w-auto" data-ticket-for={t.event_id}
                    data-print-wait={printed === t.event_id ? '' : undefined} data-printing={printing === t.event_id ? '' : undefined}>
                    <EventTicket ticket={t} holder={tickets?.holder ?? null} />
                    <div className="mt-3">{ticketActions(t)}</div>
                  </li>
                ))}
              </ul>
            )}
            {upcomingTickets.length > 0 && (
              <p className="text-[13px] text-muted-foreground">
                Show the code at the door: it is the one in your confirmation email. An online event has its way in on the ticket instead, and it is yours alone.
              </p>
            )}

            {mine.length > 0 && (
              <ul className="divide-y divide-separator border border-separator bg-background" aria-label="Events you are registered for">
                {mine.map((e) => (
                  <li key={e.id} className="flex flex-wrap items-start gap-x-3 gap-y-2 px-3 py-3 sm:flex-nowrap">
                    <DateBlock ymd={e.start_at ? romeYmd(e.start_at) : e.date} />
                    <div className="min-w-0 flex-1">
                      <p className="text-[12px] uppercase tracking-wider text-accent">{formatDay(e.start_at || e.date)}{e.start_at ? ` · ${formatTime(e.start_at)}` : ''}</p>
                      <p className="font-serif text-[18px] leading-snug text-foreground">{e.title}</p>
                      <p className="text-[13px] text-muted-foreground">{[eventTypeLabel(e.event_type), e.place].filter(Boolean).join(' · ')}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
                        {e.selection && e.status === 'registered'
                          ? <InterestBadge state="invited" />
                          : <RegBadge state={e.status === 'registered' ? 'registered' : 'waiting'} />}
                        {e.join_url && <JoinMeetingLink url={e.join_url} variant="button" />}
                        {e.online && e.status === 'registered' && !e.join_url && (
                          <span className="text-[13px] text-muted-foreground">The link to join will be in your emails and here once the organisers add it.</span>
                        )}
                      </div>
                    </div>
                    <div className="w-full pl-[3.75rem] sm:w-auto sm:shrink-0 sm:pl-0">
                      {e.selection ? (
                        // Invited by the organisers: no self-service cancelling.
                        <p className="max-w-[16rem] text-[13px] text-muted-foreground">
                          Can&rsquo;t come? Write to <a data-ro className="text-accent underline" href={`mailto:${OPS_EMAIL}?subject=${encodeURIComponent(`Company visit: ${e.title}`)}`}>{OPS_EMAIL}</a> at once, so your place can go to another member.
                        </p>
                      ) : (
                      <Button data-ro variant="outline" size="sm" className="w-full sm:w-auto h-11 lg:h-9" disabled={busyId === e.id} onClick={() => setConfirmCancel(e)}>
                        {busyId === e.id ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                        {e.status === 'registered' ? "Can't make it" : 'Leave the waiting list'}
                      </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {toJoin.length > 0 ? (
              <ul className="space-y-2" aria-label="Events open for registration">
                {toJoin.map((e) => (
                  <li key={e.id} className="flex flex-wrap items-start gap-x-3 gap-y-2 border border-separator bg-background px-3 py-3 sm:flex-nowrap sm:items-center">
                    <DateBlock ymd={e.start_at ? romeYmd(e.start_at) : e.date} />
                    <div className="min-w-0 flex-1">
                      <p className="text-[12px] uppercase tracking-wider text-accent">{formatDay(e.start_at || e.date)}{e.start_at ? ` · ${formatTime(e.start_at)}` : ''}</p>
                      <p className="font-serif text-[18px] leading-snug text-foreground">{e.title}</p>
                      <p className="text-[13px] text-muted-foreground">
                        {[eventTypeLabel(e.event_type), e.place, e.selection ? 'Members and alumni' : AUDIENCE_LABELS[e.audience], placesLeft(e)].filter(Boolean).join(' · ')}
                      </p>
                      {e.selection && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                          {e.interest && <InterestBadge state={e.interest} />}
                          <span className="text-[13px] text-muted-foreground">
                            {e.interest === 'not_selected'
                              ? 'Not this time: if a place opens up, you will be emailed.'
                              : e.interest === 'withdrawn'
                                ? 'You told the organisers you cannot come.'
                                : e.interest === 'received'
                                  ? `The decision comes by email after the form closes${e.interest_closes_at ? ` on ${formatClosing(e.interest_closes_at)}` : ''}.`
                                  : `Register your interest with your CV by ${formatClosing(e.interest_closes_at)}.`}
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="w-full pl-[3.75rem] sm:w-auto sm:shrink-0 sm:pl-0">
                      {e.selection ? (
                        !e.interest || (e.interest === 'received' && interestOpen({ registration_enabled: true, interest_closes_at: e.interest_closes_at })) ? (
                          <Button data-ro size="sm" className="w-full sm:w-auto h-11 lg:h-9" variant={e.interest ? 'outline' : 'solid'} asChild>
                            <a href={`/events/${e.id}/register`} target="_blank" rel="noopener noreferrer">{e.interest ? 'See or replace my CV' : 'Register your interest'}</a>
                          </Button>
                        ) : null
                      ) : (
                      <Button
                        data-ro size="sm" className="w-full sm:w-auto h-11 lg:h-9"
                        variant={isFull(e) ? 'outline' : 'solid'}
                        disabled={busyId === e.id} onClick={() => register(e)}
                        aria-label={`${isFull(e) ? 'Join the waiting list for' : 'Register for'} ${e.title}`}
                      >
                        {busyId === e.id ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                        {isFull(e) ? 'Join the waiting list' : 'Register'}
                      </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            ) : mine.length === 0 && upcomingTickets.length === 0 ? (
              // Step 124: the title alone. That new events appear here once
              // their registration opens goes without saying.
              <EmptyState icon={<CalendarCheck className="h-5 w-5" />} title="Nothing open for registration right now" quiet />
            ) : null}
            {/* Step 124: fewer words. Register says what it does; only a
                company visit, which selects, keeps its line. */}
            {toJoin.some((e) => e.selection) && (
              <p className="text-[13px] text-muted-foreground">
                A company visit selects its participants: you register your interest with your CV.
              </p>
            )}
          </section>

          {/* ---- 2. Your collection (Step 122; a deck since Step 123) ---- */}
          {collection && (
            <section aria-labelledby="my-collection" className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <h2 id="my-collection" className="flex items-center gap-2 font-serif text-xl text-accent">
                  <Award aria-hidden className="h-5 w-5" />Your collection
                  <HelpDot page="events-mine" topic="tickets" />
                </h2>
                {/* Step 124: no count of the tickets: the decks are the collection. */}
              </div>

              {collection.awaiting.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-[12px] uppercase tracking-wider text-muted-foreground">Awaiting attendance</h3>
                  <ul className="flex flex-wrap gap-4" aria-label="Tickets awaiting attendance">
                    {collection.awaiting.map((t) => <li key={t.id}><AwaitingTicket ticket={t} /></li>)}
                  </ul>
                  <p className="max-w-2xl text-[13px] text-muted-foreground">
                    A ticket joins your collection once your attendance is recorded.
                  </p>
                </div>
              )}

              {bySemester.length > 0 ? (
                // Step 125: one row, newest first; the earlier semesters follow to the right.
                <DeckRail
                  count={bySemester.length}
                  hint={finePointer ? 'Point at a deck to fan it out.' : 'Tap a deck to fan it out, and a ticket to lift it.'}
                >
                  {bySemester.map((g) => (
                    <div key={g.label} role="listitem" className="shrink-0 basis-[74%] snap-start sm:basis-[22rem] lg:basis-[27rem]" data-deck-col>
                      <h3 className="text-center text-[12px] uppercase tracking-wider text-muted-foreground">{g.label}</h3>
                      <TicketDeck
                        tickets={g.list} label={g.label}
                        arriving={arriving && g.list.some((t) => t.id === arriving) ? arriving : null}
                        onArrived={() => { if (arriving) TORN.add(arriving); setArriving(null); }}
                      />
                    </div>
                  ))}
                </DeckRail>
              ) : (
                <EmptyState icon={<Award className="h-5 w-5" />} title="Your first ticket is waiting">
                  Register for an event and attend it: its ticket stays here for good, with every one that follows.
                </EmptyState>
              )}
            </section>
          )}

          {/* ---- 3. This semester ------------------------------------- */}
          <section aria-labelledby="my-history" className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 id="my-history" className="flex items-center gap-2 font-serif text-xl text-accent">
                <CalendarDays aria-hidden className="h-5 w-5" />{viewing ? viewing.label : 'This semester'}
                <HelpDot page="events-mine" topic="history" />
              </h2>
              {history.length > 0 && (
                <div role="group" aria-label="Show" className="inline-flex border border-separator">
                  {(['all', 'attended', 'missed'] as Filter[]).map((f) => (
                    <button
                      key={f} type="button" data-ro aria-pressed={filter === f} onClick={() => setFilter(f)}
                      className={`px-3 h-11 lg:h-auto lg:py-1.5 text-[13px] capitalize transition-colors ${filter === f ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:text-accent'}`}
                    >
                      {f === 'all' ? `All ${history.length}` : f === 'attended' ? `Attended ${attended}` : `Missed ${missed}`}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {history.length === 0 ? (
              earlierBusy ? <WorkspaceLoader /> : (
                <EmptyState icon={<CalendarX2 className="h-5 w-5" />} title={viewing ? `No attendance recorded for you in ${viewing.label}` : 'No attendance taken yet this semester'}>
                  {viewing ? 'Events of that semester where your attendance was recorded appear here.' : 'Events appear here once they have taken place and their attendance has been recorded.'}
                </EmptyState>
              )
            ) : shown.length === 0 ? (
              <p className="border border-dashed border-separator px-4 py-5 text-sm text-muted-foreground">
                {filter === 'missed' ? 'You have not missed any event this semester.' : 'No event attended yet this semester.'}
              </p>
            ) : (
              <ul className="divide-y divide-separator border border-separator bg-background">
                {shown.map((h) => (
                  <li key={h.id} className="flex flex-col gap-1.5 px-3 py-2.5 sm:flex-row sm:items-center sm:gap-3">
                    <span className="w-28 shrink-0 text-[13px] text-muted-foreground">{formatDay(h.start_at || h.date, { month: 'short', weekday: false })}</span>
                    <span className="min-w-0 flex-1 text-[15px] leading-snug text-foreground">{h.title}</span>
                    <span className="shrink-0"><AttendanceStatus status={h.status as MyHistoryStatus} short /></span>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-[13px] text-muted-foreground">
              Counted: the events of {(viewing ?? semester).label} {viewing ? '' : 'held so far '}where attendance was taken, Association on Display days included, as in People &gt; Members.
              Attended means you were marked present at the event.
            </p>
            {/* Step 127: an earlier semester, one small button away; this semester, back. */}
            <div className="flex flex-wrap items-center gap-2" data-my-events-earlier>
              {viewing && (
                <Button type="button" data-ro variant="outline" size="sm" className="h-11 font-body lg:h-8" onClick={() => setViewing(null)}>
                  <CalendarDays className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />This semester
                </Button>
              )}
              {earlierSemesters.filter((s) => s.key !== viewing?.key).slice(0, viewing ? 6 : 1).map((s) => (
                <Button key={s.key} type="button" data-ro variant="outline" size="sm" className="h-11 font-body lg:h-8" disabled={earlierBusy} onClick={() => void openEarlier(s)}>
                  <History className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />{viewing ? s.label : `Earlier semesters: ${s.label}`}
                </Button>
              ))}
            </div>
          </section>

          {/* ---- 4. Something wrong? ---------------------------------- */}
          <section aria-labelledby="my-correction" className={`border-l-4 p-4 sm:p-5 ${registeredAbsent ? 'border-amber-500 bg-amber-50' : 'border-accent bg-accent/[0.04]'}`}>
            <h2 id="my-correction" className="font-serif text-lg text-accent">Was your attendance not recorded correctly?</h2>
            <p className="mt-1.5 max-w-3xl text-[15px] leading-relaxed text-foreground">
              {registeredAbsent
                ? `${registeredAbsent === 1 ? 'One event shows' : `${registeredAbsent} events show`} you as registered but not present. `
                : ''}
              If you were at an event that shows as missed, tell the Head of Operations{data.head_of_operations ? `, ${data.head_of_operations},` : ''} on
              WhatsApp, or write to <a data-ro href={`mailto:${OPS_EMAIL}?subject=${encodeURIComponent('Attendance correction')}`} className="text-accent underline underline-offset-4">{OPS_EMAIL}</a>,
              with the event's name and date. The list can be corrected until the end of the semester.
            </p>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5"><MessageCircle aria-hidden className="h-4 w-4" />WhatsApp: the Head of Operations</span>
              <span className="inline-flex items-center gap-1.5"><Mail aria-hidden className="h-4 w-4" />{OPS_EMAIL}</span>
              {onNavigate && access.canView('events-on-display') && (
                <button type="button" data-ro onClick={() => onNavigate('events', 'events-on-display')} className="min-h-11 text-accent underline-offset-4 hover:underline lg:min-h-0">
                  Sign up for Association on Display
                </button>
              )}
            </div>
          </section>
        </div>
      )}

      <AlertDialog open={!!confirmCancel} onOpenChange={(o) => { if (!o) setConfirmCancel(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmCancel?.status === 'waitlisted' ? 'Leave the waiting list?' : 'Cancel your registration?'}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmCancel?.status === 'waitlisted'
                ? `You will no longer be offered a place at ${confirmCancel?.title ?? 'this event'}.`
                : `Your place at ${confirmCancel?.title ?? 'this event'} goes to the next person waiting, if there is one, and you receive an email to confirm. You can register again while places are left.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-ro>Keep it</AlertDialogCancel>
            <AlertDialogAction data-ro onClick={(ev) => { ev.preventDefault(); if (confirmCancel) cancel(confirmCancel); }} disabled={!!busyId}>
              {busyId ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {confirmCancel?.status === 'waitlisted' ? 'Leave the list' : 'Cancel my place'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
