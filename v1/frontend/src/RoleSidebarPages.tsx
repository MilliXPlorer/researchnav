import { useEffect, useRef, useState } from "react";
import { formatPhilippineDateTime, philippineDateToday } from "./dateTime";
import { processingProgress } from "./processingProgress";
import UserRoleManagementWorkspace, {
  type UserDirectoryQuery,
} from "./UserRoleManagement";
import SelectMenu from "./SelectMenu";
import { DashboardKpiCard } from "./DashboardPrimitives";

const loadOfficeManagedUsers = (query: UserDirectoryQuery) =>
  listOfficeUsers({
    search: query.search || undefined,
    role: query.role || undefined,
    access_status: query.access_status || undefined,
    sort: query.sort,
    direction: query.direction,
    page: query.page,
    per_page: query.per_page,
  }).then((response) => ({
    users: response.data.map((user) => ({
      id: user.id,
      email: user.email,
      name: officeUserName(user),
      role: user.role,
      accessStatus: user.access_status,
      createdAt: user.created_at,
    })),
    summary: response.summary,
    meta: response.meta,
  }));

const saveOfficeManagedUser = async (
  user: { id: string },
  draft: { accessStatus: AccessStatus },
) => {
  await updateOfficeUserAccess(user.id, draft.accessStatus);
};
import {
  Archive,
  ArrowLeft,
  Building2,
  ChevronRight,
  ClipboardList,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Folder,
  FolderOpen,
  PenLine,
  GraduationCap,
  Globe2,
  Layers3,
  Mail,
  MessageSquareText,
  Pencil,
  Plus,
  Power,
  Printer,
  RefreshCw,
  Send,
  Trash2,
  User,
  UserCog,
  UserPlus,
  UserRound,
  UserRoundCheck,
  UserRoundX,
  Users,
  UsersRound,
  Search,
} from "lucide-react";
import {
  ApiError,
  checkContentUploadSimilarity,
  checkTitleQuerySimilarity,
  selectContentComparison,
  clearContentComparison,
  createInstructorSection,
  getCoordinatorProgramReport,
  getCoordinatorAssignmentStudies,
  getCoordinatorResearchDetails,
  getCoordinatorRepositoryDetail,
  coordinatorRepositoryDownloadUrl,
  getInstructorProjectTeam,
  getInternalResearch,
  getResearchPeople,
  getInstitutionalReport,
  listAdviserAdvisees,
  listAdviserMonitoring,
  listAdviserPendingReviews,
  listAdviserFeedbackHistory,
  listAdviserSimilarityAlerts,
  listAdviserLoad,
  listCoordinatorResearchAssignments,
  listCoordinatorRepository,
  listCoordinatorReportStudies,
  listInstructorClassReports,
  listInstructorMonitoring,
  listInstructorPanelists,
  listInstructorAssignedSubmissions,
  listInstructorSections,
  listInstitutes,
  listInstructorSimilarityOverview,
  listInstructorStudents,
  listInstructorProjectTeamCandidates,
  listOfficeUsers,
  listPanelAssignments,
  listPanelHistory,
  listProvisionedAccounts,
  listRepositoryCatalog,
  searchArchivedRoleRepository,
  listLibrarianRepositoryFiles,
  librarianRepositoryFileDownloadUrl,
  librarianRepositoryFilePreviewUrl,
  listResearchDocuments,
  listMetadataStandards,
  listRetentionLogs,
  listSectionDocuments,
  listSectionDocumentMembers,
  listSectionMembers,
  listStatisticianQueue,
  listStatisticianSignoffs,
  listSupportAssignmentInbox,
  listLibrarianAssignedResearch,
  listLibrarianMonitoring,
  listEditorAssignedResearch,
  listUserLogs,
  clearUserLogs,
  listEditorMonitoring,
  markStatisticalReviewNotApplicable,
  provisionAccount,
  recordRetentionLog,
  removeSectionMember,
  addSectionDocumentMember,
  removeSectionDocumentMember,
  replaceInstructorProjectTeam,
  replaceInstructorProjectTeamRole,
  createSectionProject,
  updateSectionProjectTitle,
  deleteSectionProject,
  returnMethodologyForClarification,
  respondToSupportAssignment,
  saveLibrarianMonitoring,
  saveLibrarianReferenceReview,
  saveEditorMonitoring,
  saveEditorReview,
  saveAdviserMonitoring,
  saveMetadataReview,
  saveStatisticianChecklist,
  signOffMethodology,
  saveInstructorMonitoring,
  assignInstructorPanelist,
  submitPanelEvaluation,
  submitResearchDocument,
  verifyInstructorMonitoring,
  updateResearchDraft,
  updateInstructorSection,
  updateOfficeUserAccess,
  uploadResearchFile,
  addSectionMembers,
  type AccessStatus,
  type AdminRole,
  type CoordinatorProgramReport,
  type CoordinatorAssignmentStudy,
  type CoordinatorAssignmentUser,
  type AdviserLoadItem,
  type DocumentFileResource,
  type InstructorSectionDocumentItem,
  type InstructorSectionResource,
  type InstructorStudentResource,
  type InstructorMonitoringEntry,
  type InstructorProjectTeam,
  type ProjectTeamPerson,
  type LaravelPaginatedResponse,
  type MetadataStandardsItem,
  type PanelAssignmentResource,
  type ResearchDocumentSummaryResource,
  type ResearchPeopleResource,
  type StatisticianQueueItem,
} from "./api";
import type {
  ContentComparisonPassage,
  ContentComparisonSelectionResult,
} from "./api";
import ManuscriptFilePicker from "./ManuscriptFilePicker";
import {
  Button,
  Pagination,
  ResultsPerPage,
  SortableHeader,
  ToastNotification,
} from "./components";
import {
  AcademicYearSelect,
  DatePickerInput,
  PublicationYearInput,
} from "./dateControls";
import { instituteNames, programsByInstitute, roleConfigs } from "./data";
import { ConfirmDialog, Modal } from "./Modal";
import ResearchActivity from "./ResearchActivity";
import ResearchFolderRow from "./ResearchFolderRow";
import SimilarityResults from "./SimilarityResults";
import AssignedResearchFolders from "./AssignedResearchFolders";
import StudyWorkspace from "./StudyWorkspace";
import ResearchProgressUpdates from "./ResearchProgressUpdates";
import PublicResearchMetadataDialog from "./PublicResearchMetadataDialog";
import { classificationLabel, formatSimilarityPercentage } from "./similarity";
import type { ResearchRecord, Role } from "./types";
import { useLiveFilters } from "./useLiveFilters";
import { useClientSorting } from "./useClientSorting";
import { matchesStudySearch } from "./studySearch";
import { SdgSelector } from "./SdgMetadata";
import { SdgIcon } from "./SdgIcon";
import {
  buildOfficeReportCsv,
  officeReportOptions,
  type OfficeReportSection,
} from "./officeReportExport";

const roles: AdminRole[] = [
  "admin",
  "researcher",
  "adviser",
  "instructor",
  "panel",
  "statistician",
  "coordinator",
  "librarian",
  "research_editor",
  "research-office",
];
import ManageRepository from "./ManageRepository";

const accessStatuses: AccessStatus[] = ["active", "invited", "blocked"];
const researchStages = ["title_proposal", "ongoing", "completed"];

type LoadState<T> =
  | { status: "loading" }
  | { status: "ready"; data: T }
  | { status: "error"; message: string };

function useLoad<T>(load: () => Promise<T>, attempt: number): LoadState<T> {
  const [state, setState] = useState<LoadState<T>>({ status: "loading" });
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });
  useEffect(() => {
    let cancelled = false;
    loadRef
      .current()
      .then((data) => {
        if (!cancelled) setState({ status: "ready", data });
      })
      .catch((error: unknown) => {
        if (!cancelled)
          setState({
            status: "error",
            message: friendlyError(error, "This data is currently unavailable"),
          });
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);
  return state;
}

function useAttempt(): [number, () => void] {
  const [attempt, setAttempt] = useState(0);
  return [attempt, () => setAttempt((current) => current + 1)];
}

export default function RoleSidebarPage({
  role,
  selectedNav,
  navigate,
  similarityMode,
  instructorSectionId,
  instructorProjectDocumentId,
  actorKey,
}: {
  role: Role;
  selectedNav: string;
  navigate: (path: string) => void;
  similarityMode?: "title" | "content";
  instructorSectionId?: string | number;
  instructorProjectDocumentId?: string | number;
  actorKey?: string;
}) {
  switch (role) {
    case "research_editor":
      switch (selectedNav) {
        case "Dashboard":
          return <EditorDashboard role={role} />;
        case "Assigned Research":
        case "Research Folders":
          return <AssignedResearchFolders role={role} actorKey={actorKey} />;
        case "Repository":
          return <ArchivedRoleRepository role={role} />;
        case "Editorial Review":
          return <EditorReview role={role} />;
        case "Monitoring":
          return <EditorMonitoring role={role} />;
        case "User Logs":
          return <UserLogs role={role} />;
        default:
          return null;
      }
    case "adviser":
      switch (selectedNav) {
        case "Assigned Research":
        case "Research Folders":
          return <AssignedResearchFolders role={role} actorKey={actorKey} />;
        case "My Advisees":
          return <AdviserAdvisees role={role} navigate={navigate} />;
        case "Pending Reviews":
        case "Title Review":
          return (
            <AdviserPendingReviews
              role={role}
              navigate={navigate}
              stage="title_proposal"
            />
          );
        case "Manuscript Review":
          return (
            <AdviserPendingReviews
              role={role}
              navigate={navigate}
              stage="manuscript"
            />
          );
        case "Research Progress Updates":
          return <ResearchProgressUpdates role={role} />;
        case "Monitoring":
          return <AdviserMonitoring role={role} />;
        case "Similarity Alerts":
          return <AdviserSimilarityAlerts role={role} navigate={navigate} />;
        case "Feedback History":
          return <AdviserFeedbackHistory role={role} />;
        case "User Logs":
          return <UserLogs role={role} />;
        default:
          return null;
      }
    case "instructor":
      switch (selectedNav) {
        case "Title Proposals":
        case "Title Review":
          return (
            <InstructorAssignedSubmissions
              role={role}
              navigate={navigate}
              stage="title_proposal"
            />
          );
        case "My Sections":
          return (
            <InstructorSections
              key={actorKey}
              role={role}
              navigate={navigate}
              sectionId={instructorSectionId}
              projectDocumentId={instructorProjectDocumentId}
            />
          );
        case "Assigned Submissions":
        case "Manuscript Review":
          return (
            <InstructorAssignedSubmissions
              role={role}
              navigate={navigate}
              stage="manuscript"
            />
          );
        case "Assigned Research":
          return <AssignedResearchFolders role={role} actorKey={actorKey} />;
        case "Review Submissions":
          return (
            <InstructorAssignedSubmissions
              role={role}
              navigate={navigate}
              stage="manuscript"
            />
          );
        case "Research Progress Updates":
          return <ResearchProgressUpdates role={role} />;
        case "Monitoring":
          return <InstructorMonitoring role={role} />;
        case "Panelist Availability":
          return <InstructorPanelists role={role} />;
        case "Similarity Overview":
          return <InstructorSimilarityOverview role={role} />;
        case "Class Reports":
          return <InstructorClassReports role={role} />;
        case "User Logs":
          return <UserLogs role={role} />;
        default:
          return null;
      }
    case "panel":
      switch (selectedNav) {
        case "Assigned Research":
        case "Research Folders":
          return <AssignedResearchFolders role={role} actorKey={actorKey} />;
        case "Repository":
          return <ArchivedRoleRepository role={role} />;
        case "Defense Evaluation":
        case "Evaluation Form":
          return <PanelEvaluationForm role={role} />;
        case "Availability Calendar":
          return <PanelAvailability role={role} />;
        case "Evaluation History":
        case "Panel History":
          return <PanelHistory role={role} />;
        case "User Logs":
          return <UserLogs role={role} />;
        default:
          return null;
      }
    case "statistician":
      switch (selectedNav) {
        case "Assigned Research":
        case "Research Folders":
          return <AssignedResearchFolders role={role} actorKey={actorKey} />;
        case "Repository":
          return <ArchivedRoleRepository role={role} />;
        case "Statistical Review":
        case "Methodology Checklist":
          return <StatisticianMethodologyChecklist role={role} />;
        case "Sign-offs Issued":
          return <StatisticianSignoffs role={role} />;
        case "User Logs":
          return <UserLogs role={role} />;
        default:
          return null;
      }
    case "coordinator":
      switch (selectedNav) {
        case "Research Assignments":
          return <CoordinatorResearchAssignments />;
        case "Adviser Load":
          return <CoordinatorAdviserLoad role={role} />;
        case "Account Roles":
          return <CoordinatorAccountRoles role={role} />;
        case "Repository":
          return <CoordinatorRepository role={role} navigate={navigate} />;
        case "Reports":
          return <CoordinatorReports role={role} />;
        default:
          return null;
      }
    case "librarian":
      switch (selectedNav) {
        case "Assignment Requests":
          return <LibrarianAssignmentRequests role={role} />;
        case "Assigned Research":
        case "Research Folders":
          return <AssignedResearchFolders role={role} actorKey={actorKey} />;
        case "Reference Review":
          return <LibrarianReferenceReview role={role} />;
        case "Monitoring":
          return <LibrarianMonitoring role={role} />;
        case "Repository":
        case "Repository Catalog":
          return <LibrarianRepositoryCatalog role={role} navigate={navigate} />;
        case "Metadata Standards":
          return <LibrarianMetadataStandards role={role} />;
        case "Retention & Compliance":
          return <LibrarianRetentionLogs role={role} />;
        case "User Logs":
          return <UserLogs role={role} />;
        default:
          return null;
      }
    case "research-office":
      switch (selectedNav) {
        case "Assigned Research":
        case "Research Folders":
          return <AssignedResearchFolders role={role} actorKey={actorKey} />;

        case "Similarity Check":
          return (
            <ResearcherSimilarityCheck
              key={similarityMode}
              role={role}
              initialMode={similarityMode}
            />
          );
        case "Manage Repository":
          return <ManageRepository contextLabel="Research Office" />;

        case "User & Role Management":
          return <OfficeUsers role={role} />;

        case "Reports & Exports":
          return <OfficeReports role={role} />;

        default:
          return null;
      }
    case "researcher":
      switch (selectedNav) {
        case "My Submissions":
        case "My Research":
        case "Feedback & Revisions":
        case "Research Progress":
        case "Research Progress Updates":
          return <ResearcherSubmissions role={role} navigate={navigate} />;
        case "Similarity Check":
          return (
            <ResearcherSimilarityCheck
              key={similarityMode}
              role={role}
              initialMode={similarityMode}
            />
          );
        case "Related Studies":
          return <ResearcherRelatedStudies role={role} navigate={navigate} />;
        default:
          return null;
      }
    default:
      return null;
  }
}

function PanelAvailability({ role }: { role: Role }) {
  const [selected, setSelected] = useState("");
  return (
    <div className="workspace-content admin-sidebar-page">
      <RolePageHeader
        role={role}
        title="Availability calendar"
        description="Select dates you are unavailable. Defense scheduling remains with the Coordinator."
      />
      <section className="panel-card">
        <label>
          Unavailable date
          <input
            type="date"
            value={selected}
            onChange={(event) => setSelected(event.target.value)}
          />
        </label>
        {selected && (
          <p className="admin-error">
            {displayDate(selected)} marked unavailable for this browser session
            only.
          </p>
        )}
        <p className="admin-empty">
          Unavailable dates cannot persist after refresh because the locked
          database has no safe Panelist availability field.
        </p>
      </section>
    </div>
  );
}

function UserLogs({ role }: { role: Role }) {
  const [logs, setLogs] = useState<
    Awaited<ReturnType<typeof listUserLogs>>["data"]
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [page, setPage] = useState(1);
  const [paginationMeta, setPaginationMeta] = useState<
    Awaited<ReturnType<typeof listUserLogs>>["meta"] | null
  >(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [query, setQuery] = useState({
    search: "",
    created_from: "",
    created_to: "",
  });

  function reloadLogs() {
    setLoading(true);
    setError(null);
    setAttempt((value) => value + 1);
  }

  const { filters, change } = useLiveFilters(
    { search: "", created_from: "", created_to: "" },
    (next) => {
      setPage(1);
      setQuery(next);
      setLoading(true);
      setError(null);
    },
  );
  const [sort, setSort] = useState<"action" | "subject" | "created_at" | null>(
    null,
  );
  const [direction, setDirection] = useState<"asc" | "desc">("asc");

  useEffect(() => {
    let cancelled = false;

    void listUserLogs({
      ...query,
      sort: sort || undefined,
      direction: sort ? direction : undefined,
      page: page > 1 ? page : undefined,
    })
      .then((response) => {
        if (!cancelled) {
          setLogs(response.data);
          setPaginationMeta(response.meta);
        }
      })
      .catch((reason: unknown) => {
        if (!cancelled) {
          setError(
            reason instanceof Error
              ? reason.message
              : "Unable to load your activity logs.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [attempt, direction, page, query, sort]);

  function sortLogs(column: "action" | "subject" | "created_at") {
    setPage(1);
    setLoading(true);
    setError(null);
    if (sort === column) {
      setDirection((current) => (current === "asc" ? "desc" : "asc"));
      return;
    }
    setSort(column);
    setDirection("asc");
  }
  async function clearVisibleLogs() {
    setClearing(true);
    setError(null);

    try {
      await clearUserLogs();
      setConfirmClear(false);
      setPage(1);
      reloadLogs();
    } catch (reason: unknown) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Unable to clear your visible activity logs.",
      );
    } finally {
      setClearing(false);
    }
  }
  return (
    <div className="workspace-content admin-sidebar-page">
      <RolePageHeader
        role={role}
        title="User Logs"
        description="Activity recorded for your account."
        action={
          <div className="row-actions">
            <Button
              variant="secondary"
              className="icon-button"
              disabled={loading || clearing || logs.length === 0}
              onClick={() => setConfirmClear(true)}
              aria-label="Clear Logs"
              title="Clear Logs"
            >
              <Trash2 aria-hidden="true" />
            </Button>

            <Button
              className="icon-button"
              disabled={clearing}
              onClick={reloadLogs}
              aria-label="Refresh"
              title="Refresh"
            >
              <RefreshCw aria-hidden="true" />
            </Button>
          </div>
        }
      />

      <section className="panel-card admin-data-card">
        <form
          className="admin-filters"
          onSubmit={(event) => event.preventDefault()}
        >
          <label>
            Search logs
            <input
              type="search"
              value={filters.search}
              placeholder="Action, record, or description"
              onChange={(event) => change("search", event.target.value)}
            />
          </label>
          <label>
            From
            <DatePickerInput
              type="date"
              value={filters.created_from}
              max={filters.created_to || undefined}
              onChange={(event) => change("created_from", event.target.value)}
            />
          </label>
          <label>
            To
            <DatePickerInput
              type="date"
              value={filters.created_to}
              min={filters.created_from || undefined}
              onChange={(event) => change("created_to", event.target.value)}
            />
          </label>
        </form>
      </section>

      {loading ? (
        <Loading label="Loading user logs" />
      ) : error ? (
        <InlineError message={error} retry={reloadLogs} />
      ) : logs.length === 0 ? (
        <p className="admin-empty">
          {Object.values(query).some(Boolean)
            ? "No activity matches these filters."
            : "No activity has been recorded yet."}
        </p>
      ) : (
        <section className="panel-card admin-data-card">
          <div className="admin-table-wrap">
            <table>
              <thead>
                <tr>
                  <SortableHeader
                    sortKey="action"
                    activeSort={sort}
                    direction={direction}
                    onSort={(key) =>
                      sortLogs(key as "action" | "subject" | "created_at")
                    }
                  >
                    Action
                  </SortableHeader>
                  <SortableHeader
                    sortKey="subject"
                    activeSort={sort}
                    direction={direction}
                    onSort={(key) =>
                      sortLogs(key as "action" | "subject" | "created_at")
                    }
                  >
                    Related record
                  </SortableHeader>
                  <th>Description</th>
                  <SortableHeader
                    sortKey="created_at"
                    activeSort={sort}
                    direction={direction}
                    onSort={(key) =>
                      sortLogs(key as "action" | "subject" | "created_at")
                    }
                  >
                    Date &amp; time
                  </SortableHeader>
                </tr>
              </thead>

              <tbody>
                {logs.map((log) => (
                  <tr key={log.id}>
                    <td>{label(log.action)}</td>
                    <td>
                      {log.subject
                        ? `${label(log.subject.type)} #${log.subject.id}`
                        : "—"}
                    </td>
                    <td>{log.description ?? "—"}</td>
                    <td>{displayDate(log.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {paginationMeta && (
            <Pagination
              meta={paginationMeta}
              noun="logs"
              onPage={(nextPage) => {
                setLoading(true);
                setError(null);
                setPage(nextPage);
              }}
            />
          )}
        </section>
      )}
      {confirmClear && (
        <ConfirmDialog
          title="Clear Logs"
          message="Are you sure you want to clear all logs? This action cannot be undone."
          confirmLabel="Clear Logs"
          className="clear-logs-confirmation"
          busy={clearing}
          onConfirm={() => void clearVisibleLogs()}
          onCancel={() => setConfirmClear(false)}
        />
      )}
    </div>
  );
}

function RolePageHeader({
  role,
  title,
  description,
  action,
}: {
  role?: Role;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <header className="workspace-header">
      <div>
        {role && role !== "researcher" && (
          <p className="eyebrow">
            {roleConfigs.find((config) => config.id === role)?.label}
          </p>
        )}
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action}
    </header>
  );
}

function Loading({ label }: { label: string }) {
  return (
    <section
      className="panel-card dashboard-loading"
      role="region"
      aria-label={label}
      aria-busy="true"
    >
      <p>{label}…</p>
    </section>
  );
}

function InlineError({
  message,
  retry,
}: {
  message: string;
  retry: () => void;
}) {
  return (
    <section className="panel-card dashboard-error" role="alert">
      <p>{message}</p>
      <Button variant="secondary" onClick={retry}>
        Retry
      </Button>
    </section>
  );
}

type ReportSpotlight = {
  title: string;
  description: string;
  columns: string[];
  rows: string[][];
};

function SpotlightModal({
  spotlight,
  onClose,
}: {
  spotlight: ReportSpotlight;
  onClose: () => void;
}) {
  return (
    <Modal label={spotlight.title} onClose={onClose} size="large">
      <section className="panel-card admin-data-card">
        <div className="admin-card-heading">
          <div>
            <h2>{spotlight.title}</h2>
            <p>{spotlight.description}</p>
          </div>
        </div>
        {spotlight.rows.length === 0 ? (
          <p className="admin-empty">No records in this scope.</p>
        ) : (
          <div className="admin-table-wrap">
            <table>
              <caption className="sr-only">{spotlight.title}</caption>
              <thead>
                <tr>
                  {spotlight.columns.map((column) => (
                    <th key={column}>{column}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {spotlight.rows.map((row, index) => (
                  <tr key={index}>
                    {row.map((cell, cellIndex) => (
                      <td key={cellIndex}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </Modal>
  );
}

function friendlyError(error: unknown, fallback: string) {
  if (!(error instanceof ApiError)) return fallback;
  if (error.status === 401)
    return "Session expired. Sign out and sign in again.";
  if (error.status === 403)
    return "Access denied. This action is not authorized for your account.";
  if (error.status === 404) return `${fallback} (NOT_FOUND).`;
  if (error.status === 409)
    return `The server rejected this change (${error.code}). Refresh and try again.`;
  if (error.status === 429)
    return "Too many requests. Wait a moment before trying again.";
  return error.status >= 500 || error.status === 422
    ? `${fallback} (${error.code}).`
    : `${fallback} (${error.code}).`;
}

function requireResearcherPage(
  response: LaravelPaginatedResponse<ResearchDocumentSummaryResource>,
) {
  if (
    !response ||
    !Array.isArray(response.data) ||
    !response.meta ||
    !Number.isFinite(response.meta.current_page) ||
    !Number.isFinite(response.meta.last_page) ||
    !Number.isFinite(response.meta.total)
  ) {
    throw new Error("RESEARCHER_PAGE_INVALID");
  }
  return response;
}

function displayDate(value: string | null) {
  return formatPhilippineDateTime(value);
}

function label(value: string) {
  return value
    .replaceAll("_", " ")
    .replaceAll("-", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function yesNo(value: boolean) {
  return value ? "Yes" : "No";
}

/* ---------------------------------- Adviser ---------------------------------- */

function AdviserPendingReviews({
  role,
  navigate,
  stage,
}: {
  role: Role;
  navigate: (path: string) => void;
  stage: "title_proposal" | "manuscript";
}) {
  const [attempt, reload] = useAttempt();
  const state = useLoad(() => listAdviserPendingReviews(stage), attempt);
  const titleOnly = stage === "title_proposal";
  return (
    <div className="workspace-content admin-sidebar-page">
      <RolePageHeader
        role={role}
        title={titleOnly ? "Title review" : "Manuscript review"}
        description={
          titleOnly
            ? "Review proposed titles, similarity evidence, and related studies."
            : "Review current and previous manuscript versions for assigned research."
        }
        action={<Button onClick={reload}>Refresh</Button>}
      />
      {state.status === "loading" ? (
        <Loading label="Loading pending reviews" />
      ) : state.status === "error" ? (
        <InlineError message={state.message} retry={reload} />
      ) : state.data.length === 0 ? (
        <p className="admin-empty">
          No assigned research currently requires this review.
        </p>
      ) : (
        <section className="panel-card admin-data-card">
          <div className="admin-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Research</th>
                  <th>Stage</th>
                  <th>Status</th>
                  <th>Open revisions</th>
                  <th>Updated</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {state.data.map((item) => (
                  <tr key={item.research_document_id}>
                    <td>{item.title}</td>
                    <td>{label(item.research_stage)}</td>
                    <td>{label(item.submission_status)}</td>
                    <td>{item.open_revisions}</td>
                    <td>{displayDate(item.updated_at)}</td>
                    <td>
                      <Button
                        variant="secondary"
                        onClick={() =>
                          navigate(`/research/${item.research_document_id}`)
                        }
                      >
                        Open review
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

function AdviserMonitoring({ role }: { role: Role }) {
  const [attempt, reload] = useAttempt();
  const entries = useLoad(() => listAdviserMonitoring(), attempt);
  const advisees = useLoad(() => listAdviserAdvisees(), attempt);
  const documents =
    advisees.status === "ready"
      ? advisees.data.flatMap((group) => group.documents)
      : [];
  const [researchId, setResearchId] = useState("");
  const [stage, setStage] = useState<
    InstructorMonitoringEntry["monitoring_stage"]
  >("before_proposal_defense");
  const [activity, setActivity] = useState("");
  const [remarks, setRemarks] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const { sortedRows, sort, direction, changeSort } = useClientSorting(
    entries.status === "ready" ? entries.data : [],
    {
      title: (entry) => entry.title,
      stage: (entry) => entry.monitoring_stage,
      designation: (entry) => entry.designation ?? entry.reviewer_role,
      status: (entry) => entry.status,
      signature: (entry) => entry.signature_status,
      verification: (entry) =>
        entry.verified_at ? Date.parse(entry.verified_at) : null,
    },
  );
  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!researchId || !activity.trim()) return;
    setBusy(true);
    setNotice("");
    try {
      await saveAdviserMonitoring(researchId, {
        monitoring_stage: stage,
        activity_date: philippineDateToday(),
        activity: activity.trim(),
        remarks: remarks.trim() || null,
        status: "completed",
        signature_status: "signed",
      });
      setActivity("");
      setRemarks("");
      setNotice("Adviser defense monitoring form entry saved.");
      reload();
    } catch (error) {
      setNotice(
        friendlyError(error, "Defense monitoring form could not be saved"),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="workspace-content admin-sidebar-page">
      <RolePageHeader
        role={role}
        title="Defense Monitoring Forms"
        description="Record your Adviser participation in the official form before and after proposal defense. Final verification remains with the Research Instructor."
      />
      {notice && (
        <ToastNotification
          message={notice}
          type={notice.includes("could not") ? "error" : "success"}
          onDismiss={() => setNotice("")}
        />
      )}
      {documents.length > 0 && (
        <section className="panel-card">
          <form className="admin-inline-form" onSubmit={save}>
            <label>
              Assigned research
              <select
                required
                value={researchId}
                onChange={(event) => setResearchId(event.target.value)}
              >
                <option value="">Select research</option>
                {documents.map((item) => (
                  <option
                    key={item.research_document_id}
                    value={item.research_document_id}
                  >
                    {item.title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Defense monitoring stage
              <select
                value={stage}
                onChange={(event) =>
                  setStage(
                    event.target
                      .value as InstructorMonitoringEntry["monitoring_stage"],
                  )
                }
              >
                <option value="before_proposal_defense">
                  Before Proposal Defense
                </option>
                <option value="after_proposal_defense">
                  After Proposal Defense
                </option>
              </select>
            </label>
            <label>
              Activity
              <textarea
                required
                value={activity}
                onChange={(event) => setActivity(event.target.value)}
              />
            </label>
            <label>
              Remarks
              <textarea
                value={remarks}
                onChange={(event) => setRemarks(event.target.value)}
              />
            </label>
            <Button disabled={busy}>
              {busy ? "Saving…" : "Save signed Adviser entry"}
            </Button>
          </form>
        </section>
      )}
      {entries.status === "loading" ? (
        <Loading label="Loading defense monitoring forms" />
      ) : entries.status === "error" ? (
        <InlineError message={entries.message} retry={reload} />
      ) : entries.data.length === 0 ? (
        <p className="admin-empty">
          No defense monitoring form entries are available.
        </p>
      ) : (
        <section className="panel-card admin-data-card">
          <div className="admin-table-wrap">
            <table>
              <thead>
                <tr>
                  <SortableHeader
                    sortKey="title"
                    activeSort={sort}
                    direction={direction}
                    onSort={(key) =>
                      changeSort(
                        key as
                          | "title"
                          | "stage"
                          | "designation"
                          | "status"
                          | "signature"
                          | "verification",
                      )
                    }
                  >
                    Research
                  </SortableHeader>
                  <SortableHeader
                    sortKey="stage"
                    activeSort={sort}
                    direction={direction}
                    onSort={(key) =>
                      changeSort(
                        key as
                          | "title"
                          | "stage"
                          | "designation"
                          | "status"
                          | "signature"
                          | "verification",
                      )
                    }
                  >
                    Stage
                  </SortableHeader>
                  <SortableHeader
                    sortKey="designation"
                    activeSort={sort}
                    direction={direction}
                    onSort={(key) =>
                      changeSort(
                        key as
                          | "title"
                          | "stage"
                          | "designation"
                          | "status"
                          | "signature"
                          | "verification",
                      )
                    }
                  >
                    Designation
                  </SortableHeader>
                  <th>Activity</th>
                  <th>Remarks</th>
                  <SortableHeader
                    sortKey="status"
                    activeSort={sort}
                    direction={direction}
                    onSort={(key) =>
                      changeSort(
                        key as
                          | "title"
                          | "stage"
                          | "designation"
                          | "status"
                          | "signature"
                          | "verification",
                      )
                    }
                  >
                    Status
                  </SortableHeader>
                  <SortableHeader
                    sortKey="signature"
                    activeSort={sort}
                    direction={direction}
                    onSort={(key) =>
                      changeSort(
                        key as
                          | "title"
                          | "stage"
                          | "designation"
                          | "status"
                          | "signature"
                          | "verification",
                      )
                    }
                  >
                    Signature
                  </SortableHeader>
                  <SortableHeader
                    sortKey="verification"
                    activeSort={sort}
                    direction={direction}
                    onSort={(key) =>
                      changeSort(
                        key as
                          | "title"
                          | "stage"
                          | "designation"
                          | "status"
                          | "signature"
                          | "verification",
                      )
                    }
                  >
                    Verification
                  </SortableHeader>
                </tr>
              </thead>
              <tbody>
                {sortedRows.map((entry) => (
                  <tr key={entry.id}>
                    <td>{entry.title}</td>
                    <td>{label(entry.monitoring_stage)}</td>
                    <td>{entry.designation ?? entry.reviewer_role}</td>
                    <td>{entry.activity ?? "—"}</td>
                    <td>{entry.remarks ?? "—"}</td>
                    <td>{label(entry.status)}</td>
                    <td>{label(entry.signature_status)}</td>
                    <td>
                      {entry.verified_at
                        ? displayDate(entry.verified_at)
                        : "Pending Instructor verification"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

function AdviserAdvisees({
  role,
  navigate,
}: {
  role: Role;
  navigate: (path: string) => void;
}) {
  const [attempt, reload] = useAttempt();
  const state = useLoad(() => listAdviserAdvisees(), attempt);
  return (
    <div className="workspace-content admin-sidebar-page">
      <RolePageHeader
        role={role}
        title="My advisees"
        description="Research assigned to you, grouped by the researcher who submitted it."
        action={
          <Button variant="secondary" onClick={reload}>
            <RefreshCw /> Refresh
          </Button>
        }
      />
      {state.status === "loading" ? (
        <Loading label="Loading advisees" />
      ) : state.status === "error" ? (
        <InlineError message={state.message} retry={reload} />
      ) : state.data.length === 0 ? (
        <p className="admin-empty">
          No advisees are currently assigned to your account.
        </p>
      ) : (
        <div className="admin-data-grid">
          {state.data.map((group) => (
            <section
              className="panel-card admin-data-card"
              key={group.user_id ?? group.email ?? group.name}
            >
              <div className="admin-card-heading">
                <div>
                  <h2>{group.name ?? "Unassigned researcher"}</h2>
                  <p>
                    {group.email ?? "No email on record"} ·{" "}
                    {group.documents_count} document
                    {group.documents_count === 1 ? "" : "s"}
                  </p>
                </div>
              </div>
              <AdviseeDocumentsTable
                documents={group.documents}
                navigate={navigate}
              />
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

function AdviseeDocumentsTable({
  documents,
  navigate,
}: {
  documents: Awaited<
    ReturnType<typeof listAdviserAdvisees>
  >[number]["documents"];
  navigate: (path: string) => void;
}) {
  const { sortedRows, sort, direction, changeSort } = useClientSorting(
    documents,
    {
      title: (document) => document.title,
      stage: (document) => document.research_stage,
      status: (document) => document.submission_status,
      updated: (document) =>
        document.updated_at ? Date.parse(document.updated_at) : null,
    },
  );
  const onSort = (key: string) =>
    changeSort(key as "title" | "stage" | "status" | "updated");

  return (
    <div className="admin-table-wrap">
      <table className="checker-results-table">
        <caption className="sr-only">Advisee documents</caption>
        <thead>
          <tr>
            <SortableHeader
              sortKey="title"
              activeSort={sort}
              direction={direction}
              onSort={onSort}
            >
              Title
            </SortableHeader>
            <SortableHeader
              sortKey="stage"
              activeSort={sort}
              direction={direction}
              onSort={onSort}
            >
              Stage
            </SortableHeader>
            <SortableHeader
              sortKey="status"
              activeSort={sort}
              direction={direction}
              onSort={onSort}
            >
              Status
            </SortableHeader>
            <SortableHeader
              sortKey="updated"
              activeSort={sort}
              direction={direction}
              onSort={onSort}
            >
              Updated
            </SortableHeader>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          {sortedRows.map((document) => (
            <tr key={document.research_document_id}>
              <td>{document.title}</td>
              <td>{label(document.research_stage)}</td>
              <td>{label(document.submission_status)}</td>
              <td>{displayDate(document.updated_at)}</td>
              <td>
                <Button
                  variant="secondary"
                  onClick={() =>
                    navigate(`/research/${document.research_document_id}`)
                  }
                >
                  <Eye aria-hidden="true" /> Open review
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function AdviserSimilarityAlerts({
  role,
  navigate,
}: {
  role: Role;
  navigate: (path: string) => void;
}) {
  const [attempt, reload] = useAttempt();
  const state = useLoad(() => listAdviserSimilarityAlerts(), attempt);
  return (
    <div className="workspace-content admin-sidebar-page">
      <RolePageHeader
        role={role}
        title="Similarity alerts"
        description="Flagged title-similarity matches for research assigned to you."
        action={
          <Button variant="secondary" onClick={reload}>
            <RefreshCw /> Refresh
          </Button>
        }
      />
      {state.status === "loading" ? (
        <Loading label="Loading similarity alerts" />
      ) : state.status === "error" ? (
        <InlineError message={state.message} retry={reload} />
      ) : state.data.length === 0 ? (
        <p className="admin-empty">
          No similarity alerts are currently flagged.
        </p>
      ) : (
        <section className="panel-card admin-data-card">
          <div className="admin-table-wrap">
            <table>
              <caption className="sr-only">Similarity alerts</caption>
              <thead>
                <tr>
                  <th>Research title</th>
                  <th>Matched title</th>
                  <th>Score</th>
                  <th>Classification</th>
                  <th>Status</th>
                  <th>Analyzed</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {state.data.map((alert) => (
                  <tr key={alert.id}>
                    <td>{alert.title ?? "—"}</td>
                    <td>{alert.matched_title}</td>
                    <td>
                      <ScoreCell value={alert.overall_similarity_score} />
                    </td>
                    <td>
                      {classificationLabel(alert.classification) ??
                        "Unavailable"}
                    </td>
                    <td>
                      {alert.submission_status
                        ? label(alert.submission_status)
                        : "—"}
                    </td>
                    <td>{displayDate(alert.analyzed_at)}</td>
                    <td>
                      <Button
                        variant="secondary"
                        onClick={() =>
                          navigate(`/research/${alert.research_document_id}`)
                        }
                      >
                        Open review
                      </Button>{" "}
                      <Button
                        variant="secondary"
                        onClick={() =>
                          navigate(
                            `/catalog?q=${encodeURIComponent(alert.matched_title)}`,
                          )
                        }
                      >
                        View matched study
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

function AdviserFeedbackHistory({ role }: { role: Role }) {
  const [attempt, reload] = useAttempt();
  const state = useLoad(() => listAdviserFeedbackHistory(), attempt);
  const { sortedRows, sort, direction, changeSort } = useClientSorting(
    state.status === "ready" ? state.data : [],
    {
      title: (entry) => entry.title,
      type: (entry) => entry.feedback_type,
      status: (entry) => entry.feedback_status,
      posted: (entry) =>
        entry.created_at ? Date.parse(entry.created_at) : null,
    },
  );
  return (
    <div className="workspace-content admin-sidebar-page">
      <RolePageHeader
        role={role}
        title="Feedback history"
        description="Feedback comments you have posted on assigned research."
        action={
          <Button variant="secondary" onClick={reload}>
            <RefreshCw /> Refresh
          </Button>
        }
      />
      {state.status === "loading" ? (
        <Loading label="Loading feedback history" />
      ) : state.status === "error" ? (
        <InlineError message={state.message} retry={reload} />
      ) : state.data.length === 0 ? (
        <p className="admin-empty">No feedback has been posted yet.</p>
      ) : (
        <section className="panel-card admin-data-card">
          <div className="admin-table-wrap">
            <table>
              <caption className="sr-only">Feedback history</caption>
              <thead>
                <tr>
                  <SortableHeader
                    sortKey="title"
                    activeSort={sort}
                    direction={direction}
                    onSort={(key) =>
                      changeSort(key as "title" | "type" | "status" | "posted")
                    }
                  >
                    Research title
                  </SortableHeader>
                  <SortableHeader
                    sortKey="type"
                    activeSort={sort}
                    direction={direction}
                    onSort={(key) =>
                      changeSort(key as "title" | "type" | "status" | "posted")
                    }
                  >
                    Type
                  </SortableHeader>
                  <SortableHeader
                    sortKey="status"
                    activeSort={sort}
                    direction={direction}
                    onSort={(key) =>
                      changeSort(key as "title" | "type" | "status" | "posted")
                    }
                  >
                    Status
                  </SortableHeader>
                  <th>Comment</th>
                  <SortableHeader
                    sortKey="posted"
                    activeSort={sort}
                    direction={direction}
                    onSort={(key) =>
                      changeSort(key as "title" | "type" | "status" | "posted")
                    }
                  >
                    Posted
                  </SortableHeader>
                </tr>
              </thead>
              <tbody>
                {sortedRows.map((entry) => (
                  <tr key={entry.id}>
                    <td>{entry.title ?? "—"}</td>
                    <td>{label(entry.feedback_type)}</td>
                    <td>{label(entry.feedback_status)}</td>
                    <td>{entry.comment}</td>
                    <td>{displayDate(entry.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

/* ---------------------------------- Instructor ---------------------------------- */

function CreateSectionDialog({
  onCreated,
  onClose,
}: {
  onCreated: () => void;
  onClose: () => void;
}) {
  const [name, setName] = useState("");
  const [sectionCode, setSectionCode] = useState("");
  const [academicYear, setAcademicYear] = useState("");
  const [institute, setInstitute] = useState("");
  const [institutes, setInstitutes] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    void listInstitutes()
      .then(setInstitutes)
      .catch(() => setNotice("Institute options could not be loaded."));
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");
    setBusy(true);
    try {
      await createInstructorSection({
        name: name.trim(),
        section_code: sectionCode.trim(),
        academic_year: academicYear.trim() || null,
        institute,
      });
      onCreated();
    } catch (error) {
      setNotice(friendlyError(error, "The class section could not be created"));
      setBusy(false);
    }
  }

  return (
    <Modal label="Create class section" onClose={onClose} busy={busy}>
      <div className="create-section-card">
        <h2>Create a class section</h2>
        <p>
          Add a class section to organize the student researchers and research
          documents joined to it.
        </p>
        <form
          onSubmit={submit}
          className="admin-inline-form section-dialog-form"
        >
          <label className="section-dialog-name">
            Section name
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
              maxLength={150}
            />
          </label>
          <label>
            Section code
            <input
              value={sectionCode}
              onChange={(event) => setSectionCode(event.target.value)}
              required
              maxLength={100}
            />
          </label>
          <label className="section-dialog-year">
            Academic year
            <AcademicYearSelect
              value={academicYear}
              onChange={(event) => setAcademicYear(event.target.value)}
            />
          </label>
          <label className="section-dialog-institute">
            Institute
            <select
              value={institute}
              onChange={(event) => setInstitute(event.target.value)}
              required
            >
              <option value="">Select institute</option>
              {institutes.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <div className="modal-actions">
            <Button
              type="button"
              variant="secondary"
              onClick={onClose}
              disabled={busy}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Creating…" : "Create section"}
            </Button>
          </div>
        </form>
        {notice && (
          <p
            role="status"
            className={
              notice.includes("could not") ? "admin-error" : "admin-success"
            }
          >
            {notice}
          </p>
        )}
      </div>
    </Modal>
  );
}

function ProjectAccountOptions({
  candidates,
  selectedIds,
  onToggle,
  mode = "multiple",
  groupName,
  onClear,
  disabledIds = [],
  disabledLabel,
}: {
  candidates: ProjectTeamPerson[];
  selectedIds: string[];
  onToggle: (person: ProjectTeamPerson, selected: boolean) => void;
  mode?: "single" | "multiple";
  groupName?: string;
  onClear?: () => void;
  disabledIds?: string[];
  disabledLabel?: string;
}) {
  return (
    <div className="project-team-options">
      {mode === "single" && onClear && (
        <label>
          <input
            type="radio"
            name={groupName}
            checked={selectedIds.length === 0}
            onChange={onClear}
          />
          <span>
            <strong>No assignment</strong>
            <small>Leave this project role unassigned.</small>
          </span>
        </label>
      )}
      {candidates.map((person) => {
        const disabled = disabledIds.includes(person.user_id);
        return (
          <label key={person.user_id}>
            <input
              type={mode === "single" ? "radio" : "checkbox"}
              name={mode === "single" ? groupName : undefined}
              disabled={disabled}
              checked={selectedIds.includes(person.user_id)}
              onChange={(event) => onToggle(person, event.target.checked)}
            />
            <span>
              <strong>{person.name}</strong>
              <small>{person.email}</small>
              {disabled && disabledLabel && (
                <small className="project-role-status">{disabledLabel}</small>
              )}
            </span>
          </label>
        );
      })}
    </div>
  );
}

function InstructorAssignedSubmissions({
  role,
  navigate,
  stage,
}: {
  role: Role;
  navigate: (path: string) => void;
  stage: "title_proposal" | "manuscript";
}) {
  const [attempt, reload] = useAttempt();
  const state = useLoad(
    () => listInstructorAssignedSubmissions(stage),
    attempt,
  );
  const [statusFilter, setStatusFilter] = useState("");
  const titleOnly = stage === "title_proposal";
  const filteredSubmissions =
    state.status === "ready"
      ? state.data.filter(
          (item) => !statusFilter || item.submission_status === statusFilter,
        )
      : [];

  return (
    <div className="workspace-content admin-sidebar-page">
      <RolePageHeader
        role={role}
        title={titleOnly ? "Title review" : "Manuscript review"}
        description={
          titleOnly
            ? "Review assigned research titles before proposal defense."
            : "Review assigned manuscript submissions, record decisions, and request revisions."
        }
        action={
          <Button variant="secondary" onClick={reload}>
            <RefreshCw /> Refresh
          </Button>
        }
      />
      {state.status === "loading" ? (
        <Loading label="Loading assigned submissions" />
      ) : state.status === "error" ? (
        <InlineError message={state.message} retry={reload} />
      ) : state.data.length === 0 ? (
        <p className="admin-empty">
          No active instructor review assignments are available.
        </p>
      ) : (
        <div className="instructor-assignment-groups">
          <div className="admin-filters instructor-review-filters">
            <label>
              Submission status
              <select
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
              >
                <option value="">All statuses</option>
                {Array.from(
                  new Set(
                    state.data
                      .map((item) => item.submission_status)
                      .filter(Boolean),
                  ),
                ).map((status) => (
                  <option key={status} value={status}>
                    {label(status)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {filteredSubmissions.length === 0 && (
            <p className="admin-empty">
              No assigned submissions match this status.
            </p>
          )}
          {filteredSubmissions.length > 0 && (
            <section className="panel-card admin-data-card">
              <div className="admin-card-heading">
                <div>
                  <p className="eyebrow">Review queue</p>
                  <h2>
                    {titleOnly ? "Title proposals" : "Manuscript submissions"}
                  </h2>
                </div>
                <span className="activity-tag">
                  {filteredSubmissions.length}
                </span>
              </div>
              <div className="admin-table-wrap">
                <table className="checker-results-table">
                  <caption className="sr-only">
                    {titleOnly ? "Title" : "Manuscript"} review assignments
                  </caption>
                  <thead>
                    <tr>
                      <th>Research title</th>
                      <th>Researcher</th>
                      <th>Stage</th>
                      <th>Status</th>
                      <th>Updated</th>
                      <th>Review</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredSubmissions.map((item) => (
                      <tr key={item.research_document_id}>
                        <td>{item.title}</td>
                        <td>{item.submitter ?? "—"}</td>
                        <td>{label(item.research_stage)}</td>
                        <td>{label(item.submission_status)}</td>
                        <td>{displayDate(item.updated_at)}</td>
                        <td>
                          <Button
                            variant="secondary"
                            onClick={() =>
                              navigate(
                                `/research/${item.research_document_id}?tab=documents`,
                              )
                            }
                          >
                            Open review
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

function InstructorPanelists({ role }: { role: Role }) {
  const [attempt, reload] = useAttempt();
  const panelists = useLoad(() => listInstructorPanelists(), attempt);
  const research = useLoad(() => listInstructorAssignedSubmissions(), attempt);
  const [researchId, setResearchId] = useState(0);
  const [panelistId, setPanelistId] = useState("");
  const [designation, setDesignation] = useState<
    "panel_member" | "panel_chair"
  >("panel_member");
  return (
    <div className="workspace-content admin-sidebar-page">
      <RolePageHeader
        role={role}
        title="Panelist availability"
        description="View eligible Panelists and assign Panel Members or a Panel Chair to an assigned research study."
      />
      {panelists.status === "loading" ? (
        <Loading label="Loading Panelists" />
      ) : panelists.status === "error" ? (
        <InlineError message={panelists.message} retry={reload} />
      ) : (
        <>
          <section className="panel-card admin-data-card">
            {panelists.data.map((item) => (
              <p key={item.id}>
                <strong>{item.name}</strong> · {item.email} · Availability dates
                unavailable because the locked schema has no persistence
                support.
              </p>
            ))}
          </section>
          <section className="panel-card">
            <form
              className="admin-inline-form"
              onSubmit={(event) => {
                event.preventDefault();
                void assignInstructorPanelist(
                  researchId,
                  panelistId,
                  designation,
                ).then(reload);
              }}
            >
              <label>
                Research
                <select
                  required
                  value={researchId || ""}
                  onChange={(event) =>
                    setResearchId(Number(event.target.value))
                  }
                >
                  <option value="">Select</option>
                  {research.status === "ready" &&
                    research.data.map((item) => (
                      <option
                        key={item.research_document_id}
                        value={item.research_document_id}
                      >
                        {item.title}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Panelist
                <select
                  required
                  value={panelistId}
                  onChange={(event) => setPanelistId(event.target.value)}
                >
                  <option value="">Select</option>
                  {panelists.data.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Designation
                <select
                  value={designation}
                  onChange={(event) =>
                    setDesignation(event.target.value as typeof designation)
                  }
                >
                  <option value="panel_member">Panel Member</option>
                  <option value="panel_chair">Panel Chair</option>
                </select>
              </label>
              <Button>Assign Panelist</Button>
            </form>
          </section>
        </>
      )}
    </div>
  );
}

function InstructorMonitoring({ role }: { role: Role }) {
  const [attempt, reload] = useAttempt();
  const entries = useLoad(() => listInstructorMonitoring(), attempt);
  const assignments = useLoad(
    () => listInstructorAssignedSubmissions(),
    attempt,
  );
  const [researchId, setResearchId] = useState("");
  const [stage, setStage] = useState<
    InstructorMonitoringEntry["monitoring_stage"]
  >("before_proposal_defense");
  const [activity, setActivity] = useState("");
  const [remarks, setRemarks] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const { sortedRows, sort, direction, changeSort } = useClientSorting(
    entries.status === "ready" ? entries.data : [],
    {
      title: (entry) => entry.title,
      stage: (entry) => entry.monitoring_stage,
      designation: (entry) => entry.designation ?? entry.reviewer_role,
      status: (entry) => entry.status,
      signature: (entry) => entry.signature_status,
      verified: (entry) =>
        entry.verified_at ? Date.parse(entry.verified_at) : null,
    },
  );
  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!researchId || !activity.trim()) return;
    setBusy(true);
    setNotice("");
    try {
      await saveInstructorMonitoring(researchId, {
        monitoring_stage: stage,
        activity_date: philippineDateToday(),
        activity: activity.trim(),
        remarks: remarks.trim() || null,
        status: "completed",
        signature_status: "signed",
      });
      setActivity("");
      setRemarks("");
      setNotice("Defense monitoring form entry saved.");
      reload();
    } catch (error) {
      setNotice(
        friendlyError(error, "Defense monitoring form could not be saved"),
      );
    } finally {
      setBusy(false);
    }
  }
  async function verify() {
    if (!researchId) return;
    setBusy(true);
    setNotice("");
    try {
      await verifyInstructorMonitoring(researchId, stage);
      setNotice("Defense monitoring form verified.");
      reload();
    } catch (error) {
      setNotice(
        friendlyError(error, "Defense monitoring form could not be verified"),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="workspace-content admin-sidebar-page">
      <RolePageHeader
        role={role}
        title="Defense Monitoring Forms"
        description="Official before- and after-proposal-defense forms verified by the Research Instructor."
      />
      {notice && (
        <ToastNotification
          message={notice}
          type={notice.includes("could not") ? "error" : "success"}
          onDismiss={() => setNotice("")}
        />
      )}
      {assignments.status === "ready" && assignments.data.length > 0 && (
        <section className="panel-card">
          <form className="admin-inline-form" onSubmit={save}>
            <label>
              Research
              <select
                value={researchId}
                onChange={(event) => setResearchId(event.target.value)}
                required
              >
                <option value="">Select assigned research</option>
                {assignments.data.map((item) => (
                  <option
                    key={item.research_document_id}
                    value={item.research_document_id}
                  >
                    {item.title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Defense monitoring stage
              <select
                value={stage}
                onChange={(event) =>
                  setStage(
                    event.target
                      .value as InstructorMonitoringEntry["monitoring_stage"],
                  )
                }
              >
                <option value="before_proposal_defense">
                  Before Proposal Defense
                </option>
                <option value="after_proposal_defense">
                  After Proposal Defense
                </option>
              </select>
            </label>
            <label>
              Activity
              <textarea
                value={activity}
                onChange={(event) => setActivity(event.target.value)}
                required
              />
            </label>
            <label>
              Remarks
              <textarea
                value={remarks}
                onChange={(event) => setRemarks(event.target.value)}
              />
            </label>
            <div className="row-actions">
              <Button disabled={busy}>Save signed entry</Button>
              <Button
                type="button"
                variant="secondary"
                disabled={busy || !researchId}
                onClick={() => void verify()}
              >
                Verify defense form
              </Button>
            </div>
          </form>
        </section>
      )}
      {entries.status === "loading" || assignments.status === "loading" ? (
        <Loading label="Loading defense monitoring forms" />
      ) : entries.status === "error" ? (
        <InlineError message={entries.message} retry={reload} />
      ) : entries.data.length === 0 ? (
        <p className="admin-empty">
          No defense monitoring form records are available.
        </p>
      ) : (
        <section className="panel-card admin-data-card">
          <div className="admin-table-wrap">
            <table>
              <thead>
                <tr>
                  <SortableHeader
                    sortKey="title"
                    activeSort={sort}
                    direction={direction}
                    onSort={(key) =>
                      changeSort(
                        key as
                          | "title"
                          | "stage"
                          | "designation"
                          | "status"
                          | "signature"
                          | "verified",
                      )
                    }
                  >
                    Research
                  </SortableHeader>
                  <SortableHeader
                    sortKey="stage"
                    activeSort={sort}
                    direction={direction}
                    onSort={(key) =>
                      changeSort(
                        key as
                          | "title"
                          | "stage"
                          | "designation"
                          | "status"
                          | "signature"
                          | "verified",
                      )
                    }
                  >
                    Stage
                  </SortableHeader>
                  <SortableHeader
                    sortKey="designation"
                    activeSort={sort}
                    direction={direction}
                    onSort={(key) =>
                      changeSort(
                        key as
                          | "title"
                          | "stage"
                          | "designation"
                          | "status"
                          | "signature"
                          | "verified",
                      )
                    }
                  >
                    Designation
                  </SortableHeader>
                  <th>Activity</th>
                  <SortableHeader
                    sortKey="status"
                    activeSort={sort}
                    direction={direction}
                    onSort={(key) =>
                      changeSort(
                        key as
                          | "title"
                          | "stage"
                          | "designation"
                          | "status"
                          | "signature"
                          | "verified",
                      )
                    }
                  >
                    Status
                  </SortableHeader>
                  <SortableHeader
                    sortKey="signature"
                    activeSort={sort}
                    direction={direction}
                    onSort={(key) =>
                      changeSort(
                        key as
                          | "title"
                          | "stage"
                          | "designation"
                          | "status"
                          | "signature"
                          | "verified",
                      )
                    }
                  >
                    Signature
                  </SortableHeader>
                  <SortableHeader
                    sortKey="verified"
                    activeSort={sort}
                    direction={direction}
                    onSort={(key) =>
                      changeSort(
                        key as
                          | "title"
                          | "stage"
                          | "designation"
                          | "status"
                          | "signature"
                          | "verified",
                      )
                    }
                  >
                    Verified
                  </SortableHeader>
                </tr>
              </thead>
              <tbody>
                {sortedRows.map((entry) => (
                  <tr key={entry.id}>
                    <td>{entry.title}</td>
                    <td>{label(entry.monitoring_stage)}</td>
                    <td>{entry.designation ?? entry.reviewer_role}</td>
                    <td>{entry.activity ?? "—"}</td>
                    <td>{label(entry.status)}</td>
                    <td>{label(entry.signature_status)}</td>
                    <td>
                      {entry.verified_at
                        ? displayDate(entry.verified_at)
                        : "Not verified"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

const PROJECT_ROLE_FIELDS = [
  ["adviser", "Assign research adviser", "Research adviser", "adviser_id"],
  [
    "researchOffice",
    "Assign Research Office representative",
    "Research Office representative",
    "research_office_representative_id",
  ],
  ["chair", "Assign panel chair", "Panel chair", "chair_id"],
] as const;

function InstructorSections({
  role,
  navigate,
  sectionId,
  projectDocumentId,
}: {
  role: Role;
  navigate: (path: string) => void;
  sectionId?: string | number;
  projectDocumentId?: string | number;
}) {
  const [attempt, reload] = useAttempt();
  const state = useLoad(() => listInstructorSections(), attempt);
  const [pageNotice, setPageNotice] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [sectionSearch, setSectionSearch] = useState("");
  const [academicYearFilter, setAcademicYearFilter] = useState("");
  const [sectionStatusFilter, setSectionStatusFilter] = useState("");
  const [studySearch, setStudySearch] = useState("");
  const [studyStageFilter, setStudyStageFilter] = useState("");
  const [studyStatusFilter, setStudyStatusFilter] = useState("");
  const openSection =
    sectionId !== undefined && state.status === "ready"
      ? (state.data.find((item) => String(item.id) === String(sectionId)) ??
        null)
      : null;
  const [detailsNotice, setDetailsNotice] = useState("");
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [editInstitute, setEditInstitute] = useState("");
  const [institutes, setInstitutes] = useState<string[]>([]);
  const [editError, setEditError] = useState("");
  const [editSectionCode, setEditSectionCode] = useState("");
  const [editYear, setEditYear] = useState("");
  const [editBusy, setEditBusy] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState<{
    sectionId: number;
    member: InstructorStudentResource;
  } | null>(null);
  const [documentsFor, setDocumentsFor] = useState<
    Record<number, InstructorSectionDocumentItem[]>
  >({});
  const [documentsState, setDocumentsState] = useState<
    Record<number, "loading" | "ready" | "error">
  >({});
  const [studentsFor, setStudentsFor] = useState<
    Record<number, InstructorStudentResource[]>
  >({});
  const visibleStudents = (
    openSection ? (studentsFor[openSection.id] ?? []) : []
  ).filter((student) =>
    matchesStudySearch(studySearch, [studentName(student), student.email]),
  );
  const {
    sortedRows: sortedStudents,
    sort: studentSort,
    direction: studentSortDirection,
    changeSort: changeStudentSort,
  } = useClientSorting(visibleStudents, {
    student: (student) => studentName(student),
    email: (student) => student.email,
    added: (student) =>
      student.added_at ? Date.parse(student.added_at) : null,
  });
  const [studentsState, setStudentsState] = useState<
    Record<number, "loading" | "ready" | "error">
  >({});
  const [candidatesFor, setCandidatesFor] = useState<
    Record<number, InstructorStudentResource[]>
  >({});
  const [studentQueries, setStudentQueries] = useState<Record<number, string>>(
    {},
  );
  const [studentBusy, setStudentBusy] = useState<Record<number, boolean>>({});
  const [projectTeam, setProjectTeam] = useState<InstructorProjectTeam | null>(
    null,
  );
  const [selectedDocument, setSelectedDocument] =
    useState<InstructorSectionDocumentItem | null>(null);
  const [selectedResearch, setSelectedResearch] =
    useState<ResearchDocumentSummaryResource | null>(null);
  const [documentPeople, setDocumentPeople] =
    useState<ResearchPeopleResource | null>(null);
  const [documentMembers, setDocumentMembers] = useState<
    InstructorStudentResource[]
  >([]);
  const [managedDefenseStage, setManagedDefenseStage] = useState<
    "proposal" | "final"
  >("proposal");
  const [teamCandidates, setTeamCandidates] = useState<
    Record<string, ProjectTeamPerson[]>
  >({});
  const [teamSearches, setTeamSearches] = useState<Record<string, string>>({});
  const [teamDraft, setTeamDraft] = useState({
    researcher_ids: [] as string[],
    adviser_id: "",
    research_office_representative_id: "",
    chair_id: "",
    panel_member_ids: [] as string[],
  });
  const panelSearchQuery = (teamSearches.panelMembers ?? "")
    .trim()
    .toLocaleLowerCase();
  const matchingPanelCandidates = (teamCandidates.panel_member ?? []).filter(
    (person) =>
      panelSearchQuery === "" ||
      `${person.name} ${person.email}`
        .toLocaleLowerCase()
        .includes(panelSearchQuery),
  );
  const [teamLoading, setTeamLoading] = useState(false);
  const [teamBusy, setTeamBusy] = useState(false);
  const [addStudentOpen, setAddStudentOpen] = useState(false);
  const [projectDisclosures, setProjectDisclosures] = useState({
    students: false,
    adviser: false,
    researchOffice: false,
    chair: false,
    panelMembers: false,
  });
  const [projectManageOpen, setProjectManageOpen] = useState(false);
  const [confirmDocumentRemove, setConfirmDocumentRemove] =
    useState<InstructorStudentResource | null>(null);
  const [confirmTeamSave, setConfirmTeamSave] = useState<
    "adviser" | "researchOffice" | "chair" | "panelMembers" | null
  >(null);
  const teamRequestRef = useRef(0);
  const [addProjectOpen, setAddProjectOpen] = useState(false);
  const [newProjectTitle, setNewProjectTitle] = useState("");
  const [newProjectBusy, setNewProjectBusy] = useState(false);
  const [editingProject, setEditingProject] = useState(false);
  const [editProjectTitle, setEditProjectTitle] = useState("");
  const [editProjectBusy, setEditProjectBusy] = useState(false);
  const [confirmProjectDelete, setConfirmProjectDelete] = useState(false);
  const [deleteProjectBusy, setDeleteProjectBusy] = useState(false);
  const studentSearchRef = useRef<Record<number, number>>({});

  useEffect(() => {
    void listInstitutes().then(setInstitutes).catch(() => setInstitutes([]));
  }, []);
  const showingProjectPage =
    openSection !== null &&
    selectedDocument !== null &&
    projectDocumentId !== undefined &&
    String(selectedDocument.research_document_id) === String(projectDocumentId);
  const sections = state.status === "ready" ? state.data : [];
  const academicYears = Array.from(
    new Set(sections.map((section) => section.academic_year).filter(Boolean)),
  ).sort() as string[];
  const visibleSections = sections.filter(
    (section) =>
      (!academicYearFilter || section.academic_year === academicYearFilter) &&
      (!sectionStatusFilter ||
        (section.is_active ? "active" : "inactive") === sectionStatusFilter) &&
      matchesStudySearch(sectionSearch, [
        section.name,
        section.section_code,
        section.academic_year,
        section.is_active ? "active" : "inactive",
      ]),
  );
  const sectionDocuments = openSection
    ? (documentsFor[openSection.id] ?? [])
    : [];
  const studyStages = Array.from(
    new Set(
      sectionDocuments
        .map((document) => document.research_stage)
        .filter(Boolean),
    ),
  ).sort();
  const studyStatuses = Array.from(
    new Set(
      sectionDocuments
        .map((document) => document.submission_status)
        .filter(Boolean),
    ),
  ).sort();
  const visibleDocuments = sectionDocuments.filter(
    (document) =>
      (!studyStageFilter || document.research_stage === studyStageFilter) &&
      (!studyStatusFilter ||
        document.submission_status === studyStatusFilter) &&
      matchesStudySearch(studySearch, [
        document.title,
        document.research_stage,
        document.submission_status,
      ]),
  );

  function resetProjectDisclosures() {
    setProjectDisclosures({
      students: false,
      adviser: false,
      researchOffice: false,
      chair: false,
      panelMembers: false,
    });
  }

  useEffect(() => {
    const timers = studentSearchRef.current;
    return () => {
      for (const timer of Object.values(timers)) window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (!openSection) return;
    void loadDocuments(openSection.id);
    void loadStudents(openSection.id, "");
  }, [openSection, sectionId, state]);

  useEffect(() => {
    if (!openSection || projectDocumentId === undefined) return;
    const document = (documentsFor[openSection.id] ?? []).find(
      (item) => String(item.research_document_id) === String(projectDocumentId),
    );
    if (document) void openDocumentMembers(openSection.id, document);
    // Route identifiers and loaded documents intentionally drive this one-time open.
  }, [openSection, projectDocumentId, documentsFor]);

  function openSectionDetails(section: InstructorSectionResource) {
    navigate(`/app/instructor/sections/${section.id}`);
  }

  async function loadDocuments(sectionId: number) {
    setDocumentsState((current) => ({ ...current, [sectionId]: "loading" }));
    try {
      const documents = await listSectionDocuments(sectionId);
      setDocumentsFor((current) => ({ ...current, [sectionId]: documents }));
      setDocumentsState((current) => ({ ...current, [sectionId]: "ready" }));
    } catch {
      setDocumentsState((current) => ({ ...current, [sectionId]: "error" }));
    }
  }

  async function loadStudents(sectionId: number, search: string) {
    try {
      const [members, candidates] = await Promise.all([
        listSectionMembers(sectionId),
        listInstructorStudents(search),
      ]);
      setStudentsFor((current) => ({ ...current, [sectionId]: members }));
      setCandidatesFor((current) => ({ ...current, [sectionId]: candidates }));
      setStudentsState((current) => ({ ...current, [sectionId]: "ready" }));
    } catch {
      setStudentsState((current) => ({ ...current, [sectionId]: "error" }));
    }
  }

  function changeStudentQuery(sectionId: number, value: string) {
    setStudentQueries((current) => ({ ...current, [sectionId]: value }));
    const key = sectionId;
    if (studentSearchRef.current[key] !== undefined)
      window.clearTimeout(studentSearchRef.current[key]);
    studentSearchRef.current[key] = window.setTimeout(() => {
      void loadCandidates(key, value);
    }, 300);
  }

  async function loadCandidates(sectionId: number, search: string) {
    try {
      const candidates = await listInstructorStudents(search);
      setCandidatesFor((current) => ({ ...current, [sectionId]: candidates }));
    } catch {
      setCandidatesFor((current) => ({ ...current, [sectionId]: [] }));
    }
  }

  async function openDocumentMembers(
    sectionId: number,
    document: InstructorSectionDocumentItem,
  ) {
    const requestId = ++teamRequestRef.current;
    setDocumentMembers([]);
    setProjectTeam(null);
    setSelectedResearch(null);
    setDocumentPeople(null);
    setTeamCandidates({});
    setTeamDraft({
      researcher_ids: [],
      adviser_id: "",
      research_office_representative_id: "",
      chair_id: "",
      panel_member_ids: [],
    });
    setTeamBusy(false);
    setConfirmTeamSave(null);
    setConfirmDocumentRemove(null);
    setStudentBusy((current) => ({ ...current, [sectionId]: false }));
    setSelectedDocument(document);
    setTeamLoading(true);
    try {
      const [
        fullResearch,
        members,
        team,
        people,
        advisers,
        officePersonnel,
        chairs,
        panelists,
      ] = await Promise.allSettled([
        getInternalResearch(document.research_document_id),
        listSectionDocumentMembers(sectionId, document.research_document_id),
        getInstructorProjectTeam(
          sectionId,
          document.research_document_id,
          "proposal",
        ),
        getResearchPeople(document.research_document_id),
        listInstructorProjectTeamCandidates(
          sectionId,
          document.research_document_id,
          "adviser",
        ),
        listInstructorProjectTeamCandidates(
          sectionId,
          document.research_document_id,
          "research_office_representative",
        ),
        listInstructorPanelists().then((people) =>
          people.map((person) => ({
            user_id: person.id,
            name: person.name,
            email: person.email,
            team_role: "chair" as const,
          })),
        ),
        listInstructorPanelists().then((people) =>
          people.map((person) => ({
            user_id: person.id,
            name: person.name,
            email: person.email,
            team_role: "panel_member" as const,
          })),
        ),
      ]);
      if (requestId !== teamRequestRef.current) return;

      if (fullResearch.status === "fulfilled") {
        setSelectedResearch(fullResearch.value);
      } else {
        setSelectedResearch(null);
      }

      if (members.status === "fulfilled") {
        setDocumentMembers(members.value);
      }
      if (people.status === "fulfilled") {
        setDocumentPeople(people.value);
      } else {
        setDocumentPeople(null);
      }
      if (team.status === "fulfilled") {
        setProjectTeam(team.value);
        setTeamDraft({
          researcher_ids: team.value.researchers.map(
            (member) => member.user_id,
          ),
          adviser_id: team.value.adviser?.user_id ?? "",
          research_office_representative_id:
            team.value.research_office_representative?.user_id ?? "",
          chair_id: team.value.chair?.user_id ?? "",
          panel_member_ids: team.value.panel_members.map(
            (member) => member.user_id,
          ),
        });
      }
      setTeamCandidates({
        adviser: advisers.status === "fulfilled" ? advisers.value : [],
        research_office_representative:
          officePersonnel.status === "fulfilled" ? officePersonnel.value : [],
        chair: chairs.status === "fulfilled" ? chairs.value : [],
        panel_member: panelists.status === "fulfilled" ? panelists.value : [],
      });
      const failedRequest = [
        fullResearch,
        members,
        team,
        advisers,
        officePersonnel,
        chairs,
        panelists,
      ].find((result) => result.status === "rejected");
      if (failedRequest?.status === "rejected") {
        setDetailsNotice(
          friendlyError(
            failedRequest.reason,
            "Some research title assignment data could not be loaded",
          ),
        );
      }
    } catch (error) {
      if (requestId !== teamRequestRef.current) return;
      setDetailsNotice(
        friendlyError(error, "The research title members could not be loaded"),
      );
      setDocumentMembers([]);
    } finally {
      if (requestId === teamRequestRef.current) {
        setTeamLoading(false);
      }
    }
  }

  function closeDocumentFolder() {
    teamRequestRef.current += 1;
    setSelectedDocument(null);
    setDocumentMembers([]);
    setProjectTeam(null);
    setSelectedResearch(null);
    setDocumentPeople(null);
    setProjectManageOpen(false);
    resetProjectDisclosures();
    if (openSection) navigate(`/app/instructor/sections/${openSection.id}`);
  }

  function closeSectionDetails() {
    teamRequestRef.current += 1;
    navigate("/app/instructor/sections");
  }

  async function loadProjectTeamStage(
    stage: "proposal" | "final",
    options?: { openModal?: boolean; resetDisclosures?: boolean },
  ) {
    if (!openSection || !selectedDocument) return;
    setManagedDefenseStage(stage);
    if (options?.resetDisclosures) {
      resetProjectDisclosures();
    } else {
      setDetailsNotice("");
    }
    setTeamLoading(true);
    try {
      const team = await getInstructorProjectTeam(
        openSection.id,
        selectedDocument.research_document_id,
        stage,
      );
      setProjectTeam(team);
      setTeamDraft({
        researcher_ids: team.researchers.map((member) => member.user_id),
        adviser_id: team.adviser?.user_id ?? "",
        research_office_representative_id:
          team.research_office_representative?.user_id ?? "",
        chair_id: team.chair?.user_id ?? "",
        panel_member_ids: team.panel_members.map((member) => member.user_id),
      });
      if (options?.openModal) setProjectManageOpen(true);
    } catch (error) {
      setDetailsNotice(
        friendlyError(error, "The selected defense team could not be loaded"),
      );
    } finally {
      setTeamLoading(false);
    }
  }

  async function saveProjectTeamRole(
    role: "adviser" | "researchOffice" | "chair" | "panelMembers",
  ) {
    if (!openSection || !selectedDocument) return;
    const requestId = teamRequestRef.current;
    setTeamBusy(true);
    setDetailsNotice("");
    const teamRole =
      role === "researchOffice"
        ? "research_office_representative"
        : role === "panelMembers"
          ? "panel_member"
          : role;
    try {
      if (role === "panelMembers") {
        const team = await replaceInstructorProjectTeam(
          openSection.id,
          selectedDocument.research_document_id,
          {
            defense_type: managedDefenseStage,
            researcher_ids:
              projectTeam?.researchers.map((member) => member.user_id) ?? [],
            adviser_id: projectTeam?.adviser?.user_id ?? null,
            research_office_representative_id:
              projectTeam?.research_office_representative?.user_id ?? null,
            chair_id: projectTeam?.chair?.user_id ?? null,
            panel_member_ids:
              role === "panelMembers"
                ? teamDraft.panel_member_ids
                : (projectTeam?.panel_members.map((member) => member.user_id) ??
                  []),
          },
        );
        if (requestId !== teamRequestRef.current) return;
        setProjectTeam(team);
      } else {
        const field =
          role === "adviser"
            ? "adviser_id"
            : role === "researchOffice"
              ? "research_office_representative_id"
              : "chair_id";
        const team = await replaceInstructorProjectTeamRole(
          openSection.id,
          selectedDocument.research_document_id,
          managedDefenseStage,
          teamRole,
          teamDraft[field] || null,
        );
        if (requestId !== teamRequestRef.current) return;
        setProjectTeam(team);
      }
      if (requestId !== teamRequestRef.current) return;
      setDetailsNotice("Research project assignment saved.");
      resetProjectDisclosures();
    } catch (error) {
      if (requestId !== teamRequestRef.current) return;
      setDetailsNotice(
        friendlyError(error, "The project assignment could not be saved"),
      );
    } finally {
      if (requestId === teamRequestRef.current) setTeamBusy(false);
    }
  }

  function requestProjectTeamSave(
    role: "adviser" | "researchOffice" | "chair" | "panelMembers",
  ) {
    if (!projectTeam) {
      void saveProjectTeamRole(role);
      return;
    }
    const changed =
      role === "adviser"
        ? projectTeam.adviser?.user_id !== teamDraft.adviser_id
        : role === "researchOffice"
          ? projectTeam.research_office_representative?.user_id !==
            teamDraft.research_office_representative_id
          : role === "chair"
            ? projectTeam.chair?.user_id !== teamDraft.chair_id
            : projectTeam.panel_members
                .map((member) => member.user_id)
                .sort()
                .join(",") !== [...teamDraft.panel_member_ids].sort().join(",");
    const hasCurrentAssignment =
      role === "panelMembers"
        ? projectTeam.panel_members.length > 0
        : role === "researchOffice"
          ? projectTeam.research_office_representative !== null
          : role === "adviser"
            ? projectTeam.adviser !== null
            : projectTeam.chair !== null;
    if (changed && hasCurrentAssignment) {
      setConfirmTeamSave(role);
      return;
    }
    void saveProjectTeamRole(role);
  }

  function projectTeamRoleAction(
    role: "adviser" | "researchOffice" | "chair" | "panelMembers",
  ) {
    const label =
      role === "adviser"
        ? "research adviser"
        : role === "researchOffice"
          ? "Research Office representative"
          : role === "chair"
            ? "panel chair"
            : "panel members";
    const hasCurrentAssignment =
      role === "panelMembers"
        ? Boolean(projectTeam?.panel_members.length)
        : role === "researchOffice"
          ? Boolean(projectTeam?.research_office_representative)
          : role === "adviser"
            ? Boolean(projectTeam?.adviser)
            : Boolean(projectTeam?.chair);
    const hasDraftAssignment =
      role === "panelMembers"
        ? teamDraft.panel_member_ids.length > 0
        : role === "researchOffice"
          ? Boolean(teamDraft.research_office_representative_id)
          : role === "adviser"
            ? Boolean(teamDraft.adviser_id)
            : Boolean(teamDraft.chair_id);

    if (hasCurrentAssignment && !hasDraftAssignment) return `Remove ${label}`;
    return `${hasCurrentAssignment ? "Update" : "Assign"} ${label}`;
  }

  function projectTeamRoleChanged(
    role: "adviser" | "researchOffice" | "chair" | "panelMembers",
  ) {
    if (!projectTeam) return false;
    if (role === "panelMembers") {
      return (
        projectTeam.panel_members
          .map((member) => member.user_id)
          .sort()
          .join(",") !== [...teamDraft.panel_member_ids].sort().join(",")
      );
    }
    if (role === "researchOffice") {
      return (
        (projectTeam.research_office_representative?.user_id ?? "") !==
        teamDraft.research_office_representative_id
      );
    }
    return role === "adviser"
      ? (projectTeam.adviser?.user_id ?? "") !== teamDraft.adviser_id
      : (projectTeam.chair?.user_id ?? "") !== teamDraft.chair_id;
  }

  async function refreshProjectTeamCandidates(
    role: "adviser" | "researchOffice" | "chair" | "panelMembers",
  ) {
    if (!openSection || !selectedDocument) return;
    const requestId = teamRequestRef.current;
    const teamRole =
      role === "researchOffice"
        ? "research_office_representative"
        : role === "panelMembers"
          ? "panel_member"
          : role;
    try {
      const candidates: ProjectTeamPerson[] =
        teamRole === "panel_member" || teamRole === "chair"
          ? (await listInstructorPanelists()).map((person) => ({
              user_id: person.id,
              name: person.name,
              email: person.email,
              team_role: teamRole,
            }))
          : await listInstructorProjectTeamCandidates(
              openSection.id,
              selectedDocument.research_document_id,
              teamRole,
            );
      if (requestId !== teamRequestRef.current) return;
      setTeamCandidates((current) => ({
        ...current,
        [teamRole]: candidates,
      }));
    } catch (error) {
      if (requestId !== teamRequestRef.current) return;
      setDetailsNotice(
        friendlyError(error, "Eligible project staff could not be refreshed"),
      );
    }
  }

  async function addStudentToDocument(userId: string) {
    if (!openSection || !selectedDocument) return;
    const requestId = teamRequestRef.current;
    const sectionId = openSection.id;
    setStudentBusy((current) => ({ ...current, [openSection.id]: true }));
    try {
      const members = await addSectionDocumentMember(
        sectionId,
        selectedDocument.research_document_id,
        userId,
      );
      if (requestId !== teamRequestRef.current) return;
      setDocumentMembers(members);
      setDetailsNotice("Student researcher added to this research title.");
    } catch (error) {
      if (requestId !== teamRequestRef.current) return;
      setDetailsNotice(
        friendlyError(error, "The student could not be assigned to this title"),
      );
    } finally {
      if (requestId === teamRequestRef.current) {
        setStudentBusy((current) => ({ ...current, [sectionId]: false }));
      }
    }
  }

  async function removeStudentFromDocument(userId: string) {
    if (!openSection || !selectedDocument) return;
    const requestId = teamRequestRef.current;
    const sectionId = openSection.id;
    setStudentBusy((current) => ({ ...current, [openSection.id]: true }));
    try {
      const members = await removeSectionDocumentMember(
        sectionId,
        selectedDocument.research_document_id,
        userId,
      );
      if (requestId !== teamRequestRef.current) return;
      setDocumentMembers(members);
      setDetailsNotice("Student researcher removed from this research title.");
    } catch (error) {
      if (requestId !== teamRequestRef.current) return;
      setDetailsNotice(
        friendlyError(
          error,
          "The student could not be removed from this title",
        ),
      );
    } finally {
      if (requestId === teamRequestRef.current) {
        setStudentBusy((current) => ({ ...current, [sectionId]: false }));
      }
    }
  }

  async function createProject(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!openSection) return;
    const title = newProjectTitle.trim();
    if (!title) return;
    setNewProjectBusy(true);
    setDetailsNotice("");
    try {
      await createSectionProject(openSection.id, title);
      await loadDocuments(openSection.id);
      setNewProjectTitle("");
      setAddProjectOpen(false);
      setDetailsNotice("Research project created.");
      reload();
    } catch (error) {
      setDetailsNotice(
        friendlyError(error, "The research project could not be created"),
      );
    } finally {
      setNewProjectBusy(false);
    }
  }

  async function saveProjectTitle(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!openSection || !selectedDocument) return;
    setEditProjectBusy(true);
    setDetailsNotice("");
    try {
      const updated = await updateSectionProjectTitle(
        openSection.id,
        selectedDocument.research_document_id,
        editProjectTitle.trim(),
      );
      setSelectedDocument(updated);
      await loadDocuments(openSection.id);
      setEditingProject(false);
      setDetailsNotice("Research title updated.");
      reload();
    } catch (error) {
      setDetailsNotice(
        friendlyError(error, "The research title could not be updated"),
      );
    } finally {
      setEditProjectBusy(false);
    }
  }

  async function removeProject() {
    if (!openSection || !selectedDocument) return;
    setDeleteProjectBusy(true);
    setDetailsNotice("");
    try {
      await deleteSectionProject(
        openSection.id,
        selectedDocument.research_document_id,
      );
      setConfirmProjectDelete(false);
      closeDocumentFolder();
      await loadDocuments(openSection.id);
      setDetailsNotice("Research project deleted.");
      reload();
    } catch (error) {
      setConfirmProjectDelete(false);
      setDetailsNotice(
        friendlyError(error, "The research project could not be deleted"),
      );
    } finally {
      setDeleteProjectBusy(false);
    }
  }

  async function toggleActive(section: InstructorSectionResource) {
    setDetailsNotice("");
    try {
      await updateInstructorSection(section.id, {
        is_active: !section.is_active,
      });
      setDetailsNotice(`Section "${section.name}" updated.`);
      reload();
    } catch (error) {
      setDetailsNotice(
        friendlyError(error, "The section could not be updated"),
      );
    }
  }

  async function saveSection(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!openSection) return;
    setEditBusy(true);
    setEditError("");
    try {
      await updateInstructorSection(openSection.id, {
        name: editName.trim(),
        section_code: editSectionCode.trim(),
        academic_year: editYear.trim() || null,
        institute: editInstitute,
      });
      setEditError("");
      setEditing(false);
      setDetailsNotice(`Section "${editName.trim()}" updated.`);
      reload();
    } catch (error) {
      setEditError(
        error instanceof ApiError && error.fields?.institute?.[0]
          ? error.fields.institute[0]
          : friendlyError(error, "The section could not be updated"),
      );
    } finally {
      setEditBusy(false);
    }
  }

  async function addStudent(sectionId: number, userId: string) {
    setStudentBusy((current) => ({ ...current, [sectionId]: true }));
    setDetailsNotice("");
    try {
      await addSectionMembers(sectionId, [userId]);
      await loadStudents(sectionId, studentQueries[sectionId] ?? "");
      setDetailsNotice("Student researcher added to the section.");
      reload();
    } catch (error) {
      setDetailsNotice(
        friendlyError(error, "The student researcher could not be added"),
      );
    } finally {
      setStudentBusy((current) => ({ ...current, [sectionId]: false }));
    }
  }

  async function removeStudent(sectionId: number, userId: string) {
    setStudentBusy((current) => ({ ...current, [sectionId]: true }));
    setDetailsNotice("");
    try {
      await removeSectionMember(sectionId, userId);
      await loadStudents(sectionId, studentQueries[sectionId] ?? "");
      setDetailsNotice("Student researcher removed from the section.");
      reload();
    } catch (error) {
      setDetailsNotice(
        friendlyError(error, "The student researcher could not be removed"),
      );
    } finally {
      setStudentBusy((current) => ({ ...current, [sectionId]: false }));
    }
  }

  return (
    <div className="workspace-content admin-sidebar-page my-sections-page">
      {!openSection && (
        <>
          <RolePageHeader
            role={role}
            title="My sections"
            description="Manage your class sections."
            action={
              <span className="row-actions">
                <Button variant="secondary" onClick={reload}>
                  <RefreshCw /> Refresh
                </Button>
                <Button onClick={() => setCreateOpen(true)}>
                  <Plus /> Add Section
                </Button>
              </span>
            }
          />
          {pageNotice && (
            <ToastNotification
              message={pageNotice}
              type={pageNotice.includes("could not") ? "error" : "success"}
              onDismiss={() => setPageNotice("")}
            />
          )}
          {state.status === "ready" && (
            <div className="study-list-controls my-sections-controls">
              <label className="study-list-search">
                <span>Search sections or studies</span>
                <input
                  type="search"
                  value={sectionSearch}
                  placeholder="Search sections or studies..."
                  onChange={(event) => setSectionSearch(event.target.value)}
                />
              </label>
              <label>
                <span>Academic year</span>
                <select
                  aria-label="Academic year filter"
                  value={academicYearFilter}
                  onChange={(event) =>
                    setAcademicYearFilter(event.target.value)
                  }
                >
                  <option value="">All academic years</option>
                  {academicYears.map((year) => (
                    <option key={year} value={year}>
                      {year}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Status</span>
                <select
                  aria-label="Section status filter"
                  value={sectionStatusFilter}
                  onChange={(event) =>
                    setSectionStatusFilter(event.target.value)
                  }
                >
                  <option value="">All statuses</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </label>
              {(academicYearFilter || sectionStatusFilter) && (
                <Button
                  type="button"
                  variant="quiet"
                  onClick={() => {
                    setAcademicYearFilter("");
                    setSectionStatusFilter("");
                  }}
                >
                  Clear filters
                </Button>
              )}
            </div>
          )}
          {state.status === "loading" ? (
            <Loading label="Loading sections" />
          ) : state.status === "error" ? (
            <InlineError message={state.message} retry={reload} />
          ) : state.data.length === 0 ? (
            <p className="admin-empty my-sections-empty">
              No class sections have been created.
            </p>
          ) : visibleSections.length === 0 ? (
            <p className="admin-empty my-sections-empty">
              No sections or studies match your search.
            </p>
          ) : (
            <section className="section-folder-grid" aria-label="Your sections">
              {visibleSections.map((section) => (
                <button
                  type="button"
                  className="section-folder-card"
                  key={section.id}
                  onClick={() => openSectionDetails(section)}
                  aria-label={`Open section ${section.name}`}
                >
                  <span className="folder-card-icon" aria-hidden="true">
                    <Folder />
                  </span>
                  <span className="folder-card-copy">
                    <span className="folder-card-heading">
                      <strong>{section.name}</strong>
                      <span
                        className={
                          section.is_active
                            ? "badge badge-active"
                            : "badge badge-inactive"
                        }
                      >
                        {section.is_active ? "Active" : "Inactive"}
                      </span>
                    </span>
                    <small>
                      {section.section_code ?? "Section code not set"} ·{" "}
                      {section.academic_year ?? "Academic year not set"}
                    </small>
                    <small>{section.institute || "Institute not set"}</small>
                    <span>
                      {section.documents_count} project
                      {section.documents_count === 1 ? "" : "s"} ·{" "}
                      {section.members_count} student
                      {section.members_count === 1 ? "" : "s"}
                    </span>
                  </span>
                </button>
              ))}
            </section>
          )}
          {createOpen && (
            <CreateSectionDialog
              onClose={() => setCreateOpen(false)}
              onCreated={() => {
                setCreateOpen(false);
                setPageNotice("Class section created.");
                reload();
              }}
            />
          )}
        </>
      )}
      {openSection && !showingProjectPage && (
        <section
          className="section-page-view"
          aria-label={`Section details: ${openSection.name}`}
        >
          <div className="section-page-toolbar">
            <Button
              variant="secondary"
              className="icon-button"
              aria-label="Back to sections"
              title="Back to sections"
              onClick={closeSectionDetails}
            >
              <ArrowLeft />
            </Button>
          </div>
          <div className="section-details section-details-redesigned">
            <div className="section-details-header">
              <div className="section-details-heading-copy">
                <h2>{openSection.name}</h2>
                <p className="sr-only">
                  Manage enrolled researchers and the studies connected to this
                  section.
                </p>
                <div className="section-details-meta">
                  <span
                    className={
                      openSection.is_active
                        ? "badge badge-active"
                        : "badge badge-inactive"
                    }
                  >
                    {openSection.is_active ? "Active" : "Inactive"}
                  </span>
                  <span>{openSection.academic_year ?? "No academic year"}</span>
                  <span>{openSection.institute || "No institute"}</span>
                  <span>
                    {openSection.documents_count} project
                    {openSection.documents_count === 1 ? "" : "s"}
                  </span>
                  <span>
                    {openSection.members_count} student
                    {openSection.members_count === 1 ? "" : "s"}
                  </span>
                </div>
              </div>
              <div className="section-details-header-actions">
                <div className="section-details-actions">
                  <Button
                    variant="secondary"
                    className="icon-button"
                    aria-label={
                      openSection.is_active
                        ? "Deactivate section"
                        : "Activate section"
                    }
                    title={
                      openSection.is_active
                        ? "Deactivate section"
                        : "Activate section"
                    }
                    onClick={() => void toggleActive(openSection)}
                  >
                    <Power />
                  </Button>
                  <Button
                    variant="secondary"
                    className="icon-button"
                    aria-label="Edit section"
                    title="Edit section"
                    onClick={() => {
                      setEditName(openSection.name);
                      setEditSectionCode(openSection.section_code ?? "");
                      setEditYear(openSection.academic_year ?? "");
                      setEditInstitute(openSection.institute ?? "");
                      setEditError("");
                      setEditing(true);
                    }}
                  >
                    <Pencil />
                  </Button>
                </div>
              </div>
            </div>
            {detailsNotice && (
              <ToastNotification
                message={detailsNotice}
                type={detailsNotice.includes("could not") ? "error" : "success"}
                onDismiss={() => setDetailsNotice("")}
              />
            )}
            <div className="study-list-controls section-study-controls">
              <label className="study-list-search">
                <span>Search</span>
                <input
                  type="search"
                  aria-label="Search studies or researchers"
                  value={studySearch}
                  placeholder="Search projects or students..."
                  onChange={(event) => setStudySearch(event.target.value)}
                />
              </label>
              <label>
                <span>Research stage</span>
                <select
                  aria-label="Research stage filter"
                  value={studyStageFilter}
                  onChange={(event) => setStudyStageFilter(event.target.value)}
                >
                  <option value="">All stages</option>
                  {studyStages.map((stage) => (
                    <option key={stage} value={stage}>
                      {label(stage)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Submission status</span>
                <select
                  aria-label="Submission status filter"
                  value={studyStatusFilter}
                  onChange={(event) => setStudyStatusFilter(event.target.value)}
                >
                  <option value="">All statuses</option>
                  {studyStatuses.map((status) => (
                    <option key={status} value={status}>
                      {label(status)}
                    </option>
                  ))}
                </select>
              </label>
              {(studyStageFilter || studyStatusFilter) && (
                <Button
                  type="button"
                  variant="quiet"
                  onClick={() => {
                    setStudyStageFilter("");
                    setStudyStatusFilter("");
                  }}
                >
                  Clear filters
                </Button>
              )}
            </div>
            {editing && (
              <Modal
                label="Edit section"
                onClose={() => setEditing(false)}
                busy={editBusy}
              >
                <form
                  onSubmit={saveSection}
                  className="admin-inline-form section-edit-form section-dialog-form"
                >
                  <h2>Edit section</h2>
                  <label className="section-dialog-name">
                    Section name
                    <input
                      value={editName}
                      onChange={(event) => setEditName(event.target.value)}
                      required
                      maxLength={150}
                    />
                  </label>
                  <label>
                    Section code
                    <input
                      value={editSectionCode}
                      onChange={(event) =>
                        setEditSectionCode(event.target.value)
                      }
                      required
                      maxLength={100}
                    />
                  </label>
                  <label className="section-dialog-year">
                    Academic year
                    <AcademicYearSelect
                      value={editYear}
                      onChange={(event) => setEditYear(event.target.value)}
                    />
                  </label>
                  <label className="section-dialog-institute">
                    Institute
                    <select
                      value={editInstitute}
                      onChange={(event) => setEditInstitute(event.target.value)}
                      required
                    >
                      <option value="">Select institute</option>
                      {institutes.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </label>
                  {editError && (
                    <p role="alert" className="admin-error">
                      {editError}
                    </p>
                  )}
                  <div className="modal-actions">
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => setEditing(false)}
                      disabled={editBusy}
                    >
                      Cancel
                    </Button>
                    <Button type="submit" disabled={editBusy}>
                      {editBusy ? "Saving…" : "Save changes"}
                    </Button>
                  </div>
                </form>
              </Modal>
            )}
            <section className="section-detail-block research-folder-surface">
              <div className="section-block-heading">
                <div>
                  <h3>Research projects</h3>
                </div>
                <div className="section-block-heading-actions">
                  <Button
                    type="button"
                    variant="secondary"
                    className="icon-button"
                    aria-label="Add Research Project"
                    title="Add research project"
                    onClick={() => setAddProjectOpen(true)}
                  >
                    <Plus />
                  </Button>
                </div>
              </div>
              {addProjectOpen && (
                <Modal
                  label="Create research project"
                  onClose={() => setAddProjectOpen(false)}
                  busy={newProjectBusy}
                >
                  <form
                    onSubmit={createProject}
                    className="admin-inline-form section-project-create"
                    aria-label="Create research project"
                  >
                    <h2>Add research project</h2>
                    <label>
                      Research title
                      <input
                        value={newProjectTitle}
                        onChange={(event) =>
                          setNewProjectTitle(event.target.value)
                        }
                        required
                        maxLength={500}
                        placeholder="Enter the research title"
                        disabled={newProjectBusy}
                      />
                    </label>
                    <div className="modal-actions">
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => setAddProjectOpen(false)}
                        disabled={newProjectBusy}
                      >
                        Cancel
                      </Button>
                      <Button type="submit" disabled={newProjectBusy}>
                        {newProjectBusy ? "Creating…" : "Create project"}
                      </Button>
                    </div>
                  </form>
                </Modal>
              )}
              {documentsState[openSection.id] === "loading" ? (
                <Loading label="Loading documents" />
              ) : documentsState[openSection.id] === "error" ? (
                <InlineError
                  message="Section documents could not be loaded."
                  retry={() => void loadDocuments(openSection.id)}
                />
              ) : sectionDocuments.length === 0 ? (
                <div className="section-empty-folder-state">
                  <p className="admin-empty">No research projects yet.</p>
                </div>
              ) : visibleDocuments.length === 0 ? (
                <p className="admin-empty">
                  No studies match your search and filters.
                </p>
              ) : (
                <div className="research-title-folders research-folder-list">
                  {visibleDocuments.map((document) => (
                    <ResearchFolderRow
                      key={document.research_document_id}
                      title={document.title}
                      metadata={
                        <>
                          {label(document.research_stage)} ·{" "}
                          {label(document.submission_status)}
                        </>
                      }
                      detail={`Updated ${displayDate(document.updated_at)}`}
                      openLabel={`Open research project ${document.title}`}
                      onOpen={() =>
                        navigate(
                          `/app/instructor/sections/${openSection.id}/projects/${document.research_document_id}`,
                        )
                      }
                    />
                  ))}
                </div>
              )}
            </section>
            <section className="section-detail-block">
              <div className="section-block-heading">
                <div>
                  <h3>Students</h3>
                </div>
                <div className="section-block-heading-actions">
                  <Button
                    type="button"
                    variant="secondary"
                    className="icon-button"
                    aria-label="Add student"
                    title="Add student"
                    onClick={() => setAddStudentOpen(true)}
                  >
                    <UserPlus />
                  </Button>
                </div>
              </div>
              {studentsState[openSection.id] === "loading" ? (
                <Loading label="Loading students" />
              ) : studentsState[openSection.id] === "error" ? (
                <InlineError
                  message="Section students could not be loaded."
                  retry={() => {
                    setStudentsState((current) => ({
                      ...current,
                      [openSection.id]: "loading",
                    }));
                    void loadStudents(
                      openSection.id,
                      studentQueries[openSection.id] ?? "",
                    );
                  }}
                />
              ) : (studentsFor[openSection.id] ?? []).length === 0 ? (
                <p className="admin-empty section-block-empty">
                  No students enrolled.
                </p>
              ) : sortedStudents.length === 0 ? (
                <p className="admin-empty section-block-empty">
                  No researchers match your search.
                </p>
              ) : (
                <div className="admin-table-wrap">
                  <table>
                    <caption className="sr-only">
                      Student researchers in {openSection.name}
                    </caption>
                    <thead>
                      <tr>
                        <SortableHeader
                          sortKey="student"
                          activeSort={studentSort}
                          direction={studentSortDirection}
                          onSort={(key) =>
                            changeStudentSort(
                              key as "student" | "email" | "added",
                            )
                          }
                        >
                          Student
                        </SortableHeader>
                        <SortableHeader
                          sortKey="email"
                          activeSort={studentSort}
                          direction={studentSortDirection}
                          onSort={(key) =>
                            changeStudentSort(
                              key as "student" | "email" | "added",
                            )
                          }
                        >
                          Email
                        </SortableHeader>
                        <SortableHeader
                          sortKey="added"
                          activeSort={studentSort}
                          direction={studentSortDirection}
                          onSort={(key) =>
                            changeStudentSort(
                              key as "student" | "email" | "added",
                            )
                          }
                        >
                          Added
                        </SortableHeader>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sortedStudents.map((member) => (
                        <tr key={member.id}>
                          <td>{studentName(member)}</td>
                          <td>{member.email}</td>
                          <td>{displayDate(member.added_at)}</td>
                          <td>
                            <Button
                              variant="secondary"
                              className="icon-button"
                              aria-label={`Remove ${studentName(member)}`}
                              title="Remove student"
                              disabled={studentBusy[openSection.id]}
                              onClick={() =>
                                setConfirmRemove({
                                  sectionId: openSection.id,
                                  member,
                                })
                              }
                            >
                              <Trash2 />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {addStudentOpen && (
                <Modal
                  label="Add a student researcher"
                  onClose={() => setAddStudentOpen(false)}
                  busy={studentBusy[openSection.id]}
                >
                  <div className="student-add-form">
                    <h2>Add a student researcher</h2>
                    <label>
                      Search students
                      <input
                        value={studentQueries[openSection.id] ?? ""}
                        onChange={(event) =>
                          changeStudentQuery(openSection.id, event.target.value)
                        }
                        placeholder="Name or email"
                      />
                    </label>
                    <ul className="student-candidates">
                      {(candidatesFor[openSection.id] ?? []).filter(
                        (candidate) =>
                          !(studentsFor[openSection.id] ?? []).some(
                            (member) => member.id === candidate.id,
                          ),
                      ).length === 0 ? (
                        <li className="admin-empty">
                          No student researchers match the search.
                        </li>
                      ) : (
                        (candidatesFor[openSection.id] ?? [])
                          .filter(
                            (candidate) =>
                              !(studentsFor[openSection.id] ?? []).some(
                                (member) => member.id === candidate.id,
                              ),
                          )
                          .map((candidate) => (
                            <li key={candidate.id}>
                              <span className="student-candidate-copy">
                                <strong>{studentName(candidate)}</strong>
                                <small>{candidate.email}</small>
                              </span>
                              <Button
                                variant="secondary"
                                className="icon-button"
                                aria-label={`Add ${studentName(candidate)}`}
                                title={`Add ${studentName(candidate)}`}
                                disabled={studentBusy[openSection.id]}
                                onClick={() =>
                                  void addStudent(openSection.id, candidate.id)
                                }
                              >
                                <Plus />
                              </Button>
                            </li>
                          ))
                      )}
                    </ul>
                  </div>
                </Modal>
              )}
            </section>
          </div>
        </section>
      )}
      {showingProjectPage && openSection && selectedDocument && (
        <section
          className="section-page-view"
          aria-label={`Research project: ${selectedDocument.title}`}
        >
          <div className="section-page-toolbar">
            <Button
              type="button"
              variant="quiet"
              className="icon-button"
              aria-label="Back to Research Projects"
              title="Back to research projects"
              onClick={closeDocumentFolder}
            >
              <ArrowLeft />
            </Button>
          </div>
          <StudyWorkspace
            key={selectedDocument.research_document_id}
            role={role}
            researchDocumentId={selectedDocument.research_document_id}
            title={selectedDocument.title}
            context={[
              openSection.name,
              openSection.section_code ?? "Section code not set",
              openSection.academic_year ?? "Academic year not set",
              label(selectedDocument.research_stage),
              label(selectedDocument.submission_status),
            ]}
            researchers={documentMembers.map((member) => ({
              id: member.id,
              name: studentName(member),
              email: member.email,
            }))}
            sdgs={selectedResearch?.sdgs ?? []}
            projectTeam={projectTeam}
            people={documentPeople}
            teamLoading={teamLoading}
            canPostFeedback
            monitoringReadOnly={false}
            controls={{
              onEditTitle: () => {
                setEditProjectTitle(selectedDocument.title);
                setEditingProject(true);
              },
              onDeleteProject: () => setConfirmProjectDelete(true),
              onManageAssignments: teamLoading
                ? undefined
                : (stage) => {
                    void loadProjectTeamStage(stage, {
                      openModal: true,
                      resetDisclosures: true,
                    });
                  },
              onDefenseTeamStageChange: (stage) => {
                void loadProjectTeamStage(stage);
              },
              onRemoveResearcher: teamLoading
                ? undefined
                : (researcher) => {
                    const member = documentMembers.find(
                      (candidate) => candidate.id === researcher.id,
                    );
                    if (member) setConfirmDocumentRemove(member);
                  },
              researcherActionsDisabled: studentBusy[openSection.id],
            }}
          />
          {editingProject && (
            <Modal
              label="Edit research title"
              onClose={() => setEditingProject(false)}
              busy={editProjectBusy}
            >
              <form
                onSubmit={saveProjectTitle}
                className="admin-inline-form section-project-create"
                aria-label="Edit research title"
              >
                <h2>Edit research title</h2>
                <label>
                  Research title
                  <input
                    value={editProjectTitle}
                    onChange={(event) =>
                      setEditProjectTitle(event.target.value)
                    }
                    required
                    maxLength={500}
                    disabled={editProjectBusy}
                  />
                </label>
                <div className="modal-actions">
                  <Button type="submit" disabled={editProjectBusy}>
                    {editProjectBusy ? "Saving…" : "Save title"}
                  </Button>
                </div>
              </form>
            </Modal>
          )}
          {projectManageOpen && (
            <Modal
              label="Manage project assignments"
              className="modal-panel-manage-assignments"
              onClose={() => {
                resetProjectDisclosures();
                setProjectManageOpen(false);
              }}
              busy={teamBusy}
            >
              <div
                className="project-disclosures project-assignment-modal"
                aria-label="Project assignments"
              >
                <h2>Manage project assignments</h2>
                <div className="project-team-stage-control project-assignment-stage-control">
                  <label>
                    Defense stage
                    <select
                      aria-label="Assignment defense stage"
                      value={managedDefenseStage}
                      disabled={teamLoading || teamBusy}
                      onChange={(event) => {
                        void loadProjectTeamStage(
                          event.target.value as "proposal" | "final",
                          { resetDisclosures: true },
                        );
                      }}
                    >
                      <option value="proposal">Proposal Defense</option>
                      <option value="final">Final Defense</option>
                    </select>
                  </label>
                  <p className="project-picker-note">
                    {managedDefenseStage === "proposal"
                      ? "Assignments saved here apply to the proposal defense only."
                      : "Assignments saved here apply to the final defense only."}
                  </p>
                </div>
                <div
                  className="project-assignment-divider"
                  aria-hidden="true"
                />
                <div key="students">
                  <div className="project-assignment-control">
                    <span
                      className="project-assignment-icon"
                      aria-hidden="true"
                    >
                      <GraduationCap />
                    </span>
                    <span>
                      <strong>Student researchers</strong>
                      <small>Add students enrolled in this section.</small>
                    </span>
                    <Button
                      type="button"
                      aria-label="Add students"
                      title="Add students"
                      aria-expanded={projectDisclosures.students}
                      aria-controls={
                        projectDisclosures.students
                          ? "project-students-editor"
                          : undefined
                      }
                      onClick={() =>
                        setProjectDisclosures({
                          students: !projectDisclosures.students,
                          adviser: false,
                          researchOffice: false,
                          chair: false,
                          panelMembers: false,
                        })
                      }
                    >
                      <UserPlus /> Add
                    </Button>
                  </div>
                </div>
                {PROJECT_ROLE_FIELDS.map(
                  ([disclosure, buttonLabel, fieldLabel]) => (
                    <div key={disclosure}>
                      <div className="project-assignment-control">
                        <span
                          className="project-assignment-icon"
                          aria-hidden="true"
                        >
                          {disclosure === "chair" ? (
                            <UserCog />
                          ) : disclosure === "researchOffice" ? (
                            <Users />
                          ) : (
                            <User />
                          )}
                        </span>
                        <span>
                          <strong>{fieldLabel}</strong>
                        </span>
                        <Button
                          type="button"
                          variant="secondary"
                          className="icon-button"
                          aria-label={buttonLabel}
                          title={buttonLabel}
                          aria-expanded={projectDisclosures[disclosure]}
                          aria-controls={
                            projectDisclosures[disclosure]
                              ? `project-${disclosure}-editor`
                              : undefined
                          }
                          onClick={() => {
                            const opening = !projectDisclosures[disclosure];
                            setProjectDisclosures({
                              students: false,
                              adviser: false,
                              researchOffice: false,
                              chair: false,
                              panelMembers: false,
                              [disclosure]: opening,
                            });
                            if (opening) {
                              void refreshProjectTeamCandidates(disclosure);
                            }
                          }}
                        >
                          {projectTeam?.[
                            disclosure === "researchOffice"
                              ? "research_office_representative"
                              : disclosure
                          ] ? (
                            <Pencil />
                          ) : (
                            <Plus />
                          )}
                        </Button>
                      </div>
                    </div>
                  ),
                )}
                <div>
                  <div className="project-assignment-control">
                    <span
                      className="project-assignment-icon"
                      aria-hidden="true"
                    >
                      <Users />
                    </span>
                    <span>
                      <strong>Panel members</strong>
                      <small>Select the project evaluation panel.</small>
                    </span>
                    <Button
                      type="button"
                      variant="secondary"
                      className="icon-button"
                      aria-label="Assign panel members"
                      title="Assign panel members"
                      aria-expanded={projectDisclosures.panelMembers}
                      aria-controls={
                        projectDisclosures.panelMembers
                          ? "project-panel-members-editor"
                          : undefined
                      }
                      onClick={() => {
                        const opening = !projectDisclosures.panelMembers;
                        setProjectDisclosures({
                          students: false,
                          adviser: false,
                          researchOffice: false,
                          chair: false,
                          panelMembers: opening,
                        });
                        if (opening) {
                          void refreshProjectTeamCandidates("panelMembers");
                        }
                      }}
                    >
                      {projectTeam?.panel_members.length ? (
                        <Pencil />
                      ) : (
                        <Plus />
                      )}
                    </Button>
                  </div>
                </div>
                <div className="project-assignment-footer">
                  <Button
                    type="button"
                    disabled={teamBusy}
                    onClick={() => {
                      resetProjectDisclosures();
                      setProjectManageOpen(false);
                    }}
                  >
                    Done
                  </Button>
                </div>
              </div>
            </Modal>
          )}
          {projectManageOpen && projectDisclosures.students && (
            <Modal
              label="Student researchers"
              onClose={() => resetProjectDisclosures()}
              busy={teamBusy}
            >
              <div id="project-students-editor" className="title-member-picker">
                <div className="project-editor-back">
                  <Button
                    type="button"
                    variant="quiet"
                    onClick={() => resetProjectDisclosures()}
                  >
                    <ArrowLeft aria-hidden="true" /> Back
                  </Button>
                </div>
                <div className="project-editor-heading">
                  <p className="eyebrow">
                    {managedDefenseStage === "proposal"
                      ? "Proposal defense"
                      : "Final defense"}
                  </p>
                  <h3>Student researchers</h3>
                </div>
                <label>
                  Search students
                  <input
                    value={studentQueries[openSection.id] ?? ""}
                    onChange={(event) =>
                      setStudentQueries((current) => ({
                        ...current,
                        [openSection.id]: event.target.value,
                      }))
                    }
                    placeholder="Search this section roster"
                  />
                </label>
                <p className="project-picker-note">
                  Only students already enrolled in this section can be assigned
                  to the study.
                </p>
                <ul className="student-candidates">
                  {(studentsFor[openSection.id] ?? [])
                    .filter(
                      (candidate) =>
                        !documentMembers.some(
                          (member) => member.id === candidate.id,
                        ),
                    )
                    .filter((candidate) => {
                      const query = (studentQueries[openSection.id] ?? "")
                        .trim()
                        .toLocaleLowerCase();
                      return (
                        query === "" ||
                        `${studentName(candidate)} ${candidate.email}`
                          .toLocaleLowerCase()
                          .includes(query)
                      );
                    })
                    .map((candidate) => (
                      <li key={candidate.id}>
                        <span>
                          {studentName(candidate)} ({candidate.email})
                        </span>
                        <Button
                          type="button"
                          variant="secondary"
                          disabled={studentBusy[openSection.id]}
                          onClick={() =>
                            void addStudentToDocument(candidate.id)
                          }
                        >
                          Add
                        </Button>
                      </li>
                    ))}
                </ul>
              </div>
            </Modal>
          )}
          {projectManageOpen &&
            PROJECT_ROLE_FIELDS.map(([disclosure, , fieldLabel, field]) => {
              if (!projectDisclosures[disclosure]) return null;
              const candidateKey =
                disclosure === "researchOffice"
                  ? "research_office_representative"
                  : disclosure;
              const candidates = teamCandidates[candidateKey] ?? [];
              const searchQuery = (teamSearches[disclosure] ?? "")
                .trim()
                .toLocaleLowerCase();
              const matchingCandidates = candidates.filter(
                (person) =>
                  searchQuery === "" ||
                  `${person.name} ${person.email}`
                    .toLocaleLowerCase()
                    .includes(searchQuery),
              );
              return (
                <Modal
                  label={fieldLabel}
                  onClose={() => resetProjectDisclosures()}
                  busy={teamBusy}
                >
                  <div
                    id={`project-${disclosure}-editor`}
                    className="project-role-editor"
                  >
                    <div className="project-editor-back">
                      <Button
                        type="button"
                        variant="quiet"
                        onClick={() => resetProjectDisclosures()}
                      >
                        <ArrowLeft aria-hidden="true" /> Back
                      </Button>
                    </div>
                    <div className="project-editor-heading">
                      <p className="eyebrow">
                        {managedDefenseStage === "proposal"
                          ? "Proposal defense"
                          : "Final defense"}
                      </p>
                      <h3>{fieldLabel}</h3>
                    </div>
                    <p>
                      <strong>Current:</strong>{" "}
                      {projectTeam?.[
                        disclosure === "researchOffice"
                          ? "research_office_representative"
                          : disclosure
                      ]?.name ?? "Unassigned"}
                    </p>
                    <label>
                      Search and select {fieldLabel.toLowerCase()}
                      <input
                        type="search"
                        value={teamSearches[disclosure] ?? ""}
                        placeholder="Search by name or email"
                        autoComplete="off"
                        onChange={(event) =>
                          setTeamSearches((current) => ({
                            ...current,
                            [disclosure]: event.target.value,
                          }))
                        }
                      />
                    </label>
                    <fieldset>
                      <legend className="sr-only">{fieldLabel}</legend>
                      {teamLoading ? (
                        <p className="project-assignment-empty" role="status">
                          Loading eligible accounts…
                        </p>
                      ) : candidates.length === 0 ? (
                        <p className="project-assignment-empty">
                          No eligible {fieldLabel.toLowerCase()} account is
                          available. Ask the Coordinator or Administrator to
                          activate the required account first.
                        </p>
                      ) : matchingCandidates.length === 0 ? (
                        <p className="project-assignment-empty" role="status">
                          No accounts match “{teamSearches[disclosure]?.trim()}
                          ”.
                        </p>
                      ) : (
                        <ProjectAccountOptions
                          candidates={matchingCandidates}
                          selectedIds={
                            teamDraft[field] ? [teamDraft[field]] : []
                          }
                          mode="single"
                          groupName={`project-${disclosure}-selection`}
                          onClear={() =>
                            setTeamDraft((current) => ({
                              ...current,
                              [field]: "",
                            }))
                          }
                          disabledIds={
                            disclosure === "chair"
                              ? teamDraft.panel_member_ids
                              : []
                          }
                          disabledLabel={
                            disclosure === "chair" ? "Panel member" : undefined
                          }
                          onToggle={(person, selected) =>
                            setTeamDraft((current) => ({
                              ...current,
                              [field]: selected ? person.user_id : "",
                            }))
                          }
                        />
                      )}
                    </fieldset>
                    <div className="project-role-actions">
                      <span>
                        {teamDraft[field]
                          ? "1 account selected"
                          : "No account selected"}
                      </span>
                      <Button
                        type="button"
                        disabled={
                          teamBusy ||
                          teamLoading ||
                          !projectTeamRoleChanged(disclosure)
                        }
                        onClick={() => requestProjectTeamSave(disclosure)}
                      >
                        {teamBusy
                          ? "Saving…"
                          : projectTeamRoleAction(disclosure)}
                      </Button>
                    </div>
                  </div>
                </Modal>
              );
            })}
          {projectManageOpen && projectDisclosures.panelMembers && (
            <Modal
              label="Panel members"
              onClose={() => resetProjectDisclosures()}
              busy={teamBusy}
            >
              <div
                id="project-panel-members-editor"
                className="project-role-editor"
              >
                <div className="project-editor-back">
                  <Button
                    type="button"
                    variant="quiet"
                    onClick={() => resetProjectDisclosures()}
                  >
                    <ArrowLeft aria-hidden="true" /> Back
                  </Button>
                </div>
                <div className="project-editor-heading">
                  <p className="eyebrow">
                    {managedDefenseStage === "proposal"
                      ? "Proposal defense"
                      : "Final defense"}
                  </p>
                  <h3>Panel members</h3>
                </div>
                <p>
                  <strong>Current:</strong>{" "}
                  {projectTeam?.panel_members
                    .map((member) => member.name)
                    .join(", ") || "None"}
                </p>
                <label>
                  Search and select panel members
                  <input
                    type="search"
                    value={teamSearches.panelMembers ?? ""}
                    placeholder="Search by name or email"
                    onChange={(event) =>
                      setTeamSearches((current) => ({
                        ...current,
                        panelMembers: event.target.value,
                      }))
                    }
                  />
                </label>
                <fieldset>
                  <legend className="sr-only">Panel members</legend>
                  {teamLoading ? (
                    <p className="project-assignment-empty" role="status">
                      Loading eligible panel members…
                    </p>
                  ) : (teamCandidates.panel_member ?? []).length === 0 ? (
                    <p className="project-assignment-empty">
                      No eligible panel accounts are available. Ask the
                      Coordinator or Administrator to activate a Panel account
                      first.
                    </p>
                  ) : matchingPanelCandidates.length === 0 ? (
                    <p className="project-assignment-empty" role="status">
                      No panel accounts match “
                      {teamSearches.panelMembers?.trim()}”.
                    </p>
                  ) : (
                    <ProjectAccountOptions
                      candidates={matchingPanelCandidates}
                      selectedIds={teamDraft.panel_member_ids}
                      disabledIds={
                        teamDraft.chair_id ? [teamDraft.chair_id] : []
                      }
                      disabledLabel="Panel chair"
                      onToggle={(person, selected) =>
                        setTeamDraft((current) => {
                          if (
                            selected &&
                            current.panel_member_ids.length >= 3 &&
                            !current.panel_member_ids.includes(person.user_id)
                          ) {
                            return current;
                          }
                          return {
                            ...current,
                            panel_member_ids: selected
                              ? Array.from(
                                  new Set([
                                    ...current.panel_member_ids,
                                    person.user_id,
                                  ]),
                                ).slice(0, 3)
                              : current.panel_member_ids.filter(
                                  (id) => id !== person.user_id,
                                ),
                          };
                        })
                      }
                    />
                  )}
                </fieldset>
                <div className="project-role-actions">
                  <span>{teamDraft.panel_member_ids.length} / 3 selected</span>
                  <Button
                    type="button"
                    disabled={
                      teamBusy ||
                      teamLoading ||
                      !projectTeamRoleChanged("panelMembers")
                    }
                    onClick={() => requestProjectTeamSave("panelMembers")}
                  >
                    {teamBusy
                      ? "Saving…"
                      : projectTeamRoleAction("panelMembers")}
                  </Button>
                </div>
              </div>
            </Modal>
          )}
        </section>
      )}
      {confirmRemove && openSection && (
        <ConfirmDialog
          title="Remove student researcher"
          message={`Remove ${studentName(confirmRemove.member)} from "${openSection.name}"? They will no longer see this section's assigned research.`}
          confirmLabel="Remove student"
          busy={studentBusy[confirmRemove.sectionId]}
          onConfirm={() => {
            const target = confirmRemove;
            setConfirmRemove(null);
            void removeStudent(target.sectionId, target.member.id);
          }}
          onCancel={() => setConfirmRemove(null)}
        />
      )}
      {confirmDocumentRemove && openSection && selectedDocument && (
        <ConfirmDialog
          title="Remove project student"
          message={`Remove ${studentName(confirmDocumentRemove)} from "${selectedDocument.title}"?`}
          confirmLabel="Remove student"
          busy={studentBusy[openSection.id]}
          onConfirm={() => {
            const member = confirmDocumentRemove;
            setConfirmDocumentRemove(null);
            void removeStudentFromDocument(member.id);
          }}
          onCancel={() => setConfirmDocumentRemove(null)}
        />
      )}
      {confirmTeamSave && (
        <ConfirmDialog
          title="Confirm assignment change"
          message={`${projectTeamRoleAction(confirmTeamSave)} for this project?`}
          confirmLabel={projectTeamRoleAction(confirmTeamSave)}
          busy={teamBusy}
          onConfirm={() => {
            const target = confirmTeamSave;
            setConfirmTeamSave(null);
            void saveProjectTeamRole(target);
          }}
          onCancel={() => setConfirmTeamSave(null)}
        />
      )}
      {confirmProjectDelete && selectedDocument && (
        <ConfirmDialog
          title="Delete research project"
          message={`Delete "${selectedDocument.title}"? Assigned students will remain in the section roster.`}
          confirmLabel="Delete project"
          busy={deleteProjectBusy}
          onConfirm={() => void removeProject()}
          onCancel={() => setConfirmProjectDelete(false)}
        />
      )}
    </div>
  );
}
function InstructorSimilarityOverview({ role }: { role: Role }) {
  const [attempt, reload] = useAttempt();
  const state = useLoad(() => listInstructorSimilarityOverview(), attempt);
  return (
    <div className="workspace-content admin-sidebar-page">
      <RolePageHeader
        role={role}
        title="Similarity overview"
        description="The strongest title-similarity match for each assigned research."
        action={
          <Button variant="secondary" onClick={reload}>
            <RefreshCw /> Refresh
          </Button>
        }
      />
      {state.status === "loading" ? (
        <Loading label="Loading similarity overview" />
      ) : state.status === "error" ? (
        <InlineError message={state.message} retry={reload} />
      ) : state.data.length === 0 ? (
        <p className="admin-empty">
          No similarity data is available for assigned research.
        </p>
      ) : (
        <section className="panel-card admin-data-card">
          <div className="admin-table-wrap">
            <table>
              <caption className="sr-only">Similarity overview</caption>
              <thead>
                <tr>
                  <th>Research title</th>
                  <th>Status</th>
                  <th>Best match</th>
                  <th>Score</th>
                  <th>Flagged</th>
                </tr>
              </thead>
              <tbody>
                {state.data.map((item) => (
                  <tr key={item.research_document_id}>
                    <td>{item.title ?? "—"}</td>
                    <td>
                      {item.submission_status
                        ? label(item.submission_status)
                        : "—"}
                    </td>
                    <td>{item.matched_title}</td>
                    <td>
                      <ScoreCell value={item.best_similarity} />
                    </td>
                    <td>{yesNo(item.adviser_review_required)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

function InstructorClassReports({ role }: { role: Role }) {
  const [attempt, reload] = useAttempt();
  const state = useLoad(() => listInstructorClassReports(), attempt);
  return (
    <div className="workspace-content admin-sidebar-page">
      <RolePageHeader
        role={role}
        title="Class reports"
        description="Submission status and similarity buckets per class section."
        action={
          <Button variant="secondary" onClick={reload}>
            <RefreshCw /> Refresh
          </Button>
        }
      />
      {state.status === "loading" ? (
        <Loading label="Loading class reports" />
      ) : state.status === "error" ? (
        <InlineError message={state.message} retry={reload} />
      ) : state.data.length === 0 ? (
        <p className="admin-empty">No class sections are available.</p>
      ) : (
        <div className="admin-data-grid">
          {state.data.map((report) => (
            <section className="panel-card admin-data-card" key={report.id}>
              <div className="admin-card-heading">
                <div>
                  <h2>{report.name}</h2>
                  <p>
                    {report.academic_year ?? "No academic year"} ·{" "}
                    {report.documents_count} document
                    {report.documents_count === 1 ? "" : "s"}
                  </p>
                </div>
              </div>
              <div className="report-lists">
                <div>
                  <h3>Submission statuses</h3>
                  {Object.keys(report.statuses).length === 0 ? (
                    <p className="admin-empty">No documents recorded.</p>
                  ) : (
                    <ul>
                      {Object.entries(report.statuses).map(
                        ([status, count]) => (
                          <li key={status}>
                            <span>{label(status)}</span>
                            <strong>{count}</strong>
                          </li>
                        ),
                      )}
                    </ul>
                  )}
                </div>
                <div>
                  <h3>Similarity buckets</h3>
                  <ul>
                    <li>
                      <span>Low</span>
                      <strong>{report.similarity_buckets.low}</strong>
                    </li>
                    <li>
                      <span>Moderate</span>
                      <strong>{report.similarity_buckets.moderate}</strong>
                    </li>
                    <li>
                      <span>High</span>
                      <strong>{report.similarity_buckets.high}</strong>
                    </li>
                  </ul>
                </div>
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------------------------------- Panel ---------------------------------- */

function PanelEvaluationForm({ role }: { role: Role }) {
  const [attempt, reload] = useAttempt();
  const state = useLoad(() => listPanelAssignments(), attempt);
  const [selected, setSelected] = useState("");
  const [originality, setOriginality] = useState("3");
  const [methodology, setMethodology] = useState("3");
  const [clarity, setClarity] = useState("3");
  const [comments, setComments] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState("");

  const activeAssignments: PanelAssignmentResource[] =
    state.status === "ready" ? state.data : [];
  const selection =
    activeAssignments.find(
      (item) => String(item.research_document_id) === selected,
    ) ?? activeAssignments[0];

  async function submitEvaluation(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selection) return;
    setNotice("");
    setSubmitting(true);
    try {
      await submitPanelEvaluation({
        research_document_id: selection.research_document_id,
        originality: Number(originality),
        methodology: Number(methodology),
        clarity: Number(clarity),
        comments: comments.trim() || null,
      });
      setNotice(`Evaluation submitted for "${selection.title}".`);
    } catch (error) {
      setNotice(friendlyError(error, "The evaluation could not be submitted"));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="workspace-content admin-sidebar-page">
      <RolePageHeader
        role={role}
        title="Evaluation form"
        description="Submit a proposal-defense evaluation for one assigned manuscript."
        action={
          <Button variant="secondary" onClick={reload}>
            <RefreshCw /> Refresh
          </Button>
        }
      />
      {state.status === "loading" ? (
        <Loading label="Loading assigned manuscripts" />
      ) : state.status === "error" ? (
        <InlineError message={state.message} retry={reload} />
      ) : activeAssignments.length === 0 ? (
        <p className="admin-empty">
          No manuscripts are assigned to you for evaluation.
        </p>
      ) : (
        <section className="panel-card admin-provision-card">
          <h2>Manuscript</h2>
          <form onSubmit={submitEvaluation} className="admin-inline-form">
            <label>
              Assigned manuscript
              <select
                value={selection ? String(selection.research_document_id) : ""}
                onChange={(event) => setSelected(event.target.value)}
              >
                {activeAssignments.map((item) => (
                  <option
                    key={item.research_document_id}
                    value={item.research_document_id}
                  >
                    {item.title}
                  </option>
                ))}
              </select>
            </label>
            <div className="score-grid">
              {(
                [
                  ["Originality (1-5)", originality, setOriginality],
                  ["Methodology (1-5)", methodology, setMethodology],
                  ["Clarity (1-5)", clarity, setClarity],
                ] as const
              ).map(([fieldLabel, value, setter]) => (
                <label key={fieldLabel}>
                  {fieldLabel}
                  <select
                    value={value}
                    onChange={(event) => setter(event.target.value)}
                  >
                    {[1, 2, 3, 4, 5].map((score) => (
                      <option key={score} value={score}>
                        {score}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <label>
              Comments
              <textarea
                value={comments}
                onChange={(event) => setComments(event.target.value)}
                rows={4}
                maxLength={5000}
              />
            </label>
            <Button type="submit" disabled={submitting}>
              {submitting ? "Submitting…" : "Submit evaluation"}
            </Button>
          </form>
          {notice && (
            <ToastNotification
              message={notice}
              type={notice.includes("could not") ? "error" : "success"}
              onDismiss={() => setNotice("")}
            />
          )}
        </section>
      )}
    </div>
  );
}

function PanelHistory({ role }: { role: Role }) {
  const [attempt, reload] = useAttempt();
  const state = useLoad(() => listPanelHistory(), attempt);
  const { sortedRows, sort, direction, changeSort } = useClientSorting(
    state.status === "ready" ? state.data : [],
    {
      manuscript: (evaluation) => evaluation.title,
      originality: (evaluation) => evaluation.originality,
      methodology: (evaluation) => evaluation.methodology,
      clarity: (evaluation) => evaluation.clarity,
      submitted: (evaluation) =>
        evaluation.submitted_at ? Date.parse(evaluation.submitted_at) : null,
    },
  );
  return (
    <div className="workspace-content admin-sidebar-page">
      <RolePageHeader
        role={role}
        title="Panel history"
        description="Evaluations you have previously submitted."
        action={
          <Button variant="secondary" onClick={reload}>
            <RefreshCw /> Refresh
          </Button>
        }
      />
      {state.status === "loading" ? (
        <Loading label="Loading panel history" />
      ) : state.status === "error" ? (
        <InlineError message={state.message} retry={reload} />
      ) : state.data.length === 0 ? (
        <p className="admin-empty">No evaluations have been submitted yet.</p>
      ) : (
        <section className="panel-card admin-data-card">
          <div className="admin-table-wrap">
            <table>
              <caption className="sr-only">Panel evaluation history</caption>
              <thead>
                <tr>
                  <SortableHeader
                    sortKey="manuscript"
                    activeSort={sort}
                    direction={direction}
                    onSort={(key) =>
                      changeSort(
                        key as
                          | "manuscript"
                          | "originality"
                          | "methodology"
                          | "clarity"
                          | "submitted",
                      )
                    }
                  >
                    Manuscript
                  </SortableHeader>
                  <SortableHeader
                    sortKey="originality"
                    activeSort={sort}
                    direction={direction}
                    onSort={(key) =>
                      changeSort(
                        key as
                          | "manuscript"
                          | "originality"
                          | "methodology"
                          | "clarity"
                          | "submitted",
                      )
                    }
                  >
                    Originality
                  </SortableHeader>
                  <SortableHeader
                    sortKey="methodology"
                    activeSort={sort}
                    direction={direction}
                    onSort={(key) =>
                      changeSort(
                        key as
                          | "manuscript"
                          | "originality"
                          | "methodology"
                          | "clarity"
                          | "submitted",
                      )
                    }
                  >
                    Methodology
                  </SortableHeader>
                  <SortableHeader
                    sortKey="clarity"
                    activeSort={sort}
                    direction={direction}
                    onSort={(key) =>
                      changeSort(
                        key as
                          | "manuscript"
                          | "originality"
                          | "methodology"
                          | "clarity"
                          | "submitted",
                      )
                    }
                  >
                    Clarity
                  </SortableHeader>
                  <th>Comments</th>
                  <SortableHeader
                    sortKey="submitted"
                    activeSort={sort}
                    direction={direction}
                    onSort={(key) =>
                      changeSort(
                        key as
                          | "manuscript"
                          | "originality"
                          | "methodology"
                          | "clarity"
                          | "submitted",
                      )
                    }
                  >
                    Submitted
                  </SortableHeader>
                </tr>
              </thead>
              <tbody>
                {sortedRows.map((evaluation) => (
                  <tr key={evaluation.id}>
                    <td>{evaluation.title ?? "—"}</td>
                    <td>{evaluation.originality}</td>
                    <td>{evaluation.methodology}</td>
                    <td>{evaluation.clarity}</td>
                    <td>{evaluation.comments ?? "—"}</td>
                    <td>{displayDate(evaluation.submitted_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

/* ---------------------------------- Statistician ---------------------------------- */

function StatisticianMethodologyChecklist({ role }: { role: Role }) {
  const [attempt, reload] = useAttempt();
  const state = useLoad(() => listStatisticianQueue(), attempt);
  const requests = useLoad(() => listSupportAssignmentInbox(), attempt);
  const [selected, setSelected] = useState("");
  const [checklist, setChecklist] = useState<Record<string, boolean | null>>({
    design_fit: null,
    sample_size: null,
    instrument_validity: null,
    analysis_plan: null,
  });
  const [remarks, setRemarks] = useState("");
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");

  const queue: StatisticianQueueItem[] =
    state.status === "ready" ? state.data : [];
  const selection =
    queue.find((item) => String(item.research_document_id) === selected) ??
    queue[0];
  const review = selection?.methodology_review ?? null;

  function selectItem(item: StatisticianQueueItem) {
    setSelected(String(item.research_document_id));
    setChecklist({
      design_fit: item.methodology_review?.design_fit ?? null,
      sample_size: item.methodology_review?.sample_size ?? null,
      instrument_validity: item.methodology_review?.instrument_validity ?? null,
      analysis_plan: item.methodology_review?.analysis_plan ?? null,
    });
    setRemarks(item.methodology_review?.remarks ?? "");
    setNotice("");
  }

  async function save(
    mode: "checklist" | "signoff" | "return" | "not_applicable",
  ) {
    if (!selection) return;
    setNotice("");
    if (mode === "return" && !remarks.trim()) {
      setNotice("Remarks are required when returning for clarification.");
      return;
    }
    setBusy(mode);
    try {
      if (mode === "checklist") {
        await saveStatisticianChecklist(selection.research_document_id, {
          design_fit: checklist.design_fit ?? null,
          sample_size: checklist.sample_size ?? null,
          instrument_validity: checklist.instrument_validity ?? null,
          analysis_plan: checklist.analysis_plan ?? null,
          remarks: remarks.trim() || null,
        });
      } else if (mode === "signoff") {
        await signOffMethodology(selection.research_document_id);
      } else if (mode === "return") {
        await returnMethodologyForClarification(
          selection.research_document_id,
          remarks.trim(),
        );
      } else
        await markStatisticalReviewNotApplicable(
          selection.research_document_id,
        );
      setNotice(
        mode === "checklist"
          ? "Checklist saved."
          : mode === "signoff"
            ? "Methodology signed off."
            : mode === "return"
              ? "Returned for clarification."
              : "Not Applicable – Statistical review not required.",
      );
      reload();
    } catch (error) {
      setNotice(
        friendlyError(error, "The methodology review could not be saved"),
      );
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="workspace-content admin-sidebar-page">
      <RolePageHeader
        role={role}
        title="Methodology checklist"
        description="Review and sign off the methodology of research assigned to you."
        action={
          <Button variant="secondary" onClick={reload}>
            <RefreshCw /> Refresh
          </Button>
        }
      />
      {requests.status === "ready" && requests.data.length > 0 && (
        <section className="panel-card admin-data-card">
          <h2>Pending support requests</h2>
          {requests.data.map((request) => (
            <div className="admin-card-heading" key={request.id}>
              <div>
                <strong>{request.research_title}</strong>
                <p>
                  {request.researchers.join(", ") || "Researcher"} · Statistical
                  review requested
                </p>
              </div>
              <div className="row-actions">
                <Button
                  onClick={() =>
                    void respondToSupportAssignment(request.id, "accept").then(
                      reload,
                    )
                  }
                >
                  Accept
                </Button>
                <Button
                  variant="secondary"
                  onClick={() =>
                    void respondToSupportAssignment(request.id, "decline").then(
                      reload,
                    )
                  }
                >
                  Decline
                </Button>
              </div>
            </div>
          ))}
        </section>
      )}
      {state.status === "loading" ? (
        <Loading label="Loading methodology queue" />
      ) : state.status === "error" ? (
        <InlineError message={state.message} retry={reload} />
      ) : queue.length === 0 ? (
        <p className="admin-empty">
          No research is currently assigned for methodology review.
        </p>
      ) : (
        <>
          <section className="panel-card admin-data-card">
            <div className="admin-card-heading">
              <div>
                <h2>Review queue</h2>
                <p>Select a document to load its checklist.</p>
              </div>
            </div>
            <div className="queue-list">
              {queue.map((item) => (
                <button
                  key={item.research_document_id}
                  className={
                    selection?.research_document_id ===
                    item.research_document_id
                      ? "queue-item active"
                      : "queue-item"
                  }
                  onClick={() => selectItem(item)}
                >
                  <strong>{item.title}</strong>
                  <span>
                    {label(item.research_stage)} ·{" "}
                    {label(item.submission_status)}
                  </span>
                  {item.methodology_review && (
                    <small>
                      {label(item.methodology_review.review_status)}
                    </small>
                  )}
                </button>
              ))}
            </div>
          </section>
          {selection && (
            <section className="panel-card admin-provision-card">
              <h2>Checklist for selected document</h2>
              <div className="checklist-banner">
                <span>
                  Current status:{" "}
                  <strong>
                    {review ? label(review.review_status) : "Not started"}
                  </strong>
                </span>
                {review?.signed_off_at && (
                  <span>Signed off {displayDate(review.signed_off_at)}</span>
                )}
              </div>
              <div className="checklist-fields">
                {(
                  [
                    ["design_fit", "Design fit"],
                    ["sample_size", "Sample size adequate"],
                    ["instrument_validity", "Instrument validity"],
                    ["analysis_plan", "Analysis plan"],
                  ] as const
                ).map(([field, fieldLabel]) => (
                  <label key={field} className="checklist-toggle">
                    <input
                      type="checkbox"
                      checked={checklist[field] === true}
                      onChange={(event) =>
                        setChecklist((current) => ({
                          ...current,
                          [field]: event.target.checked ? true : null,
                        }))
                      }
                    />
                    {fieldLabel}
                  </label>
                ))}
              </div>
              <label className="full-field">
                Remarks
                <textarea
                  value={remarks}
                  onChange={(event) => setRemarks(event.target.value)}
                  rows={3}
                  maxLength={5000}
                />
              </label>
              <div className="action-row">
                <Button
                  onClick={() => void save("checklist")}
                  disabled={busy !== ""}
                >
                  {busy === "checklist" ? "Saving…" : "Save checklist"}
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => void save("not_applicable")}
                  disabled={busy !== ""}
                >
                  Mark Not Applicable
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => void save("signoff")}
                  disabled={busy !== ""}
                >
                  {busy === "signoff" ? "Signing off…" : "Sign off"}
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => void save("return")}
                  disabled={busy !== ""}
                >
                  {busy === "return"
                    ? "Returning…"
                    : "Return for clarification"}
                </Button>
              </div>
              {notice && (
                notice.includes("required") ? (
                  <p role="alert" className="admin-error">
                    {notice}
                  </p>
                ) : (
                  <ToastNotification
                    message={notice}
                    type={notice.includes("could not") ? "error" : "success"}
                    onDismiss={() => setNotice("")}
                  />
                )
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}

function StatisticianSignoffs({ role }: { role: Role }) {
  const [attempt, reload] = useAttempt();
  const state = useLoad(() => listStatisticianSignoffs(), attempt);
  const { sortedRows, sort, direction, changeSort } = useClientSorting(
    state.status === "ready" ? state.data : [],
    {
      title: (item) => item.title,
      status: (item) => item.submission_status,
      stage: (item) => item.research_stage,
      signed_off: (item) =>
        item.signed_off_at ? Date.parse(item.signed_off_at) : null,
    },
  );
  return (
    <div className="workspace-content admin-sidebar-page">
      <RolePageHeader
        role={role}
        title="Sign-offs issued"
        description="Methodology reviews you have signed off."
        action={
          <Button variant="secondary" onClick={reload}>
            <RefreshCw /> Refresh
          </Button>
        }
      />
      {state.status === "loading" ? (
        <Loading label="Loading sign-offs" />
      ) : state.status === "error" ? (
        <InlineError message={state.message} retry={reload} />
      ) : state.data.length === 0 ? (
        <p className="admin-empty">No sign-offs have been issued yet.</p>
      ) : (
        <section className="panel-card admin-data-card">
          <div className="admin-table-wrap">
            <table>
              <caption className="sr-only">Issued sign-offs</caption>
              <thead>
                <tr>
                  <SortableHeader
                    sortKey="title"
                    activeSort={sort}
                    direction={direction}
                    onSort={(key) =>
                      changeSort(
                        key as "title" | "status" | "stage" | "signed_off",
                      )
                    }
                  >
                    Research title
                  </SortableHeader>
                  <SortableHeader
                    sortKey="status"
                    activeSort={sort}
                    direction={direction}
                    onSort={(key) =>
                      changeSort(
                        key as "title" | "status" | "stage" | "signed_off",
                      )
                    }
                  >
                    Status
                  </SortableHeader>
                  <SortableHeader
                    sortKey="stage"
                    activeSort={sort}
                    direction={direction}
                    onSort={(key) =>
                      changeSort(
                        key as "title" | "status" | "stage" | "signed_off",
                      )
                    }
                  >
                    Stage
                  </SortableHeader>
                  <SortableHeader
                    sortKey="signed_off"
                    activeSort={sort}
                    direction={direction}
                    onSort={(key) =>
                      changeSort(
                        key as "title" | "status" | "stage" | "signed_off",
                      )
                    }
                  >
                    Signed off
                  </SortableHeader>
                </tr>
              </thead>
              <tbody>
                {sortedRows.map((item) => (
                  <tr key={item.id}>
                    <td>{item.title ?? "—"}</td>
                    <td>
                      {item.submission_status
                        ? label(item.submission_status)
                        : "—"}
                    </td>
                    <td>
                      {item.research_stage ? label(item.research_stage) : "—"}
                    </td>
                    <td>{displayDate(item.signed_off_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

/* ---------------------------------- Coordinator ---------------------------------- */

export function CoordinatorAdviserLoad({ role }: { role: Role }) {
  const [attempt, reload] = useAttempt();
  const [spotlight, setSpotlight] = useState<ReportSpotlight | null>(null);
  const state = useLoad(() => listAdviserLoad(), attempt);
  const { sortedRows, sort, direction, changeSort } = useClientSorting(
    state.status === "ready" ? state.data : [],
    {
      adviser: (item) => item.name,
      email: (item) => item.email,
      assignments: (item) => item.active_assignments,
    },
  );
  return (
    <div className="workspace-content admin-sidebar-page">
      <RolePageHeader
        role={role}
        title="Adviser load"
        description="Active research assignments per adviser."
        action={
          <Button variant="secondary" onClick={reload}>
            <RefreshCw /> Refresh
          </Button>
        }
      />
      {state.status === "loading" ? (
        <Loading label="Loading adviser load" />
      ) : state.status === "error" ? (
        <InlineError message={state.message} retry={reload} />
      ) : state.data.length === 0 ? (
        <p className="admin-empty">No advisers have active assignments.</p>
      ) : (
        <section className="panel-card admin-data-card">
          <div className="admin-table-wrap">
            <table>
              <caption className="sr-only">Adviser load</caption>
              <thead>
                <tr>
                  <SortableHeader
                    sortKey="adviser"
                    activeSort={sort}
                    direction={direction}
                    onSort={(key) =>
                      changeSort(key as "adviser" | "email" | "assignments")
                    }
                  >
                    Adviser
                  </SortableHeader>
                  <SortableHeader
                    sortKey="email"
                    activeSort={sort}
                    direction={direction}
                    onSort={(key) =>
                      changeSort(key as "adviser" | "email" | "assignments")
                    }
                  >
                    Email
                  </SortableHeader>
                  <SortableHeader
                    sortKey="assignments"
                    activeSort={sort}
                    direction={direction}
                    onSort={(key) =>
                      changeSort(key as "adviser" | "email" | "assignments")
                    }
                  >
                    Active assignments
                  </SortableHeader>
                </tr>
              </thead>
              <tbody>
                {sortedRows.map((item) => (
                  <tr key={item.user_id}>
                    <td>
                      <button
                        type="button"
                        className="coordinator-report-link"
                        onClick={() => setSpotlight(adviserSpotlight(item))}
                      >
                        {item.name ?? "—"}
                      </button>
                    </td>
                    <td>{item.email ?? "—"}</td>
                    <td>{item.active_assignments}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {spotlight && (
        <SpotlightModal
          spotlight={spotlight}
          onClose={() => setSpotlight(null)}
        />
      )}
    </div>
  );
}

export function CoordinatorAccountRoles({ role }: { role: Role }) {
  const [users, setUsers] = useState<Awaited<
    ReturnType<typeof listProvisionedAccounts>
  > | null>(null);
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const [provisioning, setProvisioning] = useState(false);
  const [notice, setNotice] = useState("");
  const [attempt, reload] = useAttempt();
  const [loading, setLoading] = useState(true);
  const { sortedRows, sort, direction, changeSort } = useClientSorting(
    users ?? [],
    {
      email: (user) => user.email,
      role: (user) => user.role,
      access: (user) => user.accessStatus,
    },
  );

  useEffect(() => {
    let cancelled = false;
    void listProvisionedAccounts("/api/coordinator/instructors")
      .then((result) => {
        if (cancelled) return;
        setUsers(result);
        setError("");
        setLoading(false);
      })
      .catch((requestError) => {
        if (cancelled) return;
        setError(
          friendlyError(requestError, "Instructor accounts are unavailable"),
        );
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");
    setProvisioning(true);
    try {
      await provisionAccount(
        "/api/coordinator/instructors",
        email.trim(),
        undefined,
        undefined,
      );
      setEmail("");
      setNotice("Instructor account added.");
      reload();
    } catch (requestError) {
      setNotice(
        friendlyError(
          requestError,
          "The instructor account could not be added",
        ),
      );
    } finally {
      setProvisioning(false);
    }
  }

  return (
    <div className="workspace-content admin-sidebar-page">
      <RolePageHeader
        role={role}
        title="Account roles"
        description="Add and review Research Instructor accounts."
      />
      <section className="panel-card admin-provision-card similarity-query-panel">
        <h2>Add instructor account</h2>
        <form onSubmit={submit} className="admin-inline-form">
          <label>
            Instructor email
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
              autoComplete="email"
            />
          </label>
          <Button type="submit" disabled={provisioning}>
            {provisioning ? "Adding…" : "Add instructor"}
          </Button>
        </form>
        {notice && (
          <ToastNotification
            message={notice}
            type={notice === "Instructor account added." ? "success" : "error"}
            onDismiss={() => setNotice("")}
          />
        )}
      </section>
      <section className="panel-card admin-data-card">
        <div className="admin-card-heading">
          <div>
            <h2>Instructor accounts</h2>
            <p>Only role and account-access information is listed.</p>
          </div>
          <Button variant="secondary" onClick={reload}>
            <RefreshCw /> Refresh
          </Button>
        </div>
        {error ? (
          <InlineError message={error} retry={reload} />
        ) : loading || users === null ? (
          <Loading label="Loading instructor accounts" />
        ) : users.length === 0 ? (
          <p className="admin-empty">No instructor accounts yet.</p>
        ) : (
          <div className="admin-table-wrap">
            <table>
              <caption className="sr-only">Instructor accounts</caption>
              <thead>
                <tr>
                  <SortableHeader
                    sortKey="email"
                    activeSort={sort}
                    direction={direction}
                    onSort={(key) =>
                      changeSort(key as "email" | "role" | "access")
                    }
                  >
                    Email
                  </SortableHeader>
                  <SortableHeader
                    sortKey="role"
                    activeSort={sort}
                    direction={direction}
                    onSort={(key) =>
                      changeSort(key as "email" | "role" | "access")
                    }
                  >
                    Role
                  </SortableHeader>
                  <SortableHeader
                    sortKey="access"
                    activeSort={sort}
                    direction={direction}
                    onSort={(key) =>
                      changeSort(key as "email" | "role" | "access")
                    }
                  >
                    Access
                  </SortableHeader>
                </tr>
              </thead>
              <tbody>
                {sortedRows.map((user) => (
                  <tr key={user.email}>
                    <td>{user.email}</td>
                    <td>{label(user.role)}</td>
                    <td>{label(user.accessStatus)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function CoordinatorResearchAssignments() {
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<"" | "instructor" | "adviser">(
    "",
  );
  const [statusFilter, setStatusFilter] = useState<"" | AccessStatus>("");
  const [sort, setSort] = useState<
    "name" | "email" | "role" | "access_status" | "created_at"
  >("name");
  const [direction, setDirection] = useState<"asc" | "desc">("asc");
  const [pageNumber, setPageNumber] = useState(1);
  const [attempt, reload] = useAttempt();
  const [page, setPage] = useState<Awaited<
    ReturnType<typeof listCoordinatorResearchAssignments>
  > | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState("");
  const [addInstructorOpen, setAddInstructorOpen] = useState(false);
  const [selectedUser, setSelectedUser] =
    useState<CoordinatorAssignmentUser | null>(null);
  const [studies, setStudies] = useState<CoordinatorAssignmentStudy[] | null>(
    null,
  );
  const [studiesError, setStudiesError] = useState("");
  const [selectedStudy, setSelectedStudy] =
    useState<CoordinatorAssignmentStudy | null>(null);
  const [studyLoading, setStudyLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void listCoordinatorResearchAssignments({
      search: search.trim() || undefined,
      role: roleFilter,
      access_status: statusFilter,
      sort,
      direction,
      page: pageNumber,
      per_page: 10,
    })
      .then((result) => {
        if (!cancelled) {
          setPage(result);
          setError("");
        }
      })
      .catch((requestError) => {
        if (!cancelled)
          setError(
            friendlyError(requestError, "Research assignments are unavailable"),
          );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [attempt, direction, pageNumber, roleFilter, search, sort, statusFilter]);

  const summary = page?.summary ?? {
    total_users: 0,
    total_instructors: 0,
    total_advisers: 0,
    inactive_users: 0,
  };
  const changeSort = (nextSort: typeof sort) => {
    setLoading(true);
    setPageNumber(1);
    if (sort === nextSort)
      setDirection((current) => (current === "asc" ? "desc" : "asc"));
    else {
      setSort(nextSort);
      setDirection("asc");
    }
  };
  const openAssignments = async (user: CoordinatorAssignmentUser) => {
    setSelectedUser(user);
    setStudies(null);
    setStudiesError("");
    try {
      setStudies((await getCoordinatorAssignmentStudies(user.id)).studies);
    } catch (requestError) {
      setStudiesError(
        friendlyError(requestError, "Assigned studies are unavailable"),
      );
    }
  };
  const addInstructor = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAdding(true);
    setNotice("");
    try {
      await provisionAccount("/api/coordinator/instructors", email.trim());
      setEmail("");
      setNotice("Instructor account added.");
      reload();
    } catch (requestError) {
      setNotice(
        friendlyError(
          requestError,
          "The instructor account could not be added",
        ),
      );
    } finally {
      setAdding(false);
    }
  };
  const name = selectedUser?.name || selectedUser?.email || "Instructor";
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="workspace-content admin-sidebar-page coordinator-assignments">
      <header className="workspace-header coordinator-assignment-header">
        <div>
          <p className="eyebrow">Research Coordinator</p>
          <div className="user-management-title">
            <span aria-hidden="true">
              <UsersRound />
            </span>
            <h1>Research Assignment</h1>
          </div>
          <p>
            Manage research instructors and advisers assigned to your institute.
          </p>
        </div>
        <Button
          onClick={() => {
            setNotice("");
            setAddInstructorOpen(true);
          }}
        >
          <Plus aria-hidden="true" /> Add Instructor
        </Button>
      </header>
      <section
        className="user-management-stats"
        aria-label="Assignment statistics"
      >
        {[
          ["Total Users", summary.total_users, <UsersRound key="users" />],
          [
            "Total Instructors",
            summary.total_instructors,
            <GraduationCap key="instructors" />,
          ],
          [
            "Total Advisers",
            summary.total_advisers,
            <UserRoundCheck key="advisers" />,
          ],
          [
            "Inactive Users",
            summary.inactive_users,
            <UserRoundX key="inactive" />,
          ],
        ].map(([text, value, icon]) => (
          <article className="coordinator-assignment-stat" key={String(text)}>
            <span aria-hidden="true">{icon}</span>
            <div>
              <p>{text}</p>
              <strong>{value}</strong>
            </div>
          </article>
        ))}
      </section>
      <section className="panel-card user-management-directory">
        <div className="user-management-toolbar">
          <label className="user-management-search">
            <span className="sr-only">Search assignments</span>
            <Search aria-hidden="true" />
            <input
              type="search"
              placeholder="Search by name or email"
              value={search}
              onChange={(event) => {
                setLoading(true);
                setSearch(event.target.value);
                setPageNumber(1);
              }}
            />
          </label>
          <SelectMenu
            label="Role"
            value={roleFilter}
            onChange={(value) => {
              setLoading(true);
              setRoleFilter(value as typeof roleFilter);
              setPageNumber(1);
            }}
            options={[
              { value: "", label: "All roles" },
              { value: "instructor", label: "Instructor" },
              { value: "adviser", label: "Adviser" },
            ]}
          />
          <SelectMenu
            label="Access status"
            value={statusFilter}
            onChange={(value) => {
              setLoading(true);
              setStatusFilter(value as typeof statusFilter);
              setPageNumber(1);
            }}
            options={[
              { value: "", label: "All statuses" },
              ...accessStatuses.map((status) => ({
                value: status,
                label: label(status),
              })),
            ]}
          />
          <Button
            variant="secondary"
            className={`icon-button user-management-refresh${loading ? " is-loading" : ""}`}
            aria-label="Refresh assignments"
            title="Refresh assignments"
            onClick={() => {
              setLoading(true);
              reload();
            }}
            disabled={loading}
          >
            <RefreshCw aria-hidden="true" />
          </Button>
        </div>
        {error ? (
          <InlineError message={error} retry={reload} />
        ) : loading && page === null ? (
          <Loading label="Loading research assignments" />
        ) : page?.data.length === 0 ? (
          <p className="admin-empty">
            No instructors or advisers match these filters.
          </p>
        ) : (
          <>
            <div
              className={
                loading
                  ? "user-management-table is-loading"
                  : "user-management-table"
              }
            >
              <table>
                <caption className="sr-only">Research assignments</caption>
                <thead>
                  <tr>
                    <SortableHeader
                      sortKey="name"
                      activeSort={sort}
                      direction={direction}
                      onSort={() => changeSort("name")}
                    >
                      User
                    </SortableHeader>
                    <SortableHeader
                      sortKey="role"
                      activeSort={sort}
                      direction={direction}
                      onSort={() => changeSort("role")}
                    >
                      Role
                    </SortableHeader>
                    <SortableHeader
                      sortKey="access_status"
                      activeSort={sort}
                      direction={direction}
                      onSort={() => changeSort("access_status")}
                    >
                      Access Status
                    </SortableHeader>
                    <SortableHeader
                      sortKey="created_at"
                      activeSort={sort}
                      direction={direction}
                      onSort={() => changeSort("created_at")}
                    >
                      Date Created
                    </SortableHeader>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {page?.data.map((user) => (
                    <tr key={user.id}>
                      <td data-label="User">
                        <div className="user-management-identity">
                          <strong>{user.name}</strong>
                          <span>{user.email}</span>
                        </div>
                      </td>
                      <td data-label="Role">{label(user.role)}</td>
                      <td data-label="Access Status">
                        <span
                          className={`user-status user-status--${user.access_status}`}
                        >
                          {label(user.access_status)}
                        </span>
                      </td>
                      <td data-label="Date Created">
                        {user.created_at
                          ? formatPhilippineDateTime(user.created_at)
                          : "Not available"}
                      </td>
                      <td data-label="Actions">
                        <button
                          type="button"
                          className="icon-button coordinator-view-assignment"
                          aria-label={`View studies for ${user.name}`}
                          title={`View studies for ${user.name}`}
                          onClick={() => void openAssignments(user)}
                        >
                          <Eye aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {page && (
              <Pagination
                meta={page.meta}
                noun="users"
                onPage={(next) => {
                  setLoading(true);
                  setPageNumber(next);
                }}
              />
            )}
          </>
        )}
      </section>
      {addInstructorOpen && (
        <Modal
          label="Add instructor"
          onClose={() => setAddInstructorOpen(false)}
          busy={adding}
        >
          <form
            className="coordinator-add-instructor-form"
            onSubmit={addInstructor}
          >
            <div>
              <p className="eyebrow">Institute access</p>
              <h2>Add Instructor</h2>
              <p>
                Invite an instructor to the coordinator's assigned institute.
              </p>
            </div>
            <label>
              Instructor email
              <input
                type="email"
                required
                autoComplete="email"
                placeholder="name@example.edu"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </label>
            {notice && (
              <p
                role="status"
                className={
                  notice === "Instructor account added."
                    ? "admin-success"
                    : "admin-error"
                }
              >
                {notice}
              </p>
            )}
            <footer>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setAddInstructorOpen(false)}
                disabled={adding}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={adding}>
                {adding ? "Adding…" : "Add Instructor"}
              </Button>
            </footer>
          </form>
        </Modal>
      )}
      {selectedUser && (
        <Modal
          label={`${name}'s assigned studies`}
          onClose={() => {
            setSelectedUser(null);
            setStudies(null);
            setSelectedStudy(null);
          }}
          size="large"
          className="coordinator-assignment-modal"
        >
          <header className="coordinator-assignment-modal__header">
            <span
              className="coordinator-assignment-modal__avatar"
              aria-hidden="true"
            >
              {initials}
            </span>
            <div>
              <p>
                {selectedUser.role === "adviser" ? "Adviser" : "Instructor"}
              </p>
              <h2>{name}</h2>
              <span>
                {studies === null
                  ? "Loading assigned studies"
                  : `${studies.length} assigned ${studies.length === 1 ? "study" : "studies"}`}
              </span>
            </div>
          </header>
          <div className="coordinator-study-list">
            {studiesError && (
              <p
                className="admin-error coordinator-assignment-modal__state"
                role="alert"
              >
                {studiesError}
              </p>
            )}
            {studies === null && !studiesError ? (
              <div className="coordinator-assignment-modal__state">
                <Loading label="Loading assigned studies" />
              </div>
            ) : studies?.length === 0 ? (
              <div className="coordinator-assignment-modal__state">
                <strong>No assigned studies</strong>
                <p>
                  This {selectedUser.role} does not have an assigned study yet.
                </p>
              </div>
            ) : (
              studies?.map((study) => (
                <article className="coordinator-study-card" key={study.id}>
                  <div className="coordinator-study-card__content">
                    <h3>{study.title || "Untitled research"}</h3>
                    <div className="coordinator-study-card__meta">
                      <span
                        className={`coordinator-study-status coordinator-study-status--${study.status ?? "unknown"}`}
                      >
                        {label(study.status ?? "unknown")}
                      </span>
                      <span>
                        {study.academic_year
                          ? `Academic Year ${study.academic_year.replace("-", "–")}`
                          : "Academic year unavailable"}
                      </span>
                    </div>
                    <div className="coordinator-study-team">
                      <span className="coordinator-study-team__label">
                        Research team
                      </span>
                      <span>
                        {study.researchers.length}{" "}
                        {study.researchers.length === 1
                          ? "researcher"
                          : "researchers"}
                      </span>
                      <span
                        className="coordinator-study-team__avatars"
                        aria-label={`${study.researchers.length} ${study.researchers.length === 1 ? "researcher" : "researchers"}`}
                      >
                        {study.researchers.slice(0, 5).map((researcher, index) => (
                          <span
                            key={`${researcher}-${index}`}
                            title={researcher}
                            aria-label={researcher}
                          >
                            {researcher.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("")}
                          </span>
                        ))}
                      </span>
                    </div>
                  </div>
                  <Button
                    className="coordinator-study-card__action"
                    disabled={studyLoading}
                    onClick={() => {
                      setStudyLoading(true);
                      void getCoordinatorResearchDetails(study.id)
                        .then(setSelectedStudy)
                        .catch((requestError) =>
                          setStudiesError(
                            friendlyError(
                              requestError,
                              "Research details are unavailable",
                            ),
                          ),
                        )
                        .finally(() => setStudyLoading(false));
                    }}
                  >
                    View details <span aria-hidden="true">→</span>
                  </Button>
                </article>
              ))
            )}
          </div>
          {selectedStudy && (
            <section className="panel-card coordinator-study-detail">
              <h2>{selectedStudy.title || "Untitled research"}</h2>
              <dl>
                <dt>Institute</dt>
                <dd>{selectedStudy.institute || "—"}</dd>
                <dt>Program</dt>
                <dd>{selectedStudy.degree_program || "—"}</dd>
                <dt>Instructor</dt>
                <dd>{selectedStudy.instructor?.name || "—"}</dd>
                <dt>Adviser</dt>
                <dd>{selectedStudy.adviser?.name || "—"}</dd>
                <dt>Status</dt>
                <dd>{label(selectedStudy.status ?? "unknown")}</dd>
                <dt>Abstract</dt>
                <dd>{selectedStudy.abstract || "No abstract available."}</dd>
                <dt>Keywords</dt>
                <dd>{selectedStudy.keywords || "—"}</dd>
              </dl>
            </section>
          )}
        </Modal>
      )}
    </div>
  );
}

function RepositoryToolbar(props: {
  search: string;
  onSearchChange: (value: string) => void;
  onSearchSubmit?: () => void;
  searchLabel?: string;
  searchPlaceholder: string;
  filters?: React.ReactNode;
  perPage: number;
  onPerPageChange: (value: number) => void;
}) {
  return (
    <form
      className="repository-toolbar"
      onSubmit={(event) => {
        event.preventDefault();
        props.onSearchSubmit?.();
      }}
    >
      <label className="repository-toolbar-search">
        {props.searchLabel ?? "Search"}
        <input
          value={props.search}
          onChange={(event) => props.onSearchChange(event.target.value)}
          placeholder={props.searchPlaceholder}
        />
      </label>
      {props.filters}
      <ResultsPerPage
        value={props.perPage}
        onChange={props.onPerPageChange}
      />
    </form>
  );
}

function RepositoryPagination(props: React.ComponentProps<typeof Pagination>) {
  return (
    <div className="repository-pagination">
      <Pagination {...props} showGoToPage />
    </div>
  );
}

function CoordinatorRepository({
  role,
  navigate,
}: {
  role: Role;
  navigate: (path: string) => void;
}) {
  type RepositoryView = "all" | "ongoing" | "archived" | "recycle";
  const tabs: Array<{ value: RepositoryView; label: string }> = [
    { value: "all", label: "All Studies" },
    { value: "ongoing", label: "Ongoing" },
    { value: "archived", label: "Archived" },
    { value: "recycle", label: "Recycle Bin" },
  ];
  const [view, setView] = useState<RepositoryView>("all");
  const [filters, setFilters] = useState({
    search: "",
    visibility: "",
    year: "",
  });
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [sort, setSort] = useState<
    | "title"
    | "submission_status"
    | "visibility"
    | "publication_year"
    | "updated_at"
  >("updated_at");
  const [direction, setDirection] = useState<"asc" | "desc">("desc");
  const [attempt, reload] = useAttempt();
  const [result, setResult] = useState<Awaited<
    ReturnType<typeof listCoordinatorRepository>
  > | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Awaited<
    ReturnType<typeof getCoordinatorRepositoryDetail>
  > | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void listCoordinatorRepository(
      {
        bucket: view,
        search: filters.search,
        visibility: filters.visibility,
        publication_year: filters.year ? Number(filters.year) : undefined,
        sort,
        direction,
        page,
        per_page: perPage,
      },
      (input, init) =>
        globalThis.fetch(input, { ...init, signal: controller.signal }),
    )
      .then((response) => {
        setResult(response);
        setError("");
      })
      .catch((requestError) => {
        if (!controller.signal.aborted)
          setError(
            friendlyError(requestError, "Repository records are unavailable"),
          );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [attempt, direction, filters, page, perPage, sort, view]);

  function changeView(next: RepositoryView) {
    setLoading(true);
    setView(next);
    setPage(1);
  }
  function changeSort(next: typeof sort) {
    setLoading(true);
    setPage(1);
    if (sort === next)
      setDirection((current) => (current === "asc" ? "desc" : "asc"));
    else {
      setSort(next);
      setDirection("asc");
    }
  }
  function openDetail(id: number) {
    setDetailLoading(true);
    setDetailError("");
    void getCoordinatorRepositoryDetail(id)
      .then(setSelected)
      .catch((requestError) =>
        setDetailError(
          friendlyError(requestError, "Repository details are unavailable"),
        ),
      )
      .finally(() => setDetailLoading(false));
  }
  const summary = result?.summary ?? {
    all: 0,
    ongoing: 0,
    archived: 0,
    recycle: 0,
  };
  const institute = result?.institute;
  const status = (row: NonNullable<typeof result>["data"][number]) =>
    row.archive_status === "archived"
      ? "Archived"
      : label(row.submission_status ?? "ongoing");
  const repositoryLabel = (value: string | null) =>
    value ? label(value) : "—";
  const closeDetail = () => {
    setSelected(null);
    setDetailError("");
    setDetailLoading(false);
  };
  const metadataRecord: ResearchRecord | null = selected
    ? {
        id: String(selected.id),
        title: selected.title,
        authors:
          selected.authors.map((author) => author.author_name).join(", ") ||
          "No researchers listed",
        authorNames: selected.authors.map((author) => author.author_name),
        year: selected.publication_year ?? 0,
        institutionName: selected.institute ?? "",
        institute: selected.institute ?? "—",
        degreeProgram: selected.degree_program ?? "",
        program: selected.degree_program ?? "",
        sdgs: selected.sdgs,
        abstract: selected.abstract || "No abstract available.",
        keywords:
          selected.keywords
            ?.split(/[,;]/)
            .map((keyword) => keyword.trim())
            .filter(Boolean) ?? [],
        researchStage: selected.research_stage ?? "",
        manuscriptDate: selected.manuscript_date_label ?? undefined,
        hasDownloadableManuscript:
          selected.archive_status === "archived" &&
          selected.files.some(
            (file) =>
              file.is_current && file.document_type === "final_manuscript",
          ),
      }
    : null;

  return (
    <div className="workspace-content admin-sidebar-page coordinator-repository-page">
      <RolePageHeader
        role={role}
        title="Repository"
        description={
          institute
            ? `Search and browse research records for the ${institute.name} (${institute.acronym}).`
            : "Search and browse research records for your assigned institute."
        }
        action={
          <Button variant="secondary" onClick={() => navigate("/catalog")}>
            Open Public Catalog
          </Button>
        }
      />
      <div
        className="coordinator-repository-tabs"
        role="tablist"
        aria-label="Repository views"
      >
        {tabs.map((tab) => (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={view === tab.value}
            className={view === tab.value ? "is-active" : ""}
            onClick={() => changeView(tab.value)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <section
        className="coordinator-repository-summary"
        aria-label="Repository statistics"
      >
        {[
          ["all", "All Studies", <FileText key="all" />],
          ["ongoing", "Ongoing", <FolderOpen key="ongoing" />],
          ["archived", "Archived", <Archive key="archived" />],
          ["recycle", "Recycle Bin", <Trash2 key="recycle" />],
        ].map(([key, text, icon]) => (
          <button
            type="button"
            key={String(key)}
            className={view === key ? "is-active" : ""}
            aria-pressed={view === key}
            onClick={() => changeView(key as RepositoryView)}
          >
            <span aria-hidden="true">{icon}</span>
            <div>
              <p>{text}</p>
              <strong>{summary[key as keyof typeof summary]}</strong>
            </div>
          </button>
        ))}
      </section>
      <section
        className="panel-card coordinator-repository-content"
        aria-busy={loading}
      >
        <RepositoryToolbar
          search={filters.search}
          searchPlaceholder="Search by title or author"
          onSearchChange={(search) => {
            setLoading(true);
            setPage(1);
            setFilters((current) => ({ ...current, search }));
          }}
          filters={
            <>
              <label>
                Visibility
                <SelectMenu
                  label="Visibility"
                  value={filters.visibility}
                  onChange={(value) => {
                    setLoading(true);
                    setPage(1);
                    setFilters((current) => ({ ...current, visibility: value }));
                  }}
                  options={[
                    { value: "", label: "All visibility" },
                    { value: "public", label: "Public" },
                    { value: "private", label: "Private" },
                  ]}
                />
              </label>
              <label>
                Publication Year
                <SelectMenu
                  label="Publication Year"
                  value={filters.year}
                  onChange={(value) => {
                    setLoading(true);
                    setPage(1);
                    setFilters((current) => ({ ...current, year: value }));
                  }}
                  options={[
                    { value: "", label: "All years" },
                    ...(result?.filters.years ?? []).map((year) => ({
                      value: String(year),
                      label: String(year),
                    })),
                  ]}
                />
              </label>
            </>
          }
          perPage={perPage}
          onPerPageChange={(value) => {
            setLoading(true);
            setPage(1);
            setPerPage(value);
          }}
        />
        {error ? (
          <InlineError
            message={error}
            retry={() => {
              setLoading(true);
              reload();
            }}
          />
        ) : result === null ? (
          <Loading label="Loading coordinator repository" />
        ) : result.data.length === 0 ? (
          <p className="admin-empty">
            No repository records match these filters.
          </p>
        ) : (
          <>
            <div
              className={
                loading
                  ? "admin-table-wrap coordinator-repository-table is-loading"
                  : "admin-table-wrap coordinator-repository-table"
              }
            >
              <table>
                <caption className="sr-only">
                  Institute repository records
                </caption>
                <thead>
                  <tr>
                    <SortableHeader
                      sortKey="title"
                      activeSort={sort}
                      direction={direction}
                      onSort={() => changeSort("title")}
                    >
                      Title
                    </SortableHeader>
                    <SortableHeader
                      sortKey="submission_status"
                      activeSort={sort}
                      direction={direction}
                      onSort={() => changeSort("submission_status")}
                    >
                      Status
                    </SortableHeader>
                    <SortableHeader
                      sortKey="visibility"
                      activeSort={sort}
                      direction={direction}
                      onSort={() => changeSort("visibility")}
                    >
                      Visibility
                    </SortableHeader>
                    <SortableHeader
                      sortKey="publication_year"
                      activeSort={sort}
                      direction={direction}
                      onSort={() => changeSort("publication_year")}
                    >
                      Year
                    </SortableHeader>
                    <SortableHeader
                      sortKey="updated_at"
                      activeSort={sort}
                      direction={direction}
                      onSort={() => changeSort("updated_at")}
                    >
                      Updated
                    </SortableHeader>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {result.data.map((row) => (
                    <tr key={row.id}>
                      <td data-label="Title">
                        <strong>{row.title}</strong>
                      </td>
                      <td data-label="Status">{status(row)}</td>
                      <td data-label="Visibility">
                        {repositoryLabel(row.visibility)}
                      </td>
                      <td data-label="Year">{row.publication_year ?? "—"}</td>
                      <td data-label="Updated">
                        {displayDate(row.updated_at)}
                      </td>
                      <td data-label="Actions">
                        <button
                          type="button"
                          className="icon-button coordinator-repository-view"
                          aria-label={`View ${row.title}`}
                          title="View details"
                          onClick={() => openDetail(row.id)}
                        >
                          <Eye aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <RepositoryPagination
                meta={result.meta}
                noun="records"
                onPage={(next) => {
                  setLoading(true);
                  setPage(next);
                }}
              />
          </>
        )}
      </section>
      {(detailLoading || detailError) && (
        <Modal
          label="Repository record details"
          size="large"
          onClose={closeDetail}
        >
          {detailLoading ? (
            <Loading label="Loading repository details" />
          ) : (
            <InlineError
              message={detailError}
              retry={() => {
                setDetailError("");
              }}
            />
          )}
        </Modal>
      )}
      {metadataRecord && !detailLoading && !detailError && (
        <PublicResearchMetadataDialog
          researchDocumentId={metadataRecord.id}
          initialRecord={metadataRecord}
          showFileAccess={selected?.archive_status === "archived"}
          downloadUrl={coordinatorRepositoryDownloadUrl}
          onClose={closeDetail}
        />
      )}
    </div>
  );
}

function CoordinatorReports({ role }: { role: Role }) {
  const [attempt, reload] = useAttempt();
  const [programFilter, setProgramFilter] = useState("");
  const [reportSection, setReportSection] = useState<
    "overview" | "instructors" | "sections" | "advisers"
  >("overview");
  const state = useLoad(
    () => getCoordinatorProgramReport(programFilter),
    attempt,
  );
  const appliedFilters = useRef({ program: "" });
  const reloadRef = useRef(reload);
  useEffect(() => {
    reloadRef.current = reload;
  });
  useEffect(() => {
    if (appliedFilters.current.program !== programFilter) {
      appliedFilters.current = {
        program: programFilter,
      };
      reloadRef.current();
    }
  }, [programFilter]);
  const reportIsCurrent =
    state.status === "ready" &&
    (state.data.filters?.program ?? "") === programFilter;
  const assignedInstitute =
    state.status === "ready" ? (state.data.filters?.institute ?? "") : "";
  const programOptions =
    assignedInstitute &&
    instituteNames.includes(
      assignedInstitute as (typeof instituteNames)[number],
    )
      ? programsByInstitute[
          assignedInstitute as keyof typeof programsByInstitute
        ]
      : [];
  return (
    <div className="workspace-content admin-sidebar-page coordinator-report-page">
      <RolePageHeader
        role={role}
        title="Program reports"
        description="Live program counts, sections, and adviser workload."
        action={
          <div className="row-actions">
            <Button
              variant="secondary"
              disabled={!reportIsCurrent}
              onClick={() => {
                const params = new URLSearchParams();
                if (programFilter) params.set("program", programFilter);
                const query = params.toString();
                window.open(
                  `/api/coordinator/reports/${reportSection}/pdf${query ? `?${query}` : ""}`,
                  "_blank",
                  "noopener,noreferrer",
                );
              }}
            >
              <Printer aria-hidden="true" /> Print report
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                reload();
              }}
            >
              <RefreshCw /> Refresh
            </Button>
          </div>
        }
      />
      <section className="panel-card admin-data-card">
        <div className="admin-card-heading">
          <div>
            <h2>Filters</h2>
            <p>Reports are limited to your assigned institute.</p>
          </div>
        </div>
        <div className="admin-filters coordinator-report-filters">
          <div
            className="coordinator-report-scope"
            role="group"
            aria-label="Assigned institute"
          >
            <span className="coordinator-report-filter-label">Institute</span>
            <div className="coordinator-report-readonly">
              {assignedInstitute || "Assigned institute"}
            </div>
          </div>
          <label>
            Program
            <select
              value={programFilter}
              disabled={programOptions.length === 0}
              onChange={(event) => {
                setProgramFilter(event.target.value);
              }}
            >
              <option value="">All programs</option>
              {programOptions.map((program) => (
                <option key={program} value={program}>
                  {program}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>
      <nav
        className="project-workspace-tabs coordinator-report-switcher"
        aria-label="Report sections"
      >
        {(
          [
            ["overview", "Overview", FileText],
            ["instructors", "Research instructors", GraduationCap],
            ["sections", "Class sections", Folder],
            ["advisers", "Research advisers", Users],
          ] as const
        ).map(([section, title, Icon]) => (
          <button
            key={section}
            type="button"
            className={reportSection === section ? "is-active" : ""}
            aria-pressed={reportSection === section}
            onClick={() => {
              setReportSection(section);
            }}
          >
            <Icon aria-hidden="true" />
            <span>{title}</span>
          </button>
        ))}
      </nav>
      {state.status === "loading" ? (
        <div className="coordinator-report-state"><Loading label="Loading program report" /></div>
      ) : state.status === "error" ? (
        <InlineError message={state.message} retry={reload} />
      ) : (
        <>

          {reportSection === "overview" && (
            <ProgramCounts report={state.data} />
          )}
          {reportSection === "instructors" && (
            <CoordinatorInstructorDirectory instructors={state.data.instructors} />
          )}
          {reportSection === "sections" && (
            <CoordinatorClassSections sections={state.data.by_section} />
          )}
          {reportSection === "advisers" && (
            <CoordinatorAdviserDirectory advisers={state.data.adviser_load} />
          )}
        </>
      )}
    </div>
  );
}

function ProgramCounts({ report }: { report: CoordinatorProgramReport }) {
  const counts = report.counts;
  const [selected, setSelected] = useState<{
    value: string;
    label: string;
  } | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const workflow = [
    ["draft", "Drafts", counts.draft],
    ["submitted", "Submitted", counts.submitted],
    ["under_review", "Under review", counts.under_review],
    ["revision_required", "Revision required", counts.revision_required],
    ["approved", "Approved", counts.approved],
  ] as const;
  return (
    <div className="coordinator-report-overview">
      <section className="coordinator-report-kpis" aria-label="Program counts">
        <DashboardKpiCard
          icon={UserRound}
          label="Active instructors"
          value={counts.active_instructors}
          description=""
        />
        <DashboardKpiCard
          icon={UsersRound}
          label="Active advisers"
          value={counts.active_advisers}
          description=""
        />
        <DashboardKpiCard
          icon={Layers3}
          label="Active studies"
          value={
            counts.draft +
            counts.submitted +
            counts.under_review +
            counts.revision_required +
            counts.approved
          }
          description=""
        />
        <DashboardKpiCard
          icon={Archive}
          label="Archived"
          value={counts.archived}
          description=""
        />
      </section>
      <section
        className="panel-card coordinator-workflow-card"
        aria-labelledby="coordinator-workflow-title"
      >
        <header>
          <div>
            <div className="coordinator-workflow-title"><h2 id="coordinator-workflow-title">Research workflow</h2><span>Reporting only (read-only)</span></div>
            <p>
              Select a status to view its studies.
            </p>
          </div>
          <p className="coordinator-workflow-researchers"><Users aria-hidden="true" /> Active researchers: <strong>{counts.active_researchers}</strong></p>
        </header>
        <div className="coordinator-workflow-rows">
          {workflow.map(([value, text, count]) => (
            <button
              key={value}
              type="button"
              className={selected?.value === value ? `status-${value} is-active` : `status-${value}`}
              aria-pressed={selected?.value === value}
              aria-label={`View ${text}`}
              onClick={(event) => {
                trigger.current = event.currentTarget;
                setSelected({ value, label: text });
              }}
            >
              <span className="coordinator-workflow-dot" aria-hidden="true" />
              <span>{text}</span>
              <strong>{count}</strong>
              <ChevronRight aria-hidden="true" />
            </button>
          ))}
        </div>
      </section>
      {selected && (
        <CoordinatorWorkflowStudiesModal
          key={`${selected.value}:${report.filters.program ?? ""}`}
          status={selected}
          report={report}
          onClose={() => {
            setSelected(null);
            requestAnimationFrame(() => trigger.current?.focus());
          }}
        />
      )}
    </div>
  );
}

function reportInitials(name: string | null, fallback: string) {
  return (name || fallback).split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("");
}

function CoordinatorInstructorDirectory({ instructors }: { instructors: CoordinatorProgramReport["instructors"] }) {
  return <section className="panel-card coordinator-instructor-directory"><header><div><h2>Research instructors</h2><p>Instructors handling sections with research in the selected scope.</p></div><strong className="coordinator-instructor-count">{instructors.length} instructor{instructors.length === 1 ? "" : "s"}</strong></header>{instructors.length === 0 ? <p className="admin-empty">No instructors handle sections in this scope.</p> : <div className="coordinator-instructor-table"><table><caption className="sr-only">Research instructors</caption><thead><tr><th>Instructor</th><th>Contact</th><th>Assigned sections</th></tr></thead><tbody>{instructors.map((instructor) => <tr key={instructor.user_id}><td data-label="Instructor"><div className="coordinator-instructor-person"><span className="coordinator-instructor-avatar" aria-label={`${instructor.name || "Research instructor"} initials`}>{reportInitials(instructor.name, "Research Instructor")}</span><div><strong>{instructor.name || "—"}</strong><small>Research instructor</small></div></div></td><td data-label="Contact"><div className="coordinator-instructor-contact"><Mail aria-hidden="true" /><span>{instructor.email || "—"}</span></div></td><td data-label="Assigned sections"><div className="coordinator-instructor-sections">{instructor.sections.map((section) => <span key={section}>{section}</span>)}</div></td></tr>)}</tbody></table></div>}</section>;
}

function CoordinatorAdviserDirectory({ advisers }: { advisers: CoordinatorProgramReport["adviser_load"] }) {
  return <section className="panel-card coordinator-instructor-directory"><header><div><h2>Research advisers</h2><p>Advisers with active research assignments in the selected scope.</p></div><strong className="coordinator-instructor-count">{advisers.length} adviser{advisers.length === 1 ? "" : "s"}</strong></header>{advisers.length === 0 ? <p className="admin-empty">No advisers have active assignments.</p> : <div className="coordinator-instructor-table"><table><caption className="sr-only">Research advisers</caption><thead><tr><th>Adviser</th><th>Contact</th><th>Active assignments</th></tr></thead><tbody>{advisers.map((adviser) => <tr key={adviser.user_id}><td data-label="Adviser"><div className="coordinator-instructor-person"><span className="coordinator-instructor-avatar" aria-label={`${adviser.name || "Research adviser"} initials`}>{reportInitials(adviser.name, "Research Adviser")}</span><div><strong>{adviser.name || "—"}</strong><small>Research adviser</small></div></div></td><td data-label="Contact"><div className="coordinator-instructor-contact"><Mail aria-hidden="true" /><span>{adviser.email || "—"}</span></div></td><td data-label="Active assignments"><span className="coordinator-assignment-count">{adviser.active_assignments}</span></td></tr>)}</tbody></table></div>}</section>;
}

function CoordinatorClassSections({ sections }: { sections: CoordinatorProgramReport["by_section"] }) {
  const documents = sections.reduce((total, section) => total + section.documents_count, 0);
  return <section className="panel-card coordinator-section-report"><header><div><h2>Class sections</h2><p>Document count per class section.</p></div><strong className="coordinator-section-summary">{sections.length} {sections.length === 1 ? "section" : "sections"} · {documents} {documents === 1 ? "document" : "documents"}</strong></header>{sections.length === 0 ? <p className="coordinator-section-empty">No class sections are available for the selected scope.</p> : <div className="coordinator-section-table"><table><caption className="sr-only">Class sections</caption><thead><tr><th>Section</th><th>Documents</th></tr></thead><tbody>{sections.map((section) => <tr key={section.id}><td data-label="Section"><div className="coordinator-section-name"><span aria-hidden="true"><Folder /></span><strong>{section.name}</strong></div></td><td data-label="Documents"><span className="coordinator-section-documents"><FileText aria-hidden="true" />{section.documents_count}</span></td></tr>)}</tbody></table></div>}</section>;
}

function CoordinatorWorkflowStudiesModal({
  status,
  report,
  onClose,
}: {
  status: { value: string; label: string };
  report: CoordinatorProgramReport;
  onClose: () => void;
}) {
  const [page, setPage] = useState(1);
  const [attempt, retry] = useAttempt();
  const [state, setState] = useState<{
    status: "loading" | "error" | "ready";
    message?: string;
    response?: Awaited<ReturnType<typeof listCoordinatorReportStudies>>;
  }>({ status: "loading" });
  useEffect(() => {
    const controller = new AbortController();
    void listCoordinatorReportStudies(
      {
        status: status.value,
        program: report.filters.program || undefined,
        page,
        per_page: 10,
      },
      globalThis.fetch,
      controller.signal,
    )
      .then((response) => setState({ status: "ready", response }))
      .catch((error) => {
        if (!controller.signal.aborted)
          setState({
            status: "error",
            message: friendlyError(error, "Filtered studies are unavailable"),
          });
      });
    return () => controller.abort();
  }, [attempt, page, report.filters.program, status.value]);
  const response = state.response;
  const reload = () => {
    setState({ status: "loading" });
    retry();
  };
  const changePage = (nextPage: number) => {
    setState({ status: "loading" });
    setPage(nextPage);
  };
  return (
    <Modal
      label={`${status.label} studies`}
      size="large"
      className="coordinator-workflow-modal"
      onClose={onClose}
    >
      <header>
        <p className="eyebrow">Filtered studies</p>
        <h2>{status.label} studies</h2>
        <p>
          {report.filters.institute || "Assigned institute"} ·{" "}
          {report.filters.program || "All programs"}
        </p>
      </header>
      <div className="coordinator-workflow-modal-body">
        {state.status === "loading" ? (
          <Loading label={`Loading ${status.label.toLowerCase()} studies`} />
        ) : state.status === "error" ? (
          <InlineError
            message={state.message || "Filtered studies are unavailable"}
            retry={reload}
          />
        ) : response && response.meta.total === 0 ? (
          <p className="admin-empty">
            No {status.label.toLowerCase()} studies found.
          </p>
        ) : (
          <div className="admin-table-wrap">
            <table>
              <caption className="sr-only">{status.label} studies</caption>
              <thead>
                <tr>
                  <th>Study</th>
                  <th>Section</th>
                  <th>Program</th>
                  <th>Updated</th>
                </tr>
              </thead>
              <tbody>
                {response?.data.map((study) => (
                  <tr key={study.id}>
                    <td>{study.title || "Untitled study"}</td>
                    <td>{study.section || "—"}</td>
                    <td>{study.degree_program || "—"}</td>
                    <td>{displayDate(study.updated_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {state.status === "ready" && response && response.meta.total > 0 && (
        <footer className="coordinator-workflow-modal-footer">
          {response.meta.total.toLocaleString()} {status.label.toLowerCase()}{" "}
          {response.meta.total === 1 ? "study" : "studies"}
        </footer>
      )}
      {state.status === "ready" && response && response.meta.last_page > 1 && (
        <Pagination meta={response.meta} noun="studies" onPage={changePage} />
      )}
    </Modal>
  );
}

function adviserSpotlight(adviser: AdviserLoadItem): ReportSpotlight {
  return {
    title: adviser.name || "Research adviser",
    description: `${adviser.active_assignments} active assignment${adviser.active_assignments === 1 ? "" : "s"} · ${adviser.email || "Email unavailable"}`,
    columns: ["Study", "Stage", "Status"],
    rows: (adviser.studies ?? []).map((study) => [
      study.title || "—",
      label(study.research_stage || "Unknown"),
      label(study.submission_status || "Unknown"),
    ]),
  };
}

/* ---------------------------------- Librarian ---------------------------------- */

function EditorDashboard({ role }: { role: Role }) {
  const [attempt, reload] = useAttempt();
  const [selectedSection, setSelectedSection] = useState<
    "requests" | "assigned" | null
  >(null);
  const requests = useLoad(() => listSupportAssignmentInbox(), attempt);
  const assigned = useLoad(() => listEditorAssignedResearch(), attempt);
  async function respond(id: number, decision: "accept" | "decline") {
    await respondToSupportAssignment(id, decision);
    reload();
  }
  return (
    <div className="workspace-content admin-sidebar-page">
      <RolePageHeader
        role={role}
        title="Editor dashboard"
        description="Pending requests and accepted editorial assignments."
      />
      <div className="editor-dashboard-kpi-grid">
        <button
          type="button"
          className="editor-dashboard-kpi-button"
          onClick={() => setSelectedSection("requests")}
          aria-label="View pending requests"
        >
          <DashboardKpiCard
            icon={PenLine}
            label="Pending requests"
            value={requests.status === "ready" ? requests.data.length : 0}
            description="Editorial requests awaiting your response."
          />
        </button>
        <button
          type="button"
          className="editor-dashboard-kpi-button"
          onClick={() => setSelectedSection("assigned")}
          aria-label="View assigned research"
        >
          <DashboardKpiCard
            icon={FolderOpen}
            label="Assigned research"
            value={assigned.status === "ready" ? assigned.data.length : 0}
            description="Accepted studies ready for editorial review."
          />
        </button>
      </div>
      {selectedSection !== null && (
        <Modal
          label={
            selectedSection === "requests"
              ? "Pending requests"
              : "Assigned research"
          }
          onClose={() => setSelectedSection(null)}
          size="large"
        >
          <section className="panel-card admin-data-card">
            <h2>
              {selectedSection === "requests"
                ? "Pending requests"
                : "Assigned research"}
            </h2>
            {selectedSection === "requests" ? (
              requests.status === "loading" ? (
                <Loading label="Loading Editor requests" />
              ) : requests.status === "error" ? (
                <InlineError message={requests.message} retry={reload} />
              ) : requests.data.length === 0 ? (
                <p className="admin-empty">No pending Editor requests.</p>
              ) : (
                requests.data.map((item) => (
                  <div className="admin-card-heading" key={item.id}>
                    <div>
                      <strong>{item.research_title}</strong>
                      <p>
                        {item.researchers.join(", ") || "Researcher"} ·{" "}
                        {displayDate(item.created_at)}
                      </p>
                    </div>
                    <div className="row-actions">
                      <Button onClick={() => void respond(item.id, "accept")}>
                        Accept
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() => void respond(item.id, "decline")}
                      >
                        Decline
                      </Button>
                    </div>
                  </div>
                ))
              )
            ) : assigned.status === "loading" ? (
              <Loading label="Loading assigned research" />
            ) : assigned.status === "error" ? (
              <InlineError message={assigned.message} retry={reload} />
            ) : assigned.data.length === 0 ? (
              <p className="admin-empty">No accepted Editor assignments.</p>
            ) : (
              assigned.data.map((item) => (
                <div
                  className="admin-card-heading"
                  key={item.research_document_id}
                >
                  <div>
                    <strong>{item.title}</strong>
                    <p>{item.submission_status.replaceAll("_", " ")}</p>
                  </div>
                </div>
              ))
            )}
          </section>
        </Modal>
      )}
    </div>
  );
}

function EditorReview({ role }: { role: Role }) {
  const [attempt, reload] = useAttempt();
  const state = useLoad(() => listEditorAssignedResearch(), attempt);
  const [id, setId] = useState(0);
  const [type, setType] = useState<
    "comment" | "revision_request" | "clearance"
  >("comment");
  const [remarks, setRemarks] = useState("");
  const [required, setRequired] = useState("");
  async function save(event: React.FormEvent) {
    event.preventDefault();
    await saveEditorReview(id, {
      review_type: type,
      remarks,
      required_action: required || null,
    });
    setRemarks("");
    setRequired("");
    reload();
  }
  return (
    <div className="workspace-content admin-sidebar-page">
      <RolePageHeader
        role={role}
        title="Editorial review"
        description="Review grammar, spelling, language, clarity, organization, formatting, and citation presentation."
      />
      {state.status === "loading" ? (
        <Loading label="Loading assigned research" />
      ) : state.status === "error" ? (
        <InlineError message={state.message} retry={reload} />
      ) : state.data.length === 0 ? (
        <p className="admin-empty">No accepted Editor assignments.</p>
      ) : (
        <>
          <section className="panel-card admin-data-card">
            <div className="admin-table-wrap">
              <table>
                <tbody>
                  {state.data.map((item) => (
                    <tr key={item.research_document_id}>
                      <td>{item.title}</td>
                      <td>{item.researchers.join(", ")}</td>
                      <td>{item.latest_manuscript ?? "No manuscript"}</td>
                      <td>
                        <Button
                          onClick={() => setId(item.research_document_id)}
                        >
                          Review
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          {id > 0 && (
            <section className="panel-card">
              <form className="admin-inline-form" onSubmit={save}>
                <label>
                  Action
                  <select
                    value={type}
                    onChange={(event) =>
                      setType(event.target.value as typeof type)
                    }
                  >
                    <option value="comment">Editor comment</option>
                    <option value="revision_request">
                      Request corrections
                    </option>
                    <option value="clearance">
                      Editorial Review Completed
                    </option>
                  </select>
                </label>
                <label>
                  Editor remarks
                  <textarea
                    required
                    value={remarks}
                    onChange={(event) => setRemarks(event.target.value)}
                  />
                </label>
                {type === "revision_request" && (
                  <label>
                    Required corrections
                    <textarea
                      required
                      value={required}
                      onChange={(event) => setRequired(event.target.value)}
                    />
                  </label>
                )}
                <Button>Save editorial review</Button>
              </form>
            </section>
          )}
        </>
      )}
    </div>
  );
}
function EditorMonitoring({ role }: { role: Role }) {
  const [attempt, reload] = useAttempt();
  const records = useLoad(() => listEditorMonitoring(), attempt);
  const assigned = useLoad(() => listEditorAssignedResearch(), attempt);
  const [id, setId] = useState(0);
  const [stage, setStage] = useState<
    InstructorMonitoringEntry["monitoring_stage"]
  >("before_proposal_defense");
  const [activity, setActivity] = useState("");
  return (
    <div className="workspace-content admin-sidebar-page">
      <RolePageHeader
        role={role}
        title="Defense Monitoring Forms"
        description="Record and sign Editor activity in the official defense monitoring form."
      />
      {assigned.status === "ready" && assigned.data.length > 0 && (
        <section className="panel-card">
          <form
            className="admin-inline-form"
            onSubmit={(event) => {
              event.preventDefault();
              void saveEditorMonitoring(id, {
                monitoring_stage: stage,
                activity_date: philippineDateToday(),
                activity,
                status: "completed",
                signature_status: "signed",
              }).then(reload);
            }}
          >
            <label>
              Research
              <select
                required
                value={id || ""}
                onChange={(event) => setId(Number(event.target.value))}
              >
                <option value="">Select</option>
                {assigned.data.map((item) => (
                  <option
                    key={item.research_document_id}
                    value={item.research_document_id}
                  >
                    {item.title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Stage
              <select
                value={stage}
                onChange={(event) =>
                  setStage(event.target.value as typeof stage)
                }
              >
                <option value="before_proposal_defense">Pre-Defense</option>
                <option value="after_proposal_defense">Post-Defense</option>
              </select>
            </label>
            <label>
              Activity
              <textarea
                required
                value={activity}
                onChange={(event) => setActivity(event.target.value)}
              />
            </label>
            <Button>Save and sign my entry</Button>
          </form>
        </section>
      )}
      {records.status === "loading" ? (
        <Loading label="Loading defense monitoring forms" />
      ) : records.status === "error" ? (
        <InlineError message={records.message} retry={reload} />
      ) : records.data.length === 0 ? (
        <p className="admin-empty">
          No Editor defense monitoring form entries.
        </p>
      ) : (
        <section className="panel-card admin-data-card">
          {records.data.map((item) => (
            <p key={item.id}>
              {item.title} · {label(item.monitoring_stage)} · {item.activity}
            </p>
          ))}
        </section>
      )}
    </div>
  );
}

function LibrarianAssignmentRequests({ role }: { role: Role }) {
  const [attempt, reload] = useAttempt();
  const state = useLoad(() => listSupportAssignmentInbox(), attempt);
  const [notice, setNotice] = useState("");
  async function respond(id: number, decision: "accept" | "decline") {
    try {
      await respondToSupportAssignment(id, decision);
      setNotice(`Request ${decision === "accept" ? "accepted" : "declined"}.`);
      reload();
    } catch (error) {
      setNotice(friendlyError(error, "The request could not be updated"));
    }
  }
  return (
    <div className="workspace-content admin-sidebar-page">
      <RolePageHeader
        role={role}
        title="Assignment requests"
        description="Librarian reference-review requests sent by researchers."
      />
      {notice && <p role="status">{notice}</p>}
      {state.status === "loading" ? (
        <Loading label="Loading requests" />
      ) : state.status === "error" ? (
        <InlineError message={state.message} retry={reload} />
      ) : state.data.length === 0 ? (
        <p className="admin-empty">No pending Librarian assignment requests.</p>
      ) : (
        <section className="panel-card admin-data-card">
          <div className="admin-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Research</th>
                  <th>Researchers</th>
                  <th>Requested</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {state.data.map((item) => (
                  <tr key={item.id}>
                    <td>{item.research_title}</td>
                    <td>{item.researchers.join(", ") || "—"}</td>
                    <td>{displayDate(item.created_at)}</td>
                    <td>
                      <Button onClick={() => void respond(item.id, "accept")}>
                        Accept
                      </Button>{" "}
                      <Button
                        variant="secondary"
                        onClick={() => void respond(item.id, "decline")}
                      >
                        Decline
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

function LibrarianReferenceReview({ role }: { role: Role }) {
  const [attempt, reload] = useAttempt();
  const state = useLoad(() => listLibrarianAssignedResearch(), attempt);
  const [selected, setSelected] = useState(0);
  const [type, setType] = useState<
    "comment" | "revision_request" | "clearance"
  >("comment");
  const [remarks, setRemarks] = useState("");
  const [required, setRequired] = useState("");
  const [notice, setNotice] = useState("");
  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!selected || !remarks.trim()) return;
    try {
      await saveLibrarianReferenceReview(selected, {
        review_type: type,
        remarks: remarks.trim(),
        required_action: required.trim() || null,
      });
      setNotice(
        type === "clearance"
          ? "Reference Review Cleared."
          : "Reference review saved.",
      );
      setRemarks("");
      setRequired("");
      reload();
    } catch (error) {
      setNotice(friendlyError(error, "Reference review could not be saved"));
    }
  }
  return (
    <div className="workspace-content admin-sidebar-page">
      <RolePageHeader
        role={role}
        title="Reference review"
        description="Review citations, references, formatting, spacing, indentation, links, URLs, DOIs, and hyperlinks using the citation style selected by the researchers."
      />
      {notice && <p role="status">{notice}</p>}
      {state.status === "loading" ? (
        <Loading label="Loading assigned research" />
      ) : state.status === "error" ? (
        <InlineError message={state.message} retry={reload} />
      ) : state.data.length === 0 ? (
        <p className="admin-empty">
          No accepted Librarian assignments are available.
        </p>
      ) : (
        <>
          <section className="panel-card admin-data-card">
            <div className="admin-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Research</th>
                    <th>Researchers</th>
                    <th>Program</th>
                    <th>Stage</th>
                    <th>Latest manuscript</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {state.data.map((item) => (
                    <tr key={item.research_document_id}>
                      <td>{item.title}</td>
                      <td>{item.researchers.join(", ")}</td>
                      <td>{item.program ?? "—"}</td>
                      <td>{label(item.research_stage)}</td>
                      <td>{item.latest_manuscript ?? "No manuscript"}</td>
                      <td>
                        <Button
                          variant="secondary"
                          onClick={() => setSelected(item.research_document_id)}
                        >
                          Review references
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          {selected > 0 && (
            <section className="panel-card">
              <form className="admin-inline-form" onSubmit={save}>
                <label>
                  Review action
                  <select
                    value={type}
                    onChange={(event) =>
                      setType(event.target.value as typeof type)
                    }
                  >
                    <option value="comment">Reference comment</option>
                    <option value="revision_request">
                      Request corrections
                    </option>
                    <option value="clearance">
                      Reference Review Clearance
                    </option>
                  </select>
                </label>
                <label>
                  Librarian comments
                  <textarea
                    required
                    value={remarks}
                    onChange={(event) => setRemarks(event.target.value)}
                    placeholder="Record citation style, missing references, URL/DOI, spacing, indentation, or hyperlink findings."
                  />
                </label>
                {type === "revision_request" && (
                  <label>
                    Required corrections
                    <textarea
                      required
                      value={required}
                      onChange={(event) => setRequired(event.target.value)}
                    />
                  </label>
                )}
                <Button>Save reference review</Button>
              </form>
            </section>
          )}
        </>
      )}
    </div>
  );
}

function LibrarianMonitoring({ role }: { role: Role }) {
  const [attempt, reload] = useAttempt();
  const entries = useLoad(() => listLibrarianMonitoring(), attempt);
  const assigned = useLoad(() => listLibrarianAssignedResearch(), attempt);
  const [id, setId] = useState(0);
  const [stage, setStage] = useState<
    InstructorMonitoringEntry["monitoring_stage"]
  >("before_proposal_defense");
  const [activity, setActivity] = useState("");
  const [remarks, setRemarks] = useState("");
  async function save(event: React.FormEvent) {
    event.preventDefault();
    await saveLibrarianMonitoring(id, {
      monitoring_stage: stage,
      activity_date: philippineDateToday(),
      activity,
      remarks: remarks || null,
      status: "completed",
      signature_status: "signed",
    });
    setActivity("");
    setRemarks("");
    reload();
  }
  return (
    <div className="workspace-content admin-sidebar-page">
      <RolePageHeader
        role={role}
        title="Defense Monitoring Forms"
        description="Record and sign your Pre-Defense and Post-Defense reference-review activity in the official form."
      />
      {assigned.status === "ready" && assigned.data.length > 0 && (
        <section className="panel-card">
          <form className="admin-inline-form" onSubmit={save}>
            <label>
              Research
              <select
                required
                value={id || ""}
                onChange={(event) => setId(Number(event.target.value))}
              >
                <option value="">Select research</option>
                {assigned.data.map((item) => (
                  <option
                    value={item.research_document_id}
                    key={item.research_document_id}
                  >
                    {item.title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Stage
              <select
                value={stage}
                onChange={(event) =>
                  setStage(event.target.value as typeof stage)
                }
              >
                <option value="before_proposal_defense">Pre-Defense</option>
                <option value="after_proposal_defense">Post-Defense</option>
              </select>
            </label>
            <label>
              Activity
              <textarea
                required
                value={activity}
                onChange={(event) => setActivity(event.target.value)}
              />
            </label>
            <label>
              Remarks
              <textarea
                value={remarks}
                onChange={(event) => setRemarks(event.target.value)}
              />
            </label>
            <Button>Save and sign my entry</Button>
          </form>
        </section>
      )}
      {entries.status === "loading" ? (
        <Loading label="Loading defense monitoring forms" />
      ) : entries.status === "error" ? (
        <InlineError message={entries.message} retry={reload} />
      ) : entries.data.length === 0 ? (
        <p className="admin-empty">
          No Librarian defense monitoring form records.
        </p>
      ) : (
        <section className="panel-card admin-data-card">
          <div className="admin-table-wrap">
            <table>
              <tbody>
                {entries.data.map((entry) => (
                  <tr key={entry.id}>
                    <td>{entry.title}</td>
                    <td>{label(entry.monitoring_stage)}</td>
                    <td>{entry.activity}</td>
                    <td>{label(entry.signature_status)}</td>
                    <td>
                      {entry.verified_at
                        ? displayDate(entry.verified_at)
                        : "Pending Instructor verification"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

function LibrarianRepositoryCatalog({
  role,
  navigate,
}: {
  role: Role;
  navigate: (path: string) => void;
}) {
  const [query, setQuery] = useState({
    search: "",
    visibility: "",
    year: "",
  });
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [sort, setSort] = useState<
    | "title"
    | "submission_status"
    | "visibility"
    | "publication_year"
    | "updated_at"
    | null
  >(null);
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");
  const [result, setResult] = useState<Awaited<
    ReturnType<typeof listRepositoryCatalog>
  > | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [viewingFiles, setViewingFiles] = useState<{
    id: number;
    title: string;
    authors: Array<{ id: number; author_name: string }>;
    search: string;
  } | null>(null);
  const [repositoryFiles, setRepositoryFiles] = useState<
    DocumentFileResource[]
  >([]);
  const [filesLoading, setFilesLoading] = useState(false);
  const [filesError, setFilesError] = useState("");
  const [attempt, reload] = useAttempt();
  const { filters, change } = useLiveFilters(
    { search: "", visibility: "", year: "" },
    (next) => {
      setLoading(true);
      setPage(1);
      setQuery(next);
      reload();
    },
    350,
  );

  useEffect(() => {
    const controller = new AbortController();
    void listRepositoryCatalog(
      {
        ...query,
        visibility:
          query.visibility === "private" ||
          query.visibility === "public" ||
          query.visibility === "registered_only"
            ? query.visibility
            : undefined,
        year: query.year ? Number(query.year) : undefined,
        sort: sort || undefined,
        direction: sort ? sortDirection : undefined,
        page,
        per_page: perPage,
      },
      (input, init) =>
        globalThis.fetch(input, { ...init, signal: controller.signal }),
    )
      .then((response) => {
        if (controller.signal.aborted) return;
        setResult(response);
        setError("");
        setLoading(false);
      })
      .catch((requestError) => {
        if (controller.signal.aborted) return;
        setError(
          friendlyError(requestError, "Repository records are unavailable"),
        );
        setLoading(false);
      });
    return () => controller.abort();
  }, [attempt, page, perPage, query, sort, sortDirection]);

  function changeSort(column: NonNullable<typeof sort>) {
    setPage(1);
    if (sort === column) {
      setSortDirection((current) => (current === "asc" ? "desc" : "asc"));
      return;
    }
    setSort(column);
    setSortDirection("asc");
  }

  function applyFilters() {
    if (
      query.search === filters.search &&
      query.visibility === filters.visibility &&
      query.year === filters.year
    )
      return;
    setLoading(true);
    setPage(1);
    setQuery(filters);
    reload();
  }

  function openFiles(row: {
    id: number;
    title: string;
    authors: Array<{ id: number; author_name: string }>;
  }) {
    setViewingFiles({ ...row, search: query.search });
    setRepositoryFiles([]);
    setFilesError("");
    setFilesLoading(true);
    void listLibrarianRepositoryFiles(row.id)
      .then(setRepositoryFiles)
      .catch((requestError) =>
        setFilesError(
          friendlyError(requestError, "Study files are unavailable"),
        ),
      )
      .finally(() => setFilesLoading(false));
  }

  const visibleAuthors = viewingFiles
    ? viewingFiles.authors.filter(
        (author, index, authors) =>
          author.author_name.trim() !== "" &&
          authors.findIndex(
            (candidate) =>
              candidate.author_name.trim().toLocaleLowerCase() ===
              author.author_name.trim().toLocaleLowerCase(),
          ) === index,
      )
    : [];
  const normalizedAuthorSearch = viewingFiles?.search
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase();
  const authorSearchTokens =
    normalizedAuthorSearch?.split(" ").filter(Boolean) ?? [];
  const displayedAuthor =
    visibleAuthors.find((author) => {
      const normalizedName = author.author_name
        .trim()
        .replace(/\s+/g, " ")
        .toLocaleLowerCase();
      return (
        authorSearchTokens.length > 0 &&
        authorSearchTokens.every((token) => normalizedName.includes(token))
      );
    }) ?? visibleAuthors[0];

  return (
    <div className="workspace-content admin-sidebar-page librarian-repository-page">
      <RolePageHeader
        role={role}
        title="Repository"
        description="Search and browse repository records."
        action={
          <Button variant="secondary" onClick={() => navigate("/catalog")}>
            Open public catalog
          </Button>
        }
      />
      <section className="panel-card admin-data-card manage-repository-card librarian-repository-card">
        <RepositoryToolbar
          search={filters.search}
          searchPlaceholder="Search by title or author"
          onSearchChange={(value) => change("search", value)}
          onSearchSubmit={applyFilters}
          filters={
            <>
              <label>
                Visibility
                <SelectMenu
                  label="Visibility"
                  value={filters.visibility}
                  onChange={(value) => change("visibility", value)}
                  options={[
                    { value: "", label: "All visibility" },
                    { value: "public", label: "Public" },
                    { value: "private", label: "Private" },
                  ]}
                />
              </label>
              <label>
                Publication year
                <SelectMenu
                  label="Publication year"
                  value={filters.year}
                  onChange={(value) => change("year", value)}
                  options={[
                    { value: "", label: "All years" },
                    ...(result?.filters.years ?? []).map((year) => ({
                      value: String(year),
                      label: String(year),
                    })),
                  ]}
                />
              </label>
            </>
          }
          perPage={perPage}
          onPerPageChange={(value) => {
            setLoading(true);
            setPage(1);
            setPerPage(value);
          }}
        />
        {error ? (
          <InlineError message={error} retry={reload} />
        ) : loading || result === null ? (
          <Loading label="Loading repository catalog" />
        ) : result.data.length === 0 ? (
          <p className="admin-empty">
            {hasFilters(query)
              ? "No repository records match these filters."
              : "No repository records are available."}
          </p>
        ) : (
          <>
            <div className="admin-table-wrap librarian-repository-table-wrap">
              <table>
                <caption className="sr-only">Repository catalog</caption>
                <thead>
                  <tr>
                    <SortableHeader
                      sortKey="title"
                      activeSort={sort}
                      direction={sortDirection}
                      onSort={(key) =>
                        changeSort(key as NonNullable<typeof sort>)
                      }
                    >
                      Title
                    </SortableHeader>
                    <SortableHeader
                      sortKey="submission_status"
                      activeSort={sort}
                      direction={sortDirection}
                      onSort={(key) =>
                        changeSort(key as NonNullable<typeof sort>)
                      }
                    >
                      Status
                    </SortableHeader>
                    <SortableHeader
                      sortKey="visibility"
                      activeSort={sort}
                      direction={sortDirection}
                      onSort={(key) =>
                        changeSort(key as NonNullable<typeof sort>)
                      }
                    >
                      Visibility
                    </SortableHeader>
                    <SortableHeader
                      sortKey="publication_year"
                      activeSort={sort}
                      direction={sortDirection}
                      onSort={(key) =>
                        changeSort(key as NonNullable<typeof sort>)
                      }
                    >
                      Year
                    </SortableHeader>
                    <SortableHeader
                      sortKey="updated_at"
                      activeSort={sort}
                      direction={sortDirection}
                      onSort={(key) =>
                        changeSort(key as NonNullable<typeof sort>)
                      }
                    >
                      Updated
                    </SortableHeader>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {result.data.map((row) => (
                    <tr key={row.id}>
                      <td>{row.title}</td>
                      <td>{label(row.submission_status)}</td>
                      <td>{label(row.visibility)}</td>
                      <td>{row.publication_year ?? "—"}</td>
                      <td>{displayDate(row.updated_at)}</td>
                      <td>
                        <button
                          type="button"
                          className="icon-button librarian-repository-view"
                          aria-label={`View files for ${row.title}`}
                          title="View study files"
                          onClick={() => openFiles(row)}
                        >
                          <Eye aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <RepositoryPagination
              meta={result.meta}
              noun="records"
              onPage={(nextPage) => {
                setPage(nextPage);
                reload();
              }}
            />
          </>
        )}
      </section>
      {viewingFiles && (
        <Modal
          label={`Files for ${viewingFiles.title}`}
          className="librarian-files-modal"
          onClose={() => setViewingFiles(null)}
        >
          <div className="librarian-files-dialog">
            <header className="librarian-files-header">
              <span className="librarian-files-header-icon" aria-hidden="true">
                <FolderOpen />
              </span>
              <p className="eyebrow">Repository files</p>
            </header>
            <h2 className="librarian-files-title">{viewingFiles.title}</h2>
            <div className="librarian-files-authors">
              <Users aria-hidden="true" />
              <p>
                <strong>Authors:</strong>{" "}
                {displayedAuthor
                  ? `${displayedAuthor.author_name.trim()}${visibleAuthors.length > 1 ? " et al." : ""}`
                  : "Authors not available."}
              </p>
            </div>
            {filesLoading ? (
              <Loading label="Loading study files" />
            ) : filesError ? (
              <InlineError
                message={filesError}
                retry={() => openFiles(viewingFiles)}
              />
            ) : repositoryFiles.length === 0 ? (
              <p className="admin-empty">
                No files are available for this study.
              </p>
            ) : (
              <ul className="librarian-files-list">
                {repositoryFiles.map((file) => (
                  <li key={file.id}>
                    <div className="librarian-file-details">
                      <span className="librarian-file-icon" aria-hidden="true">
                        <FileText />
                      </span>
                      <span className="librarian-file-copy">
                        <strong title={file.original_filename}>
                          {file.original_filename}
                        </strong>
                        <small>
                          {label(file.document_type)} · Version{" "}
                          {file.version_number}
                        </small>
                      </span>
                    </div>
                    <span className="row-actions">
                      {file.mime_type === "application/pdf" && (
                        <a
                          className="icon-button"
                          href={librarianRepositoryFilePreviewUrl(
                            viewingFiles.id,
                            file.id,
                          )}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={`View ${file.original_filename}`}
                          title="Preview file"
                        >
                          <Eye aria-hidden="true" />
                        </a>
                      )}
                      <a
                        className="icon-button"
                        href={librarianRepositoryFileDownloadUrl(
                          viewingFiles.id,
                          file.id,
                        )}
                        aria-label={`Download ${file.original_filename}`}
                        title="Download file"
                      >
                        <Download aria-hidden="true" />
                      </a>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}

function ArchivedRoleRepository({ role }: { role: Role }) {
  const [search, setSearch] = useState("");
  const [year, setYear] = useState("");
  const [query, setQuery] = useState({ search: "", year: "" });
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [result, setResult] = useState<Awaited<
    ReturnType<typeof searchArchivedRoleRepository>
  > | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [attempt, reload] = useAttempt();
  const [metadataResearchId, setMetadataResearchId] = useState<
    string | number | null
  >(null);

  const applySearch = (nextSearch: string) => {
    const normalizedSearch = nextSearch.trim();
    setPage(1);
    setQuery((current) =>
      current.search === normalizedSearch
        ? current
        : { ...current, search: normalizedSearch },
    );
  };

  useEffect(() => {
    const handle = window.setTimeout(() => applySearch(search), 350);
    return () => window.clearTimeout(handle);
  }, [search]);

  useEffect(() => {
    const controller = new AbortController();
    void searchArchivedRoleRepository(
      {
        q: query.search,
        year: query.year || undefined,
        page,
        perPage,
      },
      globalThis.fetch,
      controller.signal,
    )
      .then((response) => {
        setResult(response);
        setError("");
      })
      .catch((requestError) => {
        if (controller.signal.aborted) return;
        setError(
          friendlyError(requestError, "Archived repository is unavailable"),
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [attempt, page, perPage, query]);

  const years = result?.years ?? [];

  return (
    <div className="workspace-content admin-sidebar-page archived-role-repository-page">
      <RolePageHeader
        role={role}
        title="Repository"
        description="Browse archived studies available as institutional references."
      />
      <section className="panel-card archived-role-repository-card">
        <header className="archived-role-repository-intro">
          <div>
            <p className="eyebrow">Archived collection</p>
            <h2>Repository references</h2>
          </div>
          <span>{result?.meta.total ?? 0} archived studies</span>
        </header>
        <RepositoryToolbar
          search={search}
          searchLabel="Search archived studies"
          searchPlaceholder="Search by title, author, or keyword"
          onSearchChange={(value) => {
            setLoading(true);
            setSearch(value);
          }}
          onSearchSubmit={() => applySearch(search)}
          filters={
            <label>
              Publication year
              <SelectMenu
                label="Archived publication year"
                value={year}
                onChange={(value) => {
                  setYear(value);
                  setLoading(true);
                  setPage(1);
                  setQuery((current) => ({ ...current, year: value }));
                }}
                options={[
                  { value: "", label: "All years" },
                  ...years.map((value) => ({
                    value: String(value),
                    label: String(value),
                  })),
                ]}
              />
            </label>
          }
          perPage={perPage}
          onPerPageChange={(value) => {
            setLoading(true);
            setPage(1);
            setPerPage(value);
          }}
        />
        {error ? (
          <InlineError message={error} retry={reload} />
        ) : loading || result === null ? (
          <Loading label="Loading archived repository" />
        ) : result.data.length === 0 ? (
          <p className="admin-empty">
            {query.search || query.year
              ? "No archived studies match these filters."
              : "No archived studies are available."}
          </p>
        ) : (
          <>
            <div className="admin-table-wrap archived-role-repository-table-wrap">
              <table>
              <caption className="sr-only">Archived repository studies</caption>
              <thead>
                <tr>
                  <th>Study</th>
                  <th>Researchers</th>
                  <th>Institute / Program</th>
                  <th>Year</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {result.data.map((record) => (
                  <tr key={record.id}>
                    <td>
                      <strong>{record.title}</strong>
                      <small>{record.keywords.slice(0, 3).join(" · ")}</small>
                    </td>
                    <td>{record.authors || "Not available"}</td>
                    <td>
                      <span>{record.institute}</span>
                      <small>{record.program}</small>
                    </td>
                    <td>{record.year}</td>
                    <td>
                      <button
                        type="button"
                        className="icon-button archived-role-repository-view"
                        aria-label={`View metadata for ${record.title}`}
                        onClick={() => setMetadataResearchId(record.id)}
                      >
                        <Eye aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              </table>
            </div>
            <RepositoryPagination
              meta={result.meta}
              noun="studies"
              onPage={(nextPage) => {
                setLoading(true);
                setPage(nextPage);
              }}
            />
          </>
        )}
      </section>
      {metadataResearchId !== null && (
        <PublicResearchMetadataDialog
          researchDocumentId={metadataResearchId}
          onClose={() => setMetadataResearchId(null)}
          authenticated
        />
      )}
    </div>
  );
}

function LibrarianMetadataStandards({ role }: { role: Role }) {
  const [attempt, reload] = useAttempt();
  const state = useLoad(() => listMetadataStandards(), attempt);
  const [selected, setSelected] = useState<MetadataStandardsItem | null>(null);
  const [form, setForm] = useState({
    title_complete: false,
    abstract_complete: false,
    authors_complete: false,
    keywords_complete: false,
    notes: "",
    review_status: "complete",
  });
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const { sortedRows, sort, direction, changeSort } = useClientSorting(
    state.status === "ready" ? state.data : [],
    {
      title: (item) => item.title,
      year: (item) => item.publication_year,
      title_complete: (item) => item.metadata_completeness.title,
      abstract: (item) => item.metadata_completeness.abstract,
      keywords: (item) => item.metadata_completeness.keywords,
      authors: (item) => item.metadata_completeness.authors,
      review: (item) => item.metadata_review?.review_status,
    },
  );

  function openReview(item: MetadataStandardsItem) {
    setSelected(item);
    setForm({
      title_complete: item.metadata_review?.title_complete ?? false,
      abstract_complete: item.metadata_review?.abstract_complete ?? false,
      authors_complete: item.metadata_review?.authors_complete ?? false,
      keywords_complete: item.metadata_review?.keywords_complete ?? false,
      notes: item.metadata_review?.notes ?? "",
      review_status: item.metadata_review?.review_status ?? "complete",
    });
    setNotice("");
  }

  async function saveReview(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    setNotice("");
    setSaving(true);
    try {
      await saveMetadataReview(selected.research_document_id, {
        ...form,
        review_status: form.review_status as
          "pending" | "complete" | "needs_correction",
        notes: form.notes.trim() || null,
      });
      setNotice("Metadata review saved.");
      reload();
    } catch (error) {
      setNotice(friendlyError(error, "The metadata review could not be saved"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="workspace-content admin-sidebar-page">
      <RolePageHeader
        role={role}
        title="Metadata standards"
        description="Validate repository metadata completeness for approved records."
        action={
          <Button variant="secondary" onClick={reload}>
            <RefreshCw /> Refresh
          </Button>
        }
      />
      {state.status === "loading" ? (
        <Loading label="Loading metadata standards" />
      ) : state.status === "error" ? (
        <InlineError message={state.message} retry={reload} />
      ) : state.data.length === 0 ? (
        <p className="admin-empty">No approved records are available.</p>
      ) : (
        <>
          <section className="panel-card admin-data-card">
            <div className="admin-table-wrap">
              <table>
                <caption className="sr-only">Metadata standards</caption>
                <thead>
                  <tr>
                    <SortableHeader
                      sortKey="title"
                      activeSort={sort}
                      direction={direction}
                      onSort={(key) =>
                        changeSort(
                          key as
                            | "title"
                            | "year"
                            | "title_complete"
                            | "abstract"
                            | "keywords"
                            | "authors"
                            | "review",
                        )
                      }
                    >
                      Title
                    </SortableHeader>
                    <SortableHeader
                      sortKey="year"
                      activeSort={sort}
                      direction={direction}
                      onSort={(key) =>
                        changeSort(
                          key as
                            | "title"
                            | "year"
                            | "title_complete"
                            | "abstract"
                            | "keywords"
                            | "authors"
                            | "review",
                        )
                      }
                    >
                      Year
                    </SortableHeader>
                    <SortableHeader
                      sortKey="title_complete"
                      activeSort={sort}
                      direction={direction}
                      onSort={(key) =>
                        changeSort(
                          key as
                            | "title"
                            | "year"
                            | "title_complete"
                            | "abstract"
                            | "keywords"
                            | "authors"
                            | "review",
                        )
                      }
                    >
                      Title
                    </SortableHeader>
                    <SortableHeader
                      sortKey="abstract"
                      activeSort={sort}
                      direction={direction}
                      onSort={(key) =>
                        changeSort(
                          key as
                            | "title"
                            | "year"
                            | "title_complete"
                            | "abstract"
                            | "keywords"
                            | "authors"
                            | "review",
                        )
                      }
                    >
                      Abstract
                    </SortableHeader>
                    <SortableHeader
                      sortKey="keywords"
                      activeSort={sort}
                      direction={direction}
                      onSort={(key) =>
                        changeSort(
                          key as
                            | "title"
                            | "year"
                            | "title_complete"
                            | "abstract"
                            | "keywords"
                            | "authors"
                            | "review",
                        )
                      }
                    >
                      Keywords
                    </SortableHeader>
                    <SortableHeader
                      sortKey="authors"
                      activeSort={sort}
                      direction={direction}
                      onSort={(key) =>
                        changeSort(
                          key as
                            | "title"
                            | "year"
                            | "title_complete"
                            | "abstract"
                            | "keywords"
                            | "authors"
                            | "review",
                        )
                      }
                    >
                      Authors
                    </SortableHeader>
                    <SortableHeader
                      sortKey="review"
                      activeSort={sort}
                      direction={direction}
                      onSort={(key) =>
                        changeSort(
                          key as
                            | "title"
                            | "year"
                            | "title_complete"
                            | "abstract"
                            | "keywords"
                            | "authors"
                            | "review",
                        )
                      }
                    >
                      Review
                    </SortableHeader>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedRows.map((item) => (
                    <tr key={item.research_document_id}>
                      <td>{item.title}</td>
                      <td>{item.publication_year ?? "—"}</td>
                      <td>{yesNo(item.metadata_completeness.title)}</td>
                      <td>{yesNo(item.metadata_completeness.abstract)}</td>
                      <td>{yesNo(item.metadata_completeness.keywords)}</td>
                      <td>{yesNo(item.metadata_completeness.authors)}</td>
                      <td>
                        {item.metadata_review
                          ? label(item.metadata_review.review_status)
                          : "—"}
                      </td>
                      <td>
                        <Button
                          variant="secondary"
                          onClick={() => openReview(item)}
                        >
                          {selected?.research_document_id ===
                          item.research_document_id
                            ? "Editing…"
                            : "Review"}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          {selected && (
            <section className="panel-card admin-provision-card">
              <div className="admin-card-heading">
                <div>
                  <h2>Metadata review</h2>
                  <p>{selected.title}</p>
                </div>
              </div>
              <form
                onSubmit={saveReview}
                className="admin-inline-form review-form"
              >
                <div className="checklist-fields">
                  {(
                    [
                      ["title_complete", "Title complete"],
                      ["abstract_complete", "Abstract complete"],
                      ["authors_complete", "Authors complete"],
                      ["keywords_complete", "Keywords complete"],
                    ] as const
                  ).map(([field, fieldLabel]) => (
                    <label key={field} className="checklist-toggle">
                      <input
                        type="checkbox"
                        checked={form[field]}
                        onChange={(event) =>
                          setForm((current) => ({
                            ...current,
                            [field]: event.target.checked,
                          }))
                        }
                      />
                      {fieldLabel}
                    </label>
                  ))}
                </div>
                <label>
                  Review status
                  <select
                    value={form.review_status}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        review_status: event.target.value,
                      }))
                    }
                  >
                    {["pending", "complete", "needs_correction"].map(
                      (status) => (
                        <option key={status} value={status}>
                          {label(status)}
                        </option>
                      ),
                    )}
                  </select>
                </label>
                <label>
                  Notes
                  <textarea
                    value={form.notes}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        notes: event.target.value,
                      }))
                    }
                    rows={3}
                    maxLength={5000}
                  />
                </label>
                <Button type="submit" disabled={saving}>
                  {saving ? "Saving…" : "Save metadata review"}
                </Button>
              </form>
              {notice && (
                <ToastNotification
                  message={notice}
                  type={notice.includes("could not") ? "error" : "success"}
                  onDismiss={() => setNotice("")}
                />
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}

function LibrarianRetentionLogs({ role }: { role: Role }) {
  const [attempt, reload] = useAttempt();
  const state = useLoad(() => listRetentionLogs(), attempt);
  const [documentId, setDocumentId] = useState("");
  const [action, setAction] = useState("version_kept");
  const [remarks, setRemarks] = useState("");
  const [recording, setRecording] = useState(false);
  const [notice, setNotice] = useState("");
  const { sortedRows, sort, direction, changeSort } = useClientSorting(
    state.status === "ready" ? state.data : [],
    {
      action: (log) => log.action,
      document: (log) => log.title,
      recorded_by: (log) => log.performed_by,
      date: (log) => (log.activity_date ? Date.parse(log.activity_date) : null),
    },
  );

  async function record(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");
    setRecording(true);
    try {
      await recordRetentionLog({
        research_document_id: documentId ? Number(documentId) : null,
        action: action as
          | "version_kept"
          | "version_superseded"
          | "final_archived"
          | "unpublished"
          | "removed",
        remarks: remarks.trim() || null,
      });
      setDocumentId("");
      setRemarks("");
      setNotice("Retention action recorded.");
      reload();
    } catch (error) {
      setNotice(
        friendlyError(error, "The retention action could not be recorded"),
      );
    } finally {
      setRecording(false);
    }
  }

  return (
    <div className="workspace-content admin-sidebar-page">
      <RolePageHeader
        role={role}
        title="Retention & compliance"
        description="Record and review repository retention actions."
        action={
          <Button variant="secondary" onClick={reload}>
            <RefreshCw /> Refresh
          </Button>
        }
      />
      <section className="panel-card admin-provision-card">
        <h2>Record a retention action</h2>
        <form onSubmit={record} className="admin-inline-form">
          <label>
            Research document ID
            <input
              type="number"
              value={documentId}
              onChange={(event) => setDocumentId(event.target.value)}
              min={1}
            />
          </label>
          <label>
            Action
            <select
              value={action}
              onChange={(event) => setAction(event.target.value)}
            >
              {[
                "version_kept",
                "version_superseded",
                "final_archived",
                "unpublished",
                "removed",
              ].map((item) => (
                <option key={item} value={item}>
                  {label(item)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Remarks
            <textarea
              value={remarks}
              onChange={(event) => setRemarks(event.target.value)}
              rows={2}
              maxLength={5000}
            />
          </label>
          <Button type="submit" disabled={recording}>
            {recording ? "Recording…" : "Record action"}
          </Button>
        </form>
        {notice && (
          <p
            role="status"
            className={
              notice.includes("could not") ? "admin-error" : "admin-success"
            }
          >
            {notice}
          </p>
        )}
      </section>
      {state.status === "loading" ? (
        <Loading label="Loading retention logs" />
      ) : state.status === "error" ? (
        <InlineError message={state.message} retry={reload} />
      ) : state.data.length === 0 ? (
        <p className="admin-empty">No retention actions have been recorded.</p>
      ) : (
        <section className="panel-card admin-data-card">
          <div className="admin-table-wrap">
            <table>
              <caption className="sr-only">Retention logs</caption>
              <thead>
                <tr>
                  <SortableHeader
                    sortKey="action"
                    activeSort={sort}
                    direction={direction}
                    onSort={(key) =>
                      changeSort(
                        key as "action" | "document" | "recorded_by" | "date",
                      )
                    }
                  >
                    Action
                  </SortableHeader>
                  <SortableHeader
                    sortKey="document"
                    activeSort={sort}
                    direction={direction}
                    onSort={(key) =>
                      changeSort(
                        key as "action" | "document" | "recorded_by" | "date",
                      )
                    }
                  >
                    Document
                  </SortableHeader>
                  <th>Remarks</th>
                  <SortableHeader
                    sortKey="recorded_by"
                    activeSort={sort}
                    direction={direction}
                    onSort={(key) =>
                      changeSort(
                        key as "action" | "document" | "recorded_by" | "date",
                      )
                    }
                  >
                    Recorded by
                  </SortableHeader>
                  <SortableHeader
                    sortKey="date"
                    activeSort={sort}
                    direction={direction}
                    onSort={(key) =>
                      changeSort(
                        key as "action" | "document" | "recorded_by" | "date",
                      )
                    }
                  >
                    Date
                  </SortableHeader>
                </tr>
              </thead>
              <tbody>
                {sortedRows.map((log) => (
                  <tr key={log.id}>
                    <td>{label(log.action)}</td>
                    <td>{log.title ?? "—"}</td>
                    <td>{log.remarks ?? "—"}</td>
                    <td>{log.performed_by ?? "—"}</td>
                    <td>{displayDate(log.activity_date)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

/* ---------------------------------- Research office ---------------------------------- */

function OfficeUsers({ role }: { role: Role }) {
  return (
    <div className="workspace-content admin-sidebar-page">
      <UserRoleManagementWorkspace
        contextLabel={label(role)}
        loadUsers={loadOfficeManagedUsers}
        saveUser={saveOfficeManagedUser}
        roles={roles}
        accessStatuses={accessStatuses}
        errorMessage={(requestError) =>
          friendlyError(requestError, "User records are unavailable")
        }
      />
    </div>
  );
}

function OfficeReports({ role }: { role: Role }) {
  const [attempt, reload] = useAttempt();
  const [activeReport, setActiveReport] =
    useState<OfficeReportSection>("academic_units");
  const state = useLoad(() => getInstitutionalReport(), attempt);

  function openCurrentPdf() {
    window.open(
      `/api/office/reports/${activeReport.replaceAll("_", "-")}/pdf`,
      "_blank",
      "noopener,noreferrer",
    );
  }

  function exportCurrentCsv() {
    if (state.status !== "ready") return;
    const csv = buildOfficeReportCsv(state.data, new Set([activeReport]));
    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `researchnav-${activeReport.replaceAll("_", "-")}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  const reportActions = (
    <div className="row-actions office-report-actions">
      <Button type="button" onClick={openCurrentPdf}>
        <Printer aria-hidden="true" /> Print report
      </Button>
      <Button type="button" variant="secondary" onClick={exportCurrentCsv}>
        <Download aria-hidden="true" /> Export CSV
      </Button>
    </div>
  );

  return (
    <div className="workspace-content admin-sidebar-page office-report-page">
      <RolePageHeader
        role={role}
        title="Reports & exports"
        description="Institutional breakdowns by academic unit, submission status, and development goal."
        action={
          <Button variant="secondary" onClick={reload}>
            <RefreshCw /> Refresh
          </Button>
        }
      />
      {state.status === "loading" ? (
        <Loading label="Loading reports" />
      ) : state.status === "error" ? (
        <InlineError message={state.message} retry={reload} />
      ) : (
        <>
          <nav
            className="project-workspace-tabs office-report-switcher"
            aria-label="Report sections"
          >
            {officeReportOptions.map((option) => {
              const Icon = {
                academic_units: Building2,
                submission_status: ClipboardList,
                sdgs: Globe2,
              }[option.key];
              return (
                <button
                  key={option.key}
                  type="button"
                  className={activeReport === option.key ? "is-active" : ""}
                  aria-pressed={activeReport === option.key}
                  onClick={() => setActiveReport(option.key)}
                >
                  <Icon aria-hidden="true" />
                  <span>{option.label}</span>
                </button>
              );
            })}
          </nav>
          {activeReport === "academic_units" && (
            <section className="panel-card admin-data-card">
              <div className="admin-card-heading">
                <div>
                  <h2>By academic unit</h2>
                  <p>Research records per academic unit.</p>
                </div>
                {reportActions}
              </div>
              {state.data.by_institute.length === 0 ? (
                <p className="admin-empty">No academic units are recorded.</p>
              ) : (
                <div className="admin-table-wrap">
                  <table>
                    <caption className="sr-only">By academic unit</caption>
                    <thead>
                      <tr>
                        <th>Academic unit</th>
                        <th>Records</th>
                      </tr>
                    </thead>
                    <tbody>
                      {state.data.by_institute.map((unit) => (
                        <tr key={unit.institute}>
                          <td>{unit.institute}</td>
                          <td>{unit.total}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
          {activeReport === "submission_status" && (
            <section className="panel-card admin-data-card">
              <div className="admin-card-heading">
                <div>
                  <h2>By submission status</h2>
                  <p>Research records per submission status.</p>
                </div>
                {reportActions}
              </div>
              <div className="admin-table-wrap">
                <table>
                  <caption className="sr-only">By submission status</caption>
                  <thead>
                    <tr>
                      <th>Status</th>
                      <th>Records</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.data.by_status.map((row) => (
                      <tr key={row.status}>
                        <td>{label(row.status)}</td>
                        <td>{row.total}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
          {activeReport === "sdgs" && (
            <section className="panel-card admin-data-card">
              <div className="admin-card-heading">
                <div>
                  <h2>By Sustainable Development Goal</h2>
                  <p>Research alignments across the 17 UN goals.</p>
                </div>
                {reportActions}
              </div>
              <div className="admin-table-wrap">
                <table>
                  <caption className="sr-only">
                    By Sustainable Development Goal
                  </caption>
                  <thead>
                    <tr>
                      <th>Goal</th>
                      <th>Records</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(state.data.by_sdg ?? []).map((row) => (
                      <tr key={row.id}>
                        <td>
                          <span className="report-sdg-icon">
                            <SdgIcon id={row.id} />
                            <span className="sr-only">SDG {row.id}: </span>
                          </span>{" "}
                          {row.title}
                        </td>
                        <td>{row.total}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}

/* ---------------------------------- Researcher ---------------------------------- */

function ResearcherSubmissions({
  role,
  navigate,
}: {
  role: Role;
  navigate: (path: string) => void;
}) {
  const [page, setPage] = useState(1);
  const [result, setResult] =
    useState<LaravelPaginatedResponse<ResearchDocumentSummaryResource> | null>(
      null,
    );
  const [submitting, setSubmitting] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [editing, setEditing] =
    useState<ResearchDocumentSummaryResource | null>(null);
  const editingMetadataOnly =
    editing !== null &&
    ["submitted", "under_review"].includes(editing.submission_status);
  const [activityFor, setActivityFor] =
    useState<ResearchDocumentSummaryResource | null>(null);
  const [editDirty, setEditDirty] = useState(false);
  const [loading, setLoading] = useState(true);
  const [source, setSource] = useState<"live" | "mock">("live");
  const [attempt, reload] = useAttempt();

  function beginLoad() {
    setLoading(true);
    setEditing(null);
    setActivityFor(null);
  }

  function refresh() {
    beginLoad();
    reload();
  }

  useEffect(() => {
    let cancelled = false;
    void listResearchDocuments({
      mine: true,
      page,
      per_page: 25,
    })
      .then((response) => {
        if (cancelled) return;
        setResult(requireResearcherPage(response));
        setSource("live");
        setError("");
        setLoading(false);
      })
      .catch((requestError) => {
        if (cancelled) return;
        setError(
          friendlyError(requestError, "Your submissions are unavailable"),
        );
        setEditing(null);
        setActivityFor(null);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [attempt, page]);

  async function submit(document: ResearchDocumentSummaryResource) {
    setNotice("");
    setSubmitting(String(document.id));
    try {
      await submitResearchDocument(document.id);
      setNotice(`"${document.title}" has been submitted.`);
      refresh();
    } catch (requestError) {
      setNotice(
        friendlyError(requestError, "The submission could not be completed"),
      );
    } finally {
      setSubmitting(null);
    }
  }

  return (
    <div className="workspace-content admin-sidebar-page">
      <RolePageHeader
        title="My research"
        description="Research folders assigned to you by your Research Instructor."
      />
      {notice && (
        <p
          role="status"
          className={
            notice.includes("could not") ? "admin-error" : "admin-success"
          }
        >
          {notice}
        </p>
      )}
      {source === "mock" && (
        <section className="researcher-demo-notice" role="status">
          <div>
            <strong>Demo data - read only</strong>
            <span>
              Your live submissions could not be loaded. Editing, submission,
              files, feedback actions, and record links are unavailable.
            </span>
          </div>
          <Button variant="secondary" onClick={refresh}>
            Retry live data
          </Button>
        </section>
      )}
      {error ? (
        <InlineError message={error} retry={refresh} />
      ) : loading || result === null ? (
        <Loading label="Loading your submissions" />
      ) : result.data.length === 0 ? (
        <section className="panel-card submissions-empty-state">
          <p className="eyebrow">Research workspace</p>
          <h2>No assigned research folders</h2>
          <p>
            Your Research Instructor must create a class research folder and
            assign you before you can upload or submit research.
          </p>
        </section>
      ) : (
        <section className="panel-card research-folder-collection research-folder-surface">
          <div className="research-title-folders research-folder-list">
            {result.data.map((document) => (
              <ResearchFolderRow
                key={document.id}
                title={document.title}
                metadata={
                  <>
                    {label(document.research_stage)} ·{" "}
                    {label(document.submission_status)} ·{" "}
                    {label(document.archive_status)}
                  </>
                }
                detail={
                  document.submitted_at
                    ? `Submitted ${displayDate(document.submitted_at)}`
                    : "Not submitted yet"
                }
                onOpen={() => navigate(`/research/${document.id}`)}
                actions={
                  <span className="row-actions">
                    {source === "live" && !loading && (
                      <button
                        className="icon-button"
                        aria-label="Feedback & activity"
                        title="Feedback & activity"
                        onClick={() => setActivityFor(document)}
                      >
                        <MessageSquareText size={17} aria-hidden="true" />
                      </button>
                    )}
                    {source === "live" &&
                      !loading &&
                      [
                        "draft",
                        "revision_required",
                        "submitted",
                        "under_review",
                      ].includes(document.submission_status) && (
                        <>
                          {["submitted", "under_review"].includes(
                            document.submission_status,
                          ) ? (
                            <button
                              className="icon-button"
                              aria-label="Edit metadata"
                              title="Edit metadata"
                              onClick={() => {
                                setEditDirty(false);
                                setEditing(document);
                              }}
                              disabled={submitting === String(document.id)}
                            >
                              <Pencil size={17} aria-hidden="true" />
                            </button>
                          ) : (
                            <button
                              className="icon-button"
                              aria-label="Edit submission"
                              title="Edit submission"
                              onClick={() => {
                                setEditDirty(false);
                                setEditing(document);
                              }}
                              disabled={submitting === String(document.id)}
                            >
                              <Pencil size={17} aria-hidden="true" />
                            </button>
                          )}

                          {document.submission_status === "draft" && (
                            <button
                              className="icon-button"
                              aria-label="Submit research"
                              title="Submit research"
                              onClick={() => void submit(document)}
                              disabled={submitting === String(document.id)}
                            >
                              <Send size={17} aria-hidden="true" />
                            </button>
                          )}
                        </>
                      )}
                  </span>
                }
              />
            ))}
          </div>
          <Pagination
            meta={result.meta}
            noun="manuscripts"
            onPage={(nextPage) => {
              beginLoad();
              setPage(nextPage);
            }}
          />
        </section>
      )}
      {activityFor && source === "live" && !loading && (
        <Modal
          label={`Feedback and activity for ${activityFor.title}`}
          onClose={() => setActivityFor(null)}
          size="large"
        >
          <ResearchActivity
            researchDocumentId={activityFor.id}
            title={activityFor.title}
            researcherActions
          />
        </Modal>
      )}
      {editing && source === "live" && !loading && (
        <Modal
          label={
            editingMetadataOnly
              ? `Edit metadata for ${editing.title}`
              : `Edit ${editing.title}`
          }
          onClose={() => setEditing(null)}
          dirty={editDirty}
          size="large"
        >
          <ResearcherNewSubmission
            key={editing.id}
            role={role}
            draft={editing}
            embedded
            metadataOnly={editingMetadataOnly}
            onDirtyChange={setEditDirty}
            onCancel={() => setEditing(null)}
            onSaved={(document, submitted) => {
              setNotice(
                submitted
                  ? `"${document.title}" has been submitted.`
                  : editingMetadataOnly
                    ? `Metadata for "${document.title}" has been updated.`
                    : `Draft "${document.title}" has been updated.`,
              );
              setEditing(null);
              refresh();
            }}
          />
        </Modal>
      )}
    </div>
  );
}

type AuthorDraft = {
  author_name: string;
  user_id: string;
  is_corresponding_author: boolean;
};

const MAX_SUBMISSION_FILE_BYTES = 25 * 1024 * 1024;
const submissionFileExtensions = new Set(["pdf"]);
const submissionDocumentTypes: Array<{
  value: DocumentFileResource["document_type"];
  label: string;
}> = [
  { value: "title_proposal", label: "Title proposal" },
  { value: "draft", label: "Draft manuscript" },
  { value: "chapter", label: "Chapter" },
  { value: "attachment", label: "Attachment" },
];

export function ResearcherNewSubmission({
  role,
  draft,
  embedded = false,
  metadataOnly = false,
  onSaved,
  onCancel,
  onDirtyChange,
}: {
  role: Role;
  draft: ResearchDocumentSummaryResource;
  embedded?: boolean;
  metadataOnly?: boolean;
  onSaved?: (
    document: ResearchDocumentSummaryResource,
    submitted: boolean,
  ) => void;
  onCancel?: () => void;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const isRevisionRequired = draft?.submission_status === "revision_required";
  const initialAuthors = draft.authors.length
    ? draft.authors.map((author) => ({
        author_name: author.author_name,
        user_id: author.user_id ?? "",
        is_corresponding_author: author.is_corresponding_author,
      }))
    : [{ author_name: "", user_id: "", is_corresponding_author: false }];
  const [title, setTitle] = useState(draft.title);
  const [abstract, setAbstract] = useState(draft?.abstract ?? "");
  const [keywords, setKeywords] = useState(draft?.keywords ?? "");
  const [publicationYear, setPublicationYear] = useState(
    draft?.publication_year ? String(draft.publication_year) : "",
  );
  const [researchStage, setResearchStage] = useState(
    draft?.research_stage ?? "title_proposal",
  );
  const [institute, setInstitute] = useState(draft?.institute ?? "");
  const [degreeProgram, setDegreeProgram] = useState(
    draft?.degree_program ?? "",
  );
  const [sdgIds, setSdgIds] = useState(
    () => draft.sdgs?.map((sdg) => sdg.id) ?? [],
  );
  const [authors, setAuthors] = useState<AuthorDraft[]>(initialAuthors);
  const [documentType, setDocumentType] = useState<
    DocumentFileResource["document_type"]
  >(isRevisionRequired ? "revised_manuscript" : "title_proposal");
  const [manuscript, setManuscript] = useState<File | null>(null);
  const [createdDraft, setCreatedDraft] =
    useState<ResearchDocumentSummaryResource | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const initialSnapshot = JSON.stringify({
    title: draft?.title ?? "",
    abstract: draft?.abstract ?? "",
    keywords: draft?.keywords ?? "",
    publicationYear: draft?.publication_year
      ? String(draft.publication_year)
      : "",
    researchStage: draft?.research_stage ?? "title_proposal",
    institute: draft?.institute ?? "",
    degreeProgram: draft?.degree_program ?? "",
    sdgIds: draft.sdgs?.map((sdg) => sdg.id) ?? [],
    authors: initialAuthors,
  });
  const currentSnapshot = JSON.stringify({
    title,
    abstract,
    keywords,
    publicationYear,
    researchStage,
    institute,
    degreeProgram,
    sdgIds,
    authors,
  });
  const dirty = manuscript !== null || currentSnapshot !== initialSnapshot;

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function changeAuthor(index: number, patch: Partial<AuthorDraft>) {
    setAuthors((current) =>
      current.map((author, position) =>
        position === index ? { ...author, ...patch } : author,
      ),
    );
  }

  function addAuthor() {
    setAuthors((current) => [
      ...current,
      { author_name: "", user_id: "", is_corresponding_author: false },
    ]);
  }

  function removeAuthor(index: number) {
    setAuthors((current) =>
      current.filter((_, position) => position !== index),
    );
  }

  function resetForm() {
    setTitle("");
    setAbstract("");
    setKeywords("");
    setPublicationYear("");
    setResearchStage("title_proposal");
    setInstitute("");
    setDegreeProgram("");
    setSdgIds([]);
    setAuthors([
      { author_name: "", user_id: "", is_corresponding_author: false },
    ]);
    setDocumentType(
      isRevisionRequired ? "revised_manuscript" : "title_proposal",
    );
    setManuscript(null);
    setCreatedDraft(null);
    if (fileInput.current) fileInput.current.value = "";
  }

  function validateManuscript(file: File | null): string | null {
    if (file === null) return null;
    const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
    if (!submissionFileExtensions.has(extension)) {
      return "The manuscript must be a PDF file.";
    }
    if (file.size > MAX_SUBMISSION_FILE_BYTES) {
      return "The manuscript must not exceed 25 MB.";
    }
    return null;
  }

  async function saveSubmission(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");
    setError("");
    const submitter = (event.nativeEvent as SubmitEvent)
      .submitter as HTMLButtonElement | null;
    const submitAfterSave =
      !metadataOnly && !isRevisionRequired && submitter?.value === "submit";
    if (authors.some((author) => !author.author_name.trim())) {
      setError("Every author must have a name.");
      return;
    }
    const validInstitute = instituteNames.find((name) => name === institute);
    const validProgram = validInstitute
      ? programsByInstitute[validInstitute].includes(degreeProgram)
      : false;
    if (submitAfterSave && (!validInstitute || !validProgram)) {
      setError(
        "Choose a valid institute and program before submitting for review.",
      );
      return;
    }
    const fileError = validateManuscript(manuscript);
    if (fileError) {
      setError(fileError);
      return;
    }
    setSaving(true);
    let saved = draft ?? createdDraft;
    let metadataSaved = false;
    try {
      const input = {
        institute: validInstitute ?? null,
        degree_program: validProgram ? degreeProgram : null,
        title: title.trim(),
        abstract: abstract.trim() || null,
        keywords: keywords.trim() || null,
        publication_year: publicationYear ? Number(publicationYear) : null,
        sdg_ids: sdgIds,
        research_stage: researchStage as
          "title_proposal" | "ongoing" | "completed",
        ...(!metadataOnly
          ? {
              authors: authors.map((author) => ({
                author_name: author.author_name.trim(),
                user_id: author.user_id.trim() || null,
                is_corresponding_author: author.is_corresponding_author,
              })),
            }
          : {}),
      };
      if (!saved) throw new Error("An assigned research folder is required.");
      saved = await updateResearchDraft(saved.id, input);
      metadataSaved = true;
      setCreatedDraft(saved);

      if (manuscript) {
        await uploadResearchFile(saved.id, manuscript, documentType);
        setManuscript(null);
        if (fileInput.current) fileInput.current.value = "";
      }
      if (submitAfterSave) {
        saved = await submitResearchDocument(saved.id);
      }

      setNotice(
        submitAfterSave
          ? `"${saved.title}" has been submitted for review.`
          : draft
            ? `${isRevisionRequired ? "Revision" : "Draft"} "${saved.title}" updated.`
            : `Draft "${saved.title}" created.`,
      );
      onSaved?.(saved, submitAfterSave);
      if (!draft) resetForm();
    } catch (requestError) {
      if (metadataSaved && saved) {
        setNotice(
          `Draft "${saved.title}" was saved. You can retry the remaining action.`,
        );
      }
      setError(
        friendlyError(
          requestError,
          metadataSaved
            ? "The draft was saved, but the file upload or submission could not be completed"
            : "The draft could not be saved",
        ),
      );
    } finally {
      setSaving(false);
    }
  }

  function cancelEditing() {
    resetForm();
    setConfirmCancel(false);
    onCancel?.();
  }

  return (
    <div
      className={
        embedded
          ? "submission-editor-embedded admin-sidebar-page"
          : "workspace-content admin-sidebar-page"
      }
    >
      {embedded ? (
        <header className="workspace-header">
          <div>
            <p className="eyebrow">
              {metadataOnly ? "Researcher / Metadata" : "Researcher / Draft"}
            </p>

            <h2>
              {metadataOnly
                ? "Edit metadata"
                : draft
                  ? "Edit submission"
                  : "New submission"}
            </h2>

            <p>
              {metadataOnly
                ? "Update the research details associated with this manuscript."
                : draft
                  ? isRevisionRequired
                    ? "Update metadata, authors, and revised manuscript files before resubmitting the requested revision."
                    : "Update metadata, authors, and manuscript files before submission."
                  : "Create a research draft, add its authors, and optionally attach a manuscript."}
            </p>
          </div>
        </header>
      ) : (
        <RolePageHeader
          role={role}
          title="New submission"
          description="Create a research draft, attach a manuscript, or submit it for review."
        />
      )}
      <section className="panel-card admin-provision-card">
        <form
          onSubmit={saveSubmission}
          className={`admin-inline-form submission-form ${
            metadataOnly ? "metadata-edit-form" : ""
          }`}
          aria-label="Research submission"
        >
          <div className="metadata-primary-row">
            <label className="submission-title-field">
              Title
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                required
                maxLength={500}
              />
            </label>
            {metadataOnly && (
              <label className="metadata-year-field">
                Publication year
                <select
                  value={publicationYear}
                  onChange={(event) => setPublicationYear(event.target.value)}
                >
                  <option value="">Select year</option>
                  {Array.from(
                    { length: new Date().getFullYear() - 1900 },
                    (_, index) => new Date().getFullYear() - index,
                  ).map((year) => (
                    <option key={year} value={year}>
                      {year}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          <label className="submission-abstract-field">
            Abstract
            <textarea
              value={abstract}
              onChange={(event) => setAbstract(event.target.value)}
              rows={5}
              maxLength={50000}
            />
          </label>

          <label className="submission-keywords-field">
            Keywords
            <input
              value={keywords}
              onChange={(event) => setKeywords(event.target.value)}
              maxLength={5000}
              placeholder="Comma separated"
            />
          </label>

          <div className="score-grid submission-metadata-fields">
            {!metadataOnly && (
              <label>
                Publication year
                <PublicationYearInput
                  value={publicationYear}
                  onChange={(event) => setPublicationYear(event.target.value)}
                />
              </label>
            )}

            {metadataOnly ? (
              <>
                <label>
                  Institute
                  <select
                    value={institute}
                    onChange={(event) => {
                      setInstitute(event.target.value);
                      setDegreeProgram("");
                    }}
                  >
                    <option value="">Select institute</option>
                    {instituteNames.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Program
                  <select
                    value={degreeProgram}
                    disabled={!institute}
                    onChange={(event) => setDegreeProgram(event.target.value)}
                  >
                    <option value="">
                      {institute ? "Select program" : "Select institute first"}
                    </option>

                    {(
                      programsByInstitute[
                        institute as keyof typeof programsByInstitute
                      ] ?? []
                    ).map((program) => (
                      <option key={program} value={program}>
                        {program}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            ) : (
              <>
                <label>
                  Institute
                  <input
                    list="submission-institutes"
                    value={institute}
                    placeholder="Search institutes"
                    onChange={(event) => {
                      setInstitute(event.target.value);
                      setDegreeProgram("");
                    }}
                  />
                  <datalist id="submission-institutes">
                    {instituteNames.map((name) => (
                      <option key={name} value={name} />
                    ))}
                  </datalist>
                </label>

                <label>
                  Program
                  <input
                    list="submission-programs"
                    value={degreeProgram}
                    placeholder={
                      institute
                        ? "Search programs"
                        : "Choose an institute first"
                    }
                    disabled={
                      !instituteNames.includes(
                        institute as (typeof instituteNames)[number],
                      )
                    }
                    onChange={(event) => setDegreeProgram(event.target.value)}
                  />
                  <datalist id="submission-programs">
                    {(
                      programsByInstitute[
                        institute as keyof typeof programsByInstitute
                      ] ?? []
                    ).map((program) => (
                      <option key={program} value={program} />
                    ))}
                  </datalist>
                </label>
              </>
            )}

            <label>
              Research stage
              <select
                value={researchStage}
                onChange={(event) =>
                  setResearchStage(
                    event.target
                      .value as ResearchDocumentSummaryResource["research_stage"],
                  )
                }
              >
                {researchStages.map((stage) => (
                  <option key={stage} value={stage}>
                    {label(stage)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {metadataOnly ? (
            <div className="metadata-sdg">
              <SdgSelector selectedIds={sdgIds} onChange={setSdgIds} />
            </div>
          ) : (
            <SdgSelector selectedIds={sdgIds} onChange={setSdgIds} />
          )}

          {!metadataOnly && (
            <fieldset className="author-editor submission-authors">
              <legend>Authors</legend>
              {authors.map((author, index) => (
                <div className="author-row" key={index}>
                  <label>
                    Author name
                    <input
                      value={author.author_name}
                      onChange={(event) =>
                        changeAuthor(index, { author_name: event.target.value })
                      }
                      maxLength={255}
                    />
                  </label>
                  {authors.length > 1 && (
                    <Button
                      variant="secondary"
                      onClick={() => removeAuthor(index)}
                    >
                      Remove
                    </Button>
                  )}
                </div>
              ))}
              <Button variant="secondary" onClick={addAuthor}>
                Add author
              </Button>
            </fieldset>
          )}
          {!metadataOnly && (
            <fieldset className="author-editor submission-file">
              <legend>Manuscript file (optional)</legend>
              <div className="score-grid">
                <label>
                  Document type
                  <select
                    value={documentType}
                    onChange={(event) =>
                      setDocumentType(
                        event.target
                          .value as DocumentFileResource["document_type"],
                      )
                    }
                  >
                    {(isRevisionRequired
                      ? [
                          {
                            value: "revised_manuscript",
                            label: "Revised manuscript",
                          },
                          ...submissionDocumentTypes,
                        ]
                      : submissionDocumentTypes
                    ).map((type) => (
                      <option key={type.value} value={type.value}>
                        {type.label}
                      </option>
                    ))}
                  </select>
                </label>
                <ManuscriptFilePicker
                  label="PDF (maximum 25 MB)"
                  help="PDF only, maximum 25 MB"
                  inputRef={fileInput}
                  accept=".pdf,application/pdf"
                  file={manuscript}
                  onChange={(event) =>
                    setManuscript(event.target.files?.[0] ?? null)
                  }
                />
              </div>
            </fieldset>
          )}

          <div className="modal-actions submission-actions">
            <Button
              type="button"
              variant="secondary"
              onClick={() =>
                dirty
                  ? setConfirmCancel(true)
                  : onCancel
                    ? onCancel()
                    : resetForm()
              }
              disabled={saving}
            >
              {onCancel ? "Cancel" : "Reset"}
            </Button>
            <Button type="submit" value="draft" disabled={saving}>
              {saving
                ? "Saving…"
                : metadataOnly
                  ? "Save metadata"
                  : isRevisionRequired
                    ? "Save changes"
                    : draft
                      ? "Update draft"
                      : "Save draft"}
            </Button>
            {!metadataOnly && !isRevisionRequired && (
              <Button type="submit" value="submit" disabled={saving}>
                {saving ? "Working…" : "Save and submit"}
              </Button>
            )}
          </div>
        </form>
        {notice && (
          <p role="status" className="admin-success">
            {notice}
          </p>
        )}
        {error && (
          <p role="alert" className="admin-error">
            {error}
          </p>
        )}
      </section>
      {confirmCancel && (
        <ConfirmDialog
          title="Discard submission changes"
          message="Your unsaved metadata, author, and file selections will be discarded."
          confirmLabel="Discard changes"
          onConfirm={cancelEditing}
          onCancel={() => setConfirmCancel(false)}
        />
      )}
    </div>
  );
}

const MAX_SIMILARITY_QUERY_LENGTH = 200;
const MAX_CONTENT_UPLOAD_BYTES = 30 * 1024 * 1024;
const CONTENT_UPLOAD_ACCEPT = ".pdf,application/pdf";

/**
 * Pre-submission duplicate check.
 *
 * The comparison is driven by the title or keywords typed into the search bar,
 * not by an already-created research record, so a proposed title can be
 * validated before any submission exists.
 */
function ResearcherSimilarityCheck({
  role,
  initialMode = "title",
}: {
  role: Role;
  initialMode?: "title" | "content";
}) {
  const mode = initialMode;
  const [draft, setDraft] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const folderInput = useRef<HTMLInputElement>(null);
  const [fileError, setFileError] = useState("");
  const [checkProgress, setCheckProgress] = useState(0);
  const [submitted, setSubmitted] = useState("");
  const [selectedExtractedFile, setSelectedExtractedFile] = useState<
    number | null
  >(null);
  const [openFileDetails, setOpenFileDetails] = useState<number | null>(null);
  const [state, setState] = useState<
    | { status: "idle" }
    | { status: "checking" }
    | {
        status: "ready";
        matches: ResearchRecord[];
        fileName: string;
        diagnostics: Awaited<
          ReturnType<typeof checkContentUploadSimilarity>
        >["diagnostics"];
        extractedText: string;
        comparison: Awaited<
          ReturnType<typeof checkContentUploadSimilarity>
        >["comparison"];
        candidateSelections: Awaited<
          ReturnType<typeof checkContentUploadSimilarity>
        >["candidateSelections"];
        comparisonAvailability: Awaited<
          ReturnType<typeof checkContentUploadSimilarity>
        >["comparisonAvailability"];
      }
    | { status: "error"; message: string }
  >({ status: "idle" });
  const [metadataResearchId, setMetadataResearchId] = useState<
    string | number | null
  >(null);
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const [comparisonState, setComparisonState] = useState<
    | { status: "idle" }
    | { status: "loading"; candidateId: string }
    | { status: "ready"; result: ContentComparisonSelectionResult }
    | { status: "error"; candidateId: string; message: string; retryable: boolean }
  >({ status: "idle" });
  const [activePassage, setActivePassage] = useState(0);
  const comparisonCache = useRef(
    new Map<string, ContentComparisonSelectionResult>(),
  );
  const comparisonRequest = useRef<AbortController | null>(null);
  const comparisonRequestId = useRef(0);
  const selectedComparisonCandidate = useRef<string | null>(null);
  const sourcePanel = useRef<HTMLDivElement>(null);
  const candidatePanel = useRef<HTMLDivElement>(null);

  const trimmed = draft.trim();

  useEffect(() => {
    if (state.status !== "checking") return;
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      setCheckProgress(processingProgress(Date.now() - startedAt));
    }, 1_000);
    return () => window.clearInterval(timer);
  }, [state.status]);
  useEffect(() => () => {
    comparisonRequest.current?.abort();
    comparisonCache.current.clear();
  }, []);
  const tooShort = trimmed.length > 0 && trimmed.length < 2;
  const canCheck =
    state.status !== "checking" &&
    (mode === "title"
      ? trimmed.length >= 2 && trimmed.length <= MAX_SIMILARITY_QUERY_LENGTH
      : files.length > 0 && fileError === "");

  function runCheck() {
    if (!canCheck) return;
    setSelectedExtractedFile(null);
    setOpenFileDetails(null);
    comparisonRequest.current?.abort();
    comparisonRequestId.current += 1;
    selectedComparisonCandidate.current = null;
    const previousComparison = state.status === "ready" ? state.comparison?.id : null;
    comparisonCache.current.clear();
    setSelectedMatchId(null);
    setComparisonState({ status: "idle" });
    setActivePassage(0);
    setSubmitted(mode === "title" ? trimmed : (file?.name ?? "manuscript"));
    setCheckProgress(processingProgress(0));
    setState({ status: "checking" });
    const request =
      mode === "title"
        ? checkTitleQuerySimilarity(trimmed)
        : checkContentUploadSimilarity(files);
    void request
      .then((result) => {
        if (mode === "title") {
          setState({
                status: "ready",
                matches: result as ResearchRecord[],
                fileName: "",
                diagnostics: [],
                extractedText: "",
                comparison: null,
                candidateSelections: {},
                comparisonAvailability: {},
          });
          return;
        }
        const upload = result as Awaited<
          ReturnType<typeof checkContentUploadSimilarity>
        >;
        setState({
                status: "ready",
                matches: upload.matches,
                fileName: upload.fileName,
                diagnostics: upload.diagnostics,
                extractedText: upload.extractedText,
                comparison: upload.comparison,
                candidateSelections: upload.candidateSelections,
                comparisonAvailability: upload.comparisonAvailability,
        });
        if (previousComparison && previousComparison !== upload.comparison?.id)
          void clearContentComparison(previousComparison).catch(() => undefined);
        const defaultId = upload.comparison?.defaultCandidateId;
        if (defaultId) void loadComparison(defaultId, upload);
      })
      .catch((requestError: unknown) =>
        setState({
          status: "error",
          message: similarityQueryError(requestError, mode),
        }),
      );
  }

  function loadComparison(
    candidateId: string,
    upload?: Awaited<ReturnType<typeof checkContentUploadSimilarity>>,
  ) {
    // Invalidate before *every* branch, including cache hits and unavailable
    // selections: a fetch implementation may resolve after abort.
    comparisonRequest.current?.abort();
    const requestId = ++comparisonRequestId.current;
    selectedComparisonCandidate.current = candidateId;
    const comparison = upload?.comparison;
    const selection = upload?.candidateSelections[candidateId];
    const currentComparison =
      comparison ??
      (state.status === "ready" && "comparison" in state
        ? state.comparison
        : null);
    const currentSelections =
      upload?.candidateSelections ??
      (state.status === "ready" && "candidateSelections" in state
        ? state.candidateSelections
        : {});
    const currentSelection = selection ?? currentSelections[candidateId];
    setSelectedMatchId(candidateId);
    setActivePassage(0);
    const cached = comparisonCache.current.get(candidateId);
    if (cached) {
      setComparisonState({ status: "ready", result: cached });
      return;
    }
    if (!currentComparison || !currentSelection) {
      setComparisonState({
        status: "error",
        candidateId,
        message: "A text comparison is not available for this archived study.",
        retryable: false,
      });
      return;
    }
    const controller = new AbortController();
    comparisonRequest.current = controller;
    const correlation = crypto.randomUUID();
    setComparisonState({ status: "loading", candidateId });
    void selectContentComparison(
      currentComparison.id,
      candidateId,
      currentSelection.token,
      correlation,
      globalThis.fetch,
      controller.signal,
    )
      .then((result) => {
        if (controller.signal.aborted || result.selectionCorrelation !== correlation
          || requestId !== comparisonRequestId.current
          || selectedComparisonCandidate.current !== candidateId)
          return;
        comparisonCache.current.set(candidateId, result);
        setComparisonState({ status: "ready", result });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || requestId !== comparisonRequestId.current
          || selectedComparisonCandidate.current !== candidateId) return;
        setComparisonState({
          status: "error",
          candidateId,
          message: comparisonSelectionError(error),
          retryable: !(
            error instanceof ApiError &&
            error.code === "CONTENT_COMPARISON_UNAVAILABLE"
          ),
        });
      });
  }

  useEffect(() => {
    if (comparisonState.status !== "ready") return;
    const passage = comparisonState.result.passages[activePassage];
    if (!passage) return;
    const sourceMark = sourcePanel.current?.querySelector<HTMLElement>(
      `[data-passage="source-${activePassage}"]`,
    );
    const candidateMark = candidatePanel.current?.querySelector<HTMLElement>(
      `[data-passage="candidate-${activePassage}"]`,
    );
    sourceMark?.scrollIntoView?.({ block: "center" });
    candidateMark?.scrollIntoView?.({ block: "center" });
  }, [activePassage, comparisonState]);

  const scored =
    state.status === "ready"
      ? state.matches.filter((match) => {
          const percentage =
            mode === "title"
              ? match.titleSimilarityPercentage
              : match.contentSimilarityPercentage;
          return percentage === null || Number(percentage) > 0;
        })
      : [];
  const reviewRequired = scored.filter(
    (match) => match.adviserReviewRequired === true,
  );
  const hasLowResult = scored.some((match) => match.classification === "low");

  return (
    <div className="workspace-content admin-sidebar-page similarity-check-page">
      <RolePageHeader
        role={role}
        title={mode === "title" ? "Title checker" : "Content checker"}
        description={
          mode === "title"
            ? "Compare a proposed title or keywords only with archived research titles."
            : "Upload a manuscript to compare its extracted text with archived research."
        }
      />

      <section className="panel-card admin-provision-card similarity-query-panel">
        <form
          className="similarity-query-form"
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            runCheck();
          }}
        >
          {mode === "title" ? (
            <label className="full-field" htmlFor="similarity-query">
              Research title or keywords
              <input
                id="similarity-query"
                type="search"
                value={draft}
                maxLength={MAX_SIMILARITY_QUERY_LENGTH}
                placeholder="Enter your proposed research title..."
                onChange={(event) => {
                  setDraft(event.target.value);
                  const input = event.currentTarget;
                  window.requestAnimationFrame(() => {
                    const end = input.value.length;
                    input.setSelectionRange(end, end);
                  });
                }}
              />
            </label>
          ) : (
            <>
              <ManuscriptFilePicker
                label="Manuscript file"
                help="Choose one PDF, or select a folder containing PDF parts"
                accept={CONTENT_UPLOAD_ACCEPT}
                file={file}
                disabled={state.status === "checking"}
                onChooseFolder={() => {
                  const input = folderInput.current;
                  if (!input) return;
                  Object.assign(input, {
                    webkitdirectory: true,
                    directory: true,
                  });
                  input.click();
                }}
                onDropFiles={(selected) => {
                  setState({ status: "idle" });
                  setSubmitted("");
                  const actualFiles = selected.filter(
                    (item) =>
                      item.name !== "" || item.type !== "" || item.size > 0,
                  );
                  if (
                    actualFiles.some(
                      (item) =>
                        !item.name.toLowerCase().endsWith(".pdf") &&
                        item.type.toLowerCase() !== "application/pdf",
                    )
                  ) {
                    setFile(null);
                    setFiles([]);
                    setFileError(
                      "Folder uploads are accepted only when every file is a PDF.",
                    );
                    return;
                  }
                  selected = actualFiles;
                  if (!selected.length) {
                    setFile(null);
                    setFiles([]);
                    setFileError(
                      "No PDF files were found. Use Select PDF folder if your browser cannot read a dropped folder.",
                    );
                    return;
                  }
                  if (selected.length > 20) {
                    setFile(null);
                    setFiles([]);
                    setFileError("Choose no more than 20 PDF files.");
                    return;
                  }
                  if (
                    selected.some(
                      (item) => item.size > MAX_CONTENT_UPLOAD_BYTES,
                    )
                  ) {
                    setFile(null);
                    setFiles([]);
                    setFileError("Each PDF must be no larger than 30 MiB.");
                    return;
                  }
                  if (
                    selected.reduce((total, item) => total + item.size, 0) >
                    100 * 1024 * 1024
                  ) {
                    setFile(null);
                    setFiles([]);
                    setFileError(
                      "The selected PDFs may not exceed 100 MiB together.",
                    );
                    return;
                  }
                  setFile(selected.length === 1 ? selected[0] : null);
                  setFiles(selected);
                  setFileError("");
                }}
                onChange={(event) => {
                  const selected = event.target.files?.[0] ?? null;
                  setState({ status: "idle" });
                  setSubmitted("");
                  if (!selected) {
                    setFile(null);
                    setFiles([]);
                    setFileError("");
                    return;
                  }
                  const extension = selected.name
                    .split(".")
                    .pop()
                    ?.toLowerCase();
                  if (extension !== "pdf") {
                    setFile(null);
                    setFiles([]);
                    setFileError("Choose one PDF file.");
                    return;
                  }
                  if (selected.size > MAX_CONTENT_UPLOAD_BYTES) {
                    setFile(null);
                    setFiles([]);
                    setFileError("Choose a file no larger than 30 MiB.");
                    return;
                  }
                  setFile(selected);
                  setFiles([selected]);
                  setFileError("");
                }}
              />
              <input
                ref={folderInput}
                className="manuscript-folder-input"
                aria-label="Manuscript folder"
                type="file"
                accept="application/pdf,.pdf"
                multiple
                {...({
                  webkitdirectory: "",
                  directory: "",
                } as React.InputHTMLAttributes<HTMLInputElement>)}
                disabled={state.status === "checking"}
                onChange={(event) => {
                  const selected = Array.from(event.target.files ?? []);
                  setState({ status: "idle" });
                  setSubmitted("");
                  if (!selected.length) return;
                  if (selected.length > 20) {
                    setFile(null);
                    setFiles([]);
                    setFileError("Choose no more than 20 PDF files.");
                    return;
                  }
                  if (
                    selected.some(
                      (item) => !item.name.toLowerCase().endsWith(".pdf"),
                    )
                  ) {
                    setFile(null);
                    setFiles([]);
                    setFileError("Folder uploads may contain PDF files only.");
                    return;
                  }
                  if (
                    selected.some(
                      (item) => item.size > MAX_CONTENT_UPLOAD_BYTES,
                    )
                  ) {
                    setFile(null);
                    setFiles([]);
                    setFileError("Each PDF must be no larger than 30 MiB.");
                    return;
                  }
                  if (
                    selected.reduce((total, item) => total + item.size, 0) >
                    100 * 1024 * 1024
                  ) {
                    setFile(null);
                    setFiles([]);
                    setFileError(
                      "The selected PDFs may not exceed 100 MiB together.",
                    );
                    return;
                  }
                  setFile(null);
                  setFiles(selected);
                  setFileError("");
                }}
              />
              {files.length > 0 && !file && (
                <p className="content-folder-summary">
                  {files.length} PDF {files.length === 1 ? "file" : "files"}{" "}
                  selected
                </p>
              )}
              <div className="content-upload-guidance" id="content-upload-help">
                <p>
                  Scanned or image-only PDFs are not supported because this
                  checker can only read selectable text.
                </p>
                <p>
                  Your raw upload is not retained. Extracted text is retained
                  encrypted only while this signed-in review remains active.
                </p>
              </div>
              {fileError && (
                <p className="admin-error" role="alert">
                  {fileError}
                </p>
              )}
            </>
          )}
          <div className="similarity-query-actions">
            {mode === "title" && (
              <span className="similarity-query-count">
                {trimmed.length}/{MAX_SIMILARITY_QUERY_LENGTH}
              </span>
            )}
            <Button type="submit" disabled={!canCheck}>
              {state.status === "checking"
                ? "Checking"
                : mode === "title"
                  ? "Check Title"
                  : "Check content"}
            </Button>
          </div>
          {mode === "title" && (
            <p className="similarity-query-note">
              <span aria-hidden="true">i</span>
              Compares research titles only. Full manuscript checking is
              available in Content Checker.
            </p>
          )}
        </form>
        {mode === "title" && tooShort && (
          <p className="admin-empty">Enter at least two characters to check.</p>
        )}
      </section>

      {state.status === "checking" ? (
        <div className="content-check-loading-backdrop">
          <section
            className={`content-check-loading${mode === "content" ? " content-check-loading-manuscript" : ""}`}
            role="status"
            aria-live="polite"
            aria-busy="true"
          >
            <div className="content-check-loading-copy">
              {mode === "content" && (
                <span className="content-check-loading-icon" aria-hidden="true">
                  <FileText />
                </span>
              )}
              <div>
                <span>
                  {mode === "title"
                    ? "Title similarity check"
                    : "Content similarity check"}
                </span>
                <h2>
                  {mode === "title"
                    ? "Checking your proposed title"
                    : "Processing your manuscript"}
                </h2>
              </div>
            </div>
            <p>
              {mode === "title"
                ? "Comparing the title with archived research titles. This may take a moment."
                : "Extracting text and comparing it with archived research. This may take a moment."}
            </p>
            <div
              className="content-check-loading-track"
              role="progressbar"
              aria-label={`${mode === "title" ? "Title" : "Content"} similarity progress`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={checkProgress}
            >
              <i style={{ width: `${checkProgress}%` }} />
            </div>
            <div className="content-check-loading-meta">
              <div>
                {mode === "content" && (
                  <i
                    className="content-check-loading-spinner"
                    aria-hidden="true"
                  />
                )}
                <p>
                  {mode === "title"
                    ? "Ranking matching research titles"
                    : "Extracting and comparing files"}
                </p>
              </div>
              <strong>{checkProgress}%</strong>
            </div>
          </section>
        </div>
      ) : state.status === "error" ? (
        <InlineError message={state.message} retry={runCheck} />
      ) : state.status === "ready" ? (
        <div className={mode === "content" ? "content-check-results-grid" : ""}>
          <section className="panel-card admin-data-card content-check-ranking">
            <div className="admin-card-heading">
              <div>
                <h2>
                  {mode === "title"
                    ? `Title results for “${submitted}”`
                    : "Top Repository Matches"}
                </h2>
                <p>
                  {mode === "content" && scored.length > 0
                    ? `Ranked content similarity results for “${submitted}”.`
                    : scored.length === 0
                      ? mode === "title"
                        ? "No archived study shares any terms with these keywords."
                        : `No archived study shares extracted terms with “${submitted}”.`
                      : reviewRequired.length > 0
                        ? `${reviewRequired.length} archived ${reviewRequired.length === 1 ? "study requires" : "studies require"} adviser review. Discuss these results with your adviser before proceeding.`
                        : "No archived study requires adviser review."}
                </p>
              </div>
              {reviewRequired.length > 0 && (
                <span className="pending-invite-count">
                  {reviewRequired.length} require review
                </span>
              )}
              {mode === "content" && scored.length > 0 && (
                <span className="checker-result-total">
                  {scored.length} results
                </span>
              )}
            </div>
            {scored.length > 0 && (
              <>
                <div
                  className="checker-legend"
                  aria-label="Similarity classification legend"
                >
                  <span>
                    <strong>Low</strong> Below 40%
                  </span>
                  <span>
                    <strong>Moderate</strong> 40% to 69.99%
                  </span>
                  <span>
                    <strong>High</strong> 70% and above
                  </span>
                </div>
                <ol
                  className={`checker-match-list${scored.length > 6 ? " is-scrollable" : ""}`}
                  aria-label="Archived studies ranked by similarity"
                >
                  {scored.map((match, index) => {
                    const comparisonAvailable =
                      mode !== "content" ||
                      (state.status === "ready" &&
                        "comparisonAvailability" in state &&
                        state.comparisonAvailability[String(match.id)]?.available === true);
                    const overall = formatSimilarityPercentage(
                      mode === "title"
                        ? match.titleSimilarityPercentage
                        : match.contentSimilarityPercentage,
                    );
                    const classification = classificationLabel(
                      match.classification,
                    );
                    const content = formatSimilarityPercentage(
                      match.contentSimilarityPercentage,
                    );
                    const contentUnavailable =
                      match.scoreStatus === "content_unavailable" || !content;
                    return (
                      <li
                        key={match.id}
                        className={
                          mode === "content" && selectedMatchId === String(match.id)
                            ? "is-selected"
                            : undefined
                        }
                      >
                        {mode === "content" && (
                          <button
                            type="button"
                            className="checker-match-select"
                            aria-label={`Compare with ${match.title}`}
                            aria-pressed={selectedMatchId === String(match.id)}
                            disabled={!comparisonAvailable}
                            title={comparisonAvailable ? undefined : "Text comparison evidence is unavailable for this ranked result."}
                            onClick={() => loadComparison(String(match.id))}
                          />
                        )}
                        <span
                          className="checker-match-rank"
                          aria-label={`Rank ${index + 1}`}
                        >
                          {String(index + 1).padStart(2, "0")}
                        </span>
                        <div className="checker-match-copy">
                          <h3>{match.title}</h3>
                          <div className="checker-match-details">
                            <span>
                              Study ID <strong>{match.id}</strong>
                            </span>
                            <span>
                              Year <strong>{match.year}</strong>
                            </span>
                            <span>
                              Classification{" "}
                              <strong
                                className={
                                  match.classification
                                    ? `checker-classification-${match.classification}`
                                    : undefined
                                }
                              >
                                {classification ?? "Unavailable"}
                              </strong>
                            </span>
                          </div>
                          {match.adviserReviewRequired && (
                            <p>
                              This result has been flagged for adviser review.
                              The system does not automatically reject the
                              research.
                            </p>
                          )}
                          {match.titleMatchAlert && (
                            <p>Near-exact title match alert</p>
                          )}
                          {mode === "content" && contentUnavailable && (
                            <p>Content similarity unavailable</p>
                          )}
                        </div>
                        <div
                          className={`checker-match-score${match.classification ? ` is-${match.classification}` : ""}`}
                        >
                          <span>
                            {mode === "title" ? "Title" : "Content"} similarity
                          </span>
                          <strong>{overall ?? "Unavailable"}</strong>
                        </div>
                        <button
                          className="icon-button checker-match-action"
                          aria-label={`Open metadata for ${match.title}`}
                          title="Open metadata"
                          onClick={(event) => {
                            event.stopPropagation();
                            setMetadataResearchId(match.id);
                          }}
                        >
                          <ExternalLink size={17} aria-hidden="true" />
                        </button>
                      </li>
                    );
                  })}
                </ol>
                {hasLowResult && (
                  <p className="admin-empty">
                    <strong>Note:</strong> The system detected low similarity
                    based on the configured comparison method. Low similarity
                    does not prove originality.
                  </p>
                )}
              </>
            )}
          </section>
          {mode === "content" && (
            <section
              className="panel-card content-check-extraction"
              aria-labelledby="content-extraction-title"
            >
              <div className="content-check-extraction-heading">
                <span aria-hidden="true">PDF</span>
                <div>
                  <h2 id="content-extraction-title">Files processed</h2>
                  <p>{state.fileName}</p>
                </div>
              </div>
              <ul className="content-check-file-results">
                {state.diagnostics.map((diagnostic) => {
                  const selectedFile = files[diagnostic.index];
                  return (
                    <li
                      key={`${diagnostic.index}-${selectedFile?.name ?? "file"}`}
                    >
                      <details open={openFileDetails === diagnostic.index}>
                        <summary
                          onClick={(event) => {
                            event.preventDefault();
                            setOpenFileDetails((current) =>
                              current === diagnostic.index
                                ? null
                                : diagnostic.index,
                            );
                          }}
                        >
                          <button
                            type="button"
                            className="content-check-file-select"
                            disabled={!diagnostic.extractedText}
                            aria-pressed={
                              selectedExtractedFile === diagnostic.index
                            }
                            onClick={(event) => {
                              event.preventDefault();
                              event.stopPropagation();
                              setSelectedExtractedFile(diagnostic.index);
                            }}
                          >
                            {selectedFile?.name ??
                              `File ${diagnostic.index + 1}`}
                          </button>
                          <strong>
                            {diagnosticLabel(
                              diagnostic.status,
                              diagnostic.kind,
                            )}
                          </strong>
                        </summary>
                        <dl>
                          <div>
                            <dt>Extraction</dt>
                            <dd>
                              {diagnostic.extractionSuccess
                                ? "Successful"
                                : "Failed"}
                            </dd>
                          </div>
                          <div>
                            <dt>Text length</dt>
                            <dd>
                              {diagnostic.textLength.toLocaleString()}{" "}
                              characters
                            </dd>
                          </div>
                          <div>
                            <dt>Chapters</dt>
                            <dd>
                              {diagnostic.detectedChapters.length
                                ? diagnostic.detectedChapters.join(", ")
                                : "None detected"}
                            </dd>
                          </div>
                          <div>
                            <dt>Similarity eligibility</dt>
                            <dd>
                              {diagnostic.eligible ? "Included" : "Excluded"}
                            </dd>
                          </div>
                          {diagnostic.reason && (
                            <div>
                              <dt>Reason</dt>
                              <dd>{label(diagnostic.reason)}</dd>
                            </div>
                          )}
                        </dl>
                      </details>
                    </li>
                  );
                })}
              </ul>
              <p className="content-check-extraction-note">
                Eligible manuscript files are assembled once in chapter order
                before the overall repository comparison.
              </p>
            </section>
          )}
          {mode === "content" && scored.length > 0 && (
            <SimilarityComparison
              state={comparisonState}
              activePassage={activePassage}
              sourcePanel={sourcePanel}
              candidatePanel={candidatePanel}
              onPrevious={() => setActivePassage((value) => Math.max(0, value - 1))}
              onNext={() =>
                setActivePassage((value) =>
                  comparisonState.status === "ready"
                    ? Math.min(comparisonState.result.passages.length - 1, value + 1)
                    : value,
                )
              }
              onRetry={() => selectedMatchId && loadComparison(selectedMatchId)}
            />
          )}
        </div>
      ) : null}
      {metadataResearchId !== null && (
        <PublicResearchMetadataDialog
          researchDocumentId={metadataResearchId}
          onClose={() => setMetadataResearchId(null)}
        />
      )}
    </div>
  );
}

function SimilarityComparison({
  state,
  activePassage,
  sourcePanel,
  candidatePanel,
  onPrevious,
  onNext,
  onRetry,
}: {
  state:
    | { status: "idle" }
    | { status: "loading"; candidateId: string }
    | { status: "ready"; result: ContentComparisonSelectionResult }
    | { status: "error"; candidateId: string; message: string; retryable: boolean };
  activePassage: number;
  sourcePanel: React.RefObject<HTMLDivElement | null>;
  candidatePanel: React.RefObject<HTMLDivElement | null>;
  onPrevious: () => void;
  onNext: () => void;
  onRetry: () => void;
}) {
  const result = state.status === "ready" ? state.result : null;
  const selected = result?.selectedCandidate;
  const passages = result?.passages ?? [];
  const classification = classificationLabel(selected?.classification ?? null);

  return (
    <section
      className="panel-card content-check-comparison"
      aria-labelledby="similarity-comparison-title"
    >
      <div className="content-check-comparison-header">
        <div>
          <h2 id="similarity-comparison-title">Similarity Comparison</h2>
          <p>Compare detected passages with the selected repository manuscript.</p>
        </div>
        {selected && (
          <div className="content-check-comparison-controls">
            <button type="button" onClick={onPrevious} disabled={activePassage <= 0}>
              Previous Match
            </button>
            <strong aria-live="polite">
              Match {passages.length ? activePassage + 1 : 0} of {passages.length}
            </strong>
            <button
              type="button"
              onClick={onNext}
              disabled={!passages.length || activePassage >= passages.length - 1}
            >
              Next Match
            </button>
          </div>
        )}
      </div>
      {selected && (
        <dl className="content-check-selected-study">
          <div><dt>Selected manuscript</dt><dd>{selected.title ?? "Untitled study"}</dd></div>
          <div><dt>Study ID</dt><dd>{selected.id}</dd></div>
          <div><dt>Year</dt><dd>{selected.publicationYear ?? "Unavailable"}</dd></div>
          <div><dt>Classification</dt><dd>{classification ?? "Unavailable"}</dd></div>
          <div><dt>Content similarity</dt><dd>{formatSimilarityPercentage(selected.overallSimilarityPercentage) ?? "Unavailable"}</dd></div>
        </dl>
      )}
      <div className="content-check-comparison-legend" aria-label="Passage highlight legend">
        <span><i className="comparison-highlight--exact" /> Exact text match</span>
        <span><i className="comparison-highlight--partial" /> Partial wording match</span>
      </div>
      {state.status === "loading" ? (
        <p className="admin-empty" role="status">Loading the selected repository manuscript...</p>
      ) : state.status === "error" ? (
        <div className="admin-error" role="alert">
          <p>{state.message}</p>
          {state.retryable && <Button type="button" onClick={onRetry}>Retry comparison</Button>}
        </div>
      ) : result ? (
        <>
          <div className="content-check-comparison-panels">
            <ComparisonTextPanel
              title="Uploaded Manuscript (Your File)"
              text={result.sourceText}
              passages={passages}
              side="source"
              activePassage={activePassage}
              panelRef={sourcePanel}
            />
            <ComparisonTextPanel
              title="Repository Manuscript (Matched File)"
              subtitle={selected?.title ?? undefined}
              text={result.candidateText}
              passages={passages}
              side="candidate"
              activePassage={activePassage}
              panelRef={candidatePanel}
            />
          </div>
          {!passages.length && (
            <p className="admin-empty">No matching passages were detected for this repository manuscript.</p>
          )}
        </>
      ) : (
        <p className="admin-empty">Select a repository match to compare text.</p>
      )}
    </section>
  );
}

function ComparisonTextPanel({
  title,
  subtitle,
  text,
  passages,
  side,
  activePassage,
  panelRef,
}: {
  title: string;
  subtitle?: string;
  text: string;
  passages: ContentComparisonPassage[];
  side: "source" | "candidate";
  activePassage: number;
  panelRef: React.RefObject<HTMLDivElement | null>;
}) {
  const ranges = passages
    .map((passage, index) => ({
      ...passage[side],
      type: passage.type,
      index,
    }))
    .filter(
      (range) =>
        Number.isInteger(range.start_offset) &&
        Number.isInteger(range.end_offset) &&
        range.start_offset >= 0 &&
        range.end_offset <= text.length &&
        range.end_offset > range.start_offset,
    );

  const boundaries = Array.from(
    new Set([
      0,
      text.length,
      ...ranges.flatMap((range) => [
        range.start_offset,
        range.end_offset,
      ]),
    ]),
  ).sort((left, right) => left - right);

  const content: React.ReactNode[] = [];

  for (let i = 0; i < boundaries.length - 1; i++) {
    const start = boundaries[i];
    const end = boundaries[i + 1];
    const segment = text.slice(start, end);

    const matches = ranges.filter(
      (range) =>
        range.start_offset <= start &&
        range.end_offset >= end,
    );

    if (matches.length === 0) {
      content.push(segment);
      continue;
    }

    const type = matches.some((range) => range.type === "exact")
      ? "exact"
      : "partial";

    const isActive = matches.some(
      (range) => range.index === activePassage,
    );

    content.push(
      <mark
        key={`${side}-${start}-${end}`}
        className={`comparison-highlight--${type}${isActive ? " comparison-highlight--current" : ""}`}
        aria-label={`${type === "exact" ? "Exact" : "Partial"} match`}
      >
        {matches
          .filter((range) => range.start_offset === start)
          .map((range) => (
            <span
              key={`${side}-${range.index}`}
              data-passage={`${side}-${range.index}`}
              aria-hidden="true"
            />
          ))}
        {segment}
      </mark>,
    );
  }
  return (
    <section className="content-check-comparison-panel" aria-label={title}>
      <header><h3>{title}</h3>{subtitle && <p>{subtitle}</p>}</header>
      <div ref={panelRef} className="content-check-comparison-scroll"><pre>{content}</pre></div>
    </section>
  );
}

function comparisonSelectionError(error: unknown) {
  if (error instanceof ApiError) {
    if (error.code === "CONTENT_COMPARISON_UNAVAILABLE")
      return "This comparison is no longer available for this signed-in review. Run a new content check to continue.";
    if (error.code === "CONTENT_COMPARISON_CATALOG_CHANGED")
      return "This repository manuscript changed after the check. Run the content check again.";
  }
  return "The selected manuscript comparison could not be loaded. Please try again.";
}

function diagnosticLabel(status: string, kind: string) {
  if (status === "error") return "Extraction failed";
  if (status === "duplicate") return "Duplicate file";
  if (kind === "supporting_document") return "Supporting document";
  if (status === "excluded") return "Excluded";
  return "Manuscript content";
}

function similarityQueryError(error: unknown, mode: "title" | "content") {
  if (error instanceof ApiError) {
    if (
      error.code === "CONTENT_UPLOAD_PDF_TEXT_UNREADABLE" ||
      error.code === "CONTENT_UPLOAD_UNREADABLE"
    )
      return "We could not extract readable text from this PDF. Scanned or image-only PDFs are not currently supported.";
    if (
      error.code === "CONTENT_UPLOAD_CHAPTER_ONE_NOT_FOUND" ||
      error.code === "CONTENT_UPLOAD_INVALID_SCOPE"
    )
      return "We could not find the beginning of Chapter 1 in the extracted text. Confirm that the PDF contains selectable text and a clearly labeled Chapter 1, Kabanata 1, or supported equivalent.";
    if (error.code === "CONTENT_UPLOAD_CHAPTER_ORDER_INVALID")
      return "The manuscript chapters were detected in an invalid order. Confirm that the main Chapter 1 appears before the succeeding chapters.";
    if (error.code === "CONTENT_UPLOAD_CHAPTER_SCOPE_EMPTY")
      return "Chapter 1 was detected, but no readable manuscript content was found within the supported checking scope.";
    if (error.status === 429)
      return "Too many checks in a short time. Wait a moment and try again.";
    if (error.status === 422)
      return mode === "title"
        ? "Enter between 2 and 200 characters to check a title."
        : "Choose one PDF file no larger than 30 MiB.";
    if (error.code === "SIMILARITY_UNAVAILABLE")
      return "The similarity engine is not available right now.";
    if (error.code === "SIMILARITY_PROCESS_FAILED")
      return "The similarity check could not be completed. No score was produced.";
    if (error.status === 401)
      return "Session expired. Sign out and sign in again.";
    return `The similarity check is unavailable (${error.code}).`;
  }
  return "The similarity check is unavailable (REQUEST_FAILED).";
}

function ResearcherRelatedStudies({
  role,
  navigate,
}: {
  role: Role;
  navigate: (path: string) => void;
}) {
  const [attempt, reload] = useAttempt();
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [sort, setSort] = useState<
    "title" | "submission_status" | "updated_at" | null
  >(null);
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");
  const state = useLoad(
    () =>
      listResearchDocuments({
        mine: true,
        sort: sort || undefined,
        direction: sort ? sortDirection : undefined,
        page,
        per_page: 10,
      }).then(requireResearcherPage),
    attempt,
  );

  function changeSort(column: NonNullable<typeof sort>) {
    setPage(1);
    setSelectedId(null);
    reload();
    if (sort === column) {
      setSortDirection((current) => (current === "asc" ? "desc" : "asc"));
      return;
    }
    setSort(column);
    setSortDirection("asc");
  }
  const selected =
    state.status === "ready"
      ? (state.data.data.find((document) => document.id === selectedId) ??
        state.data.data[0] ??
        null)
      : null;
  return (
    <div className="workspace-content admin-sidebar-page">
      <RolePageHeader
        role={role}
        title="Related studies"
        description="Review stored manuscript-similarity matches for one of your submissions."
        action={
          <Button variant="secondary" onClick={reload}>
            <RefreshCw /> Refresh
          </Button>
        }
      />
      {state.status === "loading" ? (
        <Loading label="Loading your submissions" />
      ) : state.status === "error" ? (
        <InlineError message={state.message} retry={reload} />
      ) : state.data.data.length === 0 ? (
        <p className="admin-empty">You have no submissions to compare yet.</p>
      ) : (
        <>
          <section className="panel-card admin-data-card researcher-related-selector">
            <div className="section-heading">
              <div>
                <p className="eyebrow">Your submissions</p>
                <h2>Select a record</h2>
              </div>
              {selected && (
                <Button
                  variant="secondary"
                  onClick={() => navigate(`/research/${selected.id}`)}
                >
                  Open workspace
                </Button>
              )}
            </div>
            <div className="admin-table-wrap">
              <table>
                <caption className="sr-only">Your submissions</caption>
                <thead>
                  <tr>
                    <SortableHeader
                      sortKey="title"
                      activeSort={sort}
                      direction={sortDirection}
                      onSort={(key) =>
                        changeSort(key as NonNullable<typeof sort>)
                      }
                    >
                      Title
                    </SortableHeader>
                    <SortableHeader
                      sortKey="submission_status"
                      activeSort={sort}
                      direction={sortDirection}
                      onSort={(key) =>
                        changeSort(key as NonNullable<typeof sort>)
                      }
                    >
                      Status
                    </SortableHeader>
                    <SortableHeader
                      sortKey="updated_at"
                      activeSort={sort}
                      direction={sortDirection}
                      onSort={(key) =>
                        changeSort(key as NonNullable<typeof sort>)
                      }
                    >
                      Updated
                    </SortableHeader>
                  </tr>
                </thead>
                <tbody>
                  {state.data.data.map((record) => (
                    <tr key={record.id}>
                      <td>
                        <label className="researcher-related-option">
                          <input
                            type="radio"
                            name="related-study"
                            checked={selected?.id === record.id}
                            onChange={() => setSelectedId(record.id)}
                          />
                          {record.title}
                        </label>
                      </td>
                      <td>{label(record.submission_status)}</td>
                      <td>{displayDate(record.updated_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              meta={state.data.meta}
              noun="manuscripts"
              onPage={(nextPage) => {
                setSelectedId(null);
                setPage(nextPage);
                reload();
              }}
            />
          </section>
          {selected && <SimilarityResults researchDocumentId={selected.id} />}
        </>
      )}
    </div>
  );
}

/* ---------------------------------- Helpers ---------------------------------- */

function scorePercent(value: number | string | null) {
  if (value === null) return "Overall similarity unavailable";
  const normalized = Number(value);
  return Number.isFinite(normalized)
    ? `${(normalized * 100).toFixed(2)}%`
    : "Overall similarity unavailable";
}

/** Displays canonical normalized overall scores from role-summary endpoints. */
function ScoreCell({ value }: { value: number | string | null }) {
  return (
    <span className="score-cell">
      <span>{scorePercent(value)}</span>
    </span>
  );
}

function officeUserName(
  user: Awaited<ReturnType<typeof listOfficeUsers>>["data"][number],
) {
  return [user.first_name, user.middle_name, user.last_name]
    .filter(Boolean)
    .join(" ");
}

function studentName(student: InstructorStudentResource) {
  return (
    [student.first_name, student.middle_name, student.last_name]
      .filter(Boolean)
      .join(" ") || "Unnamed account"
  );
}

function hasFilters(filters: Record<string, string>) {
  return Object.values(filters).some(Boolean);
}
