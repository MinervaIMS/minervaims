import { Link } from 'react-router-dom';
import { WHERE_ALUMNI_WORK } from '@/lib/alumni-careers';
import { ALUMNI } from '@/lib/pages-content/alumni';
import { CAREERS_LINK } from '@/lib/pages-content/shared';
import { NETWORK_PRIVATE, networkCount, type NetworkFigures } from '@/lib/society-description';
import type { AlumniAreaRow } from '@/lib/track-record';

// =====================================================================
// THE NETWORK IN FIGURES (Step 133), on the Alumni page.
// ---------------------------------------------------------------------
// The page showed fifty names and, at its foot, three rounded figures. A
// reader who asked "how large is Minerva's alumni network, and where do
// its alumni work" found neither answer in words: the directory is private
// by design (members and alumni read it in the Workspace), and the career
// areas were two clicks away, on the Track Record. The answer is now here,
// in full sentences, with its date:
//
//   * how many alumni, firms and countries, from the key numbers registry
//     (the exact figures, as the Track Record gives them);
//   * that the whole directory exists and is not public, and where it is;
//   * the career areas, counted by the same function as the Track Record
//     (public_track_record), with how many alumni have no recorded role;
//   * what the figures are not: placement rates, or partnerships.
//
// WHERE IT STANDS (the President's choice): after the fifty names and
// before "Alumni in numbers", so the list a reader has just seen is set
// against the whole. The block before it closes on the page's full
// rhythm, so this one adds none above and a full one below, before the
// dark band of the key figures.
//
// Nothing is typed: a figure that could not be read is left out, never
// replaced by another (the number rule). The words are in
// src/lib/pages-content/alumni.ts and src/lib/society-description.ts, which the
// copy of the page for readers without JavaScript reads as well.
// =====================================================================

export interface AlumniCareers {
  alumni_areas: AlumniAreaRow[];
  alumni_without_area: number;
}

export function AlumniNetworkFigures({ figures, careers, shown }: {
  figures: NetworkFigures;
  careers: AlumniCareers | null;
  /** How many alumni the page lists by name. */
  shown: number;
}) {
  const areas = (careers?.alumni_areas ?? []).filter((a) => a.alumni > 0);
  return (
    <section aria-labelledby="alumni-network-figures" className="bg-background pb-section-sm md:pb-section" data-alumni-figures>
      <div className="container">
        <h2 id="alumni-network-figures" className="font-serif text-heading mb-6 pb-3 border-b border-separator text-accent">
          {ALUMNI.figures.heading}
        </h2>
        <p className="max-w-4xl font-serif text-subheading leading-snug text-foreground" data-alumni-count>
          {networkCount(figures, "Minerva's")}
        </p>
        <p className="mt-4 max-w-4xl font-body text-body-lg text-muted-foreground">
          {NETWORK_PRIVATE} {ALUMNI.figures.shown(shown)}
        </p>

        {areas.length > 0 && (
          <>
            <h3 className="mt-10 mb-2 font-serif text-subheading text-foreground">{ALUMNI.figures.areasHeading}</h3>
            <ul className="grid grid-cols-1 gap-x-8 font-body text-body sm:grid-cols-2 lg:grid-cols-3">
              {areas.map((a) => (
                <li key={a.key ?? a.area} className="flex justify-between gap-4 border-b border-separator py-3">
                  <span>{a.area}</span>
                  <span className="tabular-nums text-muted-foreground">{a.alumni}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 max-w-4xl font-body text-small text-muted-foreground">
              {careers && careers.alumni_without_area > 0 ? `${WHERE_ALUMNI_WORK.without(careers.alumni_without_area)} ` : ''}
              {ALUMNI.figures.recorded}
            </p>
          </>
        )}

        <div className="mt-8">
          <Link to={CAREERS_LINK.href} className="cta-link">{CAREERS_LINK.label}</Link>
        </div>
      </div>
    </section>
  );
}

export default AlumniNetworkFigures;
