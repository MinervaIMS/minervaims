// The Partnerships page's words (Step 133; see ./index.ts for the rule).
// Plain data and relative imports only: the build loads this file.

export const PARTNERSHIPS = {
  title: 'Partnerships',
  intro: {
    heading: 'Working together',
    body: "Minerva Investment Management Society works with two kinds of partner. Partner companies offer services that support our members' studies and careers. Student associations collaborate with us on research we write together and events we organise together. Every partnership follows the rules Bocconi University sets for its recognised student associations.",
    companyRelations: { before: 'Companies and professionals who meet our members through visits, talks and webinars are on', label: 'Company relations', href: '/company-relations' },
  },
  none: { body: "Our current agreements will be listed here.", before: 'To propose a partnership or a collaboration, write to us from', label: 'Contacts', href: '/contacts' },
  companies: { heading: 'Partner companies', body: "Companies whose services support our members, from preparing applications to training for assessments.", none: "Our partner companies will be listed here." },
  associations: { heading: 'Student associations', body: "Associations we collaborate with: the research we have written together and the events we have organised together.", none: "Our collaborations with other student associations will be listed here.", reports: 'Written together', events: 'Organised together' },
  close: { body: "A company with a service for students, or a student association interested in working with Minerva? We would be glad to hear from you.", link: { href: '/contacts', label: 'Get in touch' } },
} as const;
