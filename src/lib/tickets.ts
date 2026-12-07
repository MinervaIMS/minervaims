// =====================================================================
// EVENT TICKETS (Step 122): Events > My Events.
// ---------------------------------------------------------------------
// Every event a member registers for becomes a ticket. The server
// (admin-event-reg, `my-tickets`) says which tickets a member holds and
// in what state; this file says how each one is drawn and how a
// collection reads, so the page and its test share one rule.
//
//   upcoming  an event still to come: the entry code of the
//             confirmation email (a QR the door scans), or, online, the
//             way in;
//   attended  marked present: the ticket is kept for good, in the
//             member's collection;
//   awaiting  the event is over and its attendance is still being taken.
//             A ticket for an event the member missed leaves the
//             collection once TICKET_PRESENT_SHARE of the list has been
//             marked present without them, and comes back if their
//             presence is recorded later (the server works it out every
//             time it is read).
// =====================================================================

/** The share of the list marked present after which a missed ticket leaves (the server's own number). */
export const TICKET_PRESENT_SHARE = 0.3;

export type TicketState = 'upcoming' | 'attended' | 'awaiting';

export interface MyTicket {
  /** The registration it was issued for. */
  id: string;
  event_id: string;
  title: string;
  date: string;
  start_at: string | null;
  end_at: string | null;
  date_tbc: boolean;
  place: string | null;
  online: boolean;
  event_type: string;
  guest: string[];
  moderator: string | null;
  division: string | null;
  poster_url: string | null;
  audience: string | null;
  state: TicketState;
  /** The entry code of an event still to come, held in person (the QR). */
  token: string | null;
  /** The way into an event still to come, held online (private to the member). */
  join_url: string | null;
  /** The ticket's number, as printed on it. */
  number: string;
  registered_at: string | null;
}

export interface MyTicketsData {
  /** The member's name, printed on every ticket. */
  holder: string | null;
  share: number;
  tickets: MyTicket[];
}

/**
 * The four ways a ticket is drawn:
 *   virtual   held online: the way in instead of a code at the door;
 *   meeting   a meeting of the Society (internal, association-wide, or a
 *             general assembly): formal, with the seal;
 *   speaker   a guest or an alumnus speaking: their name leads;
 *   in_person every other event held in person.
 */
export type TicketKind = 'virtual' | 'meeting' | 'speaker' | 'in_person';

const MEETING_TYPES = new Set(['meeting', 'association_wide', 'assembly']);
const SPEAKER_TYPES = new Set(['guest', 'guest_event', 'alumni_call']);

export function ticketKind(t: Pick<MyTicket, 'online' | 'event_type' | 'guest'>): TicketKind {
  if (t.online) return 'virtual';
  if (MEETING_TYPES.has(t.event_type)) return 'meeting';
  if (SPEAKER_TYPES.has(t.event_type) || (t.guest ?? []).some((g) => g.trim())) return 'speaker';
  return 'in_person';
}

export const TICKET_KIND_LABELS: Record<TicketKind, string> = {
  virtual: 'Online',
  meeting: 'Meeting',
  speaker: 'Guest speaker',
  in_person: 'In person',
};

/** The service an online event is held on, read from its link, or null. */
export function platformOf(url: string | null | undefined): string | null {
  if (!url) return null;
  let host = '';
  try { host = new URL(url).hostname.toLowerCase(); } catch { return null; }
  if (host.endsWith('teams.microsoft.com') || host.endsWith('teams.live.com')) return 'Microsoft Teams';
  if (host.endsWith('zoom.us')) return 'Zoom';
  if (host.endsWith('meet.google.com')) return 'Google Meet';
  if (host.endsWith('webex.com')) return 'Webex';
  return null;
}

/** The QR of an entry code: the same image as the confirmation email's (checkin-qr). */
export function ticketQrUrl(token: string, base: string = import.meta.env.VITE_SUPABASE_URL ?? ''): string {
  return `${String(base).replace(/\/+$/, '')}/functions/v1/checkin-qr?t=${encodeURIComponent(token)}`;
}

/** The milestones of a collection, by the number of tickets of events attended. */
export const TICKET_LEVELS: readonly { at: number; name: string }[] = [
  { at: 1, name: 'First ticket' },
  { at: 5, name: 'Regular' },
  { at: 10, name: 'Familiar face' },
  { at: 20, name: 'Cornerstone' },
  { at: 35, name: 'Hall of Fame' },
];

/** Where a collection stands: its level, the next one and how far there is to go. */
export function ticketLevel(collected: number): {
  level: { at: number; name: string } | null;
  next: { at: number; name: string } | null;
  /** 0 to 1, from the level reached to the next one. */
  progress: number;
} {
  const n = Math.max(0, Math.floor(collected));
  let level: { at: number; name: string } | null = null;
  let next: { at: number; name: string } | null = null;
  for (const l of TICKET_LEVELS) {
    if (n >= l.at) level = l;
    else { next = l; break; }
  }
  const from = level?.at ?? 0;
  const progress = next ? Math.min(1, Math.max(0, (n - from) / (next.at - from))) : 1;
  return { level, next, progress };
}

/** The tickets of a collection, newest first: attended ones, and those still awaiting attendance. */
export function collectionOf(tickets: readonly MyTicket[]): { attended: MyTicket[]; awaiting: MyTicket[] } {
  const when = (t: MyTicket) => t.start_at || t.date;
  const newest = (a: MyTicket, b: MyTicket) => when(b).localeCompare(when(a));
  return {
    attended: tickets.filter((t) => t.state === 'attended').sort(newest),
    awaiting: tickets.filter((t) => t.state === 'awaiting').sort(newest),
  };
}
