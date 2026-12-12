// The Alumni page's words (Step 133; see ./index.ts for the rule).
// Plain data and relative imports only: the build loads this file.

export const ALUMNI = {
  title: 'Alumni',
  intro: {
    heading: 'A Global Network, Still Close',
    body: "MIMS alumni form an international community across leading banks, boutiques, hedge funds and asset managers, as well as consultancies and top academic programmes worldwide. The network reflects the breadth of paths taken by members during and after their time in the Society, whether continuing with MSc or PhD studies, or building careers in major financial centres. The organisations shown below provide a snapshot of where our alumni study and work today, reinforcing the reach of a truly global community that remains closely connected to MIMS. Former members stay actively engaged through mentoring and alumni calls, supporting current students with practical guidance on academic choices, recruitment processes and early-career development. Further down the page you can explore the first part of the alumni directory, with our founders highlighted.",
  },
  /** The network, counted: said in full where a reader looks for it first. */
  figures: {
    heading: 'The Network in Figures',
    /** Why the page shows a part of the directory only. */
    shown: (shown: number) => `This page shows the ${shown === 50 ? 'fifty' : shown} most recent alumni; the whole directory is read by members and alumni in the Workspace.`,
    areasHeading: 'Career areas',
    /** What the figures are, and what they are not. */
    recorded: 'These are recorded destinations, taken from the role and the employer each alumnus has recorded. They are not placement rates, and a firm named here is not a partner of the Society.',
  },
  founders: { heading: 'Our Founders back in 2017' },
  calls: { heading: 'Alumni Calls' },
  access: {
    heading: 'The full alumni network is in the Minerva Workspace',
    before: 'To ask for access, write to',
    after: 'with your name, surname, email, year of graduation.',
    open: 'Open the alumni network',
    ask: 'Ask for access',
    signIn: 'Sign in to the Workspace',
  },
  list: {
    heading: 'Alumni List',
    showing: (shown: number, total: number) => `Showing the first ${shown} of ${total} alumni.`,
  },
} as const;
