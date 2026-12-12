// The Readings page's words (Step 133; see ./index.ts for the rule).
// Plain data and relative imports only: the build loads this file.

export const READINGS = {
  title: 'Reading Recommendations',
  intro: { heading: 'Curated Readings to Share Knowledge', body: "Reading Recommendations is MIMS' curated collection of books, academic papers and technical references selected to support serious learning in finance and investment management. The library is designed to share knowledge across students, Society members and alumni, and to provide a common foundation built on the most influential writings in the field. Each entry includes a brief rationale and is attributed to the contributor, supporting a culture of disciplined study and open exchange." },
  submit: { label: 'Submit a Recommendation', note: "Submissions are available only to selected contributors in the society." },
  library: { heading: 'Our Library' },
  disclaimer: { heading: 'Recommended Readings Disclaimer', body: "MIMS is not affiliated with, endorsed by, or associated with any authors, publishers, or editorial organisations referenced on this page. Recommendations are shared solely for educational purposes, reflecting the Society's commitment to knowledge-sharing across current members and alumni." },
} as const;
