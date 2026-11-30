import { useEffect } from 'react';
import { WorkspacePageHeader } from '@/components/admin/WorkspacePageHeader';
import ApplicationSettings, { FormPreviewButton } from '@/components/admin/ApplicationSettings';
import FormSettings, { useDivisionQuestions } from '@/components/admin/FormSettings';

// =====================================================================
// RECRUITING, APPLICATION SETUP (Step 110; one page since Step 114).
// ---------------------------------------------------------------------
// Everything applicants meet before they apply, on ONE page in the order
// the job is done (ApplicationSettings draws it): the round's dates, the
// divisions taking applications with the written question each one asks
// under its switch, the one-association declaration, and what applicants
// see, with Preview the form inside the page rather than in its header.
// Step 110 had shown the dates and the questions as two tabs, two looks
// for one job.
//
// Each part keeps its own row in the access matrix (COMBINED_RESOURCES):
// the dates, divisions and declaration are `applications-website`, the
// questions `applications-form`, so nobody gains or loses anything. A
// reader who may open only the questions (a Head) sees them alone, with
// the form's preview. The old addresses of the two tabs still open here,
// `?tab=questions` at the divisions and their questions.
// =====================================================================

export default function ApplicationSetup({ tabs, activeTab }: {
  /** The parts this reader may open, in order. */
  tabs: { tab: string; resource: string; label: string }[];
  activeTab: string | null;
  /** Kept for the callers of Step 110; there are no tabs to change any more. */
  onTab?: (tab: string) => void;
}) {
  const canDates = tabs.some((t) => t.tab === 'dates-and-divisions');
  const canQuestions = tabs.some((t) => t.tab === 'questions');
  const questions = useDivisionQuestions(canDates && canQuestions);

  // An old link to the questions tab lands on the divisions and their questions.
  useEffect(() => {
    if (activeTab !== 'questions' || !canDates) return undefined;
    const t = window.setTimeout(() => document.getElementById('setup-divisions')?.scrollIntoView({ block: 'start' }), 400);
    return () => window.clearTimeout(t);
  }, [activeTab, canDates]);

  return (
    <div>
      <WorkspacePageHeader
        title="Application Setup"
        description="Everything applicants meet before they apply: when applications open and close, which divisions take part and the question each one asks, and what the website shows them."
      />
      {canDates ? (
        <ApplicationSettings key="setup" embedded questions={canQuestions ? questions : null} />
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(22rem,27rem)]">
          <div className="min-w-0"><FormSettings key="questions" embedded /></div>
          <div className="min-w-0 rounded-lg border border-separator p-4 font-body sm:p-5">
            <h3 className="mb-3 font-serif text-xl text-accent">What applicants see</h3>
            <FormPreviewButton />
          </div>
        </div>
      )}
    </div>
  );
}
