import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ConfirmHost } from "@/components/confirm-dialog";
import { Toaster } from "@/components/ui/toaster";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { NewslettersPage } from "./newsletters-page";
import { selectOption } from "@/test/select";
import { chooseFromMore } from "@/test/more-menu";

function renderPage() {
  return render(
    <MemoryRouter>
      <NewslettersPage />
    </MemoryRouter>,
  );
}

const fetchMock = vi.fn();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

// The latest save. A save also reloads the rows' status lines (#512), so
// it isn't always the very last request.
function lastPatch() {
  return fetchMock.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === "PATCH").at(-1);
}

function jsonResponse(status: number, body: unknown) {
  return { status, ok: status >= 200 && status < 300, json: () => Promise.resolve(body) };
}

const weeklyDigest = {
  id: "n1",
  name: "Weekly digest",
  templateId: null,
  smtpProfileId: null,
  senderIdentity: null,
  subjectTemplate: "",
  scheduleCron: "0 8 * * 1",
  timezone: "UTC",
  isEnabled: true,
  lookbackDays: 7,
  skipWhenEmpty: false,
  showOnceAcrossServers: false,
  emailFont: "ubuntu",
  introText: null,
  footerNote: null,
  ctas: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const tautulliSource = {
  id: "src1",
  name: "Home Tautulli",
  kind: "tautulli",
  baseUrl: "http://localhost:8181",
  status: "ok" as const,
  lastCheckedAt: null,
  lastError: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  mediaKinds: ["movie", "tv_episode", "tv_season"],
  defaultMediaKinds: ["movie", "tv_episode", "tv_season"],
};

const everyoneGroup = {
  id: "g1",
  name: "Everyone",
  description: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const primarySmtpProfile = {
  id: "smtp1",
  name: "Primary",
  host: "smtp.example.com",
  port: 587,
  secure: false,
  hasAuth: true,
  defaultFromName: "LatestArr",
  defaultFromEmail: "noreply@example.com",
  allowAnyFrom: false,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const secondarySmtpProfile = { ...primarySmtpProfile, id: "smtp2", name: "Secondary" };

const weeklyLayoutTemplate = {
  id: "t1",
  name: "Weekly Layout",
  mode: "code" as const,
  settings: null,
  compiledMjml: "<mjml><mj-body></mj-body></mjml>",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

function baseRoutes(overrides: Record<string, unknown> = {}) {
  return {
    "/api/newsletters": jsonResponse(200, { newsletters: [] }),
    "/api/sources": jsonResponse(200, { sources: [] }),
    "/api/recipient-groups": jsonResponse(200, { groups: [] }),
    "/api/smtp-profiles": jsonResponse(200, { smtpProfiles: [] }),
    ...overrides,
  };
}

function mockRoutes(routes: Record<string, unknown>) {
  fetchMock.mockImplementation((url: string) => {
    if (url in routes) return Promise.resolve(routes[url]);
    throw new Error(`Unexpected fetch to ${url}`);
  });
}

describe("NewslettersPage", () => {
  it("shows the empty state", async () => {
    mockRoutes(baseRoutes());
    renderPage();
    expect(await screen.findByText("No newsletters yet")).toBeInTheDocument();
  });

  it("lists a newsletter with its schedule humanized instead of the raw cron", async () => {
    mockRoutes(baseRoutes({ "/api/newsletters": jsonResponse(200, { newsletters: [weeklyDigest] }) }));
    renderPage();

    expect(await screen.findByText("Weekly digest")).toBeInTheDocument();
    // weeklyDigest.scheduleCron is "0 8 * * 1" — weekly, Monday, 08:00 UTC —
    // and should read as a frequency badge plus a "day, time" sentence, not
    // the literal cron string.
    expect(screen.getByText("Weekly")).toBeInTheDocument();
    expect(screen.getByText("Monday, 8:00 AM")).toBeInTheDocument();
    expect(screen.queryByText(/0 8 \* \* 1/)).not.toBeInTheDocument();
  });

  it("falls back to the raw cron string for a schedule the simple picker can't express", async () => {
    const customSchedule = { ...weeklyDigest, scheduleCron: "*/15 * * * *" };
    mockRoutes(baseRoutes({ "/api/newsletters": jsonResponse(200, { newsletters: [customSchedule] }) }));
    renderPage();

    expect(await screen.findByText("Weekly digest")).toBeInTheDocument();
    expect(screen.getByText("Custom")).toBeInTheDocument();
    expect(screen.getByText("*/15 * * * *")).toBeInTheDocument();
  });

  // The Add newsletter dialog mounts several real Radix Selects (Repeats,
  // Timezone, email server) even though this test never opens one — on a
  // busy CI runner just mounting them was enough to blow past the 5s
  // default, so this gets an explicit timeout too.
  it(
    "adds a newsletter through the dialog",
    async () => {
      const user = userEvent.setup();
      mockRoutes(baseRoutes());
      renderPage();
      await screen.findByText("No newsletters yet");

      await user.click(screen.getByRole("button", { name: "Add newsletter" }));
      const dialog = await screen.findByRole("dialog");
      await user.type(within(dialog).getByLabelText("Name"), "Weekly digest");

      fetchMock.mockResolvedValueOnce(jsonResponse(201, { newsletter: weeklyDigest }));
      await user.click(within(dialog).getByRole("button", { name: "Add newsletter" }));

      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(screen.getByText("Weekly digest")).toBeInTheDocument();

      const [, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit];
      const body = JSON.parse(init.body as string);
      // Default simple schedule: weekly, Monday, 08:00, the browser's own
      // timezone (whatever that resolves to on the machine running the test).
      expect(body.scheduleCron).toBe("0 8 * * 1");
      expect(body.timezone).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone);
    },
    60000,
  );

  // The Repeats <Select> is a real Radix dropdown now, not a native
  // <select> — jsdom's lack of real layout/pointer-capture support makes
  // the *next* async Testing Library call after opening/closing one
  // noticeably slower to settle than in a real browser (measured ~35-45s
  // locally, but CI's runners show much wider variance under load — one
  // otherwise-identical sibling test measured 70s+ on a busy CI run), so
  // these get a generous explicit timeout rather than the 5s default.
  it(
    "builds a daily cron expression from the simple schedule picker",
    async () => {
      const user = userEvent.setup();
      mockRoutes(baseRoutes());
      renderPage();
      await screen.findByText("No newsletters yet");

      await user.click(screen.getByRole("button", { name: "Add newsletter" }));
      const dialog = await screen.findByRole("dialog");
      await user.type(within(dialog).getByLabelText("Name"), "Daily digest");
      selectOption(within(dialog).getByLabelText("Repeats"), "Every day");
      fireEvent.change(within(dialog).getByLabelText("At"), { target: { value: "09:15" } });

      fetchMock.mockResolvedValueOnce(jsonResponse(201, { newsletter: weeklyDigest }));
      await user.click(within(dialog).getByRole("button", { name: "Add newsletter" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

      const [, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit];
      expect(JSON.parse(init.body as string).scheduleCron).toBe("15 9 * * *");
    },
    150000,
  );

  it(
    "builds a monthly cron expression from the simple schedule picker",
    async () => {
      const user = userEvent.setup();
      mockRoutes(baseRoutes());
      renderPage();
      await screen.findByText("No newsletters yet");

      await user.click(screen.getByRole("button", { name: "Add newsletter" }));
      const dialog = await screen.findByRole("dialog");
      await user.type(within(dialog).getByLabelText("Name"), "Monthly digest");
      selectOption(within(dialog).getByLabelText("Repeats"), "Every month");
      await user.clear(within(dialog).getByLabelText("On day of the month"));
      await user.type(within(dialog).getByLabelText("On day of the month"), "5");

      fetchMock.mockResolvedValueOnce(jsonResponse(201, { newsletter: weeklyDigest }));
      await user.click(within(dialog).getByRole("button", { name: "Add newsletter" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

      const [, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit];
      expect(JSON.parse(init.body as string).scheduleCron).toBe("0 8 5 * *");
    },
    150000,
  );

  // Like "adds a newsletter through the dialog" above, this mounts the Add
  // newsletter dialog's several Radix Selects without ever opening one —
  // observed to occasionally exceed the 5s default under CI runner
  // contention (never under normal load), so it gets the same explicit
  // timeout as that test rather than the default.
  it(
    "switches to a custom cron expression and submits it as-is",
    async () => {
      const user = userEvent.setup();
      mockRoutes(baseRoutes());
      renderPage();
      await screen.findByText("No newsletters yet");

      await user.click(screen.getByRole("button", { name: "Add newsletter" }));
      const dialog = await screen.findByRole("dialog");
      await user.type(within(dialog).getByLabelText("Name"), "Custom schedule");
      await user.click(within(dialog).getByRole("button", { name: "Use a custom cron expression" }));
      const cronInput = within(dialog).getByLabelText("Cron expression");
      await user.clear(cronInput);
      await user.type(cronInput, "*/15 * * * *");

      fetchMock.mockResolvedValueOnce(jsonResponse(201, { newsletter: weeklyDigest }));
      await user.click(within(dialog).getByRole("button", { name: "Add newsletter" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

      const [, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit];
      expect(JSON.parse(init.body as string).scheduleCron).toBe("*/15 * * * *");
    },
    60000,
  );

  it(
    "changes the timezone in the add dialog",
    async () => {
      const user = userEvent.setup();
      mockRoutes(baseRoutes());
      renderPage();
      await screen.findByText("No newsletters yet");

      await user.click(screen.getByRole("button", { name: "Add newsletter" }));
      const dialog = await screen.findByRole("dialog");
      await user.type(within(dialog).getByLabelText("Name"), "Winnipeg digest");
      selectOption(within(dialog).getByLabelText("Timezone"), "America/Winnipeg");

      fetchMock.mockResolvedValueOnce(jsonResponse(201, { newsletter: weeklyDigest }));
      await user.click(within(dialog).getByRole("button", { name: "Add newsletter" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

      const [, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit];
      expect(JSON.parse(init.body as string).timezone).toBe("America/Winnipeg");
    },
    150000,
  );

  // #512: the dialog picks sources and groups itself, with every source
  // and the first group ticked, and connects them once the newsletter exists.
  it(
    "connects the ticked sources and groups when adding a newsletter",
    async () => {
      const user = userEvent.setup();
      const jellyfin = { ...tautulliSource, id: "src2", name: "Jellyfin", kind: "jellyfin" };
      const family = { ...everyoneGroup, id: "g2", name: "Family" };
      const routes: Record<string, unknown> = baseRoutes({
        "/api/sources": jsonResponse(200, { sources: [tautulliSource, jellyfin] }),
        "/api/recipient-groups": jsonResponse(200, { groups: [everyoneGroup, family] }),
      });
      mockRoutes(routes);
      render(
        <MemoryRouter>
          <NewslettersPage />
          <Toaster />
        </MemoryRouter>,
      );
      await screen.findByText("No newsletters yet");

      await user.click(screen.getByRole("button", { name: "Add newsletter" }));
      const dialog = await screen.findByRole("dialog");
      const sources = within(dialog).getByRole("group", { name: "Sources" });
      const sendTo = within(dialog).getByRole("group", { name: "Send to" });
      expect(within(sources).getByLabelText("Home Tautulli")).toBeChecked();
      expect(within(sources).getByLabelText("Jellyfin")).toBeChecked();
      expect(within(sendTo).getByLabelText("Everyone")).toBeChecked();
      expect(within(sendTo).getByLabelText("Family")).not.toBeChecked();
      expect(within(dialog).getByLabelText("Include items added in the last")).toHaveValue(7);

      await user.click(within(sources).getByLabelText("Jellyfin"));
      await user.type(within(dialog).getByLabelText("Name"), "Weekly digest");

      routes["/api/newsletters"] = jsonResponse(200, { newsletters: [weeklyDigest] });
      routes["/api/newsletters/n1/sources"] = jsonResponse(201, {});
      routes["/api/newsletters/n1/recipient-groups"] = jsonResponse(201, {});
      fetchMock.mockResolvedValueOnce(jsonResponse(201, { newsletter: weeklyDigest }));
      await user.click(within(dialog).getByRole("button", { name: "Add newsletter" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

      const posts = fetchMock.mock.calls
        .filter(([, init]) => (init as RequestInit | undefined)?.method === "POST")
        .map(([url, init]) => [url, JSON.parse((init as RequestInit).body as string)]);
      expect(posts).toEqual([
        ["/api/newsletters", expect.objectContaining({ name: "Weekly digest" })],
        ["/api/newsletters/n1/sources", { sourceConnectionId: "src1" }],
        ["/api/newsletters/n1/recipient-groups", { groupId: "g1" }],
      ]);
      expect((await screen.findAllByText("Newsletter added")).length).toBeGreaterThan(0);
    },
    60000,
  );

  it(
    "says which links failed when the newsletter was added but a source wasn't connected",
    async () => {
      const user = userEvent.setup();
      const routes: Record<string, unknown> = baseRoutes({
        "/api/sources": jsonResponse(200, { sources: [tautulliSource] }),
      });
      mockRoutes(routes);
      render(
        <MemoryRouter>
          <NewslettersPage />
          <Toaster />
        </MemoryRouter>,
      );
      await screen.findByText("No newsletters yet");

      await user.click(screen.getByRole("button", { name: "Add newsletter" }));
      const dialog = await screen.findByRole("dialog");
      expect(within(dialog).getByText(/No recipient groups yet/)).toBeInTheDocument();
      await user.type(within(dialog).getByLabelText("Name"), "Weekly digest");

      routes["/api/newsletters/n1/sources"] = jsonResponse(409, { error: "Conflict" });
      fetchMock.mockResolvedValueOnce(jsonResponse(201, { newsletter: weeklyDigest }));
      await user.click(within(dialog).getByRole("button", { name: "Add newsletter" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

      expect(await screen.findByText("Newsletter added, but not everything was connected")).toBeInTheDocument();
      expect(screen.getByText("Couldn't connect Home Tautulli. Open Weekly digest to try again.")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Weekly digest.*Last 7 days/, expanded: false })).toBeInTheDocument();
    },
    60000,
  );

  it("defaults the Add newsletter dialog's timezone to the browser's detected zone", async () => {
    const user = userEvent.setup();
    const dtfSpy = vi
      .spyOn(Intl, "DateTimeFormat")
      .mockImplementation(
        () => ({ resolvedOptions: () => ({ timeZone: "America/Winnipeg" }) }) as unknown as Intl.DateTimeFormat,
      );
    mockRoutes(baseRoutes());
    renderPage();
    await screen.findByText("No newsletters yet");

    await user.click(screen.getByRole("button", { name: "Add newsletter" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByLabelText("Timezone")).toHaveTextContent("America/Winnipeg");

    dtfSpy.mockRestore();
  });

  it("falls back to UTC when the browser reports a zone outside the supported list", async () => {
    const user = userEvent.setup();
    const dtfSpy = vi
      .spyOn(Intl, "DateTimeFormat")
      .mockImplementation(
        () => ({ resolvedOptions: () => ({ timeZone: "Not/AZone" }) }) as unknown as Intl.DateTimeFormat,
      );
    mockRoutes(baseRoutes());
    renderPage();
    await screen.findByText("No newsletters yet");

    await user.click(screen.getByRole("button", { name: "Add newsletter" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByLabelText("Timezone")).toHaveTextContent("UTC");

    dtfSpy.mockRestore();
  });

  it("auto-selects the sole email server in the Add newsletter dialog", async () => {
    const user = userEvent.setup();
    mockRoutes(baseRoutes({ "/api/smtp-profiles": jsonResponse(200, { smtpProfiles: [primarySmtpProfile] }) }));
    renderPage();
    await screen.findByText("No newsletters yet");

    await user.click(screen.getByRole("button", { name: "Add newsletter" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByLabelText("Email server")).toHaveTextContent("Primary");
  });

  it("leaves the email server unselected in the Add newsletter dialog when there are no profiles yet", async () => {
    const user = userEvent.setup();
    mockRoutes(baseRoutes());
    renderPage();
    await screen.findByText("No newsletters yet");

    await user.click(screen.getByRole("button", { name: "Add newsletter" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByLabelText("Email server")).toHaveValue("");
  });

  it("leaves the email server unselected in the Add newsletter dialog when there are multiple profiles", async () => {
    const user = userEvent.setup();
    mockRoutes(
      baseRoutes({
        "/api/smtp-profiles": jsonResponse(200, { smtpProfiles: [primarySmtpProfile, secondarySmtpProfile] }),
      }),
    );
    renderPage();
    await screen.findByText("No newsletters yet");

    await user.click(screen.getByRole("button", { name: "Add newsletter" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByLabelText("Email server")).toHaveValue("");
  });

  it("groups delivery fields under a labeled section in the Add newsletter dialog", async () => {
    const user = userEvent.setup();
    mockRoutes(baseRoutes());
    renderPage();
    await screen.findByText("No newsletters yet");

    await user.click(screen.getByRole("button", { name: "Add newsletter" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Delivery")).toBeInTheDocument();
    expect(within(dialog).getByText("Schedule")).toBeInTheDocument();
  });

  it("toggles enabled via the switch", async () => {
    const user = userEvent.setup();
    mockRoutes(baseRoutes({ "/api/newsletters": jsonResponse(200, { newsletters: [weeklyDigest] }) }));
    renderPage();
    await screen.findByText("Weekly digest");

    // The Enabled switch stays on the collapsed row, unrelated to the
    // Details/History tabs — no need to expand the newsletter first.
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { newsletter: { ...weeklyDigest, isEnabled: false } }));
    // Its label says the state it's in (#332).
    expect(screen.getByRole("switch", { name: "Scheduled" })).toBeChecked();
    await user.click(screen.getByRole("switch"));

    const [, init] = lastPatch() as [string, RequestInit];
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(init.body as string)).toEqual({ isEnabled: false });
    expect(await screen.findByRole("switch", { name: "Paused" })).not.toBeChecked();
  });

  describe("status line (#512)", () => {
    const ready = {
      ...weeklyDigest,
      smtpProfileId: "s1",
      summary: {
        sourceCount: 1,
        recipientCount: 4,
        nextSendAt: "2026-12-21T08:00:00.000Z",
        lastRun: {
          id: "run1",
          status: "failed",
          startedAt: "2026-12-18T08:00:00.000Z",
          finishedAt: "2026-12-18T08:00:05.000Z",
          itemCountIncluded: 3,
          recipientCount: 4,
        },
      },
    };

    it("shows the next send, and the last one, which opens History", async () => {
      const user = userEvent.setup();
      mockRoutes(
        baseRoutes({
          "/api/newsletters": jsonResponse(200, { newsletters: [ready] }),
          "/api/newsletters/n1": jsonResponse(200, { newsletter: ready, sources: [], recipientGroups: [] }),
          "/api/newsletters/n1/send-runs": jsonResponse(200, { sendRuns: [] }),
        }),
      );
      renderPage();

      const next = await screen.findByText(/^Next send/);
      expect(next.querySelector("time")).toHaveAttribute("datetime", "2026-12-21T08:00:00.000Z");
      expect(screen.queryByText(/Won't send/)).not.toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: /^Last send: Failed/ }));
      expect(await screen.findByRole("tab", { name: "History", selected: true })).toBeInTheDocument();
    });

    it("warns when it can't send, in place of the next send", async () => {
      mockRoutes(
        baseRoutes({
          "/api/newsletters": jsonResponse(200, {
            newsletters: [
              { ...ready, smtpProfileId: null, summary: { ...ready.summary, recipientCount: 0, lastRun: null } },
            ],
          }),
        }),
      );
      renderPage();

      expect(await screen.findByText("Won't send: no email server and no recipients")).toBeInTheDocument();
      expect(screen.queryByText(/^Next send/)).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /^Last send/ })).not.toBeInTheDocument();
    });

    it("says so when it's scheduled but can't send", async () => {
      const user = userEvent.setup();
      const paused = { ...weeklyDigest, isEnabled: false };
      mockRoutes(baseRoutes({ "/api/newsletters": jsonResponse(200, { newsletters: [paused] }) }));
      render(
        <MemoryRouter>
          <NewslettersPage />
          <Toaster />
        </MemoryRouter>,
      );
      // Toasts from earlier tests can still be showing, so look for the switch.
      const toggle = await screen.findByRole("switch", { name: "Paused" });

      fetchMock.mockResolvedValueOnce(jsonResponse(200, { newsletter: { ...paused, isEnabled: true } }));
      await user.click(toggle);
      expect(await screen.findByText("Scheduled, but it won't send yet")).toBeInTheDocument();
      expect(screen.getByText("It has no email server.")).toBeInTheDocument();
    });
  });

  it(
    "expands a newsletter, links a source and a group, and sends now",
    async () => {
      const user = userEvent.setup();
      mockRoutes(
        baseRoutes({
          "/api/newsletters": jsonResponse(200, { newsletters: [weeklyDigest] }),
          "/api/sources": jsonResponse(200, { sources: [tautulliSource] }),
          "/api/recipient-groups": jsonResponse(200, { groups: [everyoneGroup] }),
          "/api/newsletters/n1": jsonResponse(200, {
            newsletter: weeklyDigest,
            sources: [],
            recipientGroups: [],
          }),
          "/api/newsletters/n1/send-runs": jsonResponse(200, { sendRuns: [] }),
        }),
      );
      renderPage();
      await screen.findByText("Weekly digest");

      await user.click(screen.getByRole("button", { name: /Weekly digest.*Last 7 days/, expanded: false }));
      expect(await screen.findByText("No sources linked yet.")).toBeInTheDocument();

      // History is a separate tab now, holding only the send-run list.
      await user.click(screen.getByRole("tab", { name: "History" }));
      expect(await screen.findByText("No sends yet.")).toBeInTheDocument();
      await user.click(screen.getByRole("tab", { name: "Details" }));

      fetchMock.mockResolvedValueOnce({ status: 204, ok: true, json: () => Promise.resolve(undefined) });
      selectOption(screen.getByLabelText("Add a source to this newsletter"), "Home Tautulli");
      await user.click(screen.getAllByRole("button", { name: "Add" })[0]!);
      expect(await screen.findByLabelText("Remove Home Tautulli from newsletter")).toBeInTheDocument();

      fetchMock.mockResolvedValueOnce({ status: 204, ok: true, json: () => Promise.resolve(undefined) });
      selectOption(screen.getByLabelText("Add a recipient group to this newsletter"), "Everyone");
      await user.click(screen.getByRole("button", { name: "Add" }));
      expect(await screen.findByLabelText("Remove Everyone from newsletter")).toBeInTheDocument();

      fetchMock.mockResolvedValueOnce(jsonResponse(200, { sendRunId: "run1" }));
      await user.click(screen.getByRole("button", { name: "Send now" }));
      expect(await screen.findByText("Send started.")).toBeInTheDocument();
    },
    // Two separate Select-then-userEvent-click sequences in one test, each
    // of which costs the ~30-40s jsdom/userEvent settling delay described
    // above — see the testTimeout comment in vitest.config.ts.
    240000,
  );

  // #391: both are linked on purpose, and each new item is listed once.
  it("says each item is listed once when a newsletter links both Plex and Tautulli", async () => {
    const user = userEvent.setup();
    const linked = { ...tautulliSource, mediaTypeFilter: null, libraryFilter: null };
    const plex = { ...linked, id: "s-plex", name: "Home Plex", kind: "plex" };
    const detail = (sources: unknown[]) =>
      jsonResponse(200, { newsletter: weeklyDigest, sources, recipientGroups: [] });
    const routes = (sources: unknown[]) =>
      baseRoutes({
        "/api/newsletters": jsonResponse(200, { newsletters: [weeklyDigest] }),
        "/api/sources": jsonResponse(200, { sources: [tautulliSource] }),
        "/api/newsletters/n1": detail(sources),
        "/api/newsletters/n1/send-runs": jsonResponse(200, { sendRuns: [] }),
      });

    mockRoutes(routes([linked]));
    const { unmount } = renderPage();
    await user.click(await screen.findByRole("button", { name: /Weekly digest.*Last 7 days/, expanded: false }));
    await screen.findByLabelText("Remove Home Tautulli from newsletter");
    expect(screen.queryByText(/each new item is listed once/)).not.toBeInTheDocument();
    unmount();

    mockRoutes(routes([linked, plex]));
    renderPage();
    await user.click(await screen.findByRole("button", { name: /Weekly digest.*Last 7 days/, expanded: false }));
    expect(await screen.findByText(/each new item is listed once, with Plex's details and links/)).toBeInTheDocument();
  });

  // #354: music stays off until it's ticked, per source.
  it("chooses what each source includes, saving each change", async () => {
    const user = userEvent.setup();
    const plex = {
      ...tautulliSource,
      id: "s-plex",
      name: "Home Plex",
      kind: "plex",
      mediaKinds: ["movie", "tv_episode", "tv_season", "album"],
      defaultMediaKinds: ["movie", "tv_episode", "tv_season"],
      mediaTypeFilter: null,
      libraryFilter: null,
    };
    const romm = {
      ...tautulliSource,
      id: "s-romm",
      name: "Games",
      kind: "romm",
      mediaKinds: ["game"],
      defaultMediaKinds: ["game"],
      mediaTypeFilter: null,
      libraryFilter: null,
    };
    const routes: Record<string, unknown> = baseRoutes({
      "/api/newsletters": jsonResponse(200, { newsletters: [weeklyDigest] }),
      "/api/newsletters/n1": jsonResponse(200, { newsletter: weeklyDigest, sources: [plex, romm], recipientGroups: [] }),
      "/api/newsletters/n1/send-runs": jsonResponse(200, { sendRuns: [] }),
      "/api/newsletters/n1/sources/s-plex": { status: 204, ok: true, json: () => Promise.resolve(undefined) },
    });
    mockRoutes(routes);
    const { container } = renderPage();
    await user.click(await screen.findByRole("button", { name: /Weekly digest.*Last 7 days/, expanded: false }));

    const includes = await screen.findByRole("group", { name: "What Home Plex includes" });
    const button = (name: string) => within(includes).getByRole("button", { name });
    expect(button("Movies")).toHaveAttribute("aria-pressed", "true");
    expect(button("TV")).toHaveAttribute("aria-pressed", "true");
    expect(button("Music")).toHaveAttribute("aria-pressed", "false");
    // One kind only: nothing to choose.
    expect(screen.queryByRole("group", { name: "What Games includes" })).not.toBeInTheDocument();

    const patches = () =>
      fetchMock.mock.calls.filter(([url, init]) => url === "/api/newsletters/n1/sources/s-plex" && init?.method === "PATCH");
    await user.click(button("Music"));
    await waitFor(() => expect(button("Music")).toHaveAttribute("aria-pressed", "true"));
    expect(JSON.parse(patches().at(-1)![1].body)).toEqual({ mediaTypeFilter: ["movie", "tv_episode", "tv_season", "album"] });
    // Said inline, like the panel's other fields, not as a toast.
    expect(screen.getByRole("status")).toHaveTextContent("Saved");

    // Back to just the defaults: follows them again.
    await user.click(button("Music"));
    await waitFor(() => expect(button("Music")).toHaveAttribute("aria-pressed", "false"));
    expect(JSON.parse(patches().at(-1)![1].body)).toEqual({ mediaTypeFilter: null });

    // The last kind left on can't be turned off.
    await user.click(button("TV"));
    await waitFor(() => expect(button("TV")).toHaveAttribute("aria-pressed", "false"));
    expect(JSON.parse(patches().at(-1)![1].body)).toEqual({ mediaTypeFilter: ["movie"] });
    expect(button("Movies")).toBeDisabled();

    expect(await axe(container)).toHaveNoViolations();
  });

  it("says inline when a change to what a source includes isn't saved", async () => {
    const user = userEvent.setup();
    const plex = {
      ...tautulliSource,
      id: "s-plex",
      name: "Home Plex",
      kind: "plex",
      mediaKinds: ["movie", "tv_episode", "tv_season", "album"],
      defaultMediaKinds: ["movie", "tv_episode", "tv_season"],
      mediaTypeFilter: null,
      libraryFilter: null,
    };
    mockRoutes(
      baseRoutes({
        "/api/newsletters": jsonResponse(200, { newsletters: [weeklyDigest] }),
        "/api/newsletters/n1": jsonResponse(200, { newsletter: weeklyDigest, sources: [plex], recipientGroups: [] }),
        "/api/newsletters/n1/send-runs": jsonResponse(200, { sendRuns: [] }),
        "/api/newsletters/n1/sources/s-plex": jsonResponse(400, { error: "\"Home Plex\" doesn't have album" }),
      }),
    );
    renderPage();
    await user.click(await screen.findByRole("button", { name: /Weekly digest.*Last 7 days/, expanded: false }));
    const includes = await screen.findByRole("group", { name: "What Home Plex includes" });
    await user.click(within(includes).getByRole("button", { name: "Music" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't change what Home Plex includes: \"Home Plex\" doesn't have album");
    expect(within(includes).getByRole("button", { name: "Music" })).toHaveAttribute("aria-pressed", "false");
  });

  // #483: a private library (a 4K copy, or one kept to yourself) can be left out.
  describe("which libraries a source reads", () => {
    const plex = {
      ...tautulliSource,
      id: "s-plex",
      name: "Home Plex",
      kind: "plex",
      mediaKinds: ["movie", "tv_episode", "tv_season", "album"],
      defaultMediaKinds: ["movie", "tv_episode", "tv_season"],
      libraryChoice: true,
      mediaTypeFilter: null,
      libraryFilter: null as string[] | null,
    };
    const books = { ...plex, id: "s-books", name: "Books", kind: "booklore", mediaKinds: ["book"], defaultMediaKinds: ["book"], libraryChoice: false };
    const libraries = [
      { id: "1", name: "Movies", kind: "movie" },
      { id: "2", name: "Movies 4K", kind: "movie" },
      { id: "3", name: "TV Shows", kind: "tv_episode" },
    ];
    const ok204 = { status: 204, ok: true, json: () => Promise.resolve(undefined) };
    const patches = () =>
      fetchMock.mock.calls.filter(([url, init]) => url === "/api/newsletters/n1/sources/s-plex" && init?.method === "PATCH");

    async function open(routes: Record<string, unknown>) {
      const user = userEvent.setup();
      mockRoutes(
        baseRoutes({
          "/api/newsletters": jsonResponse(200, { newsletters: [weeklyDigest] }),
          "/api/newsletters/n1": jsonResponse(200, { newsletter: weeklyDigest, sources: [plex, books], recipientGroups: [] }),
          "/api/newsletters/n1/send-runs": jsonResponse(200, { sendRuns: [] }),
          ...routes,
        }),
      );
      renderPage();
      await user.click(await screen.findByRole("button", { name: /Weekly digest.*Last 7 days/, expanded: false }));
      await screen.findByLabelText("Remove Home Plex from newsletter");
      return user;
    }
    const change = () => screen.getByRole("button", { name: "Change which libraries this newsletter reads from Home Plex" });

    it("reads all of them until some are chosen, and saves the choice", async () => {
      const user = await open({
        "/api/sources/s-plex/libraries": jsonResponse(200, { libraries }),
        "/api/newsletters/n1/sources/s-plex": ok204,
      });
      expect(screen.getByText("All libraries")).toBeInTheDocument();
      // A source that reads every library whatever is chosen has no choice.
      expect(screen.queryByRole("button", { name: /libraries this newsletter reads from Books/ })).not.toBeInTheDocument();

      await user.click(change());
      const panel = await screen.findByRole("dialog", { name: "Libraries from Home Plex" });
      await within(panel).findByRole("checkbox", { name: "Movies 4K" });
      expect(within(panel).getByRole("radio", { name: /All libraries/ })).toBeChecked();
      expect(within(panel).getByRole("checkbox", { name: "Movies 4K" })).toBeDisabled();
      expect(await axe(panel)).toHaveNoViolations();

      await user.click(within(panel).getByRole("radio", { name: /Only these/ }));
      await user.click(within(panel).getByRole("checkbox", { name: "Movies" }));
      await user.click(within(panel).getByRole("checkbox", { name: "TV Shows" }));
      await user.click(within(panel).getByRole("button", { name: "Save" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(JSON.parse(patches().at(-1)![1].body)).toEqual({ libraryFilter: ["1", "3"] });
      expect(screen.getByText("Only 2 libraries")).toBeInTheDocument();
      expect(screen.getByRole("status")).toHaveTextContent("Saved");

      // Opens on what's saved; nothing ticked can't be saved.
      await user.click(change());
      const again = await screen.findByRole("dialog", { name: "Libraries from Home Plex" });
      expect(await within(again).findByRole("checkbox", { name: "Movies" })).toBeChecked();
      expect(within(again).getByRole("checkbox", { name: "Movies 4K" })).not.toBeChecked();
      await user.click(within(again).getByRole("checkbox", { name: "Movies" }));
      await user.click(within(again).getByRole("checkbox", { name: "TV Shows" }));
      expect(within(again).getByRole("button", { name: "Save" })).toBeDisabled();
      expect(within(again).getByText("Tick at least one library, or choose All libraries.")).toBeInTheDocument();

      // Back to all of them.
      await user.click(within(again).getByRole("radio", { name: /All libraries/ }));
      await user.click(within(again).getByRole("button", { name: "Save" }));
      await waitFor(() => expect(screen.getByText("All libraries")).toBeInTheDocument());
      expect(JSON.parse(patches().at(-1)![1].body)).toEqual({ libraryFilter: null });
    });

    it("says a Plex server and its Tautulli keep to each other's choice", async () => {
      const tautulli = { ...plex, id: "s-taut", name: "Home Tautulli", kind: "tautulli" };
      const user = userEvent.setup();
      mockRoutes(
        baseRoutes({
          "/api/newsletters": jsonResponse(200, { newsletters: [weeklyDigest] }),
          "/api/newsletters/n1": jsonResponse(200, { newsletter: weeklyDigest, sources: [plex, tautulli], recipientGroups: [] }),
          "/api/newsletters/n1/send-runs": jsonResponse(200, { sendRuns: [] }),
          "/api/sources/s-plex/libraries": jsonResponse(200, { libraries }),
        }),
      );
      renderPage();
      await user.click(await screen.findByRole("button", { name: /Weekly digest.*Last 7 days/, expanded: false }));
      await user.click(await screen.findByRole("button", { name: "Change which libraries this newsletter reads from Home Plex" }));
      const panel = await screen.findByRole("dialog", { name: "Libraries from Home Plex" });
      expect(
        within(panel).getByText("If Home Tautulli reads the same server, only libraries chosen on both are read, there and here."),
      ).toBeInTheDocument();
    });

    // #392: Plex and Jellyfin over the same files.
    it("offers to show each item once when two sources are linked, saving straight away", async () => {
      const jellyfin = { ...plex, id: "s-jf", name: "Jellyfin", kind: "jellyfin" };
      const user = userEvent.setup();
      const routes = baseRoutes({
        "/api/newsletters": jsonResponse(200, { newsletters: [weeklyDigest] }),
        "/api/newsletters/n1": jsonResponse(200, { newsletter: weeklyDigest, sources: [plex, jellyfin], recipientGroups: [] }),
        "/api/newsletters/n1/send-runs": jsonResponse(200, { sendRuns: [] }),
      });
      fetchMock.mockImplementation((url: string, init?: RequestInit) => {
        if (url === "/api/newsletters/n1" && init?.method === "PATCH") {
          return Promise.resolve(jsonResponse(200, { newsletter: { ...weeklyDigest, ...JSON.parse(String(init.body)) } }));
        }
        if (url in routes) return Promise.resolve((routes as Record<string, unknown>)[url]);
        throw new Error(`Unexpected fetch to ${url}`);
      });
      renderPage();
      await user.click(await screen.findByRole("button", { name: /Weekly digest.*Last 7 days/, expanded: false }));
      const toggle = await screen.findByRole("switch", { name: "Show each item once across servers" });
      expect(toggle).not.toBeChecked();
      await user.click(toggle);
      await waitFor(() => expect(toggle).toBeChecked());
      const patch = fetchMock.mock.calls.find(([url, init]) => url === "/api/newsletters/n1" && init?.method === "PATCH");
      expect(JSON.parse(patch![1].body)).toEqual({ showOnceAcrossServers: true });
    });

    it("can still go back to all of them when the libraries can't be listed, and stays open when a save fails", async () => {
      plex.libraryFilter = ["1"];
      try {
        const user = await open({
          "/api/sources/s-plex/libraries": jsonResponse(502, { error: "Plex didn't answer" }),
          "/api/newsletters/n1/sources/s-plex": jsonResponse(400, { error: "nope" }),
        });
        expect(screen.getByText("Only 1 library")).toBeInTheDocument();
        await user.click(change());
        const panel = await screen.findByRole("dialog", { name: "Libraries from Home Plex" });
        expect(await within(panel).findByRole("alert")).toHaveTextContent("Couldn't get Home Plex's libraries: Plex didn't answer");
        expect(within(panel).getByRole("button", { name: "Save" })).toBeDisabled();

        await user.click(within(panel).getByRole("radio", { name: /All libraries/ }));
        await user.click(within(panel).getByRole("button", { name: "Save" }));
        expect(await within(panel).findByText("Couldn't save: nope")).toBeInTheDocument();
        expect(screen.getByRole("dialog", { name: "Libraries from Home Plex" })).toBeInTheDocument();
        expect(screen.getByText("Only 1 library")).toBeInTheDocument();
      } finally {
        plex.libraryFilter = null;
      }
    });
  });

  it("sends now from the collapsed row, without expanding it first", async () => {
    const user = userEvent.setup();
    mockRoutes(baseRoutes({ "/api/newsletters": jsonResponse(200, { newsletters: [weeklyDigest] }) }));
    renderPage();
    await screen.findByText("Weekly digest");

    expect(screen.queryByLabelText("Name")).not.toBeInTheDocument();

    fetchMock.mockResolvedValueOnce(jsonResponse(200, { sendRunId: "run1" }));
    await user.click(screen.getByRole("button", { name: "Send now" }));

    expect(await screen.findByText("Send started.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Name")).not.toBeInTheDocument();
  });

  it("shows the send-now error when the newsletter is misconfigured", async () => {
    const user = userEvent.setup();
    mockRoutes(
      baseRoutes({
        "/api/newsletters": jsonResponse(200, { newsletters: [weeklyDigest] }),
        "/api/newsletters/n1": jsonResponse(200, {
          newsletter: weeklyDigest,
          sources: [],
          recipientGroups: [],
        }),
        "/api/newsletters/n1/send-runs": jsonResponse(200, { sendRuns: [] }),
      }),
    );
    renderPage();
    await screen.findByText("Weekly digest");
    await user.click(screen.getByRole("button", { name: /Weekly digest.*Last 7 days/, expanded: false }));
    await screen.findByLabelText("Name");

    fetchMock.mockResolvedValueOnce(
      jsonResponse(400, { error: "Newsletter has no email server configured" }),
    );
    await user.click(screen.getByRole("button", { name: "Send now" }));

    expect(await screen.findByText("Newsletter has no email server configured")).toBeInTheDocument();
  });

  it("shows a specific send-now failure message inline immediately, not a generic Internal Server Error", async () => {
    const user = userEvent.setup();
    mockRoutes(
      baseRoutes({
        "/api/newsletters": jsonResponse(200, { newsletters: [weeklyDigest] }),
        "/api/newsletters/n1": jsonResponse(200, {
          newsletter: weeklyDigest,
          sources: [],
          recipientGroups: [],
        }),
        "/api/newsletters/n1/send-runs": jsonResponse(200, { sendRuns: [] }),
      }),
    );
    renderPage();
    await screen.findByText("Weekly digest");
    await user.click(screen.getByRole("button", { name: /Weekly digest.*Last 7 days/, expanded: false }));
    await screen.findByLabelText("Name");

    fetchMock.mockResolvedValueOnce(
      jsonResponse(502, {
        error: "Could not reach one of this newsletter's connected sources (fetch failed)",
      }),
    );
    await user.click(screen.getByRole("button", { name: "Send now" }));

    expect(
      await screen.findByText("Could not reach one of this newsletter's connected sources (fetch failed)"),
    ).toBeInTheDocument();
    expect(screen.queryByText("Internal Server Error")).not.toBeInTheDocument();
  });

  it("shows a loading state on Send now while the request is in flight", async () => {
    const user = userEvent.setup();
    mockRoutes(
      baseRoutes({
        "/api/newsletters": jsonResponse(200, { newsletters: [weeklyDigest] }),
        "/api/newsletters/n1": jsonResponse(200, {
          newsletter: weeklyDigest,
          sources: [],
          recipientGroups: [],
        }),
        "/api/newsletters/n1/send-runs": jsonResponse(200, { sendRuns: [] }),
      }),
    );
    renderPage();
    await screen.findByText("Weekly digest");
    await user.click(screen.getByRole("button", { name: /Weekly digest.*Last 7 days/, expanded: false }));
    await screen.findByLabelText("Name");

    let resolveSend!: (value: unknown) => void;
    fetchMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveSend = resolve;
        }),
    );
    const sendButton = screen.getByRole("button", { name: "Send now" });
    await user.click(sendButton);
    expect(sendButton).toBeDisabled();

    resolveSend(jsonResponse(200, { sendRunId: "run1" }));
    await waitFor(() => expect(sendButton).not.toBeDisabled());
  });

  it("refreshes send history right after Send now resolves, without a page reload", async () => {
    const user = userEvent.setup();
    mockRoutes(
      baseRoutes({
        "/api/newsletters": jsonResponse(200, { newsletters: [weeklyDigest] }),
        "/api/newsletters/n1": jsonResponse(200, {
          newsletter: weeklyDigest,
          sources: [],
          recipientGroups: [],
        }),
        "/api/newsletters/n1/send-runs": jsonResponse(200, { sendRuns: [] }),
      }),
    );
    renderPage();
    await screen.findByText("Weekly digest");
    await user.click(screen.getByRole("button", { name: /Weekly digest.*Last 7 days/, expanded: false }));
    await screen.findByLabelText("Name");

    fetchMock.mockResolvedValueOnce(jsonResponse(200, { sendRunId: "run1" }));
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, {
        sendRuns: [
          {
            id: "run1",
            newsletterId: "n1",
            status: "success",
            startedAt: "2026-01-02T00:00:00.000Z",
            finishedAt: "2026-01-02T00:00:05.000Z",
            itemCountIncluded: 3,
            recipientCount: 2,
            error: null,
          },
        ],
      }),
    );
    // "Send now" lives in the Details tab; the refreshed run it triggers
    // shows up in the separate History tab.
    await user.click(screen.getByRole("button", { name: "Send now" }));
    await user.click(screen.getByRole("tab", { name: "History" }));

    expect(await screen.findByText(/3 items/)).toBeInTheDocument();
    expect(screen.queryByText("No sends yet.")).not.toBeInTheDocument();
  });

  it("visually distinguishes an empty successful send from a real one in send history", async () => {
    const user = userEvent.setup();
    mockRoutes(
      baseRoutes({
        "/api/newsletters": jsonResponse(200, { newsletters: [weeklyDigest] }),
        "/api/newsletters/n1": jsonResponse(200, {
          newsletter: weeklyDigest,
          sources: [],
          recipientGroups: [],
        }),
        "/api/newsletters/n1/send-runs": jsonResponse(200, {
          sendRuns: [
            {
              id: "run-empty",
              newsletterId: "n1",
              status: "success",
              startedAt: "2026-01-01T00:00:00.000Z",
              finishedAt: "2026-01-01T00:00:01.000Z",
              itemCountIncluded: 0,
              recipientCount: 0,
              error: null,
            },
          ],
        }),
      }),
    );
    renderPage();
    await screen.findByText("Weekly digest");
    await user.click(screen.getByRole("button", { name: /Weekly digest.*Last 7 days/, expanded: false }));
    await user.click(screen.getByRole("tab", { name: "History" }));

    expect(await screen.findByText("Sent (empty)")).toBeInTheDocument();
    expect(screen.queryByText("Sent")).not.toBeInTheDocument();
  });

  it("shows a real send's included items and per-recipient results when Details is opened", async () => {
    const user = userEvent.setup();
    mockRoutes(
      baseRoutes({
        "/api/newsletters": jsonResponse(200, { newsletters: [weeklyDigest] }),
        "/api/newsletters/n1": jsonResponse(200, {
          newsletter: weeklyDigest,
          sources: [],
          recipientGroups: [],
        }),
        "/api/newsletters/n1/send-runs": jsonResponse(200, {
          sendRuns: [
            {
              id: "run1",
              newsletterId: "n1",
              status: "success",
              startedAt: "2026-01-01T00:00:00.000Z",
              finishedAt: "2026-01-01T00:00:01.000Z",
              itemCountIncluded: 1,
              recipientCount: 1,
              error: null,
              itemsSnapshot: [{ title: "Some Movie", kind: "movie" }],
            },
          ],
        }),
        "/api/newsletters/n1/send-runs/run1/recipients": jsonResponse(200, {
          recipients: [
            {
              recipientId: "r1",
              email: "person@example.com",
              displayName: "Person",
              status: "sent",
              error: null,
            },
          ],
        }),
      }),
    );
    const { container } = renderPage();
    await screen.findByText("Weekly digest");
    await user.click(screen.getByRole("button", { name: /Weekly digest.*Last 7 days/, expanded: false }));
    await user.click(screen.getByRole("tab", { name: "History" }));
    await screen.findByText("Sent");

    await user.click(screen.getByRole("button", { name: "Show send details" }));

    expect(await screen.findByText("Some Movie")).toBeInTheDocument();
    expect(await screen.findByText("Person")).toBeInTheDocument();
    // The run says Sent, and so does the one person in it.
    expect(screen.getAllByText("Sent")).toHaveLength(2);

    const viewCopyLink = screen.getByRole("link", { name: "View a copy of this send" });
    expect(viewCopyLink).toHaveAttribute("href", "/api/newsletters/n1/send-runs/run1/html");
    expect(viewCopyLink).toHaveAttribute("target", "_blank");

    expect(await axe(container)).toHaveNoViolations();
  });

  it(
    "creates a newsletter with a template selected in the dialog",
    async () => {
      const user = userEvent.setup();
      mockRoutes(baseRoutes({ "/api/templates": jsonResponse(200, { templates: [weeklyLayoutTemplate] }) }));
      renderPage();
      await screen.findByText("No newsletters yet");

      await user.click(screen.getByRole("button", { name: "Add newsletter" }));
      const dialog = await screen.findByRole("dialog");
      await user.type(within(dialog).getByLabelText("Name"), "Weekly digest");
      selectOption(within(dialog).getByLabelText("Design"), "Weekly Layout");

      fetchMock.mockResolvedValueOnce(jsonResponse(201, { newsletter: { ...weeklyDigest, templateId: "t1" } }));
      await user.click(within(dialog).getByRole("button", { name: "Add newsletter" }));

      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      const [, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit];
      expect(JSON.parse(init.body as string)).toMatchObject({ templateId: "t1" });
    },
    150000,
  );

  it(
    "changes and then unsets an existing newsletter's design",
    async () => {
      const user = userEvent.setup();
      mockRoutes(
        baseRoutes({
          "/api/newsletters": jsonResponse(200, { newsletters: [weeklyDigest] }),
          "/api/templates": jsonResponse(200, { templates: [weeklyLayoutTemplate] }),
          "/api/newsletters/n1": jsonResponse(200, {
            newsletter: weeklyDigest,
            sources: [],
            recipientGroups: [],
          }),
          "/api/newsletters/n1/send-runs": jsonResponse(200, { sendRuns: [] }),
        }),
      );
      renderPage();
      await screen.findByText("Weekly digest");
      await user.click(screen.getByRole("button", { name: /Weekly digest.*Last 7 days/, expanded: false }));
      await screen.findByLabelText("Design");

      fetchMock.mockResolvedValueOnce(jsonResponse(200, { newsletter: { ...weeklyDigest, templateId: "t1" } }));
      selectOption(screen.getByLabelText("Design"), "Weekly Layout");
      let [, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit];
      expect(JSON.parse(init.body as string)).toEqual({ templateId: "t1" });
      expect(await screen.findByRole("link", { name: "Edit design" })).toHaveAttribute("href", "/designs/t1");
      expect(await screen.findByText("Saved")).toBeInTheDocument();

      fetchMock.mockResolvedValueOnce(jsonResponse(200, { newsletter: { ...weeklyDigest, templateId: null } }));
      selectOption(screen.getByLabelText("Design"), "Default");
      [, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit];
      expect(JSON.parse(init.body as string)).toEqual({ templateId: null });
      expect(await screen.findByRole("link", { name: "Manage designs" })).toHaveAttribute("href", "/designs");
    },
    // Two selectOption calls, each followed by an async `findBy`/`waitFor`
    // — see the testTimeout comment in vitest.config.ts.
    240000,
  );

  it("leaves the font, intro, footer note, and buttons to the design", async () => {
    const user = userEvent.setup();
    mockRoutes(
      baseRoutes({
        "/api/newsletters": jsonResponse(200, { newsletters: [weeklyDigest] }),
        "/api/templates": jsonResponse(200, { templates: [weeklyLayoutTemplate] }),
        "/api/newsletters/n1": jsonResponse(200, { newsletter: weeklyDigest, sources: [], recipientGroups: [] }),
        "/api/newsletters/n1/send-runs": jsonResponse(200, { sendRuns: [] }),
      }),
    );
    renderPage();
    await screen.findByText("Weekly digest");
    await user.click(screen.getByRole("button", { name: /Weekly digest.*Last 7 days/, expanded: false }));

    expect(await screen.findByText(/Default has no intro or buttons/)).toBeInTheDocument();
    expect(screen.queryByLabelText("Font")).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Intro/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add button" })).not.toBeInTheDocument();
  });

  it("prefills the Details tab with the existing schedule parsed into simple mode", async () => {
    const user = userEvent.setup();
    mockRoutes(
      baseRoutes({
        "/api/newsletters": jsonResponse(200, { newsletters: [weeklyDigest] }),
        "/api/newsletters/n1": jsonResponse(200, { newsletter: weeklyDigest, sources: [], recipientGroups: [] }),
        "/api/newsletters/n1/send-runs": jsonResponse(200, { sendRuns: [] }),
      }),
    );
    renderPage();
    await screen.findByText("Weekly digest");

    // Opening a newsletter (expanding its row) lands on the Details tab,
    // which now holds the name/schedule fields that used to live only in
    // a separate "Edit newsletter" dialog.
    await user.click(screen.getByRole("button", { name: /Weekly digest.*Last 7 days/, expanded: false }));
    expect(await screen.findByLabelText("Name")).toHaveValue("Weekly digest");
    // weeklyDigest.scheduleCron is "0 8 * * 1" — weekly, Monday, 08:00.
    expect(screen.getByLabelText("Repeats")).toHaveTextContent("Every week");
    expect(screen.getByLabelText("At")).toHaveValue("08:00");
    expect(screen.getByLabelText("On")).toHaveTextContent("Monday");
    expect(screen.getByLabelText("Timezone")).toHaveTextContent("UTC");
    expect(screen.queryByLabelText("Cron expression")).not.toBeInTheDocument();

    // The editor's sections are named groups, and the half that saves by
    // itself says so (#332).
    expect(within(screen.getByRole("group", { name: "Schedule" })).getByLabelText("Repeats")).toBeInTheDocument();
    expect(within(screen.getByRole("group", { name: "Delivery" })).getByLabelText("Include items added in the last")).toBeInTheDocument();
    expect(await screen.findByRole("group", { name: "Content" })).toHaveTextContent("Changes here save as you make them.");
  });

  // Clears two fields and types a 20-character address: about 2s alone, and
  // over the 5s default on a busy runner (5.2s on Node 24 in CI).
  it("sets, changes and clears From name and Reply-to, keeping a From address set elsewhere (#489)", async () => {
    const user = userEvent.setup();
    const withSender = {
      ...weeklyDigest,
      smtpProfileId: "smtp1",
      senderIdentity: { fromName: "Movie Night", fromEmail: "films@example.com", replyTo: "alex@example.com" },
    };
    mockRoutes(
      baseRoutes({
        "/api/newsletters": jsonResponse(200, { newsletters: [withSender] }),
        "/api/smtp-profiles": jsonResponse(200, { smtpProfiles: [primarySmtpProfile] }),
        "/api/newsletters/n1": jsonResponse(200, { newsletter: withSender, sources: [], recipientGroups: [] }),
        "/api/newsletters/n1/send-runs": jsonResponse(200, { sendRuns: [] }),
      }),
    );
    renderPage();
    await screen.findByText("Weekly digest");
    await user.click(screen.getByRole("button", { name: /Weekly digest.*Last 7 days/, expanded: false }));

    const delivery = await screen.findByRole("group", { name: "Delivery" });
    const fromName = within(delivery).getByLabelText("From name (optional)");
    const replyTo = within(delivery).getByLabelText("Reply-to (optional)");
    expect(fromName).toHaveValue("Movie Night");
    expect(fromName).toHaveAttribute("placeholder", "LatestArr");
    expect(replyTo).toHaveValue("alex@example.com");

    await user.clear(fromName);
    await user.clear(replyTo);
    await user.type(replyTo, "requests@example.com");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([, init]) => (init as RequestInit | undefined)?.method === "PATCH")).toBe(true),
    );
    const [, init] = fetchMock.mock.calls.find(([, init]) => (init as RequestInit | undefined)?.method === "PATCH")!;
    expect(JSON.parse((init as RequestInit).body as string).senderIdentity).toEqual({
      fromEmail: "films@example.com",
      replyTo: "requests@example.com",
    });
  }, 20_000);

  // Opens a dialog and two selects: over the 5s default on a busy runner.
  it("sets a From address at the email server's domain, and says when another domain won't be accepted (#491)", async () => {
    const user = userEvent.setup();
    const withServer = { ...weeklyDigest, smtpProfileId: "smtp1" };
    mockRoutes(
      baseRoutes({
        "/api/newsletters": jsonResponse(200, { newsletters: [withServer] }),
        "/api/smtp-profiles": jsonResponse(200, { smtpProfiles: [primarySmtpProfile] }),
        "/api/newsletters/n1": jsonResponse(200, { newsletter: withServer, sources: [], recipientGroups: [] }),
        "/api/newsletters/n1/send-runs": jsonResponse(200, { sendRuns: [] }),
      }),
    );
    renderPage();
    await screen.findByText("Weekly digest");
    await user.click(screen.getByRole("button", { name: /Weekly digest.*Last 7 days/, expanded: false }));

    const delivery = await screen.findByRole("group", { name: "Delivery" });
    const fromEmail = within(delivery).getByLabelText("From address (optional)");
    expect(fromEmail).toHaveAttribute("placeholder", "noreply@example.com");

    await user.type(fromEmail, "films@elsewhere.example");
    expect(fromEmail).toHaveAttribute("aria-invalid", "true");
    expect(within(delivery).getByText(/Primary only sends from addresses at example.com/)).toBeInTheDocument();

    await user.clear(fromEmail);
    await user.type(fromEmail, "films@example.com");
    expect(fromEmail).not.toHaveAttribute("aria-invalid");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(lastPatch()).toBeDefined());
    const [, init] = lastPatch()!;
    expect(JSON.parse((init as RequestInit).body as string).senderIdentity).toEqual({ fromEmail: "films@example.com" });
  }, 20_000);

  it("keeps a From address saved at another domain, with a deliverability warning (#491)", async () => {
    const user = userEvent.setup();
    const legacy = { ...weeklyDigest, smtpProfileId: "smtp1", senderIdentity: { fromEmail: "films@elsewhere.example" } };
    mockRoutes(
      baseRoutes({
        "/api/newsletters": jsonResponse(200, { newsletters: [legacy] }),
        "/api/smtp-profiles": jsonResponse(200, { smtpProfiles: [primarySmtpProfile] }),
        "/api/newsletters/n1": jsonResponse(200, { newsletter: legacy, sources: [], recipientGroups: [] }),
        "/api/newsletters/n1/send-runs": jsonResponse(200, { sendRuns: [] }),
      }),
    );
    renderPage();
    await screen.findByText("Weekly digest");
    await user.click(screen.getByRole("button", { name: /Weekly digest.*Last 7 days/, expanded: false }));

    const delivery = await screen.findByRole("group", { name: "Delivery" });
    expect(within(delivery).getByLabelText("From address (optional)")).toHaveValue("films@elsewhere.example");
    expect(within(delivery).getByText(/fails SPF, DKIM and DMARC checks/)).toBeInTheDocument();
    expect(within(delivery).getByLabelText("From address (optional)")).not.toHaveAttribute("aria-invalid");
  });

  it("offers From name and Reply-to when creating a newsletter, with the email server's defaults as placeholders", async () => {
    const user = userEvent.setup();
    mockRoutes(
      baseRoutes({
        "/api/smtp-profiles": jsonResponse(200, { smtpProfiles: [primarySmtpProfile] }),
      }),
    );
    renderPage();
    await screen.findByText("No newsletters yet");
    await user.click(screen.getByRole("button", { name: "Add newsletter" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByLabelText("From name (optional)")).toHaveAttribute("placeholder", "LatestArr");
    expect(within(dialog).getByLabelText("Reply-to (optional)")).toHaveAttribute("placeholder", "noreply@example.com");
  });

  it("falls back to advanced mode in the Details tab for a cron pattern the simple picker can't express", async () => {
    const user = userEvent.setup();
    const customSchedule = { ...weeklyDigest, scheduleCron: "*/15 * * * *" };
    mockRoutes(
      baseRoutes({
        "/api/newsletters": jsonResponse(200, { newsletters: [customSchedule] }),
        "/api/newsletters/n1": jsonResponse(200, {
          newsletter: customSchedule,
          sources: [],
          recipientGroups: [],
        }),
        "/api/newsletters/n1/send-runs": jsonResponse(200, { sendRuns: [] }),
      }),
    );
    renderPage();
    await screen.findByText("Weekly digest");

    await user.click(screen.getByRole("button", { name: /Weekly digest.*Last 7 days/, expanded: false }));
    expect(await screen.findByLabelText("Cron expression")).toHaveValue("*/15 * * * *");
    expect(screen.queryByLabelText("Repeats")).not.toBeInTheDocument();
  });

  it(
    "edits a newsletter's schedule and saves from the Details tab",
    async () => {
      const user = userEvent.setup();
      mockRoutes(
        baseRoutes({
          "/api/newsletters": jsonResponse(200, { newsletters: [weeklyDigest] }),
          "/api/newsletters/n1": jsonResponse(200, { newsletter: weeklyDigest, sources: [], recipientGroups: [] }),
          "/api/newsletters/n1/send-runs": jsonResponse(200, { sendRuns: [] }),
        }),
      );
      renderPage();
      await screen.findByText("Weekly digest");

      await user.click(screen.getByRole("button", { name: /Weekly digest.*Last 7 days/, expanded: false }));
      await screen.findByLabelText("Name");
      selectOption(screen.getByLabelText("Repeats"), "Every day");
      fireEvent.change(screen.getByLabelText("At"), { target: { value: "10:30" } });

      fetchMock.mockResolvedValueOnce(
        jsonResponse(200, { newsletter: { ...weeklyDigest, scheduleCron: "30 10 * * *" } }),
      );
      // Enabled only once something has changed (#295), and disabled again once saved.
      expect(screen.getByText("Unsaved changes")).toBeInTheDocument();
      const saveButton = screen.getByRole("button", { name: "Save changes" });
      await user.click(saveButton);
      await waitFor(() => expect(screen.queryByText("Unsaved changes")).not.toBeInTheDocument());
      expect(saveButton).toBeDisabled();

      const [, init] = lastPatch() as [string, RequestInit];
      expect(init.method).toBe("PATCH");
      expect(JSON.parse(init.body as string)).toMatchObject({
        name: "Weekly digest",
        scheduleCron: "30 10 * * *",
        timezone: "UTC",
      });
    },
    150000,
  );

  it(
    "saves the skip-when-empty option with the rest of the Details form",
    async () => {
      const user = userEvent.setup();
      mockRoutes(
        baseRoutes({
          "/api/newsletters": jsonResponse(200, { newsletters: [weeklyDigest] }),
          "/api/newsletters/n1": jsonResponse(200, { newsletter: weeklyDigest, sources: [], recipientGroups: [] }),
          "/api/newsletters/n1/send-runs": jsonResponse(200, { sendRuns: [] }),
        }),
      );
      renderPage();
      await screen.findByText("Weekly digest");
      await user.click(screen.getByRole("button", { name: /Weekly digest.*Last 7 days/, expanded: false }));

      const toggle = await screen.findByRole("switch", { name: "Skip scheduled sends when there's nothing new" });
      expect(toggle).toHaveAttribute("aria-checked", "false");
      await user.click(toggle);

      fetchMock.mockResolvedValueOnce(jsonResponse(200, { newsletter: { ...weeklyDigest, skipWhenEmpty: true } }));
      // Enabled only once something has changed (#295), and disabled again once saved.
      expect(screen.getByText("Unsaved changes")).toBeInTheDocument();
      const saveButton = screen.getByRole("button", { name: "Save changes" });
      await user.click(saveButton);
      await waitFor(() => expect(screen.queryByText("Unsaved changes")).not.toBeInTheDocument());
      expect(saveButton).toBeDisabled();

      const [, init] = lastPatch() as [string, RequestInit];
      expect(JSON.parse(init.body as string)).toMatchObject({ skipWhenEmpty: true });
    },
    150000,
  );

  it("previews the next issue in a sandboxed frame and sends a test to one address", async () => {
    const user = userEvent.setup();
    mockRoutes(
      baseRoutes({
        "/api/newsletters": jsonResponse(200, { newsletters: [weeklyDigest] }),
        "/api/newsletters/n1/preview": jsonResponse(200, {
          subject: "Weekly digest",
          html: "<html><body><p>Some Movie</p></body></html>",
          items: [{ title: "Some Movie", kind: "movie" }],
        }),
        "/api/newsletters/n1/send-test": jsonResponse(200, { messageId: "test-1" }),
      }),
    );
    renderPage();
    await screen.findByText("Weekly digest");

    await user.click(screen.getByRole("button", { name: "Preview" }));
    const dialog = await screen.findByRole("dialog", { name: "Preview: Weekly digest" });
    expect(await within(dialog).findByText("1 item from the last 7 days.")).toBeInTheDocument();
    const frame = within(dialog).getByTitle("Email preview for Weekly digest");
    expect(frame).toHaveAttribute("srcdoc", "<html><body><p>Some Movie</p></body></html>");
    expect(frame).toHaveAttribute("sandbox", "allow-popups allow-popups-to-escape-sandbox");

    await user.type(within(dialog).getByLabelText("Send a test to"), "me@example.com");
    await user.click(within(dialog).getByRole("button", { name: "Send test" }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/newsletters/n1/send-test",
        expect.objectContaining({ method: "POST", body: JSON.stringify({ to: "me@example.com" }) }),
      ),
    );
    expect(fetchMock).not.toHaveBeenCalledWith("/api/newsletters/n1/send-now", expect.anything());
  });

  it("shows why a preview couldn't be built", async () => {
    const user = userEvent.setup();
    mockRoutes(
      baseRoutes({
        "/api/newsletters": jsonResponse(200, { newsletters: [weeklyDigest] }),
        "/api/newsletters/n1/preview": jsonResponse(502, {
          error: "Could not reach one of this newsletter's connected sources (fetch failed)",
        }),
      }),
    );
    renderPage();
    await screen.findByText("Weekly digest");

    await user.click(screen.getByRole("button", { name: "Preview" }));
    const dialog = await screen.findByRole("dialog");
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Could not reach one of this newsletter's connected sources");
  });

  it("has no accessibility violations with the preview open", async () => {
    const user = userEvent.setup();
    mockRoutes(
      baseRoutes({
        "/api/newsletters": jsonResponse(200, { newsletters: [weeklyDigest] }),
        "/api/newsletters/n1/preview": jsonResponse(200, { subject: "Weekly digest", html: "<p>Hi</p>", items: [] }),
      }),
    );
    renderPage();
    await screen.findByText("Weekly digest");
    await user.click(screen.getByRole("button", { name: "Preview" }));
    const dialog = await screen.findByRole("dialog");
    await within(dialog).findByText("Nothing new in the lookback window.");
    // The iframe holds the email itself, not app UI, and jsdom can't host
    // axe inside frames.
    expect(await axe(document.body, { iframes: false })).toHaveNoViolations();
  });

  it("deletes a newsletter after confirmation", async () => {
    const user = userEvent.setup();
    mockRoutes(baseRoutes({ "/api/newsletters": jsonResponse(200, { newsletters: [weeklyDigest] }) }));
    renderPage();
    await screen.findByText("Weekly digest");

    render(<ConfirmHost />);
    await chooseFromMore(user, "Weekly digest", "Delete…");
    // The dialog says what goes with it.
    expect(await screen.findByRole("alertdialog", { name: "Delete Weekly digest?" })).toHaveTextContent("Its schedule and send history are deleted with it.");
    fetchMock.mockResolvedValueOnce({ status: 204, ok: true, json: () => Promise.resolve(undefined) });
    await user.click(screen.getByRole("button", { name: "Delete newsletter" }));

    await waitFor(() => expect(screen.queryByText("Weekly digest")).not.toBeInTheDocument());
    expect(screen.getByText("No newsletters yet")).toBeInTheDocument();
  });

  it("has no accessibility violations in the empty state", async () => {
    mockRoutes(baseRoutes());
    const { container } = renderPage();
    await screen.findByText("No newsletters yet");

    expect(await axe(container)).toHaveNoViolations();
  });

  it("has no accessibility violations with an expanded newsletter", async () => {
    const user = userEvent.setup();
    mockRoutes(
      baseRoutes({
        "/api/newsletters": jsonResponse(200, { newsletters: [weeklyDigest] }),
        "/api/templates": jsonResponse(200, { templates: [weeklyLayoutTemplate] }),
        "/api/newsletters/n1": jsonResponse(200, {
          newsletter: weeklyDigest,
          sources: [],
          recipientGroups: [],
        }),
        "/api/newsletters/n1/send-runs": jsonResponse(200, { sendRuns: [] }),
      }),
    );
    const { container } = renderPage();
    await screen.findByText("Weekly digest");
    await user.click(screen.getByRole("button", { name: /Weekly digest.*Last 7 days/, expanded: false }));
    await screen.findByLabelText("Design");

    expect(await axe(container)).toHaveNoViolations();

    // The History tab has its own content (the send-run list); check it too.
    await user.click(screen.getByRole("tab", { name: "History" }));
    await screen.findByText("No sends yet.");
    expect(await axe(container)).toHaveNoViolations();
  });

  it("switches between the Details and History tabs by click", async () => {
    const user = userEvent.setup();
    mockRoutes(
      baseRoutes({
        "/api/newsletters": jsonResponse(200, { newsletters: [weeklyDigest] }),
        "/api/newsletters/n1": jsonResponse(200, { newsletter: weeklyDigest, sources: [], recipientGroups: [] }),
        "/api/newsletters/n1/send-runs": jsonResponse(200, { sendRuns: [] }),
      }),
    );
    renderPage();
    await screen.findByText("Weekly digest");
    await user.click(screen.getByRole("button", { name: /Weekly digest.*Last 7 days/, expanded: false }));

    // Details is the default tab and holds every editable field — the
    // send-run list stays out of it entirely.
    expect(await screen.findByLabelText("Name")).toBeInTheDocument();
    expect(screen.queryByText("No sends yet.")).not.toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "History" }));
    expect(await screen.findByText("No sends yet.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Name")).not.toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Details" }));
    expect(await screen.findByLabelText("Name")).toBeInTheDocument();
  });

  it("moves between the Details and History tabs with the arrow keys", async () => {
    const user = userEvent.setup();
    mockRoutes(
      baseRoutes({
        "/api/newsletters": jsonResponse(200, { newsletters: [weeklyDigest] }),
        "/api/newsletters/n1": jsonResponse(200, { newsletter: weeklyDigest, sources: [], recipientGroups: [] }),
        "/api/newsletters/n1/send-runs": jsonResponse(200, { sendRuns: [] }),
      }),
    );
    renderPage();
    await screen.findByText("Weekly digest");
    await user.click(screen.getByRole("button", { name: /Weekly digest.*Last 7 days/, expanded: false }));
    await screen.findByLabelText("Name");

    await user.click(screen.getByRole("tab", { name: "Details" }));
    await user.keyboard("{ArrowRight}");

    expect(screen.getByRole("tab", { name: "History" })).toHaveFocus();
    expect(await screen.findByText("No sends yet.")).toBeInTheDocument();
  });

  it(
    "has no accessibility violations with the add-newsletter dialog open",
    async () => {
      const user = userEvent.setup();
      mockRoutes(baseRoutes());
      renderPage();
      await screen.findByText("No newsletters yet");

      await user.click(screen.getByRole("button", { name: "Add newsletter" }));
      await screen.findByRole("dialog");

      // The timezone <select> has 400+ <option>s (every IANA zone) — axe
      // scanning the whole dialog subtree takes longer than the default
      // 5s test timeout under load.
      expect(await axe(document.body)).toHaveNoViolations();
    },
    25000,
  );
});
