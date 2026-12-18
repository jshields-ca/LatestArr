import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AuthProvider } from "./auth-provider";
import { ConfirmHost } from "./confirm-dialog";
import { EditProfileDialog } from "./edit-profile-dialog";
import { ThemeProvider } from "./theme-provider";
import { selectOption } from "@/test/select";
import { setDatePreferences } from "@/lib/dates";

const fetchMock = vi.fn();
let account: Record<string, unknown>;
let patches: unknown[];
let sessions: { id: string; current: boolean; userAgent: string; createdAt: string; lastSeenAt: string; ip: string; expiresAt: string }[];

function jsonResponse(status: number, body: unknown) {
  return { status, ok: status >= 200 && status < 300, json: () => Promise.resolve(body) };
}

const defaults = { theme: null, timeZone: null, timeFormat: "auto", updateNotices: true, dismissedUpdate: null };

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.className = "dark";
  patches = [];
  account = { id: "u1", email: "admin@example.com", displayName: "Admin", role: "admin", isActive: true, preferences: { ...defaults } };
  sessions = [
    { id: "here", current: true, userAgent: "Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0", createdAt: "2026-12-01T10:00:00Z", lastSeenAt: "2026-12-18T10:00:00Z", ip: "10.0.0.2", expiresAt: "2026-12-31T10:00:00Z" },
    { id: "phone", current: false, userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1", createdAt: "2026-12-02T10:00:00Z", lastSeenAt: "2026-12-17T10:00:00Z", ip: "10.0.0.3", expiresAt: "2026-12-31T10:00:00Z" },
    { id: "laptop", current: false, userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0", createdAt: "2026-12-03T10:00:00Z", lastSeenAt: "2026-12-16T10:00:00Z", ip: "10.0.0.4", expiresAt: "2026-12-31T10:00:00Z" },
  ];
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    if (url === "/api/auth/me" && init?.method === "PATCH") {
      const body = JSON.parse(String(init.body)) as { preferences?: object };
      patches.push(body);
      account = { ...account, preferences: { ...(account.preferences as object), ...body.preferences } };
      return Promise.resolve(jsonResponse(200, { user: account }));
    }
    if (url === "/api/auth/me") return Promise.resolve(jsonResponse(200, { user: account }));
    if (url === "/api/auth/providers") return Promise.resolve(jsonResponse(200, { local: true, oidc: false, needsSetup: false }));
    if (url === "/api/auth/sessions") return Promise.resolve(jsonResponse(200, { sessions }));
    if (url === "/api/auth/sessions/sign-out-others" && init?.method === "POST") {
      const count = sessions.filter((s) => !s.current).length;
      sessions = sessions.filter((s) => s.current);
      return Promise.resolve(jsonResponse(200, { signedOut: count }));
    }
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

function renderDialog() {
  return render(
    <ThemeProvider>
      <AuthProvider>
        <main>
          <EditProfileDialog open onOpenChange={() => undefined} />
        </main>
        <ConfirmHost />
      </AuthProvider>
    </ThemeProvider>,
  );
}

describe("EditProfileDialog (#496)", () => {
  it("saves the theme, time zone and clock to the account", async () => {
    const user = userEvent.setup();
    renderDialog();
    const dialog = await screen.findByRole("dialog", { name: "Edit profile" });
    await user.click(within(dialog).getByRole("tab", { name: "Display" }));

    selectOption(within(dialog).getByLabelText("Theme"), "Light");
    selectOption(within(dialog).getByLabelText("Time zone"), "Pacific/Honolulu");
    selectOption(within(dialog).getByLabelText("Clock"), "24-hour");
    expect(within(dialog).getByText(/Dates and times will look like/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));

    await waitFor(() =>
      expect(patches).toEqual([
        { preferences: { theme: "light", timeZone: "Pacific/Honolulu", timeFormat: "24h", updateNotices: true } },
      ]),
    );
    await waitFor(() => expect(document.documentElement).toHaveClass("light"));
    expect(window.localStorage.getItem("latestarr-theme")).toBe("light");
  });

  it("offers update notices to admins only", async () => {
    const user = userEvent.setup();
    account = { ...account, role: "editor" };
    renderDialog();
    const dialog = await screen.findByRole("dialog", { name: "Edit profile" });
    await user.click(within(dialog).getByRole("tab", { name: "Display" }));
    expect(within(dialog).queryByLabelText("Update notices")).not.toBeInTheDocument();
  });

  it("lists where you're signed in and signs out the others", async () => {
    const user = userEvent.setup();
    renderDialog();
    const dialog = await screen.findByRole("dialog", { name: "Edit profile" });
    await user.click(within(dialog).getByRole("tab", { name: "Sign-ins" }));

    const list = await within(dialog).findByRole("list", { name: "Where you're signed in" });
    const rows = within(list).getAllByRole("listitem");
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent("Firefox on Linux");
    expect(rows[0]).toHaveTextContent("This browser");
    expect(within(rows[0]!).queryByRole("button")).not.toBeInTheDocument();
    expect(rows[1]).toHaveTextContent("Safari on iPhone");
    expect(await axe(dialog)).toHaveNoViolations();

    await user.click(within(rows[1]!).getByRole("button", { name: /Sign out Safari on iPhone/ }));
    await waitFor(() => expect(within(list).getAllByRole("listitem")).toHaveLength(2));

    await user.click(within(dialog).getByRole("button", { name: "Sign out everywhere else" }));
    // The confirm dialog's button: the profile behind it is hidden while it's open.
    const confirm = await screen.findByRole("alertdialog");
    await user.click(within(confirm).getByRole("button", { name: "Sign out everywhere else" }));
    await waitFor(() => expect(within(dialog).getByText("You're not signed in anywhere else.")).toBeInTheDocument());
  });
});
