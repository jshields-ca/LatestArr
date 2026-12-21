import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { selectOption } from "@/test/select";

import { AppSettingsPage } from "./app-settings-page";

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

function renderPage() {
  return render(
    <MemoryRouter>
      <main>
        <AppSettingsPage />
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

describe("AppSettingsPage (#496)", () => {
  it("saves the update check, sign-in length and send history together", async () => {
    const user = userEvent.setup();
    const saved: unknown[] = [];
    answer({
      "GET /api/settings/app": () => jsonResponse(200, defaults),
      "GET /api/smtp-profiles": () => jsonResponse(200, { smtpProfiles: [profile] }),
      "GET /api/settings/system-mail": systemMail,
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
    answer({
      "GET /api/settings/app": () => jsonResponse(200, defaults),
      "GET /api/smtp-profiles": () => jsonResponse(200, { smtpProfiles: [] }),
      "GET /api/settings/system-mail": systemMail,
    });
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
    answer({
      "GET /api/settings/app": () => jsonResponse(200, defaults),
      "GET /api/smtp-profiles": () => jsonResponse(200, { smtpProfiles: [] }),
      "GET /api/settings/system-mail": systemMail,
    });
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
    answer({
      "GET /api/settings/app": () =>
        jsonResponse(200, {
          settings: { ...defaults.settings, updateCheck: false },
          locked: { updateCheck: "LATESTARR_UPDATE_CHECK" },
        }),
      "GET /api/smtp-profiles": () => jsonResponse(200, { smtpProfiles: [] }),
      "GET /api/settings/system-mail": systemMail,
    });
    renderPage();
    const updateCheck = await screen.findByRole("switch", { name: "Check for new releases" });
    expect(updateCheck).toBeDisabled();
    expect(screen.getByText(/Set by LATESTARR_UPDATE_CHECK/)).toBeInTheDocument();
  });

  it("chooses the email server for system email, and says when WEB_ORIGIN would break reset links", async () => {
    const saved: unknown[] = [];
    answer({
      "GET /api/settings/app": () => jsonResponse(200, defaults),
      "GET /api/smtp-profiles": () => jsonResponse(200, { smtpProfiles: [profile] }),
      "GET /api/settings/system-mail": systemMail,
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
    // The card reloads once the email servers are in.
    await waitFor(() =>
      expect(fetchMock.mock.calls.filter(([url]) => url === "/api/settings/system-mail")).toHaveLength(2),
    );
    selectOption(screen.getByLabelText("System email server"), "Primary");
    await waitFor(() => expect(saved).toEqual([{ smtpProfileId: "s1" }]));
    expect(await screen.findByText(/WEB_ORIGIN is http:\/\/localhost:3000/)).toBeInTheDocument();
  });

  it("links to the other app-wide pages, and has no accessibility violations", async () => {
    answer({
      "GET /api/settings/app": () => jsonResponse(200, defaults),
      "GET /api/smtp-profiles": () => jsonResponse(200, { smtpProfiles: [profile] }),
      "GET /api/settings/system-mail": systemMail,
    });
    renderPage();
    await screen.findByRole("switch", { name: "Check for new releases" });
    expect(screen.getByRole("link", { name: /Backups/ })).toHaveAttribute("href", "/backups");
    expect(screen.getByRole("link", { name: /Notifications/ })).toHaveAttribute("href", "/notifications");
    expect(await axe(document.body)).toHaveNoViolations();
  });
});
