import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  getSystemStatus,
  getOfficeRepositoryDetail,
  getRoleDashboard,
  getNotificationUnreadCount,
  getInternalResearch,
  getCoordinatorProgramOverview,
  archiveInternalResearch,
  checkContentUploadSimilarity,
  checkTitleQuerySimilarity,
  createFeedback,
  createPdfAnnotation,
  deleteAdminUser,
  deleteNotification,
  deleteOwnProfilePhoto,
  getOwnProfile,
  listNotifications,
  listAdminAuditLogs,
  listAdminCoordinators,
  listAdminUsers,
  listUserLogs,
  listFeedback,
  listPdfAnnotations,
  listMonitoringLogs,
  listCoordinatorReportStudies,
  listAdviserPendingReviews,
  listInstructorAssignedSubmissions,
  listResearchProgressUpdates,
  listPersistedSimilarityResults,
  listPublicResearch,
  listResearchRevisions,
  listResearchAuthors,
  listResearchFiles,
  listReviewAssignments,
  listTitleValidations,
  listSectionMembers,
  listSectionDocumentMembers,
  addSectionMembers,
  addSectionDocumentMember,
  deleteSectionProject,
  removeSectionMember,
  removeSectionDocumentMember,
  listInstructorStudents,
  markNotificationRead,
  normalizeNextPath,
  requestResearchSupport,
  runTitleSimilarityCheck,
  searchEligibleSupportAccounts,
  searchPublicResearch,
  searchArchivedRoleRepository,
  searchPublicResearchBySimilarity,
  resubmitResearchRevision,
  returnMethodologyForClarification,
  replaceResearchAuthors,
  replaceReviewAssignments,
  researchFileDownloadUrl,
  saveStatisticianChecklist,
  signOffMethodology,
  submitInternalResearch,
  toResearchRecord,
  transitionInternalResearch,
  listComplianceQueue,
  decideCompliance,
  getInstitutionalReport,
  listOfficeUsers,
  listOfficeAuthorAccounts,
  listOfficeRepository,
  listRepositoryCatalog,
  updateOfficeUserAccess,
  updateOfficeRepository,
  deleteOfficeRepository,
  restoreOfficeRepository,
  updateOwnProfile,
  updateInternalResearch,
  updateAdminUser,
  updateFeedbackStatus,
  updateTitleValidation,
  uploadResearchFile,
  uploadOwnProfilePhoto,
} from "./api";
import type { OfficeRepositoryDetailResource, RoleDashboard } from "./api";

const profileSession = {
  email: "ada@example.test",
  role: "researcher" as const,
  accessStatus: "active" as const,
  isAdmin: false,
  firstName: "Ada",
  middleName: null,
  lastName: "Lovelace",
  studentEmployeeId: "2026-001",
  displayName: "Ada Lovelace",
  profilePhotoUrl: "/api/profile/photo/version",
};

describe("coordinator reporting contracts", () => {
  it("loads the authenticated coordinator overview without institute input", async () => {
    const data = { schema_version: 1, institute: { name: "Institute of Computer Studies" } };
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ data }))) as unknown as typeof fetch;

    await expect(getCoordinatorProgramOverview(fetchMock)).resolves.toEqual(data);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/coordinator/program-overview",
      expect.objectContaining({ credentials: "include" }),
    );
  });

  it("requests only workflow status, program, and pagination for coordinator studies", async () => {
    const response = { data: [], links: {}, meta: { current_page: 1, from: null, last_page: 1, path: "", per_page: 10, to: null, total: 0 } };
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(response))) as unknown as typeof fetch;

    await listCoordinatorReportStudies({ status: "approved", program: "Computer Science", page: 2, per_page: 10 }, fetchMock);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/coordinator/reports/studies?status=approved&program=Computer+Science&page=2&per_page=10",
      expect.objectContaining({ credentials: "include" }),
    );
  });
});

const resource = (id: number, authorName: string, authorOrder = 1) => ({
  id,
  title: `PUBLIC STUDY ${id}`,
  authors: [
    {
      author_name: "Second Author",
      author_order: 2,
      is_corresponding_author: false,
    },
    {
      author_name: authorName,
      author_order: authorOrder,
      is_corresponding_author: true,
    },
  ],
  publication_year: 2026,
  institution_name: "Example College",
  institute: "Example Unit",
  degree_program: "Example Program",
  sdgs: [
    {
      id: 4,
      code: "SDG 4",
      title: "Quality Education",
      short_title: "Quality Education",
      color_hex: "#C5192D",
    },
  ],
  abstract: "Public abstract.",
  keywords: ["public"],
  research_stage: "completed",
  fasttext_support_score: "0.812345",
});

afterEach(() => vi.unstubAllGlobals());

describe("review queues and progress updates API", () => {
  it("uses the server stage filter for each mutually exclusive review queue", async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      void input;
      return Promise.resolve(new Response(JSON.stringify({ data: [] })));
    });

    await listAdviserPendingReviews("title_proposal", fetchMock);
    await listAdviserPendingReviews("manuscript", fetchMock);
    await listInstructorAssignedSubmissions("title_proposal", fetchMock);
    await listInstructorAssignedSubmissions("manuscript", fetchMock);

    expect(fetchMock.mock.calls.map(([path]) => path)).toEqual([
      "/api/adviser/pending-reviews?stage=title_proposal",
      "/api/adviser/pending-reviews?stage=manuscript",
      "/api/instructor/submissions?stage=title_proposal",
      "/api/instructor/submissions?stage=manuscript",
    ]);
  });

  it("loads server-grouped research progress updates", async () => {
    const folders = [
      {
        research_document_id: 7,
        title: "Assigned folder",
        research_stage: "ongoing",
        progress_updates: [],
      },
    ];
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      void input;
      return Promise.resolve(
        new Response(JSON.stringify({ data: folders, schema_version: 1 })),
      );
    });

    await expect(listResearchProgressUpdates(fetchMock)).resolves.toEqual(
      folders,
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/monitoring/progress-updates",
      expect.objectContaining({ credentials: "include" }),
    );
  });
});

describe("public repository API", () => {
  it("uses exact Laravel author fields and sorts by author_order", () => {
    const record = toResearchRecord(resource(1, "First Author"));
    expect(record.authors).toBe("First Author, Second Author");
    expect(record.fastTextSupportScore).toBe("0.812345");
    expect(record.sdgs).toEqual([
      expect.objectContaining({ id: 4, code: "SDG 4" }),
    ]);
    expect(record).not.toHaveProperty("sourceFilename");
  });

  it("accumulates Laravel pages and normalizes an absolute next URL", async () => {
    const fetchMock = vi.fn(async (path: string) => {
      if (path === "/api/repository?per_page=1000") {
        return new Response(
          JSON.stringify({
            data: [resource(1, "First Author")],
            links: { next: "https://api.example.test/api/repository?page=2" },
          }),
        );
      }
      return new Response(
        JSON.stringify({
          data: [resource(2, "Third Author")],
          links: { next: null },
        }),
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(listPublicResearch()).resolves.toMatchObject([
      { id: "1", authors: "First Author, Second Author" },
      { id: "2", authors: "Third Author, Second Author" },
    ]);
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "/api/repository?page=2",
      expect.anything(),
    );
  });

  it("returns an empty repository response without manufacturing records", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ data: [], links: { next: null } })),
      ),
    );
    await expect(listPublicResearch()).resolves.toEqual([]);
  });

  it("sends author, keyword, and year filtering to the repository endpoint", async () => {
    let requestedUrl = "";
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      requestedUrl = String(input);
      return new Response(
        JSON.stringify({
          data: [resource(1, "Dela Cruz")],
          links: { next: null },
        }),
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      searchPublicResearch({
        author: "Dela Cruz",
        keywords: "inventory",
        sdgIds: [4, 13],
        year: 2024,
      }),
    ).resolves.toMatchObject({ data: [{ id: "1" }] });

    const requested = new URL(requestedUrl, "http://researchnav.local");
    expect(requested.pathname).toBe("/api/repository");
    expect(requested.searchParams.get("author")).toBe("Dela Cruz");
    expect(requested.searchParams.get("keywords")).toBe("inventory");
    expect(requested.searchParams.has("category")).toBe(false);
    expect(requested.searchParams.getAll("sdg_ids[]")).toEqual(["4", "13"]);
    expect(requested.searchParams.get("year")).toBe("2024");
  });

  it("omits blank filters instead of sending empty query parameters", async () => {
    let requestedUrl = "";
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      requestedUrl = String(input);
      return new Response(JSON.stringify({ data: [], links: { next: null } }));
    });
    vi.stubGlobal("fetch", fetchMock);

    await searchPublicResearch({ author: "   ", keywords: "", q: "  " });

    const requested = new URL(requestedUrl, "http://researchnav.local");
    expect(requested.searchParams.has("author")).toBe(false);
    expect(requested.searchParams.has("keywords")).toBe(false);
    expect(requested.searchParams.has("q")).toBe(false);
    expect(requested.searchParams.get("per_page")).toBe("50");
  });

  it("loads the role repository from the archived-only endpoint", async () => {
    let requestedUrl = "";
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      requestedUrl = String(input);
      return new Response(
        JSON.stringify({
          data: [resource(1, "Archived Author")],
          links: { first: null, last: null, prev: null, next: null },
          meta: {
            current_page: 1,
            from: 1,
            last_page: 1,
            path: "/api/archived-repository",
            per_page: 25,
            to: 1,
            total: 1,
          },
          filters: { years: [2026, 2025, 2021] },
        }),
      );
    });

    await expect(
      searchArchivedRoleRepository(
        { q: "archive", year: 2026, perPage: 25 },
        fetchMock,
      ),
    ).resolves.toMatchObject({
      data: [{ id: "1", authors: "Archived Author, Second Author" }],
      meta: { total: 1 },
      years: [2026, 2025, 2021],
    });
    const requested = new URL(requestedUrl, "http://researchnav.local");
    expect(requested.pathname).toBe("/api/archived-repository");
    expect(requested.searchParams.get("q")).toBe("archive");
    expect(requested.searchParams.get("year")).toBe("2026");
  });

  it("posts the submitted query to the public similarity endpoint", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            data: [
              {
                ...resource(1, "First Author"),
                query_title_similarity_score: "0.700000",
                query_title_similarity_percentage: "70.000000",
                query_content_similarity_score: "0.823456",
                query_content_similarity_percentage: "82.345600",
                query_similarity_score: "0.823456",
                query_similarity_percentage: "82.345600",
                title_similarity_score: "0.292100",
                title_similarity_percentage: "29.210000",
                title_weight: "0.300000000000",
                title_weighted_contribution: "8.763000",
                content_similarity_score: "0.234400",
                content_similarity_percentage: "23.440000",
                content_weight: "0.700000000000",
                content_weighted_contribution: "16.408000",
                overall_similarity_score: "0.251700",
                overall_similarity_percentage: "25.170000",
                classification: "low",
                overall_flagged: false,
                title_match_alert: false,
                adviser_review_required: false,
                flag_reason: "not_flagged",
                algorithm_version: "weighted-v1",
                analyzed_at: "2026-09-02T00:00:00.000000Z",
                score_status: "scored",
              },
            ],
            links: { first: null, last: null, prev: null, next: null },
            meta: {
              current_page: 2,
              from: 11,
              last_page: 45,
              links: [],
              path: "/api/repository/similarity",
              per_page: 10,
              to: 20,
              total: 450,
            },
          }),
        ),
    );

    await expect(
      searchPublicResearchBySimilarity(
        { q: "climate adaptation", page: 2, yearFrom: 2020, sdgIds: [4] },
        fetchMock,
      ),
    ).resolves.toMatchObject({
      data: [
        {
          id: "1",
          queryTitleSimilarityScore: "0.700000",
          queryContentSimilarityScore: "0.823456",
          querySimilarityScore: "0.823456",
          overallSimilarityPercentage: "25.170000",
          titleWeight: "0.300000000000",
          contentWeightedContribution: "16.408000",
          classification: "low",
        },
      ],
      meta: { current_page: 2, total: 450 },
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/repository/similarity",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          q: "climate adaptation",
          page: 2,
          year_from: 2020,
          sdg_ids: [4],
        }),
        credentials: "include",
      }),
    );
  });

  it("rejects pagination links outside the API boundary", () => {
    expect(() =>
      normalizeNextPath("https://example.test/private/file"),
    ).toThrow("INVALID_PAGINATION_LINK");
  });
});

describe("notification API", () => {
  const notification = {
    id: "f2bc7d6b-28d5-4ebc-8ac3-6d5e7c0b2fc0",
    type: "App\\Notifications\\ResearchActivityNotification",
    event: "RESEARCH_SUBMITTED",
    title: "Research activity",
    message: "Research was submitted for review.",
    action_url: "/research/42",
    research_document_id: 42,
    read_at: null,
    created_at: "2026-08-10T12:00:00.000000Z",
  };

  it("lists Laravel NotificationResource records without manufacturing alerts", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({ data: [notification], links: { next: null } }),
          ),
      ),
    );

    await expect(listNotifications()).resolves.toEqual([notification]);
  });

  it("fetches only the authenticated unread count and forwards cancellation", async () => {
    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify({ unread_count: 3 })),
    );
    vi.stubGlobal("fetch", fetchMock);
    const controller = new AbortController();
    await expect(getNotificationUnreadCount(controller.signal)).resolves.toBe(
      3,
    );
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      "/api/notifications/unread-count",
      expect.objectContaining({
        credentials: "include",
        signal: controller.signal,
      }),
    );
  });

  it("preserves notification pagination and cancels the remaining pages", async () => {
    const controller = new AbortController();
    const second = { ...notification, id: "second" };
    const fetchMock = vi.fn(
      async (input: unknown) =>
        new Response(
          JSON.stringify({
            data: [String(input).includes("page=2") ? second : notification],
            links: {
              next: String(input).includes("page=2")
                ? null
                : "/api/notifications?page=2",
            },
          }),
        ),
    );
    vi.stubGlobal("fetch", fetchMock);
    await expect(listNotifications(controller.signal)).resolves.toEqual([
      notification,
      second,
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenLastCalledWith(
      "/api/notifications?page=2",
      expect.objectContaining({ signal: controller.signal }),
    );

    fetchMock.mockClear();
    fetchMock.mockImplementation(async () => {
      controller.abort();
      return new Response(
        JSON.stringify({
          data: [notification],
          links: { next: "/api/notifications?page=2" },
        }),
      );
    });
    await expect(listNotifications(controller.signal)).rejects.toMatchObject({
      name: "AbortError",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("marks the UUID notification through its Laravel read endpoint", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            data: {
              ...notification,
              read_at: "2026-08-10T12:01:00.000000Z",
            },
          }),
        ),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(markNotificationRead(notification.id)).resolves.toMatchObject({
      id: notification.id,
      read_at: "2026-08-10T12:01:00.000000Z",
    });
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/notifications/${notification.id}/read`,
      expect.objectContaining({ method: "PATCH" }),
    );
  });

  it("deletes the UUID notification through its scoped Laravel endpoint", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(deleteNotification(notification.id)).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/notifications/${notification.id}`,
      expect.objectContaining({ method: "DELETE" }),
    );
  });
});

describe("administrator API", () => {
  it("preserves HTTP status, server code, and validation fields in ApiError", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            error: "VALIDATION_FAILED",
            errors: { email: ["Invalid email."] },
          }),
          { status: 422 },
        ),
    );
    await expect(listAdminCoordinators(fetchMock)).rejects.toMatchObject({
      name: "ApiError",
      message: "VALIDATION_FAILED",
      status: 422,
      code: "VALIDATION_FAILED",
      fields: { email: ["Invalid email."] },
    } satisfies Partial<ApiError>);
  });

  it("uses exact administrator paths, Laravel query names, and resource envelopes", async () => {
    const response = {
      data: [],
      links: { first: null, last: null, prev: null, next: null },
      meta: {
        current_page: 2,
        from: null,
        last_page: 2,
        links: [],
        path: "/api/admin/users",
        per_page: 25,
        to: null,
        total: 0,
      },
    };
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const path = String(input);
      if (path === "/api/admin/coordinators")
        return new Response(JSON.stringify({ users: [] }));
      if (path === "/api/admin/system-status")
        return new Response(JSON.stringify({ data: { schema_version: 1 } }));
      return new Response(JSON.stringify(response));
    });
    await expect(listAdminCoordinators(fetchMock)).resolves.toEqual([]);
    await expect(
      listAdminUsers(
        {
          search: "Ada Lovelace",
          role: "adviser",
          access_status: "active",
          page: 2,
          per_page: 25,
        },
        fetchMock,
      ),
    ).resolves.toEqual(response);
    await expect(
      listAdminAuditLogs(
        { action: "ADMIN_USER_UPDATED", page: 2, per_page: 25 },
        fetchMock,
      ),
    ).resolves.toEqual(response);
    await expect(
      updateAdminUser(
        "uuid/with space",
        { role: "adviser", access_status: "active" },
        fetchMock,
      ),
    ).resolves.toEqual([]);
    await expect(
      deleteAdminUser("uuid/with space", fetchMock),
    ).resolves.toBeUndefined();
    await expect(getSystemStatus(fetchMock)).resolves.toEqual({
      schema_version: 1,
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/admin/users?search=Ada+Lovelace&role=adviser&access_status=active&page=2&per_page=25",
      expect.anything(),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/admin/audit-logs?action=ADMIN_USER_UPDATED&page=2&per_page=25",
      expect.anything(),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/admin/users/uuid%2Fwith%20space",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ role: "adviser", access_status: "active" }),
      }),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/admin/users/uuid%2Fwith%20space",
      expect.objectContaining({ method: "DELETE" }),
    );
  });
});

describe("office repository API", () => {
  it("requests the all bucket and retains its global summary", async () => {
    const response = {
      data: [],
      links: { first: null, last: null, prev: null, next: null },
      meta: {
        current_page: 1,
        from: null,
        last_page: 1,
        links: [],
        path: "/api/office/repository",
        per_page: 10,
        to: null,
        total: 0,
      },
      summary: { all: 9, ongoing: 6, archived: 3, recycle: 2 },
    };
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(response)));

    await expect(
      listOfficeRepository({ bucket: "all", per_page: 10 }, fetchMock),
    ).resolves.toEqual(response);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/office/repository?bucket=all&per_page=10",
      expect.anything(),
    );
  });

  it("leaves the recycle bucket in its server-defined removal order", async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL) => {
      void _input;
      return new Response(JSON.stringify({ data: [], links: {}, meta: {} }));
    });

    await listOfficeRepository(
      { bucket: "recycle", sort: "updated_at", direction: "desc" },
      fetchMock,
    );

    expect(fetchMock.mock.calls[0][0]).toBe(
      "/api/office/repository?bucket=recycle",
    );
  });

  it("uses only the shared office routes and unwraps safe resource envelopes", async () => {
    const detail: OfficeRepositoryDetailResource = {
      id: 12,
      submission_reference: null,
      title: "Safe record",
      publication_year: 2026,
      institute: "Institute of Computer Studies",
      research_stage: "ongoing",
      submission_status: "approved",
      archive_status: "not_archived",
      visibility: "private",
      updated_at: null,
      deleted_at: null,
      can_edit: true,
      can_delete: true,
      can_restore: false,
      abstract: null,
      keywords: null,
      degree_program: null,
      manuscript_date_label: null,
      sdgs: [],
      authors: [
        {
          id: 4,
          user_id: "author-4",
          author_name: "Ada Researcher",
          author_order: 1,
          is_corresponding_author: true,
          account: {
            id: "author-4",
            name: "Ada Researcher",
            email: "ada@example.test",
            is_available: true,
          },
        },
      ],
      submitted_at: null,
      approved_at: null,
      archived_at: null,
      files: [],
    };
    const page = {
      data: [detail],
      links: { first: null, last: null, prev: null, next: null },
      meta: {
        current_page: 2,
        from: 26,
        last_page: 2,
        links: [],
        path: "/api/office/repository",
        per_page: 25,
        to: 26,
        total: 26,
      },
      summary: { all: 26, ongoing: 20, archived: 6, recycle: 2 },
    };
    const fetchMock = vi.fn(
      async (path: RequestInfo | URL, _init?: RequestInit) => {
        void _init;
        return new Response(
          JSON.stringify(
            String(path).includes("?bucket") ? page : { data: detail },
          ),
        );
      },
    );

    await expect(
      listOfficeRepository(
        {
          bucket: "archived",
          search: " coastal study ",
          institute: "ICS",
          publication_year: 2026,
          sort: "title",
          direction: "asc",
          page: 2,
          per_page: 25,
        },
        fetchMock,
      ),
    ).resolves.toEqual(page);
    await expect(getOfficeRepositoryDetail("12/3", fetchMock)).resolves.toEqual(
      detail,
    );
    await expect(
      updateOfficeRepository(
        12,
        {
          expected_updated_at: "2026-10-01T08:00:00.000Z",
          title: "Updated",
          sdg_ids: [4],
          authors: [
            {
              id: 4,
              user_id: "author-4",
              author_name: "Ada Researcher",
              is_corresponding_author: true,
            },
            {
              user_id: null,
              author_name: "Grace Hopper",
              is_corresponding_author: false,
            },
          ],
        },
        fetchMock,
      ),
    ).resolves.toEqual(detail);
    await expect(
      deleteOfficeRepository(12, fetchMock),
    ).resolves.toBeUndefined();
    await expect(restoreOfficeRepository(12, fetchMock)).resolves.toEqual(
      detail,
    );

    expect(
      fetchMock.mock.calls.map(([path, init]) => ({
        path: String(path),
        method: (init as RequestInit).method ?? "GET",
        body: (init as RequestInit).body,
      })),
    ).toEqual([
      {
        path: "/api/office/repository?bucket=archived&search=coastal+study&institute=ICS&publication_year=2026&sort=title&direction=asc&page=2&per_page=25",
        method: "GET",
        body: undefined,
      },
      { path: "/api/office/repository/12%2F3", method: "GET", body: undefined },
      {
        path: "/api/office/repository/12",
        method: "PATCH",
        body: JSON.stringify({
          expected_updated_at: "2026-10-01T08:00:00.000Z",
          title: "Updated",
          sdg_ids: [4],
          authors: [
            {
              id: 4,
              user_id: "author-4",
              author_name: "Ada Researcher",
              is_corresponding_author: true,
            },
            {
              user_id: null,
              author_name: "Grace Hopper",
              is_corresponding_author: false,
            },
          ],
        }),
      },
      { path: "/api/office/repository/12", method: "DELETE", body: undefined },
      {
        path: "/api/office/repository/12/restore",
        method: "POST",
        body: JSON.stringify({}),
      },
    ]);
  });

  it("searches available author accounts with encoded input, cancellation, and envelope unwrapping", async () => {
    const accounts = [
      {
        id: "author-4",
        name: "Ada & Bob",
        email: "ada@example.test",
        is_available: true,
      },
    ];
    const controller = new AbortController();
    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify({ data: accounts })),
    );

    await expect(
      listOfficeAuthorAccounts(" Ada & Bob ", fetchMock, controller.signal),
    ).resolves.toEqual(accounts);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/office/author-accounts?search=Ada+%26+Bob",
      expect.objectContaining({
        credentials: "include",
        signal: controller.signal,
      }),
    );
  });
});

describe("support assignment API", () => {
  it("searches research-scoped eligible accounts and sends the exact replacement request", async () => {
    const accounts = [
      {
        id: "editor-2",
        name: "Ada & Bob",
        email: "ada@example.test",
        role: "research_editor" as const,
      },
    ];
    const assignment = {
      id: 88,
      research_document_id: 12,
      research_title: "Support assignment study",
      researchers: ["Researcher"],
      user_id: "editor-2",
      name: "Ada & Bob",
      assignment_role: "research_editor" as const,
      status: "requested" as const,
      created_at: "2026-11-15T10:00:00.000Z",
    };
    const controller = new AbortController();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: accounts })))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: assignment })),
      );

    await expect(
      searchEligibleSupportAccounts(
        "12/3",
        "research_editor",
        " Ada & Bob ",
        fetchMock,
        controller.signal,
      ),
    ).resolves.toEqual(accounts);
    await expect(
      requestResearchSupport(
        12,
        "editor-2",
        "research_editor",
        true,
        undefined,
        fetchMock,
      ),
    ).resolves.toEqual(assignment);

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "/api/support-assignments/eligible?research_document_id=12%2F3&role=research_editor&search=Ada+%26+Bob",
      expect.objectContaining({
        credentials: "include",
        signal: controller.signal,
      }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "/api/research/12/support-assignments",
      expect.objectContaining({
        credentials: "include",
        method: "POST",
        body: JSON.stringify({
          user_id: "editor-2",
          assignment_role: "research_editor",
          replace_current: true,
        }),
      }),
    );
  });
});

describe("user logs API", () => {
  it("serializes search, date filters, and pagination", async () => {
    const response = {
      data: [],
      links: { first: null, last: null, prev: null, next: null },
      meta: {
        current_page: 2,
        from: null,
        last_page: 2,
        links: [],
        path: "/api/user-logs",
        per_page: 25,
        to: null,
        total: 0,
      },
    };
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(response)));

    await expect(
      listUserLogs(
        {
          search: "proposal review",
          created_from: "2026-09-01",
          created_to: "2026-09-19",
          page: 2,
        },
        fetchMock,
      ),
    ).resolves.toEqual(response);

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/user-logs?search=proposal+review&created_from=2026-09-01&created_to=2026-09-19&page=2",
      expect.anything(),
    );
  });
});

describe("role dashboard API", () => {
  const dashboard: RoleDashboard = {
    schema_version: 1,
    role: "adviser",
    sections: [
      {
        key: "repository_references",
        state: "ready",
        total: 1,
        reason: null,
        items: [
          {
            research_document_id: 1,
            title: "Public dashboard preview",
            research_stage: "completed",
            submission_status: "archived",
            archive_status: "archived",
            visibility: "public",
            publication_year: 2026,
            updated_at: null,
          },
        ],
      },
    ],
  };

  it("loads the dashboard through the exact authenticated endpoint", async () => {
    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify({ data: dashboard })),
    );

    await expect(getRoleDashboard("adviser", fetchMock)).resolves.toEqual(
      dashboard,
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/dashboard",
      expect.objectContaining({ credentials: "include" }),
    );
  });

  it("rejects a dashboard with an unexpected schema version or role", async () => {
    const schemaMismatch = vi.fn(
      async () =>
        new Response(
          JSON.stringify({ data: { ...dashboard, schema_version: 2 } }),
        ),
    );
    const roleMismatch = vi.fn(
      async () =>
        new Response(
          JSON.stringify({ data: { ...dashboard, role: "instructor" } }),
        ),
    );

    await expect(getRoleDashboard("adviser", schemaMismatch)).rejects.toThrow(
      "DASHBOARD_ROLE_MISMATCH",
    );
    await expect(getRoleDashboard("adviser", roleMismatch)).rejects.toThrow(
      "DASHBOARD_ROLE_MISMATCH",
    );
  });
});

describe("specialist workspace API routes", () => {
  it("normalizes the librarian catalog's nested paginator", async () => {
    const rows = [
      {
        id: 7,
        title: "Catalog record",
        submission_status: "approved",
        archive_status: "archived",
        visibility: "public",
        publication_year: 2026,
        updated_at: "2026-09-20T08:00:00.000Z",
      },
    ];
    const paginator = {
      current_page: 1,
      from: 1,
      last_page: 1,
      links: [],
      path: "/api/librarian/catalog",
      per_page: 25,
      to: 1,
      total: 1,
      first_page_url: "/api/librarian/catalog?page=1",
      last_page_url: "/api/librarian/catalog?page=1",
      prev_page_url: null,
      next_page_url: null,
      data: rows,
    };
    const normalized = {
      data: rows,
      links: {
        first: "/api/librarian/catalog?page=1",
        last: "/api/librarian/catalog?page=1",
        prev: null,
        next: null,
      },
      meta: {
        current_page: 1,
        from: 1,
        last_page: 1,
        links: [],
        path: "/api/librarian/catalog",
        per_page: 25,
        to: 1,
        total: 1,
      },
    };
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            data: paginator,
            filters: { years: [2026, 2025] },
            schema_version: 1,
          }),
        ),
    );

    await expect(
      listRepositoryCatalog({ sort: "title", direction: "asc" }, fetchMock),
    ).resolves.toEqual({ ...normalized, filters: { years: [2026, 2025] } });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/librarian/catalog?sort=title&direction=asc",
      expect.anything(),
    );
  });

  it("uses canonical statistician, librarian, and office paths with exact methods", async () => {
    const fetchMock = vi.fn(
      async (path: RequestInfo | URL, init?: RequestInit) => {
        void path;
        void init;
        return new Response(JSON.stringify({ data: {} }));
      },
    );

    await saveStatisticianChecklist(
      "7/8",
      { design_fit: true, remarks: "Suitable design." },
      fetchMock,
    );
    await signOffMethodology("7/8", fetchMock);
    await returnMethodologyForClarification(
      "7/8",
      "Clarify the sample frame.",
      fetchMock,
    );
    await listRepositoryCatalog(
      { search: "records", page: 3, per_page: 25 },
      fetchMock,
    );
    await listComplianceQueue(fetchMock);
    await decideCompliance(
      42,
      { review_status: "endorsed", format_compliant: true },
      fetchMock,
    );
    await listOfficeUsers(
      { search: "Ada", role: "researcher", page: 2, per_page: 50 },
      fetchMock,
    );
    await updateOfficeUserAccess("office/user", "active", fetchMock);
    await getInstitutionalReport(fetchMock);

    expect(
      fetchMock.mock.calls.map(([path, init]) => ({
        path: String(path),
        method: (init as RequestInit).method ?? "GET",
        body: (init as RequestInit).body,
      })),
    ).toEqual([
      {
        path: "/api/statistician/methodology/7%2F8",
        method: "PUT",
        body: JSON.stringify({ design_fit: true, remarks: "Suitable design." }),
      },
      {
        path: "/api/statistician/methodology/7%2F8/sign-off",
        method: "POST",
        body: JSON.stringify({}),
      },
      {
        path: "/api/statistician/methodology/7%2F8/return",
        method: "POST",
        body: JSON.stringify({ remarks: "Clarify the sample frame." }),
      },
      {
        path: "/api/librarian/catalog?search=records&page=3&per_page=25",
        method: "GET",
        body: undefined,
      },
      { path: "/api/office/compliance", method: "GET", body: undefined },
      {
        path: "/api/office/compliance/42",
        method: "PUT",
        body: JSON.stringify({
          review_status: "endorsed",
          format_compliant: true,
        }),
      },
      {
        path: "/api/office/users?search=Ada&role=researcher&page=2&per_page=50",
        method: "GET",
        body: undefined,
      },
      {
        path: "/api/office/users/office%2Fuser",
        method: "PATCH",
        body: JSON.stringify({ access_status: "active" }),
      },
      { path: "/api/office/reports", method: "GET", body: undefined },
    ]);
  });
});

describe("administrator internal research API", () => {
  const research = {
    id: 42,
    submitted_by: "owner-42",
    title: "Internal study",
    abstract: "Internal abstract",
    keywords: "internal, study",
    publication_year: 2026,
    research_stage: "ongoing" as const,
    submission_status: "draft" as const,
    archive_status: "not_archived" as const,
    visibility: "private" as const,
  };
  const revision = {
    id: 9,
    revision_number: 2,
    revision_remarks: "Clarify methods.",
    revision_status: "requested" as const,
  };
  const validation = {
    id: 7,
    research_document_id: 42,
    similarity_result_id: null,
    validated_by: null,
    validation_status: "pending" as const,
    adviser_remarks: null,
    validated_at: null,
  };

  it("uses exact methods, relative paths, bodies, and authenticated credentials", async () => {
    const fetchMock = vi.fn(async (path: URL | RequestInfo) => {
      const requestPath = String(path);
      if (requestPath.endsWith("/revisions")) {
        return new Response(JSON.stringify({ data: [revision] }));
      }
      if (requestPath.endsWith("/validation")) {
        return new Response(JSON.stringify({ data: [validation] }));
      }
      return new Response(JSON.stringify({ data: research }));
    });
    const metadata = {
      title: "Revised internal study",
      abstract: "Updated abstract",
      keywords: "revised",
      publication_year: 2027,
      research_stage: "completed" as const,
    };

    await expect(getInternalResearch(42, fetchMock)).resolves.toEqual(research);
    await expect(
      updateInternalResearch(42, metadata, fetchMock),
    ).resolves.toEqual(research);
    await expect(submitInternalResearch(42, fetchMock)).resolves.toEqual(
      research,
    );
    await expect(
      transitionInternalResearch(42, "under_review", fetchMock),
    ).resolves.toEqual(research);
    await expect(
      archiveInternalResearch(42, "public", fetchMock),
    ).resolves.toEqual(research);
    await expect(listResearchRevisions(42, fetchMock)).resolves.toEqual([
      revision,
    ]);
    await expect(resubmitResearchRevision(42, 9, fetchMock)).resolves.toEqual(
      research,
    );
    await expect(listTitleValidations(42, fetchMock)).resolves.toEqual([
      validation,
    ]);
    await expect(
      updateTitleValidation(
        42,
        7,
        {
          validation_status: "approved",
          adviser_remarks: "Looks good.",
          similarity_result_id: 8,
        },
        fetchMock,
      ),
    ).resolves.toEqual(research);

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "/api/research/42",
      expect.objectContaining({ credentials: "include" }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "/api/research/42",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify(metadata),
        credentials: "include",
      }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      "/api/research/42/submit",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({}),
        credentials: "include",
      }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      4,
      "/api/research/42/status",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ submission_status: "under_review" }),
        credentials: "include",
      }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      5,
      "/api/research/42/archive",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ visibility: "public" }),
        credentials: "include",
      }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      6,
      "/api/research/42/revisions",
      expect.objectContaining({ credentials: "include" }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      7,
      "/api/research/42/revisions/9/resubmit",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({}),
        credentials: "include",
      }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      8,
      "/api/research/42/validation",
      expect.objectContaining({ credentials: "include" }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      9,
      "/api/research/42/validation/7",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({
          validation_status: "approved",
          adviser_remarks: "Looks good.",
          similarity_result_id: 8,
        }),
        credentials: "include",
      }),
    );
  });

  it("uses the contextual resource endpoints and preserves multipart upload headers", async () => {
    const author = {
      id: 1,
      user_id: null,
      author_name: "Author",
      author_order: 1,
      is_corresponding_author: true,
    };
    const reviewer = {
      id: 2,
      reviewer_id: "11111111-1111-4111-8111-111111111111",
      review_role: "adviser" as const,
      is_active: true,
      assigned_by: "office",
    };
    const document = {
      id: 3,
      research_document_id: 42,
      document_type: "final_manuscript" as const,
      version_number: 1,
      original_filename: "study.pdf",
      file_extension: "pdf",
      mime_type: "application/pdf",
      file_size: 1,
      is_current: true,
      uploaded_at: null,
    };
    const feedback = {
      id: 4,
      research_document_id: 42,
      user_id: "office",
      document_file_id: null,
      comment: "Review",
      feedback_type: "comment" as const,
      feedback_status: "open" as const,
      created_at: null,
    };
    const monitoring = {
      id: 5,
      research_document_id: 42,
      performed_by: "office",
      activity_type: "RESEARCH_CREATED",
      remarks: null,
      previous_status: null,
      new_status: "draft",
      monitoring_status: "open",
      activity_date: null,
    };
    const fetchMock = vi.fn(
      async (path: URL | RequestInfo, init?: RequestInit) => {
        const value = String(path);
        const data = value.endsWith("/authors")
          ? [author]
          : value.endsWith("/reviewers")
            ? [reviewer]
            : value.endsWith("/files")
              ? init?.method === "POST"
                ? document
                : [document]
              : value.endsWith("/feedback")
                ? init?.method === "POST"
                  ? feedback
                  : [feedback]
                : value.endsWith("/monitoring")
                  ? [monitoring]
                  : feedback;
        return new Response(JSON.stringify({ data }));
      },
    );

    await expect(listResearchAuthors(42, fetchMock)).resolves.toEqual([author]);
    await expect(
      replaceResearchAuthors(
        42,
        [
          {
            user_id: null,
            author_name: "Author",
            is_corresponding_author: true,
          },
        ],
        fetchMock,
      ),
    ).resolves.toEqual([author]);
    await expect(listReviewAssignments(42, fetchMock)).resolves.toEqual([
      reviewer,
    ]);
    await expect(
      replaceReviewAssignments(
        42,
        [{ reviewer_id: reviewer.reviewer_id, review_role: "adviser" }],
        fetchMock,
      ),
    ).resolves.toEqual([reviewer]);
    await expect(listResearchFiles(42, fetchMock)).resolves.toEqual([document]);
    for (const documentType of [
      "title_proposal",
      "draft",
      "chapter",
      "revised_manuscript",
      "final_manuscript",
      "attachment",
    ] as const) {
      await expect(
        uploadResearchFile(
          42,
          new File(["pdf"], "study.pdf", { type: "application/pdf" }),
          documentType,
          null,
          "revision",
          fetchMock,
        ),
      ).resolves.toEqual(document);
    }
    await expect(listFeedback(42, fetchMock)).resolves.toEqual([feedback]);
    await expect(
      createFeedback(
        42,
        { comment: "Review", feedback_type: "comment" },
        fetchMock,
      ),
    ).resolves.toEqual(feedback);
    await expect(
      updateFeedbackStatus(42, 4, "resolved", fetchMock),
    ).resolves.toEqual(feedback);
    await expect(listMonitoringLogs(42, fetchMock)).resolves.toEqual([
      monitoring,
    ]);
    expect(researchFileDownloadUrl(42, 3)).toBe(
      "/api/research/42/files/3/download",
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/research/42/authors",
      expect.objectContaining({
        method: "PUT",
        body: JSON.stringify({
          authors: [
            {
              user_id: null,
              author_name: "Author",
              is_corresponding_author: true,
            },
          ],
        }),
      }),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/research/42/reviewers",
      expect.objectContaining({
        method: "PUT",
        body: JSON.stringify({
          reviewers: [
            { reviewer_id: reviewer.reviewer_id, review_role: "adviser" },
          ],
        }),
      }),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/research/42/files",
      expect.objectContaining({ method: "POST", body: expect.any(FormData) }),
    );
    const uploadCalls = fetchMock.mock.calls.filter(
      ([path, init]) =>
        String(path).endsWith("/files") &&
        (init as RequestInit).method === "POST",
    );
    expect(uploadCalls).toHaveLength(6);
    uploadCalls.forEach(([, init], index) => {
      expect(
        new Headers((init as RequestInit).headers).has("Content-Type"),
      ).toBe(false);
      expect(
        ((init as RequestInit).body as FormData).get("document_type"),
      ).toBe(
        [
          "title_proposal",
          "draft",
          "chapter",
          "revised_manuscript",
          "final_manuscript",
          "attachment",
        ][index],
      );
      expect(
        ((init as RequestInit).body as FormData).get("upload_purpose"),
      ).toBe("revision");
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/research/42/feedback/4",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ feedback_status: "resolved" }),
      }),
    );
  });
});

describe("similarity API", () => {
  const similarityResult = {
    id: 8,
    source_research_id: 42,
    matched_research_id: 43,
    source_title: "Source title",
    matched_title: "Matched title",
    tfidf_score: null,
    cosine_score: "0.710000",
    fasttext_score: "0.820000",
    final_similarity_score: "0.760000",
    title_similarity_score: "0.760000",
    title_similarity_percentage: "76.000000",
    title_weight: "0.300000000000",
    title_weighted_contribution: "22.800000",
    content_similarity_score: "0.760000",
    content_similarity_percentage: "76.000000",
    content_weight: "0.700000000000",
    content_weighted_contribution: "53.200000",
    overall_similarity_score: "0.760000",
    overall_similarity_percentage: "76.000000",
    classification: "high",
    overall_flagged: true,
    title_match_alert: false,
    adviser_review_required: true,
    flag_reason: "overall_high_similarity",
    threshold: "0.700000",
    contextual_analysis: "Related terms appear in the same research context.",
    matched_terms: ["research"],
    analysis_type: "title",
    analyzed_at: "2026-08-14T12:00:00.000000Z",
  };

  it("loads only persisted results for the selected research document", async () => {
    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify({ data: [similarityResult] })),
    );

    await expect(
      listPersistedSimilarityResults(42, fetchMock),
    ).resolves.toEqual([similarityResult]);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/research/42/similarity",
      expect.objectContaining({ credentials: "include" }),
    );
  });

  it("posts a title similarity check for the selected research document", async () => {
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        void input;
        void init;
        return new Response(null, { status: 204 });
      },
    );

    await expect(
      runTitleSimilarityCheck("42", fetchMock),
    ).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/research/42/similarity/check",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({}),
        credentials: "include",
      }),
    );
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(body).toEqual({});
    expect(body).not.toHaveProperty("classification");
    expect(body).not.toHaveProperty("overall_similarity_score");
  });

  it("posts only a submitted query to the authenticated duplicate-check endpoint", async () => {
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        void input;
        void init;
        return new Response(JSON.stringify({ data: [] }));
      },
    );

    await expect(
      checkTitleQuerySimilarity("inventory management", fetchMock),
    ).resolves.toEqual([]);

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/similarity/query",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ q: "inventory management" }),
        credentials: "include",
      }),
    );
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(body).not.toHaveProperty("overall_similarity_score");
    expect(body).not.toHaveProperty("classification");
    expect(body).not.toHaveProperty("overall_flagged");
  });

  it("posts a manuscript as multipart content without setting its content type", async () => {
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        void input;
        void init;
        return new Response(
          JSON.stringify({
            data: [],
            extracted_text: "CHAPTER 1\nManuscript text",
            file_name: "draft.pdf",
            file_diagnostics: [
              {
                index: 0,
                status: "included",
                reason: null,
                extraction_success: true,
                text_length: 25,
                detected_chapters: [1],
                kind: "manuscript",
                eligible: true,
                extracted_text: "CHAPTER 1\nManuscript text",
              },
            ],
          }),
        );
      },
    );
    const file = new File(["manuscript"], "draft.pdf", {
      type: "application/pdf",
    });

    await expect(
      checkContentUploadSimilarity([file], fetchMock),
    ).resolves.toEqual({
      matches: [],
      diagnostics: [
        {
          index: 0,
          status: "included",
          reason: null,
          extractionSuccess: true,
          textLength: 25,
          detectedChapters: [1],
          kind: "manuscript",
          eligible: true,
          extractedText: "CHAPTER 1\nManuscript text",
        },
      ],
      fileName: "draft.pdf",
      extractedText: "CHAPTER 1\nManuscript text",
      comparison: null,
      candidateSelections: {},
      comparisonAvailability: {},
    });

    const [, init] = fetchMock.mock.calls[0];
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/similarity/content-upload",
      expect.objectContaining({ method: "POST", credentials: "include" }),
    );
    expect(init?.body).toBeInstanceOf(FormData);
    expect((init?.body as FormData).get("file")).toBe(file);
    expect((init?.body as FormData).get("mode")).toBe("file");
    expect(init?.headers).not.toHaveProperty("Content-Type");
  });
});

describe("own profile API", () => {
  it("reads and updates the current profile", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ user: profileSession })),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ user: profileSession })),
      );

    await expect(getOwnProfile(fetchMock)).resolves.toEqual(profileSession);
    await expect(
      updateOwnProfile(
        { first_name: "Ada", middle_name: null, last_name: "Lovelace" },
        fetchMock,
      ),
    ).resolves.toEqual(profileSession);

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "/api/profile",
      expect.objectContaining({ credentials: "include" }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "/api/profile",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({
          first_name: "Ada",
          middle_name: null,
          last_name: "Lovelace",
        }),
      }),
    );
  });

  it("uploads and removes the current profile photo", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ user: profileSession })),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            user: { ...profileSession, profilePhotoUrl: null },
          }),
        ),
      );
    const photo = new File(["image"], "avatar.png", { type: "image/png" });

    await uploadOwnProfilePhoto(photo, fetchMock);
    await deleteOwnProfilePhoto(fetchMock);

    const uploadInit = fetchMock.mock.calls[0][1] as RequestInit;
    expect(uploadInit.method).toBe("POST");
    expect(uploadInit.body).toBeInstanceOf(FormData);
    expect((uploadInit.body as FormData).get("photo")).toBe(photo);
    expect(new Headers(uploadInit.headers).has("Content-Type")).toBe(false);
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "/api/profile/photo",
      expect.objectContaining({ method: "DELETE" }),
    );
  });
});

describe("instructor section member API", () => {
  const member = {
    id: "student-id",
    email: "student@example.edu",
    student_employee_id: "2023-0455",
    first_name: "Anna",
    middle_name: null,
    last_name: "Student",
    added_at: "2026-08-18T00:00:00.000000Z",
  };

  it("lists section members through the Laravel members endpoint", async () => {
    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify({ data: [member] })),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(listSectionMembers(7)).resolves.toEqual([member]);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/instructor/sections/7/members",
      expect.objectContaining({ credentials: "include" }),
    );
  });

  it("adds student researchers with a PUT payload and removes them with a DELETE", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            data: {
              id: 7,
              name: "CS-101",
              academic_year: null,
              is_active: true,
              documents_count: 0,
              members_count: 1,
              created_at: null,
            },
          }),
        ),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(addSectionMembers(7, ["student-id"])).resolves.toMatchObject({
      members_count: 1,
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/instructor/sections/7/members",
      expect.objectContaining({
        method: "PUT",
        body: JSON.stringify({ user_ids: ["student-id"] }),
      }),
    );

    await expect(removeSectionMember(7, "student-id")).resolves.toMatchObject({
      members_count: 1,
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/instructor/sections/7/members/student-id",
      expect.objectContaining({ method: "DELETE" }),
    );
  });

  it("searches active researchers for the student picker", async () => {
    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify({ data: [member] })),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(listInstructorStudents("ann")).resolves.toEqual([member]);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/instructor/students?search=ann",
      expect.objectContaining({ credentials: "include" }),
    );
    await expect(listInstructorStudents()).resolves.toEqual([member]);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/instructor/students",
      expect.objectContaining({ credentials: "include" }),
    );
  });

  it("deletes a section research project through the matching endpoint", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(deleteSectionProject(7, 42)).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/instructor/sections/7/documents/42",
      expect.objectContaining({ method: "DELETE" }),
    );
  });

  it("opens a research-title folder and manages its assigned students", async () => {
    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify({ data: [member] })),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(listSectionDocumentMembers(7, 42)).resolves.toEqual([member]);
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "/api/instructor/sections/7/documents/42/members",
      expect.objectContaining({ credentials: "include" }),
    );
    await expect(addSectionDocumentMember(7, 42, member.id)).resolves.toEqual([
      member,
    ]);
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "/api/instructor/sections/7/documents/42/members/student-id",
      expect.objectContaining({ method: "PUT", body: JSON.stringify({}) }),
    );
    await expect(
      removeSectionDocumentMember(7, 42, member.id),
    ).resolves.toEqual([member]);
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      "/api/instructor/sections/7/documents/42/members/student-id",
      expect.objectContaining({ method: "DELETE" }),
    );
  });

  it("lists and creates annotations through the exact nested PDF file endpoint", async () => {
    const annotation = {
      id: 9,
      research_document_id: 42,
      document_file_id: 7,
      document_file_version: 2,
      author_name: "Reviewer",
      author_role: "Research Adviser",
      kind: "comment" as const,
      body: "Clarify this paragraph.",
      anchor: {
        schema_version: 1 as const,
        page_number: 1,
        exact: "Selected paragraph",
        rects: [{ x: 0.1, y: 0.2, width: 0.4, height: 0.04 }],
      },
      created_at: null,
    };
    const fetchMock = vi.fn(
      async (_path: URL | RequestInfo, init?: RequestInit) =>
        new Response(
          JSON.stringify({
            data: init?.method === "POST" ? annotation : [annotation],
          }),
        ),
    );

    await expect(listPdfAnnotations(42, 7, fetchMock)).resolves.toEqual([
      annotation,
    ]);
    await expect(
      createPdfAnnotation(
        42,
        7,
        { kind: "comment", body: annotation.body, anchor: annotation.anchor },
        fetchMock,
      ),
    ).resolves.toEqual(annotation);
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "/api/research/42/files/7/annotations",
      expect.objectContaining({ credentials: "include" }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "/api/research/42/files/7/annotations",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          kind: "comment",
          body: annotation.body,
          anchor: annotation.anchor,
        }),
      }),
    );
  });
});
