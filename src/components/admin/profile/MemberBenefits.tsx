import { useEffect, useId, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronDown, ExternalLink, Gift } from 'lucide-react';
import { listMemberBenefits, revealMemberBenefit, type MemberBenefit } from '@/lib/partnerships-api';
import { ProfileCard } from '@/components/admin/profile/profile-ui';
import { ScratchCode } from '@/components/admin/profile/ScratchCode';

// =====================================================================
// MEMBER EXCLUSIVE BENEFITS (Step 114), in My Profile > Membership.
// ---------------------------------------------------------------------
// What the partner companies give the Society's members: a discount code
// and how to use it, entered by the Board in Website > Partnerships. It is
// never on the website: the database answers member_benefits() for a
// current member (and the association's own account) alone, so an
// applicant, an alumnus or a visitor gets nothing, and the card is not
// drawn at all when there is nothing to show.
//
// Step 115: one tile per company, told apart by its LOGO (the name is the
// logo's text for a screen reader, and is printed only when there is no
// logo). The code and its Copy button come first; the description shows
// its first two lines, and the rest, with how to use the code, opens on
// "Show more".
//
// Step 116: each code is covered (ScratchCode) until the member reveals
// it, and stays uncovered for them afterwards, on every device
// (member_benefits() says which they have revealed). Since Step 119 the
// cover is a sealed pack that opens as a card pack does in a game.
// =====================================================================

function BenefitTile({ b, sought = false }: { b: MemberBenefit; sought?: boolean }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const summary = (b.summary ?? '').trim();
  const details = (b.details ?? '').trim();
  // Worth a "Show more" only when something is hidden: instructions, or a
  // description longer than two lines can hold.
  const foldable = !!details || summary.length > 110;

  return (
    <li className={`flex min-w-0 flex-col overflow-hidden rounded-xl border border-separator bg-background${sought ? ' benefit-sought' : ''}`} data-member-benefit={b.id}>
      <h3 className="sr-only">{b.name}</h3>
      <div className="flex h-24 items-center justify-center border-b border-separator bg-muted/30 px-6" data-benefit-logo>
        {b.logo_url
          ? <img src={b.logo_url} alt={b.name} className="max-h-12 max-w-[75%] object-contain" loading="lazy" />
          : (
            <span className="flex items-center gap-2 text-accent">
              <Gift className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span className="font-serif text-xl leading-tight" aria-hidden="true">{b.name}</span>
            </span>
          )}
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4">
        {b.code && (
          <ScratchCode
            key={b.code}
            code={b.code}
            name={b.name}
            logo={b.logo_url}
            revealed={b.revealed === true}
            onReveal={() => { void revealMemberBenefit(b.id); }}
          />
        )}
        {(summary || details) && (
          <div id={id} className="text-sm leading-relaxed">
            {summary && <p className={`text-muted-foreground ${open ? '' : 'line-clamp-2'}`}>{summary}</p>}
            {open && details && (
              <div className="mt-3 rounded-lg bg-muted/40 px-3 py-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">How to use it</p>
                <p className="mt-1 whitespace-pre-line text-foreground/85">{details}</p>
              </div>
            )}
          </div>
        )}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          {foldable ? (
            <button
              type="button"
              data-ro
              aria-expanded={open}
              aria-controls={id}
              onClick={() => setOpen((v) => !v)}
              className="inline-flex min-h-11 items-center gap-1 text-sm text-accent underline-offset-4 hover:underline lg:min-h-0"
            >
              {open ? 'Show less' : details ? 'Show more and how to use it' : 'Show more'}
              <ChevronDown className={`h-4 w-4 transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
          ) : <span />}
          {b.url && (
            <a data-ro href={b.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 text-sm text-accent underline underline-offset-2 lg:min-h-0">
              Website<ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /><span className="sr-only"> of {b.name} (opens in a new tab)</span>
            </a>
          )}
        </div>
      </div>
    </li>
  );
}

export function MemberBenefits() {
  const [benefits, setBenefits] = useState<MemberBenefit[] | null>(null);
  // Step 120: Brainteasers' Tradermath button opens the page here
  // (?benefit=<partner>), the tile brought into view and lit for a moment.
  const [params] = useSearchParams();
  const soughtId = params.get('benefit');
  const [sought, setSought] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    listMemberBenefits().then((b) => { if (alive) setBenefits(b); });
    return () => { alive = false; };
  }, []);
  useEffect(() => {
    if (!benefits || !soughtId || !benefits.some((b) => b.id === soughtId)) return undefined;
    setSought(soughtId);
    const id = window.setTimeout(() => {
      const el = document.querySelector<HTMLElement>(`[data-member-benefit="${CSS.escape(soughtId)}"]`);
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      el?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
    }, 120);
    const off = window.setTimeout(() => setSought(null), 3200);
    return () => { window.clearTimeout(id); window.clearTimeout(off); };
  }, [benefits, soughtId]);
  if (!benefits || benefits.length === 0) return null;
  return (
    <ProfileCard title="Member exclusive benefits" headingId="ms-benefits">
      <p className="mb-4 text-sm leading-relaxed text-muted-foreground">
        What our partner companies offer you as a member. Open a pack to reveal its code; it stays revealed for you. For you alone: please do not share the codes outside Minerva.
      </p>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {benefits.map((b) => <BenefitTile key={b.id} b={b} sought={sought === b.id} />)}
      </ul>
    </ProfileCard>
  );
}

export default MemberBenefits;
