// =====================================================================
// Social Media > Ads & Spending: where an advert ran (Step 120).
// ---------------------------------------------------------------------
// The platform is chosen, not typed: Instagram, LinkedIn or Other, as the
// President asked, so the register reads the same for everybody who keeps
// it. "Other" can name the platform; an entry typed before Step 120 opens
// on the choice it matches, or on Other with its own words.
// =====================================================================

export const AD_PLATFORMS = ['Instagram', 'LinkedIn', 'Other'] as const;
export type AdPlatformChoice = (typeof AD_PLATFORMS)[number];

/** The choice and, for Other, its own words, from what an entry stores. */
export function platformChoice(stored: string | null | undefined): { choice: AdPlatformChoice | ''; other: string } {
  const raw = stored ?? '';
  const v = raw.trim();
  if (!v) return { choice: '', other: '' };
  const known = AD_PLATFORMS.find((p) => p !== 'Other' && p.toLowerCase() === v.toLowerCase());
  if (known) return { choice: known, other: '' };
  // The words as typed (a space being typed stays); tidied when saved.
  return { choice: 'Other', other: v.toLowerCase() === 'other' ? '' : raw };
}

/** What an entry stores: the platform's name, Other's own words, or nothing. */
export function platformValue(choice: AdPlatformChoice | '', other: string): string | null {
  if (!choice) return null;
  if (choice !== 'Other') return choice;
  const words = other.replace(/\s+/g, ' ').trim().slice(0, 60);
  return words || 'Other';
}

/** What is saved, from what the form holds (Other's words tidied). */
export function savedPlatform(held: string | null | undefined): string | null {
  const { choice, other } = platformChoice(held);
  return platformValue(choice, other);
}
