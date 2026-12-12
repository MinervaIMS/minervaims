import { Seo } from '@/components/shared/Seo';
import { LegalLayout, LegalSectionBlock, type LegalSection } from '@/components/shared';
import { openCookieSettings } from '@/components/cookies';

// =====================================================================
// Cookie Policy, aligned with the Garante's Guidelines on cookies of
// 10 June 2021 and article 122 of the Italian Privacy Code. The list in
// section 5 is every browser storage item the code sets (audited in
// September 2026, step 73; the library views added in step 84); update it
// whenever a new one is added.
// =====================================================================

const sections: LegalSection[] = [
  { id: 'what', title: '1. What Cookies Are' },
  { id: 'how', title: '2. How This Website Uses Them' },
  { id: 'legal-basis', title: '3. Legal Basis and Consent' },
  { id: 'choices', title: '4. Your Choices' },
  { id: 'list', title: '5. Detailed List' },
  { id: 'third', title: '6. Third-Party Content' },
  { id: 'browser', title: '7. Browser Controls' },
  { id: 'changes', title: '8. Changes' },
];

const CookiePolicy = () => (
  <>
    <Seo page="/cookie-policy" />
    <LegalLayout
      title="Cookie Policy"
      description="How this website uses cookies and similar technologies, and how you control them."
      lastUpdated="December 12th, 2026"
      currentId="cookies"
      sections={sections}
    >
      <LegalSectionBlock id="what" number="01" title="What Cookies Are">
        <p>
          Cookies are small text files that a website stores on your device. Similar technologies, such as browser
          local storage, serve the same purposes: remembering information between pages and visits. Italian and
          European law (article 122 of the Italian Privacy Code and the GDPR, as interpreted by the Garante's
          Guidelines of 10 June 2021) distinguishes between technical cookies, which need no consent, and all other
          cookies, which may be used only with your prior consent.
        </p>
      </LegalSectionBlock>

      <LegalSectionBlock id="how" number="02" title="How This Website Uses Them">
        <p>This website is deliberately minimal in its use of cookies and similar technologies:</p>
        <ul>
          <li>
            <strong>Strictly necessary items</strong> keep the website secure and working and remember choices you
            make: the record of your cookie choices, the sign-in session of Workspace users, and a few items that
            remember what you have already seen or set (for example the introduction animation or the view of a
            calendar). They are set by the website itself, are never read by third parties, and are always active.
          </li>
          <li>
            <strong>Analytics</strong>: only with your consent, the public pages use Microsoft Clarity, a service of
            Microsoft, to see how visitors use the website: usage statistics, heatmaps and recordings of visits in
            which what you type is masked. Clarity is never loaded in the Workspace or on the sign-in pages; on the
            application, event registration and form pages, what you type is masked and never recorded. If you do not
            accept the Analytics category, it is not loaded at all.
          </li>
          <li>
            <strong>Preferences and external media</strong> categories exist in the banner but are not in use.
          </li>
        </ul>
        <p>
          We checked this in September 2026 by loading the public pages in a clean browser, without making any choice
          in the banner: no cookie was set, nothing was written to the browser's storage, and the only service
          contacted other than the website itself was the association's own backend, which serves the page content.
        </p>
        <p>
          The association does not use cookies for advertising, cross-site tracking or profiling. If you accept the
          Analytics category, Microsoft may also use the data Clarity collects for its own purposes, including
          advertising, as set out in the{' '}
          <a href="https://www.microsoft.com/privacy/privacystatement" target="_blank" rel="noopener noreferrer">Microsoft Privacy Statement</a>.
        </p>
      </LegalSectionBlock>

      <LegalSectionBlock id="legal-basis" number="03" title="Legal Basis and Consent">
        <p>
          Strictly necessary items are exempt from consent under article 122 of the Italian Privacy Code, as they are
          needed to provide the service you ask for; the underlying processing rests on our legitimate interest in
          operating a secure, functional website. Every non-essential category requires your prior, specific consent,
          collected through the banner shown on your first visit, which offers "Reject Non-Essential" and "Accept All"
          side by side and with the same prominence. Until you choose, only the strictly necessary items are used.
          Consent is stored on your
          device so the banner does not reappear at every visit; you can change or withdraw it at any time (section
          4), with effect for the future. We keep no server-side record of your identity linked to the consent choice
          for visitors who are not signed in.
        </p>
      </LegalSectionBlock>

      <LegalSectionBlock id="choices" number="04" title="Your Choices">
        <p>
          You can review and change your cookie choices at any time from the{' '}
          <button
            type="button"
            onClick={openCookieSettings}
            className="underline underline-offset-2 hover:opacity-80"
          >
            cookie settings
          </button>{' '}
          panel, also reachable from the website footer. Declining non-essential categories never limits your access
          to the website's content.
        </p>
      </LegalSectionBlock>

      <LegalSectionBlock id="list" number="05" title="Detailed List" wide>
        <p>
          Every item below is first party (set and read only by this website), strictly necessary and exempt from
          consent. "Local storage" persists until you clear your browser data; "session storage" is erased when you
          close the tab.
        </p>
        <p><strong>On the public website</strong></p>
        <ul>
          <li>
            <strong>mims-cookie-consent</strong> (local storage). Remembers the choices you made in the cookie banner.
            Duration: until you clear your browser data or change your choices.
          </li>
          <li>
            <strong>__mims_intro__</strong> (session storage). Remembers that the introduction animation has been
            shown, so it is not repeated on every page. Duration: the browser session.
          </li>
          <li>
            <strong>__module_reload_attempted__</strong> (session storage). Set only if a page fails to load after
            the website has been updated, so that it reloads once and not in a loop. Duration: the browser session.
          </li>
          <li>
            <strong>Application form draft</strong> (session storage). Keeps what you have typed in the application
            form so it is not lost if the page reloads. Duration: until you send the application or close the tab.
          </li>
          <li>
            <strong>mims_key_figures</strong> and <strong>mims_page_visibility_v1</strong> (local storage). Keep a copy
            of the website's public figures and of which pages are published, so pages display quickly and
            consistently. They contain no personal data. Duration: refreshed automatically; until you clear your
            browser data.
          </li>
          <li>
            <strong>__mims_payofflab_tour__</strong> (local storage). Remembers that you have seen the Payoff Lab
            guided tour. Duration: until you clear your browser data.
          </li>
        </ul>
        <p><strong>When you sign in (Workspace and application area)</strong></p>
        <ul>
          <li>
            <strong>sb-...-auth-token</strong> (local storage). The authentication session that keeps you signed in
            securely. Duration: for the session's validity; removed on sign-out.
          </li>
          <li>
            <strong>mims_remember_me</strong> (local storage). Remembers whether you asked to stay signed in.
            Duration: until you sign out.
          </li>
          <li>
            <strong>mims_auth_link</strong> (session storage). Holds a sign-in or confirmation link you opened from an
            email while it is being completed. Duration: the browser session.
          </li>
          <li>
            <strong>mims.zoom.workspace</strong>, <strong>mims.zoom.editorial</strong>,{' '}
            <strong>mims.library.views</strong>, <strong>minerva-dashboard-greeting:...</strong>,{' '}
            <strong>ws-contact-prompted</strong> and <strong>mims:ws:nav-first-seen</strong> (local or session
            storage). Remember the view you chose for a calendar, how you arrange each file library (grid or list,
            and the order), which greeting you last saw on the dashboard, and which one-time prompts you have already
            seen.
            Duration: until you clear your browser data, or the browser session.
          </li>
        </ul>
        <p>
          <strong>Hosting security cookies</strong> may be set transiently by our hosting infrastructure to protect
          the website (for example against abusive traffic). Category: strictly necessary. Duration: short-lived.
        </p>
        <p><strong>Only if you accept the Analytics category</strong></p>
        <ul>
          <li>
            <strong>_clck</strong> and <strong>_clsk</strong> (cookies set by Microsoft Clarity on this website).
            Recognise a returning browser and group page views into a visit. Category: analytics. Duration: one year
            and one day.
          </li>
          <li>
            <strong>CLID</strong>, <strong>MUID</strong>, <strong>ANONCHK</strong>, <strong>MR</strong> and{' '}
            <strong>SM</strong> (cookies set by Microsoft on its own domains). Recognise the browser across websites
            that use Clarity. Category: analytics. Duration: up to one year.
          </li>
        </ul>
        <p>
          No preferences or external media items are set today; analytics items are set only after you accept the
          Analytics category.
        </p>
      </LegalSectionBlock>

      <LegalSectionBlock id="third" number="06" title="Third-Party Content">
        <p>
          Some pages may embed third-party content, such as social media posts or maps. These providers may set
          their own cookies when their content loads, under their own policies. Embedded third-party media loads
          only if you have enabled the external media category, in line with the consent-gating approach required by
          the Garante's Guidelines.
        </p>
      </LegalSectionBlock>

      <LegalSectionBlock id="browser" number="07" title="Browser Controls">
        <p>
          You can also control cookies from your browser: block them, delete them, or receive a warning before they
          are set. Instructions are available in the help pages of every major browser. Blocking strictly necessary
          items may prevent parts of the website, in particular the Workspace sign-in, from working.
        </p>
      </LegalSectionBlock>

      <LegalSectionBlock id="changes" number="08" title="Changes">
        <p>
          If we introduce a new cookie or a new category of similar technology, we will update this policy and,
          where consent is required, request it through the banner before the new item is used. The date at the top
          identifies the version in force. Questions:{' '}
          <a href="mailto:as.minerva@unibocconi.it">as.minerva@unibocconi.it</a>.
        </p>
      </LegalSectionBlock>
    </LegalLayout>
  </>
);

export default CookiePolicy;
