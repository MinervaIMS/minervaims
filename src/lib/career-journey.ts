// =====================================================================
// CAREER INSIDE MINERVA, AS A JOURNEY (Step 124).
// ---------------------------------------------------------------------
// My Profile > Membership tells a member's path through the Society as one
// timeline, from the first semester to now, with the reports they wrote
// in the chapter they wrote them, as the President asked: one card, few
// words, a line of memory for each chapter ("The day you managed your own
// team."), so a long path reads as the distance travelled.
//
// A CHAPTER is a run of semesters with the same roles: a member who was a
// Portfolio Management Analyst for three semesters reads it once, with
// its three semesters. The chapters read first to last, the current one
// last. A report goes to the chapter of the semester it is dated in (one
// dated before the first chapter goes to the first, one with no date to
// the last). Pure: the page draws it (CareerJourney.tsx), the test reads it.
// =====================================================================

import type { CareerEntry, ProjectReport } from '@/lib/profile-api';
import { semesterOf } from '@/lib/semester';
import { rosterDivisionLabel } from '@/lib/rosters';

/** `2025-fall` as a number that counts semesters (as profile-api's semesterOrdinal; kept here so this file stays pure). */
const semesterOrdinal = (key: string) => {
  const [y, term] = key.split('-');
  return Number(y) * 2 + (term === 'fall' ? 1 : 0);
};

export interface JourneySemester {
  semester: string;
  label: string;
  roles: CareerEntry[];
  current: boolean;
  status?: string;
}

export interface JourneyChapter {
  /** The first semester's key, `2025-fall`. */
  key: string;
  roles: CareerEntry[];
  /** The roles, as one name: `Portfolio Manager`. */
  title: string;
  /** The first and last semesters, as labels. */
  from: string;
  to: string;
  semesters: number;
  current: boolean;
  /** One line of memory for the chapter. */
  memory: string;
  /** The reports of the chapter, first to last. */
  reports: ProjectReport[];
  /** The member's first published report, when it is in this chapter. */
  firstReportId: string | null;
}

const NOT_RESEARCH = new Set(['board', 'media', 'operations', 'none', 'asset_management', '']);
const keyOf = (g: Pick<JourneySemester, 'roles'>) => g.roles.map((r) => `${r.role}|${r.division}`).sort().join(';');

/**
 * The line of memory for a chapter, by the most senior role in it. Short
 * and in the second person; the first chapter of a longer path, held as
 * an analyst, is where it all began. Since Step 127 it is personal: it
 * names the member's division where it can, how long a first chapter
 * lasted, and, for a chapter with several reports, what there is to show
 * for it. The Head of Asset Management's line says what the role is: the
 * research and the reports of every division and every fund, with a hand
 * for each Head when they need one.
 */
export function chapterMemory(
  roles: Pick<CareerEntry, 'role' | 'division'>[],
  index: number,
  total: number,
  context: { semesters?: number; reports?: number } = {},
): string {
  const has = (re: RegExp) => roles.some((r) => re.test(r.role));
  const research = roles.find((r) => !NOT_RESEARCH.has(r.division));
  const division = research ? rosterDivisionLabel(research.division) : null;
  const named = division && division !== 'No division stated' ? division : null;
  const base = ((): string => {
    if (has(/^President\b/)) return total > 1 ? 'Leading the Society you once joined' : 'Leading the Society';
    if (has(/^Vice President\b/)) return 'Steering the Society, side by side with the President';
    if (has(/^(Co-)?Head of Asset Management\b/)) return 'The research of every division and every fund in your care, and a hand for every Head who needs one';
    if (has(/^(Co-)?Head of Media/)) return 'The Society\'s voice, in your hands';
    if (has(/^(Co-)?Head of Operations\b/)) return 'Behind every event, there was you';
    if (roles.some((r) => /^(Co-)?Head of /.test(r.role))) {
      const what = named ? `leading ${named}` : 'coordinating the whole division';
      return index > 0 ? `And then, ${what}` : what.charAt(0).toUpperCase() + what.slice(1);
    }
    if (has(/^Portfolio Manager\b/)) return 'The day you managed your own fund';
    if (has(/Team Leader$/)) return 'The day you managed your own team';
    if (has(/Senior Analyst$/)) return 'The day others came to you for advice';
    if (has(/Advisor$/)) return 'Sharing everything you learnt here';
    if (index === 0 && total > 1) {
      const n = context.semesters ?? 1;
      if (named && n > 1) return `Where it all began: ${n} semesters in ${named}`;
      return named ? `Where it all began, in ${named}` : 'Where it all began';
    }
    if (roles.some((r) => r.division === 'media' || /^Media/.test(r.role))) return 'Telling the Society\'s story';
    if (roles.some((r) => r.division === 'operations' || /^Operations/.test(r.role))) return 'Making every event happen';
    if (research) {
      if (index === 0) return named ? `Where it all began, in ${named}` : 'Where it all began';
      return named ? `Deep in the research of ${named}` : 'Deep in the research';
    }
    return index === 0 ? 'Where it all began' : 'Another chapter with Minerva';
  })();
  const n = context.reports ?? 0;
  return n >= 2 ? `${base}, with ${n} reports to show for it.` : `${base}.`;
}

/** The chapters of a path, first to last, with their reports. `groups` is newest first (careerSemesters). */
export function journeyChapters(groups: JourneySemester[], reports: ProjectReport[] = []): JourneyChapter[] {
  const oldestFirst = [...groups].sort((a, b) => semesterOrdinal(a.semester) - semesterOrdinal(b.semester));
  const runs: { semesters: JourneySemester[] }[] = [];
  for (const g of oldestFirst) {
    const last = runs[runs.length - 1];
    const prev = last?.semesters[last.semesters.length - 1];
    if (last && prev && keyOf(prev) === keyOf(g) && semesterOrdinal(g.semester) - semesterOrdinal(prev.semester) === 1) last.semesters.push(g);
    else runs.push({ semesters: [g] });
  }
  const total = runs.length;
  const chapters: JourneyChapter[] = runs.map((run, i) => {
    const first = run.semesters[0];
    const lastSem = run.semesters[run.semesters.length - 1];
    return {
      key: first.semester,
      roles: first.roles,
      title: [...new Set(first.roles.map((r) => r.role))].join(' and '),
      from: first.label,
      to: lastSem.label,
      semesters: run.semesters.length,
      current: run.semesters.some((s) => s.current),
      memory: '',
      reports: [],
      firstReportId: null,
    };
  });
  if (!chapters.length) return chapters;

  // Each report in the chapter of its semester: the last chapter begun by then.
  const starts = runs.map((r) => semesterOrdinal(r.semesters[0].semester));
  const dated = [...reports].sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999'));
  for (const r of dated) {
    let at = chapters.length - 1;
    if (r.date) {
      const ord = semesterOrdinal(semesterOf(r.date).key);
      at = 0;
      for (let i = 0; i < starts.length; i += 1) if (starts[i] <= ord) at = i;
    }
    chapters[at].reports.push(r);
  }
  // The line of memory, now that each chapter knows its reports (Step 127).
  chapters.forEach((c, i) => {
    c.memory = chapterMemory(c.roles, i, total, { semesters: c.semesters, reports: c.reports.filter((r) => r.status === 'published').length });
  });
  const firstPublished = dated.find((r) => r.status === 'published' && r.date);
  if (firstPublished) {
    const holder = chapters.find((c) => c.reports.includes(firstPublished));
    if (holder) holder.firstReportId = firstPublished.id;
  }
  return chapters;
}

/** "Fall 2025", or "Fall 2024 to Spring 2025". */
export const chapterSpan = (c: Pick<JourneyChapter, 'from' | 'to'>) => (c.from === c.to ? c.from : `${c.from} to ${c.to}`);

/** The card's opening line: the distance travelled, in roles. */
export function journeyHeadline(chapters: JourneyChapter[]): string {
  if (!chapters.length) return '';
  const first = chapters[0].title;
  const last = chapters[chapters.length - 1].title;
  return chapters.length > 1 && first !== last ? `From ${first} to ${last}` : last;
}
