import { useEffect, useMemo, useState, useCallback, FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { isOnlineEvent, publicPlace } from '@/lib/event-place';
import { Seo } from '@/components/shared/Seo';
import { eventListSchema } from '@/lib/seo/structured-data';
import { Calendar, MapPin, X, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { PageIntroduction, PageLoader } from "@/components/shared";
import { PdfThumbnail } from "@/components/shared/PdfThumbnail";
import { Input } from "@/components/ui/input";
import { ClearFilters } from "@/components/shared/ClearFilters";
import { eventTypeLabel } from "@/lib/events-api";
import {
  Pagination, PaginationContent, PaginationItem, PaginationLink, PaginationNext, PaginationPrevious,
} from "@/components/ui/pagination";

const isPdf = (url?: string | null) => !!url && url.toLowerCase().split("?")[0].endsWith(".pdf");
import { useImagePreload } from "@/hooks/useImagePreload";
import { HERO_OVERLAY_URL } from "@/lib/hero-overlay";
import eventsBgAsset from "@/assets/MIMS_Events.webp.asset.json";
import { heroImage } from "@/lib/asset-image";
import { EventPosterPlaceholder } from '@/components/shared/EventPosterPlaceholder';
import { NumbersSection } from '@/components/numbers/NumbersSection';

interface DbEvent {
  id: string;
  title: string;
  /**
   * Empty for an alumni call: its date, time and meeting link are internal
   * (Step 91), and `website_events` does not hand them out. `is_past` and
   * `listing_order` place it among the others without them.
   */
  date: string | null;
  is_past?: boolean | null;
  listing_order?: number | null;
  place: string;
  moderator?: string | null;
  guest?: string[] | null;
  description?: string | null;
  poster_url?: string | null;
  start_at?: string | null;
  registration_enabled?: boolean | null;
  /** Conference, workshop, alumni call and so on. Drives the type filter. */
  event_type?: string | null;
  /** A company visit that selects its participants: when its interest form closes (Step 93B). */
  interest_closes_at?: string | null;
}

/**
 * Upcoming event placeholder model.
 *
 * Currently there are no upcoming events. When one is scheduled, populate this
 * object (or wire it up to the database) and the "Upcoming" band will render
 * automatically.
 */
interface UpcomingEvent {
  title: string;
  /** Empty for an alumni call: its date and time are internal (Step 91). */
  date: string | null;
  doors?: string | null;
  place: string;
  description?: string | null;
  photoUrl?: string | null;
  isFlagship?: boolean;
  registrationUrl?: string | null;
  registrationState?: "open" | "soon" | "closed";
  /** "Register", or "Register your interest" for a visit that selects its participants. */
  registrationLabel?: string;
}

const ITEMS_PER_PAGE = 10;

function formatLongDateUpper(iso: string) {
  const d = new Date(iso);
  return d
    .toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })
    .toUpperCase();
}

function formatTime(iso: string) {
  const d = new Date(iso);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  if (hh === "00" && mm === "00") return null;
  return `${hh}:${mm}`;
}

const Events = () => {
  const [events, setEvents] = useState<DbEvent[]>([]);
  const [isDataLoading, setIsDataLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [eventEmail, setEventEmail] = useState('');
  const { toast } = useToast();
  const eventsBg = heroImage(eventsBgAsset.url);
    // The dark wash over the hero is a SECOND downloaded image, not a gradient
  // (see lib/hero-overlay.ts). Preloading it with the photograph is what stops
  // the page opening on the bright, unshaded picture and darkening a moment
  // later. Both `.hero-overlay` and `.page-intro-overlay` use this same asset.
  const imagesLoaded = useImagePreload([eventsBg, HERO_OVERLAY_URL]);

  useEffect(() => {
    const fetchEvents = async () => {
      try {
        // `website_events`, not `events`: the same rows, with the date and
        // time of an alumni call left out (they are internal).
        const { data, error } = await supabase
          .from("website_events")
          .select("*")
          .eq("show_on_website", true)
          .order("listing_order", { ascending: true });
        if (error) {
          console.error("Error fetching events:", error);
          return;
        }
        setEvents((data as DbEvent[]) || []);
      } catch (error) {
        console.error("Error fetching events:", error);
      } finally {
        setIsDataLoading(false);
      }
    };
    fetchEvents();
  }, []);

  // The soonest upcoming event that has open registration, if any. This feeds
  // the "Upcoming" band (data connection only; the layout is unchanged).
  const upcomingEvent = useMemo<UpcomingEvent | null>(() => {
    const now = Date.now();
    // An alumni call has no public date (Step 91): `is_past` says it is
    // still to come, and `listing_order` (newest first, worked out from the
    // real dates) says where it falls, so it can still be "the next one".
    const upcoming = (e: DbEvent) => e.registration_enabled === true
      && (e.date ? new Date(e.start_at || e.date).getTime() >= now : e.is_past === false);
    const when = (e: DbEvent) => (e.date ? new Date(e.start_at || e.date).getTime() : Infinity);
    const next = events
      .filter(upcoming)
      .sort((a, b) => (a.listing_order != null && b.listing_order != null ? b.listing_order - a.listing_order : when(a) - when(b)))[0];
    if (!next) return null;
    return {
      title: next.title,
      date: next.date ? next.start_at || next.date : null,
      place: publicPlace(next),
      description: next.description ?? null,
      photoUrl: next.poster_url ?? null,
      registrationUrl: `/events/${next.id}/register`,
      registrationState: 'open',
      registrationLabel: next.event_type === 'company_visit' && next.interest_closes_at ? 'Register your interest' : 'Register',
    };
  }, [events]);

  // Past events = anything strictly before now, newest first.
  const pastEvents = useMemo(() => {
    const now = Date.now();
    return events
      // An alumni call has no public date: the list says whether it has
      // happened and where it falls, and that is all.
      .filter((e) => (e.date ? new Date(e.date).getTime() < now : !!e.is_past))
      .sort((a, b) => (a.listing_order ?? 0) - (b.listing_order ?? 0));
  }, [events]);

  // ===================================================================
  // A PAST-EVENTS SECTION THAT CAN BE SEARCHED.
  // -------------------------------------------------------------------
  // The list was a chronological run of every event the association has
  // ever held, ten to a page, and the only way to a specific one was to
  // page through the lot. Somebody who remembers "the Goldman Sachs
  // talk" or wants "the alumni calls" had no way to say so.
  //
  // The same three controls the report Archive uses, in the same order
  // and the same shapes, because they are the same job: a search over
  // the words, a filter over the kind of thing, and a filter over the
  // year. Learning them once should be enough for both pages.
  //
  // Every option offered is derived from THE EVENTS THAT EXIST, so the
  // type list holds only types the association has actually held and the
  // year list only years it actually ran events in. A filter that can
  // return nothing is a filter that should not have been offered.
  // ===================================================================
  // A past event found with the website's search (Step 107) opens here as
  // /events?q=<its title>: the list below starts filtered to it.
  const [searchParams] = useSearchParams();
  const qParam = (searchParams.get("q") ?? "").slice(0, 200);
  const [searchQuery, setSearchQuery] = useState(qParam);
  // Searched again from the header while already here: follow the link.
  useEffect(() => { if (qParam) setSearchQuery(qParam); }, [qParam]);
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [yearFilter, setYearFilter] = useState<string>("all");

  const availableTypes = useMemo(() => {
    const seen = new Set<string>();
    for (const e of pastEvents) if (e.event_type) seen.add(e.event_type);
    return Array.from(seen)
      .map((t) => ({ value: t, label: eventTypeLabel(t) }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [pastEvents]);

  const availableYears = useMemo(() => {
    const years = new Set<number>();
    for (const e of pastEvents) if (e.date) years.add(new Date(e.date).getFullYear());
    return Array.from(years).sort((a, b) => b - a);
  }, [pastEvents]);

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return pastEvents.filter((e) => {
      if (typeFilter !== "all" && e.event_type !== typeFilter) return false;
      if (yearFilter !== "all" && (!e.date || new Date(e.date).getFullYear().toString() !== yearFilter)) return false;
      if (!q) return true;
      // The words a visitor would actually remember: the title, where it
      // was, who spoke and what it was about.
      const haystack = [
        e.title, e.place, e.description ?? "", e.moderator ?? "",
        ...(e.guest ?? []),
      ].join(" ").toLowerCase();
      return haystack.includes(q);
    });
  }, [pastEvents, searchQuery, typeFilter, yearFilter]);

  // ===================================================================
  // THE EVENTS, ALSO AS DATA.
  // -------------------------------------------------------------------
  // An events page that says only "Past events" in prose leaves a search
  // engine to work out from the layout which words are a title, which are
  // a date and which are a venue. Stated as Event nodes it does not have
  // to: each one carries its name, its date, whether it was online or in
  // person, where it was held and who spoke, which is what earns an event
  // listing rather than a blue link, and what lets an assistant answer
  // "has Minerva ever hosted somebody from Goldman Sachs" accurately.
  //
  // It describes the WHOLE archive rather than the filtered view, because
  // the page's subject is the association's events and not whatever the
  // reader has typed. It is capped so that a decade of events does not
  // put a hundred kilobytes of JSON in the head of the page.
  // ===================================================================
  // An event with no public date (an alumni call) is left out: an Event
  // without a start date is not a valid one for search engines.
  const eventsJsonLd = useMemo(() => eventListSchema(
    pastEvents.filter((e): e is DbEvent & { date: string } => !!e.date).slice(0, 30).map((e) => ({
      id: e.id,
      title: e.title,
      date: e.start_at || e.date,
      place: publicPlace(e),
      description: e.description,
      online: isOnlineEvent(e),
      posterUrl: e.poster_url,
      guests: e.guest,
    })),
    'Events held by Minerva Investment Management Society',
  ), [pastEvents]);

  const activeFilterCount =
    (typeFilter !== "all" ? 1 : 0) + (yearFilter !== "all" ? 1 : 0) + (searchQuery.trim() ? 1 : 0);

  // Narrowing the list must not leave the reader on a page that no longer
  // exists, staring at an empty section that in fact has results.
  useEffect(() => { setCurrentPage(1); }, [searchQuery, typeFilter, yearFilter]);

  // Opened from the website's search on one past event: once the list is
  // on screen, bring it into view (the page holds a loader until then).
  const cameFromSearch = qParam;
  useEffect(() => {
    if (!cameFromSearch || isDataLoading || !imagesLoaded) return;
    const id = window.setTimeout(() => document.getElementById("past-events")?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
    return () => window.clearTimeout(id);
  }, [cameFromSearch, isDataLoading, imagesLoaded]);

  // Posters carousel for the lightbox: only events that have a poster, and
  // only within what is currently on screen, so the arrows walk the list
  // the reader is actually looking at.
  const posterEvents = useMemo(
    () => filteredEvents.filter((e) => !!e.poster_url),
    [filteredEvents],
  );

  const totalPages = Math.max(1, Math.ceil(filteredEvents.length / ITEMS_PER_PAGE));
  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
  const paginatedEvents = filteredEvents.slice(startIndex, startIndex + ITEMS_PER_PAGE);

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
    setTimeout(() => window.scrollTo({ top: 0, behavior: "smooth" }), 0);
  };

  const openLightboxForEvent = useCallback((eventId: string) => {
    const idx = posterEvents.findIndex((e) => e.id === eventId);
    if (idx >= 0) setLightboxIndex(idx);
  }, [posterEvents]);

  const emailSchema = z.string().trim().email().max(255);

  const handleEventEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = emailSchema.safeParse(eventEmail);
    if (!parsed.success) {
      toast({ title: 'Please enter a valid email address.', variant: 'destructive' });
      return;
    }
    const { error } = await supabase
      .from('newsletter_subscribers')
      .insert({ email: parsed.data, consent: true, source: 'events' });

    if (error) {
      if (error.code === '23505') {
        toast({ title: "You're already subscribed." });
      } else {
        toast({ title: 'Subscription failed. Please try again later.', variant: 'destructive' });
        return;
      }
    } else {
      toast({ title: 'Thank you for subscribing.' });
    }
    setEventEmail('');
  };

  if (isDataLoading || !imagesLoaded) {
    return <PageLoader />;
  }

  return (
    <>
      <Seo page="/events" structuredData={[eventsJsonLd]} />

      <div data-page-hero className="relative">
        <div
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: `url(${eventsBg})` }}
        />
        <div className="absolute inset-0 hero-overlay" />
        <div className="relative z-10">
          <PageIntroduction title="Events" transparentBackground />
        </div>
      </div>

      {/* Description Section */}
      <section className="pt-section-sm md:pt-section bg-background">
        <div className="container">
          <h2 className="font-serif text-heading mb-6 pb-3 border-b border-separator text-accent">
            Minerva Events, bridging the gap between academia and industry
          </h2>
          {/* ONE PARAGRAPH, NOT A DIV INSIDE A P. The two elements carried the
              same four classes, so this rendered as a paragraph inside a
              paragraph. HTML does not allow that: the parser closes the outer
              <p> the moment it meets the <div>, which left an EMPTY paragraph
              in the document still carrying `mb-4`, and put a stray 16px of
              space above this text that nothing in the source accounted for. */}
          <p className="font-body text-body-lg text-muted-foreground mb-4 max-w-4xl">
            Minerva delivers a year-round programme designed to develop technical judgement and long-term connections. Each semester, the Society hosts flagship events with industry professionals, alongside&nbsp;company visits and internal gatherings where each team presents its work.
          </p>
          <p className="font-body text-body-lg text-muted-foreground max-w-4xl">
            Frequent alumni calls give current members direct access to a truly international network, enabling candid Q&A on academic choices, recruitment pathways, and the realities of roles across banks, asset managers, academia and economic research.
          </p>
        </div>
      </section>

      {/* Upcoming Section */}
      <section className="pt-section-sm md:pt-section bg-background">
        <div className="container">
          <h2 className="font-serif text-heading mb-6 pb-3 border-b border-separator text-accent">
            Upcoming
          </h2>

          {upcomingEvent ? (
            <UpcomingBand event={upcomingEvent} />
          ) : (
            <div className="px-6 py-16 md:py-20 text-center">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="mx-auto mb-6 h-10 w-10 text-accent"
              >
                <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
              </svg>
              <h3 className="font-serif text-2xl md:text-3xl text-accent mb-4">
                No upcoming events right now
              </h3>
              <p className="font-body text-body text-muted-foreground max-w-2xl mx-auto mb-6">
                New events are announced each semester. Browse our past events below,
                or follow along to hear about the next one first.
              </p>
              {/* Same identity as the footer newsletter form, adapted to the
                  light background: plain input joined to a serif Sign Up
                  button with the soft purple hover. */}
              <form data-clarity-mask="True" onSubmit={handleEventEmailSubmit} className="max-w-xl mx-auto text-left">
                <div className="flex w-full">
                  <input
                    aria-label="Your email address, to hear about new events"
                    type="email"
                    autoComplete="email"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    required
                    placeholder="Enter your email here"
                    value={eventEmail}
                    onChange={(e) => setEventEmail(e.target.value)}
                    className="flex-1 min-w-0 bg-background text-foreground px-3 py-2 font-body text-body border border-separator border-r-0 focus:outline-none focus:ring-2 focus:ring-accent/30 placeholder:text-muted-foreground rounded-none"
                  />
                  <button
                    type="submit"
                    className="shrink-0 bg-muted text-foreground border border-separator font-serif text-body px-6 py-2 hover:bg-[#ece9f4] transition-colors rounded-none"
                  >
                    Sign Up
                  </button>
                </div>
                <p className="font-body text-small text-muted-foreground leading-snug mt-4 text-center">
                  * By signing up you agree to receive updates from us. You can unsubscribe at any time.
                </p>
              </form>
            </div>
          )}
        </div>
      </section>

      {/* Past Events */}
      <section id="past-events" className="scroll-mt-[112px] py-section-sm md:py-section bg-background">
        <div className="container">
          <h2 className="font-serif text-heading text-accent mb-6 pb-3 border-b border-separator">
            Past events
          </h2>

          {pastEvents.length === 0 ? (
            <p className="font-body text-muted-foreground py-8">
              No past events to display.
            </p>
          ) : (
            <>
              {/* THE SAME FILTER ROW AS /archive: flat corners, the body
                  font, no labels above the fields, the search taking
                  whatever width is left. */}
              <div className="py-4 mb-4">
                <div className="flex flex-col sm:flex-row gap-3 flex-wrap">
                  <div className="flex-1 min-w-[200px] relative">
                    <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      type="text"
                      placeholder="Search by title, guest, place or description"
                      aria-label="Search past events"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-10 font-body h-10 rounded-none"
                    />
                  </div>

                  {availableTypes.length > 1 && (
                    <select
                      value={typeFilter}
                      onChange={(e) => setTypeFilter(e.target.value)}
                      aria-label="Filter past events by type"
                      className="font-body text-base md:text-sm bg-background border border-separator px-3 h-10 min-w-[200px]"
                    >
                      <option value="all">All event types</option>
                      {availableTypes.map((t) => (
                        <option key={t.value} value={t.value}>{t.label}</option>
                      ))}
                    </select>
                  )}

                  {availableYears.length > 1 && (
                    <select
                      value={yearFilter}
                      onChange={(e) => setYearFilter(e.target.value)}
                      aria-label="Filter past events by year"
                      className="font-body text-base md:text-sm bg-background border border-separator px-3 h-10 min-w-[120px]"
                    >
                      <option value="all">All years</option>
                      {availableYears.map((y) => (
                        <option key={y} value={y.toString()}>{y}</option>
                      ))}
                    </select>
                  )}

                  <ClearFilters
                    count={activeFilterCount}
                    onClear={() => { setSearchQuery(""); setTypeFilter("all"); setYearFilter("all"); }}
                  />
                </div>

                <p className="sr-only" role="status" aria-live="polite">
                  {activeFilterCount > 0
                    ? `${filteredEvents.length} ${filteredEvents.length === 1 ? "event" : "events"} shown.`
                    : ""}
                </p>
              </div>

              {filteredEvents.length === 0 ? (
                <div className="py-12 text-center">
                  <p className="font-body text-body text-muted-foreground">
                    No past event matches what you are looking for.
                  </p>
                  <button
                    type="button"
                    onClick={() => { setSearchQuery(""); setTypeFilter("all"); setYearFilter("all"); }}
                    className="mt-3 font-body text-sm text-accent underline underline-offset-4 hover:opacity-80 transition-opacity"
                  >
                    Show every past event
                  </button>
                </div>
              ) : (
              <div>
                {paginatedEvents.map((event) => (
                  <PastEventRow
                    key={event.id}
                    event={event}
                    onPosterClick={() => openLightboxForEvent(event.id)}
                  />
                ))}
              </div>
              )}

              {totalPages > 1 && filteredEvents.length > 0 && (
                <Pagination className="mt-10 overflow-x-auto">
                  <PaginationContent className="flex-wrap justify-center gap-1">
                    <PaginationItem>
                      <PaginationPrevious
                        onClick={() => currentPage > 1 && handlePageChange(currentPage - 1)}
                        className={currentPage === 1 ? 'pointer-events-none opacity-50' : 'cursor-pointer'}
                      />
                    </PaginationItem>
                    {(() => {
                      const pages: (number | 'ellipsis')[] = [];
                      if (totalPages <= 5) { for (let i = 1; i <= totalPages; i++) pages.push(i); }
                      else if (currentPage <= 3) pages.push(1, 2, 3, 4, 'ellipsis', totalPages);
                      else if (currentPage >= totalPages - 2) pages.push(1, 'ellipsis', totalPages - 3, totalPages - 2, totalPages - 1, totalPages);
                      else pages.push(1, 'ellipsis', currentPage - 1, currentPage, currentPage + 1, 'ellipsis', totalPages);
                      return pages.map((page, index) => (
                        <PaginationItem key={index}>
                          {page === 'ellipsis' ? <span className="px-3 py-2">...</span> : (
                            <PaginationLink isActive={currentPage === page} onClick={() => handlePageChange(page)} className="cursor-pointer">{page}</PaginationLink>
                          )}
                        </PaginationItem>
                      ));
                    })()}
                    <PaginationItem>
                      <PaginationNext
                        onClick={() => currentPage < totalPages && handlePageChange(currentPage + 1)}
                        className={currentPage === totalPages ? 'pointer-events-none opacity-50' : 'cursor-pointer'}
                      />
                    </PaginationItem>
                  </PaginationContent>
                </Pagination>
              )}
            </>
          )}
        </div>
      </section>

      {/* <Page> in numbers: the last section before the footer (Step 92). */}
      <NumbersSection pageKey="events" />

      {lightboxIndex !== null && posterEvents.length > 0 && (
        <PosterLightbox
          events={posterEvents}
          index={lightboxIndex}
          onClose={() => setLightboxIndex(null)}
          onIndexChange={setLightboxIndex}
        />
      )}
    </>
  );
};

/* ------------------------------ Upcoming band ------------------------------ */

function UpcomingBand({ event }: { event: UpcomingEvent }) {
  const time = event.date ? formatTime(event.date) : null;
  const state = event.registrationState ?? (event.registrationUrl ? "open" : "soon");

  const stateLabel =
    state === "open" ? "Registration open" :
    state === "closed" ? "Registration closed" :
    "Registration opens soon";

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 border border-separator">
      {/* The poster is shown WHOLE: the image keeps its natural aspect ratio
          and the card's height adapts to it, so no crop ever happens. */}
      <div className="relative bg-muted flex items-center justify-center">
        {event.photoUrl ? (
          <img
            src={event.photoUrl}
            alt={event.title}
            className="block w-full h-auto"
            loading="lazy"
          />
        ) : (
          // No photo: the association's full logo and one line about what
          // events are to Minerva, in place of a grey box saying "Event Photo".
          <EventPosterPlaceholder framed={false} className="w-full aspect-[4/3] md:min-h-[320px]" />
        )}
        {event.isFlagship && (
          <div className="absolute top-0 left-0 bg-accent text-background font-body text-xs tracking-[0.18em] uppercase px-3 py-1">
            Flagship
          </div>
        )}
      </div>

      <div className="p-6 md:p-8 flex flex-col">
        {event.date && (
          <div className="font-body text-xs tracking-[0.18em] uppercase text-muted-foreground mb-3">
            {formatLongDateUpper(event.date)}
            {time && <span> &middot; {time}</span>}
            {event.doors && <span> &middot; DOORS {event.doors}</span>}
          </div>
        )}

        <h3 className="font-serif text-2xl md:text-3xl text-accent mb-3">
          {event.title}
        </h3>

        <p className="font-body text-body text-foreground mb-2">
          <span className="font-medium">Location:</span> {publicPlace(event)}
        </p>

        {event.description && (
          <p className="font-body text-body text-muted-foreground mb-6">
            {event.description}
          </p>
        )}

        <div className="mt-auto pt-4 flex flex-col sm:flex-row sm:items-center gap-3">
          <span className="font-body text-xs tracking-[0.18em] uppercase text-muted-foreground">
            {stateLabel}
          </span>
          {state === "open" && event.registrationUrl && (
            <a
              href={event.registrationUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center font-serif uppercase tracking-wider text-sm px-5 py-2 border border-accent text-accent hover:bg-accent hover:text-background transition-colors"
            >
              {event.registrationLabel ?? "Register"}
            </a>
          )}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------ Past event row ----------------------------- */

function PastEventRow({
  event,
  onPosterClick,
}: {
  event: DbEvent;
  onPosterClick: () => void;
}) {
  const [expanded, setExpanded] = useState(false);

  const hasMeta = Boolean(event.moderator || (event.guest && event.guest.length > 0));
  const hasMore = Boolean(event.description) || hasMeta;

  return (
    <article className="flex flex-col sm:grid sm:grid-cols-[260px_1fr] gap-5 sm:gap-8 py-8 border-b border-separator">
      {/* Poster column */}
      <div className="w-full sm:max-w-none mx-auto sm:mx-0">
        {event.poster_url ? (
          <button
            type="button"
            onClick={onPosterClick}
            className="block w-full cursor-zoom-in focus:outline-none focus:ring-2 focus:ring-accent"
            aria-label={`Open poster for ${event.title}`}
          >
            {isPdf(event.poster_url) ? (
              <PdfThumbnail
                url={event.poster_url!}
                alt={`${event.title} poster`}
                className="block w-full h-auto bg-muted"
                renderWidth={400}
              />
            ) : (
              <img
                src={event.poster_url}
                alt={`${event.title} poster`}
                loading="lazy"
                className="block w-full h-auto object-contain bg-muted"
              />
            )}
          </button>
        ) : (
          // The association's mark and one line, in the box a poster would
          // fill, rather than a grey rectangle saying "No poster".
          <EventPosterPlaceholder className="w-full aspect-[3/4]" />
        )}
      </div>

      {/* Info column */}
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-body text-xs tracking-[0.12em] uppercase text-muted-foreground mb-3">
          {/* No date for an alumni call: it is internal (Step 91). */}
          {event.date && (
            <>
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                {formatLongDateUpper(event.date)}
              </span>
              <span aria-hidden="true" className="text-separator">|</span>
            </>
          )}
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
            {publicPlace(event)}
          </span>
        </div>

        <h3 className="font-serif text-xl md:text-2xl text-foreground mb-3 break-words">
          {event.title}
        </h3>

        {event.description && !expanded && (
          <p className="font-body text-body text-muted-foreground mb-3 line-clamp-4 sm:line-clamp-6 md:line-clamp-7">
            {event.description}
          </p>
        )}

        {expanded && (
          <div className="space-y-3 mb-3">
            {event.description && (
              <p className="font-body text-body text-muted-foreground whitespace-pre-line">
                {event.description}
              </p>
            )}

            {hasMeta && (
              <div className="font-body text-sm text-muted-foreground space-y-2">
                {event.moderator && (
                  <div>
                    <span className="font-medium text-foreground">Moderator:</span>{" "}
                    {event.moderator}
                  </div>
                )}
                {event.guest && event.guest.length > 0 && (
                  <div>
                    <div className="font-medium text-foreground mb-1">
                      Guest{event.guest.length > 1 ? "s" : ""}:
                    </div>
                    <ul className="list-disc list-inside space-y-0.5">
                      {event.guest.map((g, i) => (
                        <li key={i}>{g}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {hasMore && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="font-body text-sm text-accent underline underline-offset-4 hover:opacity-80 transition-opacity"
            aria-expanded={expanded}
          >
            {expanded ? "Read less" : "Read more"}
          </button>
        )}
      </div>
    </article>
  );
}

/* ------------------------------ Poster Lightbox ---------------------------- */

function PosterLightbox({
  events,
  index,
  onClose,
  onIndexChange,
}: {
  events: DbEvent[];
  index: number;
  onClose: () => void;
  onIndexChange: (i: number) => void;
}) {
  const current = events[index];

  useEffect(() => {
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = prev;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") onIndexChange((index + 1) % events.length);
      else if (e.key === "ArrowLeft") onIndexChange((index - 1 + events.length) % events.length);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, events.length, onClose, onIndexChange]);

  if (!current) return null;

  const goPrev = () => onIndexChange((index - 1 + events.length) % events.length);
  const goNext = () => onIndexChange((index + 1) % events.length);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Poster: ${current.title}`}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-foreground/80 backdrop-blur-md p-4 md:p-8"
      onClick={onClose}
    >
      {/* Close */}
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onClose(); }}
        aria-label="Close poster"
        className="absolute top-4 right-4 md:top-6 md:right-6 text-background hover:opacity-80 transition-opacity"
      >
        <X className="h-7 w-7 md:h-8 md:w-8" />
      </button>

      {/* Prev */}
      {events.length > 1 && (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); goPrev(); }}
          aria-label="Previous poster"
          className="absolute left-2 md:left-6 top-1/2 -translate-y-1/2 text-background hover:opacity-80 transition-opacity p-2"
        >
          <ChevronLeft className="h-8 w-8 md:h-10 md:w-10" />
        </button>
      )}

      {/* Poster */}
      <div
        className="relative flex flex-col items-center max-w-full max-h-full"
        onClick={(e) => e.stopPropagation()}
      >
        {isPdf(current.poster_url) ? (
          <iframe
            src={`${current.poster_url}#view=FitH`}
            title={`${current.title} poster`}
            className="block w-[90vw] h-[80vh] bg-background"
          />
        ) : (
          <img
            src={current.poster_url ?? ""}
            alt={`${current.title} poster`}
            className="block max-w-[90vw] max-h-[80vh] w-auto h-auto object-contain"
          />
        )}
        <div className="mt-4 text-center max-w-[90vw]">
          {current.date && (
            <div className="font-body text-xs tracking-[0.18em] uppercase text-background/80 mb-1">
              {formatLongDateUpper(current.date)}
            </div>
          )}
          <div className="font-serif text-base md:text-lg text-background">
            {current.title}
          </div>
        </div>
      </div>

      {/* Next */}
      {events.length > 1 && (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); goNext(); }}
          aria-label="Next poster"
          className="absolute right-2 md:right-6 top-1/2 -translate-y-1/2 text-background hover:opacity-80 transition-opacity p-2"
        >
          <ChevronRight className="h-8 w-8 md:h-10 md:w-10" />
        </button>
      )}
    </div>
  );
}

export default Events;
