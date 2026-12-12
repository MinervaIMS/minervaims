// The Contacts page's words (Step 133; see ./index.ts for the rule).
// Plain data and relative imports only: the build loads this file.

export const CONTACTS = {
  title: 'Contacts',
  touch: { heading: 'Get in touch with Minerva', body: "For general enquiries, research collaborations, or Society-related matters, the team can be reached directly by email. We endeavour to respond to all correspondence within three business days." },
  company: { heading: 'Company relations', body: "Minerva works with financial institutions, asset managers and corporates on structured academic and editorial initiatives. For companies and professionals seeking to engage with the Society, Company relations sets out the available formats and the applicable terms.", link: { href: '/company-relations', label: 'Visit Company relations' } },
  partnerships: { heading: 'Partnerships', body: "Minerva works with partner companies whose services support our members, and alongside other student associations on research and events we produce together. Partnerships lists both, and how to propose one.", link: { href: '/partnerships', label: 'Visit Partnerships' } },
} as const;
