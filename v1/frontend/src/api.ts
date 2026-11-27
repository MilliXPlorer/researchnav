import type { ResearchRecord, Role, UserSession } from "./types";

export type ApiFetch = typeof globalThis.fetch;

/** An API failure with the server's safe error identifier and response details. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields?: Record<string, string[]>;

  constructor(status: number, code: string, fields?: Record<string, string[]>) {
    // Keep Error.message compatible with existing consumers that display codes.
    super(code);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

interface SessionResponse {
  user: UserSession;
}

/** The exact fields returned by Laravel's NotificationResource. */
export interface NotificationResource {
  id: string;
  type: string;
  event: string | null;
  title: string | null;
  message: string | null;
  details: string | null;
  research_title: string | null;
  submission_reference: string | null;
  action_url: string | null;
  research_document_id: number | null;
  access_request_id?: number | null;
  applicant_email?: string | null;
  requested_role?: string | null;
  full_name?: string | null;
  program?: string | null;
  justification?: string | null;
  read_at: string | null;
  created_at: string | null;
}

export interface RoleDashboardItem {
  research_document_id: number;
  title: string;
  research_stage: string;
  submission_status: string;
  archive_status: string;
  visibility: "private" | "registered_only" | "public";
  publication_year: number | null;
  updated_at: string | null;
}

export interface RoleDashboardSection {
  key: string;
  state: "ready" | "unavailable";
  total: number | null;
  reason: "not_modeled" | "not_authorized_for_role" | null;
  items: RoleDashboardItem[];
}

export interface RoleDashboardAnalyticsPoint {
  key: string;
  label: string;
  value: number;
}

export interface RoleDashboardAnalyticsSeries {
  key: "created" | "archived";
  label: string;
  points: RoleDashboardAnalyticsPoint[];
}

export interface RoleDashboardAnalytics {
  title: string;
  period: string;
  series: RoleDashboardAnalyticsSeries[];
}

export interface RoleDashboard {
  schema_version: 1;
  role: Role;
  sections: RoleDashboardSection[];
  analytics?: RoleDashboardAnalytics;
  institutional_overview?: Array<{ institute: string; total: number }> | null;
  panel?: PanelDashboardProjection | null;
  statistician?: StatisticianDashboardProjection | null;
  librarian?: LibrarianDashboardProjection | null;
  editor?: EditorDashboardProjection | null;
}

export interface EditorDashboardProjection {
  schema_version: 1;
  counts: {
    pending_requests: number;
    assigned_research: number;
    for_review: number;
    completed_reviews: number;
  };
  workload: { for_review: number; completed: number };
  assignments: Array<{
    research_document_id: number;
    title: string;
    submission_reference: string | null;
    research_stage: string;
    submission_status: string;
    review_status: "for_review" | "completed";
    updated_at: string | null;
  }>;
  recent_activity: Array<{
    id: string;
    research_document_id: number;
    title: string;
    type: "study_assigned" | "review_recorded" | "review_completed";
    occurred_at: string;
  }>;
}

export interface PanelDashboardProjection {
  schema_version: 1;
  counts: {
    assigned: number;
    pending: number;
    completed: number;
    repository_references: number;
  };
  assignments: Array<{
    research_document_id: number;
    title: string;
    submission_reference: string | null;
    defense_stage: string | null;
    review_status: "pending" | "completed";
    updated_at: string | null;
  }>;
  recent_activity: Array<{
    id: string;
    research_document_id: number;
    title: string;
    type: "study_assigned" | "evaluation_submitted";
    occurred_at: string;
  }>;
}

export interface LibrarianDashboardProjection {
  schema_version: 1;
  counts: {
    archiving_queue: number;
    metadata_validation: number;
    repository_records: number;
    archived_this_month: number;
  };
  queue: Array<{
    research_document_id: number;
    title: string;
    submitted_by: string;
    research_stage: string;
    status: "pending" | "validating" | "ready";
    updated_at: string | null;
  }>;
  queue_status: { pending: number; validating: number; ready: number };
  activity: {
    six_months: LibrarianDashboardActivity;
    twelve_months: LibrarianDashboardActivity;
  };
  recent_activity: Array<{
    id: string;
    research_document_id: number;
    title: string;
    type:
      | "record_archived"
      | "metadata_updated"
      | "record_returned"
      | "archiving_review_completed";
    occurred_at: string;
  }>;
}

export interface LibrarianDashboardActivity {
  months: Array<{
    key: string;
    label: string;
    archived: number;
    returned: number;
  }>;
}

export type StatisticianReviewStatus =
  | "pending"
  | "in_progress"
  | "returned_for_clarification"
  | "signed_off"
  | "not_applicable";

export interface StatisticianDashboardWorkloadItem {
  research_document_id: number;
  title: string;
  research_stage: string;
  submission_status: string;
  review_status: StatisticianReviewStatus;
  due_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  updated_at: string | null;
}

export interface StatisticianDashboardProjection {
  schema_version: 1;
  counts: {
    assigned: number;
    pending: number;
    in_review: number;
    for_sign_off: number;
    completed: number;
  };
  workload: StatisticianDashboardWorkloadItem[];
  workload_status: {
    pending: number;
    in_review: number;
    completed: number;
  };
  activity: {
    months: Array<{
      key: string;
      label: string;
      started: number;
      completed: number;
    }>;
  };
  recent_activity: Array<{
    id: string;
    research_document_id: number;
    title: string;
    type:
      | "study_assigned"
      | "review_started"
      | "review_completed"
      | "sign_off_requested"
      | "sign_off_completed";
    occurred_at: string;
  }>;
}

export interface RoleDashboardResponse {
  data: RoleDashboard;
}

export type AdminRole = Role;
export type AccessStatus = UserSession["accessStatus"];

/** The exact public representation from AdminUserResource. */
export interface AdminUserResource {
  id: string;
  email: string;
  student_employee_id: string | null;
  names: {
    first_name: string | null;
    middle_name: string | null;
    last_name: string | null;
  };
  role: AdminRole;
  institute: string | null;
  access_status: AccessStatus;
  is_admin: boolean;
  invitation_sent_at: string | null;
  confirmed_at: string | null;
  last_login_at: string | null;
  created_at: string | null;
  updated_at: string | null;
}

/** Laravel's length-aware paginator shape returned by API resources. */
export interface LaravelPaginationMeta {
  current_page: number;
  from: number | null;
  last_page: number;
  links: Array<{ url: string | null; label: string; active: boolean }>;
  path: string;
  per_page: number;
  to: number | null;
  total: number;
}

export interface LaravelPaginationLinks {
  first: string | null;
  last: string | null;
  prev: string | null;
  next: string | null;
}

export interface LaravelPaginatedResponse<T> {
  data: T[];
  links: LaravelPaginationLinks;
  meta: LaravelPaginationMeta;
}

export interface UserDirectorySummary {
  total: number;
  active: number;
  inactive: number;
}

export interface UserDirectoryResponse<T> extends LaravelPaginatedResponse<T> {
  summary: UserDirectorySummary;
}

export interface OfficeRepositorySummary {
  /** All non-deleted records, regardless of the current list filters. */
  all: number;
  ongoing: number;
  archived: number;
  recycle: number;
}

export interface OfficeRepositoryListResponse extends LaravelPaginatedResponse<OfficeRepositoryItemResource> {
  summary: OfficeRepositorySummary;
}

export interface CoordinatorRepositoryResponse extends OfficeRepositoryListResponse {
  filters: { years: number[] };
  institute: { name: string; acronym: string };
}

/** Safe, office-only representation used by the Manage Repository workspace. */
export interface OfficeRepositoryItemResource {
  id: number;
  submission_reference: string | null;
  title: string;
  publication_year: number | null;
  institute: string | null;
  research_stage: string | null;
  submission_status: string | null;
  archive_status: string | null;
  visibility: string | null;
  author_names: string[];
  updated_at: string | null;
  deleted_at: string | null;
  can_edit: boolean;
  can_delete: boolean;
  can_restore: boolean;
}

export interface OfficeRepositoryFileResource {
  id: number;
  document_type: string;
  upload_purpose: string | null;
  version_number: number;
  file_order: number | null;
  original_filename: string;
  file_extension: string;
  mime_type: string;
  file_size: number;
  is_current: boolean;
  uploaded_at: string | null;
}

/** A searchable active account that may be linked to a repository author. */
export interface OfficeAuthorAccount {
  id: string;
  name: string;
  email: string;
  is_available: boolean;
}

/** The persisted author representation returned in repository detail responses. */
export interface OfficeRepositoryAuthorResource {
  id: number;
  user_id: string | null;
  author_name: string;
  author_order: number;
  is_corresponding_author: boolean;
  /** Present when the API can report the linked account's current availability. */
  account?: OfficeAuthorAccount | null;
}

/** An author save payload. Array position determines the server-side author order. */
export interface OfficeRepositoryAuthorInput {
  /** Include this only when updating an existing author row. */
  id?: number;
  user_id: string | null;
  author_name: string;
  is_corresponding_author: boolean;
}

export interface OfficeRepositoryDetailResource extends Omit<
  OfficeRepositoryItemResource,
  "author_names"
> {
  abstract: string | null;
  keywords: string | null;
  degree_program: string | null;
  manuscript_date_label: string | null;
  sdgs: SdgResource[];
  authors: OfficeRepositoryAuthorResource[];
  submitted_at: string | null;
  approved_at: string | null;
  archived_at: string | null;
  files: OfficeRepositoryFileResource[];
}

export type OfficeRepositoryBucket = "all" | "ongoing" | "archived" | "recycle";

export interface OfficeRepositoryListInput {
  bucket?: OfficeRepositoryBucket;
  search?: string;
  institute?: string;
  publication_year?: number;
  sort?: "title" | "publication_year" | "updated_at" | "archive_status";
  direction?: "asc" | "desc";
  page?: number;
  per_page?: number;
}

/** The only metadata fields accepted by the office repository update route. */
export interface OfficeRepositoryUpdateInput {
  /** Detail version required by the server to prevent overwriting another edit. */
  expected_updated_at?: string;
  title?: string;
  abstract?: string | null;
  keywords?: string | null;
  publication_year?: number | null;
  sdg_ids?: number[];
  institute?: string | null;
  degree_program?: string | null;
  manuscript_date_label?: string | null;
  research_stage?: "title_proposal" | "ongoing" | "completed";
  authors?: OfficeRepositoryAuthorInput[];
}

/** The exact public representation from AdminAuditLogResource. */
export interface AdminAuditLogResource {
  id: number;
  action: string;
  actor: { id: string; email: string } | null;
  subject: { type: string; id: string | number } | null;
  description: string | null;
  created_at: string | null;
}

export interface SystemStatusResource {
  schema_version: 1;
  checked_at: string;
  overall: "operational" | "degraded";
  issues: string[];
  runtime: {
    environment: string;
    debug_enabled: boolean;
    php_version: string;
    framework_version: string;
  };
  database: {
    driver: string | null;
    status: "operational" | "degraded" | "unavailable";
    counts: {
      users: {
        total: number | null;
        access_statuses: Record<AccessStatus, number | null>;
        administrators: number | null;
        coordinators: number | null;
      };
      audit_logs: number | null;
      research_documents: number | null;
      notifications: number | null;
      document_files: number | null;
      document_file_bytes: number | null;
    };
    migrations: {
      applied: number | null;
      available: number | null;
      pending: number | null;
      historical: number | null;
    };
  };
  storage: {
    private: {
      disk: string;
      driver: string | null;
      status: "operational" | "unavailable";
      capabilities: { read: boolean; write: boolean; delete: boolean };
    };
  };
}

/** The fields the authenticated similarity-results endpoint exposes. */
export interface SimilarityResultResource {
  id: number;
  source_research_id: number;
  matched_research_id: number;
  source_title: string;
  matched_title: string;
  tfidf_score: number | string | null;
  title_similarity_score: string | null;
  title_similarity_percentage: string | null;
  title_weight: string | null;
  title_weighted_contribution: string | null;
  content_similarity_score: string | null;
  content_similarity_percentage: string | null;
  content_weight: string | null;
  content_weighted_contribution: string | null;
  overall_similarity_score: string | null;
  overall_similarity_percentage: string | null;
  classification: "low" | "moderate" | "high" | null;
  overall_flagged: boolean;
  title_match_alert: boolean;
  adviser_review_required: boolean;
  flag_reason:
    | "overall_high_similarity"
    | "near_exact_title_match"
    | "overall_and_title_match"
    | "not_flagged";
  cosine_score: number | string | null;
  fasttext_score: number | string | null;
  /** Historical score evidence; it is not a weighted overall for legacy rows. */
  final_similarity_score: string | null;
  score_status: "scored" | "content_unavailable";
  threshold: number | string;
  contextual_analysis: string | null;
  matched_terms: string[] | null;
  analysis_type: string;
  algorithm_version: string;
  analyzed_at: string | null;
}

/** Fields used by the administrator's internal research console. */
export interface InternalResearchResource {
  id: number;
  submitted_by: string | null;
  title: string;
  abstract: string | null;
  keywords: string | null;
  publication_year: number | null;
  institute?: string | null;
  degree_program?: string | null;
  manuscript_date_label?: string | null;
  abstract_provenance?: string | null;
  research_stage: "title_proposal" | "ongoing" | "completed";
  submission_status:
    | "draft"
    | "submitted"
    | "under_review"
    | "revision_required"
    | "approved"
    | "archived";
  archive_status: "not_archived" | "pending_archiving" | "archived";
  visibility: "private" | "registered_only" | "public";
  is_imported?: boolean;
  can_update_metadata?: boolean;
  sdgs?: SdgResource[];
}

export interface ResearchRevisionResource {
  id: number;
  research_document_id: number;
  requested_by: string | null;
  requester_name?: string | null;
  document_file_id: number | null;
  revision_number: number;
  revision_remarks: string | null;
  required_action?: string | null;
  revision_status:
    "requested" | "in_progress" | "resubmitted" | "under_review" | "accepted";
  lifecycle_status?:
    "researcher_action_required" | "awaiting_reviewer_review" | "completed";
  requested_at: string | null;
  submitted_at: string | null;
  resolved_at: string | null;
}

export interface TitleValidationResource {
  id: number;
  research_document_id: number;
  similarity_result_id: number | null;
  validated_by: string | null;
  validator_name?: string | null;
  similarity_result?: {
    id: number;
    matched_title: string;
    analyzed_at: string | null;
  } | null;
  validation_status: "pending" | "approved" | "revision_required" | "rejected";
  adviser_remarks: string | null;
  validated_at: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface ResearchMetadataInput {
  title: string;
  abstract: string | null;
  keywords: string | null;
  publication_year: number | null;
  sdg_ids?: number[];
  institute?: string | null;
  degree_program?: string | null;
  manuscript_date_label?: string | null;
  research_stage: InternalResearchResource["research_stage"];
}

export interface ResearchAuthorResource {
  id: number;
  user_id: string | null;
  author_name: string;
  author_order: number;
  is_corresponding_author: boolean;
}

export type ResearchAuthorInput = Pick<
  ResearchAuthorResource,
  "user_id" | "author_name" | "is_corresponding_author"
>;

export interface ReviewAssignmentResource {
  id: number;
  reviewer_id: string;
  reviewer_name?: string | null;
  review_role: "adviser" | "instructor" | "panel" | "statistician";
  is_active: boolean;
  assigned_by: string;
}

export type ReviewAssignmentInput = Pick<
  ReviewAssignmentResource,
  "reviewer_id" | "review_role"
>;

export interface DocumentFileResource {
  id: number;
  research_document_id: number;
  document_type:
    | "title_proposal"
    | "draft"
    | "chapter"
    | "revised_manuscript"
    | "final_manuscript"
    | "attachment";
  upload_purpose?:
    | "initial_submission"
    | "response_to_feedback"
    | "revision"
    | "final_revision";
  version_number: number;
  uploaded_by?: string | null;
  uploader_name?: string | null;
  original_filename: string;
  file_extension: string;
  mime_type: string;
  file_size: number;
  is_current: boolean;
  relative_path?: string | null;
  file_order?: number | null;
  uploaded_at: string | null;
}

export interface ResearchPeopleResource {
  section: {
    id: number;
    name: string;
    academic_year: string | null;
    instructor_name: string | null;
  } | null;
  reviewers: Array<{
    review_role: string;
    designation?: string | null;
    name: string | null;
  }>;
}

export interface FeedbackAttachment {
  original_filename: string;
  file_extension: string;
  mime_type: string;
  file_size: number;
  url: string;
}

export interface FeedbackResource {
  id: number;
  research_document_id: number;
  user_id: string | null;
  document_file_id: number | null;
  comment: string;
  feedback_type:
    | "comment"
    | "suggestion"
    | "revision_request"
    | "approval_remark"
    | "general_feedback";
  feedback_status: "open" | "acknowledged" | "resolved";
  resolved_at?: string | null;
  reviewer_name?: string | null;
  reviewer_role?: string | null;
  researcher_acknowledged_at?: string | null;
  researcher_addressed_at?: string | null;
  researcher_action_remarks?: string | null;
  attachment?: FeedbackAttachment | null;
  created_at: string | null;
}

export interface FeedbackInput {
  comment: string;
  feedback_type: FeedbackResource["feedback_type"];
  document_file_id?: number | null;
  attachment?: File | null;
}

export interface PdfAnnotationRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PdfAnnotationAnchor {
  schema_version: 1;
  page_number: number;
  exact: string;
  prefix?: string | null;
  suffix?: string | null;
  rects: PdfAnnotationRect[];
}

export interface PdfAnnotationResource {
  id: number;
  research_document_id: number;
  document_file_id: number;
  document_file_version: number;
  author_name: string;
  author_role: string;
  kind: "highlight" | "comment";
  body: string | null;
  anchor: PdfAnnotationAnchor;
  created_at: string | null;
}

export interface PdfAnnotationInput {
  kind: "highlight" | "comment";
  body?: string | null;
  anchor: PdfAnnotationAnchor;
}

export interface MonitoringLogResource {
  id: number;
  research_document_id: number;
  performed_by: string | null;
  performed_by_name?: string | null;
  activity_type: string;
  remarks: string | null;
  previous_status: string | null;
  new_status: string | null;
  monitoring_status: string;
  activity_date: string | null;
  saved_at?: string | null;
  reviewer_name?: string | null;
}

export async function apiRequest<T>(
  path: string,
  init?: RequestInit,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<T> {
  const isFormData =
    typeof FormData !== "undefined" && init?.body instanceof FormData;
  const response = await fetcher(path, {
    ...init,
    credentials: "include",
    headers: {
      ...(isFormData ? {} : { "Content-Type": "application/json" }),
      ...init?.headers,
    },
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      error?: string;
      errors?: Record<string, string[]>;
    } | null;
    throw new ApiError(
      response.status,
      body?.error ?? `REQUEST_FAILED_${response.status}`,
      body?.errors,
    );
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export async function getCurrentSession(fetcher: ApiFetch = globalThis.fetch) {
  try {
    return (
      await apiRequest<SessionResponse>("/api/auth/session", undefined, fetcher)
    ).user;
  } catch (error) {
    if (
      error instanceof Error &&
      ["AUTHENTICATION_REQUIRED", "SESSION_USER_NOT_FOUND"].includes(
        error.message,
      )
    ) {
      return null;
    }
    throw error;
  }
}

export interface UpdateOwnProfileInput {
  first_name?: string | null;
  middle_name?: string | null;
  last_name?: string | null;
}

export async function getOwnProfile(
  fetcher: ApiFetch = globalThis.fetch,
): Promise<UserSession> {
  return (await apiRequest<SessionResponse>("/api/profile", undefined, fetcher))
    .user;
}

export async function updateOwnProfile(
  input: UpdateOwnProfileInput,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<UserSession> {
  return (
    await apiRequest<SessionResponse>(
      "/api/profile",
      { method: "PATCH", body: JSON.stringify(input) },
      fetcher,
    )
  ).user;
}

export async function uploadOwnProfilePhoto(
  photo: File,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<UserSession> {
  const body = new FormData();
  body.append("photo", photo);

  return (
    await apiRequest<SessionResponse>(
      "/api/profile/photo",
      { method: "POST", body },
      fetcher,
    )
  ).user;
}

export async function deleteOwnProfilePhoto(
  fetcher: ApiFetch = globalThis.fetch,
): Promise<UserSession> {
  return (
    await apiRequest<SessionResponse>(
      "/api/profile/photo",
      { method: "DELETE" },
      fetcher,
    )
  ).user;
}

export async function getRoleDashboard(
  expectedRole: Role,
  fetcher: ApiFetch = globalThis.fetch,
  signal?: AbortSignal,
): Promise<RoleDashboard> {
  const response = await apiRequest<RoleDashboardResponse>(
    "/api/dashboard",
    { signal },
    fetcher,
  );

  if (
    response.data.schema_version !== 1 ||
    response.data.role !== expectedRole
  ) {
    throw new Error("DASHBOARD_ROLE_MISMATCH");
  }

  return response.data;
}

function researchPath(researchDocumentId: string | number) {
  return `/api/research/${encodeURIComponent(String(researchDocumentId))}`;
}

export async function getInternalResearch(
  researchDocumentId: string | number,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<ResearchDocumentSummaryResource> {
  return (
    await apiRequest<{ data: ResearchDocumentSummaryResource }>(
      researchPath(researchDocumentId),
      undefined,
      fetcher,
    )
  ).data;
}

export async function updateInternalResearch(
  researchDocumentId: string | number,
  metadata: ResearchMetadataInput,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<InternalResearchResource> {
  return (
    await apiRequest<{ data: InternalResearchResource }>(
      researchPath(researchDocumentId),
      { method: "PATCH", body: JSON.stringify(metadata) },
      fetcher,
    )
  ).data;
}

export async function deleteInternalResearch(
  researchDocumentId: string | number,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<void> {
  await apiRequest<void>(
    researchPath(researchDocumentId),
    { method: "DELETE" },
    fetcher,
  );
}

export async function submitInternalResearch(
  researchDocumentId: string | number,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<InternalResearchResource> {
  return (
    await apiRequest<{ data: InternalResearchResource }>(
      `${researchPath(researchDocumentId)}/submit`,
      { method: "POST", body: JSON.stringify({}) },
      fetcher,
    )
  ).data;
}

export async function transitionInternalResearch(
  researchDocumentId: string | number,
  submission_status: "under_review" | "approved",
  fetcher: ApiFetch = globalThis.fetch,
): Promise<InternalResearchResource> {
  return (
    await apiRequest<{ data: InternalResearchResource }>(
      `${researchPath(researchDocumentId)}/status`,
      { method: "PATCH", body: JSON.stringify({ submission_status }) },
      fetcher,
    )
  ).data;
}

export async function archiveInternalResearch(
  researchDocumentId: string | number,
  visibility: InternalResearchResource["visibility"],
  fetcher: ApiFetch = globalThis.fetch,
): Promise<InternalResearchResource> {
  return (
    await apiRequest<{ data: InternalResearchResource }>(
      `${researchPath(researchDocumentId)}/archive`,
      { method: "POST", body: JSON.stringify({ visibility }) },
      fetcher,
    )
  ).data;
}

export async function listResearchRevisions(
  researchDocumentId: string | number,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<ResearchRevisionResource[]> {
  const response = await apiRequest<{ data: ResearchRevisionResource[] }>(
    `${researchPath(researchDocumentId)}/revisions`,
    undefined,
    fetcher,
  );
  return response.data;
}

export async function getResearchPeople(
  researchDocumentId: string | number,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<ResearchPeopleResource> {
  return (
    await apiRequest<{ data: ResearchPeopleResource }>(
      `${researchPath(researchDocumentId)}/people`,
      undefined,
      fetcher,
    )
  ).data;
}

export async function requestResearchRevision(
  researchDocumentId: string | number,
  input: { revision_remarks: string; document_file_id?: number | null },
  fetcher: ApiFetch = globalThis.fetch,
): Promise<ResearchRevisionResource> {
  return (
    await apiRequest<{ data: ResearchRevisionResource }>(
      `${researchPath(researchDocumentId)}/revisions`,
      { method: "POST", body: JSON.stringify(input) },
      fetcher,
    )
  ).data;
}

export async function resubmitResearchRevision(
  researchDocumentId: string | number,
  revisionId: string | number,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<ResearchRevisionResource> {
  return (
    await apiRequest<{ data: ResearchRevisionResource }>(
      `${researchPath(researchDocumentId)}/revisions/${encodeURIComponent(String(revisionId))}/resubmit`,
      { method: "PATCH", body: JSON.stringify({}) },
      fetcher,
    )
  ).data;
}

export async function listTitleValidations(
  researchDocumentId: string | number,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<TitleValidationResource[]> {
  const response = await apiRequest<{ data: TitleValidationResource[] }>(
    `${researchPath(researchDocumentId)}/validation`,
    undefined,
    fetcher,
  );
  return response.data;
}

export async function requestTitleValidation(
  researchDocumentId: string | number,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<TitleValidationResource> {
  return (
    await apiRequest<{ data: TitleValidationResource }>(
      `${researchPath(researchDocumentId)}/validation`,
      { method: "POST", body: JSON.stringify({}) },
      fetcher,
    )
  ).data;
}

export async function recommendResearchTitle(
  researchDocumentId: string | number,
  input: {
    validation_status: Exclude<
      TitleValidationResource["validation_status"],
      "pending"
    >;
    adviser_remarks?: string;
    similarity_result_id?: number | null;
  },
  fetcher: ApiFetch = globalThis.fetch,
): Promise<TitleValidationResource> {
  return (
    await apiRequest<{ data: TitleValidationResource }>(
      `${researchPath(researchDocumentId)}/recommendation`,
      { method: "POST", body: JSON.stringify(input) },
      fetcher,
    )
  ).data;
}

export async function updateTitleValidation(
  researchDocumentId: string | number,
  validationId: string | number,
  input: Pick<TitleValidationResource, "validation_status"> & {
    adviser_remarks?: string;
    similarity_result_id?: number | null;
  },
  fetcher: ApiFetch = globalThis.fetch,
): Promise<TitleValidationResource> {
  return (
    await apiRequest<{ data: TitleValidationResource }>(
      `${researchPath(researchDocumentId)}/validation/${encodeURIComponent(String(validationId))}`,
      { method: "PATCH", body: JSON.stringify(input) },
      fetcher,
    )
  ).data;
}

export async function listResearchAuthors(
  researchDocumentId: string | number,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<ResearchAuthorResource[]> {
  return (
    await apiRequest<{ data: ResearchAuthorResource[] }>(
      `${researchPath(researchDocumentId)}/authors`,
      undefined,
      fetcher,
    )
  ).data;
}

export async function replaceResearchAuthors(
  researchDocumentId: string | number,
  authors: ResearchAuthorInput[],
  fetcher: ApiFetch = globalThis.fetch,
): Promise<ResearchAuthorResource[]> {
  return (
    await apiRequest<{ data: ResearchAuthorResource[] }>(
      `${researchPath(researchDocumentId)}/authors`,
      { method: "PUT", body: JSON.stringify({ authors }) },
      fetcher,
    )
  ).data;
}

export async function listReviewAssignments(
  researchDocumentId: string | number,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<ReviewAssignmentResource[]> {
  return (
    await apiRequest<{ data: ReviewAssignmentResource[] }>(
      `${researchPath(researchDocumentId)}/reviewers`,
      undefined,
      fetcher,
    )
  ).data;
}

export async function replaceReviewAssignments(
  researchDocumentId: string | number,
  reviewers: ReviewAssignmentInput[],
  fetcher: ApiFetch = globalThis.fetch,
): Promise<ReviewAssignmentResource[]> {
  return (
    await apiRequest<{ data: ReviewAssignmentResource[] }>(
      `${researchPath(researchDocumentId)}/reviewers`,
      { method: "PUT", body: JSON.stringify({ reviewers }) },
      fetcher,
    )
  ).data;
}

export async function listResearchFiles(
  researchDocumentId: string | number,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<DocumentFileResource[]> {
  return (
    await apiRequest<{ data: DocumentFileResource[] }>(
      `${researchPath(researchDocumentId)}/files`,
      undefined,
      fetcher,
    )
  ).data;
}

export async function listResearchFolders(
  researchDocumentId: string | number,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<string[]> {
  return (
    await apiRequest<{ data: string[] }>(
      `${researchPath(researchDocumentId)}/folders`,
      undefined,
      fetcher,
    )
  ).data;
}

export function researchFileDownloadUrl(
  researchDocumentId: string | number,
  fileId: string | number,
) {
  return `${researchPath(researchDocumentId)}/files/${encodeURIComponent(String(fileId))}/download`;
}

export function researchFilePreviewUrl(
  researchDocumentId: string | number,
  fileId: string | number,
) {
  return `${researchPath(researchDocumentId)}/files/${encodeURIComponent(String(fileId))}/preview`;
}

export function repositoryDownloadUrl(researchDocumentId: string | number) {
  return `/api/repository/${encodeURIComponent(String(researchDocumentId))}/download`;
}

export async function uploadResearchFile(
  researchDocumentId: string | number,
  file: File,
  documentType: DocumentFileResource["document_type"],
  relativePathOrFetcher?: string | null | ApiFetch,
  uploadPurpose?: DocumentFileResource["upload_purpose"],
  fetcher: ApiFetch = globalThis.fetch,
): Promise<DocumentFileResource> {
  const relativePath =
    typeof relativePathOrFetcher === "string" ? relativePathOrFetcher : null;
  const actualFetcher =
    typeof relativePathOrFetcher === "function"
      ? relativePathOrFetcher
      : fetcher;
  const body = new FormData();
  body.append("file", file);
  body.append("document_type", documentType);
  if (relativePath?.trim()) body.append("relative_path", relativePath.trim());
  if (uploadPurpose) body.append("upload_purpose", uploadPurpose);
  return (
    await apiRequest<{ data: DocumentFileResource }>(
      `${researchPath(researchDocumentId)}/files`,
      { method: "POST", body },
      actualFetcher,
    )
  ).data;
}

export async function renameResearchFile(
  researchDocumentId: string | number,
  fileId: string | number,
  originalFilename: string,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<DocumentFileResource> {
  return (
    await apiRequest<{ data: DocumentFileResource }>(
      `${researchPath(researchDocumentId)}/files/${encodeURIComponent(String(fileId))}`,
      {
        method: "PATCH",
        body: JSON.stringify({ original_filename: originalFilename }),
      },
      fetcher,
    )
  ).data;
}

export async function deleteResearchFile(
  researchDocumentId: string | number,
  fileId: string | number,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<void> {
  await apiRequest<void>(
    `${researchPath(researchDocumentId)}/files/${encodeURIComponent(String(fileId))}`,
    { method: "DELETE", body: "{}" },
    fetcher,
  );
}

export async function listFeedback(
  researchDocumentId: string | number,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<FeedbackResource[]> {
  return (
    await apiRequest<{ data: FeedbackResource[] }>(
      `${researchPath(researchDocumentId)}/feedback`,
      undefined,
      fetcher,
    )
  ).data;
}

export async function createFeedback(
  researchDocumentId: string | number,
  input: FeedbackInput,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<FeedbackResource> {
  const body =
    input.attachment instanceof File
      ? (() => {
          const form = new FormData();
          form.append("comment", input.comment);
          form.append("feedback_type", input.feedback_type);
          if (input.document_file_id != null) {
            form.append("document_file_id", String(input.document_file_id));
          }
          form.append("attachment", input.attachment);
          return form;
        })()
      : JSON.stringify(input);
  return (
    await apiRequest<{ data: FeedbackResource }>(
      `${researchPath(researchDocumentId)}/feedback`,
      { method: "POST", body },
      fetcher,
    )
  ).data;
}

export function feedbackAttachmentDownloadUrl(
  researchDocumentId: string | number,
  feedbackId: string | number,
) {
  return `${researchPath(researchDocumentId)}/feedback/${encodeURIComponent(String(feedbackId))}/attachment`;
}

export async function listPdfAnnotations(
  researchDocumentId: string | number,
  fileId: string | number,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<PdfAnnotationResource[]> {
  return (
    await apiRequest<{ data: PdfAnnotationResource[] }>(
      `${researchPath(researchDocumentId)}/files/${encodeURIComponent(String(fileId))}/annotations`,
      undefined,
      fetcher,
    )
  ).data;
}

export async function createPdfAnnotation(
  researchDocumentId: string | number,
  fileId: string | number,
  input: PdfAnnotationInput,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<PdfAnnotationResource> {
  return (
    await apiRequest<{ data: PdfAnnotationResource }>(
      `${researchPath(researchDocumentId)}/files/${encodeURIComponent(String(fileId))}/annotations`,
      { method: "POST", body: JSON.stringify(input) },
      fetcher,
    )
  ).data;
}

export async function updateFeedbackStatus(
  researchDocumentId: string | number,
  feedbackId: string | number,
  feedback_status: "open" | "resolved",
  fetcher: ApiFetch = globalThis.fetch,
): Promise<FeedbackResource> {
  return (
    await apiRequest<{ data: FeedbackResource }>(
      `${researchPath(researchDocumentId)}/feedback/${encodeURIComponent(String(feedbackId))}`,
      { method: "PATCH", body: JSON.stringify({ feedback_status }) },
      fetcher,
    )
  ).data;
}

export async function recordResearcherFeedbackAction(
  researchDocumentId: string | number,
  feedbackId: string | number,
  input: { action: "acknowledge" | "address"; remarks?: string },
  fetcher: ApiFetch = globalThis.fetch,
): Promise<FeedbackResource> {
  return (
    await apiRequest<{ data: FeedbackResource }>(
      `${researchPath(researchDocumentId)}/feedback/${encodeURIComponent(String(feedbackId))}/researcher-action`,
      { method: "PATCH", body: JSON.stringify(input) },
      fetcher,
    )
  ).data;
}

export async function listMonitoringLogs(
  researchDocumentId: string | number,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<MonitoringLogResource[]> {
  return (
    await apiRequest<{ data: MonitoringLogResource[] }>(
      `${researchPath(researchDocumentId)}/monitoring`,
      undefined,
      fetcher,
    )
  ).data;
}

export async function reportResearchProgress(
  researchDocumentId: string | number,
  input: {
    progress_status: "on_track" | "at_risk" | "delayed" | "completed";
    remarks: string;
    activity_date?: string;
  },
  fetcher: ApiFetch = globalThis.fetch,
): Promise<MonitoringLogResource> {
  return (
    await apiRequest<{ data: MonitoringLogResource }>(
      `${researchPath(researchDocumentId)}/monitoring`,
      { method: "POST", body: JSON.stringify(input) },
      fetcher,
    )
  ).data;
}

export async function authenticateWithGoogle(credential: string) {
  return (
    await apiRequest<SessionResponse>("/api/auth/google", {
      method: "POST",
      body: JSON.stringify({ credential }),
    })
  ).user;
}

export async function logout() {
  await apiRequest<void>("/api/auth/logout", { method: "POST" });
}

export async function listProvisionedAccounts(
  endpoint:
    | "/api/admin/accounts"
    | "/api/admin/coordinators"
    | "/api/coordinator/instructors",
  fetcher: ApiFetch = globalThis.fetch,
) {
  return (
    await apiRequest<{ users: UserSession[] }>(endpoint, undefined, fetcher)
  ).users;
}

export async function getNotificationUnreadCount(
  signal?: AbortSignal,
): Promise<number> {
  const response = await apiRequest<{ unread_count: number }>(
    "/api/notifications/unread-count",
    { signal },
  );
  return response.unread_count;
}

export async function listNotifications(
  signal?: AbortSignal,
): Promise<NotificationResource[]> {
  const notifications: NotificationResource[] = [];
  let next: string | null = "/api/notifications";
  const maxPages = 100;

  for (let page = 0; next && page < maxPages; page += 1) {
    signal?.throwIfAborted();
    const response = await apiRequest<{
      data?: NotificationResource[];
      links?: { next?: string | null };
    }>(next, { signal });
    notifications.push(...(response.data ?? []));
    next = normalizeNextPath(response.links?.next ?? null);
  }

  return notifications;
}

export async function markNotificationRead(
  id: string,
): Promise<NotificationResource> {
  return (
    await apiRequest<{ data: NotificationResource }>(
      `/api/notifications/${encodeURIComponent(id)}/read`,
      { method: "PATCH" },
    )
  ).data;
}

export async function deleteNotification(id: string): Promise<void> {
  await apiRequest<void>(`/api/notifications/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export async function clearAllNotifications(): Promise<void> {
  await apiRequest<void>("/api/notifications", {
    method: "DELETE",
  });
}

export async function provisionAccount(
  endpoint:
    | "/api/admin/accounts"
    | "/api/admin/coordinators"
    | "/api/coordinator/instructors",
  email: string,
  role?: RequestableRole,
  institute?: string,
  fetcher: ApiFetch = globalThis.fetch,
) {
  return (
    await apiRequest<SessionResponse>(
      endpoint,
      {
        method: "POST",
        body: JSON.stringify({
          email,
          ...(role ? { role } : {}),
          ...(institute ? { institute } : {}),
        }),
      },
      fetcher,
    )
  ).user;
}

/** Lists coordinator accounts from the administrator-only endpoint. */
export function listAdminCoordinators(
  fetcher: ApiFetch = globalThis.fetch,
): Promise<UserSession[]> {
  return listProvisionedAccounts("/api/admin/coordinators", fetcher);
}

/** Provisions one coordinator account through the administrator-only endpoint. */
export function provisionCoordinator(
  email: string,
  institute: string,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<UserSession> {
  return provisionAccount(
    "/api/admin/coordinators",
    email,
    undefined,
    institute,
    fetcher,
  );
}

export function listAdminProvisionedAccounts(
  fetcher: ApiFetch = globalThis.fetch,
): Promise<UserSession[]> {
  return listProvisionedAccounts("/api/admin/accounts", fetcher);
}

export function provisionAdminAccount(
  email: string,
  role: RequestableRole,
  institute?: string,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<UserSession> {
  return provisionAccount(
    "/api/admin/accounts",
    email,
    role,
    institute,
    fetcher,
  );
}

function adminQuery(
  path: string,
  values: Record<string, string | number | undefined>,
) {
  const query = new URLSearchParams();
  Object.entries(values).forEach(([key, value]) => {
    if (value !== undefined && value !== "") query.set(key, String(value));
  });
  const serialized = query.toString();
  return serialized ? `${path}?${serialized}` : path;
}

function officeRepositoryPath(researchDocumentId?: string | number) {
  const base = "/api/office/repository";
  return researchDocumentId === undefined
    ? base
    : `${base}/${encodeURIComponent(String(researchDocumentId))}`;
}

/** Lists one server-defined repository bucket. This endpoint is shared by Admin and Research Office. */
export function listOfficeRepository(
  input: OfficeRepositoryListInput = {},
  fetcher: ApiFetch = globalThis.fetch,
  signal?: AbortSignal,
): Promise<OfficeRepositoryListResponse> {
  // The recycle bucket's server-defined order is by removal time. `updated_at`
  // is not a meaningful replacement for that order and is not a supported
  // default sort for this bucket.
  const omitRecycleDefaultSort =
    input.bucket === "recycle" && input.sort === "updated_at";
  return apiRequest(
    adminQuery(officeRepositoryPath(), {
      bucket: input.bucket ?? "ongoing",
      search: input.search?.trim(),
      institute: input.institute,
      publication_year: input.publication_year,
      sort: omitRecycleDefaultSort ? undefined : input.sort,
      direction: omitRecycleDefaultSort ? undefined : input.direction,
      page: input.page,
      per_page: input.per_page,
    }),
    { signal },
    fetcher,
  );
}

export async function getOfficeRepositoryDetail(
  researchDocumentId: string | number,
  fetcher: ApiFetch = globalThis.fetch,
  signal?: AbortSignal,
): Promise<OfficeRepositoryDetailResource> {
  return (
    await apiRequest<{ data: OfficeRepositoryDetailResource }>(
      officeRepositoryPath(researchDocumentId),
      { signal },
      fetcher,
    )
  ).data;
}

export async function listOfficeAuthorAccounts(
  search: string,
  fetcher: ApiFetch = globalThis.fetch,
  signal?: AbortSignal,
): Promise<OfficeAuthorAccount[]> {
  return (
    await apiRequest<{ data: OfficeAuthorAccount[] }>(
      adminQuery("/api/office/author-accounts", { search: search.trim() }),
      { signal },
      fetcher,
    )
  ).data;
}

export async function updateOfficeRepository(
  researchDocumentId: string | number,
  input: OfficeRepositoryUpdateInput,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<OfficeRepositoryDetailResource> {
  return (
    await apiRequest<{ data: OfficeRepositoryDetailResource }>(
      officeRepositoryPath(researchDocumentId),
      { method: "PATCH", body: JSON.stringify(input) },
      fetcher,
    )
  ).data;
}

export async function deleteOfficeRepository(
  researchDocumentId: string | number,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<void> {
  await apiRequest<void>(
    officeRepositoryPath(researchDocumentId),
    { method: "DELETE" },
    fetcher,
  );
}

export async function restoreOfficeRepository(
  researchDocumentId: string | number,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<OfficeRepositoryDetailResource> {
  return (
    await apiRequest<{ data: OfficeRepositoryDetailResource }>(
      `${officeRepositoryPath(researchDocumentId)}/restore`,
      { method: "POST", body: JSON.stringify({}) },
      fetcher,
    )
  ).data;
}

export function listAdminUsers(
  input: {
    search?: string;
    role?: AdminRole;
    access_status?: AccessStatus;
    page?: number;
    per_page?: number;
    sort?:
      | "last_name"
      | "email"
      | "role"
      | "access_status"
      | "last_login_at"
      | "created_at";
    direction?: "asc" | "desc";
  } = {},
  fetcher: ApiFetch = globalThis.fetch,
): Promise<UserDirectoryResponse<AdminUserResource>> {
  return apiRequest(adminQuery("/api/admin/users", input), undefined, fetcher);
}

export async function updateAdminUser(
  id: string,
  input: Partial<
    Pick<AdminUserResource, "role" | "access_status" | "institute">
  >,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<AdminUserResource> {
  return (
    await apiRequest<{ data: AdminUserResource }>(
      `/api/admin/users/${encodeURIComponent(id)}`,
      { method: "PATCH", body: JSON.stringify(input) },
      fetcher,
    )
  ).data;
}

export async function deleteAdminUser(
  id: string,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<void> {
  await apiRequest<void>(
    `/api/admin/users/${encodeURIComponent(id)}`,
    { method: "DELETE" },
    fetcher,
  );
}

export function listAdminAuditLogs(
  input: {
    action?: string;
    actor_id?: string;
    created_from?: string;
    created_to?: string;
    sort?: "actor" | "action" | "subject" | "created_at";
    direction?: "asc" | "desc";
    page?: number;
    per_page?: number;
  } = {},
  fetcher: ApiFetch = globalThis.fetch,
): Promise<LaravelPaginatedResponse<AdminAuditLogResource>> {
  return apiRequest(
    adminQuery("/api/admin/audit-logs", input),
    undefined,
    fetcher,
  );
}

export function listUserLogs(
  input: {
    search?: string;
    created_from?: string;
    created_to?: string;
    sort?: "action" | "subject" | "created_at";
    direction?: "asc" | "desc";
    page?: number;
  } = {},
  fetcher: ApiFetch = globalThis.fetch,
): Promise<LaravelPaginatedResponse<AdminAuditLogResource>> {
  return apiRequest(adminQuery("/api/user-logs", input), undefined, fetcher);
}

export async function getSystemStatus(
  fetcher: ApiFetch = globalThis.fetch,
): Promise<SystemStatusResource> {
  return (
    await apiRequest<{ data: SystemStatusResource }>(
      "/api/admin/system-status",
      undefined,
      fetcher,
    )
  ).data;
}

export interface PublicResearchResource {
  id: string | number;
  title: string;
  authors: Array<{
    author_name: string;
    author_order: number;
    is_corresponding_author: boolean;
  }>;
  publication_year?: number | string;
  year?: number | string;
  institution_name?: string;
  institution_location?: string;
  institute?: string;
  degree_program?: string;
  sdgs?: SdgResource[];
  abstract?: string;
  keywords?: string[] | string | null;
  research_stage?: string;
  manuscript_date_label?: string;
  abstract_provenance?: string;
  query_title_similarity_score?: string | null;
  query_title_similarity_percentage?: string | null;
  query_content_similarity_score?: string | null;
  query_content_similarity_percentage?: string | null;
  query_similarity_score?: string | null;
  query_similarity_percentage?: string | null;
  title_similarity_score?: string | null;
  title_similarity_percentage?: string | null;
  title_weight?: string | null;
  title_weighted_contribution?: string | null;
  content_similarity_score?: string | null;
  content_similarity_percentage?: string | null;
  content_weight?: string | null;
  content_weighted_contribution?: string | null;
  overall_similarity_score?: string | null;
  overall_similarity_percentage?: string | null;
  classification?: "low" | "moderate" | "high" | null;
  overall_flagged?: boolean;
  title_match_alert?: boolean;
  adviser_review_required?: boolean;
  flag_reason?:
    | "overall_high_similarity"
    | "near_exact_title_match"
    | "overall_and_title_match"
    | "not_flagged";
  algorithm_version?: string | null;
  analyzed_at?: string | null;
  score_status?: "scored" | "content_unavailable" | null;
  matched_terms?: string[] | null;
  fasttext_support_score?: string | null;
  has_downloadable_manuscript?: boolean;
}

/** A public repository result ranked by the submitted query's similarity score. */
export interface PublicRepositorySimilarityResource extends PublicResearchResource {
  query_title_similarity_score: string | null;
  query_title_similarity_percentage: string | null;
  query_content_similarity_score: string | null;
  query_content_similarity_percentage: string | null;
  query_similarity_score: string | null;
  query_similarity_percentage: string | null;
  title_similarity_score: string | null;
  title_similarity_percentage: string | null;
  title_weight: string | null;
  title_weighted_contribution: string | null;
  content_similarity_score: string | null;
  content_similarity_percentage: string | null;
  content_weight: string | null;
  content_weighted_contribution: string | null;
  overall_similarity_score: string | null;
  overall_similarity_percentage: string | null;
  classification: "low" | "moderate" | "high" | null;
  overall_flagged: boolean;
  title_match_alert: boolean;
  adviser_review_required: boolean;
  flag_reason:
    | "overall_high_similarity"
    | "near_exact_title_match"
    | "overall_and_title_match"
    | "not_flagged";
  algorithm_version: string | null;
  analyzed_at: string | null;
  score_status: "scored" | "content_unavailable" | null;
  /** Query terms shared with the archived title or indexed manuscript. */
  matched_terms?: string[] | null;
  /** Private, short-lived capability returned only from a content upload. */
  comparison?: {
    id: string;
    selection_token: string | null;
    rank: number;
  } | null;
  comparison_availability?: {
    available: boolean;
    reason: "evidence_unavailable" | "context_unavailable" | null;
  };
}

export interface PublicRepositorySimilarityResponse {
  data?: PublicRepositorySimilarityResource[];
  links?: LaravelPaginationLinks;
  meta?: LaravelPaginationMeta;
}

export interface ContentUploadSimilarityResult {
  matches: ResearchRecord[];
  fileName: string;
  diagnostics: ContentUploadFileDiagnostic[];
  extractedText: string;
    comparison: ContentComparisonContext | null;
    candidateSelections: Record<string, ContentComparisonCandidateSelection>;
    comparisonAvailability: Record<string, { available: boolean; reason: string | null }>;
}

export interface ContentComparisonContext {
  id: string;
  defaultCandidateId: string | null;
}

export interface ContentComparisonCandidateSelection {
  token: string;
  rank: number;
}

export interface ContentComparisonLocation {
  start_offset: number;
  end_offset: number;
  line_start: number;
  line_end: number;
  chapter?: number;
}

export interface ContentComparisonPassage {
  type: "exact" | "partial";
  source: ContentComparisonLocation;
  candidate: ContentComparisonLocation;
  evidence_score?: number;
}

export interface ContentComparisonSelectionResult {
  comparisonId: string;
  selectionCorrelation: string;
  selectedCandidate: {
    id: string;
    title: string | null;
    publicationYear: number | null;
    classification: "low" | "moderate" | "high" | null;
    overallSimilarityPercentage: string | null;
    rank: number;
  };
  sourceText: string;
  candidateText: string;
  passages: ContentComparisonPassage[];
}

export interface ContentUploadFileDiagnostic {
  index: number;
  status: "included" | "excluded" | "duplicate" | "error";
  reason: string | null;
  extractionSuccess: boolean;
  textLength: number;
  detectedChapters: number[];
  kind: "manuscript" | "supporting_document" | "unknown";
  eligible: boolean;
  extractedText: string | null;
}

export interface PublicRepositorySimilaritySearch {
  q: string;
  page?: number;
  yearFrom?: string | number;
  yearTo?: string | number;
  institute?: string;
  sdgIds?: number[];
  sort?: "relevance" | "newest" | "oldest";
  perPage?: number;
}

export async function clearUserLogs(
  fetcher: ApiFetch = globalThis.fetch,
): Promise<void> {
  await apiRequest<void>(
    "/api/user-logs/clear",
    {
      method: "POST",
      body: JSON.stringify({}),
    },
    fetcher,
  );
}

function toAuthors(authors: PublicResearchResource["authors"]) {
  return [...authors]
    .sort((first, second) => first.author_order - second.author_order)
    .map((author) => author.author_name)
    .join(", ");
}

function toKeywords(keywords: PublicResearchResource["keywords"]) {
  if (Array.isArray(keywords)) return keywords;
  return keywords
    ? keywords
        .split(",")
        .map((keyword) => keyword.trim())
        .filter(Boolean)
    : [];
}

function toResearchStage(researchStage?: string) {
  return (researchStage ?? "Not specified")
    .split("_")
    .map((word) => word[0]?.toUpperCase() + word.slice(1))
    .join(" ");
}

export function toResearchRecord(
  resource: PublicResearchResource,
): ResearchRecord {
  const institute = resource.institute ?? "";
  const degreeProgram = resource.degree_program ?? "";
  return {
    id: String(resource.id),
    title: resource.title,
    authors: toAuthors(resource.authors),
    authorNames: [...resource.authors]
      .sort((first, second) => first.author_order - second.author_order)
      .map((author) => author.author_name),
    year: Number(resource.publication_year ?? resource.year ?? 0),
    institutionName: resource.institution_name ?? "",
    institutionLocation: resource.institution_location,
    institute,
    degreeProgram,
    program: degreeProgram,
    sdgs: resource.sdgs ?? [],
    abstract: resource.abstract ?? "",
    keywords: toKeywords(resource.keywords),
    researchStage: toResearchStage(resource.research_stage),
    manuscriptDate: resource.manuscript_date_label,
    abstractProvenance: resource.abstract_provenance,
    queryTitleSimilarityScore: resource.query_title_similarity_score,
    queryTitleSimilarityPercentage: resource.query_title_similarity_percentage,
    queryContentSimilarityScore: resource.query_content_similarity_score,
    queryContentSimilarityPercentage:
      resource.query_content_similarity_percentage,
    querySimilarityScore: resource.query_similarity_score,
    querySimilarityPercentage: resource.query_similarity_percentage,
    titleSimilarityScore: resource.title_similarity_score,
    titleSimilarityPercentage: resource.title_similarity_percentage,
    titleWeight: resource.title_weight,
    titleWeightedContribution: resource.title_weighted_contribution,
    contentSimilarityScore: resource.content_similarity_score,
    contentSimilarityPercentage: resource.content_similarity_percentage,
    contentWeight: resource.content_weight,
    contentWeightedContribution: resource.content_weighted_contribution,
    overallSimilarityScore: resource.overall_similarity_score,
    overallSimilarityPercentage: resource.overall_similarity_percentage,
    classification: resource.classification,
    overallFlagged: resource.overall_flagged,
    titleMatchAlert: resource.title_match_alert,
    adviserReviewRequired: resource.adviser_review_required,
    flagReason: resource.flag_reason,
    algorithmVersion: resource.algorithm_version,
    analyzedAt: resource.analyzed_at,
    scoreStatus: resource.score_status,
    matchedTerms: resource.matched_terms ?? null,
    fastTextSupportScore: resource.fasttext_support_score ?? null,
    hasDownloadableManuscript: resource.has_downloadable_manuscript ?? false,
  };
}

export async function listPublicResearch(
  fetcher: ApiFetch = globalThis.fetch,
): Promise<ResearchRecord[]> {
  const records: ResearchRecord[] = [];
  let next: string | null = "/api/repository?per_page=1000";
  const maxPages = 100;

  for (let page = 0; next && page < maxPages; page += 1) {
    const response = await apiRequest<{
      data?: PublicResearchResource[];
      links?: { next?: string | null };
    }>(next, undefined, fetcher);
    records.push(...(response.data ?? []).map(toResearchRecord));
    next = normalizeNextPath(response.links?.next ?? null);
  }

  return records;
}

export async function getPublicResearch(
  researchDocumentId: string | number,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<ResearchRecord> {
  const response = await apiRequest<{ data: PublicResearchResource }>(
    `/api/repository/${encodeURIComponent(String(researchDocumentId))}`,
    undefined,
    fetcher,
  );

  return toResearchRecord(response.data);
}

/**
 * Server-side public repository search.
 *
 * Unlike `listPublicResearch`, this delegates matching and filtering to Laravel,
 * which compares the query against titles, abstracts, keywords, and author names
 * and applies the author, keyword, and year filters in SQL. Callers therefore
 * never need to download the whole catalog to filter it in the browser.
 */
export type PublicResearchFilters = {
  q?: string;
  author?: string;
  keywords?: string;
  institute?: string;
  sdgIds?: number[];
  year?: string | number;
  yearFrom?: string | number;
  yearTo?: string | number;
  sort?: "relevance" | "newest" | "oldest" | "id_asc" | "id_desc";
  perPage?: number;
  page?: number;
};

export async function searchPublicResearch(
  filters: PublicResearchFilters = {},
  fetcher: ApiFetch = globalThis.fetch,
  signal?: AbortSignal,
): Promise<LaravelPaginatedResponse<ResearchRecord>> {
  const params = new URLSearchParams();
  const append = (name: string, value: string | number | undefined) => {
    const normalized =
      typeof value === "number" ? String(value) : value?.trim();
    if (normalized) params.set(name, normalized);
  };

  append("q", filters.q);
  append("author", filters.author);
  append("keywords", filters.keywords);
  append("institute", filters.institute);
  filters.sdgIds?.forEach((id) => params.append("sdg_ids[]", String(id)));
  append("year", filters.year);
  append("year_from", filters.yearFrom);
  append("year_to", filters.yearTo);
  append("sort", filters.sort);
  params.set("per_page", String(filters.perPage ?? 50));
  params.set("page", String(filters.page ?? 1));
  const response = await apiRequest<{
    data?: PublicResearchResource[];
    links: LaravelPaginationLinks;
    meta: LaravelPaginationMeta;
  }>(`/api/repository?${params.toString()}`, { signal }, fetcher);

  return {
    data: (response.data ?? []).map(toResearchRecord),
    links: response.links ?? {
      first: null,
      last: null,
      prev: null,
      next: null,
    },
    meta: response.meta ?? {
      current_page: filters.page ?? 1,
      from: response.data?.length ? 1 : null,
      last_page: 1,
      links: [],
      path: "/api/repository",
      per_page: filters.perPage ?? 50,
      to: response.data?.length || null,
      total: response.data?.length ?? 0,
    },
  };
}

export async function searchArchivedRoleRepository(
  filters: Pick<PublicResearchFilters, "q" | "year" | "perPage" | "page"> = {},
  fetcher: ApiFetch = globalThis.fetch,
  signal?: AbortSignal,
): Promise<LaravelPaginatedResponse<ResearchRecord> & { years: number[] }> {
  const params = new URLSearchParams();
  const query = filters.q?.trim();
  if (query) params.set("q", query);
  if (filters.year !== undefined && String(filters.year).trim() !== "") {
    params.set("year", String(filters.year));
  }
  params.set("per_page", String(filters.perPage ?? 25));
  params.set("page", String(filters.page ?? 1));
  const response = await apiRequest<{
    data?: PublicResearchResource[];
    links: LaravelPaginationLinks;
    meta: LaravelPaginationMeta;
    filters?: { years?: number[] };
  }>(`/api/archived-repository?${params.toString()}`, { signal }, fetcher);

  return {
    data: (response.data ?? []).map(toResearchRecord),
    links: response.links,
    meta: response.meta,
    years: response.filters?.years ?? [],
  };
}

/**
 * Requests public, algorithm-ranked repository matches for one submitted query.
 * The returned order is the server's ranking and must remain unchanged by callers.
 */
export async function searchPublicResearchBySimilarity(
  search: string | PublicRepositorySimilaritySearch,
  fetcher: ApiFetch = globalThis.fetch,
  signal?: AbortSignal,
): Promise<LaravelPaginatedResponse<ResearchRecord>> {
  const input = typeof search === "string" ? { q: search } : search;
  const body = {
    q: input.q,
    ...(input.page && input.page > 1 ? { page: input.page } : {}),
    ...(input.yearFrom ? { year_from: Number(input.yearFrom) } : {}),
    ...(input.yearTo ? { year_to: Number(input.yearTo) } : {}),
    ...(input.institute ? { institute: input.institute } : {}),
    ...(input.sdgIds?.length ? { sdg_ids: input.sdgIds } : {}),
    ...(input.sort && input.sort !== "relevance" ? { sort: input.sort } : {}),
    ...(input.perPage ? { per_page: input.perPage } : {}),
  };
  const response = await apiRequest<PublicRepositorySimilarityResponse>(
    "/api/repository/similarity",
    {
      method: "POST",
      body: JSON.stringify(body),
      signal,
    },
    fetcher,
  );
  const records = (response.data ?? []).map(toResearchRecord);
  const fallbackMeta: LaravelPaginationMeta = {
    current_page: input.page ?? 1,
    from:
      records.length > 0
        ? ((input.page ?? 1) - 1) * (input.perPage ?? 10) + 1
        : null,
    last_page: 1,
    links: [],
    path: "/api/repository/similarity",
    per_page: input.perPage ?? 10,
    to:
      records.length > 0
        ? ((input.page ?? 1) - 1) * (input.perPage ?? 10) + records.length
        : null,
    total: records.length,
  };
  return {
    data: records,
    links: response.links ?? {
      first: null,
      last: null,
      prev: null,
      next: null,
    },
    meta: response.meta ?? fallbackMeta,
  };
}

/**
 * Scores a typed title or keywords against the archived repository for an
 * authenticated account, without requiring an existing research record.
 *
 * This is the pre-submission duplicate check. It writes nothing, and its per
 * account rate limit is high enough to refine a proposed title repeatedly,
 * unlike the sessionless public endpoint.
 */
export async function checkTitleQuerySimilarity(
  q: string,
  fetcher: ApiFetch = globalThis.fetch,
  signal?: AbortSignal,
): Promise<ResearchRecord[]> {
  const response = await apiRequest<PublicRepositorySimilarityResponse>(
    "/api/similarity/query",
    { method: "POST", body: JSON.stringify({ q }), signal },
    fetcher,
  );
  return (response.data ?? []).map(toResearchRecord);
}

export async function checkContentQuerySimilarity(
  q: string,
  fetcher: ApiFetch = globalThis.fetch,
  signal?: AbortSignal,
): Promise<ResearchRecord[]> {
  const response = await apiRequest<PublicRepositorySimilarityResponse>(
    "/api/similarity/content-query",
    { method: "POST", body: JSON.stringify({ q }), signal },
    fetcher,
  );
  return (response.data ?? []).map(toResearchRecord);
}

export async function checkContentUploadSimilarity(
  files: File[],
  fetcher: ApiFetch = globalThis.fetch,
  signal?: AbortSignal,
): Promise<ContentUploadSimilarityResult> {
  const body = new FormData();
  if (files.length === 1) {
    body.append("file", files[0]);
    body.append("mode", "file");
  } else {
    body.append("mode", "folder");
    files.forEach((file) => body.append("files[]", file));
  }
  const response = await apiRequest<
    PublicRepositorySimilarityResponse & {
      file_name?: string;
      extracted_text?: string;
      comparison?: {
        id: string;
        default_candidate_id?: number | string | null;
      } | null;
      file_diagnostics?: Array<{
        index: number;
        status: ContentUploadFileDiagnostic["status"];
        reason: string | null;
        extraction_success: boolean;
        text_length: number;
        detected_chapters: number[];
        kind: ContentUploadFileDiagnostic["kind"];
        eligible: boolean;
        extracted_text?: string | null;
      }>;
    }
  >(
    "/api/similarity/content-upload",
    { method: "POST", body, signal },
    fetcher,
  );
  const candidateSelections = Object.fromEntries(
    (response.data ?? []).flatMap((item) => {
      const comparison = item.comparison;
      return comparison?.selection_token
        ? [[String(item.id), { token: comparison.selection_token, rank: comparison.rank }]]
        : [];
    }),
  );
  const comparisonAvailability = Object.fromEntries(
    (response.data ?? []).map((item) => [
      String(item.id),
      item.comparison_availability ?? {
        available: Boolean(item.comparison?.selection_token),
        reason: item.comparison?.selection_token ? null : "evidence_unavailable",
      },
    ]),
  );
  return {
    matches: (response.data ?? []).map(toResearchRecord),
    fileName:
      response.file_name ??
      (files.length === 1 ? files[0].name : `${files.length} PDF files`),
    diagnostics: (response.file_diagnostics ?? []).map((item) => ({
      index: item.index,
      status: item.status,
      reason: item.reason,
      extractionSuccess: item.extraction_success,
      textLength: item.text_length,
      detectedChapters: item.detected_chapters,
      kind: item.kind,
      eligible: item.eligible,
      extractedText: item.extracted_text ?? null,
    })),
    extractedText: response.extracted_text ?? "",
    comparison: response.comparison
      ? {
          id: response.comparison.id,
          defaultCandidateId:
            response.comparison.default_candidate_id === null ||
            response.comparison.default_candidate_id === undefined
              ? null
              : String(response.comparison.default_candidate_id),
        }
      : null,
    candidateSelections,
    comparisonAvailability,
  };
}

/** Fetches the full, private passage comparison for one ranked upload result. */
export async function selectContentComparison(
  comparisonId: string,
  candidateId: string | number,
  selectionToken: string,
  selectionCorrelation: string,
  fetcher: ApiFetch = globalThis.fetch,
  signal?: AbortSignal,
): Promise<ContentComparisonSelectionResult> {
  const response = await apiRequest<{
    comparison_id: string;
    selection_correlation: string;
    selected_candidate: {
      id: string | number;
      title: string | null;
      publication_year: number | null;
      classification: "low" | "moderate" | "high" | null;
      overall_similarity_percentage: string | null;
      rank: number;
    };
    source_text: string;
    candidate_text: string;
    passages?: Array<{
      type: "exact" | "partial";
      source: ContentComparisonLocation;
      candidate: ContentComparisonLocation;
      evidence_score?: number;
    }>;
  }>(
    `/api/similarity/content-comparisons/${encodeURIComponent(comparisonId)}/selection`,
    {
      method: "POST",
      body: JSON.stringify({
        candidate_id: Number(candidateId),
        selection_token: selectionToken,
        selection_correlation: selectionCorrelation,
      }),
      signal,
    },
    fetcher,
  );
  return {
    comparisonId: response.comparison_id,
    selectionCorrelation: response.selection_correlation,
    selectedCandidate: {
      id: String(response.selected_candidate.id),
      title: response.selected_candidate.title,
      publicationYear: response.selected_candidate.publication_year,
      classification: response.selected_candidate.classification,
      overallSimilarityPercentage:
        response.selected_candidate.overall_similarity_percentage,
      rank: response.selected_candidate.rank,
    },
    sourceText: response.source_text,
    candidateText: response.candidate_text,
    passages: response.passages ?? [],
  };
}

export async function clearContentComparison(
  comparisonId: string,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<void> {
  await apiRequest(
    `/api/similarity/content-comparisons/${encodeURIComponent(comparisonId)}`,
    { method: "DELETE" },
    fetcher,
  );
}

export async function listPersistedSimilarityResults(
  researchDocumentId: string | number,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<SimilarityResultResource[]> {
  const response = await apiRequest<{ data?: SimilarityResultResource[] }>(
    `/api/research/${encodeURIComponent(String(researchDocumentId))}/similarity`,
    undefined,
    fetcher,
  );
  return response.data ?? [];
}

export function runTitleSimilarityCheck(
  researchDocumentId: string | number,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<void> {
  return apiRequest<void>(
    `/api/research/${encodeURIComponent(String(researchDocumentId))}/similarity/check`,
    { method: "POST", body: JSON.stringify({}) },
    fetcher,
  );
}

export function normalizeNextPath(next: string | null): string | null {
  if (!next) return null;
  const url = new URL(next, "http://researchnav.local");
  if (!url.pathname.startsWith("/api/")) {
    throw new Error("INVALID_PAGINATION_LINK");
  }
  return `${url.pathname}${url.search}`;
}

export function roleLabel(role: Role) {
  return role
    .split("-")
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join(" ");
}

export interface SdgResource {
  id: number;
  code: string;
  title: string;
  short_title: string;
  color_hex: string;
}

/** The exact fields returned by ResearchDocumentResource for authenticated actors. */
export interface ResearchDocumentSummaryResource {
  id: number;
  submission_reference?: string | null;
  submitted_by: string | null;
  section_id?: number | null;
  title: string;
  normalized_title: string | null;
  abstract: string | null;
  keywords: string | null;
  publication_year: number | null;
  institution_name: string | null;
  institution_location: string | null;
  institute: string | null;
  degree_program: string | null;
  manuscript_date_label: string | null;
  abstract_provenance: string | null;
  research_stage: InternalResearchResource["research_stage"];
  submission_status: InternalResearchResource["submission_status"];
  archive_status: InternalResearchResource["archive_status"];
  visibility: InternalResearchResource["visibility"];
  submitted_at: string | null;
  updated_at: string | null;
  approved_at: string | null;
  archived_at: string | null;
  authors: ResearchAuthorResource[];
  sdgs?: SdgResource[];
}

export interface ResearchDraftInput {
  sdg_ids?: number[];
  institute?: string | null;
  degree_program?: string | null;
  title: string;
  abstract?: string | null;
  keywords?: string | null;
  publication_year?: number | null;
  research_stage: InternalResearchResource["research_stage"];
  authors: ResearchAuthorInput[];
}

/* ------------------------------- Adviser APIs ------------------------------- */

export interface AdviserAdviseeGroup {
  user_id: string | null;
  name: string | null;
  email: string | null;
  documents_count: number;
  documents: Array<{
    research_document_id: number;
    title: string;
    research_stage: string;
    submission_status: string;
    updated_at: string | null;
  }>;
}

export interface AdviserPendingReviewItem {
  research_document_id: number;
  title: string;
  research_stage: string;
  submission_status: string;
  open_revisions: number;
  pending_title_validations: number;
  updated_at: string | null;
}

/** Server-recognized, mutually exclusive review queues. */
export type ReviewQueueStage = "title_proposal" | "manuscript";

export interface AdviserSimilarityAlert {
  id: number;
  research_document_id: number;
  matched_research_id: number;
  title: string | null;
  submission_status: string | null;
  matched_title: string;
  overall_similarity_score: string | null;
  classification: "low" | "moderate" | "high" | null;
  adviser_review_required: boolean;
  analyzed_at: string | null;
}

export interface AdviserFeedbackEntry {
  id: number;
  research_document_id: number;
  title: string | null;
  comment: string;
  feedback_type: FeedbackResource["feedback_type"];
  feedback_status: FeedbackResource["feedback_status"];
  created_at: string | null;
}

export async function listAdviserAdvisees(
  fetcher: ApiFetch = globalThis.fetch,
): Promise<AdviserAdviseeGroup[]> {
  return (
    await apiRequest<{ data: AdviserAdviseeGroup[] }>(
      "/api/adviser/advisees",
      undefined,
      fetcher,
    )
  ).data;
}

export async function listAdviserPendingReviews(
  stage: ReviewQueueStage,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<AdviserPendingReviewItem[]> {
  return (
    await apiRequest<{ data: AdviserPendingReviewItem[] }>(
      `/api/adviser/pending-reviews?stage=${encodeURIComponent(stage)}`,
      undefined,
      fetcher,
    )
  ).data;
}

export async function listAdviserSimilarityAlerts(
  fetcher: ApiFetch = globalThis.fetch,
): Promise<AdviserSimilarityAlert[]> {
  return (
    await apiRequest<{ data: AdviserSimilarityAlert[] }>(
      "/api/adviser/similarity-alerts",
      undefined,
      fetcher,
    )
  ).data;
}

export async function listAdviserFeedbackHistory(
  fetcher: ApiFetch = globalThis.fetch,
): Promise<AdviserFeedbackEntry[]> {
  return (
    await apiRequest<{ data: AdviserFeedbackEntry[] }>(
      "/api/adviser/feedback-history",
      undefined,
      fetcher,
    )
  ).data;
}

export async function listAdviserMonitoring(
  fetcher: ApiFetch = globalThis.fetch,
): Promise<InstructorMonitoringEntry[]> {
  return (
    await apiRequest<{ data: InstructorMonitoringEntry[] }>(
      "/api/adviser/monitoring",
      undefined,
      fetcher,
    )
  ).data;
}

export async function saveAdviserMonitoring(
  researchDocumentId: string | number,
  input: {
    monitoring_stage: InstructorMonitoringEntry["monitoring_stage"];
    activity_date: string;
    activity: string;
    remarks?: string | null;
    status: "pending" | "completed";
    signature_status: "unsigned" | "signed";
  },
  fetcher: ApiFetch = globalThis.fetch,
): Promise<InstructorMonitoringEntry> {
  return (
    await apiRequest<{ data: InstructorMonitoringEntry }>(
      `/api/adviser/research/${encodeURIComponent(String(researchDocumentId))}/monitoring`,
      { method: "PUT", body: JSON.stringify(input) },
      fetcher,
    )
  ).data;
}

/* ------------------------------ Instructor APIs ------------------------------ */

export interface InstructorSectionResource {
  id: number;
  name: string;
  institute: string | null;
  section_code: string | null;
  academic_year: string | null;
  is_active: boolean;
  documents_count: number;
  members_count: number;
  created_at: string | null;
}

export interface InstructorSectionInput {
  name: string;
  institute: string;
  section_code: string;
  academic_year?: string | null;
}

export interface InstructorSectionDocumentItem {
  research_document_id: number;
  title: string;
  research_stage: string;
  submission_status: string;
  updated_at: string | null;
}

export interface InstructorTitleProposalItem {
  research_document_id: number;
  title: string;
  submission_status: string;
  submitter: string | null;
  updated_at: string | null;
}

export interface InstructorAssignedSubmissionItem {
  research_document_id: number;
  title: string;
  research_stage: InternalResearchResource["research_stage"];
  submission_status: InternalResearchResource["submission_status"];
  submitter: string | null;
  updated_at: string | null;
}

export interface InstructorSimilarityOverviewItem {
  research_document_id: number;
  title: string | null;
  submission_status: string | null;
  best_similarity: string | null;
  classification: "low" | "moderate" | "high" | null;
  adviser_review_required: boolean;
  matched_title: string;
}

export interface InstructorClassReport {
  id: number;
  name: string;
  academic_year: string | null;
  documents_count: number;
  statuses: Record<string, number>;
  similarity_buckets: { low: number; moderate: number; high: number };
}

export interface InstructorMonitoringEntry {
  id: number;
  research_document_id: number;
  title: string;
  reviewer_id: string | null;
  reviewer_role: string;
  monitoring_stage: "before_proposal_defense" | "after_proposal_defense";
  designation: string | null;
  activity_date: string | null;
  activity: string | null;
  remarks: string | null;
  status: string;
  signature_status: string;
  verified_by: string | null;
  verified_at: string | null;
  is_owned?: boolean;
  reviewer_email: string | null;
  verifier_email: string | null;
}

export async function listInstructorSections(
  fetcher: ApiFetch = globalThis.fetch,
): Promise<InstructorSectionResource[]> {
  return (
    await apiRequest<{ data: InstructorSectionResource[] }>(
      "/api/instructor/sections",
      undefined,
      fetcher,
    )
  ).data;
}

export async function listInstructorAssignedSubmissions(
  stage?: ReviewQueueStage,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<InstructorAssignedSubmissionItem[]> {
  return (
    await apiRequest<{ data: InstructorAssignedSubmissionItem[] }>(
      `/api/instructor/submissions${stage ? `?stage=${encodeURIComponent(stage)}` : ""}`,
      undefined,
      fetcher,
    )
  ).data;
}

export async function createInstructorSection(
  input: InstructorSectionInput,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<InstructorSectionResource> {
  return (
    await apiRequest<{ data: InstructorSectionResource }>(
      "/api/instructor/sections",
      { method: "POST", body: JSON.stringify(input) },
      fetcher,
    )
  ).data;
}

export async function updateInstructorSection(
  sectionId: string | number,
  input: Partial<InstructorSectionInput> & { is_active?: boolean },
  fetcher: ApiFetch = globalThis.fetch,
): Promise<InstructorSectionResource> {
  return (
    await apiRequest<{ data: InstructorSectionResource }>(
      `/api/instructor/sections/${encodeURIComponent(String(sectionId))}`,
      { method: "PATCH", body: JSON.stringify(input) },
      fetcher,
    )
  ).data;
}

export async function listSectionDocuments(
  sectionId: string | number,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<InstructorSectionDocumentItem[]> {
  return (
    await apiRequest<{ data: InstructorSectionDocumentItem[] }>(
      `/api/instructor/sections/${encodeURIComponent(String(sectionId))}/documents`,
      undefined,
      fetcher,
    )
  ).data;
}

export interface InstructorStudentResource {
  id: string;
  email: string;
  student_employee_id: string | null;
  first_name: string | null;
  middle_name: string | null;
  last_name: string | null;
  added_at: string | null;
}

export type ProjectTeamRole =
  | "instructor"
  | "researcher"
  | "adviser"
  | "research_office_representative"
  | "chair"
  | "panel_member";

export interface ProjectTeamPerson {
  user_id: string;
  name: string;
  email: string;
  team_role: ProjectTeamRole;
}

export type SupportRole = "statistician" | "librarian" | "research_editor";

export type SupportAssignmentStatus =
  | "requested"
  | "pending"
  | "accepted"
  | "confirmed"
  | "active"
  | "declined"
  | "replaced";

/** An active account returned by the research-scoped support account search. */
export interface EligibleSupportAccountResource {
  id: string;
  name: string;
  email: string;
  role: SupportRole;
}

export interface ProjectSupportActor {
  user_id: string;
  name: string;
  email: string | null;
  assignment_role: SupportRole;
  status: SupportAssignmentStatus;
}

export interface InstructorProjectTeam {
  section_id: number;
  research_document_id: number;
  defense_type: "proposal" | "final";
  instructor: ProjectTeamPerson | null;
  researchers: ProjectTeamPerson[];
  adviser: ProjectTeamPerson | null;
  research_office_representative: ProjectTeamPerson | null;
  chair: ProjectTeamPerson | null;
  panel_members: ProjectTeamPerson[];
  support_assignments: {
    editor: ProjectSupportActor | null;
    statistician: ProjectSupportActor | null;
    librarian: ProjectSupportActor | null;
  };
  pending_support_assignments?: {
    editor: ProjectSupportActor | null;
    statistician: ProjectSupportActor | null;
    librarian: ProjectSupportActor | null;
  };
  pre_defense_ready: boolean;
  post_defense_ready: boolean;
  complete: boolean;
}

export interface InstructorProjectTeamInput {
  defense_type: "proposal" | "final";
  researcher_ids: string[];
  adviser_id: string | null;
  research_office_representative_id: string | null;
  chair_id: string | null;
  panel_member_ids: string[];
}

export type InstructorProjectTeamRoleKey =
  "researcher" | "adviser" | "researchOffice" | "chair" | "panelMembers";

export async function getInstructorProjectTeam(
  sectionId: string | number,
  researchDocumentId: string | number,
  defenseType: "proposal" | "final" = "proposal",
  fetcher: ApiFetch = globalThis.fetch,
): Promise<InstructorProjectTeam> {
  return (
    await apiRequest<{ data: InstructorProjectTeam }>(
      `/api/instructor/sections/${encodeURIComponent(String(sectionId))}/documents/${encodeURIComponent(String(researchDocumentId))}/team?defense_type=${encodeURIComponent(defenseType)}`,
      undefined,
      fetcher,
    )
  ).data;
}

export async function listInstructorProjectTeamCandidates(
  sectionId: string | number,
  researchDocumentId: string | number,
  teamRole: ProjectTeamRole,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<ProjectTeamPerson[]> {
  return (
    await apiRequest<{ data: ProjectTeamPerson[] }>(
      `/api/instructor/sections/${encodeURIComponent(String(sectionId))}/documents/${encodeURIComponent(String(researchDocumentId))}/team/candidates?team_role=${encodeURIComponent(teamRole)}`,
      undefined,
      fetcher,
    )
  ).data;
}

export async function replaceInstructorProjectTeam(
  sectionId: string | number,
  researchDocumentId: string | number,
  input: InstructorProjectTeamInput,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<InstructorProjectTeam> {
  return (
    await apiRequest<{ data: InstructorProjectTeam }>(
      `/api/instructor/sections/${encodeURIComponent(String(sectionId))}/documents/${encodeURIComponent(String(researchDocumentId))}/team`,
      { method: "PUT", body: JSON.stringify(input) },
      fetcher,
    )
  ).data;
}

export async function replaceInstructorProjectTeamRole(
  sectionId: string | number,
  researchDocumentId: string | number,
  defenseType: "proposal" | "final",
  teamRole: ProjectTeamRole,
  userId: string | null,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<InstructorProjectTeam> {
  return (
    await apiRequest<{ data: InstructorProjectTeam }>(
      `/api/instructor/sections/${encodeURIComponent(String(sectionId))}/documents/${encodeURIComponent(String(researchDocumentId))}/team/role`,
      {
        method: "PUT",
        body: JSON.stringify({
          defense_type: defenseType,
          team_role: teamRole,
          user_id: userId,
        }),
      },
      fetcher,
    )
  ).data;
}

export async function getOfficeProjectTeam(
  researchDocumentId: string | number,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<InstructorProjectTeam> {
  return (
    await apiRequest<{ data: InstructorProjectTeam }>(
      `/api/office/research/${encodeURIComponent(String(researchDocumentId))}/team`,
      undefined,
      fetcher,
    )
  ).data;
}

export async function listOfficeRepresentativeCandidates(
  researchDocumentId: string | number,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<ProjectTeamPerson[]> {
  return (
    await apiRequest<{ data: ProjectTeamPerson[] }>(
      `/api/office/research/${encodeURIComponent(String(researchDocumentId))}/representative-candidates`,
      undefined,
      fetcher,
    )
  ).data;
}

export async function assignOfficeRepresentative(
  researchDocumentId: string | number,
  userId: string | null,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<InstructorProjectTeam> {
  return (
    await apiRequest<{ data: InstructorProjectTeam }>(
      `/api/office/research/${encodeURIComponent(String(researchDocumentId))}/representative`,
      { method: "PUT", body: JSON.stringify({ user_id: userId }) },
      fetcher,
    )
  ).data;
}

export async function createSectionProject(
  sectionId: string | number,
  title: string,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<InstructorSectionDocumentItem> {
  return (
    await apiRequest<{ data: InstructorSectionDocumentItem }>(
      `/api/instructor/sections/${encodeURIComponent(String(sectionId))}/documents`,
      { method: "POST", body: JSON.stringify({ title }) },
      fetcher,
    )
  ).data;
}

export async function updateSectionProjectTitle(
  sectionId: string | number,
  researchDocumentId: string | number,
  title: string,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<InstructorSectionDocumentItem> {
  return (
    await apiRequest<{ data: InstructorSectionDocumentItem }>(
      `/api/instructor/sections/${encodeURIComponent(String(sectionId))}/documents/${encodeURIComponent(String(researchDocumentId))}`,
      { method: "PATCH", body: JSON.stringify({ title }) },
      fetcher,
    )
  ).data;
}

export async function deleteSectionProject(
  sectionId: string | number,
  researchDocumentId: string | number,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<void> {
  await apiRequest<void>(
    `/api/instructor/sections/${encodeURIComponent(String(sectionId))}/documents/${encodeURIComponent(String(researchDocumentId))}`,
    { method: "DELETE" },
    fetcher,
  );
}

export async function listSectionDocumentMembers(
  sectionId: string | number,
  researchDocumentId: string | number,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<InstructorStudentResource[]> {
  return (
    await apiRequest<{ data: InstructorStudentResource[] }>(
      `/api/instructor/sections/${encodeURIComponent(String(sectionId))}/documents/${encodeURIComponent(String(researchDocumentId))}/members`,
      undefined,
      fetcher,
    )
  ).data;
}

export async function addSectionDocumentMember(
  sectionId: string | number,
  researchDocumentId: string | number,
  userId: string,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<InstructorStudentResource[]> {
  return (
    await apiRequest<{ data: InstructorStudentResource[] }>(
      `/api/instructor/sections/${encodeURIComponent(String(sectionId))}/documents/${encodeURIComponent(String(researchDocumentId))}/members/${encodeURIComponent(userId)}`,
      { method: "PUT", body: JSON.stringify({}) },
      fetcher,
    )
  ).data;
}

export async function removeSectionDocumentMember(
  sectionId: string | number,
  researchDocumentId: string | number,
  userId: string,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<InstructorStudentResource[]> {
  return (
    await apiRequest<{ data: InstructorStudentResource[] }>(
      `/api/instructor/sections/${encodeURIComponent(String(sectionId))}/documents/${encodeURIComponent(String(researchDocumentId))}/members/${encodeURIComponent(userId)}`,
      { method: "DELETE" },
      fetcher,
    )
  ).data;
}

export async function listSectionMembers(
  sectionId: string | number,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<InstructorStudentResource[]> {
  return (
    await apiRequest<{ data: InstructorStudentResource[] }>(
      `/api/instructor/sections/${encodeURIComponent(String(sectionId))}/members`,
      undefined,
      fetcher,
    )
  ).data;
}

export async function addSectionMembers(
  sectionId: string | number,
  userIds: string[],
  fetcher: ApiFetch = globalThis.fetch,
): Promise<InstructorSectionResource> {
  return (
    await apiRequest<{ data: InstructorSectionResource }>(
      `/api/instructor/sections/${encodeURIComponent(String(sectionId))}/members`,
      { method: "PUT", body: JSON.stringify({ user_ids: userIds }) },
      fetcher,
    )
  ).data;
}

export async function removeSectionMember(
  sectionId: string | number,
  userId: string,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<InstructorSectionResource> {
  return (
    await apiRequest<{ data: InstructorSectionResource }>(
      `/api/instructor/sections/${encodeURIComponent(String(sectionId))}/members/${encodeURIComponent(userId)}`,
      { method: "DELETE" },
      fetcher,
    )
  ).data;
}

export async function listInstructorStudents(
  search = "",
  fetcher: ApiFetch = globalThis.fetch,
): Promise<InstructorStudentResource[]> {
  const query = search.trim()
    ? `?search=${encodeURIComponent(search.trim())}`
    : "";
  return (
    await apiRequest<{ data: InstructorStudentResource[] }>(
      `/api/instructor/students${query}`,
      undefined,
      fetcher,
    )
  ).data;
}

export async function listInstructorTitleProposals(
  fetcher: ApiFetch = globalThis.fetch,
): Promise<InstructorTitleProposalItem[]> {
  return (
    await apiRequest<{ data: InstructorTitleProposalItem[] }>(
      "/api/instructor/title-proposals",
      undefined,
      fetcher,
    )
  ).data;
}

export async function listInstructorSimilarityOverview(
  fetcher: ApiFetch = globalThis.fetch,
): Promise<InstructorSimilarityOverviewItem[]> {
  return (
    await apiRequest<{ data: InstructorSimilarityOverviewItem[] }>(
      "/api/instructor/similarity-overview",
      undefined,
      fetcher,
    )
  ).data;
}

export async function listInstructorClassReports(
  fetcher: ApiFetch = globalThis.fetch,
): Promise<InstructorClassReport[]> {
  return (
    await apiRequest<{ data: InstructorClassReport[] }>(
      "/api/instructor/class-reports",
      undefined,
      fetcher,
    )
  ).data;
}

export async function listInstructorPanelists(
  fetcher: ApiFetch = globalThis.fetch,
): Promise<
  Array<{
    id: string;
    name: string;
    email: string;
    unavailable_dates: string[];
    availability_persistence_supported: boolean;
  }>
> {
  return (
    await apiRequest<{
      data: Array<{
        id: string;
        name: string;
        email: string;
        unavailable_dates: string[];
        availability_persistence_supported: boolean;
      }>;
    }>("/api/instructor/panelists", undefined, fetcher)
  ).data;
}
export async function assignInstructorPanelist(
  researchId: number,
  panelistId: string,
  designation: "panel_member" | "panel_chair",
  fetcher: ApiFetch = globalThis.fetch,
): Promise<unknown> {
  return apiRequest(
    `/api/instructor/research/${researchId}/panelists`,
    {
      method: "POST",
      body: JSON.stringify({ panelist_id: panelistId, designation }),
    },
    fetcher,
  );
}

export async function listInstructorMonitoring(
  fetcher: ApiFetch = globalThis.fetch,
): Promise<InstructorMonitoringEntry[]> {
  return (
    await apiRequest<{ data: InstructorMonitoringEntry[] }>(
      "/api/instructor/monitoring",
      undefined,
      fetcher,
    )
  ).data;
}

export async function saveInstructorMonitoring(
  researchDocumentId: string | number,
  input: {
    monitoring_stage: InstructorMonitoringEntry["monitoring_stage"];
    activity_date: string;
    activity: string;
    remarks?: string | null;
    status: "pending" | "completed";
    signature_status: "unsigned" | "signed";
  },
  fetcher: ApiFetch = globalThis.fetch,
): Promise<InstructorMonitoringEntry> {
  return (
    await apiRequest<{ data: InstructorMonitoringEntry }>(
      `/api/instructor/research/${encodeURIComponent(String(researchDocumentId))}/monitoring`,
      { method: "PUT", body: JSON.stringify(input) },
      fetcher,
    )
  ).data;
}

export async function verifyInstructorMonitoring(
  researchDocumentId: string | number,
  monitoringStage: InstructorMonitoringEntry["monitoring_stage"],
  fetcher: ApiFetch = globalThis.fetch,
): Promise<void> {
  await apiRequest(
    `/api/instructor/research/${encodeURIComponent(String(researchDocumentId))}/monitoring/verify`,
    {
      method: "POST",
      body: JSON.stringify({ monitoring_stage: monitoringStage }),
    },
    fetcher,
  );
}

/* -------------------------------- Panel APIs -------------------------------- */

export interface DefenseScheduleResource {
  id: number;
  research_document_id: number;
  title: string | null;
  submission_status: string | null;
  research_stage: string | null;
  scheduled_at: string | null;
  room: string | null;
  notes: string | null;
  status: string;
  created_by: { id: string | null; name: string | null };
}

export interface PanelAssignmentResource {
  research_document_id: number;
  title: string;
  research_stage: string;
  submission_status: string;
  authors: string[];
  next_defense: {
    id: number;
    scheduled_at: string | null;
    room: string | null;
    status: string;
  } | null;
  updated_at: string | null;
}

export interface PanelEvaluationResource {
  id: number;
  research_document_id: number;
  title: string | null;
  originality: number;
  methodology: number;
  clarity: number;
  comments: string | null;
  submitted_at: string | null;
}

export interface PanelEvaluationInput {
  research_document_id: number;
  originality: number;
  methodology: number;
  clarity: number;
  comments?: string | null;
}

export async function listPanelAssignments(
  fetcher: ApiFetch = globalThis.fetch,
): Promise<PanelAssignmentResource[]> {
  return (
    await apiRequest<{ data: PanelAssignmentResource[] }>(
      "/api/panel/assignments",
      undefined,
      fetcher,
    )
  ).data;
}

export async function submitPanelEvaluation(
  input: PanelEvaluationInput,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<PanelEvaluationResource> {
  return (
    await apiRequest<{ data: PanelEvaluationResource }>(
      "/api/panel/evaluations",
      { method: "POST", body: JSON.stringify(input) },
      fetcher,
    )
  ).data;
}

export async function listPanelHistory(
  fetcher: ApiFetch = globalThis.fetch,
): Promise<PanelEvaluationResource[]> {
  return (
    await apiRequest<{ data: PanelEvaluationResource[] }>(
      "/api/panel/history",
      undefined,
      fetcher,
    )
  ).data;
}

/* ------------------------------ Statistician APIs ------------------------------ */

export interface MethodologyReviewResource {
  id: number;
  research_document_id: number;
  title: string | null;
  design_fit: boolean | null;
  sample_size: boolean | null;
  instrument_validity: boolean | null;
  analysis_plan: boolean | null;
  remarks: string | null;
  review_status: string;
  signed_off_at: string | null;
}

export interface StatisticianQueueItem {
  research_document_id: number;
  title: string;
  submission_status: string;
  research_stage: string;
  methodology_review: Omit<
    MethodologyReviewResource,
    "title" | "research_document_id"
  > | null;
}

export interface MethodologyChecklistInput {
  design_fit?: boolean | null;
  sample_size?: boolean | null;
  instrument_validity?: boolean | null;
  analysis_plan?: boolean | null;
  remarks?: string | null;
}

export interface StatisticianSignoffItem {
  id: number;
  research_document_id: number;
  title: string | null;
  submission_status: string | null;
  research_stage: string | null;
  signed_off_at: string | null;
}

export async function listStatisticianQueue(
  fetcher: ApiFetch = globalThis.fetch,
): Promise<StatisticianQueueItem[]> {
  return (
    await apiRequest<{ data: StatisticianQueueItem[] }>(
      "/api/statistician/queue",
      undefined,
      fetcher,
    )
  ).data;
}

export async function saveStatisticianChecklist(
  researchDocumentId: string | number,
  input: MethodologyChecklistInput,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<MethodologyReviewResource> {
  return (
    await apiRequest<{ data: MethodologyReviewResource }>(
      `/api/statistician/methodology/${encodeURIComponent(String(researchDocumentId))}`,
      { method: "PUT", body: JSON.stringify(input) },
      fetcher,
    )
  ).data;
}

export async function signOffMethodology(
  researchDocumentId: string | number,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<MethodologyReviewResource> {
  return (
    await apiRequest<{ data: MethodologyReviewResource }>(
      `/api/statistician/methodology/${encodeURIComponent(String(researchDocumentId))}/sign-off`,
      { method: "POST", body: JSON.stringify({}) },
      fetcher,
    )
  ).data;
}

export async function markStatisticalReviewNotApplicable(
  researchDocumentId: string | number,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<MethodologyReviewResource> {
  return (
    await apiRequest<{ data: MethodologyReviewResource }>(
      `/api/statistician/methodology/${encodeURIComponent(String(researchDocumentId))}/not-applicable`,
      { method: "POST", body: JSON.stringify({}) },
      fetcher,
    )
  ).data;
}

export interface SupportAssignmentResource {
  id: number;
  research_document_id: number;
  research_title: string | null;
  researchers: string[];
  user_id: string;
  name: string | null;
  assignment_role: SupportRole;
  status: SupportAssignmentStatus;
  created_at: string | null;
}

/** The exact body accepted by the research support-assignment request endpoint. */
export interface RequestResearchSupportInput {
  user_id: string;
  assignment_role: SupportRole;
  replace_current: boolean;
  expected_current_assignment_id?: number;
}

export async function listSupportAssignmentInbox(
  fetcher: ApiFetch = globalThis.fetch,
): Promise<SupportAssignmentResource[]> {
  return (
    await apiRequest<{ data: SupportAssignmentResource[] }>(
      "/api/support-assignments/inbox",
      undefined,
      fetcher,
    )
  ).data;
}

export async function respondToSupportAssignment(
  id: number,
  decision: "accept" | "decline",
  fetcher: ApiFetch = globalThis.fetch,
): Promise<SupportAssignmentResource> {
  return (
    await apiRequest<{ data: SupportAssignmentResource }>(
      `/api/support-assignments/${id}/respond`,
      { method: "PATCH", body: JSON.stringify({ decision }) },
      fetcher,
    )
  ).data;
}

export async function listResearchSupportAssignments(
  researchId: string | number,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<SupportAssignmentResource[]> {
  return (
    await apiRequest<{ data: SupportAssignmentResource[] }>(
      `/api/research/${encodeURIComponent(String(researchId))}/support-assignments`,
      undefined,
      fetcher,
    )
  ).data;
}

/**
 * Searches eligible support accounts for a specific research document. The
 * document scope lets the API exclude accounts that cannot receive this request.
 */
export async function searchEligibleSupportAccounts(
  researchDocumentId: string | number,
  role: SupportRole,
  search: string,
  fetcher: ApiFetch = globalThis.fetch,
  signal?: AbortSignal,
): Promise<EligibleSupportAccountResource[]> {
  const query = new URLSearchParams({
    research_document_id: String(researchDocumentId),
    role,
    search: search.trim(),
  });
  return (
    await apiRequest<{ data: EligibleSupportAccountResource[] }>(
      `/api/support-assignments/eligible?${query.toString()}`,
      { signal },
      fetcher,
    )
  ).data;
}

export async function requestResearchSupport(
  researchId: string | number,
  userId: string,
  assignmentRole: SupportRole,
  replaceCurrent = false,
  expectedCurrentAssignmentId?: number,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<SupportAssignmentResource> {
  return (
    await apiRequest<{ data: SupportAssignmentResource }>(
      `/api/research/${encodeURIComponent(String(researchId))}/support-assignments`,
      {
        method: "POST",
        body: JSON.stringify({
          user_id: userId,
          assignment_role: assignmentRole,
          replace_current: replaceCurrent,
          ...(expectedCurrentAssignmentId === undefined
            ? {}
            : { expected_current_assignment_id: expectedCurrentAssignmentId }),
        } satisfies RequestResearchSupportInput),
      },
      fetcher,
    )
  ).data;
}

export interface LibrarianResearchItem {
  research_document_id: number;
  title: string;
  researchers: string[];
  program: string | null;
  academic_year: number | null;
  research_stage: string;
  submission_status: string;
  latest_manuscript: string | null;
  updated_at: string | null;
}

export async function listLibrarianAssignedResearch(
  fetcher: ApiFetch = globalThis.fetch,
): Promise<LibrarianResearchItem[]> {
  return (
    await apiRequest<{ data: LibrarianResearchItem[] }>(
      "/api/librarian/assigned-research",
      undefined,
      fetcher,
    )
  ).data;
}

export async function saveLibrarianReferenceReview(
  researchId: number,
  input: {
    document_file_id?: number | null;
    review_type: "comment" | "revision_request" | "clearance";
    remarks: string;
    required_action?: string | null;
  },
  fetcher: ApiFetch = globalThis.fetch,
): Promise<unknown> {
  return await apiRequest(
    `/api/librarian/research/${researchId}/reference-review`,
    { method: "POST", body: JSON.stringify(input) },
    fetcher,
  );
}

export async function listLibrarianMonitoring(
  fetcher: ApiFetch = globalThis.fetch,
): Promise<InstructorMonitoringEntry[]> {
  return (
    await apiRequest<{ data: InstructorMonitoringEntry[] }>(
      "/api/librarian/monitoring",
      undefined,
      fetcher,
    )
  ).data;
}

export async function saveLibrarianMonitoring(
  researchId: number,
  input: {
    monitoring_stage: InstructorMonitoringEntry["monitoring_stage"];
    activity_date: string;
    activity: string;
    remarks?: string | null;
    status: "pending" | "completed";
    signature_status: "unsigned" | "signed";
  },
  fetcher: ApiFetch = globalThis.fetch,
): Promise<unknown> {
  return apiRequest(
    `/api/librarian/research/${researchId}/monitoring`,
    { method: "PUT", body: JSON.stringify(input) },
    fetcher,
  );
}

export async function listEditorAssignedResearch(
  fetcher: ApiFetch = globalThis.fetch,
): Promise<LibrarianResearchItem[]> {
  return (
    await apiRequest<{ data: LibrarianResearchItem[] }>(
      "/api/editor/assigned-research",
      undefined,
      fetcher,
    )
  ).data;
}
export async function saveEditorReview(
  researchId: number,
  input: {
    review_type: "comment" | "revision_request" | "clearance";
    remarks: string;
    required_action?: string | null;
  },
  fetcher: ApiFetch = globalThis.fetch,
): Promise<unknown> {
  return apiRequest(
    `/api/editor/research/${researchId}/review`,
    { method: "POST", body: JSON.stringify(input) },
    fetcher,
  );
}

export async function listEditorMonitoring(
  fetcher: ApiFetch = globalThis.fetch,
): Promise<InstructorMonitoringEntry[]> {
  return (
    await apiRequest<{ data: InstructorMonitoringEntry[] }>(
      "/api/editor/monitoring",
      undefined,
      fetcher,
    )
  ).data;
}
export async function saveEditorMonitoring(
  researchId: number,
  input: {
    monitoring_stage: InstructorMonitoringEntry["monitoring_stage"];
    activity_date: string;
    activity: string;
    remarks?: string | null;
    status: "pending" | "completed";
    signature_status: "unsigned" | "signed";
  },
  fetcher: ApiFetch = globalThis.fetch,
): Promise<unknown> {
  return apiRequest(
    `/api/editor/research/${researchId}/monitoring`,
    { method: "PUT", body: JSON.stringify(input) },
    fetcher,
  );
}

export interface SharedMonitoringResearch {
  id: number;
  title: string;
  research_stage: string;
  institute?: string | null;
  researchers: string[];
  assignment_id?: number | null;
  assignment_status?: string | null;
}
export interface SharedMonitoringEntry {
  id: number;
  activity_date: string | null;
  saved_at?: string | null;
  reviewer_name?: string | null;
  activity: string | null;
  remarks: string | null;
  status: string;
  signature_status: string;
  signature_url: string | null;
  verified_by: string | null;
  verified_at: string | null;
  is_owned?: boolean;
}
export interface SharedMonitoringData {
  research_document_id: number;
  title: string;
  researchers: string[];
  editable_stages: Array<
    | "before_proposal_defense"
    | "after_proposal_defense"
    | "before_final_defense"
    | "after_final_defense"
  >;
  stages: Record<
    | "before_proposal_defense"
    | "after_proposal_defense"
    | "before_final_defense"
    | "after_final_defense",
    {
      sections: Array<{
        designation: string;
        assigned_actor_name?: string | null;
        entry: SharedMonitoringEntry | null;
        entries?: SharedMonitoringEntry[];
      }>;
      verified_by: string | null;
      verified_at: string | null;
    }
  >;
}

export interface ResearchProgressUpdate {
  id: number;
  activity_type: "RESEARCHER_PROGRESS_REPORTED" | string;
  performer_name: string | null;
  status: string | null;
  remarks: string | null;
  activity_date: string | null;
}

/** Progress updates grouped by the assigned research folder. */
export interface ResearchProgressFolder {
  research_document_id: number;
  title: string;
  research_stage: string;
  progress_updates: ResearchProgressUpdate[];
}

export async function listResearchProgressUpdates(
  fetcher: ApiFetch = globalThis.fetch,
): Promise<ResearchProgressFolder[]> {
  return (
    await apiRequest<{ data: ResearchProgressFolder[] }>(
      "/api/monitoring/progress-updates",
      undefined,
      fetcher,
    )
  ).data;
}

export async function listSharedMonitoringResearch(
  fetcher: ApiFetch = globalThis.fetch,
): Promise<SharedMonitoringResearch[]> {
  return (
    await apiRequest<{ data: SharedMonitoringResearch[] }>(
      "/api/monitoring/research",
      undefined,
      fetcher,
    )
  ).data;
}
export async function getSharedMonitoring(
  id: string | number,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<SharedMonitoringData> {
  return (
    await apiRequest<{ data: SharedMonitoringData }>(
      `/api/research/${id}/shared-monitoring`,
      undefined,
      fetcher,
    )
  ).data;
}
export async function saveSharedMonitoring(
  id: string | number,
  input: {
    entry_id?: number;
    signature_entry_id?: number;
    monitoring_stage: string;
    activity: string;
    remarks: string | null;
    status: string;
    signature_status: string;
  },
  fetcher: ApiFetch = globalThis.fetch,
): Promise<SharedMonitoringData> {
  return (
    await apiRequest<{ data: SharedMonitoringData }>(
      `/api/research/${id}/shared-monitoring`,
      { method: "PUT", body: JSON.stringify(input) },
      fetcher,
    )
  ).data;
}

export async function uploadSharedMonitoringSignature(
  id: string | number,
  monitoringStage: string,
  signature: File | Blob,
  entryId?: number,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<SharedMonitoringData> {
  const body = new FormData();
  body.append("monitoring_stage", monitoringStage);
  if (entryId !== undefined) body.append("entry_id", String(entryId));
  body.append(
    "signature",
    signature,
    signature instanceof File ? signature.name : "signature.png",
  );
  return (
    await apiRequest<{ data: SharedMonitoringData }>(
      `/api/research/${id}/shared-monitoring/signature`,
      { method: "POST", body },
      fetcher,
    )
  ).data;
}
export async function verifySharedMonitoring(
  id: string | number,
  monitoring_stage: string,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<SharedMonitoringData> {
  return (
    await apiRequest<{ data: SharedMonitoringData }>(
      `/api/research/${id}/shared-monitoring/verify`,
      { method: "POST", body: JSON.stringify({ monitoring_stage }) },
      fetcher,
    )
  ).data;
}

export async function deleteSharedMonitoringEntry(
  id: string | number,
  entryId: number,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<SharedMonitoringData> {
  return (
    await apiRequest<{ data: SharedMonitoringData }>(
      `/api/research/${id}/shared-monitoring`,
      { method: "DELETE", body: JSON.stringify({ entry_id: entryId }) },
      fetcher,
    )
  ).data;
}

export async function returnMethodologyForClarification(
  researchDocumentId: string | number,
  remarks: string,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<MethodologyReviewResource> {
  return (
    await apiRequest<{ data: MethodologyReviewResource }>(
      `/api/statistician/methodology/${encodeURIComponent(String(researchDocumentId))}/return`,
      { method: "POST", body: JSON.stringify({ remarks }) },
      fetcher,
    )
  ).data;
}

export async function listStatisticianSignoffs(
  fetcher: ApiFetch = globalThis.fetch,
): Promise<StatisticianSignoffItem[]> {
  return (
    await apiRequest<{ data: StatisticianSignoffItem[] }>(
      "/api/statistician/signoffs",
      undefined,
      fetcher,
    )
  ).data;
}

/* ------------------------------ Coordinator APIs ------------------------------ */

export interface CoordinatorScheduleInput {
  research_document_id: number;
  scheduled_at: string;
  room?: string | null;
  notes?: string | null;
}

export interface CoordinatorScheduleUpdateInput {
  scheduled_at?: string;
  room?: string | null;
  notes?: string | null;
  status?: "scheduled" | "completed" | "cancelled";
}

export interface AdviserLoadItem {
  user_id: string;
  name: string | null;
  email: string | null;
  active_assignments: number;
  studies: Array<{
    id: number;
    title: string | null;
    submission_status: string | null;
    research_stage: string | null;
  }>;
}

export interface CoordinatorAssignmentUser {
  id: string;
  name: string;
  email: string;
  role: "instructor" | "adviser";
  access_status: "active" | "invited" | "blocked";
  created_at: string | null;
}

export interface CoordinatorAssignmentStudy {
  id: number;
  title: string | null;
  researchers: string[];
  instructor: Pick<CoordinatorAssignmentUser, "id" | "name"> | null;
  adviser: Pick<CoordinatorAssignmentUser, "id" | "name"> | null;
  status: string | null;
  research_stage: string | null;
  academic_year: string | null;
  updated_at: string | null;
  detail_url: string;
  abstract?: string | null;
  keywords?: string | null;
  degree_program?: string | null;
  institute?: string | null;
}

export interface CoordinatorAssignmentsPage {
  data: CoordinatorAssignmentUser[];
  summary: {
    total_users: number;
    total_instructors: number;
    total_advisers: number;
    inactive_users: number;
  };
  meta: LaravelPaginationMeta;
}

export async function listCoordinatorResearchAssignments(
  query: {
    search?: string;
    role?: "instructor" | "adviser" | "";
    access_status?: "active" | "invited" | "blocked" | "";
    sort?: "name" | "email" | "role" | "access_status" | "created_at";
    direction?: "asc" | "desc";
    page?: number;
    per_page?: number;
  } = {},
  fetcher: ApiFetch = globalThis.fetch,
): Promise<CoordinatorAssignmentsPage> {
  const params = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => {
    if (value !== undefined && value !== "") params.set(key, String(value));
  });
  const suffix = params.toString();
  return apiRequest<CoordinatorAssignmentsPage>(
    `/api/coordinator/research-assignments${suffix ? `?${suffix}` : ""}`,
    undefined,
    fetcher,
  );
}

export async function getCoordinatorAssignmentStudies(
  userId: string,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<{
  user: CoordinatorAssignmentUser;
  studies: CoordinatorAssignmentStudy[];
}> {
  return (
    await apiRequest<{
      data: {
        user: CoordinatorAssignmentUser;
        studies: CoordinatorAssignmentStudy[];
      };
    }>(
      `/api/coordinator/research-assignments/${encodeURIComponent(userId)}`,
      undefined,
      fetcher,
    )
  ).data;
}

export async function getCoordinatorResearchDetails(
  researchDocumentId: string | number,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<CoordinatorAssignmentStudy> {
  return (
    await apiRequest<{ data: CoordinatorAssignmentStudy }>(
      `/api/coordinator/research-details/${encodeURIComponent(String(researchDocumentId))}`,
      undefined,
      fetcher,
    )
  ).data;
}

export interface CoordinatorRepositoryListInput {
  bucket?: OfficeRepositoryBucket;
  search?: string;
  visibility?: string;
  publication_year?: number;
  sort?:
    | "title"
    | "submission_status"
    | "visibility"
    | "publication_year"
    | "updated_at";
  direction?: "asc" | "desc";
  page?: number;
  per_page?: number;
}

export function listCoordinatorRepository(
  input: CoordinatorRepositoryListInput = {},
  fetcher: ApiFetch = globalThis.fetch,
  signal?: AbortSignal,
): Promise<CoordinatorRepositoryResponse> {
  return apiRequest(
    adminQuery("/api/coordinator/repository", {
      bucket: input.bucket ?? "all",
      search: input.search?.trim(),
      visibility: input.visibility,
      publication_year: input.publication_year,
      sort: input.bucket === "recycle" ? undefined : input.sort,
      direction: input.bucket === "recycle" ? undefined : input.direction,
      page: input.page,
      per_page: input.per_page,
    }),
    { signal },
    fetcher,
  );
}

export async function getCoordinatorRepositoryDetail(
  researchDocumentId: string | number,
  fetcher: ApiFetch = globalThis.fetch,
  signal?: AbortSignal,
): Promise<OfficeRepositoryDetailResource> {
  return (
    await apiRequest<{ data: OfficeRepositoryDetailResource }>(
      `/api/coordinator/repository/${encodeURIComponent(String(researchDocumentId))}`,
      { signal },
      fetcher,
    )
  ).data;
}

export function coordinatorRepositoryDownloadUrl(
  researchDocumentId: string | number,
): string {
  return `/api/coordinator/repository/${encodeURIComponent(String(researchDocumentId))}/download`;
}

export interface CoordinatorProgramReport {
  schema_version: 1;
  filters: { institute: string | null; program: string | null };
  counts: {
    active_instructors: number;
    active_advisers: number;
    active_researchers: number;
    draft: number;
    submitted: number;
    under_review: number;
    revision_required: number;
    approved: number;
    archived: number;
    flagged_similarity: number;
    defenses_scheduled: number;
    defenses_completed: number;
    evaluations_submitted: number;
    methodology_signed_off: number;
  };
  by_section: Array<{ id: number; name: string; documents_count: number }>;
  instructors: CoordinatorReportInstructor[];
  adviser_load: AdviserLoadItem[];
  studies: CoordinatorReportStudy[];
  researchers: CoordinatorReportResearcher[];
  defense_schedules: CoordinatorReportDefense[];
  evaluations: CoordinatorReportEvaluation[];
  methodology_reviews: CoordinatorReportMethodology[];
  active_instructors_list: Array<{ id: string; name: string; email: string }>;
  active_advisers_list: Array<{ id: string; name: string; email: string }>;
}

export async function getResearchProjectTeam(
  researchDocumentId: string | number,
  defenseType: "proposal" | "final" = "proposal",
  fetcher: ApiFetch = globalThis.fetch,
): Promise<InstructorProjectTeam> {
  return (
    await apiRequest<{ data: InstructorProjectTeam }>(
      `/api/research/${encodeURIComponent(String(researchDocumentId))}/team?defense_type=${defenseType}`,
      undefined,
      fetcher,
    )
  ).data;
}

export async function listInstitutes(
  fetcher: ApiFetch = globalThis.fetch,
): Promise<string[]> {
  return (
    await apiRequest<{ data: string[] }>("/api/institutes", undefined, fetcher)
  ).data;
}

export async function createInstitute(
  name: string,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<string> {
  return (
    await apiRequest<{ data: string }>(
      "/api/admin/institutes",
      { method: "POST", body: JSON.stringify({ name }) },
      fetcher,
    )
  ).data;
}

export async function deleteInstitute(
  name: string,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<void> {
  await apiRequest(
    `/api/admin/institutes/${encodeURIComponent(name)}`,
    { method: "DELETE" },
    fetcher,
  );
}

export interface CoordinatorReportStudy {
  id: number;
  title: string | null;
  research_stage: string | null;
  submission_status: string | null;
  institute: string | null;
  degree_program: string | null;
  section: string | null;
  updated_at: string | null;
}

export async function listCoordinatorReportStudies(
  input: { status: string; program?: string; page?: number; per_page?: number },
  fetcher: ApiFetch = globalThis.fetch,
  signal?: AbortSignal,
): Promise<LaravelPaginatedResponse<CoordinatorReportStudy>> {
  return apiRequest(
    adminQuery("/api/coordinator/reports/studies", input),
    { signal },
    fetcher,
  );
}

export interface CoordinatorReportResearcher {
  user_id: string;
  name: string | null;
  email: string | null;
  documents_count: number;
}

export interface CoordinatorReportDefense {
  id: number;
  title: string | null;
  research_stage: string | null;
  submission_status: string | null;
  status: string;
  scheduled_at: string | null;
  room: string | null;
}

export interface CoordinatorReportEvaluation {
  id: number;
  title: string | null;
  panelist: string | null;
  originality: number | null;
  methodology: number | null;
  clarity: number | null;
  submitted_at: string | null;
}

export interface CoordinatorReportMethodology {
  id: number;
  title: string | null;
  statistician: string | null;
  signed_off_at: string | null;
}

export interface CoordinatorReportInstructor {
  user_id: string;
  name: string;
  email: string;
  sections: string[];
  studies: Array<{ id: number; title: string }>;
}

export async function listCoordinatorSchedules(
  fetcher: ApiFetch = globalThis.fetch,
): Promise<DefenseScheduleResource[]> {
  return (
    await apiRequest<{ data: DefenseScheduleResource[] }>(
      "/api/coordinator/schedules",
      undefined,
      fetcher,
    )
  ).data;
}

export async function createCoordinatorSchedule(
  input: CoordinatorScheduleInput,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<DefenseScheduleResource> {
  return (
    await apiRequest<{ data: DefenseScheduleResource }>(
      "/api/coordinator/schedules",
      { method: "POST", body: JSON.stringify(input) },
      fetcher,
    )
  ).data;
}

export async function updateCoordinatorSchedule(
  scheduleId: string | number,
  input: CoordinatorScheduleUpdateInput,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<DefenseScheduleResource> {
  return (
    await apiRequest<{ data: DefenseScheduleResource }>(
      `/api/coordinator/schedules/${encodeURIComponent(String(scheduleId))}`,
      { method: "PATCH", body: JSON.stringify(input) },
      fetcher,
    )
  ).data;
}

export async function listAdviserLoad(
  fetcher: ApiFetch = globalThis.fetch,
): Promise<AdviserLoadItem[]> {
  return (
    await apiRequest<{ data: AdviserLoadItem[] }>(
      "/api/coordinator/adviser-load",
      undefined,
      fetcher,
    )
  ).data;
}

export interface CoordinatorProgramOverview {
  schema_version: 1;
  institute: { name: string };
  counts: {
    total_users: number;
    total_instructors: number;
    total_advisers: number;
    total_studies: number;
  };
  adviser_workload: AdviserLoadItem[];
  repository_status: { total: number; ongoing: number; archived: number };
  recent_activity: Array<{
    id: string;
    type: string;
    label: string;
    research_document_id: number;
    title: string;
    occurred_at: string | null;
  }>;
}

export async function getCoordinatorProgramOverview(
  fetcher: ApiFetch = globalThis.fetch,
): Promise<CoordinatorProgramOverview> {
  return (
    await apiRequest<{ data: CoordinatorProgramOverview }>(
      "/api/coordinator/program-overview",
      undefined,
      fetcher,
    )
  ).data;
}

export async function getCoordinatorProgramReport(
  program?: string,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<CoordinatorProgramReport> {
  const params = new URLSearchParams();
  if (program && program.trim() !== "") {
    params.set("program", program.trim());
  }
  const query = params.toString();
  return (
    await apiRequest<{ data: CoordinatorProgramReport }>(
      `/api/coordinator/reports${query ? `?${query}` : ""}`,
      undefined,
      fetcher,
    )
  ).data;
}

/* ------------------------------- Librarian APIs ------------------------------- */

export interface MetadataCompleteness {
  title: boolean;
  abstract: boolean;
  keywords: boolean;
  authors: boolean;
}

export interface ArchivingQueueItem {
  research_document_id: number;
  title: string;
  submission_status: string;
  archive_status: string;
  visibility: string;
  publication_year: number | null;
  metadata_completeness: MetadataCompleteness;
  updated_at: string | null;
}

export interface RepositoryCatalogRow {
  id: number;
  title: string;
  submission_status: string;
  archive_status: string;
  visibility: string;
  publication_year: number | null;
  updated_at: string | null;
  authors: Array<{ id: number; author_name: string }>;
}

export interface RepositoryCatalogResponse extends LaravelPaginatedResponse<RepositoryCatalogRow> {
  filters: { years: number[] };
}

export interface MetadataStandardsItem {
  research_document_id: number;
  title: string;
  submission_status: string;
  archive_status: string;
  publication_year: number | null;
  metadata_completeness: MetadataCompleteness;
  metadata_review: {
    id: number;
    title_complete: boolean;
    abstract_complete: boolean;
    authors_complete: boolean;
    keywords_complete: boolean;
    notes: string | null;
    review_status: string;
  } | null;
}

export interface MetadataReviewInput {
  title_complete?: boolean | null;
  abstract_complete?: boolean | null;
  authors_complete?: boolean | null;
  keywords_complete?: boolean | null;
  notes?: string | null;
  review_status?: "pending" | "complete" | "needs_correction";
}

export interface MetadataReviewResource {
  id: number;
  research_document_id: number;
  title_complete: boolean;
  abstract_complete: boolean;
  authors_complete: boolean;
  keywords_complete: boolean;
  notes: string | null;
  review_status: string;
}

export interface RetentionLogEntry {
  id: number;
  research_document_id: number | null;
  title: string | null;
  action: string;
  remarks: string | null;
  performed_by: string | null;
  activity_date: string | null;
}

export interface RetentionLogInput {
  research_document_id?: number | null;
  action:
    | "version_kept"
    | "version_superseded"
    | "final_archived"
    | "unpublished"
    | "removed";
  remarks?: string | null;
}

export async function listArchivingQueue(
  fetcher: ApiFetch = globalThis.fetch,
): Promise<ArchivingQueueItem[]> {
  return (
    await apiRequest<{ data: ArchivingQueueItem[] }>(
      "/api/librarian/archiving-queue",
      undefined,
      fetcher,
    )
  ).data;
}

export async function listRepositoryCatalog(
  input: {
    search?: string;
    visibility?: "private" | "registered_only" | "public";
    year?: number;
    page?: number;
    per_page?: number;
    sort?:
      | "title"
      | "submission_status"
      | "archive_status"
      | "visibility"
      | "publication_year"
      | "updated_at";
    direction?: "asc" | "desc";
  } = {},
  fetcher: ApiFetch = globalThis.fetch,
): Promise<RepositoryCatalogResponse> {
  const response = await apiRequest<
    | LaravelPaginatedResponse<RepositoryCatalogRow>
    | {
        filters?: { years: number[] };
        data: {
          data: RepositoryCatalogRow[];
          current_page: number;
          from: number | null;
          last_page: number;
          links: Array<{ url: string | null; label: string; active: boolean }>;
          path: string;
          per_page: number;
          to: number | null;
          total: number;
          first_page_url: string | null;
          last_page_url: string | null;
          prev_page_url: string | null;
          next_page_url: string | null;
        };
      }
  >(adminQuery("/api/librarian/catalog", input), undefined, fetcher);

  if ("meta" in response) {
    return {
      ...response,
      filters:
        "filters" in response &&
        response.filters !== null &&
        typeof response.filters === "object" &&
        "years" in response.filters &&
        Array.isArray(response.filters.years)
          ? { years: response.filters.years.map(Number) }
          : { years: [] },
    };
  }

  const page = response.data;

  return {
    data: page.data,
    links: {
      first: page.first_page_url,
      last: page.last_page_url,
      prev: page.prev_page_url,
      next: page.next_page_url,
    },
    meta: {
      current_page: page.current_page,
      from: page.from,
      last_page: page.last_page,
      links: page.links,
      path: page.path,
      per_page: page.per_page,
      to: page.to,
      total: page.total,
    },
    filters: response.filters ?? { years: [] },
  };
}

export async function listLibrarianRepositoryFiles(
  researchDocumentId: string | number,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<DocumentFileResource[]> {
  return (
    await apiRequest<{ data: DocumentFileResource[] }>(
      `/api/librarian/catalog/${encodeURIComponent(String(researchDocumentId))}/files`,
      undefined,
      fetcher,
    )
  ).data;
}

export function librarianRepositoryFilePreviewUrl(
  researchDocumentId: string | number,
  fileId: string | number,
) {
  return `/api/librarian/catalog/${encodeURIComponent(String(researchDocumentId))}/files/${encodeURIComponent(String(fileId))}/preview`;
}

export function librarianRepositoryFileDownloadUrl(
  researchDocumentId: string | number,
  fileId: string | number,
) {
  return `/api/librarian/catalog/${encodeURIComponent(String(researchDocumentId))}/files/${encodeURIComponent(String(fileId))}/download`;
}

export async function listMetadataStandards(
  fetcher: ApiFetch = globalThis.fetch,
): Promise<MetadataStandardsItem[]> {
  return (
    await apiRequest<{ data: MetadataStandardsItem[] }>(
      "/api/librarian/metadata-standards",
      undefined,
      fetcher,
    )
  ).data;
}

export async function saveMetadataReview(
  researchDocumentId: string | number,
  input: MetadataReviewInput,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<MetadataReviewResource> {
  return (
    await apiRequest<{ data: MetadataReviewResource }>(
      `/api/librarian/metadata/${encodeURIComponent(String(researchDocumentId))}`,
      { method: "PUT", body: JSON.stringify(input) },
      fetcher,
    )
  ).data;
}

export async function listRetentionLogs(
  fetcher: ApiFetch = globalThis.fetch,
): Promise<RetentionLogEntry[]> {
  return (
    await apiRequest<{ data: RetentionLogEntry[] }>(
      "/api/librarian/retention-logs",
      undefined,
      fetcher,
    )
  ).data;
}

export async function recordRetentionLog(
  input: RetentionLogInput,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<Omit<RetentionLogEntry, "performed_by">> {
  return (
    await apiRequest<{ data: Omit<RetentionLogEntry, "performed_by"> }>(
      "/api/librarian/retention-logs",
      { method: "POST", body: JSON.stringify(input) },
      fetcher,
    )
  ).data;
}

/* ------------------------------- Research office APIs ------------------------------- */

export interface ComplianceReviewResource {
  id: number;
  research_document_id: number;
  title: string | null;
  format_compliant: boolean | null;
  attachments_compliant: boolean | null;
  consent_forms_compliant: boolean | null;
  remarks: string | null;
  review_status: string;
  decided_at: string | null;
}

export interface ComplianceQueueItem {
  research_document_id: number;
  title: string;
  submission_status: string;
  archive_status: string;
  visibility: string;
  updated_at: string | null;
  compliance_review: Omit<ComplianceReviewResource, "title"> | null;
}

export interface ComplianceDecisionInput {
  format_compliant?: boolean | null;
  attachments_compliant?: boolean | null;
  consent_forms_compliant?: boolean | null;
  remarks?: string | null;
  review_status: "endorsed" | "returned";
}

export interface OfficeUserRow {
  id: string;
  email: string;
  first_name: string | null;
  middle_name: string | null;
  last_name: string | null;
  role: AdminRole;
  access_status: AccessStatus;
  created_at: string | null;
  updated_at: string | null;
}

export interface InstitutionalReport {
  schema_version: 1;
  counts: {
    total_users: number;
    active_users: number;
    pending_archiving: number;
    archived: number;
    flagged_similarity: number;
    audit_events: number;
    evaluations_submitted: number;
    methodology_signed_off: number;
  };
  by_institute: Array<{ institute: string; total: number }>;
  by_status: Array<{ status: string; total: number }>;
  by_sdg?: Array<{
    id: number;
    code: string;
    title: string;
    color_hex: string;
    total: number;
  }>;
}

export interface OfficeInstituteStudy {
  id: number;
  year: string;
  title: string;
  sdgs?: SdgResource[];
}

export async function listComplianceQueue(
  fetcher: ApiFetch = globalThis.fetch,
): Promise<ComplianceQueueItem[]> {
  return (
    await apiRequest<{ data: ComplianceQueueItem[] }>(
      "/api/office/compliance",
      undefined,
      fetcher,
    )
  ).data;
}

export async function decideCompliance(
  researchDocumentId: string | number,
  input: ComplianceDecisionInput,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<ComplianceReviewResource> {
  return (
    await apiRequest<{ data: ComplianceReviewResource }>(
      `/api/office/compliance/${encodeURIComponent(String(researchDocumentId))}`,
      { method: "PUT", body: JSON.stringify(input) },
      fetcher,
    )
  ).data;
}

export async function listOfficeUsers(
  input: {
    search?: string;
    role?: AdminRole;
    access_status?: AccessStatus;
    page?: number;
    per_page?: number;
    sort?: "last_name" | "email" | "role" | "access_status" | "created_at";
    direction?: "asc" | "desc";
  } = {},
  fetcher: ApiFetch = globalThis.fetch,
): Promise<UserDirectoryResponse<OfficeUserRow>> {
  const response = await apiRequest<
    | UserDirectoryResponse<OfficeUserRow>
    | {
        data: {
          data: OfficeUserRow[];
          current_page: number;
          from: number | null;
          last_page: number;
          links: Array<{ url: string | null; label: string; active: boolean }>;
          path: string;
          per_page: number;
          to: number | null;
          total: number;
          first_page_url: string | null;
          last_page_url: string | null;
          prev_page_url: string | null;
          next_page_url: string | null;
        };
        summary: UserDirectorySummary;
      }
  >(adminQuery("/api/office/users", input), undefined, fetcher);
  if ("meta" in response) return response;

  const page = response.data;

  return {
    data: page.data,
    links: {
      first: page.first_page_url,
      last: page.last_page_url,
      prev: page.prev_page_url,
      next: page.next_page_url,
    },
    meta: {
      current_page: page.current_page,
      from: page.from,
      last_page: page.last_page,
      links: page.links,
      path: page.path,
      per_page: page.per_page,
      to: page.to,
      total: page.total,
    },
    summary: response.summary,
  };
}

export async function updateOfficeUserAccess(
  userId: string,
  access_status: AccessStatus,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<{
  id: string;
  email: string;
  role: AdminRole;
  access_status: AccessStatus;
}> {
  return (
    await apiRequest<{
      data: {
        id: string;
        email: string;
        role: AdminRole;
        access_status: AccessStatus;
      };
    }>(
      `/api/office/users/${encodeURIComponent(userId)}`,
      { method: "PATCH", body: JSON.stringify({ access_status }) },
      fetcher,
    )
  ).data;
}

export async function getInstitutionalReport(
  fetcher: ApiFetch = globalThis.fetch,
): Promise<InstitutionalReport> {
  return (
    await apiRequest<{ data: InstitutionalReport }>(
      "/api/office/reports",
      undefined,
      fetcher,
    )
  ).data;
}

export async function listOfficeInstituteStudies(
  institute: string,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<OfficeInstituteStudy[]> {
  return (
    await apiRequest<{ data: OfficeInstituteStudy[] }>(
      `/api/office/institutes/${encodeURIComponent(institute)}/studies`,
      undefined,
      fetcher,
    )
  ).data;
}

export function officeInstituteStudyOpenUrl(
  institute: string,
  study: OfficeInstituteStudy,
): string {
  return `/api/office/institutes/${encodeURIComponent(institute)}/studies/${encodeURIComponent(study.year)}/${encodeURIComponent(study.title)}/open?id=${encodeURIComponent(String(study.id))}`;
}

/* -------------------------------- Researcher APIs -------------------------------- */

export function listResearchDocuments(
  input: {
    mine?: boolean;
    submission_status?: ResearchDocumentSummaryResource["submission_status"];
    sort?: "title" | "submission_status" | "updated_at";
    direction?: "asc" | "desc";
    page?: number;
    per_page?: number;
  } = {},
  fetcher: ApiFetch = globalThis.fetch,
): Promise<LaravelPaginatedResponse<ResearchDocumentSummaryResource>> {
  return apiRequest(
    adminQuery("/api/research", {
      ...input,
      mine: input.mine ? "1" : undefined,
    }),
    undefined,
    fetcher,
  );
}

export async function createResearchDraft(
  input: ResearchDraftInput,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<ResearchDocumentSummaryResource> {
  return (
    await apiRequest<{ data: ResearchDocumentSummaryResource }>(
      "/api/research",
      { method: "POST", body: JSON.stringify(input) },
      fetcher,
    )
  ).data;
}

export async function updateResearchDraft(
  researchDocumentId: string | number,
  input: ResearchDraftInput | ResearchMetadataInput,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<ResearchDocumentSummaryResource> {
  return (
    await apiRequest<{ data: ResearchDocumentSummaryResource }>(
      researchPath(researchDocumentId),
      { method: "PATCH", body: JSON.stringify(input) },
      fetcher,
    )
  ).data;
}

export async function submitResearchDocument(
  researchDocumentId: string | number,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<ResearchDocumentSummaryResource> {
  return (
    await apiRequest<{ data: ResearchDocumentSummaryResource }>(
      `${researchPath(researchDocumentId)}/submit`,
      { method: "POST", body: JSON.stringify({}) },
      fetcher,
    )
  ).data;
}

export async function listSdgs(
  fetcher: ApiFetch = globalThis.fetch,
): Promise<SdgResource[]> {
  return (
    await apiRequest<{ data: SdgResource[] }>("/api/sdgs", undefined, fetcher)
  ).data;
}

/**
 * Workspace access requests.
 *
 * Google stays the only authentication method. These calls let an already
 * authenticated account that has no assigned role ask for one, and let an
 * administrator decide those requests.
 */
export const REQUESTABLE_ROLES = [
  "researcher",
  "adviser",
  "instructor",
  "panel",
  "statistician",
  "coordinator",
  "librarian",
  "research_editor",
  "research-office",
] as const;

export type RequestableRole = (typeof REQUESTABLE_ROLES)[number];

export interface AccessRequestResource {
  id: number;
  user_id: string;
  email: string | null;
  requested_role: string;
  status: "pending" | "approved" | "rejected";
  full_name: string | null;
  program: string | null;
  justification: string | null;
  decided_by_email: string | null;
  decision_remarks: string | null;
  requested_at: string | null;
  decided_at: string | null;
}

export interface AccessRequestInput {
  requested_role: RequestableRole;
  full_name: string;
  program: string;
  justification: string;
}

export async function getMyAccessRequest(
  fetcher: ApiFetch = globalThis.fetch,
): Promise<AccessRequestResource | null> {
  return (
    await apiRequest<{ data: AccessRequestResource | null }>(
      "/api/access-requests/mine",
      undefined,
      fetcher,
    )
  ).data;
}

export async function submitAccessRequest(
  input: AccessRequestInput,
  fetcher: ApiFetch = globalThis.fetch,
): Promise<AccessRequestResource> {
  return (
    await apiRequest<{ data: AccessRequestResource }>(
      "/api/access-requests",
      { method: "POST", body: JSON.stringify(input) },
      fetcher,
    )
  ).data;
}

export function listAccessRequests(
  input: { status?: AccessRequestResource["status"]; page?: number } = {},
  fetcher: ApiFetch = globalThis.fetch,
): Promise<LaravelPaginatedResponse<AccessRequestResource>> {
  const params = new URLSearchParams();
  if (input.status) params.set("status", input.status);
  if (input.page) params.set("page", String(input.page));
  const query = params.toString();

  return apiRequest(
    `/api/admin/access-requests${query ? `?${query}` : ""}`,
    undefined,
    fetcher,
  );
}

export async function decideAccessRequest(
  accessRequestId: number | string,
  input: {
    decision: "approve" | "reject";
    granted_role?: RequestableRole;
    decision_remarks?: string;
  },
  fetcher: ApiFetch = globalThis.fetch,
): Promise<AccessRequestResource> {
  return (
    await apiRequest<{ data: AccessRequestResource }>(
      `/api/admin/access-requests/${encodeURIComponent(String(accessRequestId))}`,
      { method: "PATCH", body: JSON.stringify(input) },
      fetcher,
    )
  ).data;
}
