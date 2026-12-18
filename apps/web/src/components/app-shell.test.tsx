import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AuthProvider } from "./auth-provider";
import { ThemeProvider } from "./theme-provider";
import { AppShell } from "./app-shell";
import { Toaster } from "./ui/toaster";

const fetchMock = vi.fn();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

function jsonResponse(status: number, body: unknown) {
  return { status, ok: status >= 200 && status < 300, json: () => Promise.resolve(body) };
}

const exampleUser = {
  id: "u1",
  email: "admin@example.com",
  displayName: "Admin",
  role: "admin",
  isActive: true,
};

function renderShell() {
  fetchMock.mockImplementation((url: string) => {
    if (url === "/api/auth/me") return Promise.resolve(jsonResponse(200, { user: exampleUser }));
    if (url === "/api/version") return Promise.resolve(jsonResponse(200, { version: "0.4.4" }));
    return Promise.reject(new Error(`Unexpected fetch to ${url}`));
  });

  return render(
    <MemoryRouter initialEntries={["/"]}>
      <ThemeProvider>
        <AuthProvider>
          <AppShell>
            <div>Page content</div>
          </AppShell>
        </AuthProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );
}

describe("AppShell", () => {
  it("shows a GitHub view link that points straight at the repo", async () => {
    renderShell();

    const viewLink = await screen.findByRole("link", { name: "View on GitHub" });
    expect(viewLink).toHaveAttribute("href", "https://github.com/jshields-ca/LatestArr");
  });

  it("opens a Star popover instead of linking straight out, with a link inside that goes to GitHub", async () => {
    const user = userEvent.setup();
    renderShell();
    await screen.findByRole("link", { name: "View on GitHub" });

    const starTrigger = screen.getByRole("button", { name: "Star on GitHub" });
    expect(starTrigger).toHaveAttribute("aria-expanded", "false");

    await user.click(starTrigger);

    expect(await screen.findByText(/Enjoying LatestArr/)).toBeInTheDocument();
    const starLink = screen.getByRole("link", { name: /Star on GitHub/ });
    expect(starLink).toHaveAttribute("href", "https://github.com/jshields-ca/LatestArr");
    // #266: a quiet sponsor line, only here and in the footer.
    expect(screen.getByRole("link", { name: "You can also sponsor development" })).toHaveAttribute(
      "href",
      "https://github.com/sponsors/jshields-ca",
    );
  });

  it("shows the project's links in the page footer without needing a click", async () => {
    renderShell();
    await screen.findByRole("link", { name: "View on GitHub" });

    expect(screen.queryByRole("button", { name: "About LatestArr" })).not.toBeInTheDocument();
    const footer = within(screen.getByRole("navigation", { name: "LatestArr project links" }));
    expect(footer.getByRole("link", { name: /LatestArr.app/ })).toHaveAttribute("href", "https://www.latestarr.app");
    expect(footer.getByRole("link", { name: /Discussions/ })).toHaveAttribute(
      "href",
      "https://github.com/jshields-ca/LatestArr/discussions",
    );
    const sponsor = footer.getByRole("link", { name: /Sponsor/ });
    expect(sponsor).toHaveAttribute("href", "https://github.com/sponsors/jshields-ca");
    expect(sponsor).toHaveAttribute("target", "_blank");
    expect(footer.getByRole("link", { name: /Report an issue/ })).toHaveAttribute(
      "href",
      "https://github.com/jshields-ca/LatestArr/issues",
    );
    expect(footer.getByRole("link", { name: /GPLv3 license/ })).toHaveAttribute(
      "href",
      "https://github.com/jshields-ca/LatestArr/blob/main/LICENSE",
    );
    expect(screen.getByText("In Active Development")).toBeInTheDocument();
  });

  // #332: Docs and the version sit at the sidebar's foot, out of the header.
  it("links to the docs from the sidebar's foot", async () => {
    renderShell();
    const docs = await screen.findByRole("link", { name: "Docs" });
    expect(docs).toHaveAttribute("href", "https://www.latestarr.app/docs");
    expect(within(screen.getByRole("navigation", { name: "LatestArr project links" })).queryByRole("link", { name: "Docs" })).toBeNull();
  });

  it("groups the menu into Send, Connect and System, under Dashboard", async () => {
    renderShell();
    const nav = await screen.findByRole("navigation", { name: "Main navigation" });
    await within(nav).findByRole("link", { name: "Dashboard" });
    const linksIn = (group: string) =>
      within(within(nav).getByRole("group", { name: group }))
        .getAllByRole("link")
        .map((link) => link.textContent);
    expect(linksIn("Send")).toEqual(["Newsletters", "Designs", "Recipients"]);
    expect(linksIn("Connect")).toEqual(["Sources", "Email servers"]);
    expect(linksIn("System")).toEqual(["App settings", "Notifications", "Users", "Backups", "Logs"]);
    expect(within(nav).getAllByRole("link")[0]).toHaveTextContent("Dashboard");
  });

  it("starts with a Skip to content link that moves focus to the page", async () => {
    const user = userEvent.setup();
    renderShell();
    await screen.findByRole("link", { name: "View on GitHub" });

    await user.tab();
    const skip = screen.getByRole("link", { name: "Skip to content" });
    expect(skip).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(screen.getByRole("main")).toHaveFocus();
  });

  it("makes the logo a link to the dashboard", async () => {
    renderShell();
    expect(await screen.findByRole("link", { name: "LatestArr, go to the dashboard" })).toHaveAttribute("href", "/");
  });

  it("signs out from the account menu", async () => {
    const user = userEvent.setup();
    renderShell();
    await user.click(await screen.findByRole("button", { name: "Admin, account menu" }));
    const routes = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url === "/api/auth/logout" && init?.method === "POST") return Promise.resolve(jsonResponse(204, null));
      return routes(url, init);
    });

    await user.click(screen.getByRole("button", { name: "Sign out" }));
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([url, init]) => url === "/api/auth/logout" && (init as RequestInit)?.method === "POST")).toBe(true),
    );
  });

  it("credits the contributors, with the maintainer as project lead", async () => {
    renderShell();
    await screen.findByRole("link", { name: "View on GitHub" });

    expect(screen.getByText(/© 2026 LatestArr contributors/)).toBeInTheDocument();
    const lead = screen.getAllByRole("link", { name: "Jeremy Shields" });
    expect(lead).toHaveLength(1);
    expect(lead[0]).toHaveAttribute("href", "https://www.jeremyshields.ca");
  });

  it("shows the running version once loaded", async () => {
    renderShell();
    await waitFor(() => expect(screen.getByText("v0.4.4")).toBeInTheDocument());
  });

  it("gives the account email a title attribute so the full address is available if it truncates", async () => {
    const user = userEvent.setup();
    renderShell();
    await user.click(await screen.findByRole("button", { name: "Admin, account menu" }));
    const email = await screen.findByText("admin@example.com");
    expect(email).toHaveAttribute("title", "admin@example.com");
  });

  it("edits the display name through the Edit profile dialog", async () => {
    const user = userEvent.setup();
    renderShell();
    await screen.findByText("Admin");

    await user.click(screen.getByRole("button", { name: "Admin, account menu" }));
    await user.click(screen.getByRole("button", { name: "Edit profile" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByLabelText("Display name")).toHaveValue("Admin");

    fetchMock.mockImplementationOnce((url: string, init?: RequestInit) => {
      if (url === "/api/auth/me" && init?.method === "PATCH") {
        return Promise.resolve(
          jsonResponse(200, { user: { ...exampleUser, displayName: "New Name" } }),
        );
      }
      return Promise.reject(new Error(`Unexpected fetch to ${url}`));
    });
    fetchMock.mockImplementationOnce((url: string) => {
      if (url === "/api/auth/me") {
        return Promise.resolve(jsonResponse(200, { user: { ...exampleUser, displayName: "New Name" } }));
      }
      return Promise.reject(new Error(`Unexpected fetch to ${url}`));
    });

    await user.clear(within(dialog).getByLabelText("Display name"));
    await user.type(within(dialog).getByLabelText("Display name"), "New Name");
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await screen.findByRole("button", { name: "New Name, account menu" })).toBeInTheDocument();
  });

  it("rejects a password change in the dialog when only one of the two password fields is filled", async () => {
    const user = userEvent.setup();
    renderShell();
    await screen.findByText("Admin");

    await user.click(screen.getByRole("button", { name: "Admin, account menu" }));
    await user.click(screen.getByRole("button", { name: "Edit profile" }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("New password"), "a-new-password");
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));

    expect(
      await within(dialog).findByText("Enter both your current password and a new password to change it."),
    ).toBeInTheDocument();
  });

  // #317: link SSO to the signed-in account from the profile.
  it("links SSO from the profile when SSO is set up", async () => {
    const user = userEvent.setup();
    renderShell();
    await screen.findByText("Admin");
    const routes = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url === "/api/auth/providers") return Promise.resolve(jsonResponse(200, { local: true, oidc: true, needsSetup: false }));
      // Not a URL jsdom can go to: the assign that follows only logs.
      if (url === "/api/auth/oidc/link" && init?.method === "POST") return Promise.resolve(jsonResponse(409, { error: "Open LatestArr at https://app.example.com to link SSO." }));
      return routes(url, init);
    });

    await user.click(screen.getByRole("button", { name: "Admin, account menu" }));
    await user.click(screen.getByRole("button", { name: "Edit profile" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(await within(dialog).findByRole("button", { name: "Link SSO" }));
    expect(await within(dialog).findByText("Open LatestArr at https://app.example.com to link SSO.")).toBeInTheDocument();
  });

  it("says when linking SSO came back with a problem", async () => {
    window.history.pushState({}, "", "/?sso=link-taken");
    renderShell();
    render(<Toaster />);
    expect(await screen.findByText("That SSO account is already linked to another LatestArr account.")).toBeInTheDocument();
    expect(window.location.search).toBe("");
  });

  it("has no accessibility violations", async () => {
    const { container } = renderShell();
    await screen.findByText("Admin");
    await waitFor(() => expect(screen.getByText("v0.4.4")).toBeInTheDocument());
    expect(await axe(container)).toHaveNoViolations();
  });
});
