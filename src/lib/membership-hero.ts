// =====================================================================
// THE WELCOME ON MY PROFILE > MEMBERSHIP (Step 127).
// ---------------------------------------------------------------------
// The President found the welcome cold ("Your fifth semester with
// Minerva, as President in Board of Directors"). It now speaks to the
// member as one of the Society's own: one warm line, chosen for the day
// from those that fit the member (the days they have given Minerva, the
// semesters, the reports that carry their name, the people they worked
// with, the role they hold now), with the pride and the belonging of
// "it's your Society". The Dashboard has its own lines, about the Society
// as a whole (dashboard/greetings.ts); these are about the member alone.
//
// Under the line, three figures that take turns with the others (member
// since, days with Minerva, semesters, published reports, people worked
// with, roles held), drawn by the page.
//
// Pure: the page draws it, the tests read it. British English, no dashes.
// =====================================================================

export interface HeroInput {
  firstName: string | null;
  /** The member's semesters, newest first (careerSemesters). */
  semesters: { semester: string; label: string; current: boolean; roles: { role: string }[] }[];
  /** Published reports that carry the member's name. */
  reports: number;
  /** People the member worked with (my_circle), or null until read. */
  people: number | null;
  /** Today, in Rome's calendar terms (the page passes `new Date()`). */
  today: Date;
}

export interface HeroFact { key: string; value: string; label: string }

/** The first day of a semester: 1 September for Fall, 1 February for Spring. */
export function semesterStart(key: string): Date | null {
  const m = /^(\d{4})-(spring|fall)$/.exec(key);
  if (!m) return null;
  return new Date(Date.UTC(Number(m[1]), m[2] === 'fall' ? 8 : 1, 1));
}

/** The last day of a semester: 31 January after a Fall, 31 August for a Spring. */
export function semesterEnd(key: string): Date | null {
  const m = /^(\d{4})-(spring|fall)$/.exec(key);
  if (!m) return null;
  const y = Number(m[1]);
  return m[2] === 'fall' ? new Date(Date.UTC(y + 1, 0, 31)) : new Date(Date.UTC(y, 7, 31));
}

const DAY = 86_400_000;

/**
 * The days a member has been with Minerva: from the first day of their
 * first semester to today, or to the last day of their last semester for
 * a former member. Nothing before the first semester counts.
 */
export function daysWithMinerva(input: Pick<HeroInput, 'semesters' | 'today'>): number {
  const list = input.semesters;
  if (!list.length) return 0;
  const first = semesterStart(list[list.length - 1].semester);
  if (!first) return 0;
  const current = list.some((s) => s.current);
  const lastEnd = semesterEnd(list[0].semester);
  const todayUtc = Date.UTC(input.today.getFullYear(), input.today.getMonth(), input.today.getDate());
  const until = current || !lastEnd ? todayUtc : Math.min(todayUtc, lastEnd.getTime());
  return Math.max(0, Math.floor((until - first.getTime()) / DAY) + 1);
}

const n = (x: number) => x.toLocaleString('en-GB');

/** Every line that fits the member, in a fixed order. */
export function heroLines(input: HeroInput): string[] {
  const s = input.semesters;
  const count = s.length;
  const current = s.some((g) => g.current);
  const days = daysWithMinerva(input);
  const name = input.firstName ? `, ${input.firstName}` : '';
  const first = s[count - 1]?.label ?? null;
  const role = s.find((g) => g.current)?.roles[0]?.role ?? null;
  const lines: string[] = [];
  if (count === 0) return ['Good to have you with us. This is your Society too, and your path in it starts here.'];
  if (current && count === 1) {
    lines.push(`Your first semester with Minerva. Welcome${name}: this is your Society now.`);
    if (role) lines.push(`Your first semester, as ${role}. Every one of us started where you are now.`);
  }
  if (current && count > 1 && days > 0) lines.push(`${n(days)} days with Minerva${name}, and every one of them is part of what the Society is today.`);
  if (current && count > 1) lines.push(`It's your Society${name}: ${n(count)} semesters of it carry your name.`);
  if (first && count > 1) lines.push(`Since ${first} you have helped write Minerva's story, one semester at a time.`);
  if (input.reports === 1) lines.push('A published report carries your name. The archive is richer for it.');
  if (input.reports > 1) lines.push(`${n(input.reports)} published reports carry your name. The archive is richer for each of them.`);
  if (input.people !== null && input.people >= 5) lines.push(`You have worked alongside ${n(input.people)} people in Minerva. That is what the Society is: people who build things together.`);
  if (current && role && count > 1) lines.push(`This semester you are ${role}, and Minerva is stronger for it.`);
  if (!current) lines.push(`${n(count)} ${count === 1 ? 'semester' : 'semesters'} with Minerva. It is still your Society, and it always will be.`);
  return lines;
}

/** The line of the day: the same all day, another tomorrow. */
export function heroLine(input: HeroInput): string {
  const lines = heroLines(input);
  const day = Math.floor(Date.UTC(input.today.getFullYear(), input.today.getMonth(), input.today.getDate()) / DAY);
  const seed = [...(input.firstName ?? '')].reduce((a, c) => a + c.charCodeAt(0), 0);
  return lines[(day + seed) % lines.length];
}

/** The figures that take turns under the line, those worth showing. */
export function heroFacts(input: HeroInput): HeroFact[] {
  const s = input.semesters;
  if (!s.length) return [];
  const days = daysWithMinerva(input);
  const roles = new Set(s.flatMap((g) => g.roles.map((r) => r.role))).size;
  const facts: HeroFact[] = [
    { key: 'since', value: s[s.length - 1].label, label: 'Member since' },
    { key: 'days', value: n(days), label: days === 1 ? 'Day with Minerva' : 'Days with Minerva' },
    { key: 'semesters', value: n(s.length), label: s.length === 1 ? 'Semester' : 'Semesters' },
  ];
  if (input.reports > 0) facts.push({ key: 'reports', value: n(input.reports), label: input.reports === 1 ? 'Published report' : 'Published reports' });
  if (input.people !== null && input.people > 0) facts.push({ key: 'people', value: n(input.people), label: 'People you worked with' });
  if (roles > 1) facts.push({ key: 'roles', value: n(roles), label: 'Roles held' });
  return facts;
}

/**
 * Which facts the three tiles show at turn `t`: the tiles take turns one
 * at a time, each moving on to the next fact no tile shows, so the three
 * are always different. At turn 0, the first three.
 */
export function heroTiles(facts: HeroFact[], t: number, slots = 3): HeroFact[] {
  if (facts.length <= slots) return facts;
  const shown = facts.slice(0, slots);
  let next = slots;
  for (let i = 0; i < t; i += 1) {
    const slot = i % slots;
    const showing = new Set(shown.map((f) => f.key));
    let k = next % facts.length;
    while (showing.has(facts[k].key)) k = (k + 1) % facts.length;
    shown[slot] = facts[k];
    next = k + 1;
  }
  return shown;
}
