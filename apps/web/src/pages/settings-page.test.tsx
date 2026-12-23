import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { selectOption } from "@/test/select";

import { SettingsPage } from "./settings-page";

const fetchMock = vi.fn();

function jsonResponse(status: number, body: unknown) {
  return { status, ok: status >= 200 && status < 300, json: () => Promise.resolve(body) };
}

const profile = {
  id: "s1",
  name: "Primary",
  host: "smtp.example.com",
  port: 587,
  secure: false,
  hasAuth: true,
  defaultFromName: "LatestArr",
  defaultFromEmail: "digest@example.com",
  allowAnyFrom: false,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const defaults = { settings: { updateCheck: true, sessionDays: 30, sendHistoryDays: null }, locked: {} };

function answer(routes: Record<string, (init?: RequestInit) => unknown>) {
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const route = routes[`${init?.method ?? "GET"} ${url}`];
    if (!route) throw new Error(`Unexpected fetch to ${init?.method ?? "GET"} ${url}`);
    return Promise.resolve(route(init));
  });
}

const systemMail = () =>
  jsonResponse(200, { smtpProfileId: null, resetLinks: { available: false, reason: "no_system_mail" }, webOrigin: null });

const savedAlerts = {
  onFailure: true,
  onPartialFailure: false,
  onBackupFailure: true,
  email: { enabled: false, smtpProfileId: null, to: "" },
  webhook: { enabled: true, format: "discord", hasUrl: true, urlHost: "discord.com" },
};

/** Everything the page reads, with these routes in place of the usual ones. */
function answerWith(routes: Record<string, (init?: RequestInit) => unknown> = {}) {
  answer({
    "GET /api/settings/app": () => jsonResponse(200, defaults),
    "GET /api/smtp-profiles": () => jsonResponse(200, { smtpProfiles: [profile] }),
    "GET /api/settings/system-mail": systemMail,
    "GET /api/notifications": () => jsonResponse(200, { settings: savedAlerts }),
    ...routes,
  });
}

const sent = (method: string, url: string) =>
  fetchMock.mock.calls
    .filter(([calledUrl, init]) => calledUrl === url && ((init as RequestInit | undefined)?.method ?? "GET") === method)
    .map(([, init]) => JSON.parse((init as RequestInit).body as string));

function renderPage(at = "/settings") {
  return render(
    <MemoryRouter initialEntries={[at]}>
      <main>
        <SettingsPage />
      </main>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe("SettingsPage", () => {
  it("saves the update check, sign-in length and send history together", async () => {
    const user = userEvent.setup();
    const saved: unknown[] = [];
    answerWith({
      "PATCH /api/settings/app": (init) => {
        const body = JSON.parse(init!.body as string);
        saved.push(body);
        return jsonResponse(200, { settings: { ...defaults.settings, ...body }, locked: {} });
      },
    });
    renderPage();

    const updateCheck = await screen.findByRole("switch", { name: "Check for new releases" });
    expect(updateCheck).toBeChecked();
    // The save bar only appears once something changes (#512).
    expect(screen.queryByRole("button", { name: "Save changes" })).not.toBeInTheDocument();

    await user.click(updateCheck);
    expect(screen.getByRole("status")).toHaveTextContent("Unsaved changes");
    const days = screen.getByLabelText("Stay signed in for");
    await user.clear(days);
    await user.type(days, "7");
    selectOption(screen.getByLabelText("Keep send history"), "1 year");
    expect(screen.getByText(/Older sends, with who got them, are deleted when you save/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(saved).toEqual([{ updateCheck: false, sessionDays: 7, sendHistoryDays: 365 }]));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Save changes" })).not.toBeInTheDocument());
  });

  it("won't save a sign-in length out of range", async () => {
    const user = userEvent.setup();
    answerWith();
    renderPage();
    const days = await screen.findByLabelText("Stay signed in for");
    await user.clear(days);
    await user.type(days, "0");
    expect(days).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("Sign-ins last a whole number of days, 1 to 365.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
  });

  it("puts every field back as saved on Discard (#512)", async () => {
    const user = userEvent.setup();
    answerWith();
    renderPage();
    const updateCheck = await screen.findByRole("switch", { name: "Check for new releases" });
    const days = screen.getByLabelText("Stay signed in for");
    await user.click(updateCheck);
    await user.clear(days);
    await user.type(days, "7");

    await user.click(screen.getByRole("button", { name: "Discard" }));
    expect(screen.getByRole("switch", { name: "Check for new releases" })).toBeChecked();
    expect(screen.getByLabelText("Stay signed in for")).toHaveValue(defaults.settings.sessionDays);
    expect(screen.queryByRole("button", { name: "Save changes" })).not.toBeInTheDocument();
    // Focus isn't lost to the page when the bar goes.
    expect(document.activeElement?.tagName).toBe("FORM");
  });

  it("shows a setting the environment decides as locked, and leaves it out of a save", async () => {
    answerWith({
      "GET /api/settings/app": () =>
        jsonResponse(200, {
          settings: { ...defaults.settings, updateCheck: false },
          locked: { updateCheck: "LATESTARR_UPDATE_CHECK" },
        }),
    });
    renderPage();
    const updateCheck = await screen.findByRole("switch", { name: "Check for new releases" });
    expect(updateCheck).toBeDisabled();
    expect(screen.getByText(/Set by LATESTARR_UPDATE_CHECK/)).toBeInTheDocument();
  });

  it("chooses the email server for system email, and says when WEB_ORIGIN would break reset links", async () => {
    const saved: unknown[] = [];
    answerWith({
      "PUT /api/settings/system-mail": (init) => {
        saved.push(JSON.parse(init!.body as string));
        return jsonResponse(200, {
          smtpProfileId: "s1",
          resetLinks: { available: false, reason: "origin_mismatch" },
          webOrigin: "http://localhost:3000",
        });
      },
    });
    renderPage();
    expect(await screen.findByText(/Choose an email server to let people reset/)).toBeInTheDocument();
    selectOption(screen.getByLabelText("System email server"), "Primary");
    expect(screen.getByText("Used for password reset links once you save.")).toBeInTheDocument();
    expect(saved).toEqual([]);
    await userEvent.setup().click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(saved).toEqual([{ smtpProfileId: "s1" }]));
    expect(await screen.findByText(/WEB_ORIGIN is http:\/\/localhost:3000/)).toBeInTheDocument();
  });

  it("shows the saved alerts without revealing the webhook URL", async () => {
    answerWith();
    const { container } = renderPage();
    expect(await screen.findByText(/Currently posting to discord.com/)).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "A scheduled send fails" })).toBeChecked();
    expect(screen.getByRole("switch", { name: "A scheduled send only reaches some recipients" })).not.toBeChecked();
    expect(screen.getByLabelText("Webhook URL")).toHaveValue("");
    // Email is off, so what it needs isn't asked for.
    expect(screen.queryByLabelText("Send alerts to")).not.toBeInTheDocument();
    // Nothing's been changed by filling in suggestions.
    expect(screen.queryByRole("button", { name: "Save changes" })).not.toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("saves only the part that changed, keeping the saved webhook URL when it's left blank", async () => {
    const user = userEvent.setup();
    answerWith({
      "PUT /api/notifications": () =>
        jsonResponse(200, {
          settings: { ...savedAlerts, email: { enabled: true, smtpProfileId: "s1", to: "me@example.com" } },
        }),
    });
    renderPage();
    await user.click(await screen.findByRole("switch", { name: "Email me" }));
    await user.type(screen.getByLabelText("Send alerts to"), "me@example.com");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(screen.queryByRole("button", { name: "Save changes" })).not.toBeInTheDocument());
    const [body] = sent("PUT", "/api/notifications");
    // The only email server is picked automatically.
    expect(body.email).toEqual({ enabled: true, smtpProfileId: "s1", to: "me@example.com" });
    expect(body.webhook).toEqual({ enabled: true, format: "discord" });
    expect(sent("PATCH", "/api/settings/app")).toEqual([]);
    expect(sent("PUT", "/api/settings/system-mail")).toEqual([]);
  });

  it("says which part wasn't saved, and leaves only that one to save again", async () => {
    const user = userEvent.setup();
    let refuse = true;
    answerWith({
      "PUT /api/notifications": () =>
        refuse
          ? jsonResponse(400, { error: "Choose an email server to send alerts from" })
          : jsonResponse(200, { settings: { ...savedAlerts, onPartialFailure: true } }),
      "PATCH /api/settings/app": () => jsonResponse(200, { ...defaults, settings: { ...defaults.settings, updateCheck: false } }),
    });
    renderPage();
    await user.click(await screen.findByRole("switch", { name: "A scheduled send only reaches some recipients" }));
    await user.click(screen.getByRole("switch", { name: "Check for new releases" }));
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Alerts not saved: Choose an email server to send alerts from");
    refuse = false;
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Save changes" })).not.toBeInTheDocument());
    expect(sent("PUT", "/api/notifications")).toHaveLength(2);
    expect(sent("PATCH", "/api/settings/app")).toHaveLength(1);
  });

  it("sends a test alert with the settings as entered and shows each destination's result", async () => {
    const user = userEvent.setup();
    answerWith({
      "POST /api/notifications/test": () =>
        jsonResponse(200, { results: [{ destination: "webhook", ok: false, error: "The webhook responded with HTTP 404" }] }),
    });
    renderPage();
    await user.type(await screen.findByLabelText("Webhook URL"), "https://discord.com/api/webhooks/1/new");
    await user.click(screen.getByRole("button", { name: "Send test alert" }));
    expect(await screen.findByText("Webhook: failed (The webhook responded with HTTP 404)")).toBeInTheDocument();
    expect(sent("POST", "/api/notifications/test")[0].webhook.url).toBe("https://discord.com/api/webhooks/1/new");
  });

  it("scrolls to the group a link names once it has loaded", async () => {
    const scrolled: string[] = [];
    Element.prototype.scrollIntoView = function () {
      scrolled.push(this.id);
    };
    try {
      answerWith();
      renderPage("/settings#new-releases");
      await screen.findByRole("switch", { name: "Check for new releases" });
      expect(scrolled).toEqual(["new-releases"]);
    } finally {
      delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
    }
  });
});
