import { render, screen, within } from "@testing-library/react";
import { axe } from "jest-axe";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DashboardPage } from "./dashboard-page";

const fetchMock = vi.fn();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  try {
    window.localStorage.clear();
  } catch {
    // ignore — localStorage isn't required for these tests to pass
  }
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

function jsonResponse(status: number, body: unknown) {
  return { status, ok: status >= 200 && status < 300, json: () => Promise.resolve(body) };
}

const alertsOff = {
  onFailure: true,
  onPartialFailure: false,
  email: { enabled: false, smtpProfileId: null, to: "" },
  webhook: { enabled: false, format: "generic", hasUrl: false, urlHost: null },
};
const oneUser = [{ id: "u1" }];

// The two optional checklist items' lookups, which follow the six lists.
function mockOptionalLoad(settings: unknown = alertsOff, users: unknown[] = oneUser) {
  fetchMock.mockResolvedValueOnce(jsonResponse(200, { settings }));
  fetchMock.mockResolvedValueOnce(jsonResponse(200, { users }));
}

// DashboardPage fetches all six lists in parallel on mount, in this order.
function mockEmptyLoad() {
  fetchMock.mockResolvedValueOnce(jsonResponse(200, { sources: [] }));
  fetchMock.mockResolvedValueOnce(jsonResponse(200, { recipients: [] }));
  fetchMock.mockResolvedValueOnce(jsonResponse(200, { groups: [] }));
  fetchMock.mockResolvedValueOnce(jsonResponse(200, { smtpProfiles: [] }));
  fetchMock.mockResolvedValueOnce(jsonResponse(200, { templates: [] }));
  fetchMock.mockResolvedValueOnce(jsonResponse(200, { newsletters: [] }));
  mockOptionalLoad();
}

const exampleNewsletter = {
  id: "n1",
  name: "Weekly digest",
  templateId: null,
  smtpProfileId: "smtp1",
  senderIdentity: null,
  subjectTemplate: "What's new",
  scheduleCron: "0 8 * * MON",
  timezone: "UTC",
  isEnabled: true,
  lookbackDays: 7,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  summary: { sourceCount: 1, recipientCount: 2, nextSendAt: "2026-01-05T08:00:00.000Z", lastRun: null },
};

const exampleSendRun = {
  id: "run1",
  newsletterId: "n1",
  status: "success" as const,
  startedAt: "2026-01-02T00:00:00.000Z",
  finishedAt: "2026-01-02T00:00:05.000Z",
  itemCountIncluded: 4,
  recipientCount: 2,
  error: null,
};

// Every required step is done: one source, one recipient in one group, one
// email server, one newsletter (template stays optional/empty).
function mockCompleteLoad(
  sources: { id: string; name?: string; status: string; lastError?: string | null }[] = [{ id: "s1", status: "ok" }],
  newsletters: unknown[] = [exampleNewsletter],
) {
  fetchMock.mockResolvedValueOnce(jsonResponse(200, { sources }));
  fetchMock.mockResolvedValueOnce(jsonResponse(200, { recipients: [{ id: "r1" }] }));
  fetchMock.mockResolvedValueOnce(jsonResponse(200, { groups: [{ id: "g1" }] }));
  fetchMock.mockResolvedValueOnce(jsonResponse(200, { smtpProfiles: [{ id: "smtp1" }] }));
  fetchMock.mockResolvedValueOnce(jsonResponse(200, { templates: [] }));
  fetchMock.mockResolvedValueOnce(jsonResponse(200, { newsletters }));
  mockOptionalLoad();
  for (let i = 0; i < newsletters.length; i++) {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { sendRuns: i === 0 ? [exampleSendRun] : [] }));
  }
}

function renderDashboard() {
  return render(
    <MemoryRouter>
      <DashboardPage />
    </MemoryRouter>,
  );
}

describe("DashboardPage", () => {
  it("shows the getting-started checklist when nothing is set up yet", async () => {
    mockEmptyLoad();
    renderDashboard();

    expect(await screen.findByText("Getting started")).toBeInTheDocument();
    expect(screen.getByText("Connect a source")).toBeInTheDocument();
    expect(screen.getByText("Create a newsletter")).toBeInTheDocument();
    expect(screen.getAllByText("Optional")).toHaveLength(3);
    expect(screen.getByRole("link", { name: /^Get failure alerts/ })).toHaveAttribute("href", "/settings#alerts");
    expect(screen.getByRole("link", { name: /^Add another admin/ })).toHaveAttribute("href", "/users");
    expect(screen.queryByText("Setup checklist")).not.toBeInTheDocument();
  });

  it("ticks the optional alerts and admin steps once they're set up", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { sources: [] }));
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { recipients: [] }));
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { groups: [] }));
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { smtpProfiles: [] }));
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { templates: [] }));
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { newsletters: [] }));
    mockOptionalLoad({ ...alertsOff, webhook: { ...alertsOff.webhook, enabled: true, hasUrl: true } }, [{ id: "u1" }, { id: "u2" }]);
    renderDashboard();

    expect(await screen.findByRole("link", { name: /^Done:s*Get failure alerts/ })).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: /^Done:s*Add another admin/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^Connect a source/ })).toBeInTheDocument();
  });

  it("drops the checklist once setup is done, and shows what's coming up first (#512)", async () => {
    mockCompleteLoad();
    renderDashboard();

    expect(await screen.findByText("Recent sends")).toBeInTheDocument();
    expect(screen.queryByText("Getting started")).not.toBeInTheDocument();
    expect(screen.queryByText("Connect a source")).not.toBeInTheDocument();

    const comingUp = screen.getByRole("list", { name: "Next sends" });
    expect(within(comingUp).getByRole("link", { name: "Weekly digest" })).toHaveAttribute("href", "/newsletters");
    expect(within(comingUp).getByText("To 2 people")).toBeInTheDocument();
    expect(within(comingUp).getByRole("button", { name: "Preview" })).toBeInTheDocument();
    expect(screen.getByText("Nothing needs attention")).toBeInTheDocument();

    // Coming up comes before the stat tiles.
    const position = screen.getByText("Coming up").compareDocumentPosition(screen.getByText("Sources"));
    expect(position & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText("Recipients")).toBeInTheDocument();
    expect(screen.getByText("Email servers")).toBeInTheDocument();
    expect(screen.getByText("Newsletters")).toBeInTheDocument();

    // The optional steps still undone are listed at the foot.
    expect(screen.getByText("Worth doing")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^Get failure alerts/ })).toHaveAttribute("href", "/settings#alerts");

    // Recent send detail: which newsletter, item/recipient counts, outcome.
    expect(await screen.findByText("Sent")).toBeInTheDocument();
    expect(screen.getByText(/4 items/)).toBeInTheDocument();
    expect(screen.getByText(/2 recipients/)).toBeInTheDocument();
  });

  it("orders Coming up by next send and leaves paused newsletters out", async () => {
    const monthly = {
      ...exampleNewsletter,
      id: "n2",
      name: "Monthly roundup",
      smtpProfileId: null,
      summary: { ...exampleNewsletter.summary, nextSendAt: "2026-01-03T08:00:00.000Z" },
    };
    const paused = { ...exampleNewsletter, id: "n3", name: "Old digest", isEnabled: false, summary: { ...exampleNewsletter.summary, nextSendAt: null } };
    mockCompleteLoad(undefined, [exampleNewsletter, monthly, paused]);
    renderDashboard();

    const comingUp = await screen.findByRole("list", { name: "Next sends" });
    const names = within(comingUp).getAllByRole("link").map((link) => link.textContent);
    expect(names).toEqual(["Monthly roundup", "Weekly digest"]);
    expect(within(comingUp).getByText(/Won't send: no email server/)).toBeInTheDocument();
    expect(screen.getByText("1 paused newsletter isn't shown.")).toBeInTheDocument();
  });

  it("lists failed sends, broken sources and newsletters that won't send under Needs attention", async () => {
    const failed = {
      ...exampleNewsletter,
      summary: {
        ...exampleNewsletter.summary,
        lastRun: { id: "run9", status: "failed", startedAt: "2026-01-02T08:00:00.000Z", finishedAt: null, itemCountIncluded: 3, recipientCount: 2 },
      },
    };
    const noSources = { ...exampleNewsletter, id: "n2", name: "Books weekly", summary: { ...exampleNewsletter.summary, sourceCount: 0 } };
    mockCompleteLoad([{ id: "s1", name: "Home Plex", status: "error", lastError: "connect ECONNREFUSED" }], [failed, noSources]);
    renderDashboard();

    const list = await screen.findByRole("list", { name: "Needs attention" });
    const items = within(list).getAllByRole("listitem").map((item) => item.textContent);
    expect(items[0]).toMatch(/^Weekly digest: the last send failed/);
    expect(items[1]).toMatch(/^Home Plex can't be readconnect ECONNREFUSEDOpen Sources$/);
    expect(items[2]).toMatch(/^Books weekly won't send: no sourcesOpen Newsletters$/);
    expect(within(list).getByRole("link", { name: "See its history" })).toHaveAttribute("href", "/newsletters");
  });

  // #332: an untested source isn't a connected one.
  it("says All connected only when every source has passed a test", async () => {
    mockCompleteLoad();
    const first = renderDashboard();
    expect(await screen.findByText("All connected")).toBeInTheDocument();
    first.unmount();

    mockCompleteLoad([
      { id: "s1", status: "ok" },
      { id: "s2", status: "unconfigured" },
      { id: "s3", status: "unconfigured" },
    ]);
    const second = renderDashboard();
    expect(await screen.findByText("2 not yet tested")).toBeInTheDocument();
    expect(screen.queryByText("All connected")).not.toBeInTheDocument();
    second.unmount();

    // A failing source matters more than an untested one.
    mockCompleteLoad([
      { id: "s1", status: "error" },
      { id: "s2", status: "unconfigured" },
    ]);
    renderDashboard();
    expect(await screen.findByText("1 needs attention")).toBeInTheDocument();
  });

  it("has no accessibility violations in the getting-started state", async () => {
    mockEmptyLoad();
    const { container } = renderDashboard();
    await screen.findByText("Getting started");
    expect(await axe(container)).toHaveNoViolations();
  });

  it("has no accessibility violations in the completed state", async () => {
    mockCompleteLoad();
    const { container } = renderDashboard();
    await screen.findByText("Coming up");
    expect(await axe(container)).toHaveNoViolations();
  });
});
