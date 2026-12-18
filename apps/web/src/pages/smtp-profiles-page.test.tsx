import { render, screen, waitFor, within } from "@testing-library/react";
import { ConfirmHost } from "@/components/confirm-dialog";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { selectOption } from "@/test/select";

import { SmtpProfilesPage } from "./smtp-profiles-page";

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

const exampleProfile = {
  id: "s1",
  name: "Primary",
  host: "smtp.example.com",
  port: 587,
  secure: true,
  hasAuth: true,
  defaultFromName: "LatestArr",
  defaultFromEmail: "digest@example.com",
  allowAnyFrom: false,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

describe("SmtpProfilesPage", () => {
  it("renders the empty state", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { smtpProfiles: [] }));
    render(<SmtpProfilesPage />);
    expect(await screen.findByText("No email servers yet")).toBeInTheDocument();
  });

  it("lists existing profiles", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { smtpProfiles: [exampleProfile] }));
    render(<SmtpProfilesPage />);

    expect(await screen.findByText("Primary")).toBeInTheDocument();
    expect(screen.getByText("Implicit TLS")).toBeInTheDocument();
    expect(screen.getByText("Authenticated")).toBeInTheDocument();
  });

  it("labels a STARTTLS profile (secure: false, port 587) distinctly from an unencrypted one", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, { smtpProfiles: [{ ...exampleProfile, secure: false, port: 587 }] }),
    );
    render(<SmtpProfilesPage />);

    expect(await screen.findByText("Primary")).toBeInTheDocument();
    expect(screen.getByText("STARTTLS")).toBeInTheDocument();
  });

  it("labels a profile with no TLS convention on its port as No TLS", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, { smtpProfiles: [{ ...exampleProfile, secure: false, port: 25 }] }),
    );
    render(<SmtpProfilesPage />);

    expect(await screen.findByText("Primary")).toBeInTheDocument();
    expect(screen.getByText("No TLS")).toBeInTheDocument();
  });

  it("edits a profile through the edit dialog, prefilled with its current values", async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url === "/api/smtp-profiles" && (!init || init.method === undefined))
        return Promise.resolve(jsonResponse(200, { smtpProfiles: [exampleProfile] }));
      if (url === "/api/smtp-profiles/s1" && init?.method === "PATCH") {
        return Promise.resolve(
          jsonResponse(200, { smtpProfile: { ...exampleProfile, name: "Backup" } }),
        );
      }
      throw new Error(`Unexpected fetch to ${url}`);
    });

    render(<SmtpProfilesPage />);
    await screen.findByText("Primary");

    await user.click(screen.getByRole("button", { name: "Edit Primary" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByLabelText("Name")).toHaveValue("Primary");
    // Connection is the default tab.
    expect(within(dialog).getByLabelText("SMTP host")).toHaveValue("smtp.example.com");
    expect(within(dialog).getByLabelText("SMTP port")).toHaveValue(587);

    // hasAuth: true on the fixture — username/password stay blank (never
    // returned decrypted) with a "leave blank to keep current" label.
    await user.click(within(dialog).getByRole("tab", { name: "Authentication" }));
    expect(within(dialog).getByLabelText("Username (leave blank to keep current)")).toHaveValue("");

    await user.clear(within(dialog).getByLabelText("Name"));
    await user.type(within(dialog).getByLabelText("Name"), "Backup");
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await screen.findByText("Backup")).toBeInTheDocument();

    const patchCall = fetchMock.mock.calls.find(
      ([, init]) => init?.method === "PATCH",
    ) as [string, RequestInit];
    const patchBody = JSON.parse(patchCall[1].body as string);
    expect(patchBody).toMatchObject({ name: "Backup", host: "smtp.example.com", port: 587 });
    expect(patchBody.username).toBeUndefined();
    expect(patchBody.password).toBeUndefined();
  });

  it("turns on Allow any From address under Sender identity (#491)", async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url === "/api/smtp-profiles" && (!init || init.method === undefined))
        return Promise.resolve(jsonResponse(200, { smtpProfiles: [exampleProfile] }));
      if (url === "/api/smtp-profiles/s1" && init?.method === "PATCH")
        return Promise.resolve(jsonResponse(200, { smtpProfile: { ...exampleProfile, allowAnyFrom: true } }));
      throw new Error(`Unexpected fetch to ${url}`);
    });

    render(<SmtpProfilesPage />);
    await screen.findByText("Primary");
    await user.click(screen.getByRole("button", { name: "Edit Primary" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("tab", { name: "Sender identity" }));
    const allowAny = within(dialog).getByRole("switch", { name: "Allow any From address" });
    expect(allowAny).not.toBeChecked();
    await user.click(allowAny);
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    const patchCall = fetchMock.mock.calls.find(([, init]) => init?.method === "PATCH") as [string, RequestInit];
    expect(JSON.parse(patchCall[1].body as string)).toMatchObject({ allowAnyFrom: true });
  });

  it("adds a profile through the dialog", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { smtpProfiles: [] }));
    render(<SmtpProfilesPage />);
    await screen.findByText("No email servers yet");

    await user.click(screen.getByRole("button", { name: "Add email server" }));
    const dialog = await screen.findByRole("dialog");

    await user.type(within(dialog).getByLabelText("Name"), "Primary");
    await user.type(within(dialog).getByLabelText("SMTP host"), "smtp.example.com");
    await user.clear(within(dialog).getByLabelText("SMTP port"));
    await user.type(within(dialog).getByLabelText("SMTP port"), "587");
    await user.type(within(dialog).getByLabelText("From name"), "LatestArr");
    await user.type(within(dialog).getByLabelText("From email"), "digest@example.com");

    fetchMock.mockResolvedValueOnce(jsonResponse(201, { smtpProfile: exampleProfile }));
    await user.click(within(dialog).getByRole("button", { name: "Add email server" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByText("Primary")).toBeInTheDocument();

    const [, init] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toMatchObject({
      name: "Primary",
      host: "smtp.example.com",
      port: 587,
      // Port 587 is STARTTLS, not implicit TLS — regression test for the
      // form defaulting "Use implicit TLS" on for a port that isn't 465
      // (a real Dreamhost user hit exactly this: implicit TLS on a
      // STARTTLS-only port fails the handshake outright).
      secure: false,
      defaultFromName: "LatestArr",
      defaultFromEmail: "digest@example.com",
    });
  });

  it("defaults 'Use implicit TLS' on when the port is changed to 465", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { smtpProfiles: [] }));
    render(<SmtpProfilesPage />);
    await screen.findByText("No email servers yet");

    await user.click(screen.getByRole("button", { name: "Add email server" }));
    const dialog = await screen.findByRole("dialog");

    const secureToggle = within(dialog).getByLabelText("Use implicit TLS (port 465)");
    expect(secureToggle).not.toBeChecked();

    await user.clear(within(dialog).getByLabelText("SMTP port"));
    await user.type(within(dialog).getByLabelText("SMTP port"), "465");
    expect(secureToggle).toBeChecked();

    await user.clear(within(dialog).getByLabelText("SMTP port"));
    await user.type(within(dialog).getByLabelText("SMTP port"), "587");
    expect(secureToggle).not.toBeChecked();
  });

  it("does not override the toggle once the user has set it manually", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { smtpProfiles: [] }));
    render(<SmtpProfilesPage />);
    await screen.findByText("No email servers yet");

    await user.click(screen.getByRole("button", { name: "Add email server" }));
    const dialog = await screen.findByRole("dialog");

    const secureToggle = within(dialog).getByLabelText("Use implicit TLS (port 465)");
    await user.click(secureToggle);
    expect(secureToggle).toBeChecked();

    await user.clear(within(dialog).getByLabelText("SMTP port"));
    await user.type(within(dialog).getByLabelText("SMTP port"), "587");
    expect(secureToggle).toBeChecked();
  });

  it("tests a connection and shows the result", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { smtpProfiles: [exampleProfile] }));
    render(<SmtpProfilesPage />);
    await screen.findByText("Primary");

    fetchMock.mockResolvedValueOnce(jsonResponse(200, { ok: false, message: "Connection timed out" }));
    await user.click(screen.getByRole("button", { name: "Test connection" }));

    expect(await screen.findByText("Connection timed out")).toBeInTheDocument();
  });

  it("sends a test email", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { smtpProfiles: [exampleProfile] }));
    render(<SmtpProfilesPage />);
    await screen.findByText("Primary");

    await user.click(screen.getByRole("button", { name: "Send test email" }));
    await user.type(screen.getByLabelText("Test email recipient"), "me@example.com");

    fetchMock.mockResolvedValueOnce(jsonResponse(200, { ok: true, messageId: "abc123" }));
    await user.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenLastCalledWith(
        "/api/smtp-profiles/s1/send-test",
        expect.objectContaining({ method: "POST" }),
      ),
    );
  });

  it("deletes a profile after confirmation", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { smtpProfiles: [exampleProfile] }));
    render(<SmtpProfilesPage />);
    await screen.findByText("Primary");

    render(<ConfirmHost />);
    await user.click(screen.getByRole("button", { name: "Delete Primary" }));
    fetchMock.mockResolvedValueOnce({ status: 204, ok: true, json: () => Promise.resolve(undefined) });
    await user.click(await screen.findByRole("button", { name: "Delete email server" }));

    await waitFor(() => expect(screen.queryByText("Primary")).not.toBeInTheDocument());
    expect(screen.getByText("No email servers yet")).toBeInTheDocument();
  });

  it("has no accessibility violations in the empty state", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { smtpProfiles: [] }));
    const { container } = render(<SmtpProfilesPage />);
    await screen.findByText("No email servers yet");

    expect(await axe(container)).toHaveNoViolations();
  });

  it("has no accessibility violations with a populated list", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { smtpProfiles: [exampleProfile] }));
    const { container } = render(<SmtpProfilesPage />);
    await screen.findByText("Primary");

    expect(await axe(container)).toHaveNoViolations();
  });

  it("has no accessibility violations with the add-profile dialog open", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { smtpProfiles: [] }));
    render(<SmtpProfilesPage />);
    await screen.findByText("No email servers yet");

    await user.click(screen.getByRole("button", { name: "Add email server" }));
    await screen.findByRole("dialog");

    expect(await axe(document.body)).toHaveNoViolations();
  });
});

describe("System email", () => {
  function answer(routes: Record<string, (init?: RequestInit) => unknown>) {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      const route = routes[`${init?.method ?? "GET"} ${url}`];
      if (!route) throw new Error(`Unexpected fetch to ${init?.method ?? "GET"} ${url}`);
      return Promise.resolve(route(init));
    });
  }

  it("chooses the profile for reset links, and says when WEB_ORIGIN would break them", async () => {
    const saved: unknown[] = [];
    answer({
      "GET /api/smtp-profiles": () => jsonResponse(200, { smtpProfiles: [exampleProfile] }),
      "GET /api/settings/system-mail": () =>
        jsonResponse(200, { smtpProfileId: null, resetLinks: { available: false, reason: "no_system_mail" }, webOrigin: null }),
      "PUT /api/settings/system-mail": (init) => {
        saved.push(JSON.parse(init!.body as string));
        return jsonResponse(200, {
          smtpProfileId: "s1",
          resetLinks: { available: false, reason: "origin_mismatch" },
          webOrigin: "http://localhost:3000",
        });
      },
    });
    render(<SmtpProfilesPage />);
    expect(await screen.findByText(/Choose an email server to let people reset/)).toBeInTheDocument();
    selectOption(screen.getByLabelText("System email server"), "Primary");
    await waitFor(() => expect(saved).toEqual([{ smtpProfileId: "s1" }]));
    expect(await screen.findByText(/WEB_ORIGIN is http:\/\/localhost:3000/)).toBeInTheDocument();
  });
});
