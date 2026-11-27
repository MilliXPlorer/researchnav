import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CatalogPage from "./CatalogPage";
import type { ResearchRecord, UserSession } from "./types";

const fallbackRecord: ResearchRecord = {
  id: "fallback",
  title: "Literal fallback result",
  authors: "Fallback Author",
  year: 2026,
  institutionName: "Example College",
  institute: "Example Unit",
  degreeProgram: "Example Program",
  program: "Example Program",
  abstract:
    "This record must not be client-filtered during a similarity search.",
  keywords: ["literal"],
  researchStage: "Completed",
};

const authenticatedSession: UserSession = {
  email: "ada@example.test",
  role: "researcher",
  accessStatus: "active",
  isAdmin: false,
  firstName: "Ada",
  middleName: null,
  lastName: "Lovelace",
  studentEmployeeId: "2026-001",
  displayName: "Ada Lovelace",
  profilePhotoUrl: null,
};

function resource(
  id: number,
  title: string,
  querySimilarityScore: string | null = "0.987654",
) {
  const percentage =
    querySimilarityScore === null
      ? null
      : (Number(querySimilarityScore) * 100).toFixed(6);
  return {
    id,
    title,
    authors: [
      {
        author_name: "Public Author",
        author_order: 1,
        is_corresponding_author: true,
      },
    ],
    publication_year: 2026,
    institution_name: "Example College",
    institute: "Example Unit",
    degree_program: "Example Program",
    abstract: "Algorithm-scored public metadata.",
    keywords: ["algorithm"],
    research_stage: "completed",
    query_title_similarity_score: querySimilarityScore,
    query_title_similarity_percentage: percentage,
    query_content_similarity_score: "0.123456",
    query_content_similarity_percentage: "12.345600",
    query_similarity_score: querySimilarityScore,
    query_similarity_percentage: percentage,
    title_similarity_score: "0.292100",
    title_similarity_percentage: "29.210000",
    title_weight: "0.300000000000",
    title_weighted_contribution: "8.763000",
    content_similarity_score: "0.234400",
    content_similarity_percentage: "23.440000",
    content_weight: "0.700000000000",
    content_weighted_contribution: "16.408000",
    overall_similarity_score: querySimilarityScore,
    overall_similarity_percentage: percentage,
    classification: "low",
    overall_flagged: false,
    title_match_alert: false,
    adviser_review_required: false,
    flag_reason: "not_flagged",
    algorithm_version: "weighted-v1",
    analyzed_at: "2026-09-02T00:00:00.000000Z",
    score_status: "scored",
  };
}

function renderCatalog(
  initialSearch?: string,
  session?: UserSession | null,
  records: ResearchRecord[] = [fallbackRecord],
) {
  return render(
    <CatalogPage
      onSignIn={vi.fn()}
      session={session}
      navigate={vi.fn()}
      records={records}
      initialSearch={initialSearch}
    />,
  );
}

beforeEach(() => {
  window.history.replaceState({}, "", "/catalog");
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      new Response(
        JSON.stringify({
          data: [],
          links: { first: null, last: null, prev: null, next: null },
          meta: {
            current_page: 1,
            from: null,
            last_page: 1,
            links: [],
            path: "/api/repository",
            per_page: 10,
            to: null,
            total: 0,
          },
        }),
      ),
    ),
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("CatalogPage public similarity search", () => {
  it("shows a back-to-top control after scrolling", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>(() => undefined)),
    );
    const scrollTo = vi.fn();
    vi.stubGlobal("scrollTo", scrollTo);
    Object.defineProperty(window, "scrollY", {
      value: 500,
      configurable: true,
    });

    renderCatalog();
    fireEvent.scroll(window);
    fireEvent.click(screen.getByRole("button", { name: "Back to top" }));

    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "smooth" });
    Object.defineProperty(window, "scrollY", { value: 0, configurable: true });
  });

  it("keeps initial preview studies visible while the catalog request is pending", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>(() => undefined)),
    );
    render(
      <CatalogPage
        onSignIn={vi.fn()}
        session={null}
        navigate={vi.fn()}
        records={[fallbackRecord]}
        error="The public catalog is unavailable."
      />,
    );

    expect(screen.getByText(fallbackRecord.title)).toBeInTheDocument();
    expect(
      screen.queryByText("Public catalog unavailable"),
    ).not.toBeInTheDocument();
  });

  it("shows the manuscript sign-in card only to unauthenticated users", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>(() => undefined)),
    );
    const { unmount } = renderCatalog(undefined, null);

    expect(
      screen.getByRole("heading", { name: "Need the full manuscript?" }),
    ).toBeInTheDocument();
    unmount();

    const { container } = renderCatalog(undefined, authenticatedSession);

    expect(
      screen.queryByRole("heading", { name: "Need the full manuscript?" }),
    ).not.toBeInTheDocument();
    expect(container.querySelector(".catalog-layout")).toHaveClass(
      "is-authenticated",
    );
  });

  it("opens manuscript files separately after an authorized access check", async () => {
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    const createObjectURL = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:research-files");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("files", { status: 200 })),
    );
    render(
      <CatalogPage
        onSignIn={vi.fn()}
        session={authenticatedSession}
        navigate={vi.fn()}
        records={[{ ...fallbackRecord, hasDownloadableManuscript: true }]}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /view files/i }));

    await waitFor(() =>
      expect(open).toHaveBeenCalledWith(
        "blob:research-files",
        "_blank",
        "noopener,noreferrer",
      ),
    );
    expect(createObjectURL).toHaveBeenCalled();
  });

  it("keeps anonymous visitors on the catalog and shows sign-in guidance", () => {
    const onSignIn = vi.fn();
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    const fetchMock = vi.fn((input: string | URL | Request) => {
      if (String(input).startsWith("/api/repository?")) {
        return new Promise<Response>(() => undefined);
      }
      return Promise.reject(new Error("Unexpected request"));
    });
    vi.stubGlobal("fetch", fetchMock);
    render(
      <CatalogPage
        onSignIn={onSignIn}
        session={null}
        navigate={vi.fn()}
        records={[{ ...fallbackRecord, hasDownloadableManuscript: true }]}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /view files/i }));

    const dialog = screen.getByRole("dialog", { name: "Sign In Required" });
    expect(dialog).toHaveTextContent(
      "To view or download research files, please sign in to your ResearchNAV account.",
    );
    expect(open).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    fireEvent.click(within(dialog).getByRole("button", { name: "Sign In" }));
    expect(onSignIn).toHaveBeenCalledOnce();
  });

  it.each([
    [403, "Access Restricted"],
    [404, "Files Unavailable"],
    [500, "Unable to Open Files"],
  ])("shows a friendly %s file access error", async (status, heading) => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL | Request) =>
        String(input).startsWith("/api/repository?")
          ? new Promise<Response>(() => undefined)
          : new Response(null, { status }),
      ),
    );
    render(
      <CatalogPage
        onSignIn={vi.fn()}
        session={authenticatedSession}
        navigate={vi.fn()}
        records={[{ ...fallbackRecord, hasDownloadableManuscript: true }]}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /view files/i }));

    expect(
      await screen.findByRole("dialog", { name: heading }),
    ).toBeInTheDocument();
  });

  it("shows final manuscript unavailable in metadata for authenticated users without a final manuscript", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>(() => undefined)),
    );
    renderCatalog(undefined, authenticatedSession);

    fireEvent.click(screen.getByRole("button", { name: /View full metadata/ }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Author, F.")).toBeInTheDocument();
    expect(within(dialog).getByText("Fallback Author")).toBeInTheDocument();
    expect(
      within(dialog).getByText("Final manuscript unavailable"),
    ).toBeInTheDocument();
    expect(
      within(dialog).queryByText("Sign in to download"),
    ).not.toBeInTheDocument();
  });

  it("reports a failed catalog request without fabricating a total", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(null, { status: 503 })),
    );

    renderCatalog("?page=2");

    expect(
      await screen.findByRole("heading", { name: "Public catalog unavailable" }),
    ).toBeInTheDocument();
    expect(screen.queryByText(fallbackRecord.title)).not.toBeInTheDocument();
    expect(document.querySelector(".results-summary p"))
      .not.toHaveTextContent("0 studies found");
  });

  it("places the search tip directly below the filters", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>(() => undefined)),
    );
    const { container } = renderCatalog();
    const toolbar = container.querySelector(".catalog-toolbar");

    expect(toolbar?.nextElementSibling).toHaveClass("catalog-search-tip");
    expect(toolbar?.nextElementSibling).toHaveTextContent("Search tip");
  });

  it("shows year range, SDG, and institute metadata filters", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>(() => undefined)),
    );
    renderCatalog();

    expect(
      screen.getByRole("button", { name: /filter from publication year/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /filter to publication year/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "All SDGs" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /filter by institute/i }),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: /filter by institute/i }),
    );
    expect(
      within(
        screen.getByRole("listbox", { name: "Filter by institute" }),
      ).getAllByRole("option"),
    ).toHaveLength(7);
    expect(
      screen.queryByRole("textbox", { name: /author/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("textbox", { name: /keyword/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Apply" }),
    ).not.toBeInTheDocument();
  });

  it("stores an inclusive publication-year range in the catalog URL", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ data: [], links: { next: null } })),
      ),
    );
    renderCatalog();

    fireEvent.click(
      screen.getByRole("button", { name: "Filter from publication year" }),
    );
    fireEvent.click(screen.getByRole("option", { name: "2022" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Filter to publication year" }),
    );
    fireEvent.click(screen.getByRole("option", { name: "2024" }));

    expect(window.location.search).toContain("year_from=2022");
    expect(window.location.search).toContain("year_to=2024");
    expect(
      screen.queryByRole("option", { name: "2020" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("option", { name: "2026" }),
    ).not.toBeInTheDocument();
    expect(
      await screen.findByText("No studies match these filters"),
    ).toBeInTheDocument();
  });

  it("requests institute filters from the repository", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ data: [], links: { next: null } })),
    );
    vi.stubGlobal("fetch", fetchMock);
    renderCatalog();

    fireEvent.click(
      screen.getByRole("button", { name: /filter by institute/i }),
    );
    fireEvent.click(
      screen.getByRole("option", { name: "Institute of Teacher Education" }),
    );

    await waitFor(() =>
      expect(fetchMock).toHaveBeenLastCalledWith(
        expect.stringContaining("institute=Institute+of+Teacher+Education"),
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
      ),
    );
  });

  it("requests selected Sustainable Development Goal filters", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ data: [], links: { next: null } })),
    );
    vi.stubGlobal("fetch", fetchMock);
    renderCatalog();

    fireEvent.click(screen.getByRole("button", { name: "All SDGs" }));
    fireEvent.click(
      await screen.findByRole("button", { name: /Quality Education/i }),
    );
    fireEvent.click(screen.getByRole("button", { name: /Apply \(1\)/ }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenLastCalledWith(
        expect.stringContaining("sdg_ids%5B%5D=4"),
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
      ),
    );
    expect(window.location.search).toContain("sdgs=4");
  });

  it("requests an initial catalog q and preserves the backend ranking order", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            data: [
              resource(2, "Backend-ranked first", "0.100000"),
              resource(1, "Backend-ranked second", "0.900000"),
            ],
          }),
        ),
    );
    vi.stubGlobal("fetch", fetchMock);

    renderCatalog("?q=water");

    await screen.findByRole("heading", { name: "Backend-ranked first" });
    const resultTitles = screen
      .getAllByRole("heading", { level: 2 })
      .map((heading) => heading.textContent);
    expect(resultTitles).toEqual([
      "Backend-ranked first",
      "Backend-ranked second",
    ]);
    expect(
      screen.queryByText("Literal fallback result"),
    ).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/repository/similarity",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ q: "water", per_page: 10 }),
      }),
    );
  });

  it("loads the initial unfiltered page with backend paginator metadata", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          data: [resource(1, "First server page")],
          links: { first: null, last: null, prev: null, next: null },
          meta: {
            current_page: 1,
            from: 1,
            last_page: 51,
            links: [],
            path: "/api/repository",
            per_page: 10,
            to: 10,
            total: 509,
          },
        }),
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    renderCatalog();

    expect(await screen.findByText("First server page")).toBeInTheDocument();
    expect(screen.getByText("509")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Page 51" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Go to page" })).toHaveAttribute(
      "placeholder",
      "1–51",
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/repository?sort=relevance&per_page=10&page=1",
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it("requests numeric ID sorting from the backend and resets the page", async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = new URL(String(input), "http://localhost");
      const page = Number(url.searchParams.get("page") ?? 1);
      return new Response(
        JSON.stringify({
          data: [resource(9, "Server-sorted study")],
          links: { first: null, last: null, prev: null, next: null },
          meta: {
            current_page: page,
            from: page === 2 ? 11 : 1,
            last_page: 2,
            links: [],
            path: "/api/repository",
            per_page: 10,
            to: page === 2 ? 11 : 10,
            total: 11,
          },
        }),
      );
    });
    vi.stubGlobal("fetch", fetchMock);
    renderCatalog("?page=2");
    await screen.findByText("Server-sorted study");
    expect(fetchMock).toHaveBeenLastCalledWith(
      "/api/repository?sort=relevance&per_page=10&page=2",
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );

    fireEvent.change(screen.getByRole("combobox", { name: "Sort studies" }), {
      target: { value: "id_desc" },
    });

    await waitFor(() =>
      expect(fetchMock).toHaveBeenLastCalledWith(
        "/api/repository?sort=id_desc&per_page=10&page=1",
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
      ),
    );
    expect(new URLSearchParams(window.location.search).has("page")).toBe(false);
  });


  it.each(["0", "-3", "1.5", "invalid", "9007199254740992"])(
    "uses page one for invalid page value %s",
    async (invalidPage) => {
      const fetchMock = vi.fn(async () =>
        new Response(
          JSON.stringify({
            data: [resource(1, "Valid first page")],
            links: { next: null },
            meta: {
              current_page: 1,
              from: 1,
              last_page: 1,
              per_page: 10,
              to: 1,
              total: 1,
            },
          }),
        ),
      );
      vi.stubGlobal("fetch", fetchMock);
      renderCatalog(`?page=${invalidPage}`);

      await screen.findByText("Valid first page");
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/repository?sort=relevance&per_page=10&page=1",
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
      );
      expect(document.querySelector(".results-summary p"))
        .toHaveTextContent("1 study found");
    },
  );

  it("corrects an out-of-range catalog page to the last available page", async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = new URL(String(input), "http://localhost");
      const page = Number(url.searchParams.get("page") ?? 1);
      return new Response(
        JSON.stringify({
          data: page === 2 ? [resource(11, "Last available study")] : [],
          links: { next: null },
          meta: {
            current_page: page,
            from: page === 2 ? 11 : null,
            last_page: 2,
            per_page: 10,
            to: page === 2 ? 11 : null,
            total: 11,
          },
        }),
      );
    });
    vi.stubGlobal("fetch", fetchMock);
    renderCatalog("?page=99");

    await screen.findByText("Last available study");

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/repository?sort=relevance&per_page=10&page=99",
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(fetchMock).toHaveBeenLastCalledWith(
      "/api/repository?sort=relevance&per_page=10&page=2",
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(new URLSearchParams(window.location.search).get("page")).toBe("2");
    expect(document.querySelector(".results-summary p"))
      .toHaveTextContent("11 studies found");
  });

  it("continues card numbering from the current page offset", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            data: [resource(11, "Eleventh result"), resource(12, "Twelfth result")],
            links: { first: null, last: null, prev: null, next: null },
            meta: {
              current_page: 2,
              from: 11,
              last_page: 51,
              links: [],
              path: "/api/repository",
              per_page: 10,
              to: 20,
              total: 509,
            },
          }),
        ),
      ),
    );

    renderCatalog("?page=2");
    await screen.findByText("Eleventh result");

    expect(
      Array.from(
        document.querySelectorAll(".result-accession > span:first-child"),
      ).map((item) => item.textContent?.trim()),
    ).toEqual(["11", "12"]);
  });

  it("allows similarity results to be sorted by publication year", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              data: [
                {
                  ...resource(1, "More relevant older study", "0.900000"),
                  publication_year: 2020,
                },
                {
                  ...resource(2, "Less relevant newer study", "0.700000"),
                  publication_year: 2026,
                },
              ],
            }),
          ),
      ),
    );

    renderCatalog("?q=water");
    await screen.findByText("More relevant older study");
    fireEvent.change(screen.getByRole("combobox", { name: "Sort studies" }), {
      target: { value: "newest" },
    });

    await waitFor(() =>
      expect(fetch).toHaveBeenLastCalledWith(
        "/api/repository/similarity",
        expect.objectContaining({
          body: JSON.stringify({ q: "water", sort: "newest", per_page: 10 }),
        }),
      ),
    );
  });

  it("shows the full total and requests only the selected page of ten", async () => {
    const fetchMock = vi.fn(async (_path: string, init?: RequestInit) => {
      const requestedPage = JSON.parse(String(init?.body)).page ?? 1;
      return new Response(
        JSON.stringify({
          data: [resource(requestedPage, `Page ${requestedPage} result`)],
          links: { first: null, last: null, prev: null, next: null },
          meta: {
            current_page: requestedPage,
            from: (requestedPage - 1) * 10 + 1,
            last_page: 45,
            links: [],
            path: "/api/repository/similarity",
            per_page: 10,
            to: requestedPage * 10,
            total: 450,
          },
        }),
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    renderCatalog("?q=education");

    expect(await screen.findByText("450")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Page 2" }));
    await screen.findByText("Page 2 result");
    expect(fetchMock).toHaveBeenLastCalledWith(
      "/api/repository/similarity",
      expect.objectContaining({
        body: JSON.stringify({ q: "education", page: 2, per_page: 10 }),
      }),
    );
    expect(window.location.search).toContain("page=2");
  });

  it.each([20, 30])(
    "requests %i similarity results per page and resets to page one",
    async (perPage) => {
      const fetchMock = vi.fn(async () =>
        new Response(
          JSON.stringify({
            data: [resource(1, `${perPage} per page result`)],
            links: { first: null, last: null, prev: null, next: null },
            meta: {
              current_page: 1,
              from: 1,
              last_page: 2,
              links: [],
              path: "/api/repository/similarity",
              per_page: perPage,
              to: perPage,
              total: perPage + 1,
            },
          }),
        ),
      );
      vi.stubGlobal("fetch", fetchMock);

      renderCatalog("?q=education&page=2");
      await screen.findByText(`${perPage} per page result`);
      const input = screen.getByRole("textbox", {
        name: "Results per page",
      });
      fireEvent.change(input, { target: { value: String(perPage) } });
      fireEvent.keyDown(input, { key: "Enter" });

      await waitFor(() =>
        expect(fetchMock).toHaveBeenLastCalledWith(
          "/api/repository/similarity",
          expect.objectContaining({
            body: JSON.stringify({ q: "education", per_page: perPage }),
          }),
        ),
      );
      expect(new URLSearchParams(window.location.search).has("page")).toBe(false);
      expect(window.location.search).toContain(`per_page=${perPage}`);
    },
  );

  it("supports previous, next, and numbered similarity pages", async () => {
    const fetchMock = vi.fn(async (_path: string, init?: RequestInit) => {
      const requestedPage = JSON.parse(String(init?.body)).page ?? 1;
      return new Response(
        JSON.stringify({
          data: [resource(requestedPage, `Navigation page ${requestedPage}`)],
          links: { first: null, last: null, prev: null, next: null },
          meta: {
            current_page: requestedPage,
            from: requestedPage,
            last_page: 3,
            links: [],
            path: "/api/repository/similarity",
            per_page: 10,
            to: requestedPage,
            total: 3,
          },
        }),
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    renderCatalog("?q=education&page=2");
    await screen.findByText("Navigation page 2");
    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    await screen.findByText("Navigation page 1");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await screen.findByText("Navigation page 2");
    fireEvent.click(screen.getByRole("button", { name: "Page 3" }));
    await screen.findByText("Navigation page 3");
  });

  it("uses a centered accessible title-aware circular progress indicator", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>(() => undefined)),
    );

    const { container } = renderCatalog("?q=education", null, [
      {
        ...fallbackRecord,
        id: "7",
        title: "Assessment of Physical Education",
        keywords: ["education"],
      },
    ]);

    expect(
      screen.getByRole("status", { name: /Calculating similarity results/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("progressbar", {
        name: "Ranking Assessment of Physical Education",
      }),
    ).toHaveAttribute("aria-valuenow", "3");
    expect(
      screen.getByRole("heading", {
        name: "Assessment of Physical Education",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Highest similarity results will appear first."),
    ).toBeInTheDocument();
    expect(
      container.querySelector(".similarity-progress-ring"),
    ).toBeInTheDocument();
    expect(
      container.querySelector(".similarity-progress-track"),
    ).not.toBeInTheDocument();
    expect(container.querySelector("video")).not.toBeInTheDocument();
  });

  it("displays only the overall score, API classification, and alert statuses on the card", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              data: [
                {
                  ...resource(1, "Exact query score", "1.000000"),
                  manuscript_date_label: "May 2026",
                  title_similarity_score: "1.000000",
                  title_similarity_percentage: "100.000000",
                  title_weighted_contribution: "30.000000",
                  content_similarity_score: "1.000000",
                  content_similarity_percentage: "100.000000",
                  content_weighted_contribution: "70.000000",
                  classification: "high",
                  overall_flagged: true,
                  adviser_review_required: true,
                  title_match_alert: true,
                  flag_reason: "overall_and_title_match",
                },
              ],
            }),
          ),
      ),
    );

    renderCatalog("?q=exact");

    expect(await screen.findByText("Overall Similarity")).toBeInTheDocument();
    expect(screen.queryByText("Title similarity")).not.toBeInTheDocument();
    expect(screen.queryByText("Content similarity")).not.toBeInTheDocument();
    expect(screen.getByText("100.00%")).toBeInTheDocument();
    expect(screen.getByText("Classification: HIGH")).toBeInTheDocument();
    expect(screen.getByText("Adviser review required")).toBeInTheDocument();
    expect(
      screen.getByText("Near-exact title match alert"),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /View full metadata/ }));
    const dialog = screen.getByRole("dialog");
    expect(
      within(dialog).getByRole("img", {
        name: "Overall similarity: 100.00%, classification HIGH",
      }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole("img", {
        name: "Title similarity: 100.00%, classification HIGH",
      }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole("img", {
        name: "Content similarity: 100.00%, classification HIGH",
      }),
    ).toBeInTheDocument();
    const metadataLabels = Array.from(
      dialog.querySelectorAll(".metadata-grid > div > dt"),
      (label) => label.textContent,
    );
    expect(metadataLabels.indexOf("Similarity overview")).toBeGreaterThan(
      metadataLabels.indexOf("Final binding date"),
    );
    expect(metadataLabels).toEqual([
      "Year",
      "Institute",
      "Researchers",
      "Final binding date",
      "Similarity overview",
    ]);
    expect(within(dialog).queryByText("Title Weight")).not.toBeInTheDocument();
    expect(
      within(dialog).queryByText("Content Weight"),
    ).not.toBeInTheDocument();
    expect(
      within(dialog).queryByText("Title contribution to overall"),
    ).not.toBeInTheDocument();
    expect(
      within(dialog).queryByText("Content contribution to overall"),
    ).not.toBeInTheDocument();
    expect(within(dialog).queryByText("Calculation")).not.toBeInTheDocument();
  });

  it("shows a content-only match as zero title with the content score as overall", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              data: [
                {
                  ...resource(1, "Content-only result", "0.456000"),
                  title_similarity_score: "0.000000",
                  title_similarity_percentage: "0.000000",
                  content_similarity_score: "0.456000",
                  content_similarity_percentage: "45.600000",
                  overall_similarity_score: "0.456000",
                  overall_similarity_percentage: "45.600000",
                },
              ],
            }),
          ),
      ),
    );

    renderCatalog("?q=content");

    expect(await screen.findByText("Content-only result")).toBeInTheDocument();
    expect(screen.getByText("45.60%")).toBeInTheDocument();
  });

  it("preserves the backend order and does not client-filter zero-scoring results", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              data: [
                resource(1, "Shares terms with the query", "0.512300"),
                resource(2, "Shares nothing with the query", "0.000000"),
                resource(3, "Has a tiny nonzero match", "0.000001"),
              ],
            }),
          ),
      ),
    );

    renderCatalog("?q=water");

    expect(
      await screen.findByText("Shares terms with the query"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Shares nothing with the query"),
    ).toBeInTheDocument();
    expect(screen.getByText("Has a tiny nonzero match")).toBeInTheDocument();
    expect(screen.getAllByText("0.00%")).toHaveLength(2);
    expect(
      screen.getAllByRole("button", { name: /View full metadata/ }),
    ).toHaveLength(3);
  });

  it("keeps an API-returned zero score visible rather than inventing an empty state", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              data: [resource(1, "Shares nothing with the query", "0.000000")],
            }),
          ),
      ),
    );

    renderCatalog("?q=quantum");

    expect(
      await screen.findByRole("heading", {
        name: "Shares nothing with the query",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("0.00%")).toBeInTheDocument();
  });

  it("does not calculate a score until search is submitted", async () => {
    const fetchMock = vi.fn(() => new Promise<Response>(() => undefined));
    vi.stubGlobal("fetch", fetchMock);
    renderCatalog();

    fireEvent.change(screen.getByLabelText("Search the repository"), {
      target: { value: "typed but not submitted" },
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(await screen.findByText("Search to calculate")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /View full metadata/ }));
    expect(
      within(screen.getByRole("dialog")).getByText("Search to calculate"),
    ).toBeInTheDocument();
  });

  it("shows unavailable rather than a fabricated percentage for missing and failed scores", async () => {
    const missingScoreFetch = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            data: [
              {
                ...resource(1, "Missing score", null),
                overall_similarity_score: undefined,
                overall_similarity_percentage: undefined,
              },
            ],
          }),
        ),
    );
    vi.stubGlobal("fetch", missingScoreFetch);

    const { unmount } = renderCatalog("?q=missing");
    expect(await screen.findByText("Overall Similarity")).toBeInTheDocument();
    expect(
      screen.getByText("Overall similarity unavailable", { exact: false }),
    ).toBeInTheDocument();
    unmount();

    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ error: "SERVICE_UNAVAILABLE" }), {
            status: 503,
          }),
      ),
    );
    renderCatalog("?q=failed");

    expect(
      await screen.findByRole("heading", {
        name: "Similarity search unavailable",
      }),
    ).toBeInTheDocument();
    expect(screen.queryByText("0.00%")).not.toBeInTheDocument();
  });

  it("ignores an older request when a newer submitted query wins the race", async () => {
    const pending = new Map<string, (response: Response) => void>();
    const fetchMock = vi.fn(
      (_path: string, init?: RequestInit) =>
        new Promise<Response>((resolve) => {
          const q = JSON.parse(String(init?.body)).q as string;
          pending.set(q, resolve);
        }),
    );
    vi.stubGlobal("fetch", fetchMock);
    renderCatalog();

    const input = screen.getByLabelText("Search the repository");
    fireEvent.change(input, { target: { value: "older" } });
    fireEvent.submit(screen.getByRole("search"));
    await waitFor(() => expect(pending.has("older")).toBe(true));

    fireEvent.change(input, { target: { value: "newer" } });
    fireEvent.submit(screen.getByRole("search"));
    await waitFor(() => expect(pending.has("newer")).toBe(true));

    await act(async () => {
      pending.get("newer")?.(
        new Response(JSON.stringify({ data: [resource(2, "Newer result")] })),
      );
    });
    expect(await screen.findByText("Newer result")).toBeInTheDocument();

    await act(async () => {
      pending.get("older")?.(
        new Response(JSON.stringify({ data: [resource(1, "Older result")] })),
      );
    });
    expect(screen.queryByText("Older result")).not.toBeInTheDocument();
  });
});
