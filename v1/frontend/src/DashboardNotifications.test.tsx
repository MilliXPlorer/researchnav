import { StrictMode } from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Dashboard from "./Dashboard";
import { defaultUserSession } from "./data";

const session = {
  ...defaultUserSession,
  role: "adviser" as const,
  displayName: "ResearchNAV User",
  email: "adviser@example.test",
  accessStatus: "active" as const,
};
const notification = {
  id: "notification-one",
  type: "App\\Notifications\\ResearchActivityNotification",
  event: "RESEARCH_SUBMITTED",
  title: "Submitted research",
  message: "Ready for review",
  action_url: "/research/42",
  research_document_id: 42,
  read_at: null,
  created_at: null,
};
const readNotification = {
  ...notification,
  id: "notification-two",
  title: "Previously read notification",
  read_at: "2026-10-15T10:00:00Z",
};

describe("Dashboard notification request ownership", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  function mockApi() {
    const fetchMock = vi.fn(
      async (input: string | URL | Request, _init?: RequestInit) => {
        void _init;
        const path = String(input);
        if (path === "/api/notifications/unread-count")
          return new Response(JSON.stringify({ unread_count: 1 }));
        if (path === "/api/notifications")
          return new Response(
            JSON.stringify({ data: [notification], links: { next: null } }),
          );
        if (path === "/api/notifications/notification-one/read")
          return new Response(
            JSON.stringify({
              data: { ...notification, read_at: "2026-10-16T10:00:00Z" },
            }),
          );
        if (path === "/api/notifications/notification-one")
          return new Response(null, { status: 204 });
        if (path === "/api/dashboard")
          return new Response(
            JSON.stringify({
              data: { schema_version: 1, role: "adviser", sections: [] },
            }),
          );
        return new Response(JSON.stringify({ error: "NOT_FOUND" }), {
          status: 404,
        });
      },
    );
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }
  const flush = () =>
    act(async () => {
      await Promise.resolve();
    });
  const advance = (ms: number) =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });

  it("shares one timer across header/mobile controls and rerenders, fetching full lists only on open", async () => {
    const fetchMock = mockApi();
    const navigate = vi.fn();
    const { rerender, unmount } = render(
      <StrictMode>
        <Dashboard session={session} navigate={navigate} />
      </StrictMode>,
    );
    await flush();
    const countCalls = () =>
      fetchMock.mock.calls.filter(
        ([path]) => path === "/api/notifications/unread-count",
      ).length;
    const listCalls = () =>
      fetchMock.mock.calls.filter(([path]) => path === "/api/notifications")
        .length;
    expect(vi.getTimerCount()).toBe(1);
    const initialCountCalls = countCalls();
    expect(listCalls()).toBe(0);
    rerender(
      <StrictMode>
        <Dashboard session={{ ...session }} navigate={navigate} />
      </StrictMode>,
    );
    await advance(180_000);
    expect(countCalls()).toBe(initialCountCalls + 3);
    expect(listCalls()).toBe(0);
    fireEvent.click(screen.getByRole("button", { name: "Open notifications" }));
    await flush();
    expect(screen.getByText(notification.title)).toBeInTheDocument();
    expect(listCalls()).toBe(1);
    await advance(120_000);
    expect(listCalls()).toBe(1);
    fireEvent.click(
      screen.getByRole("button", { name: "Close notifications" }),
    );
    await advance(120_000);
    expect(listCalls()).toBe(1);
    fireEvent.click(screen.getByRole("button", { name: "Alerts 1" }));
    await flush();
    expect(listCalls()).toBe(2);
    await advance(0);
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("updates the shared unread badge immediately after marking a notification read", async () => {
    const fetchMock = mockApi();
    const navigate = vi.fn();
    const { unmount } = render(
      <Dashboard session={session} navigate={navigate} />,
    );
    await flush();
    const bell = screen.getByRole("button", { name: "Open notifications" });
    expect(bell).toHaveTextContent("1");
    fireEvent.click(bell);
    await flush();
    fireEvent.click(screen.getByText(notification.title));
    await flush();
    expect(bell).not.toHaveTextContent("1");
    expect(navigate).toHaveBeenCalledWith("/research/42");
    expect(
      fetchMock.mock.calls.filter(
        ([path]) => path === "/api/notifications/unread-count",
      ),
    ).toHaveLength(1);
    unmount();
  });

  it("canonicalizes research notification destinations from the document id", async () => {
    const fetchMock = mockApi();
    fetchMock.mockImplementation(async (input: string | URL | Request) => {
      const path = String(input);
      if (path === "/api/notifications/unread-count") return new Response(JSON.stringify({ unread_count: 1 }));
      if (path === "/api/notifications") return new Response(JSON.stringify({ data: [{ ...notification, action_url: "/research/999" }], links: { next: null } }));
      if (path === "/api/notifications/notification-one/read") return new Response(JSON.stringify({ data: { ...notification, read_at: "now" } }));
      if (path === "/api/dashboard") return new Response(JSON.stringify({ data: { schema_version: 1, role: "adviser", sections: [] } }));
      return new Response(null, { status: 404 });
    });
    const navigate = vi.fn();
    render(<Dashboard session={session} navigate={navigate} />);
    await flush();
    fireEvent.click(screen.getByRole("button", { name: "Open notifications" }));
    await flush();
    fireEvent.click(screen.getByText(notification.title));
    await flush();

    expect(navigate).toHaveBeenCalledWith("/research/42");
  });

  it("rejects role-inappropriate application notification paths", async () => {
    const fetchMock = mockApi();
    fetchMock.mockImplementation(async (input: string | URL | Request) => {
      const path = String(input);
      if (path === "/api/notifications/unread-count") return new Response(JSON.stringify({ unread_count: 1 }));
      if (path === "/api/notifications") return new Response(JSON.stringify({ data: [{ ...notification, research_document_id: null, action_url: "/app/admin/users" }], links: { next: null } }));
      if (path === "/api/notifications/notification-one/read") return new Response(JSON.stringify({ data: { ...notification, read_at: "now" } }));
      if (path === "/api/dashboard") return new Response(JSON.stringify({ data: { schema_version: 1, role: "adviser", sections: [] } }));
      return new Response(null, { status: 404 });
    });
    const navigate = vi.fn();
    render(<Dashboard session={session} navigate={navigate} />);
    await flush();
    fireEvent.click(screen.getByRole("button", { name: "Open notifications" }));
    await flush();
    fireEvent.click(screen.getByText(notification.title));
    await flush();

    expect(navigate).not.toHaveBeenCalled();
  });

  it("selects and deletes a notification without opening it", async () => {
    const fetchMock = mockApi();
    const navigate = vi.fn();
    render(<Dashboard session={session} navigate={navigate} />);
    await flush();
    const bell = screen.getByRole("button", { name: "Open notifications" });
    fireEvent.click(bell);
    await flush();

    fireEvent.click(
      screen.getByRole("button", { name: "Select notifications" }),
    );
    fireEvent.click(
      screen.getByRole("checkbox", {
        name: `Select notification: ${notification.title}`,
      }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Delete selected notifications" }),
    );
    await flush();

    const dialog = screen.getByRole("dialog", {
      name: "Delete all notifications?",
    });
    expect(dialog).toHaveTextContent("Delete all notifications?");
    expect(dialog).toHaveTextContent(
      "Are you sure you want to delete all notifications? This action cannot be undone.",
    );
    expect(dialog).not.toHaveTextContent(notification.title);
    expect(fetchMock).not.toHaveBeenCalledWith(
      "/api/notifications/notification-one",
      expect.objectContaining({ method: "DELETE" }),
    );
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Delete All" }),
    );
    await flush();

    expect(screen.getByText("No notifications.")).toBeInTheDocument();
    expect(bell).not.toHaveTextContent("1");
    expect(navigate).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/notifications",
      expect.objectContaining({ method: "DELETE" }),
    );
  });

  it("closes the confirmation without deleting from Cancel and close", async () => {
    mockApi();
    render(<Dashboard session={session} navigate={vi.fn()} />);
    await flush();
    fireEvent.click(screen.getByRole("button", { name: "Open notifications" }));
    await flush();
    fireEvent.click(
      screen.getByRole("button", { name: "Select notifications" }),
    );
    fireEvent.click(
      screen.getByRole("checkbox", {
        name: `Select notification: ${notification.title}`,
      }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Delete selected notifications" }),
    );

    let dialog = screen.getByRole("dialog", {
      name: "Delete all notifications?",
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(
      screen.queryByRole("dialog", { name: "Delete all notifications?" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", {
        name: `Select notification: ${notification.title}`,
      }),
    ).toBeChecked();
    fireEvent.click(
      screen.getByRole("button", { name: "Delete selected notifications" }),
    );
    dialog = screen.getByRole("dialog", { name: "Delete all notifications?" });
    fireEvent.click(
      within(dialog).getByRole("button", {
        name: "Close Delete all notifications?",
      }),
    );
    expect(
      screen.queryByRole("dialog", { name: "Delete all notifications?" }),
    ).not.toBeInTheDocument();
  });

  it("selects and deselects every loaded read and unread notification", async () => {
    const fetchMock = mockApi();
    fetchMock.mockImplementation(async (input, init) => {
      const path = String(input);
      if (path === "/api/notifications/unread-count")
        return new Response(JSON.stringify({ unread_count: 1 }));
      if (path === "/api/notifications")
        return new Response(
          JSON.stringify({
            data: [notification, readNotification],
            links: { next: null },
          }),
        );
      if (path === "/api/dashboard")
        return new Response(
          JSON.stringify({
            data: { schema_version: 1, role: "adviser", sections: [] },
          }),
        );
      return new Response(null, { status: init?.method === "DELETE" ? 204 : 404 });
    });
    render(<Dashboard session={session} navigate={vi.fn()} />);
    await flush();
    fireEvent.click(screen.getByRole("button", { name: "Open notifications" }));
    await flush();
    expect(
      screen.queryByRole("button", { name: "Clear all notifications" }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Select notifications" }));
    fireEvent.click(screen.getByRole("button", { name: "Select all notifications" }));
    expect(screen.getByLabelText("2 selected")).toBeInTheDocument();
    expect(screen.getAllByRole("checkbox")).toHaveLength(2);
    screen.getAllByRole("checkbox").forEach((checkbox) =>
      expect(checkbox).toBeChecked(),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Deselect all notifications" }),
    );
    expect(screen.getByLabelText("0 selected")).toBeInTheDocument();
    screen.getAllByRole("checkbox").forEach((checkbox) =>
      expect(checkbox).not.toBeChecked(),
    );
  });

  it("uses clear all only when every notification remains selected", async () => {
    const fetchMock = mockApi();
    fetchMock.mockImplementation(async (input, init) => {
      const path = String(input);
      if (path === "/api/notifications/unread-count")
        return new Response(JSON.stringify({ unread_count: 1 }));
      if (path === "/api/notifications" && init?.method !== "DELETE")
        return new Response(
          JSON.stringify({ data: [notification, readNotification], links: { next: null } }),
        );
      if (path === "/api/dashboard")
        return new Response(JSON.stringify({ data: { schema_version: 1, role: "adviser", sections: [] } }));
      return new Response(null, { status: 204 });
    });
    render(<Dashboard session={session} navigate={vi.fn()} />);
    await flush();
    fireEvent.click(screen.getByRole("button", { name: "Open notifications" }));
    await flush();
    fireEvent.click(screen.getByRole("button", { name: "Select notifications" }));
    fireEvent.click(screen.getByRole("button", { name: "Select all notifications" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete selected notifications" }));
    const dialog = screen.getByRole("dialog", {
      name: "Delete all notifications?",
    });
    expect(dialog).toHaveTextContent(
      "Are you sure you want to delete all notifications? This action cannot be undone.",
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete All" }));
    await flush();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/notifications",
      expect.objectContaining({ method: "DELETE" }),
    );
    expect(
      fetchMock.mock.calls.some(
        ([path, init]) =>
          String(path).includes("notification-one") && init?.method === "DELETE",
      ),
    ).toBe(false);
    expect(screen.getByText("No notifications.")).toBeInTheDocument();
  });

  it("uses individual deletion for a partial selection", async () => {
    const fetchMock = mockApi();
    fetchMock.mockImplementation(async (input, init) => {
      const path = String(input);
      if (path === "/api/notifications/unread-count")
        return new Response(JSON.stringify({ unread_count: 1 }));
      if (path === "/api/notifications")
        return new Response(JSON.stringify({ data: [notification, readNotification], links: { next: null } }));
      if (path === "/api/dashboard")
        return new Response(JSON.stringify({ data: { schema_version: 1, role: "adviser", sections: [] } }));
      return new Response(null, { status: init?.method === "DELETE" ? 204 : 404 });
    });
    render(<Dashboard session={session} navigate={vi.fn()} />);
    await flush();
    fireEvent.click(screen.getByRole("button", { name: "Open notifications" }));
    await flush();
    fireEvent.click(screen.getByRole("button", { name: "Select notifications" }));
    fireEvent.click(screen.getByRole("checkbox", { name: `Select notification: ${notification.title}` }));
    fireEvent.click(screen.getByRole("button", { name: "Delete selected notifications" }));
    const dialog = screen.getByRole("dialog", { name: "Delete notification?" });
    expect(dialog).toHaveTextContent(
      "Are you sure you want to delete this notification? This action cannot be undone.",
    );
    expect(dialog).not.toHaveTextContent(notification.title);
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
    await flush();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/notifications/notification-one",
      expect.objectContaining({ method: "DELETE" }),
    );
    expect(
      fetchMock.mock.calls.some(
        ([path, init]) => path === "/api/notifications" && init?.method === "DELETE",
      ),
    ).toBe(false);
    expect(screen.getByText(readNotification.title)).toBeInTheDocument();
  });

  it("describes a multiple-notification partial selection without listing titles", async () => {
    const thirdNotification = {
      ...readNotification,
      id: "notification-three",
      title: "Another notification",
    };
    const fetchMock = mockApi();
    fetchMock.mockImplementation(async (input) => {
      const path = String(input);
      if (path === "/api/notifications/unread-count")
        return new Response(JSON.stringify({ unread_count: 1 }));
      if (path === "/api/notifications")
        return new Response(
          JSON.stringify({
            data: [notification, readNotification, thirdNotification],
            links: { next: null },
          }),
        );
      if (path === "/api/dashboard")
        return new Response(
          JSON.stringify({
            data: { schema_version: 1, role: "adviser", sections: [] },
          }),
        );
      return new Response(null, { status: 404 });
    });
    render(<Dashboard session={session} navigate={vi.fn()} />);
    await flush();
    fireEvent.click(screen.getByRole("button", { name: "Open notifications" }));
    await flush();
    fireEvent.click(screen.getByRole("button", { name: "Select notifications" }));
    fireEvent.click(
      screen.getByRole("checkbox", {
        name: `Select notification: ${notification.title}`,
      }),
    );
    fireEvent.click(
      screen.getByRole("checkbox", {
        name: `Select notification: ${readNotification.title}`,
      }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Delete selected notifications" }),
    );

    const dialog = screen.getByRole("dialog", {
      name: "Delete selected notifications?",
    });
    expect(dialog).toHaveTextContent(
      "Are you sure you want to delete these 2 notifications? This action cannot be undone.",
    );
    expect(dialog).not.toHaveTextContent(notification.title);
    expect(dialog).not.toHaveTextContent(readNotification.title);
    expect(within(dialog).getByRole("button", { name: "Delete" })).toBeEnabled();
  });

  it("keeps failed individual deletions selected and prevents duplicate submissions", async () => {
    const fetchMock = mockApi();
    let deleteCalls = 0;
    let resolveDelete: ((response: Response) => void) | undefined;
    fetchMock.mockImplementation(async (input, init) => {
      const path = String(input);
      if (path === "/api/notifications/unread-count")
        return new Response(JSON.stringify({ unread_count: 1 }));
      if (path === "/api/notifications")
        return new Response(JSON.stringify({ data: [notification, readNotification], links: { next: null } }));
      if (path === "/api/dashboard")
        return new Response(JSON.stringify({ data: { schema_version: 1, role: "adviser", sections: [] } }));
      if (path === "/api/notifications/notification-one" && init?.method === "DELETE") {
        deleteCalls += 1;
        return new Promise<Response>((resolve) => {
          resolveDelete = resolve;
        });
      }
      return new Response(null, { status: 404 });
    });
    render(<Dashboard session={session} navigate={vi.fn()} />);
    await flush();
    fireEvent.click(screen.getByRole("button", { name: "Open notifications" }));
    await flush();
    fireEvent.click(screen.getByRole("button", { name: "Select notifications" }));
    fireEvent.click(screen.getByRole("checkbox", { name: `Select notification: ${notification.title}` }));
    fireEvent.click(screen.getByRole("button", { name: "Delete selected notifications" }));
    const deleteButton = within(screen.getByRole("dialog", { name: "Delete notification?" })).getByRole("button", { name: "Delete" });
    fireEvent.click(deleteButton);
    fireEvent.click(deleteButton);
    expect(deleteCalls).toBe(1);
    await act(async () => resolveDelete?.(new Response(JSON.stringify({ error: "DELETE_FAILED" }), { status: 500 })));
    await flush();
    expect(screen.getByRole("dialog", { name: "Delete notification?" })).toBeInTheDocument();
    expect(screen.getByLabelText("1 selected")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Notification could not be deleted");

    fireEvent.click(
      within(screen.getByRole("dialog", { name: "Delete notification?" }))
        .getByRole("button", { name: "Delete" }),
    );
    expect(deleteCalls).toBe(2);

    await act(async () => {
      resolveDelete?.(new Response(null, { status: 204 }));
    });
    await flush();

    expect(screen.queryByText(notification.title)).not.toBeInTheDocument();
    expect(screen.getByText(readNotification.title)).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(
        ([path, init]) => path === "/api/notifications" && init?.method === "DELETE",
      ),
    ).toBe(false);
  });

  it("stops its timer immediately when signing out, before the logout request finishes", async () => {
    mockApi();
    const onLogout = vi.fn(() => new Promise<void>(() => undefined));
    const { unmount } = render(
      <Dashboard session={session} navigate={vi.fn()} onLogout={onLogout} />,
    );
    await flush();
    fireEvent.click(
      screen.getByRole("button", { name: "Open profile for ResearchNAV User" }),
    );
    await flush();
    fireEvent.click(screen.getByRole("button", { name: /Sign out/i }));
    const alertDialog = screen.getByRole("alertdialog", {
      name: "Sign out of ResearchNAV?",
    });
    fireEvent.click(
      within(alertDialog).getByRole("button", { name: "Sign out" }),
    );
    await flush();
    expect(onLogout).toHaveBeenCalledTimes(1);
    await advance(0);
    expect(vi.getTimerCount()).toBe(0);
    unmount();
  });

  it("aborts an on-demand list when the panel closes", async () => {
    const fetchMock = mockApi();
    fetchMock.mockImplementation(async (input) =>
      String(input) === "/api/notifications"
        ? new Promise<Response>(() => undefined)
        : new Response(
            JSON.stringify(
              String(input) === "/api/dashboard"
                ? { data: { schema_version: 1, role: "adviser", sections: [] } }
                : { unread_count: 0 },
            ),
          ),
    );
    const { unmount } = render(
      <Dashboard session={session} navigate={vi.fn()} />,
    );
    await flush();
    fireEvent.click(screen.getByRole("button", { name: "Open notifications" }));
    const listRequest = fetchMock.mock.calls.find(
      ([path]) => path === "/api/notifications",
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Close notifications" }),
    );
    expect(listRequest?.[1]?.signal?.aborted).toBe(true);
    unmount();
  });
});
