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

// =====================================================================
// THE DECK (Step 123). The tickets of the events attended rest as a
// stacked deck, one per semester, and fan out like a hand of cards when
// the deck is pointed at or tapped. Each card turns about a point below
// its own foot (DECK_PIVOT card heights from its top); the fan is as wide
// as the page allows and never wider, so it never spills sideways.
//
// Step 125: a small deck opens as clearly as a large one (a fan spans at
// least DECK_MIN_SPAN degrees, so two tickets part as a hand does, where
// they used to move by a few degrees), and a resting deck is already a
// little fanned (DECK_REST_SHARE of its open fan), so it reads at once as
// several tickets; pointing at it widens the same fan.
// =====================================================================

/** How many cards a deck shows; older ones of a long semester stay underneath. */
export const DECK_SHOWN = 9;
/** Where the cards turn: this many card heights below the top of the card. */
export const DECK_PIVOT = 1.35;
/** The widest a fan opens on either side, and the most between two cards, in degrees. */
export const DECK_MAX_ANGLE = 24;
export const DECK_MAX_STEP = 26;
/** The least a fan spans from its first card to its last, and how much more each card adds (Step 125). */
export const DECK_MIN_SPAN = 26;
export const DECK_SPAN_PER_CARD = 9;
/** A resting deck is this share of its open fan, never turning a card more than DECK_REST_MAX (Step 125). */
export const DECK_REST_SHARE = 0.3;
export const DECK_REST_MAX = 6;
/** A lifted card is drawn this far out of the hand, along its own length, and grows this much. */
export const DECK_LIFT = 24;
export const DECK_LIFT_SCALE = 1.03;
/** The space kept clear between the deck's widest card and the edge of its column. */
export const DECK_MARGIN = 8;
/** The small turn added to each resting card, so the deck reads as paper and not as a drawing. */
export const DECK_REST = [0, -0.7, 0.5, -0.4, 0.8, -0.9, 0.4, -0.7, 0.9] as const;
/** How far each resting card sits below the one above it. */
export const DECK_REST_STEP = 2;

const RAD = Math.PI / 180;

/**
 * The widest angle, in degrees, at which a card turned about the pivot and
 * lifted still keeps its outer top corner inside a column `width` wide.
 * That corner lies at A cos(a) + B sin(a) from the centre line.
 */
function deckReach(width: number, cardW: number, cardH: number): number {
  const A = (DECK_LIFT_SCALE * cardW) / 2;
  const B = DECK_LIFT_SCALE * DECK_PIVOT * cardH + DECK_LIFT;
  const C = width / 2 - DECK_MARGIN;
  if (C <= A) return 0;
  const R = Math.hypot(A, B);
  if (C >= R) return 90;
  return (Math.atan2(B, A) - Math.acos(C / R)) / RAD;
}

/**
 * The angle of each card of a fanned deck of `n`, left to right, in a
 * column `width` wide: a span of at least DECK_MIN_SPAN degrees, growing
 * with the cards, within what the column allows.
 */
export function deckFan(n: number, width: number, cardW: number, cardH: number): number[] {
  if (n <= 1) return [0];
  const max = Math.max(0, Math.min(DECK_MAX_ANGLE, deckReach(width, cardW, cardH)));
  const wanted = Math.max(DECK_MIN_SPAN, DECK_SPAN_PER_CARD * n);
  const step = Math.min(DECK_MAX_STEP, Math.min(wanted, 2 * max) / (n - 1));
  const span = step * (n - 1);
  return Array.from({ length: n }, (_, i) => Number((-span / 2 + i * step).toFixed(3)));
}

/**
 * The angle of each card of the same deck at rest, left to right: a share
 * of its open fan with a touch of each card's own turn, so a resting deck
 * shows how many tickets it holds and opens by widening (Step 125).
 */
export function deckRest(angles: readonly number[]): number[] {
  const n = angles.length;
  return angles.map((a, i) => {
    const share = Math.max(-DECK_REST_MAX, Math.min(DECK_REST_MAX, a * DECK_REST_SHARE));
    return Number((share + (n > 1 ? (DECK_REST[n - 1 - i] ?? 0) : 0)).toFixed(3));
  });
}

export interface DeckLayout {
  /** Each card's angle when the deck is fanned, left to right. */
  angles: number[];
  /** Each card's angle when the deck rests, left to right (Step 125). */
  rest: number[];
  /** Where the top edge of a resting card sits, leaving room above for a lifted one. */
  top: number;
  /** The deck's height, leaving room below for the fan's lowest corner. */
  height: number;
}

/**
 * Where a deck of `n` cards, each `cardW` by `cardH`, is drawn in a column
 * `width` wide: the room above a lifted card and below a fanned or resting
 * one is measured from the same turns the cards are given, so a deck never
 * reaches over the line above it or the deck below it.
 */
export function deckLayout(n: number, width: number, cardW: number, cardH: number): DeckLayout {
  const angles = deckFan(n, width, cardW, cardH);
  const rest = deckRest(angles);
  const widest = Math.max(0, ...angles.map((a) => Math.abs(a)), ...rest.map((a) => Math.abs(a))) * RAD;
  const below = (DECK_PIVOT - 1) * cardH;
  // Above: the lifted card's outer top corner, highest where tan(a) = A / B.
  const A = (DECK_LIFT_SCALE * cardW) / 2;
  const B = DECK_LIFT_SCALE * DECK_PIVOT * cardH + DECK_LIFT;
  const turn = Math.min(widest, Math.atan2(A, B));
  const above = A * Math.sin(turn) + B * Math.cos(turn) - DECK_PIVOT * cardH;
  // Below: the outer bottom corner of the widest card, fanned or resting.
  const drop = (a: number) => (cardW / 2) * Math.sin(a) + below * (1 - Math.cos(a));
  let low = drop(widest);
  for (let i = 0; i < Math.min(n, DECK_SHOWN); i += 1) {
    low = Math.max(low, i * DECK_REST_STEP + drop(Math.abs(rest[n - 1 - i] ?? 0) * RAD));
  }
  const top = Math.ceil(Math.max(0, above)) + 6;
  return { angles, rest, top, height: Math.ceil(top + cardH + low) + 6 };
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
