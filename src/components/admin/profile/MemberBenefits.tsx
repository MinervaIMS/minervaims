import { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, Gift } from 'lucide-react';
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
// =====================================================================

function BenefitRow({ b }: { b: MemberBenefit }) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);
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
  return (
    <li className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0" data-member-benefit>
      <div className="flex items-start gap-3">
        {b.logo_url
          ? <img src={b.logo_url} alt="" className="h-10 w-16 shrink-0 border border-separator bg-background object-contain p-1" loading="lazy" />
          : <span className="flex h-10 w-10 shrink-0 items-center justify-center bg-accent/10 text-accent"><Gift className="h-5 w-5" aria-hidden="true" /></span>}
        <div className="min-w-0 flex-1">
          <p className="font-serif text-lg leading-tight text-foreground">{b.name}</p>
          {b.summary && <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{b.summary}</p>}
        </div>
      </div>
      {b.code && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs uppercase tracking-wider text-muted-foreground">Code</span>
          <code className="select-all border border-dashed border-accent/40 bg-accent/5 px-3 py-1.5 font-body text-base font-semibold tracking-wide text-accent">{b.code}</code>
          <Button data-ro type="button" size="sm" variant="outline" className="h-11 lg:h-9" onClick={() => void copy()} aria-label={`Copy the code for ${b.name}`}>
            {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
            {copied ? 'Copied' : 'Copy'}
          </Button>
        </div>
      )}
      {b.details && <p className="text-sm leading-relaxed text-foreground/85">{b.details}</p>}
      {b.url && (
        <a data-ro href={b.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 self-start text-sm text-accent underline underline-offset-2 max-lg:min-h-11">
          Visit their website<ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /><span className="sr-only"> (opens in a new tab)</span>
        </a>
      )}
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
        What our partner companies offer the Society&apos;s members. For you alone: please do not share the codes outside Minerva.
      </p>
      <ul className="divide-y divide-separator">
        {benefits.map((b) => <BenefitRow key={b.id} b={b} />)}
      </ul>
    </ProfileCard>
  );
}

export default MemberBenefits;
