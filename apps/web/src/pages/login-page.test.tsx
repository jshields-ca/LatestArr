import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AuthProvider } from "@/components/auth-provider";
import { LoginPage } from "./login-page";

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

function mockRoute(url: string, response: { status: number; ok: boolean; json: () => Promise<unknown> }) {
  fetchMock.mockImplementation((input: string) => {
    if (input === url) return Promise.resolve(response);
    throw new Error(`Unexpected fetch to ${input}`);
  });
}

function renderLoginPage(providers: { local: boolean; oidc: boolean; needsSetup: boolean }, from?: string) {
  fetchMock.mockImplementation((input: string) => {
    if (input === "/api/auth/me") return Promise.resolve(jsonResponse(401, { error: "Not authenticated" }));
    if (input === "/api/auth/providers") return Promise.resolve(jsonResponse(200, providers));
    throw new Error(`Unexpected fetch to ${input}`);
  });

  return render(
    <MemoryRouter initialEntries={[{ pathname: "/login", state: from ? { from: { pathname: from } } : null }]}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<div>Dashboard</div>} />
          <Route path="/users" element={<div>Users page</div>} />
          <Route path="/designs/:id" element={<div>Design page</div>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe("LoginPage", () => {
  // #317: the server sends a failed SSO sign-in back here with the reason.
  it("explains why an SSO sign-in came back without signing in", async () => {
    window.history.pushState({}, "", "/login?sso=not-linked");
    renderLoginPage({ local: true, oidc: true, needsSetup: false });
    expect(await screen.findByRole("alert")).toHaveTextContent("Your SSO account isn't linked to a LatestArr account.");
    expect(window.location.search).toBe("");
  });

  it("shows an error message when login fails", async () => {
    const user = userEvent.setup();
    renderLoginPage({ local: true, oidc: false, needsSetup: false });

    await screen.findByLabelText("Email");
    await user.type(screen.getByLabelText("Email"), "admin@example.com");
    await user.type(screen.getByLabelText("Password"), "wrong-password");

    mockRoute("/api/auth/login", jsonResponse(401, { error: "Invalid email or password" }));
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid email or password");
  });

  it("navigates to the dashboard after a successful login", async () => {
    const user = userEvent.setup();
    renderLoginPage({ local: true, oidc: false, needsSetup: false });

    await screen.findByLabelText("Email");
    await user.type(screen.getByLabelText("Email"), "admin@example.com");
    await user.type(screen.getByLabelText("Password"), "correct-password");

    mockRoute(
      "/api/auth/login",
      jsonResponse(200, {
        user: { id: "1", email: "admin@example.com", displayName: "Admin", role: "admin", isActive: true },
      }),
    );
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() => expect(screen.getByText("Dashboard")).toBeInTheDocument());
  });

  // Found testing 0.13.2: signing out keeps the page you were on, so an
  // editor signing in after an admin signed out of Users landed on "No access".
  describe("returning to the page that asked for sign-in", () => {
    async function signInAs(role: string, from: string) {
      const user = userEvent.setup();
      renderLoginPage({ local: true, oidc: false, needsSetup: false }, from);
      await screen.findByLabelText("Email");
      await user.type(screen.getByLabelText("Email"), "someone@example.com");
      await user.type(screen.getByLabelText("Password"), "correct-password");
      mockRoute(
        "/api/auth/login",
        jsonResponse(200, { user: { id: "2", email: "someone@example.com", displayName: "Someone", role, isActive: true } }),
      );
      await user.click(screen.getByRole("button", { name: "Sign in" }));
    }

    it("goes back to it when the role can open it", async () => {
      await signInAs("admin", "/users");
      expect(await screen.findByText("Users page")).toBeInTheDocument();
    });

    it("goes to the dashboard instead when the role can't", async () => {
      await signInAs("editor", "/users");
      expect(await screen.findByText("Dashboard")).toBeInTheDocument();
      expect(screen.queryByText("Users page")).not.toBeInTheDocument();
    });

    it("keeps pages under one everyone can open", async () => {
      await signInAs("viewer", "/designs/abc");
      expect(await screen.findByText("Design page")).toBeInTheDocument();
    });
  });

  it("shows the SSO option only when OIDC is configured", async () => {
    renderLoginPage({ local: true, oidc: true, needsSetup: false });
    expect(await screen.findByRole("link", { name: "Continue with SSO" })).toBeInTheDocument();
  });

  it("hides the SSO option when OIDC is not configured", async () => {
    renderLoginPage({ local: true, oidc: false, needsSetup: false });
    await screen.findByLabelText("Email");
    expect(screen.queryByRole("link", { name: "Continue with SSO" })).not.toBeInTheDocument();
  });

  it("has no accessibility violations", async () => {
    const { container } = renderLoginPage({ local: true, oidc: true, needsSetup: false });
    await screen.findByLabelText("Email");

    expect(await axe(container)).toHaveNoViolations();
  });
});
