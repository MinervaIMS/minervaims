// =====================================================================
// YOUR SEMESTER, IN REVIEW (Step 123b): when each story opens, what each
// member is shown, and its words. One file, read by the story on the
// screen, by the pictures downloaded from it and by the tests.
//
// WHEN. A semester's story opens at midnight, Rome time, on the Saturday
// of the penultimate full weekend of January (Fall) or of June (Spring),
// and stays until the next one opens. The first is Fall 2026. The
// database's twin, for the email that says a story is open, is
// `public.semester_story_opens` (migration 20270115090100).
//
// WHO SEES WHAT. Everyone: their role, and Minerva's semester (event
// registrations, pages published, the alumni and the globe). Then, by
// the roles they held that semester:
//   * the President and the Vice-President: every event held and every
//     report published;
//   * Operations: every event held (the team organises them);
//   * Media & Communication: every event and every report (the team
//     covers them all);
//   * the Head of a research division: the reports their division
//     published;
//   * everyone else: the events they attended, the reports that name
//     them, and their division's semester.
// =====================================================================

import { semesterOf } from '@/lib/semester';
import { rosterDivisionLabel } from '@/lib/rosters';

/** The first semester with a story. */
export const REVIEW_FIRST_SEMESTER = '2026-fall';

const keyOrdinal = (key: string) => {
  const [y, season] = key.split('-');
  return parseInt(y, 10) * 2 + (season === 'fall' ? 1 : 0);
};
const keyOf = (ordinal: number) => `${Math.floor(ordinal / 2)}-${ordinal % 2 === 1 ? 'fall' : 'spring'}`;
export const nextSemesterKey = (key: string) => keyOf(keyOrdinal(key) + 1);
export const semesterKeyLabel = (key: string) => {
  const [y, season] = key.split('-');
  return `${season === 'fall' ? 'Fall' : 'Spring'} ${y}`;
};

/** The day of the month of the Saturday of a month's penultimate full weekend. */
export function penultimateWeekendSaturday(year: number, month: number): number {
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const saturdays: number[] = [];
  for (let d = 1; d + 1 <= days; d += 1) {
    if (new Date(Date.UTC(year, month - 1, d)).getUTCDay() === 6) saturdays.push(d);
  }
  return saturdays[saturdays.length - 2];
}

/**
 * When a semester's story opens: midnight in Rome at the start of that
 * Saturday (Rome is an hour ahead of UTC in January, two in June).
 */
export function storyOpensAt(semesterKey: string): number {
  const [y, season] = semesterKey.split('-');
  const year = parseInt(y, 10);
  if (season === 'fall') {
    const d = penultimateWeekendSaturday(year + 1, 1);
    return Date.UTC(year + 1, 0, d) - 3600 * 1000;
  }
  const d = penultimateWeekendSaturday(year, 6);
  return Date.UTC(year, 5, d) - 2 * 3600 * 1000;
}

export interface StoryWindow { key: string; label: string; opensAt: number; closesAt: number }

/** The story open now, if any: the latest one opened, until the next opens. */
export function openStory(now: number = Date.now()): StoryWindow | null {
  let key = REVIEW_FIRST_SEMESTER;
  if (now < storyOpensAt(key)) return null;
  while (storyOpensAt(nextSemesterKey(key)) <= now) key = nextSemesterKey(key);
  return { key, label: semesterKeyLabel(key), opensAt: storyOpensAt(key), closesAt: storyOpensAt(nextSemesterKey(key)) };
}

/** The next story to open after now. */
export function nextStory(now: number = Date.now()): StoryWindow {
  const open = openStory(now);
  const key = open ? nextSemesterKey(open.key) : REVIEW_FIRST_SEMESTER;
  return { key, label: semesterKeyLabel(key), opensAt: storyOpensAt(key), closesAt: storyOpensAt(nextSemesterKey(key)) };
}

/**
 * The story the President and the Vice-President can preview: the open one,
 * or else the current semester's, so they see it before members do.
 */
export function previewStoryKey(now: number = Date.now()): string {
  return openStory(now)?.key ?? semesterOf(new Date(now)).key;
}

/** "Saturday 23 January 2027", on Rome's calendar. */
export function storyDate(ms: number): string {
  const parts = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Rome' }).formatToParts(ms);
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${part('weekday')} ${part('day')} ${part('month')} ${part('year')}`;
}

// ── Who sees what ─────────────────────────────────────────────────────

export interface StoryRole { role: string; division: string | null }
export type EventsScope = 'society' | 'operations' | 'media' | 'own';
export type ReportsScope = 'society' | 'media' | 'division' | 'own';

const NOT_RESEARCH = new Set(['board', 'media', 'operations', 'none', '']);

export function storyScopes(roles: StoryRole[]): { events: EventsScope; reports: ReportsScope; division: string | null; head: boolean } {
  const presidency = roles.some((r) => /^(President|Vice President)\b/.test(r.role));
  const media = roles.some((r) => r.division === 'media');
  const operations = roles.some((r) => r.division === 'operations');
  const headOf = roles.find((r) => /^(Co-)?Head of /.test(r.role) && !NOT_RESEARCH.has(r.division ?? ''));
  const research = roles.find((r) => !NOT_RESEARCH.has(r.division ?? ''));
  return {
    events: presidency ? 'society' : media ? 'media' : operations ? 'operations' : 'own',
    reports: presidency ? 'society' : media ? 'media' : headOf ? 'division' : 'own',
    division: headOf?.division ?? research?.division ?? null,
    head: !!headOf,
  };
}

// ── What the story is told from ───────────────────────────────────────

/** `semester_review` (migration 20270115090000): the Society's figures for the semester. */
export interface SemesterStats {
  semester: string;
  label: string;
  events_held: number;
  events: { title: string; date: string; event_type: string | null; online: boolean }[];
  registrations: number;
  reports_published: number;
  reports: { title: string; division: string | null; date: string }[];
  pages_published: number;
  pages_measured: number;
  divisions: { division: string; reports: number; pages: number; people: number }[];
  alumni: number;
}

export interface StoryCard { title: string; date: string; kind: string | null; online?: boolean }
export interface StoryItem { title: string; meta: string }
export interface StoryFigure { value: number; label: string }

export type StoryScene =
  | { kind: 'open'; label: string; thanks: string }
  | { kind: 'role'; kicker: string; roles: string[]; thanks: string }
  | { kind: 'events'; kicker: string; headline: string; cards: StoryCard[]; own: boolean }
  | { kind: 'reports'; kicker: string; headline: string; items: StoryItem[]; more: number }
  | { kind: 'division'; kicker: string; figures: StoryFigure[] }
  | { kind: 'society'; kicker: string; figures: StoryFigure[]; alumni: number }
  | { kind: 'close'; title: string; line: string };

const count = (n: number) => new Intl.NumberFormat('en-GB').format(n);
const plural = (n: number, one: string, many: string) => (n === 1 ? one : `${count(n)} ${many}`);
const dayMonth = (date: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${date.slice(0, 10)}T00:00:00Z`));

/** The thank-you that opens the story. */
export const storyThanks = (firstName: string | null) => (firstName ? `Thanks ${firstName} for your contributions.` : 'Thanks for your contributions.');

/**
 * The thank-you for the role held (Step 124): the story names the role of
 * the semester, never the one before it, and thanks the member for what
 * that role gave the Society, in the words the President chose for each.
 * The most senior role of the semester speaks for it.
 */
export function roleThanks(roles: StoryRole[]): string {
  const has = (re: RegExp) => roles.some((r) => re.test(r.role));
  if (has(/^President\b/)) return 'Thank you for setting our direction and the path ahead.';
  if (has(/^Vice President\b/)) return 'Thank you for coordinating the Society and contributing to its growth.';
  if (has(/^(Co-)?Head of Asset Management\b/)) return 'Thank you for guiding our funds and the people who manage them.';
  if (has(/^(Co-)?Head of Media/)) return 'Thank you for shaping how the Society is seen and heard.';
  if (has(/^(Co-)?Head of Operations\b/)) return 'Thank you for keeping the Society running, event after event.';
  const head = roles.find((r) => /^(Co-)?Head of /.test(r.role));
  if (head) {
    const area = head.division && !NOT_RESEARCH.has(head.division) ? rosterDivisionLabel(head.division) : head.role.replace(/^(Co-)?Head of /, '');
    return `Thank you for coordinating our work in ${area}.`;
  }
  if (has(/^Portfolio Manager\b/)) return 'Thank you for managing your fund with care and conviction.';
  if (has(/Team Leader$/)) return 'Thank you for leading your team, report after report.';
  if (has(/Senior Analyst$/)) return 'Thank you for guiding the analysts working beside you.';
  if (roles.some((r) => r.division === 'media' || /^Media/.test(r.role))) return 'Thank you for developing the social media coverage of our activities.';
  if (roles.some((r) => r.division === 'operations' || /^Operations/.test(r.role))) return 'Thank you for making our events possible.';
  if (roles.some((r) => r.division === 'portfolio' || /^Portfolio Management/.test(r.role))) return 'Thank you for helping manage our funds, one decision at a time.';
  if (has(/Analyst$/)) return 'Thank you for the research you brought to the Society.';
  if (has(/Advisor$/)) return 'Thank you for the experience and the advice you shared with us.';
  return 'Thank you for being part of Minerva this semester.';
}

export function storyScenes(input: {
  label: string;
  firstName: string | null;
  roles: StoryRole[];
  /** The events the member attended that semester (their tickets). */
  attended: StoryCard[];
  /** The member's published reports dated in the semester. */
  mine: { title: string; role: string | null }[];
  stats: SemesterStats | null;
}): StoryScene[] {
  const { label, firstName, roles, attended, mine, stats } = input;
  const scope = storyScopes(roles);
  const scenes: StoryScene[] = [{ kind: 'open', label, thanks: storyThanks(firstName) }];

  // Step 124: the role of the semester alone, with its thank-you.
  const roleNames = [...new Set(roles.map((r) => r.role))];
  if (roleNames.length) {
    scenes.push({ kind: 'role', kicker: 'This semester you were', roles: roleNames, thanks: roleThanks(roles) });
  }

  // The events.
  if (scope.events !== 'own' && stats && stats.events_held > 0) {
    const n = stats.events_held;
    const words: Record<Exclude<EventsScope, 'own'>, [string, string]> = {
      society: ["The Society's events", plural(n, 'One event held', 'events held')],
      operations: ['Organised by Operations', plural(n, 'One event organised', 'events organised')],
      media: ['Covered by Media & Communication', plural(n, 'One event covered', 'events covered')],
    };
    const [kicker, headline] = words[scope.events];
    scenes.push({ kind: 'events', kicker, headline, own: false, cards: stats.events.map((e) => ({ title: e.title, date: e.date, kind: e.event_type, online: e.online })) });
  } else if (attended.length > 0) {
    scenes.push({ kind: 'events', kicker: 'You were there', headline: plural(attended.length, 'One event with the Society', 'events with the Society'), own: true, cards: attended });
  }

  // The reports.
  const published = stats?.reports ?? [];
  const asItems = (list: { title: string; division: string | null; date: string }[]) =>
    list.map((r) => ({ title: r.title, meta: `${rosterDivisionLabel(r.division)}, ${dayMonth(r.date)}` }));
  if ((scope.reports === 'society' || scope.reports === 'media') && stats && stats.reports_published > 0) {
    const n = stats.reports_published;
    scenes.push({
      kind: 'reports',
      kicker: scope.reports === 'society' ? "The Society's research" : 'Shared by Media & Communication',
      headline: scope.reports === 'society' ? plural(n, 'One report published', 'reports published') : plural(n, 'One report shared', 'reports shared'),
      items: asItems(published.slice(0, 4)),
      more: Math.max(0, n - 4),
    });
  } else if (scope.reports === 'division' && scope.division && published.some((r) => r.division === scope.division)) {
    const ours = published.filter((r) => r.division === scope.division);
    scenes.push({
      kind: 'reports',
      kicker: 'Your division published',
      headline: `${plural(ours.length, 'One report', 'reports')} in ${rosterDivisionLabel(scope.division)}`,
      items: asItems(ours.slice(0, 4)),
      more: Math.max(0, ours.length - 4),
    });
  } else if (mine.length > 0) {
    scenes.push({
      kind: 'reports',
      kicker: 'Your name on the cover',
      headline: plural(mine.length, 'One report', 'reports'),
      items: mine.slice(0, 4).map((r) => ({ title: r.title, meta: r.role ? `Published, as ${r.role}` : 'Published' })),
      more: Math.max(0, mine.length - 4),
    });
  }

  // Their division's semester, for everyone the Society-wide screens do not cover.
  if (scope.reports === 'own' && scope.division && stats) {
    const d = stats.divisions.find((x) => x.division === scope.division);
    if (d && (d.reports > 0 || d.people > 0)) {
      const figures: StoryFigure[] = [];
      if (d.reports > 0) figures.push({ value: d.reports, label: d.reports === 1 ? 'report published' : 'reports published' });
      if (d.pages > 0) figures.push({ value: d.pages, label: d.pages === 1 ? 'page of research' : 'pages of research' });
      if (d.people > 0) figures.push({ value: d.people, label: d.people === 1 ? 'member on the register' : 'members on the register' });
      scenes.push({ kind: 'division', kicker: `${rosterDivisionLabel(scope.division)} this semester`, figures });
    }
  }

  // Minerva's semester, for everyone.
  if (stats) {
    const figures: StoryFigure[] = [];
    if (stats.registrations > 0) figures.push({ value: stats.registrations, label: stats.registrations === 1 ? 'registration to our events' : 'registrations to our events' });
    if (stats.pages_published > 0) figures.push({ value: stats.pages_published, label: stats.pages_published === 1 ? 'page of research published' : 'pages of research published' });
    scenes.push({ kind: 'society', kicker: 'Minerva this semester', figures, alumni: stats.alumni });
  }

  scenes.push({ kind: 'close', title: 'Thank you for this semester.', line: 'Every report, every event and every role is part of the Society\'s story, and of yours.' });
  return scenes;
}

/** "3,412". */
export const storyNumber = count;

/** The pictures' file names: `Minerva-Fall-2026-in-review-1.png`. */
export const storyFileName = (label: string, index: number) => `Minerva-${label.replace(/\s+/g, '-')}-in-review-${index}.png`;
export const storyZipName = (label: string) => `Minerva-${label.replace(/\s+/g, '-')}-in-review.zip`;
