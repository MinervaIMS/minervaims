import { useState, useEffect, useMemo, useRef } from "react";
import { Seo } from '@/components/shared/Seo';
import { reportListSchema } from '@/lib/seo/structured-data';
import { ClearFilters } from "@/components/shared/ClearFilters";
import { useNavigate, useSearchParams } from "react-router-dom";
import { PageIntroduction, PageLoader } from "@/components/shared";
import { supabase } from "@/integrations/supabase/client";
import { Division, Fund, divisionLabels, fundLabels, activeFunds, closedFunds } from "@/lib/types";
import { ArchiveFilesList } from "@/components/shared/ArchiveFilesList";
import { Input } from "@/components/ui/input";
import { Search, X } from "lucide-react";
import { useImagePreload } from "@/hooks/useImagePreload";
import { HERO_OVERLAY_URL } from "@/lib/hero-overlay";
import archiveBgAsset from "@/assets/mims-archive.webp.asset.json";
import { heroImage } from "@/lib/asset-image";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { NumbersSection } from '@/components/numbers/NumbersSection';
import { sameAuthor } from '@/lib/reports-public';

interface ArchiveFile {
  id: string;
  title: string;
  description: string | null;
  file_url: string;
  date: string;
  division: string;
  fund: string | null;
  /** The report's permanent address (Step 93). */
  slug?: string | null;
  /** As written on the report: [{ name, role, ... }]. */
  authors?: unknown;
}

/** The printed names of a report's authors. */
const authorNames = (authors: unknown): string[] =>
  Array.isArray(authors)
    ? authors.map((a) => (a && typeof a === "object" ? String((a as { name?: unknown }).name ?? "") : "")).filter((n) => n.trim())
    : [];

const ITEMS_PER_PAGE = 15;

const Archive = () => {
  const archiveBg = heroImage(archiveBgAsset.url);
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const [files, setFiles] = useState<ArchiveFile[]>([]);
  const [isDataLoading, setIsDataLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [highlightedFileId, setHighlightedFileId] = useState<string | null>(null);
  const hasScrolledToFile = useRef(false);
    // The dark wash over the hero is a SECOND downloaded image, not a gradient
  // (see lib/hero-overlay.ts). Preloading it with the photograph is what stops
  // the page opening on the bright, unshaded picture and darkening a moment
  // later. Both `.hero-overlay` and `.page-intro-overlay` use this same asset.
  const imagesLoaded = useImagePreload([archiveBg, HERO_OVERLAY_URL]);


  // Read fileId from URL params (for direct linking from carousels)
  const fileIdFromUrl = searchParams.get("fileId");

  // Read division filter from URL params, default to 'all'
  const divisionFromUrl = searchParams.get("division");
  const divisionFilter: Division | "all" =
    divisionFromUrl && divisionLabels[divisionFromUrl as Division] ? (divisionFromUrl as Division) : "all";

  // Read fund filter from URL params
  const fundFromUrl = searchParams.get("fund");
  const fundFilter: Fund | "all" = fundFromUrl && fundLabels[fundFromUrl as Fund] ? (fundFromUrl as Fund) : "all";

  // Read year filter from URL params
  const yearFromUrl = searchParams.get("year");
  const yearFilter: string = yearFromUrl || "all";

  // One author's reports (Step 105): where a report's page sends a reader
  // who presses the name of an author with no profile on the website.
  const authorFilter = (searchParams.get("author") || "").trim();
  const clearAuthor = () => {
    const newParams = new URLSearchParams(searchParams);
    newParams.delete("author");
    setSearchParams(newParams);
  };

  const setDivisionFilter = (division: Division | "all") => {
    const newParams = new URLSearchParams(searchParams);
    if (division === "all") {
      newParams.delete("division");
      newParams.delete("fund");
    } else {
      newParams.set("division", division);
      if (division !== "portfolio") {
        newParams.delete("fund");
      }
    }
    // Clear fileId when changing filters
    newParams.delete("fileId");
    setSearchParams(newParams);
  };

  const setFundFilter = (fund: Fund | "all") => {
    const newParams = new URLSearchParams(searchParams);
    if (fund === "all") {
      newParams.delete("fund");
    } else {
      newParams.set("fund", fund);
    }
    // Clear fileId when changing filters
    newParams.delete("fileId");
    setSearchParams(newParams);
  };

  const setYearFilter = (year: string) => {
    const newParams = new URLSearchParams(searchParams);
    if (year === "all") {
      newParams.delete("year");
    } else {
      newParams.set("year", year);
    }
    // Clear fileId when changing filters
    newParams.delete("fileId");
    setSearchParams(newParams);
  };

  useEffect(() => {
    fetchFiles();
  }, []);

  // Reset to page 1 when filters change (but not when fileId changes)
  useEffect(() => {
    if (!fileIdFromUrl) {
      setCurrentPage(1);
    }
  }, [divisionFilter, fundFilter, yearFilter, searchQuery, authorFilter]);

  const fetchFiles = async () => {
    try {
      // PUBLISHED, AND NOT DELETED. The row-level policy already says this
      // for a signed-out visitor, but a signed-in staff member ALSO matches
      // the staff read policy, and the two are OR-ed - so a Head browsing the
      // public archive was shown drafts and blocked reports as though they
      // were live, and could not tell the difference. The public pages now
      // state the filter themselves, so /archive shows the same thing to
      // everybody regardless of who is signed in.
      const { data, error } = await supabase
        .from("archive_files")
        .select("*")
        .eq("status", "published")
        .is("deleted_at", null)
        .order("date", { ascending: false });

      if (error) throw error;
      setFiles(data || []);
    } catch (error) {
      console.error("Error fetching files:", error);
    } finally {
      setIsDataLoading(false);
    }
  };

  // Extract unique years from files
  const availableYears = useMemo(() => {
    const years = new Set<number>();
    files.forEach((file) => {
      const year = new Date(file.date).getFullYear();
      years.add(year);
    });
    return Array.from(years).sort((a, b) => b - a);
  }, [files]);

  const filteredFiles = useMemo(() => {
    return files.filter((file) => {
      // Division filter
      if (divisionFilter !== "all" && file.division !== divisionFilter) return false;
      // Fund filter. Arriving straight from a fund page (?fund=… with no
      // division) must still narrow to that fund, so the filter applies
      // whenever a fund is selected rather than only inside Portfolio
      // Management.
      if (fundFilter !== "all" && file.fund !== fundFilter) return false;
      // Year filter
      if (yearFilter !== "all") {
        const fileYear = new Date(file.date).getFullYear().toString();
        if (fileYear !== yearFilter) return false;
      }
      // Author filter: the same author as the database decides it.
      if (authorFilter && !authorNames(file.authors).some((n) => sameAuthor(n, authorFilter))) return false;
      // Search filter
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchesTitle = file.title.toLowerCase().includes(query);
        const matchesDescription = file.description?.toLowerCase().includes(query) || false;
        if (!matchesTitle && !matchesDescription) return false;
      }
      return true;
    });
  }, [files, divisionFilter, fundFilter, yearFilter, searchQuery, authorFilter]);

  // ===================================================================
  // THE RESEARCH, ALSO AS DATA.
  // -------------------------------------------------------------------
  // The archive is the association's most substantial public asset and
  // the page most likely to answer a real question. As a list of Report
  // nodes each document carries its title, its publication date, its
  // abstract and the fact that it is free to read, attributed to the
  // association as both author and publisher, which is what lets a search
  // engine surface an individual report and an assistant cite one rather
  // than describe the archive in general.
  //
  // Capped, and taken from the FULL set rather than the current filter,
  // for the same reasons as the events page.
  // ===================================================================
  const reportsJsonLd = useMemo(() => reportListSchema(
    files.slice(0, 40).map((f) => ({
      id: f.id,
      title: f.title,
      date: f.date,
      description: f.description,
      url: f.file_url,
      division: f.division,
    })),
    'Research published by Minerva Investment Management Society',
  ), [files]);

  // Handle direct file linking - find the page containing the file and scroll to it
  useEffect(() => {
    if (fileIdFromUrl && files.length > 0 && !hasScrolledToFile.current) {
      // Find the file in the unfiltered list
      const fileIndex = files.findIndex((f) => f.id === fileIdFromUrl);
      // OLD LINKS KEEP WORKING (Step 93). "/archive?fileId=<id>" was the
      // only way to point at one report; every report now has its own
      // page, so such a link goes straight there. (The static /archive
      // page does the same before the app has even loaded.)
      const slug = fileIndex !== -1 ? files[fileIndex].slug : null;
      if (slug) {
        hasScrolledToFile.current = true;
        navigate(`/archive/${slug}`, { replace: true });
        return;
      }
      if (fileIndex !== -1) {
        // Calculate which page the file is on
        const targetPage = Math.floor(fileIndex / ITEMS_PER_PAGE) + 1;
        setCurrentPage(targetPage);
        setHighlightedFileId(fileIdFromUrl);
        hasScrolledToFile.current = true;

        // Scroll to the file after a short delay to allow rendering
        setTimeout(() => {
          const element = document.getElementById(`file-${fileIdFromUrl}`);
          if (element) {
            element.scrollIntoView({ behavior: "smooth", block: "center" });
          }
          // Remove highlight after 3 seconds
          setTimeout(() => {
            setHighlightedFileId(null);
          }, 3000);
        }, 300);
      }
    }
  }, [fileIdFromUrl, files]);

  // Pagination calculations
  const totalPages = Math.ceil(filteredFiles.length / ITEMS_PER_PAGE);
  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
  const paginatedFiles = filteredFiles.slice(startIndex, startIndex + ITEMS_PER_PAGE);

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Generate page numbers to display
  const getPageNumbers = () => {
    const pages: (number | "ellipsis")[] = [];
    if (totalPages <= 5) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      if (currentPage <= 3) {
        pages.push(1, 2, 3, 4, "ellipsis", totalPages);
      } else if (currentPage >= totalPages - 2) {
        pages.push(1, "ellipsis", totalPages - 3, totalPages - 2, totalPages - 1, totalPages);
      } else {
        pages.push(1, "ellipsis", currentPage - 1, currentPage, currentPage + 1, "ellipsis", totalPages);
      }
    }
    return pages;
  };

  if (isDataLoading || !imagesLoaded) {
    return <PageLoader />;
  }

  return (
    <>
      <Seo page="/archive" structuredData={[reportsJsonLd]} />
      {/* Hero section with background image */}
      <div data-page-hero className="relative">
        <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: `url(${archiveBg})` }} />
        <div className="absolute inset-0 hero-overlay" />
        <div className="relative z-10">
          <PageIntroduction title="Archive" transparentBackground />
        </div>
      </div>

      {/* Content section */}
      <div className="bg-background">
        <div className="container py-section-sm md:py-section">
          <h2 className="font-serif text-heading mb-6 pb-3 border-b border-separator text-accent">
            Browse all research reports and publications
          </h2>
          {/* Filters bar (scrolls with the page; not sticky). */}
          <div className="py-4 mb-4">
            {/* Filters follow the standard filter format: flat corners, body
                font, no labels above the fields. */}
            <div className="flex flex-col sm:flex-row gap-3 flex-wrap">
              {/* Search */}
              <div className="flex-1 min-w-[200px] relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  type="text"
                  placeholder="Search by title or description"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10 font-body h-10 rounded-none"
                />
              </div>

              {/* Division filter */}
              <select
                value={divisionFilter}
                onChange={(e) => setDivisionFilter(e.target.value as Division | "all")}
                aria-label="Division"
                className="font-body bg-background border border-separator px-3 h-10 min-w-[200px]"
              >
                <option value="all">All Divisions</option>
                {Object.entries(divisionLabels).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>

              {/* Year filter */}
              <select
                value={yearFilter}
                onChange={(e) => setYearFilter(e.target.value)}
                aria-label="Year"
                className="font-body bg-background border border-separator px-3 h-10 min-w-[120px]"
              >
                <option value="all">All Years</option>
                {availableYears.map((year) => (
                  <option key={year} value={year.toString()}>
                    {year}
                  </option>
                ))}
              </select>

              {(divisionFilter === "portfolio" || fundFilter !== "all") && (
                <div>
                  <select
                    value={fundFilter}
                    onChange={(e) => setFundFilter(e.target.value as Fund | "all")}
                    aria-label="Fund"
                    className="font-body bg-background border border-separator px-3 h-10 min-w-[280px]"
                  >
                    <option value="all">All Funds</option>
                    <optgroup label="Active Funds">
                      {activeFunds.map((fund) => (
                        <option key={fund} value={fund}>
                          {fundLabels[fund]}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Closed Funds">
                      {closedFunds.map((fund) => (
                        <option key={fund} value={fund}>
                          {fundLabels[fund]}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </div>
              )}

              {/* One press back to the whole archive: the filters live in the
                  URL, so this also restores a clean, shareable address. */}
              <ClearFilters
                count={
                  (divisionFilter !== "all" ? 1 : 0) +
                  (fundFilter !== "all" ? 1 : 0) +
                  (yearFilter !== "all" ? 1 : 0) +
                  (authorFilter ? 1 : 0) +
                  (searchQuery.trim() ? 1 : 0)
                }
                onClear={() => {
                  setSearchQuery("");
                  setSearchParams({}, { replace: true });
                }}
              />
            </div>
          </div>

          {/* The author the archive is narrowed to, with one press back. */}
          {authorFilter && (
            <div className="mb-4 flex flex-wrap items-center gap-2 font-body text-small">
              <span className="text-muted-foreground">Reports by</span>
              <span className="inline-flex items-center gap-1 border border-separator bg-muted/40 pl-3 pr-1 py-1 text-foreground">
                {authorFilter}
                <button
                  type="button"
                  onClick={clearAuthor}
                  className="inline-flex h-7 w-7 items-center justify-center text-muted-foreground hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label={`Show every author, not only ${authorFilter}`}
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </span>
            </div>
          )}

          {/* Results count */}
          <p className="font-body text-small text-muted-foreground mb-6">
            Showing {filteredFiles.length > 0 ? startIndex + 1 : 0}-
            {Math.min(startIndex + ITEMS_PER_PAGE, filteredFiles.length)} of {filteredFiles.length}{" "}
            {filteredFiles.length === 1 ? "report" : "reports"}
          </p>

          {/* Files list */}
          <ArchiveFilesList
            files={paginatedFiles}
            showDivision={divisionFilter === "all"}
            highlightedFileId={highlightedFileId}
          />

          {/* Pagination */}
          {totalPages > 1 && (
            <Pagination className="mt-8">
              <PaginationContent>
                <PaginationItem>
                  <PaginationPrevious
                    onClick={() => currentPage > 1 && handlePageChange(currentPage - 1)}
                    className={currentPage === 1 ? "pointer-events-none opacity-50" : "cursor-pointer"}
                  />
                </PaginationItem>

                {getPageNumbers().map((page, index) => (
                  <PaginationItem key={index}>
                    {page === "ellipsis" ? (
                      <span className="px-3 py-2">...</span>
                    ) : (
                      <PaginationLink
                        isActive={currentPage === page}
                        onClick={() => handlePageChange(page)}
                        className="cursor-pointer"
                      >
                        {page}
                      </PaginationLink>
                    )}
                  </PaginationItem>
                ))}

                <PaginationItem>
                  <PaginationNext
                    onClick={() => currentPage < totalPages && handlePageChange(currentPage + 1)}
                    className={currentPage === totalPages ? "pointer-events-none opacity-50" : "cursor-pointer"}
                  />
                </PaginationItem>
              </PaginationContent>
            </Pagination>
          )}
        </div>
      </div>

      {/* <Page> in numbers: the last section before the footer (Step 92). */}
      <NumbersSection pageKey="archive" />
    </>
  );
};

export default Archive;
