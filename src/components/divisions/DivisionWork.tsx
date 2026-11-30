// =====================================================================
// "How we work" on a division page (Step 93).
// ---------------------------------------------------------------------
// Written by the division's Head in Reports > Division Pages: the
// standards a report meets, how it is reviewed, and the tools and data it
// draws on. A block with nothing in it is not shown at all.
//
// "Flagship work", the three reports a Head picked, was removed in Step
// 114, on the website and in the workspace: it drew the eye away from the
// latest reports, which the page lists below. The picks stay stored in
// division_pages.flagship_ids, unused.
// =====================================================================

export interface DivisionPageRow {
  division: string;
  standards: string;
  review: string;
  tools: string;
  /** Kept in the table since Step 114, no longer read or shown. */
  flagship_ids?: string[];
}

/** The three parts of "How we work", in order, with their headings. */
export const WORK_PARTS: { key: 'standards' | 'review' | 'tools'; title: string }[] = [
  { key: 'standards', title: 'Standards' },
  { key: 'review', title: 'Review' },
  { key: 'tools', title: 'Tools and data' },
];

interface Props {
  page: DivisionPageRow | null;
}

export function DivisionWork({ page }: Props) {
  const parts = WORK_PARTS.filter((p) => (page?.[p.key] ?? '').trim());
  return (
    <>
      {parts.length > 0 && (
        <section className="pt-0 pb-section-sm md:pb-section bg-background" data-division-block="how-we-work">
          <div className="container">
            <h2 className="font-serif text-heading mb-8 pb-3 border-b border-separator text-accent">How we work</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-10">
              {parts.map((p) => (
                <div key={p.key}>
                  <h3 className="font-serif text-subheading text-foreground mb-3">{p.title}</h3>
                  <p className="font-body text-body text-muted-foreground">{page![p.key]}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  );
}

export default DivisionWork;
