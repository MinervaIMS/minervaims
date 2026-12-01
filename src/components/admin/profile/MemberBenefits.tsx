import { useEffect, useId, useState } from 'react';
import { Check, ChevronDown, Copy, ExternalLink, Gift } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { listMemberBenefits, type MemberBenefit } from '@/lib/partnerships-api';
import { ProfileCard } from '@/components/admin/profile/profile-ui';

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
// =====================================================================

function BenefitTile({ b }: { b: MemberBenefit }) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(false);
  const id = useId();
  const copy = async () => {
    if (!b.code) return;
    try {
      await navigator.clipboard.writeText(b.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast({ title: 'The code could not be copied', description: 'Select it and copy it by hand.', variant: 'destructive' });
    }
  };
  const summary = (b.summary ?? '').trim();
  const details = (b.details ?? '').trim();
  // Worth a "Show more" only when something is hidden: instructions, or a
  // description longer than two lines can hold.
  const foldable = !!details || summary.length > 110;

  return (
    <li className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-separator bg-background" data-member-benefit>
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
          <div className="flex items-center gap-2">
            <code className="min-w-0 flex-1 select-all truncate rounded-lg border border-dashed border-accent/40 bg-accent/5 px-3 py-2 text-center font-body text-base font-semibold tracking-wider text-accent">
              {b.code}
            </code>
            <Button data-ro type="button" size="sm" variant="outline" className="h-11 shrink-0 lg:h-10" onClick={() => void copy()} aria-label={`Copy the code for ${b.name}`}>
              {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
              {copied ? 'Copied' : 'Copy'}
            </Button>
          </div>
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
  useEffect(() => {
    let alive = true;
    listMemberBenefits().then((b) => { if (alive) setBenefits(b); });
    return () => { alive = false; };
  }, []);
  if (!benefits || benefits.length === 0) return null;
  return (
    <ProfileCard title="Member exclusive benefits" headingId="ms-benefits">
      <p className="mb-4 text-sm leading-relaxed text-muted-foreground">
        What our partner companies offer you as a member. For you alone: please do not share the codes outside Minerva.
      </p>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {benefits.map((b) => <BenefitTile key={b.id} b={b} />)}
      </ul>
    </ProfileCard>
  );
}

export default MemberBenefits;
