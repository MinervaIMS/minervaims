import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Instagram, Loader2, Play } from 'lucide-react';
import fullLogoWhite from '@/assets/full_logo_white.svg.asset.json';
import { useAuth } from '@/contexts/AuthContext';
import type { CareerHistory, MyProjects } from '@/lib/profile-api';
import { semesterOf } from '@/lib/semester';
import {
  openStory, previewStoryKey, semesterKeyLabel, storyDate, storyOpensAt, storyScenes, type StoryRole,
} from '@/lib/semester-review';
import { careerSemesters } from '@/components/admin/profile/career-semesters';
import { useStoryShare } from '@/components/admin/motion/useStoryShare';

// =====================================================================
// YOUR SEMESTER, IN REVIEW (Step 123b): its place on My Profile >
// Membership since Step 124 (Commitment before). A member sees the card
// while a semester's story is open (from the penultimate weekend of
// January or June until the next one) for a semester they were on the
// register of: Open the story, or Share on Instagram (useStoryShare; on a
// computer, Download Instagram stories). The President and the
// Vice-President also see it before it opens, as a preview, to read it
// before members do. `?story=1` (the email's button) opens the story at
// once. Step 124: no description, as the President asked: the card is
// there to make the member curious, and the story says the rest.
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
  const [params] = useSearchParams();
  const [open, setOpen] = useState(false);
  const stories = useStoryShare();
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

  const share = () => {
    void stories.run(story.key, async () => {
      const { loadStoryData } = await import('@/components/admin/motion/semester-story');
      const data = await loadStoryData(session, story.key);
      const scenes = storyScenes({
        label: story.label, firstName, roles: story.roles,
        attended: data.attended.map((t) => ({ title: t.title, date: (t.start_at || t.date).slice(0, 10), kind: t.event_type, online: t.online })),
        mine, stats: data.stats,
      });
      return { scenes, opts: { label: story.label, semesterKey: story.key, attended: data.attended } };
    });
  };

  return (
    // Step 127: rounded like the cards around it, and the Instagram mark on its share button.
    <section aria-labelledby="story-heading" className="semester-story-card relative overflow-hidden rounded-2xl bg-black px-5 py-6 text-accent-foreground sm:px-7" data-semester-story>
      <div className="fitbg" aria-hidden="true">
        <span className="fitbg__glow fitbg__glow--a" />
        <span className="fitbg__glow fitbg__glow--b" />
      </div>
      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
        <img src={fullLogoWhite.url} alt="" aria-hidden className="h-20 w-20 shrink-0 object-contain sm:h-24 sm:w-24" />
        <div className="min-w-0 flex-1">
          <h2 id="story-heading" className="font-serif text-2xl leading-tight">Your {story.label}, in review</h2>
          <p className="mt-1.5 text-[12px] text-accent-foreground/60" data-story-note>{story.note}</p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <button type="button" onClick={() => setOpen(true)} className="inline-flex h-11 items-center gap-2 rounded-full bg-accent-foreground px-5 text-sm text-accent transition-colors hover:bg-accent-foreground/90 lg:h-10" data-ro data-story-open>
            <Play className="h-3.5 w-3.5" aria-hidden="true" />Open the story
          </button>
          <button type="button" onClick={share} disabled={stories.busy} className="inline-flex h-11 items-center gap-2 rounded-full border border-accent-foreground/40 px-5 text-sm text-accent-foreground transition-colors hover:bg-accent-foreground/10 disabled:opacity-60 lg:h-10" data-ro data-story-save>
            {stories.busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Instagram className="h-4 w-4" aria-hidden="true" />}
            {stories.busy ? 'Preparing your stories' : stories.label}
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
