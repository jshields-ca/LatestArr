import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AppShell } from "./app-shell";
import { AuthProvider } from "./auth-provider";
import { ThemeProvider } from "./theme-provider";
import { SecurityUpdateBanner } from "./update-notice";
import { resetUpdateStatusCache } from "@/lib/updates";

const fetchMock = vi.fn();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  resetUpdateStatusCache();
  window.localStorage.clear();
  preferences = {};
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

function jsonResponse(status: number, body: unknown) {
  return { status, ok: status >= 200 && status < 300, json: () => Promise.resolve(body) };
}

let preferences: Record<string, unknown> = {};
const user = (role: string) => ({ id: "u1", email: "a@example.com", displayName: "A", role, isActive: true, preferences });

const available = (security = false) => ({
  enabled: true,
  current: "0.13.1",
  latest: {
    version: "0.13.2",
    publishedAt: "2026-12-10T18:00:00Z",
    url: "https://github.com/jshields-ca/LatestArr/releases/tag/v0.13.2",
    security,
  },
  updateAvailable: true,
  checkedAt: "2026-12-11T08:00:00Z",
});

function renderWith(role: string, update: unknown, children = <div>Page content</div>) {
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    if (url === "/api/auth/me" && init?.method === "PATCH") {
      preferences = { ...preferences, ...(JSON.parse(String(init.body)) as { preferences: object }).preferences };
      return Promise.resolve(jsonResponse(200, { user: user(role) }));
    }
    if (url === "/api/auth/me") return Promise.resolve(jsonResponse(200, { user: user(role) }));
    if (url === "/api/version") return Promise.resolve(jsonResponse(200, { version: "0.13.1" }));
    if (url === "/api/update") return Promise.resolve(jsonResponse(200, update));
    return Promise.reject(new Error(`Unexpected fetch to ${url}`));
  });
  return render(
    <MemoryRouter initialEntries={["/"]}>
      <ThemeProvider>
        <AuthProvider>
          <AppShell>{children}</AppShell>
        </AuthProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );
}

const sidebar = () => screen.getByRole("complementary");
const urls = () => fetchMock.mock.calls.map(([url]) => url as string);

describe("update notice", () => {
  it("shows admins a marker that opens the dialog, with links built from the version", async () => {
    const actor = userEvent.setup();
    renderWith("admin", available());

    const marker = await within(sidebar()).findByRole("button", { name: /Update available/ });
    expect(urls().filter((url) => url === "/api/update")).toHaveLength(1);
    await actor.click(marker);

    const dialog = await screen.findByRole("dialog", { name: "LatestArr 0.13.2 is out" });
    expect(dialog).toHaveTextContent("You're running 0.13.1.");
    expect(within(dialog).getByRole("link", { name: /What's new/ })).toHaveAttribute(
      "href",
      "https://www.latestarr.app/docs/changelog#0132",
    );
    expect(within(dialog).getByRole("link", { name: /Upgrade notes/ })).toHaveAttribute(
      "href",
      "https://www.latestarr.app/docs/installation/upgrading#upgrading-to-0132",
    );
    expect(within(dialog).getByRole("link", { name: /Release on GitHub/ })).toHaveAttribute(
      "href",
      "https://github.com/jshields-ca/LatestArr/releases/tag/v0.13.2",
    );
    expect(within(dialog).getByText("docker compose pull && docker compose up -d")).toBeInTheDocument();
    expect(dialog).toHaveTextContent("ENCRYPTION_KEY");
    expect(within(dialog).queryByText(/security problem/)).not.toBeInTheDocument();
    expect(await axe(dialog)).toHaveNoViolations();
  });

  it("hides the marker until the next release once dismissed, per user", async () => {
    const actor = userEvent.setup();
    renderWith("admin", available());
    await actor.click(await within(sidebar()).findByRole("button", { name: /Update available/ }));
    await actor.click(await screen.findByRole("button", { name: "Hide until the next release" }));

    expect(within(sidebar()).queryByRole("button", { name: /Update available/ })).not.toBeInTheDocument();
    expect(window.localStorage.getItem("latestarr:update-dismissed:u1")).toBe("0.13.2");
    // Saved to the account too, so it holds in other browsers (#496).
    await vi.waitFor(() => expect(preferences).toEqual({ dismissedUpdate: "0.13.2" }));
    // The version still opens the dialog, without the hide button.
    await actor.click(within(sidebar()).getByRole("button", { name: "v0.13.1" }));
    const dialog = await screen.findByRole("dialog", { name: "LatestArr 0.13.2 is out" });
    expect(within(dialog).queryByRole("button", { name: "Hide until the next release" })).not.toBeInTheDocument();
  });

  it("stays hidden in a browser where the account dismissed it (#496)", async () => {
    preferences = { dismissedUpdate: "0.13.2" };
    renderWith("admin", available());
    await within(sidebar()).findByRole("button", { name: "v0.13.1" });
    expect(within(sidebar()).queryByRole("button", { name: /Update available/ })).not.toBeInTheDocument();
  });

  it("leaves out ordinary notices for an admin who turned them off, but not a security one", async () => {
    preferences = { updateNotices: false };
    const { unmount } = renderWith("admin", available());
    await within(sidebar()).findByRole("button", { name: "v0.13.1" });
    expect(within(sidebar()).queryByRole("button", { name: /Update available/ })).not.toBeInTheDocument();
    unmount();
    resetUpdateStatusCache();
    renderWith("admin", available(true));
    expect(await within(sidebar()).findByRole("button", { name: /Security update/ })).toBeInTheDocument();
  });

  it("comes back for a newer release than the one dismissed", async () => {
    window.localStorage.setItem("latestarr:update-dismissed:u1", "0.13.1");
    renderWith("admin", available());
    expect(await within(sidebar()).findByRole("button", { name: /Update available/ })).toBeInTheDocument();
  });

  it("marks a security release more strongly, with a banner linking to the security docs", async () => {
    const actor = userEvent.setup();
    renderWith("admin", available(true), <SecurityUpdateBanner />);

    expect(await within(sidebar()).findByRole("button", { name: /Security update/ })).toBeInTheDocument();
    const banner = await screen.findByRole("region", { name: "Security update" });
    expect(banner).toHaveTextContent("LatestArr 0.13.2 fixes a security problem");
    expect(within(banner).getByRole("link", { name: /What's fixed/ })).toHaveAttribute(
      "href",
      "https://www.latestarr.app/docs/security#0132",
    );
    expect(await axe(banner)).toHaveNoViolations();

    await actor.click(within(banner).getByRole("button", { name: "How to update" }));
    const dialog = await screen.findByRole("dialog", { name: "LatestArr 0.13.2 is out" });
    expect(dialog).toHaveTextContent("This release fixes a security problem.");
    await actor.click(within(dialog).getByRole("button", { name: "Hide until the next release" }));
    expect(screen.queryByRole("region", { name: "Security update" })).not.toBeInTheDocument();
    expect(within(sidebar()).queryByRole("button", { name: /Security update/ })).not.toBeInTheDocument();
  });

  it("says when the check is off, naming the setting", async () => {
    const actor = userEvent.setup();
    renderWith("admin", { enabled: false, current: "0.13.1", latest: null, updateAvailable: false, checkedAt: null });
    await actor.click(await within(sidebar()).findByRole("button", { name: "v0.13.1" }));
    const dialog = await screen.findByRole("dialog", { name: "The update check is off" });
    expect(dialog).toHaveTextContent("LATESTARR_UPDATE_CHECK=false");
    expect(within(dialog).getByRole("link", { name: "Settings" })).toHaveAttribute("href", "/settings#new-releases");
    expect(within(dialog).getByRole("definition")).toHaveTextContent("0.13.1");
    expect(dialog).not.toHaveTextContent("Last checked");
  });

  it("says when it's the latest release", async () => {
    const actor = userEvent.setup();
    renderWith("admin", { ...available(), current: "0.13.2", updateAvailable: false });
    const version = await within(sidebar()).findByRole("button", { name: "v0.13.1" });
    expect(within(sidebar()).queryByRole("button", { name: /Update available/ })).not.toBeInTheDocument();
    await actor.click(version);
    // Found testing 0.13.2: one long sentence was hard to scan, so the
    // answer is the title and the details are label and value rows.
    const dialog = await screen.findByRole("dialog", { name: "You're up to date" });
    const rows = within(dialog).getAllByRole("term").map((term) => [term.textContent, term.nextElementSibling?.textContent]);
    expect(rows).toEqual([
      ["Running", "0.13.2"],
      ["Latest release", expect.stringMatching(/^0\.13\.2 · /)],
      ["Last checked", expect.any(String)],
    ]);
    expect(await axe(dialog)).toHaveNoViolations();
  });

  it("says when it hasn't been able to check yet", async () => {
    const actor = userEvent.setup();
    renderWith("admin", { enabled: true, current: "0.13.1", latest: null, updateAvailable: false, checkedAt: null });
    await actor.click(await within(sidebar()).findByRole("button", { name: "v0.13.1" }));
    const dialog = await screen.findByRole("dialog", { name: "Couldn't check for updates yet" });
    expect(dialog).toHaveTextContent("api.github.com");
    expect(within(dialog).getAllByRole("term").map((term) => term.textContent)).toEqual(["Running"]);
  });

  it("never asks for editors or viewers, who see the version as plain text", async () => {
    renderWith("editor", available(true), <SecurityUpdateBanner />);
    expect(await within(sidebar()).findByText("v0.13.1")).toBeInTheDocument();
    expect(within(sidebar()).queryByRole("button", { name: "v0.13.1" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Security update" })).not.toBeInTheDocument();
    expect(urls()).not.toContain("/api/update");
  });
});
