// =====================================================================
// THE FUND A PORTFOLIO MANAGEMENT APPLICANT CHOOSES (Step 119).
// ---------------------------------------------------------------------
// Both funds belong to Portfolio Management, so the application goes to
// that division as before. An applicant who names Portfolio Management,
// as first or second choice, also says which fund they would join. It is
// information for the recruiters who read the application (Recruiting >
// Candidate Screening), and nothing else: the selection process is the
// same for both funds, as the President decided.
//
// The keys are the funds' own keys elsewhere in the workspace
// (`ActiveFund` in funds-api.ts); the edge function `submit-application`
// checks the same two values and the database's check constraint on
// `applications.portfolio_fund` allows only them.
// No network and no browser access here, so the tests run it as it is.
// =====================================================================

export type PortfolioFund = 'long-short' | 'multi-asset';

export const PORTFOLIO_FUNDS: PortfolioFund[] = ['long-short', 'multi-asset'];

export const PORTFOLIO_FUND_LABELS: Record<PortfolioFund, string> = {
  'long-short': 'Long-Short Equity Fund',
  'multi-asset': 'Multi-Asset Global Opportunities Fund',
};

/** The short name a narrow column has room for. */
export const PORTFOLIO_FUND_SHORT: Record<PortfolioFund, string> = {
  'long-short': 'Long-Short',
  'multi-asset': 'Multi-Asset',
};

/** The division both funds belong to. */
export const FUND_DIVISION = 'portfolio' as const;

export function isPortfolioFund(v: unknown): v is PortfolioFund {
  return typeof v === 'string' && (PORTFOLIO_FUNDS as string[]).includes(v);
}

/** Whether an application with these choices must say which fund. */
export function needsFund(first: string | null | undefined, second: string | null | undefined): boolean {
  return first === FUND_DIVISION || second === FUND_DIVISION;
}

/** The Division Fit destinations that are a fund, and which. */
export const FIT_TO_FUND: Record<string, PortfolioFund> = { LS: 'long-short', MA: 'multi-asset' };

/** How a fund reads on a candidate: its full name, or a dash. */
export function fundLabel(v: string | null | undefined): string {
  return isPortfolioFund(v) ? PORTFOLIO_FUND_LABELS[v] : '-';
}
