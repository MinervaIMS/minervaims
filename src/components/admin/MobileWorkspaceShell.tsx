import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Menu, X, Globe, LogOut, ChevronDown, ChevronRight, BarChart3, CalendarCheck, User as UserIcon,
  ClipboardList, CalendarClock, Phone, FileSignature, HelpCircle,
} from 'lucide-react';
import { HelpProvider, PageHelpButton } from '@/components/admin/help/HelpSystem';
import WorkspaceSearch, { type SearchTarget } from '@/components/admin/WorkspaceSearch';
import logoWhite from '@/assets/logo-white.svg';
import { applicantBar, isBarItemActive, isProtectedPage, memberBar, type BarItem } from '@/lib/mobile-bar';
import { isMenuItemActive, menuItems } from '@/lib/workspace-nav';
import { useChipGlide } from '@/components/admin/motion/useChipGlide';
import { prefersLessMotion } from '@/lib/motion';
import { MOBILE_CHIP_LOOK } from '@/lib/mobile-chips';
import { helpPageKey } from '@/lib/workspace-guide-keys';
import TourHost from '@/components/admin/help/TourHost';
import { MarqueeName, WorkspaceIdentity } from '@/components/admin/WorkspaceIdentity';
import { SOCIETY } from '@/lib/report-meta';

// =====================================================================
// Mobile workspace shell. Rendered below the desktop breakpoint INSTEAD
// of the desktop layout, which stays exactly as it is. It recomposes the
// structural pieces for a small screen:
//   - top strip  -> compact accent bar: the current place, and Back to
//                   website in the upper right (Step 106); an applicant
//                   also has Search there (Step 116: their Menu is the
//                   first button of their dock, as a member's is)
//   - section nav -> left drawer with accordion sections (role + email live
//                    in the drawer header; Sign out at its foot, where a
//                    stray tap cannot sign anybody out)
//   - subsection nav -> horizontally scrollable chip bar under the top bar,
//                    scrolled so the current page's chip is always in view
//   - bottom bar (Step 98) -> the places used most, within thumb reach;
//                    see lib/mobile-bar.ts for what each reader is given
//   - help panel -> full-screen sheet (handled responsively in HelpSystem)
//
// THE DASHBOARD AND THE CALENDAR ARE LEFT AS THEY ARE. The spacing kept
// clear for the help button and the larger touch areas of Step 98 apply
// to every other page, never to those two (`isProtectedPage`).
//
// EVERY SUBSECTION THE ROLE MAY OPEN, OPENS HERE. The shell withholds
// nothing of its own: what is listed is what `filterNav` allowed, which
// is the same navigation the desktop draws. Editing on a phone is opened
// page by page as each page is made to work there (Step 98); on a page not
// yet opened the `useAccess` mobile cap plus `ReadOnlyRegion` hold back
// what changes things. See lib/mobile-policy.ts. (The ribbon that also
// said so was removed in Step 106: only the Dashboard and the Calendar
// still carried it, and they are read on a phone, not edited.)
// =====================================================================

/** Step 116: `hidden` pages are opened from a button and mark their `parent` in the menus. */
export interface MobileNavSub { key: string; label: string; hidden?: boolean; parent?: string }
export interface MobileNavSection {
  key: string;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
  subItems: MobileNavSub[];
}

interface Props {
  nav: MobileNavSection[];
  /** Open a search result: the same routine the desktop shell uses. */
  onSearch: (target: SearchTarget) => void;
  activeSectionKey: string | null;
  activeSubKey: string | null;
  onNavigate: (sectionKey: string, subKey: string | null) => void;
  roleLabel: string;
  email: string;
  /** The reader's name and picture for the drawer's header (Step 108). */
  name?: string | null;
  photoUrl?: string | null;
  onWebsite: () => void;
  onSignOut: () => void;
  /** An applicant's workspace: their own bottom bar, and menu and search at the top. */
  applicant?: boolean;
  children: ReactNode;
}

/** The icon of each button of the bottom bar. */
const BAR_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  menu: Menu,
  dashboard: BarChart3,
  'events-mine': CalendarCheck,
  'my-role': UserIcon,
  'applications-status': ClipboardList,
  'applications-interview': CalendarClock,
  'applications-call': Phone,
  'applications-offer': FileSignature,
  'applications-faqs': HelpCircle,
};

export default function MobileWorkspaceShell({
  nav, activeSectionKey, activeSubKey, onNavigate, onSearch, roleLabel, email, name = null, photoUrl = null, onWebsite, onSignOut, applicant = false, children,
}: Props) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(activeSectionKey);
  const activeSection = nav.find((s) => s.key === activeSectionKey) ?? null;
  const activeSub = activeSection?.subItems.find((si) => si.key === activeSubKey) ?? null;
  const currentPageKey = activeSubKey ?? activeSectionKey ?? '';

  // Keep the drawer accordion in step with the active section.
  useEffect(() => { if (drawerOpen) setExpanded(activeSectionKey); }, [drawerOpen, activeSectionKey]);

  const go = (sectionKey: string, sub: MobileNavSub | null) => {
    onNavigate(sectionKey, sub ? sub.key : null);
    setDrawerOpen(false);
  };

  // Back to the top of the page when the page changes. Since Step 113 the
  // page itself scrolls on a phone (see below), so it is the window.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [currentPageKey]);

  // THE PAGE SCROLLS, NOT A PANEL INSIDE IT (Step 113). iOS 26 Safari keeps
  // its floating bar solid over a page that never moves, which is what a
  // full-screen box with its own scrolling panel is: the reader saw a white
  // strip behind the bar instead of the page. The workspace now scrolls as
  // a document, so the page runs on under the browser's bar. The header
  // stays at the top (sticky), and its height is published as
  // --ws-mobile-top for the few bars inside a page that stick below it.
  // The document does not bounce past its ends, so no white shows above
  // the purple header.
  const topRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-ws-mobile', '');
    const top = topRef.current;
    const publish = () => root.style.setProperty('--ws-mobile-top', `${top ? Math.round(top.getBoundingClientRect().height) : 0}px`);
    publish();
    const ro = typeof ResizeObserver !== 'undefined' && top ? new ResizeObserver(publish) : null;
    if (ro && top) ro.observe(top);
    return () => {
      ro?.disconnect();
      root.removeAttribute('data-ws-mobile');
      root.style.removeProperty('--ws-mobile-top');
    };
  }, []);

  // While the menu is open the page under it does not scroll.
  useEffect(() => {
    if (!drawerOpen) return undefined;
    const root = document.documentElement;
    root.setAttribute('data-ws-drawer', '');
    return () => root.removeAttribute('data-ws-drawer');
  }, [drawerOpen]);

  // The menu's dimmed backdrop is not drawn at all while the menu is shut
  // (Step 113): Safari colours its bars from full-width layers fixed at the
  // edges of the screen even when they are invisible, and the backdrop
  // turned the strip behind the clock grey.

  const title = useMemo(() => {
    if (activeSub) return activeSub.label;
    if (activeSection) return activeSection.label;
    return 'Minerva Workspace';
  }, [activeSection, activeSub]);

  // The bottom bar, built from the same navigation the menu shows.
  const bar = useMemo<BarItem[]>(() => (applicant ? applicantBar(nav) : memberBar(nav)), [applicant, nav]);
  // The Dashboard and the Calendar keep their own layout (see the header).
  const protectedPage = isProtectedPage(activeSectionKey);

  // The current page's chip is scrolled into view: a chip row that opens
  // on its first chips can hide the page being read past the edge.
  const activeChipRef = useRef<HTMLButtonElement | null>(null);
  // Step 124: one marker, a fine line or a soft capsule (src/lib/mobile-chips.ts),
  // glides to the page chosen; the words stand on their own, with no boxes.
  const chipRow = useRef<HTMLDivElement>(null);
  const chipMarker = useRef<HTMLSpanElement>(null);
  const activeChipKey = activeSection
    ? menuItems(activeSection).find((si) => isMenuItemActive(activeSection, si, activeSubKey))?.key ?? null
    : null;
  useChipGlide(chipRow, chipMarker, MOBILE_CHIP_LOOK, activeChipKey, activeSectionKey);
  // Only the chip row scrolls (Step 122): scrollIntoView walks every
  // scrollable box around the chip, the page and, inside the Applicant
  // Preview's device, the device's own screen, which slid the page aside.
  // Step 124: within a section the row slides there with the marker,
  // still only through its own scrollLeft, and stops the moment the reader
  // touches it; another section's pages, or reduced motion, are placed at once.
  const chipRowSection = useRef<string | null>(null);
  useEffect(() => {
    const chip = activeChipRef.current;
    const row = chip?.closest('nav');
    if (!chip || !row) return undefined;
    const sameSection = chipRowSection.current === activeSectionKey;
    chipRowSection.current = activeSectionKey;
    if (!sameSection || prefersLessMotion()) {
      row.scrollLeft = Math.max(0, chip.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2);
      return undefined;
    }
    const from = row.scrollLeft;
    const to = Math.min(row.scrollWidth - row.clientWidth, Math.max(0, chip.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2));
    if (Math.abs(to - from) < 1) return undefined;
    let frame = 0;
    const start = performance.now();
    const step = (t: number) => {
      const u = Math.min(1, (t - start) / 420);
      row.scrollLeft = from + (to - from) * (1 - Math.pow(1 - u, 3));
      frame = u < 1 ? requestAnimationFrame(step) : 0;
    };
    const halt = () => { if (frame) cancelAnimationFrame(frame); frame = 0; };
    frame = requestAnimationFrame(step);
    row.addEventListener('pointerdown', halt, { passive: true });
    row.addEventListener('wheel', halt, { passive: true });
    return () => { halt(); row.removeEventListener('pointerdown', halt); row.removeEventListener('wheel', halt); };
  }, [activeSectionKey, activeSubKey]);

  // Notifications sit above the bottom bar rather than over it (Step 106):
  // index.css lifts them while this flag is on <html>.
  useEffect(() => {
    if (!bar.length) return undefined;
    const root = document.documentElement;
    root.setAttribute('data-ws-dock', '');
    return () => root.removeAttribute('data-ws-dock');
  }, [bar.length]);

  const barButton = 'flex-1 min-w-0 h-full flex flex-col items-center justify-center gap-0.5 font-body text-[11px] font-medium leading-tight transition-colors';

  return (
    // Until Step 113 the shell was fixed to the viewport with a panel
    // scrolling inside it; it is now the page (see the effect above). The
    // top strip extends its accent colour into the iOS status-bar safe
    // area. `--ws-bar-h` lifts the help
    // button above the bottom bar.
    // THE FRAME IS PURPLE AT THE TOP (Step 112): Safari tints the strip
    // behind the notch from the strip fixed at the top of the screen, so
    // it is the accent, as the header is, and the pages are on white.
    <div
      className="flex min-h-[100dvh] flex-col bg-background"
      data-mobile-shell
      style={{
        // The floating dock (Step 107): 3.5rem high, 0.5rem above the home
        // bar. --ws-bar-h lifts the help button over it; --ws-dock-space is
        // the room a page leaves at its foot so its end scrolls clear of it.
        // Step 114: the dock is 3.25rem high and 0.75rem above the home
        // bar, on the left, with the help button beside it on the same row
        // (index.css, html[data-ws-dock] .ws-help-fab), so nothing needs
        // lifting over it: --ws-bar-h stays for the pages that read it.
        ['--ws-bar-h' as string]: bar.length ? '4rem' : '0rem',
        ['--ws-dock-space' as string]: bar.length ? 'calc(4rem + env(safe-area-inset-bottom))' : '0px',
      }}
    >
      {/* The guided tours (Step 106): started from How To Use or the help. */}
      <TourHost />
      {/* The strip behind the clock and the notch, fixed and in the accent,
          so Safari draws it purple however far the page is scrolled. */}
      <div aria-hidden className="fixed inset-x-0 top-0 z-[45] bg-accent" style={{ height: 'env(safe-area-inset-top)' }} data-ws-status-strip />
      {/* The header and the row of pages stay at the top of the screen. */}
      <div ref={topRef} className="sticky top-0 z-30 bg-accent" style={{ paddingTop: 'env(safe-area-inset-top)' }} data-ws-mobile-top>
      {/* Top strip: the current place. Menu is the dock's first button for
          everybody (Step 116, applicants too); a member's Search is in the
          dock, an applicant's stays up here. A reader with no dock (none of
          its pages open) keeps the menu up here, so the menu is never lost. */}
      <header className={`h-14 flex items-center gap-2 bg-accent text-accent-foreground ${bar.length ? 'px-4' : 'px-2'}`}>
        {!bar.length && (
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open navigation"
            className="h-11 w-11 flex items-center justify-center shrink-0"
          >
            <Menu className="h-6 w-6" />
          </button>
        )}
        <div data-tour="place" className="min-w-0 flex-1">
          {/* THE SOCIETY'S NAME ON THE DASHBOARD (Step 114): where a phone
              opens the workspace, its full name instead of the plain word
              Dashboard. Where it does not fit it slides across like a news
              ticker, fading in at the right and out at the left; under
              reduced motion it stands still on two lines. */}
          {activeSectionKey === 'dashboard' && !activeSub ? (
            <MarqueeName text={SOCIETY} fade={28} className="font-serif text-lg leading-tight" />
          ) : (
            <div className="font-serif text-lg leading-tight truncate">{title}</div>
          )}
          {activeSection && activeSub && (
            <div className="text-xs text-accent-foreground/70 leading-tight truncate">{activeSection.label}</div>
          )}
        </div>
        {applicant && <WorkspaceSearch onNavigate={onSearch} variant="icon" className="text-accent-foreground/90" />}
        {/* BACK TO WEBSITE, IN THE UPPER RIGHT (Step 106): where a phone
            reader looks to leave, and away from the bottom bar, so a thumb
            on its way to Search cannot take anybody out of the workspace.
            Sign out stays at the foot of the Menu. Since Step 107 it is the
            globe alone for everybody, with no frame and no word, as the
            other icons of the bar are; its name is still read aloud. */}
        <button
          type="button"
          data-tour="leave"
          onClick={onWebsite}
          aria-label="Back to website"
          title="Back to website"
          className="shrink-0 h-11 w-11 -mr-2 flex items-center justify-center text-accent-foreground/90 hover:text-accent-foreground"
        >
          <Globe className="h-5 w-5 shrink-0" aria-hidden="true" />
        </button>
      </header>

      {/* Subsection bar: horizontally scrollable chips for the open section. */}
      {activeSection && menuItems(activeSection).length > 0 && (
        <nav data-tour="subnav" className="ws-subnav border-b border-separator overflow-x-auto" aria-label={`${activeSection.label} pages`}>
          <div ref={chipRow} className="relative flex w-max gap-0.5 px-1.5" data-chip-look={MOBILE_CHIP_LOOK}>
            {/* Step 124: the marker, drawn from parts that are only moved and stretched. */}
            <span ref={chipMarker} aria-hidden="true" className="ws-chip-marker" style={{ visibility: 'hidden' }} data-motion>
              {MOBILE_CHIP_LOOK === 'line' ? (
                <span className="ws-chip-marker__bar" data-chip-part="bar" />
              ) : (
                <>
                  <span className="ws-chip-marker__cap ws-chip-marker__cap--l" data-chip-part="l" />
                  <span className="ws-chip-marker__mid" data-chip-part="m" />
                  <span className="ws-chip-marker__cap ws-chip-marker__cap--r" data-chip-part="r" />
                </>
              )}
            </span>
            {menuItems(activeSection).map((si) => {
              // Step 116: a page opened from a button marks its parent's chip.
              const isActive = isMenuItemActive(activeSection, si, activeSubKey);
              return (
                <button
                  key={si.key}
                  ref={isActive ? activeChipRef : undefined}
                  data-tour={`page-${si.key}`}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  data-glide-tab={si.key}
                  onClick={() => go(activeSection.key, si)}
                  className={`ws-chip relative z-[1] inline-flex items-center whitespace-nowrap px-3 h-11 font-body text-sm ${
                    isActive ? 'text-accent' : MOBILE_CHIP_LOOK === 'capsule' ? 'text-accent/65' : 'text-muted-foreground'
                  }`}
                >
                  <span data-chip-label>{si.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}
      </div>

      {/* NO READ-ONLY RIBBON (Step 106). Every page but the Dashboard and the
          Calendar now works in full on a phone, and those two are read on a
          phone rather than used, so a line saying "editing is available on
          desktop" told the reader nothing they needed and cost a line of
          height on the two pages read most. What a role may change is still
          decided by the access matrix and the phone policy, exactly as before. */}

      {/* Content slot. Overscroll is contained so a bounce at the edges can
          never chain to the document and drag the fixed header around.

          IT SCROLLS SIDEWAYS TOO, now that every page opens here. Most of
          the workspace's wide tables carry their own `overflow-x-auto`
          wrapper and never reach this, but the pages that were previously
          desktop-only were written without a phone in mind, and a column
          that cannot be reached is the same as a column that was withheld.
          The pane is a sibling of the header, so a sideways drag can move
          the content and nothing else. */}
      {/* `ws-touch` and `ws-fab-clear` (index.css) give every page but the
          Dashboard and the Calendar touch areas of at least 44 px for its
          small controls, and room at the end so nothing stays under the
          help button. The bottom bar holds the home-bar safe area, so the
          pane needs it only when there is no bar. */}
      {/* Step 130: a labelled region, not a second main element (Layout holds the main landmark); focusable for the skip link. */}
      <div
        role="region"
        aria-label="Page"
        tabIndex={-1}
        id="mobile-ws-content"
        data-ws-pane
        className={`ws-mobile-main flex-1 bg-background px-4 py-4 relative ${protectedPage ? '' : 'ws-touch ws-fab-clear'}`}
        style={protectedPage ? { paddingBottom: bar.length ? 'calc(1rem + var(--ws-dock-space))' : 'calc(1rem + env(safe-area-inset-bottom))' } : undefined}
      >
        <HelpProvider>
          {children}
          {/* Step 116: an applicant's page opens the applicant's guide, as on a
              computer (their My Profile is not a member's). */}
          <PageHelpButton page={helpPageKey(currentPageKey, applicant)} />
        </HelpProvider>
      </div>

      {/* Bottom bar: the places used most, within thumb reach. A FLOATING
          DOCK (Step 107), with no rule around it but glass and a shadow
          (.ws-dock), so it reads as a dock on a white page and on a dark one
          alike, the page being read in the accent. Since Step 114 on the
          left, with the round help button on the right of the same row;
          since Step 116 spanning the row up to the button. */}
      {bar.length > 0 && (
        <nav
          aria-label="Main places"
          data-tour="bar"
          className="ws-dock fixed z-40 flex items-stretch"
          style={{
            // Step 114: on the left, a little smaller, and a little higher,
            // so its shadow ends before the browser's own bar begins; the
            // help button takes the right of the same row, at the same height.
            // Step 116: AS WIDE AS THE SCREEN ALLOWS, on a phone and on a
            // tablet alike, for a member and an applicant: from 1.25rem off
            // the left edge (the help button's own distance from the right
            // edge, so the row is framed evenly) to 0.75rem short of the
            // help button, or to 1.25rem off the right edge on a page with
            // no help button (index.css, .ws-dock and html[data-ws-help]).
            // Its buttons share the width, so the space between them grows
            // with the screen. (Step 115 had kept it to 17rem, centred.)
            height: '3.25rem',
            bottom: 'calc(env(safe-area-inset-bottom) + 0.75rem)',
            padding: '0 0.5rem',
          }}
        >
          {bar.map((item) => {
            if (item.kind === 'search') {
              return (
                <WorkspaceSearch
                  key={item.id}
                  onNavigate={onSearch}
                  variant="tab"
                  className={`${barButton} ws-dock-item`}
                />
              );
            }
            const Icon = BAR_ICONS[item.id] ?? Menu;
            if (item.kind === 'menu') {
              return (
                <button key={item.id} type="button" data-tour="bar-menu" onClick={() => setDrawerOpen(true)} aria-label="Open navigation"
                  className={`${barButton} ws-dock-item`}>
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            }
            const active = isBarItemActive(item, activeSectionKey, activeSubKey);
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onNavigate(item.sectionKey, item.opens ?? item.subKey)}
                className={`${barButton} ws-dock-item`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span className="max-w-full truncate px-1">{item.label}</span>
              </button>
            );
          })}
        </nav>
      )}

      {/* Navigation drawer (left). */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-[80] bg-foreground/40 animate-in fade-in-0 duration-200 touch-none"
          onClick={() => setDrawerOpen(false)}
          aria-hidden
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-[90] w-[300px] max-w-[78vw] bg-accent text-accent-foreground flex flex-col transition-[transform,visibility] duration-200 ease-out ${drawerOpen ? 'visible translate-x-0' : 'invisible -translate-x-full'}`}
        style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}
        aria-hidden={!drawerOpen}
      >
        {/* Drawer header: who is signed in (picture, name and role) plus close. */}
        <div className="shrink-0 px-4 pt-4 pb-3 border-b border-accent-foreground/15">
          <div className="flex items-start justify-between gap-3">
            <img src={logoWhite} alt="Minerva" className="h-11 w-11" />
            <button type="button" onClick={() => setDrawerOpen(false)} aria-label="Close navigation" className="h-10 w-10 -mr-2 flex items-center justify-center text-accent-foreground/80">
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="mt-3">
            {/* Step 116: the picture opens Personal Information (the plain address of My Profile). */}
            <WorkspaceIdentity variant="drawer" name={name} roleLabel={roleLabel} email={email} photoUrl={photoUrl} onOpenProfile={() => { setDrawerOpen(false); onNavigate('my-role', null); }} />
          </div>
        </div>

        {/* Sections with accordion subsections. */}
        <nav className="flex-1 overflow-y-auto overscroll-contain py-2">
          {nav.map((section) => {
            const hasSubs = menuItems(section).length > 0;
            const isOpen = expanded === section.key;
            const isActive = section.key === activeSectionKey;
            return (
              <div key={section.key}>
                <button
                  type="button"
                  onClick={() => (hasSubs ? setExpanded(isOpen ? null : section.key) : go(section.key, null))}
                  className={`w-full flex items-center gap-3 px-4 h-12 text-left font-serif tracking-wide transition-colors ${isActive ? 'bg-background/15' : 'active:bg-background/10'}`}
                >
                  <section.Icon className="h-5 w-5 shrink-0" />
                  <span className="text-base flex-1 truncate">{section.label}</span>
                  {hasSubs && (isOpen ? <ChevronDown className="h-4 w-4 opacity-70" /> : <ChevronRight className="h-4 w-4 opacity-70" />)}
                </button>
                {hasSubs && isOpen && (
                  <div className="pb-1">
                    {menuItems(section).map((si) => {
                      const isSubActive = section.key === activeSectionKey && isMenuItemActive(section, si, activeSubKey);
                      return (
                        <button
                          key={si.key}
                          type="button"
                          onClick={() => go(section.key, si)}
                          className={`w-full flex items-center gap-2 pl-12 pr-4 h-10 text-left font-body text-sm transition-colors ${
                            isSubActive ? 'bg-background/20 text-accent-foreground' : 'text-accent-foreground/85 active:bg-background/10'
                          }`}
                        >
                          <span className="flex-1 truncate">{si.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Signing out, kept apart from the pages so that a stray tap on the
            way to search can never sign anybody out. Back to website is in
            the upper right of the header (Step 106). */}
        <div className="shrink-0 border-t border-accent-foreground/15 py-1">
          <button type="button" onClick={() => { setDrawerOpen(false); onSignOut(); }}
            className="w-full flex items-center gap-3 px-4 h-12 text-left font-body text-sm text-accent-foreground/90 active:bg-background/10">
            <LogOut className="h-5 w-5 shrink-0" aria-hidden="true" />Sign out
          </button>
        </div>
      </aside>
    </div>
  );
}
