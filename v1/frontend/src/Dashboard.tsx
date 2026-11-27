import { useEffect, useRef, useState } from "react";
import {
  Activity,
  Bell,
  BookOpen,
  BookOpenCheck,
  CalendarDays,
  ChartNoAxesCombined,
  ChevronDown,
  CircleUserRound,
  ClipboardCheck,
  FileCheck2,
  FileClock,
  FileSearch,
  FileText,
  FileUp,
  FolderKanban,
  Home,
  LibraryBig,
  LayoutDashboard,
  MailCheck,
  ListCheck,
  ListChecks,
  Menu,
  RefreshCw,
  ScanSearch,
  ScrollText,
  Search,
  Settings,
  ShieldAlert,
  SlidersHorizontal,
  Trash2,
  UserCog,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { canEnterDashboard } from "./access";
import AccessRequestPanel from "./AccessRequestPanel";
import {
  ApiError,
  deleteNotification,
  decideAccessRequest,
  getRoleDashboard,
  listNotifications,
  clearAllNotifications,
  markNotificationRead,
  type NotificationResource,
  type RequestableRole,
} from "./api";
import AdminSidebarPage from "./AdminSidebarPages";
import { Button, Logo } from "./components";
import { roleConfigs } from "./data";
import { Modal } from "./Modal";
import { navItemPath } from "./paths";
import ProfileDialog, { ProfileAvatar } from "./ProfileDialog";
import RoleSidebarPage from "./RoleSidebarPages";
import RoleWorkspace, { type RoleDashboardLoadState } from "./RoleWorkspaces";
import type { ResearchWorkspaceDestination } from "./researchWorkspaceRoute";
import type { Role, UserSession } from "./types";
import { useDialogFocus } from "./useDialogFocus";
import { useNotificationUnreadCount } from "./useNotificationUnreadCount";

const primaryNav: Record<Role, string> = {
  admin: "Dashboard",
  researcher: "Dashboard",
  adviser: "Dashboard",
  instructor: "Dashboard",
  panel: "Dashboard",
  statistician: "Dashboard",
  coordinator: "Program Overview",
  librarian: "Dashboard",
  "research-office": "Dashboard",
  research_editor: "Dashboard",
};

const navIcons: Record<string, LucideIcon> = {
  "Audit Logs": ScrollText,
  "Manage Repository": FileUp,
  "System Settings": Settings,
  Dashboard: LayoutDashboard,
  "My Research": FolderKanban,
  "My Sections": FolderKanban,
  "Similarity Check": ScanSearch,
  "Assigned Research": BookOpen,
  Repository: LibraryBig,
  "Title Review": FileSearch,
  "Manuscript Review": BookOpenCheck,
  "Research Progress Updates": Activity,
  "Review Submissions": ClipboardCheck,
  "Defense Evaluation": ClipboardCheck,
  "Availability Calendar": CalendarDays,
  "Evaluation History": FileClock,
  "Statistical Review": ChartNoAxesCombined,
  "Editorial Review": FileText,
  "Program Overview": LayoutDashboard,
  "Research Assignments": Users,
  "Adviser Load": Users,
  "Account Roles": UserCog,
  Reports: ChartNoAxesCombined,
  "Assignment Requests": ClipboardCheck,
  "Reference Review": BookOpenCheck,
  "User & Role Management": UserCog,
  "Access Requests": ClipboardCheck,
  "Reports & Exports": FileCheck2,
  Search,
  "My Library": LibraryBig,
  Notifications: Bell,
  Profile: CircleUserRound,
};

const getNavIcon = (item: string) => navIcons[item] ?? SlidersHorizontal;
const ignoreSessionChange = () => undefined;

export default function Dashboard({
  session,
  navigate,
  onSessionChange = ignoreSessionChange,
  onLogout,
  researchDocumentId,
  researchWorkspaceDestination,
  instructorSectionsRoute = false,
  instructorSectionId,
  instructorProjectDocumentId,
  initialNav,
  initialSimilarityMode,
}: {
  session: UserSession;
  navigate: (path: string) => void;
  onSessionChange?: (session: UserSession) => void;
  onLogout?: () => Promise<void> | void;
  researchDocumentId?: string | number;
  researchWorkspaceDestination?: ResearchWorkspaceDestination;
  instructorSectionsRoute?: boolean;
  instructorSectionId?: string | number;
  instructorProjectDocumentId?: string | number;
  initialNav?: string;
  initialSimilarityMode?: "title" | "content";
}) {
  const role = session.role;
  const dashboardScope = `${role}:${session.email.trim().toLowerCase()}`;
  const dashboardScopeRef = useRef(dashboardScope);
  dashboardScopeRef.current = dashboardScope;
  const config = roleConfigs.find((item) => item.id === role)!;
  const [activeNav, setActiveNav] = useState({
    scope: dashboardScope,
    role,
    item:
      initialNav && config.nav.includes(initialNav)
        ? initialNav
        : primaryNav[role],
  });
  const [drawer, setDrawer] = useState({
    scope: dashboardScope,
    open: false,
  });
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false);
  const [similarityMenuOpen, setSimilarityMenuOpen] = useState(false);
  const similarityMode = initialSimilarityMode ?? "title";
  const [accountOpen, setAccountOpen] = useState(false);
  const [loggingOutScope, setLoggingOutScope] = useState<string | null>(null);
  const [notificationState, setNotificationState] = useState({
    scope: dashboardScope,
    status: "loading" as "loading" | "ready" | "error",
    items: [] as NotificationResource[],
    error: "",
    source: "live" as "live" | "mock",
  });
  const [notificationAttempt, setNotificationAttempt] = useState(0);
  const [accessRequestNotification, setAccessRequestNotification] =
    useState<NotificationResource | null>(null);
  const [accessDecisionBusy, setAccessDecisionBusy] = useState(false);
  const [accessDecisionError, setAccessDecisionError] = useState("");
  const [dashboardState, setDashboardState] = useState<RoleDashboardLoadState>({
    scope: dashboardScope,
    status: "loading",
  });
  const [dashboardAttempt, setDashboardAttempt] = useState(0);
  const selectedNav =
    activeNav.scope === dashboardScope ? activeNav.item : primaryNav[role];
  useEffect(() => {
    if (initialNav && config.nav.includes(initialNav)) {
      setActiveNav({ scope: dashboardScope, role, item: initialNav });
    }
  }, [config.nav, dashboardScope, initialNav, role]);
  const showingInstructorSection =
    role === "instructor" && instructorSectionsRoute;
  const showingRecordWorkspace =
    researchDocumentId !== undefined &&
    (
      [
        "researcher",
        "admin",
        "adviser",
        "instructor",
        "panel",
        "statistician",
        "librarian",
        "research_editor",
        "research-office",
      ] as Role[]
    ).includes(role);

  function selectNavigation(item: string) {
    setActiveNav({ scope: dashboardScope, role, item });
    const defaultPath = navItemPath(role, item);
    if (role === "researcher") {
      if (item === "My Research") {
        navigate("/app/researcher/submissions");
      } else {
        navigate(defaultPath);
      }
      return;
    }
    if (role === "instructor" && item === "My Sections") {
      navigate("/app/instructor/sections");
      return;
    }
    navigate(defaultPath);
  }
  function selectSimilarityMode(mode: "title" | "content") {
    setSimilarityMenuOpen(true);
    selectNavigation("Similarity Check");
    navigate(`/app/${role}/similarity/${mode}`);
  }
  const scopedDashboardState: RoleDashboardLoadState =
    dashboardState.scope === dashboardScope
      ? dashboardState
      : { scope: dashboardScope, status: "loading" };
  const scopedNotificationState =
    notificationState.scope === dashboardScope
      ? notificationState
      : {
          scope: dashboardScope,
          status: "loading" as const,
          items: [],
          error: "",
          source: "live" as const,
        };
  const notifications = scopedNotificationState.items;
  const notificationDrawerOpen = drawer.open && drawer.scope === dashboardScope;
  const notificationsEnabled =
    session.accessStatus === "active" &&
    loggingOutScope !== dashboardScope &&
    !(
      scopedDashboardState.status === "error" &&
      [401, 403, 419].includes(scopedDashboardState.error.status)
    );
  const {
    unreadCount,
    replaceUnreadCount,
    markRead,
    stopPolling,
    pauseCountRequests,
    active: notificationsActive,
  } = useNotificationUnreadCount(dashboardScope, notificationsEnabled);

  async function signOut() {
    setLoggingOutScope(dashboardScope);
    stopPolling();
    await onLogout?.();
  }

  useEffect(() => {
    if (!notificationsActive || !notificationDrawerOpen) return;

    const requestScope = dashboardScope;
    const controller = new AbortController();
    const resumeCountRequests = pauseCountRequests();
    setNotificationState({
      scope: requestScope,
      status: "loading",
      items: [],
      error: "",
      source: "live",
    });
    void listNotifications(controller.signal)
      .then((items) => {
        if (!controller.signal.aborted) {
          replaceUnreadCount(
            items.filter((item) => item.read_at === null).length,
          );
          setNotificationState({
            scope: requestScope,
            status: "ready",
            items,
            error: "",
            source: "live",
          });
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setNotificationState({
            scope: requestScope,
            status: "error",
            items: [],
            error: notificationErrorMessage(error),
            source: "live",
          });
          if (
            error instanceof ApiError &&
            [401, 403, 419].includes(error.status)
          )
            stopPolling();
        }
      })
      .finally(resumeCountRequests);

    return () => {
      controller.abort();
      resumeCountRequests();
    };
  }, [
    dashboardScope,
    notificationAttempt,
    notificationDrawerOpen,
    notificationsActive,
    replaceUnreadCount,
    stopPolling,
    pauseCountRequests,
  ]);

  useEffect(() => {
    if (session.accessStatus !== "active") return;

    const controller = new AbortController();
    void getRoleDashboard(role, globalThis.fetch, controller.signal)
      .then((dashboard) => {
        if (!controller.signal.aborted) {
          setDashboardState({
            scope: dashboardScope,
            status: "ready",
            dashboard,
            source: "live",
          });
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setDashboardState({
            scope: dashboardScope,
            status: "error",
            error:
              error instanceof ApiError
                ? error
                : new ApiError(0, "DASHBOARD_UNAVAILABLE"),
          });
        }
      });

    return () => controller.abort();
  }, [dashboardAttempt, dashboardScope, role, session.accessStatus]);

  async function recordAccessDecision(decision: "approve" | "reject") {
    const notification = accessRequestNotification;
    if (!notification?.access_request_id) return;

    setAccessDecisionBusy(true);
    setAccessDecisionError("");
    try {
      await decideAccessRequest(notification.access_request_id, {
        decision,
        granted_role:
          decision === "approve"
            ? ((notification.requested_role ?? "researcher") as RequestableRole)
            : undefined,
      });
      setAccessRequestNotification(null);
      setNotificationAttempt((attempt) => attempt + 1);
      setDashboardAttempt((attempt) => attempt + 1);
    } catch (error) {
      setAccessDecisionError(
        error instanceof ApiError
          ? `The request could not be ${decision === "approve" ? "approved" : "rejected"} (${error.code}).`
          : "The access decision could not be recorded.",
      );
    } finally {
      setAccessDecisionBusy(false);
    }
  }

  if (!canEnterDashboard(session)) {
    return (
      <AccessBlocker
        session={session}
        navigate={navigate}
        onSessionChange={onSessionChange}
        onLogout={onLogout ? signOut : undefined}
      />
    );
  }

  return (
    <div className="dashboard-shell">
      <a href="#workspace" className="skip-link">
        Skip to workspace
      </a>
      <header className="lamp-bar">
        <button
          className="top-logo"
          onClick={() => navigate("/")}
          aria-label="Go to ResearchNAV home"
        >
          <Logo />
        </button>
        <label className="global-search">
          <Search aria-hidden="true" />
          <span className="sr-only">Search the repository</span>
          <input
            placeholder="Search the repository..."
            onKeyDown={(event) => {
              if (event.key === "Enter")
                navigate(
                  `/catalog?q=${encodeURIComponent(event.currentTarget.value)}`,
                );
            }}
          />
        </label>
        <div className="lamp-actions">
          <button
            className="workspace-menu-button"
            onClick={() => setWorkspaceMenuOpen((open) => !open)}
            aria-label="Open workspace navigation"
            aria-expanded={workspaceMenuOpen}
            aria-controls="mobile-workspace-navigation"
          >
            <Menu />
          </button>
          <button
            className="notification-button"
            onClick={() => setDrawer({ scope: dashboardScope, open: true })}
            aria-label="Open notifications"
          >
            <Bell />
            {unreadCount > 0 && <span>{unreadCount}</span>}
          </button>
        </div>
      </header>

      <aside className="shelf-rail">
        <div className="shelf-label">
          <span>Workspace</span>
          <strong>{config.label}</strong>
        </div>
        <nav aria-label={`${config.label} navigation`}>
          {config.nav.map((item) => {
            const Icon = getNavIcon(item);
            const active = item === selectedNav;
            if (
              ["researcher", "research-office"].includes(role) &&
              item === "Similarity Check"
            ) {
              return (
                <div className="sidebar-nav-group" key={item}>
                  <button
                    className={active ? "active" : ""}
                    aria-label="Similarity Check"
                    aria-expanded={similarityMenuOpen}
                    onClick={() => setSimilarityMenuOpen((open) => !open)}
                  >
                    <Icon aria-hidden="true" />
                    <span>Similarity Check</span>
                    <ChevronDown
                      className="sidebar-nav-chevron"
                      aria-hidden="true"
                    />
                  </button>
                  {similarityMenuOpen && (
                    <div className="sidebar-nav-children">
                      <button onClick={() => selectSimilarityMode("title")}>
                        <FileSearch aria-hidden="true" />
                        <span>Title Checker</span>
                      </button>
                      <button onClick={() => selectSimilarityMode("content")}>
                        <FileCheck2 aria-hidden="true" />
                        <span>Content Checker</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            }
            return (
              <button
                key={item}
                className={active ? "active" : ""}
                aria-label={item}
                title={item}
                onClick={() => {
                  if (item === "Notifications") {
                    setDrawer({ scope: dashboardScope, open: true });
                    return;
                  }
                  if (item === "Profile") {
                    setAccountOpen(true);
                    return;
                  }
                  selectNavigation(item);
                }}
              >
                <Icon aria-hidden="true" />
                <span>{item}</span>
              </button>
            );
          })}
        </nav>
        <div className="shelf-footer">
          <div className="shelf-profile">
            <ProfileAvatar session={session} className="shelf-profile-avatar" />
            <div className="shelf-profile-copy">
              <button
                className="shelf-profile-trigger"
                onClick={() => setAccountOpen(true)}
                aria-label={`Open profile for ${session.displayName}`}
              >
                <strong>{session.displayName}</strong>
                <small>{session.email}</small>
              </button>
            </div>
          </div>
        </div>
      </aside>

      <main id="workspace" className="workspace">
        {showingInstructorSection ? (
          <RoleSidebarPage
            role={role}
            selectedNav="My Sections"
            navigate={navigate}
            actorKey={session.email.trim().toLowerCase()}
            instructorSectionId={instructorSectionId}
            instructorProjectDocumentId={instructorProjectDocumentId}
          />
        ) : showingRecordWorkspace || selectedNav === primaryNav[role] ? (
          <RoleWorkspace
            role={role}
            navigate={navigate}
            selectNav={selectNavigation}
            dashboardScope={dashboardScope}
            dashboardState={scopedDashboardState}
            onRetry={() => {
              setDashboardState({ scope: dashboardScope, status: "loading" });
              setDashboardAttempt((attempt) => attempt + 1);
            }}
            researchDocumentId={researchDocumentId}
            researchWorkspaceDestination={researchWorkspaceDestination}
          />
        ) : role === "admin" ? (
          <AdminSidebarPage selectedNav={selectedNav} />
        ) : (
          <RoleSidebarPage
            role={role}
            selectedNav={selectedNav}
            navigate={navigate}
            similarityMode={similarityMode}
            actorKey={session.email.trim().toLowerCase()}
          />
        )}
      </main>

      {workspaceMenuOpen && (
        <div
          className="workspace-menu-backdrop"
          onMouseDown={() => setWorkspaceMenuOpen(false)}
        >
          <nav
            id="mobile-workspace-navigation"
            className="workspace-menu"
            aria-label={`${config.label} workspace navigation`}
            onMouseDown={(event) => event.stopPropagation()}
          >
            <p className="eyebrow">{config.label} workspace</p>
            {config.nav.map((item) => {
              const Icon = getNavIcon(item);
              const active = item === selectedNav;
              if (
                ["researcher", "research-office"].includes(role) &&
                item === "Similarity Check"
              ) {
                return (
                  <div className="sidebar-nav-group" key={item}>
                    <button
                      className={active ? "active" : ""}
                      aria-expanded={similarityMenuOpen}
                      onClick={() => setSimilarityMenuOpen((open) => !open)}
                    >
                      <Icon aria-hidden="true" />
                      <span>Similarity Check</span>
                      <ChevronDown
                        className="sidebar-nav-chevron"
                        aria-hidden="true"
                      />
                    </button>
                    {similarityMenuOpen && (
                      <div className="sidebar-nav-children">
                        <button
                          onClick={() => {
                            selectSimilarityMode("title");
                            setWorkspaceMenuOpen(false);
                          }}
                        >
                          <FileSearch aria-hidden="true" />
                          <span>Title Checker</span>
                        </button>
                        <button
                          onClick={() => {
                            selectSimilarityMode("content");
                            setWorkspaceMenuOpen(false);
                          }}
                        >
                          <FileCheck2 aria-hidden="true" />
                          <span>Content Checker</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              }
              return (
                <button
                  key={item}
                  className={active ? "active" : ""}
                  aria-current={active ? "page" : undefined}
                  onClick={() => {
                    if (item === "Notifications") {
                      setDrawer({ scope: dashboardScope, open: true });
                    } else if (item === "Profile") {
                      setAccountOpen(true);
                    } else {
                      selectNavigation(item);
                    }
                    setWorkspaceMenuOpen(false);
                  }}
                >
                  <Icon aria-hidden="true" />
                  <span>{item}</span>
                </button>
              );
            })}
          </nav>
        </div>
      )}

      <nav className="mobile-tabs" aria-label="Mobile navigation">
        <button
          className={selectedNav === primaryNav[role] ? "active" : ""}
          aria-current={selectedNav === primaryNav[role] ? "page" : undefined}
          onClick={() => selectNavigation(primaryNav[role])}
        >
          <Home />
          <span>Home</span>
        </button>
        <button onClick={() => navigate("/catalog")}>
          <Search />
          <span>Search</span>
        </button>
        <button
          className={selectedNav !== primaryNav[role] ? "active" : ""}
          aria-current={selectedNav !== primaryNav[role] ? "page" : undefined}
          onClick={() => setWorkspaceMenuOpen(true)}
          aria-expanded={workspaceMenuOpen}
          aria-controls="mobile-workspace-navigation"
        >
          <LayoutDashboard />
          <span>Workspace</span>
        </button>
        <button
          onClick={() => setDrawer({ scope: dashboardScope, open: true })}
        >
          <Bell />
          <span>Alerts</span>
          {unreadCount > 0 && <small>{unreadCount}</small>}
        </button>
        <button onClick={() => setAccountOpen(true)}>
          <CircleUserRound />
          <span>Account</span>
        </button>
      </nav>

      {notificationDrawerOpen && (
        <NotificationsDrawer
          notifications={notifications}
          state={notificationsActive ? scopedNotificationState.status : "error"}
          error={
            scopedNotificationState.error ||
            (!notificationsActive
              ? "Session expired or notification access is unavailable. Sign out and sign in again."
              : "")
          }
          source={scopedNotificationState.source}
          onRetry={() => setNotificationAttempt((attempt) => attempt + 1)}
          onMarkAll={async () => {
            const requestScope = dashboardScope;
            const resumeCountRequests = pauseCountRequests();
            const results = await Promise.allSettled(
              notifications
                .filter((item) => item.read_at === null)
                .map((item) => markNotificationRead(item.id)),
            );
            const marked = results
              .filter(
                (
                  result,
                ): result is PromiseFulfilledResult<NotificationResource> =>
                  result.status === "fulfilled",
              )
              .map((result) => result.value);
            const failures = results.length - marked.length;
            if (dashboardScopeRef.current === requestScope) {
              markRead(
                marked
                  .filter((item) => item.read_at !== null)
                  .map((item) => item.id),
              );
              if (
                results.some(
                  (result) =>
                    result.status === "rejected" &&
                    result.reason instanceof ApiError &&
                    [401, 403, 419].includes(result.reason.status),
                )
              )
                stopPolling();
            }
            setNotificationState((current) =>
              current.scope === requestScope
                ? {
                    ...current,
                    items: current.items.map(
                      (item) => marked.find(({ id }) => id === item.id) ?? item,
                    ),
                    error: failures
                      ? `${failures} notification${failures === 1 ? "" : "s"} could not be marked as read.`
                      : "",
                  }
                : current,
            );
            resumeCountRequests();
          }}

          onClearAll={async () => {
            const requestScope = dashboardScope;
            const resumeCountRequests = pauseCountRequests();

            try {
              await clearAllNotifications();

              if (dashboardScopeRef.current !== requestScope) return;

              replaceUnreadCount(0);

              setNotificationState((current) =>
                current.scope === requestScope
                  ? {
                      ...current,
                      items: [],
                      error: "",
                    }
                  : current,
              );
            } catch (error) {
              if (
                dashboardScopeRef.current === requestScope &&
                error instanceof ApiError &&
                [401, 403, 419].includes(error.status)
              )
                stopPolling();

              setNotificationState((current) =>
                current.scope === requestScope
                  ? {
                      ...current,
                      error: "Notifications could not be cleared.",
                    }
                  : current,
              );
              throw error;
            } finally {
              resumeCountRequests();
            }
          }}

          onDelete={async (item) => {
            const requestScope = dashboardScope;
            const resumeCountRequests = pauseCountRequests();
            try {
              await deleteNotification(item.id);
              if (dashboardScopeRef.current !== requestScope) return false;
              if (item.read_at === null) markRead([item.id]);
              setNotificationState((current) =>
                current.scope === requestScope
                  ? {
                      ...current,
                      items: current.items.filter(
                        (currentItem) => currentItem.id !== item.id,
                      ),
                      error: "",
                    }
                  : current,
              );
            } catch (error) {
              if (
                dashboardScopeRef.current === requestScope &&
                error instanceof ApiError &&
                [401, 403, 419].includes(error.status)
              )
                stopPolling();
              setNotificationState((current) =>
                current.scope === requestScope
                  ? {
                      ...current,
                      error:
                        error instanceof ApiError
                          ? `Notification could not be deleted (${error.code}).`
                          : "Notification could not be deleted.",
                    }
                  : current,
              );
              return false;
            } finally {
              resumeCountRequests();
            }
            return true;
          }}
          onOpen={async (item) => {
            const requestScope = dashboardScope;
            if (item.read_at === null) {
              const resumeCountRequests = pauseCountRequests();
              try {
                const marked = await markNotificationRead(item.id);
                if (
                  dashboardScopeRef.current === requestScope &&
                  marked.read_at !== null
                )
                  markRead([marked.id]);
                setNotificationState((current) =>
                  current.scope === requestScope
                    ? {
                        ...current,
                        items: current.items.map((currentItem) =>
                          currentItem.id === marked.id ? marked : currentItem,
                        ),
                      }
                    : current,
                );
              } catch (error) {
                if (
                  dashboardScopeRef.current === requestScope &&
                  error instanceof ApiError &&
                  [401, 403, 419].includes(error.status)
                )
                  stopPolling();
                setNotificationState((current) =>
                  current.scope === requestScope
                    ? { ...current, error: notificationErrorMessage(error) }
                    : current,
                );
                return;
              } finally {
                resumeCountRequests();
              }
            }
            if (dashboardScopeRef.current !== requestScope) return;
            if (
              role === "admin" &&
              item.event === "ACCESS_REQUEST_SUBMITTED" &&
              item.access_request_id
            ) {
              setAccessDecisionError("");
              setAccessRequestNotification(item);
              setDrawer({ scope: requestScope, open: false });
              return;
            }
            const destination = notificationDestination(item, session);
            if (destination) navigate(destination);
            setDrawer({ scope: requestScope, open: false });
          }}
          onClose={() => setDrawer({ scope: dashboardScope, open: false })}
        />
      )}
      {accessRequestNotification?.access_request_id && (
        <Modal
          label="Review access request"
          busy={accessDecisionBusy}
          onClose={() => setAccessRequestNotification(null)}
        >
          <div className="modal-heading">
            <p className="eyebrow">Workspace access</p>
            <h2>Review access request</h2>
            <p>
              Approving activates this account with the requested role.
              Rejecting leaves the account blocked.
            </p>
          </div>
          <dl className="project-assignment-summary">
            <div>
              <dt>Applicant</dt>
              <dd>
                {accessRequestNotification.full_name ||
                  accessRequestNotification.applicant_email ||
                  "Unknown account"}
              </dd>
            </div>
            <div>
              <dt>Email</dt>
              <dd>
                {accessRequestNotification.applicant_email || "Not provided"}
              </dd>
            </div>
            <div>
              <dt>Requested role</dt>
              <dd>
                {accessRequestNotification.requested_role || "researcher"}
              </dd>
            </div>
            <div>
              <dt>Program</dt>
              <dd>{accessRequestNotification.program || "Not provided"}</dd>
            </div>
          </dl>
          {accessRequestNotification.justification && (
            <p>{accessRequestNotification.justification}</p>
          )}
          {accessDecisionError && (
            <p className="admin-error" role="alert">
              {accessDecisionError}
            </p>
          )}
          <div className="row-actions">
            <Button
              disabled={accessDecisionBusy}
              onClick={() => void recordAccessDecision("approve")}
            >
              Approve
            </Button>
            <Button
              variant="secondary"
              disabled={accessDecisionBusy}
              onClick={() => void recordAccessDecision("reject")}
            >
              Reject
            </Button>
          </div>
        </Modal>
      )}
      {accountOpen && (
        <ProfileDialog
          session={session}
          onSessionChange={onSessionChange}
          onClose={() => setAccountOpen(false)}
          onLogout={onLogout ? signOut : undefined}
        />
      )}
    </div>
  );
}

function NotificationsDrawer({
  notifications,
  state,
  error,
  source,
  onRetry,
  onMarkAll,
  onClearAll,
  onDelete,
  onOpen,
  onClose,
}: {
  notifications: NotificationResource[];
  state: "loading" | "ready" | "error";
  error: string;
  source: "live" | "mock";
  onRetry: () => void;
  onMarkAll: () => Promise<void>;
  onClearAll: () => Promise<void>;
  onDelete: (item: NotificationResource) => Promise<boolean>;
  onOpen: (item: NotificationResource) => Promise<void>;
  onClose: () => void;
}) {
  const [selecting, setSelecting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deleting, setDeleting] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [confirmedDeleteAll, setConfirmedDeleteAll] = useState(false);
  const [confirmedIds, setConfirmedIds] = useState<string[]>([]);
  const [dialogRef, handleDialogKeyDown] = useDialogFocus<HTMLElement>(onClose);
  const selected = new Set(selectedIds);
  const allSelected =
    notifications.length > 0 &&
    notifications.every((item) => selected.has(item.id));
  const deleteAll = confirmingDelete ? confirmedDeleteAll : allSelected;
  const deleteCount = confirmingDelete ? confirmedIds.length : selectedIds.length;

  function openDeleteConfirmation() {
    setConfirmedDeleteAll(allSelected);
    setConfirmedIds(
      notifications.filter((item) => selected.has(item.id)).map((item) => item.id),
    );
    setConfirmingDelete(true);
  }
  const deleteTitle = deleteAll
    ? "Delete all notifications?"
    : deleteCount === 1
      ? "Delete notification?"
      : "Delete selected notifications?";
  const deleteDescription = deleteAll
    ? "Are you sure you want to delete all notifications? This action cannot be undone."
    : deleteCount === 1
      ? "Are you sure you want to delete this notification? This action cannot be undone."
      : `Are you sure you want to delete these ${deleteCount} notifications? This action cannot be undone.`;

  async function deleteSelected() {
    if (deleting || !confirmingDelete) return;
    const items = notifications.filter((item) => confirmedIds.includes(item.id));
    if (!confirmedDeleteAll && items.length === 0) {
      setSelectedIds([]);
      setSelecting(false);
      setConfirmingDelete(false);
      return;
    }
    setDeleting(true);
    try {
      if (confirmedDeleteAll) {
        await onClearAll();
        setSelectedIds([]);
        setSelecting(false);
        setConfirmingDelete(false);
        return;
      }

      const results = await Promise.all(
        items.map(async (item) => ({ item, deleted: await onDelete(item) })),
      );
      const failedIds = results
        .filter((result) => !result.deleted)
        .map((result) => result.item.id);
      setSelectedIds(failedIds);
      setConfirmedIds(failedIds);
      if (failedIds.length === 0) {
        setSelecting(false);
        setConfirmingDelete(false);
      }
    } catch {
      // Clear-all failures are reported by the parent and keep the selection.
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="drawer-backdrop" onMouseDown={onClose}>
      <aside
        className="notification-drawer"
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Notifications"
        onKeyDown={handleDialogKeyDown}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="drawer-header">
          <div>
            <p className="eyebrow">Inbox</p>
            <h2>Notifications</h2>
          </div>
          <button
            className="icon-button"
            onClick={onClose}
            aria-label="Close notifications"
          >
            <X />
          </button>
        </div>
        {source === "mock" && (
          <div className="researcher-demo-notice" role="status">
            <div>
              <strong>Demo data - read only</strong>
              <span>Live notifications could not be loaded.</span>
            </div>
            <button onClick={onRetry}>Retry live data</button>
          </div>
        )}
        {state === "loading" ? (
          <p className="notification-empty" aria-busy="true">
            Loading notifications…
          </p>
        ) : state === "error" && notifications.length === 0 ? (
          <div className="notification-error" role="alert">
            <p>{error}</p>
            <button onClick={onRetry}>Retry</button>
          </div>
        ) : (
          <>
            {error && (
              <p className="notification-operation-error" role="alert">
                {error}
              </p>
            )}
            {notifications.length === 0 ? (
              <p className="notification-empty">No notifications.</p>
            ) : (
              <section className="notification-group">
                {notifications.map((item) => (
                  <div
                    className={`notification-row${selecting ? " is-selecting" : ""}`}
                    key={item.id}
                  >
                    {selecting && (
                      <input
                        type="checkbox"
                        className="notification-checkbox"
                        aria-label={`Select notification${item.title ? `: ${item.title}` : ""}`}
                        checked={selected.has(item.id)}
                        onChange={(event) =>
                          setSelectedIds((current) =>
                            event.target.checked
                              ? [...current, item.id]
                              : current.filter((id) => id !== item.id),
                          )
                        }
                      />
                    )}
                    <button
                      className="notification-item"
                      onClick={() => {
                        if (selecting) {
                          setSelectedIds((current) =>
                            current.includes(item.id)
                              ? current.filter((id) => id !== item.id)
                              : [...current, item.id],
                          );
                        } else if (source === "live") {
                          void onOpen(item);
                        }
                      }}
                      disabled={source === "mock"}
                    >
                      <span
                        className={item.read_at === null ? "unread-dot" : ""}
                      />
                      <span>
                        {item.title && <strong>{item.title}</strong>}
                        {(item.details ?? item.message) && (
                          <small>{item.details ?? item.message}</small>
                        )}
                        {item.research_title && (
                          <small>{item.research_title}</small>
                        )}
                        {item.submission_reference && (
                          <small>{item.submission_reference}</small>
                        )}
                        {item.created_at && <time>{item.created_at}</time>}
                      </span>
                    </button>
                  </div>
                ))}
              </section>
            )}
          </>
        )}
        {notifications.length > 0 && source === "live" && (
          <div className="notification-selection-bar">
            {selecting && (
              <span aria-label={`${selectedIds.length} selected`}>
                {selectedIds.length}
              </span>
            )}
            {selecting && (
              <button
                className="notification-selection-all"
                aria-label={
                  allSelected
                    ? "Deselect all notifications"
                    : "Select all notifications"
                }
                title={allSelected ? "Deselect all" : "Select all"}
                disabled={deleting || state !== "ready"}
                onClick={() =>
                  setSelectedIds(
                    allSelected ? [] : notifications.map((item) => item.id),
                  )
                }
              >
                <ListCheck aria-hidden="true" />
              </button>
            )}
            <button
              className="notification-selection-read"
              aria-label="Mark all notifications as read"
              title="Mark all as read"
              disabled={
                deleting ||
                state !== "ready" ||
                !notifications.some((item) => item.read_at === null)
              }
              onClick={() => void onMarkAll()}
            >
              <MailCheck aria-hidden="true" />
            </button>
            <button
              className="notification-selection-cancel"
              aria-label={
                selecting ? "Cancel selection" : "Select notifications"
              }
              title={selecting ? "Cancel selection" : "Select notifications"}
              disabled={deleting}
              onClick={() => {
                setSelecting((current) => !current);
                setSelectedIds([]);
              }}
            >
              {selecting ? (
                <X aria-hidden="true" />
              ) : (
                <ListChecks aria-hidden="true" />
              )}
            </button>

            {selecting && (
              <button
                className="notification-selection-delete"
                aria-label="Delete selected notifications"
                title="Delete selected"
                disabled={selectedIds.length === 0 || deleting}
                onClick={openDeleteConfirmation}
              >
                <Trash2 aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </aside>
      {confirmingDelete && (
        <Modal
          label={deleteTitle}
          busy={deleting}
          className="notification-delete-dialog"
          onClose={() => setConfirmingDelete(false)}
        >
          <div className="notification-delete-confirm">
            <span className="notification-delete-icon" aria-hidden="true">
              <Trash2 />
            </span>
            <h2>{deleteTitle}</h2>
            <p>{deleteDescription}</p>
            <div className="modal-actions">
              <Button
                variant="secondary"
                disabled={deleting}
                onClick={() => setConfirmingDelete(false)}
              >
                Cancel
              </Button>
              <Button
                variant="rust"
                disabled={deleting}
                onClick={() => void deleteSelected()}
              >
                {deleting ? "Deleting…" : deleteAll ? "Delete All" : "Delete"}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function notificationErrorMessage(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 401)
      return "Session expired. Sign out and sign in again.";
    if (error.status === 403)
      return "Notifications are not available for this account.";
    return `Notifications are unavailable (${error.code}).`;
  }
  return "Notifications are unavailable (REQUEST_FAILED).";
}

/** Notification destinations are navigation hints, never arbitrary external URLs. */
function notificationDestination(
  item: NotificationResource,
  session: UserSession,
): string | null {
  const path = item.action_url;
  if (!path || !path.startsWith("/")) return null;
  if (item.research_document_id) {
    const canonical = `/research/${item.research_document_id}`;
    if (/^\/research\/\d+$/.test(path)) return canonical;
  }
  if (path === "/app" || path.startsWith("/app?") || path.startsWith("/app#")) {
    return path;
  }
  if (path === "/catalog" || path.startsWith("/catalog?") || path.startsWith("/catalog#")) {
    return path;
  }

  const pathname = path.split(/[?#]/, 1)[0];
  const rolePrefix = session.role.replace("_", "-");
  return pathname.startsWith(`/app/${rolePrefix}/`) ? path : null;
}

function AccessBlocker({
  session,
  navigate,
  onSessionChange,
  onLogout,
}: {
  session: UserSession;
  navigate: (path: string) => void;
  onSessionChange: (session: UserSession) => void;
  onLogout?: () => Promise<void> | void;
}) {
  const invited = session.accessStatus === "invited";
  const [profileOpen, setProfileOpen] = useState(false);
  return (
    <div className="access-blocker-page">
      <header className="access-blocker-header">
        <Logo />
        <span>Google account verification</span>
      </header>
      <main className="access-blocker-main">
        <section className="access-blocker-card">
          <span className="access-blocker-icon">
            {invited ? <MailCheck /> : <ShieldAlert />}
          </span>
          <p className="eyebrow">Dashboard access pending</p>
          <h1>
            {invited
              ? "Check your Gmail to activate access."
              : "Your account is awaiting approval."}
          </h1>
          <p>
            {invited
              ? `A ${roleConfigs.find((item) => item.id === session.role)?.label} invitation was sent to ${session.email}. Open the email and confirm the invitation before returning here.`
              : `${session.email} is verified with Google, but no workspace has been assigned yet. Ask a System Administrator or Research Coordinator to approve this account.`}
          </p>
          <div className="access-blocker-status">
            <span>Google account</span>
            <strong>{session.email}</strong>
            <span>Workspace assignment</span>
            <strong>
              {invited
                ? roleConfigs.find((item) => item.id === session.role)?.label
                : "Pending approval"}
            </strong>
            <span>Access status</span>
            <strong className={invited ? "status-invited" : "status-blocked"}>
              {invited ? "Invitation sent" : "Not assigned"}
            </strong>
          </div>
          <div className="access-blocker-actions">
            {invited && (
              <a
                className="button button-primary"
                href="https://mail.google.com"
                target="_blank"
                rel="noreferrer"
              >
                <MailCheck /> Open Gmail
              </a>
            )}
            <button
              className="button button-secondary"
              onClick={() => window.location.reload()}
            >
              <RefreshCw />
              {invited ? "I already confirmed" : "Check approval status"}
            </button>
            <button
              className="button button-secondary"
              onClick={() => setProfileOpen(true)}
            >
              <CircleUserRound /> Manage profile
            </button>
          </div>
          <button className="use-another-account" onClick={() => navigate("/")}>
            Use another Google account
          </button>
        </section>
        {!invited && <AccessRequestPanel />}
      </main>
      {profileOpen && (
        <ProfileDialog
          session={session}
          onSessionChange={onSessionChange}
          onClose={() => setProfileOpen(false)}
          onLogout={onLogout}
        />
      )}
    </div>
  );
}
