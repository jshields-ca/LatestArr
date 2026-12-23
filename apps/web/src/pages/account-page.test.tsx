import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AuthProvider } from "@/components/auth-provider";
import { ConfirmHost } from "@/components/confirm-dialog";
import { ThemeProvider } from "@/components/theme-provider";
import { ThemeToggle } from "@/components/theme-toggle";
import { Toaster } from "@/components/ui/toaster";
import { selectOption } from "@/test/select";
import { setDatePreferences } from "@/lib/dates";

import { AccountPage } from "./account-page";

const fetchMock = vi.fn();
let account: Record<string, unknown>;
let patches: unknown[];
let patchError: string | null;
let ssoAvailable: boolean;
let sessions: { id: string; current: boolean; userAgent: string; createdAt: string; lastSeenAt: string; ip: string; expiresAt: string }[];

function jsonResponse(status: number, body: unknown) {
  return { status, ok: status >= 200 && status < 300, json: () => Promise.resolve(body) };
}

const defaults = { theme: null, timeZone: null, timeFormat: "auto", updateNotices: true, dismissedUpdate: null };

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.className = "dark";
  patches = [];
  patchError = null;
  ssoAvailable = false;
  account = { id: "u1", email: "admin@example.com", displayName: "Admin", role: "admin", isActive: true, hasPassword: true, preferences: { ...defaults } };
  sessions = [
    { id: "here", current: true, userAgent: "Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0", createdAt: "2026-12-01T10:00:00Z", lastSeenAt: "2026-12-18T10:00:00Z", ip: "10.0.0.2", expiresAt: "2026-12-31T10:00:00Z" },
    { id: "phone", current: false, userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1", createdAt: "2026-12-02T10:00:00Z", lastSeenAt: "2026-12-17T10:00:00Z", ip: "10.0.0.3", expiresAt: "2026-12-31T10:00:00Z" },
    { id: "laptop", current: false, userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0", createdAt: "2026-12-03T10:00:00Z", lastSeenAt: "2026-12-16T10:00:00Z", ip: "10.0.0.4", expiresAt: "2026-12-31T10:00:00Z" },
  ];
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    if (url === "/api/auth/me" && init?.method === "PATCH") {
      const body = JSON.parse(String(init.body)) as { displayName?: string; preferences?: object };
      patches.push(body);
      if (patchError) return Promise.resolve(jsonResponse(400, { error: patchError }));
      account = { ...account, ...(body.displayName && { displayName: body.displayName }), preferences: { ...(account.preferences as object), ...body.preferences } };
      return Promise.resolve(jsonResponse(200, { user: account }));
    }
    if (url === "/api/auth/me") return Promise.resolve(jsonResponse(200, { user: account }));
    if (url === "/api/auth/providers") return Promise.resolve(jsonResponse(200, { local: true, oidc: ssoAvailable, needsSetup: false }));
    if (url === "/api/auth/sessions") return Promise.resolve(jsonResponse(200, { sessions }));
    if (url === "/api/auth/sessions/sign-out-others" && init?.method === "POST") {
      const count = sessions.filter((s) => !s.current).length;
      sessions = sessions.filter((s) => s.current);
      return Promise.resolve(jsonResponse(200, { signedOut: count }));
    }
    // Not a URL jsdom can go to: the assign that follows only logs.
    if (url === "/api/auth/oidc/link" && init?.method === "POST")
      return Promise.resolve(jsonResponse(409, { error: "Open LatestArr at https://app.example.com to link SSO." }));
    const one = /^\/api\/auth\/sessions\/(\w+)$/.exec(url);
    if (one && init?.method === "DELETE") {
      sessions = sessions.filter((s) => s.id !== one[1]);
      return Promise.resolve({ status: 204, ok: true, json: () => Promise.resolve(undefined) });
    }
    return Promise.reject(new Error(`Unexpected fetch to ${url}`));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  setDatePreferences(null);
});

async function renderPage() {
  const view = render(
    <MemoryRouter>
      <ThemeProvider>
        <AuthProvider>
          <ThemeToggle />
          <main>
            <AccountPage />
          </main>
          <ConfirmHost />
          <Toaster />
        </AuthProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );
  await screen.findByLabelText("Display name");
  await screen.findByRole("list", { name: "Where you're signed in" });
  return view;
}

const save = () => screen.getByRole("button", { name: "Save changes" });

// Choosing a time zone opens a list of over 400, which under jsdom can take
// longer than the 5s default on a busy CI runner.
describe("AccountPage", { timeout: 30_000 }, () => {
  it("saves the name, theme, time zone and clock together, and only what changed", async () => {
    const user = userEvent.setup();
    await renderPage();
    expect(screen.queryByRole("button", { name: "Save changes" })).not.toBeInTheDocument();

    const name = screen.getByLabelText("Display name");
    await user.clear(name);
    await user.type(name, "Sam");
    selectOption(screen.getByLabelText("Theme"), "Light");
    selectOption(screen.getByLabelText("Time zone"), "Pacific/Honolulu");
    selectOption(screen.getByLabelText("Clock"), "24-hour");
    expect(screen.getByLabelText("Clock")).toHaveAccessibleDescription(/Dates and times will look like/);
    await user.click(save());

    await waitFor(() =>
      expect(patches).toEqual([
        { displayName: "Sam", preferences: { theme: "light", timeZone: "Pacific/Honolulu", timeFormat: "24h" } },
      ]),
    );
    await waitFor(() => expect(document.documentElement).toHaveClass("light"));
    expect(window.localStorage.getItem("latestarr-theme")).toBe("light");
    await waitFor(() => expect(screen.queryByRole("button", { name: "Save changes" })).not.toBeInTheDocument());
  });

  it("puts everything back on Discard", async () => {
    const user = userEvent.setup();
    await renderPage();
    await user.type(screen.getByLabelText("Display name"), " Two");
    selectOption(screen.getByLabelText("Clock"), "24-hour");
    await user.click(screen.getByRole("button", { name: "Discard" }));
    expect(screen.getByLabelText("Display name")).toHaveValue("Admin");
    expect(screen.queryByRole("button", { name: "Save changes" })).not.toBeInTheDocument();
    expect(patches).toEqual([]);
  });

  it("follows the header's theme button without counting it as a change here", async () => {
    const user = userEvent.setup();
    await renderPage();
    await user.click(screen.getByRole("button", { name: "Switch to light theme" }));
    await waitFor(() => expect(screen.getByLabelText("Theme")).toHaveTextContent("Light"));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Save changes" })).not.toBeInTheDocument());
  });

  // A browser fills saved passwords into any password field it finds, which
  // would leave unsaved changes on a page nobody touched.
  it("keeps the password fields out of the page until Change password", async () => {
    const user = userEvent.setup();
    await renderPage();
    expect(document.querySelector("input[type=password]")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Change password" }));
    await waitFor(() => expect(screen.getByLabelText("Current password")).toHaveFocus());

    await user.type(screen.getByLabelText("New password"), "a-new-password");
    await user.click(save());
    expect(screen.getByRole("alert")).toHaveTextContent("Enter both your current password and a new password to change it.");
    expect(patches).toEqual([]);

    await user.type(screen.getByLabelText("Current password"), "the-old-password");
    await user.click(save());
    await waitFor(() => expect(patches).toEqual([{ currentPassword: "the-old-password", newPassword: "a-new-password" }]));
    expect(await screen.findByText(/Your password is changed, and you're signed out everywhere else/)).toBeInTheDocument();
    expect(screen.queryByLabelText("New password")).not.toBeInTheDocument();
  });

  it("keeps what's typed when the server refuses it", async () => {
    const user = userEvent.setup();
    await renderPage();
    patchError = "Current password is incorrect";
    await user.click(screen.getByRole("button", { name: "Change password" }));
    await user.type(screen.getByLabelText("Current password"), "wrong");
    await user.type(screen.getByLabelText("New password"), "a-new-password");
    await user.click(save());
    expect(await screen.findByRole("alert")).toHaveTextContent("Current password is incorrect");
    expect(screen.getByLabelText("New password")).toHaveValue("a-new-password");
  });

  // #317: link SSO to the signed-in account.
  it("links SSO when it's set up", async () => {
    const user = userEvent.setup();
    ssoAvailable = true;
    await renderPage();
    await user.click(await screen.findByRole("button", { name: "Link SSO" }));
    expect(await screen.findByText("Open LatestArr at https://app.example.com to link SSO.")).toBeInTheDocument();
  });

  it("has no password to change on an account that only signs in with SSO", async () => {
    ssoAvailable = true;
    account = { ...account, hasPassword: false, ssoLinked: true };
    await renderPage();
    expect(screen.queryByRole("button", { name: "Change password" })).not.toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Unlink SSO" })).toBeDisabled();
  });

  it("offers update notices to admins only", async () => {
    account = { ...account, role: "viewer" };
    await renderPage();
    expect(screen.queryByLabelText("Update notices")).not.toBeInTheDocument();
  });

  it("lists where you're signed in and signs out the others", async () => {
    const user = userEvent.setup();
    const { container } = await renderPage();
    const list = screen.getByRole("list", { name: "Where you're signed in" });
    const rows = within(list).getAllByRole("listitem");
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent("Firefox on Linux");
    expect(rows[0]).toHaveTextContent("This browser");
    expect(within(rows[0]!).queryByRole("button")).not.toBeInTheDocument();
    expect(rows[1]).toHaveTextContent("Safari on iPhone");
    expect(await axe(container)).toHaveNoViolations();

    await user.click(within(rows[1]!).getByRole("button", { name: /Sign out Safari on iPhone/ }));
    await waitFor(() => expect(within(list).getAllByRole("listitem")).toHaveLength(2));

    await user.click(screen.getByRole("button", { name: "Sign out everywhere else" }));
    // The confirm dialog's button: the page behind it is hidden while it's open.
    const confirm = await screen.findByRole("alertdialog");
    await user.click(within(confirm).getByRole("button", { name: "Sign out everywhere else" }));
    await waitFor(() => expect(screen.getByText("You're not signed in anywhere else.")).toBeInTheDocument());
  });
});
