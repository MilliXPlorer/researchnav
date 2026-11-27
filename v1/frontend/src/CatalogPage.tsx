import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  ChevronDown,
  Download,
  FileText,
  Filter,
  LockKeyhole,
} from "lucide-react";
import {
  Button,
  EmptyState,
  Logo,
  Pagination,
  ResultsPerPage,
  SearchBox,
  SimilarityBadge,
  SimilarityRing,
} from "./components";
import {
  searchPublicResearch,
  searchPublicResearchBySimilarity,
  type LaravelPaginationMeta,
} from "./api";
import ProfileDialog, { ProfileAvatar } from "./ProfileDialog";
import { instituteNames } from "./data";
import { classificationLabel, formatSimilarityPercentage } from "./similarity";
import type { SimilarityClassification } from "./similarity";
import type { ResearchRecord, UserSession } from "./types";
import { processingProgress } from "./processingProgress";
import { useDialogFocus } from "./useDialogFocus";
import { SdgBadges } from "./SdgMetadata";
import SdgPickerModal from "./SdgPickerModal";
import ProtectedFileAccess from "./ProtectedFileAccess";
import SelectMenu from "./SelectMenu";
import { philippineYear } from "./dateTime";

type SimilaritySearchResponse =
  | {
      key: string;
      request: number;
      status: "success";
      records: ResearchRecord[];
      meta: LaravelPaginationMeta;
    }
  | {
      key: string;
      request: number;
      status: "error";
      message: string;
    };

function catalogYearOptions(
  emptyLabel: string,
  bound: "from" | "to",
  otherValue: string,
) {
  const currentYear = philippineYear();
  const other = Number(otherValue);
  const hasOther = otherValue !== "" && Number.isInteger(other);
  return [
    { value: "", label: emptyLabel },
    ...Array.from({ length: 9 }, (_, index) => currentYear - index)
      .filter(
        (year) =>
          !hasOther || (bound === "from" ? year <= other : year >= other),
      )
      .map((year) => ({ value: String(year), label: String(year) })),
  ];
}

export default function CatalogPage({
  onSignIn,
  session,
  onSessionChange,
  onLogout,
  navigate,
  records,
  initialSearch,
}: {
  onSignIn: () => void;
  session?: UserSession | null;
  onSessionChange?: (session: UserSession) => void;
  onLogout?: () => Promise<void> | void;
  navigate: (path: string) => void;
  records: ResearchRecord[];
  loading?: boolean;
  error?: string | null;
  initialSearch?: string;
}) {
  const [searchParams, setSearchParams] = useState(
    () =>
      new URLSearchParams(
        initialSearch ??
          (typeof window === "undefined" ? "" : window.location.search),
      ),
  );
  const updateParam = useCallback((name: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value === "all" || !value) next.delete(name);
    else next.set(name, value);
    if (name === "year_from" || name === "year_to") next.delete("year");
    if (name !== "page") next.delete("page");
    setSearchParams(next);
    window.history.replaceState(
      {},
      "",
      `/catalog${next.size ? `?${next.toString()}` : ""}`,
    );
  }, [searchParams]);

  const [query, setQuery] = useState(searchParams.get("q") ?? "");
  const [selectedRecord, setSelectedRecord] = useState<ResearchRecord | null>(
    null,
  );
  const [profileOpen, setProfileOpen] = useState(false);
  const [sdgPickerOpen, setSdgPickerOpen] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const exactYear = searchParams.get("year") ?? "";
  const yearFrom = searchParams.get("year_from") ?? exactYear;
  const yearTo = searchParams.get("year_to") ?? exactYear;
  const institute = searchParams.get("institute") ?? "all";
  const sdgFilter = searchParams.get("sdgs") ?? "";
  const sdgIds = useMemo(
    () =>
      sdgFilter
        .split(",")
        .map(Number)
        .filter((id) => id >= 1 && id <= 17),
    [sdgFilter],
  );
  const positiveInteger = (value: string | null, fallback: number) => {
    const parsed = Number(value);
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
  };
  const page = positiveInteger(searchParams.get("page"), 1);
  const perPage = Math.min(
    100,
    positiveInteger(searchParams.get("per_page"), 10),
  );
  const requestedSort = searchParams.get("sort");
  const similaritySort =
    requestedSort === "newest" || requestedSort === "oldest"
      ? requestedSort
      : "relevance";
  const sort =
    !(searchParams.get("q") ?? "").trim() &&
    (requestedSort === "id_asc" || requestedSort === "id_desc")
      ? requestedSort
      : similaritySort;
  const serverFilterKey = JSON.stringify({
    yearFrom,
    yearTo,
    institute,
    sdgIds,
    sort,
    page,
    perPage,
  });
  const [serverFiltered, setServerFiltered] = useState<{
    key: string;
    status: "ready" | "error";
    records: ResearchRecord[];
    meta: LaravelPaginationMeta;
  } | null>(null);
  const serverFilterState =
    serverFiltered?.key === serverFilterKey ? serverFiltered : null;
  const activeQuery = (searchParams.get("q") ?? "").trim();
  const hasActiveSimilarityQuery = activeQuery.length > 0;
  const hasServerFilters =
    Boolean(yearFrom || yearTo || sdgIds.length) || institute !== "all";
  // Derived, so the effect never has to write a loading flag.
  const serverFiltersLoading =
    !hasActiveSimilarityQuery && serverFilterState === null;
  const serverFiltersFailed =
    !hasActiveSimilarityQuery &&
    serverFilterState?.status === "error";

  useEffect(() => {
    const update = () => setShowBackToTop(window.scrollY > 360);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  useEffect(() => {
    if (hasActiveSimilarityQuery) return;

    let active = true;
    const controller = new AbortController();

    searchPublicResearch(
      {
        institute: institute === "all" ? undefined : institute,
        sdgIds,
        yearFrom: yearFrom || undefined,
        yearTo: yearTo || undefined,
        sort,
        page,
        perPage,
      },
      globalThis.fetch,
      controller.signal,
    )
      .then((filteredResponse) => {
        if (active) {
          const resolvedPage = Math.max(
            1,
            Math.min(filteredResponse.meta.current_page, filteredResponse.meta.last_page),
          );
          if (resolvedPage !== page) {
            updateParam("page", String(resolvedPage));
            return;
          }
          setServerFiltered({
            key: serverFilterKey,
            status: "ready",
            records: filteredResponse.data,
            meta: filteredResponse.meta,
          });
        }
      })
      .catch(() => {
        if (active)
          setServerFiltered({
            key: serverFilterKey,
            status: "error",
            records: [],
            meta: {
              current_page: page,
              from: null,
              last_page: 1,
              links: [],
              path: "/api/repository",
              per_page: perPage,
              to: null,
              total: 0,
            },
          });
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [
    hasActiveSimilarityQuery,
    institute,
    page,
    perPage,
    sdgIds,
    serverFilterKey,
    sort,
    updateParam,
    yearFrom,
    yearTo,
  ]);

  const [similarityRequest, setSimilarityRequest] = useState(0);
  const [similarityResponse, setSimilarityResponse] =
    useState<SimilaritySearchResponse | null>(null);
  const [similarityProgress, setSimilarityProgress] = useState<{
    key: string;
    value: number;
  } | null>(null);
  const similarityKey = JSON.stringify({
    activeQuery,
    page,
    yearFrom,
    yearTo,
    institute,
    sdgIds,
    sort,
    request: similarityRequest,
    perPage,
  });
  const isCurrentSimilarityResponse =
    similarityResponse?.key === similarityKey &&
    similarityResponse.request === similarityRequest;
  const similarityLoading =
    hasActiveSimilarityQuery && !isCurrentSimilarityResponse;
  const similarityRecords =
    isCurrentSimilarityResponse && similarityResponse.status === "success"
      ? similarityResponse.records
      : null;
  const similarityError =
    isCurrentSimilarityResponse && similarityResponse.status === "error"
      ? similarityResponse.message
      : null;

  useEffect(() => {
    if (!hasActiveSimilarityQuery) return;

    let active = true;
    const controller = new AbortController();
    const startedAt = Date.now();
    const progressTimer = window.setInterval(() => {
      setSimilarityProgress({
        key: similarityKey,
        value: processingProgress(Date.now() - startedAt),
      });
    }, 1_000);

    searchPublicResearchBySimilarity(
      {
        q: activeQuery,
        page,
        yearFrom: yearFrom || undefined,
        yearTo: yearTo || undefined,
        institute: institute === "all" ? undefined : institute,
        sdgIds,
        sort: similaritySort,
        perPage,
      },
      globalThis.fetch,
      controller.signal,
    )
      .then((response) => {
        if (active) {
          const resolvedPage = Math.max(
            1,
            Math.min(response.meta.current_page, response.meta.last_page),
          );
          if (resolvedPage !== page) {
            updateParam("page", String(resolvedPage));
            return;
          }
          setSimilarityProgress({ key: similarityKey, value: 100 });
          setSimilarityResponse({
            key: similarityKey,
            request: similarityRequest,
            status: "success",
            records: response.data,
            meta: response.meta,
          });
        }
      })
      .catch(() => {
        if (active) {
          if (import.meta.env.DEV && import.meta.env.MODE !== "test") {
            console.debug("[ResearchNAV][catalog-search] failed", {
              query: activeQuery,
            });
          }
          setSimilarityResponse({
            key: similarityKey,
            request: similarityRequest,
            status: "error",
            message: "Similarity results are unavailable for this search.",
          });
        }
      });

    return () => {
      active = false;
      window.clearInterval(progressTimer);
      controller.abort();
    };
  }, [
    activeQuery,
    hasActiveSimilarityQuery,
    institute,
    page,
    perPage,
    sdgIds,
    similarityRequest,
    similarityKey,
    similaritySort,
    updateParam,
    yearFrom,
    yearTo,
  ]);
  const visibleSimilarityProgress =
    similarityProgress?.key === similarityKey
      ? similarityProgress.value
      : processingProgress(0);
  const loadingTitleCandidates = useMemo(() => {
    const queryTerms = activeQuery
      .toLocaleLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((term) => term.length >= 2);
    const matching = records.filter((record) => {
      const searchable = [
        record.title,
        record.abstract,
        record.authors,
        ...record.keywords,
      ]
        .join(" ")
        .toLocaleLowerCase();
      return queryTerms.some((term) => searchable.includes(term));
    });
    return (matching.length > 0 ? matching : records).slice(0, 20);
  }, [activeQuery, records]);
  const loadingTitle =
    loadingTitleCandidates[
      Math.min(
        loadingTitleCandidates.length - 1,
        Math.floor(
          (visibleSimilarityProgress / 100) * loadingTitleCandidates.length,
        ),
      )
    ]?.title ?? "Preparing ranked results";

  const canPreviewInitialRecords =
    !hasActiveSimilarityQuery &&
    !hasServerFilters &&
    page === 1 &&
    sort === "relevance" &&
    perPage === 10 &&
    serverFilterState === null &&
    records.length > 0;

  const results = useMemo(() => {
    return hasActiveSimilarityQuery
      ? (similarityRecords ?? [])
      : serverFilterState?.status === "ready"
        ? serverFilterState.records
        : canPreviewInitialRecords
          ? records.slice(0, perPage)
          : [];
  }, [
    records,
    similarityRecords,
    hasActiveSimilarityQuery,
    serverFilterState,
    canPreviewInitialRecords,
    perPage,
  ]);

  const resultTotal = hasActiveSimilarityQuery
    ? isCurrentSimilarityResponse && similarityResponse.status === "success"
      ? similarityResponse.meta.total
      : null
    : serverFilterState?.status === "ready"
      ? serverFilterState.meta.total
      : null;


  const submitSearch = () => {
    const submittedQuery = query.trim();
    if (import.meta.env.DEV && import.meta.env.MODE !== "test") {
      console.debug("[ResearchNAV][catalog-search] submitted", {
        query: submittedQuery,
        yearFrom: yearFrom || null,
        yearTo: yearTo || null,
        institute: institute === "all" ? null : institute,
      });
    }
    setSimilarityResponse(null);
    if (submittedQuery) setSimilarityRequest((request) => request + 1);
    updateParam("q", submittedQuery);
  };

  return (
    <div className="catalog-page">
      <header className="catalog-header">
        <button className="back-link" onClick={() => navigate("/")}>
          <ArrowLeft /> Back
        </button>
        <Logo />
        {session ? (
          <button
            className="public-profile-trigger catalog-profile-trigger"
            onClick={() => setProfileOpen(true)}
            aria-label={`Open profile for ${session.displayName}`}
          >
            <ProfileAvatar session={session} />
            <span>
              <strong>{session.displayName}</strong>
              <small>{session.email}</small>
            </span>
          </button>
        ) : (
          <Button variant="secondary" onClick={onSignIn}>
            Sign in
          </Button>
        )}
      </header>
      <main className="catalog-main">
        <div className="catalog-title-row">
          <div>
            <p className="eyebrow">Public research catalog</p>
            <h1>Explore the archive</h1>
            <p>
              Search complete metadata and abstract previews from Tangub City
              Global College.
            </p>
          </div>
          <span className="catalog-seal">
            <FileText /> Open metadata
          </span>
        </div>
        <SearchBox
          value={query}
          onChange={setQuery}
          onSubmit={submitSearch}
          submitIcon="search"
        />
        <div className="catalog-toolbar">
          <div className="filter-label">
            <Filter /> Refine results
          </div>
          <label className="catalog-year-filter">
            From year
            <SelectMenu
              label="Filter from publication year"
              value={yearFrom}
              onChange={(value) => updateParam("year_from", value)}
              options={catalogYearOptions("Any year", "from", yearTo)}
            />
          </label>
          <label className="catalog-year-filter">
            To year
            <SelectMenu
              label="Filter to publication year"
              value={yearTo}
              onChange={(value) => updateParam("year_to", value)}
              options={catalogYearOptions("Any year", "to", yearFrom)}
            />
          </label>
          <div className="catalog-sdg-filter-trigger">
            <span>
              SDG<span className="sr-only">Filter by SDG</span>
            </span>
            <button type="button" onClick={() => setSdgPickerOpen(true)}>
              {sdgIds.length > 0 ? `${sdgIds.length} selected` : "All SDGs"}
              <ChevronDown />
            </button>
          </div>
          <label>
            Institute<span className="sr-only">Filter by institute</span>
            <SelectMenu
              label="Filter by institute"
              value={institute}
              onChange={(value) => updateParam("institute", value)}
              options={[
                { value: "all", label: "All institutes" },
                ...instituteNames.map((value) => ({ value, label: value })),
              ]}
            />
          </label>
          <ResultsPerPage
            value={perPage}
            onChange={(value) => updateParam("per_page", String(value))}
          />
        </div>
        <aside className="aside-note catalog-search-tip">
          <strong>Search tip</strong>
          <p>
            Use quotation marks around a phrase to find closely matching
            research titles.
          </p>
        </aside>
        <div className="results-summary">
          <p>
            <strong>
              {resultTotal === null
                ? similarityLoading || serverFiltersLoading
                  ? "…"
                  : "—"
                : resultTotal.toLocaleString()}
            </strong>{" "}
            {resultTotal === 1 ? "study" : "studies"} found
          </p>
          <label className="sort-control">
            <ArrowUpDown aria-hidden="true" />
            <span className="sr-only">Sort studies</span>
            <select
              value={sort}
              onChange={(event) => updateParam("sort", event.target.value)}
            >
              <option value="relevance">Sort: Relevance</option>
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              {!hasActiveSimilarityQuery && (
                <>
                  <option value="id_asc">ID: Ascending</option>
                  <option value="id_desc">ID: Descending</option>
                </>
              )}
            </select>
          </label>
        </div>
        <div className={`catalog-layout${session ? " is-authenticated" : ""}`}>
          <section
            className="result-list"
            aria-label="Research results"
            aria-busy={similarityLoading || serverFiltersLoading}
          >
            {hasActiveSimilarityQuery && similarityLoading ? (
              <div
                className="similarity-loading"
                role="status"
                aria-label="Calculating similarity results"
              >
                <div
                  className="similarity-progress-ring"
                  role="progressbar"
                  aria-label={`Ranking ${loadingTitle}`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={visibleSimilarityProgress}
                  style={
                    {
                      "--progress": visibleSimilarityProgress,
                    } as React.CSSProperties
                  }
                >
                  <span>{visibleSimilarityProgress}%</span>
                </div>
                <div className="similarity-loading-copy">
                  <span className="similarity-loading-label">
                    Ranking research matches
                  </span>
                  <h3 title={loadingTitle}>{loadingTitle}</h3>
                  <p>Highest similarity results will appear first.</p>
                </div>
              </div>
            ) : hasActiveSimilarityQuery && similarityError ? (
              <div role="alert">
                <EmptyState
                  title="Similarity search unavailable"
                  message={similarityError}
                />
              </div>
            ) : serverFiltersLoading && !canPreviewInitialRecords ? (
              <EmptyState
                title={hasServerFilters ? "Applying filters" : "Loading public catalog"}
                message="Matching authors, keywords, and years in the repository…"
              />
            ) : serverFiltersFailed ? (
              <div role="alert">
                <EmptyState
                  title={hasServerFilters ? "Filtered search unavailable" : "Public catalog unavailable"}
                  message="The repository could not apply these filters. Adjust or clear them and try again."
                />
              </div>
            ) : !hasActiveSimilarityQuery &&
              serverFilterState?.meta.total === 0 &&
              !hasServerFilters ? (
              <EmptyState
                title="No public catalog records are available"
                message="The repository did not return any public records."
              />
            ) : results.length === 0 ? (
              hasActiveSimilarityQuery ? (
                <EmptyState
                  title="No studies share terms with this search"
                  message="Nothing in the catalog matched these words. Try different or broader keywords."
                />
              ) : (
                <EmptyState
                  title="No studies match these filters"
                  message="Try a broader keyword or clear one of your filters."
                />
              )
            ) : (
              results.map((record, index) => (
                <article className="result-card" key={record.id}>
                  <div className="result-accession">
                    <span>
                      {((hasActiveSimilarityQuery
                        ? similarityResponse?.status === "success"
                          ? similarityResponse.meta.from
                          : null
                        : serverFilterState?.meta.from) ?? 1) + index}
                    </span>
                  </div>
                  <h2>{record.title}</h2>
                  <p className="result-authors">
                    {record.authors} · {record.year} · {record.program}
                  </p>
                  <p className="result-abstract">{record.abstract}</p>
                  {(record.sdgs?.length ?? 0) > 0 && (
                    <SdgBadges sdgs={record.sdgs ?? []} limit={4} />
                  )}
                  {hasActiveSimilarityQuery ? (
                    <OverallSimilarityScore record={record} />
                  ) : (
                    <p className="result-similarity-score is-unavailable">
                      <span>Similarity</span>
                      <strong>Search to calculate</strong>
                    </p>
                  )}
                  <div className="keyword-list">
                    {record.keywords.map((keyword) => (
                      <span key={keyword}>{keyword}</span>
                    ))}
                  </div>
                  <div className="result-actions">
                    <button
                      className="result-metadata-action"
                      onClick={() => setSelectedRecord(record)}
                    >
                      View full metadata <ArrowRight />
                    </button>
                    {record.hasDownloadableManuscript ? (
                      <ProtectedFileAccess
                        researchDocumentId={record.id}
                        authenticated={Boolean(session)}
                        onSignIn={onSignIn}
                      >
                        {session ? <Download /> : <LockKeyhole />} View files
                      </ProtectedFileAccess>
                    ) : session ? (
                      <span className="download-gate is-unavailable">
                        <FileText /> Final manuscript unavailable
                      </span>
                    ) : (
                      <span className="download-gate is-unavailable">
                        <FileText /> Final manuscript unavailable
                      </span>
                    )}
                  </div>
                </article>
              ))
            )}
            {hasActiveSimilarityQuery &&
              isCurrentSimilarityResponse &&
              similarityResponse.status === "success" &&
              similarityResponse.meta.last_page > 1 && (
                <Pagination
                  meta={similarityResponse.meta}
                  noun="studies"
                  showGoToPage
                  onPage={(nextPage) => {
                    updateParam("page", String(nextPage));
                  }}
                />
              )}
            {!hasActiveSimilarityQuery && serverFilterState?.status === "ready" && (
              <Pagination
                meta={serverFilterState.meta}
                noun="studies"
                showGoToPage
                onPage={(nextPage) => updateParam("page", String(nextPage))}
              />
            )}
          </section>
          {!session && (
            <aside className="catalog-aside">
              <div className="aside-card">
                <Download />
                <h3>Need the full manuscript?</h3>
                <p>
                  Downloads are available to verified students, faculty, and
                  research personnel.
                </p>
                <Button variant="secondary" onClick={onSignIn}>
                  Continue with Google
                </Button>
              </div>
            </aside>
          )}
        </div>
      </main>
      {selectedRecord && (
        <MetadataDialog
          record={selectedRecord}
          hasActiveSimilarityQuery={hasActiveSimilarityQuery}
          onClose={() => setSelectedRecord(null)}
          onSignIn={onSignIn}
          authenticated={Boolean(session)}
        />
      )}
      {sdgPickerOpen && (
        <SdgPickerModal
          onClose={() => setSdgPickerOpen(false)}
          onApply={(ids) => {
            setSdgPickerOpen(false);
            updateParam("sdgs", ids.join(","));
          }}
        />
      )}
      {session && profileOpen && onSessionChange && (
        <ProfileDialog
          session={session}
          onSessionChange={onSessionChange}
          onClose={() => setProfileOpen(false)}
          onLogout={onLogout}
        />
      )}
      {showBackToTop && (
        <button
          type="button"
          className="catalog-scroll-top"
          aria-label="Back to top"
          title="Back to top"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        >
          <ArrowUp aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

function MetadataDialog({
  record,
  hasActiveSimilarityQuery,
  onClose,
  onSignIn,
  authenticated,
}: {
  record: ResearchRecord;
  hasActiveSimilarityQuery: boolean;
  onClose: () => void;
  onSignIn: () => void;
  authenticated: boolean;
}) {
  const [dialogRef, handleDialogKeyDown] = useDialogFocus<HTMLElement>(onClose);
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <section
        className="metadata-dialog"
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="metadata-title"
        onKeyDown={handleDialogKeyDown}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button
          className="metadata-close"
          onClick={onClose}
          aria-label="Close metadata"
        >
          ×
        </button>
        <h2 id="metadata-title">{record.title}</h2>
        <p className="metadata-authors">
          {apaAuthors(record.authorNames ?? [record.authors])}
        </p>
        <dl className="metadata-grid">
          <div>
            <dt>Year</dt>
            <dd>{record.year}</dd>
          </div>
          <div>
            <dt>Institute</dt>
            <dd>{record.institute}</dd>
          </div>
          <div>
            <dt>Researchers</dt>
            <dd>{(record.authorNames ?? [record.authors]).join(", ")}</dd>
          </div>
          {!hasActiveSimilarityQuery && (
            <div>
              <dt>Similarity score</dt>
              <dd className="metadata-similarity-score is-unavailable">
                Search to calculate
              </dd>
            </div>
          )}
          {record.manuscriptDate && (
            <div>
              <dt>Final binding date</dt>
              <dd>{record.manuscriptDate}</dd>
            </div>
          )}
          {hasActiveSimilarityQuery && <SimilarityOverview record={record} />}
        </dl>
        <div className="metadata-abstract">
          <h3>Abstract</h3>
          <p>{record.abstract}</p>
        </div>
        {(record.sdgs?.length ?? 0) > 0 && (
          <SdgBadges sdgs={record.sdgs ?? []} />
        )}
        <div className="keyword-list">
          {record.keywords.map((keyword) => (
            <span key={keyword}>{keyword}</span>
          ))}
        </div>
        <div className="metadata-actions">
          <Button variant="secondary" onClick={onClose}>
            Return to results
          </Button>
          {record.hasDownloadableManuscript ? (
            <ProtectedFileAccess
              researchDocumentId={record.id}
              authenticated={authenticated}
              onSignIn={onSignIn}
            >
              {authenticated ? <Download /> : <LockKeyhole />} View files
            </ProtectedFileAccess>
          ) : (
            <span className="download-gate is-unavailable">
              <FileText /> Final manuscript unavailable
            </span>
          )}
        </div>
      </section>
    </div>
  );
}

function apaAuthors(authors: string[]): string {
  const formatted = authors.map((author) => {
    const parts = author.trim().split(/\s+/).filter(Boolean);
    // A long flattened row cannot be separated reliably without changing data.
    if (parts.length < 2 || parts.length > 5) return author;
    const surname = parts.at(-1) ?? "";
    const initials = parts
      .slice(0, -1)
      .map(
        (part) =>
          `${part
            .replace(/[^\p{L}]/gu, "")
            .charAt(0)
            .toUpperCase()}.`,
      )
      .filter((part) => part !== ".")
      .join(" ");
    return `${surname}, ${initials}`;
  });

  if (formatted.length < 2) return formatted[0] ?? "";
  if (formatted.length === 2) return `${formatted[0]}, & ${formatted[1]}`;
  return `${formatted.slice(0, -1).join(", ")}, & ${formatted.at(-1)}`;
}

function SimilarityOverview({ record }: { record: ResearchRecord }) {
  const title = formatSimilarityPercentage(record.titleSimilarityPercentage);
  const content = formatSimilarityPercentage(
    record.contentSimilarityPercentage,
  );
  const overall = formatSimilarityPercentage(
    record.overallSimilarityPercentage,
  );
  const contentUnavailable =
    record.scoreStatus === "content_unavailable" || !content;
  const scores = [
    ["Overall", overall, record.classification, "Overall similarity"],
    ["Title", title, similarityClassification(title), "Title similarity"],
    [
      "Content",
      contentUnavailable ? null : content,
      similarityClassification(content),
      "Content similarity",
    ],
  ] as const;

  return (
    <div className="metadata-similarity-overview">
      <dt>Similarity overview</dt>
      <dd className="metadata-similarity-rings">
        {scores.map(([label, value, classification, accessibleLabel]) => (
          <figure key={label}>
            {value ? (
              <SimilarityRing
                percentage={value}
                classification={classification}
                label={accessibleLabel}
                size="large"
              />
            ) : (
              <span className="metadata-score-unavailable">Unavailable</span>
            )}
            <figcaption>{label}</figcaption>
          </figure>
        ))}
      </dd>
    </div>
  );
}

function similarityClassification(
  percentage: string | null,
): SimilarityClassification | null {
  if (!percentage) return null;

  const score = Number.parseFloat(percentage);
  if (!Number.isFinite(score)) return null;
  if (score >= 70) return "high";
  if (score >= 40) return "moderate";
  return "low";
}

function OverallSimilarityScore({ record }: { record: ResearchRecord }) {
  const value = formatSimilarityPercentage(record.overallSimilarityPercentage);
  const classification = classificationLabel(record.classification);

  return (
    <p className={`result-similarity-score${value ? "" : " is-unavailable"}`}>
      <span>Overall Similarity</span>
      <strong>{value ?? "Overall similarity unavailable"}</strong>
      {record.classification && (
        <SimilarityBadge classification={record.classification} />
      )}
      {record.adviserReviewRequired && (
        <span className="similarity-alert">Adviser review required</span>
      )}
      {record.titleMatchAlert && (
        <span className="similarity-alert">Near-exact title match alert</span>
      )}
      {!classification && <span>Classification unavailable</span>}
    </p>
  );
}
