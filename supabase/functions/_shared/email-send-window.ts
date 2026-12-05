// =====================================================================
// WHEN AN EMAIL GOES OUT (Step 119). One file, mirrored for the browser
// in src/lib/email-send-window.ts.
// ---------------------------------------------------------------------
// The President asked that most emails reach people in working hours:
// Monday to Friday 08:00 to 20:00 and Saturday 09:00 to 17:00, Rome time,
// never on Sunday. Some are better received at once, so each email has
// one of two windows:
//
//   immediate      sent at once, at any hour. What the reader just did
//                  (a confirmation, a receipt, a booking), anything with
//                  a clock running (an invitation to book within 72
//                  hours, an offer to accept by a date, a reminder before
//                  a deadline or a call), entry codes, and the event
//                  reminders, which keep their own hours (09:00 to 21:00,
//                  the day before included, even on a Sunday).
//   working_hours  held until the next working hour, then sent. News the
//                  reader did not ask for at that moment: outcomes,
//                  campaigns, reminders without a deadline, notices to
//                  the Board and to Media & Communication.
//
// The database decides as each email is handed to the queue
// (public.enqueue_email reads auto_email_templates.send_window; a held
// email waits in email_held and release_held_emails sends it when the
// window opens). The President can change any email's window in
// Settings > Emails > Automatic Emails. EMAIL_SEND_WINDOWS is the window
// each email starts with: anything not listed is immediate.
// =====================================================================

export type SendWindow = 'immediate' | 'working_hours';

export const SEND_WINDOW_LABELS: Record<SendWindow, string> = {
  immediate: 'At once, at any hour',
  working_hours: 'In working hours',
};

/** Monday to Friday 08:00 to 20:00, Saturday 09:00 to 17:00, Rome time; never on Sunday. */
export const WORKING_HOURS = {
  timeZone: 'Europe/Rome',
  /** ISO weekday (1 Monday ... 7 Sunday) to [opens, closes] in hours, or null when closed. */
  days: { 1: [8, 20], 2: [8, 20], 3: [8, 20], 4: [8, 20], 5: [8, 20], 6: [9, 17], 7: null } as Record<number, [number, number] | null>,
  summary: 'Monday to Friday 08:00 to 20:00, Saturday 09:00 to 17:00 (Rome time), never on Sunday',
};

/** The emails that wait for working hours; every other email goes at once. */
export const EMAIL_SEND_WINDOWS: Record<string, SendWindow> = {
  // Recruiting: outcomes and notices nobody is waiting on that minute.
  rejection_pre_interview: 'working_hours',
  rejection_post_interview: 'working_hours',
  division_reassignment: 'working_hours',
  offer_withdrawn: 'working_hours',
  offer_expired: 'working_hours',
  staff_offer_sent: 'working_hours',
  staff_offer_accepted: 'working_hours',
  staff_offer_declined: 'working_hours',
  staff_offer_expired: 'working_hours',
  // Members: campaigns and reminders without a deadline that day.
  commitment_request: 'working_hours',
  commitment_reminder: 'working_hours',
  ws_fee_collection: 'working_hours',
  ws_membership_reminder: 'working_hours',
  ws_fee_payment_received: 'working_hours',
  ws_complete_profile: 'working_hours',
  // Events and visits: the thank-you after an event, a visit not given.
  ws_event_thank_you: 'working_hours',
  company_visit_not_selected: 'working_hours',
  // Reports (Step 119): the request to Media & Communication.
  ws_report_media_coverage: 'working_hours',
};

export function sendWindowOf(key: string): SendWindow {
  return EMAIL_SEND_WINDOWS[key] ?? 'immediate';
}

/** The date and time a moment reads as in Rome. */
function romeParts(d: Date): { y: number; m: number; day: number; dow: number; minutes: number } {
  const f = new Intl.DateTimeFormat('en-GB', {
    timeZone: WORKING_HOURS.timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short',
  });
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
  const dow = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 }[p.weekday as string] ?? 1;
  return { y: Number(p.year), m: Number(p.month), day: Number(p.day), dow, minutes: Number(p.hour) * 60 + Number(p.minute) };
}

/** Whether a moment falls in working hours. */
export function inWorkingHours(d: Date): boolean {
  const r = romeParts(d);
  const span = WORKING_HOURS.days[r.dow];
  return !!span && r.minutes >= span[0] * 60 && r.minutes < span[1] * 60;
}

/** The Rome wall-clock time on a given day, as a moment. */
function romeMoment(y: number, m: number, day: number, hour: number): Date {
  // Start from that wall-clock time read as UTC, then correct by Rome's offset at it.
  const guess = new Date(Date.UTC(y, m - 1, day, hour, 0, 0));
  const back = romeParts(guess);
  const shown = Date.UTC(back.y, back.m - 1, back.day, Math.floor(back.minutes / 60), back.minutes % 60);
  return new Date(guess.getTime() - (shown - guess.getTime()));
}

/** The moment an email held now would go: now when inside the window, otherwise the next opening. */
export function nextWorkingTime(d: Date): Date {
  if (inWorkingHours(d)) return d;
  const start = romeParts(d);
  for (let i = 0; i < 8; i += 1) {
    const day = new Date(Date.UTC(start.y, start.m - 1, start.day + i, 12));
    const p = romeParts(day);
    const span = WORKING_HOURS.days[p.dow];
    if (!span) continue;
    const opens = romeMoment(p.y, p.m, p.day, span[0]);
    if (opens.getTime() > d.getTime()) return opens;
  }
  return d;
}
