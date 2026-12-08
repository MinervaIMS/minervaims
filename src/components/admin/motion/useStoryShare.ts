import { useMemo, useRef, useState } from 'react';
import { useToast } from '@/hooks/use-toast';
import type { StoryScene } from '@/lib/semester-review';
import type { MyTicket } from '@/lib/tickets';

// =====================================================================
// SHARE ON INSTAGRAM (Step 124): the semester's story as Instagram stories.
// ---------------------------------------------------------------------
// The pictures are the story people saw (storyPictures, one 1080 by 1920
// PNG a part). Where the device can share files (a phone or a tablet:
// its share sheet, with Instagram among its places), they go there; on a
// computer they are saved as one ZIP, ready to post from the phone. The
// pictures take a moment to make, and a browser shares only just after a
// press: if the share sheet comes too late, the pictures are kept and the
// next press shares them at once. One hook for the card on My Profile >
// Membership and the story's own button, so both do the same.
// =====================================================================

type Opts = { label: string; semesterKey: string; attended: MyTicket[] };

/** Can this device hand files to its share sheet? (Never throws.) */
export function canShareFiles(): boolean {
  try {
    const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
    if (typeof nav.share !== 'function' || typeof nav.canShare !== 'function') return false;
    return nav.canShare({ files: [new File([new Uint8Array([137, 80, 78, 71])], 'story.png', { type: 'image/png' })] });
  } catch {
    return false;
  }
}

export function useStoryShare() {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const made = useRef<{ key: string; files: File[]; title: string } | null>(null);
  const shareable = useMemo(() => canShareFiles(), []);
  const label = shareable ? 'Share on Instagram' : 'Download Instagram stories';

  const share = async (files: File[], title: string): Promise<boolean> => {
    try {
      await navigator.share({ files, title });
      return true;
    } catch (e) {
      const name = (e as { name?: string } | null)?.name;
      if (name === 'AbortError') return true; // closed by the reader: nothing to say
      if (name === 'NotAllowedError') {
        toast({ title: 'Your stories are ready', description: `Press ${label} again to share them.` });
        return true;
      }
      return false;
    }
  };

  /** `make` gives the story's parts and how to draw them; called only when the pictures are not made yet. */
  const run = async (key: string, make: () => Promise<{ scenes: StoryScene[]; opts: Opts }>) => {
    if (busy) return;
    // Made before: shared at once, inside the press.
    if (shareable && made.current?.key === key) {
      if (await share(made.current.files, made.current.title)) return;
    }
    setBusy(true);
    try {
      const { scenes, opts } = await make();
      const painter = await import('@/components/admin/motion/semester-story');
      if (!shareable) { await painter.downloadStory(scenes, opts); return; }
      const entries = await painter.storyPictures(scenes, opts);
      const files = entries.map((e) => new File([new Uint8Array(e.data)], e.name, { type: 'image/png' }));
      const title = `Your ${opts.label}, in review`;
      made.current = { key, files, title };
      if (!(await share(files, title))) await painter.downloadStory(scenes, opts);
    } catch {
      toast({ title: 'The stories could not be made', description: 'Please try again in a moment.', variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  return { busy, label, shareable, run };
}
