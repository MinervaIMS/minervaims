import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download, Loader2, Play } from 'lucide-react';
import fullLogoWhite from '@/assets/full_logo_white.svg.asset.json';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import type { CareerHistory, MyProjects } from '@/lib/profile-api';
import { semesterOf } from '@/lib/semester';
import {
  openStory, previewStoryKey, semesterKeyLabel, storyDate, storyOpensAt, storyScenes, type StoryRole,
} from '@/lib/semester-review';
import { careerSemesters } from '@/components/admin/profile/MembershipPage';

// =====================================================================
// YOUR SEMESTER, IN REVIEW (Step 123b): its place on My Profile >
// Commitment. A member sees the card while a semester's story is open
// (from the penultimate weekend of January or June until the next one)
// for a semester they were on the register of: Open the story, or
// Download the pictures. The President and the Vice-President also see
// it before it opens, as a preview, to read it before members do.
// `?story=1` (the email's button) opens the story at once.
// =====================================================================

const SemesterReview = lazy(() => import('@/components/admin/motion/SemesterReview'));

export function SemesterStoryCard({ history, projects, firstName, canPreview }: {
  history: CareerHistory | null;
  projects: MyProjects | null;
  firstName: string | null;
  /** The President and the Vice-President, who see the story before it opens. */
  canPreview: boolean;
}) {
  const { session } = useAuth();
  const { toast } = useToast();
  const [params] = useSearchParams();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const autoOpened = useRef(false);

  const groups = useMemo(() => careerSemesters(history), [history]);
  const story = useMemo(() => {
    const now = Date.now();
    const rolesOf = (key: string): StoryRole[] =>
      (groups.find((g) => g.semester === key)?.roles ?? []).map((r) => ({ role: r.role, division: r.division }));
    const live = openStory(now);
    if (live && rolesOf(live.key).length) {
      return { key: live.key, label: live.label, roles: rolesOf(live.key), preview: null as string | null, note: `Open until ${storyDate(live.closesAt)}.` };
    }
    if (canPreview) {
      const key = previewStoryKey(now);
      if (rolesOf(key).length) {
        const opens = storyDate(storyOpensAt(key));
        return {
          key, label: semesterKeyLabel(key), roles: rolesOf(key),
          preview: `A preview for the Board: members see this story from ${opens}, when an email tells them it is there.`,
          note: `A preview: members see it from ${opens}.`,
        };
      }
    }
    return null;
  }, [groups, canPreview]);

  const previousRoles = useMemo(() => {
    if (!story) return null;
    const [year, season] = story.key.split('-');
    const prev = season === 'fall' ? `${year}-spring` : `${Number(year) - 1}-fall`;
    const roles = groups.find((g) => g.semester === prev)?.roles ?? [];
    return roles.length ? roles.map((r) => ({ role: r.role, division: r.division })) : null;
  }, [story, groups]);

  const mine = useMemo(() => (projects?.reports ?? [])
    .filter((r) => r.status === 'published' && r.date && story && semesterOf(r.date).key === story.key)
    .map((r) => ({ title: r.title, role: r.role })), [projects, story]);

  // The email's button: open the story as the page arrives.
  useEffect(() => {
    if (!story || autoOpened.current || params.get('story') !== '1') return;
    autoOpened.current = true;
    setOpen(true);
  }, [story, params]);

  if (!story) return null;

  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const { loadStoryData, downloadStory } = await import('@/components/admin/motion/semester-story');
      const data = await loadStoryData(session, story.key);
      const scenes = storyScenes({
        label: story.label, firstName, roles: story.roles, previousRoles,
        attended: data.attended.map((t) => ({ title: t.title, date: (t.start_at || t.date).slice(0, 10), kind: t.event_type, online: t.online })),
        mine, stats: data.stats,
      });
      await downloadStory(scenes, { label: story.label, semesterKey: story.key, attended: data.attended });
    } catch {
      toast({ title: 'The pictures could not be made', description: 'Please try again in a moment.', variant: 'destructive' });
    } finally { setSaving(false); }
  };

  return (
    <section aria-labelledby="story-heading" className="semester-story-card relative overflow-hidden bg-black px-5 py-6 text-accent-foreground sm:px-7" data-semester-story>
      <div className="fitbg" aria-hidden="true">
        <span className="fitbg__glow fitbg__glow--a" />
        <span className="fitbg__glow fitbg__glow--b" />
      </div>
      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
        <img src={fullLogoWhite.url} alt="" aria-hidden className="h-20 w-20 shrink-0 object-contain sm:h-24 sm:w-24" />
        <div className="min-w-0 flex-1">
          <h2 id="story-heading" className="font-serif text-2xl leading-tight">Your {story.label}, in review</h2>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-accent-foreground/80">
            Your semester at Minerva in a short story, on the night sky over Milan: your role, the events and the reports, and what the Society achieved together. Keep it as pictures if you like.
          </p>
          <p className="mt-1.5 text-[12px] text-accent-foreground/60" data-story-note>{story.note}</p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <button type="button" onClick={() => setOpen(true)} className="inline-flex h-11 items-center gap-2 rounded-full bg-accent-foreground px-5 text-sm text-accent transition-colors hover:bg-accent-foreground/90 lg:h-10" data-ro data-story-open>
            <Play className="h-3.5 w-3.5" aria-hidden="true" />Open the story
          </button>
          <button type="button" onClick={save} disabled={saving} className="inline-flex h-11 items-center gap-2 rounded-full border border-accent-foreground/40 px-5 text-sm text-accent-foreground transition-colors hover:bg-accent-foreground/10 disabled:opacity-60 lg:h-10" data-ro data-story-save>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Download className="h-4 w-4" aria-hidden="true" />}
            {saving ? 'Preparing the pictures' : 'Download the pictures'}
          </button>
        </div>
      </div>
      {open && (
        <Suspense fallback={null}>
          <SemesterReview
            semesterKey={story.key}
            label={story.label}
            firstName={firstName}
            roles={story.roles}
            previousRoles={previousRoles}
            mine={mine}
            preview={story.preview}
            onClose={() => setOpen(false)}
          />
        </Suspense>
      )}
    </section>
  );
}

export default SemesterStoryCard;
