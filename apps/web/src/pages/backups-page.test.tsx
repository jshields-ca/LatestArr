import { render, screen, waitFor, within } from "@testing-library/react";
import { ConfirmHost } from "@/components/confirm-dialog";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { selectOption } from "@/test/select";

import { BackupsPage } from "./backups-page";

const fetchMock = vi.fn();
let calls: { method: string; url: string; body?: unknown }[];

function jsonResponse(status: number, body: unknown) {
  return { status, ok: status >= 200 && status < 300, json: () => Promise.resolve(body) };
}

const backup = {
  filename: "latestarr-backup-20260929T030000Z-v0.12.0-scheduled.zip",
  createdAt: "2026-09-29T03:00:00.000Z",
  version: "0.12.0",
  trigger: "scheduled",
  sizeBytes: 2.5 * 1024 * 1024,
};
const upgrade = { ...backup, filename: "latestarr-backup-20260901T030000Z-vearlier-pre-upgrade.zip", createdAt: "2026-09-01T03:00:00.000Z", version: "earlier", trigger: "pre-upgrade", sizeBytes: 900_000 };

function overview(extra: Record<string, unknown> = {}) {
  return {
    backups: [backup, upgrade],
    settings: { enabled: true, scheduleCron: "0 3 * * *", timezone: "UTC", retention: { mode: "count", keep: 7 } },
    lastRun: { at: "2026-09-29T03:00:00.000Z", ok: true, trigger: "scheduled", filename: backup.filename },
    nextRun: "2026-09-30T03:00:00.000Z",
    location: { path: "/app/data/backups", fromEnv: false, sameDiskAsDatabase: true },
    ...extra,
  };
}

beforeEach(() => {
  calls = [];
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  window.localStorage.removeItem("latestarr-container-name");
});

function answer(routes: Record<string, (body?: unknown) => ReturnType<typeof jsonResponse>>) {
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    const body = init?.body ? JSON.parse(init.body as string) : undefined;
    calls.push({ method, url, body });
    const route = routes[`${method} ${url}`];
    if (!route) throw new Error(`Unexpected fetch to ${method} ${url}`);
    return Promise.resolve(route(body));
  });
}

/** Opens the restore steps of the newest backup in the list. */
async function openRestoreSteps(user: ReturnType<typeof userEvent.setup>) {
  await user.click((await screen.findAllByRole("button", { name: /^Restore steps for the backup from/ }))[0]!);
}

describe("BackupsPage", () => {
  it("lists backups with download links, and warns when they share the database's disk", async () => {
    answer({ "GET /api/backups": () => jsonResponse(200, overview()) });
    const { container } = render(<BackupsPage />);
    expect(await screen.findByText("Last backup")).toBeInTheDocument();
    expect(screen.getByText("Next backup")).toBeInTheDocument();
    expect(screen.getByText("/app/data/backups")).toBeInTheDocument();
    expect(screen.getByText("2 backups, 3.4 MB")).toBeInTheDocument();
    expect(screen.getByRole("note")).toHaveTextContent("same disk as the database");
    // The settings card says what's set without reading the form.
    expect(screen.getByText("Daily at 3:00 AM (UTC), keeps the latest 7.")).toBeInTheDocument();
    expect(screen.getByText("Before upgrade")).toBeInTheDocument();
    expect(screen.getByText(/From before 0.12/)).toBeInTheDocument();
    expect(screen.getByText(/2.5 MB/)).toBeInTheDocument();
    const download = screen.getAllByRole("link", { name: /^Download the backup/ })[0]!;
    expect(download).toHaveAttribute("href", `/api/backups/${backup.filename}/download`);
    expect(await axe(container)).toHaveNoViolations();
  });

  it("backs up now and reloads the list", async () => {
    let made = false;
    answer({
      "GET /api/backups": () => jsonResponse(200, made ? overview({ backups: [backup] }) : overview({ backups: [], lastRun: null })),
      "POST /api/backups": () => {
        made = true;
        return jsonResponse(201, { backup });
      },
    });
    const user = userEvent.setup();
    render(<BackupsPage />);
    expect(await screen.findByText("No backups yet.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Back up now" }));
    expect(await screen.findByText(/LatestArr 0.12.0/)).toBeInTheDocument();
  });

  it("shows a failed backup's reason", async () => {
    answer({
      "GET /api/backups": () =>
        jsonResponse(200, overview({ lastRun: { at: "2026-09-30T03:00:00.000Z", ok: false, trigger: "scheduled", error: "ENOSPC: no space left on device" } })),
    });
    render(<BackupsPage />);
    expect(await screen.findByText(/The last backup failed.*no space left/)).toBeInTheDocument();
  });

  // The status comes from the files in the folder, so after BACKUP_PATH
  // changes it doesn't claim a backup the list doesn't show.
  it("bases the last backup on the backups in the folder", async () => {
    answer({ "GET /api/backups": () => jsonResponse(200, overview({ backups: [] })) });
    render(<BackupsPage />);
    expect(await screen.findByText("No backups yet.")).toBeInTheDocument();
    expect(screen.getByText(/None yet. Back up now/)).toBeInTheDocument();
  });

  it("opens restore steps for the backup chosen, one at a time", async () => {
    answer({ "GET /api/backups": () => jsonResponse(200, overview()) });
    const user = userEvent.setup();
    const { container } = render(<BackupsPage />);
    const [newest, older] = await screen.findAllByRole("button", { name: /^Restore steps for the backup from/ });
    expect(screen.queryByLabelText("Container name")).not.toBeInTheDocument();
    // The encryption key warning doesn't wait for the steps.
    expect(screen.getByText("Keep ENCRYPTION_KEY safe, separately.")).toBeInTheDocument();

    await user.click(older!);
    expect(older).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText(`docker exec -it latestarr node dist/cli.js restore ${upgrade.filename}`)).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();

    await user.click(newest!);
    expect(older).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText(`docker exec -it latestarr node dist/cli.js restore ${backup.filename}`)).toBeInTheDocument();
    expect(screen.getAllByLabelText("Container name")).toHaveLength(1);

    await user.click(newest!);
    expect(screen.queryByLabelText("Container name")).not.toBeInTheDocument();
  });

  it("copies the restore commands", async () => {
    answer({ "GET /api/backups": () => jsonResponse(200, overview()) });
    const user = userEvent.setup();
    vi.stubGlobal("isSecureContext", true);
    const writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue(undefined);
    render(<BackupsPage />);
    await openRestoreSteps(user);
    const command = `docker exec -it latestarr node dist/cli.js restore ${backup.filename}`;
    await user.click(await screen.findByRole("button", { name: `Copy: ${command}` }));
    expect(writeText).toHaveBeenCalledWith(command);
  });

  // #485: browsers only offer the clipboard API on https or localhost.
  it("still copies when opened over plain http", async () => {
    answer({ "GET /api/backups": () => jsonResponse(200, overview()) });
    const user = userEvent.setup();
    vi.stubGlobal("isSecureContext", false);
    let copied = "";
    const execCommand = vi.fn(() => {
      copied = (document.activeElement as HTMLTextAreaElement).value;
      return true;
    });
    Object.defineProperty(document, "execCommand", { value: execCommand, configurable: true });
    try {
      render(<BackupsPage />);
      await openRestoreSteps(user);
      await user.click(await screen.findByRole("button", { name: "Copy: docker restart latestarr" }));
      expect(execCommand).toHaveBeenCalledWith("copy");
      expect(copied).toBe("docker restart latestarr");
      expect(screen.queryByText("Couldn't copy")).not.toBeInTheDocument();
      expect(document.querySelector("textarea")).toBeNull();
    } finally {
      delete (document as { execCommand?: unknown }).execCommand;
    }
  });

  // #485: the container may not be called latestarr.
  it("puts the container's name into every command, and remembers it", async () => {
    answer({ "GET /api/backups": () => jsonResponse(200, overview()) });
    const user = userEvent.setup();
    const { unmount } = render(<BackupsPage />);
    await openRestoreSteps(user);
    const field = await screen.findByLabelText("Container name");
    await user.clear(field);
    await user.type(field, "latestarr-dev-testing");
    expect(screen.getByText(`docker exec -it latestarr-dev-testing node dist/cli.js check-backup ${backup.filename}`)).toBeInTheDocument();
    expect(screen.getByText(`docker exec -it latestarr-dev-testing node dist/cli.js restore ${backup.filename}`)).toBeInTheDocument();
    expect(screen.getByText("docker restart latestarr-dev-testing")).toBeInTheDocument();
    unmount();

    render(<BackupsPage />);
    await openRestoreSteps(user);
    expect(await screen.findByLabelText("Container name")).toHaveValue("latestarr-dev-testing");
    expect(screen.getByText("docker restart latestarr-dev-testing")).toBeInTheDocument();
  });

  it("won't put anything but a container name into the commands", async () => {
    answer({ "GET /api/backups": () => jsonResponse(200, overview()) });
    const user = userEvent.setup();
    render(<BackupsPage />);
    await openRestoreSteps(user);
    const field = await screen.findByLabelText("Container name");
    await user.clear(field);
    await user.type(field, "x; rm -rf ~");
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent("A container name uses letters, digits");
    expect(screen.getByText("docker restart latestarr")).toBeInTheDocument();
    expect(screen.queryByText(/rm -rf/, { selector: "code" })).not.toBeInTheDocument();
    // Not remembered either.
    expect(window.localStorage.getItem("latestarr-container-name")).toBeNull();
  });

  it("saves calendar retention", async () => {
    answer({
      "GET /api/backups": () => jsonResponse(200, overview()),
      "PUT /api/backups/settings": (body) => jsonResponse(200, overview({ settings: body })),
    });
    const user = userEvent.setup();
    render(<BackupsPage />);
    await user.click(await screen.findByRole("button", { name: "Change the schedule" }));
    selectOption(screen.getByLabelText("Which backups to keep"), "Daily, weekly, and monthly ones");
    const weeks = screen.getByLabelText("Weeks");
    await user.clear(weeks);
    await user.type(weeks, "8");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(calls.find((c) => c.method === "PUT")?.body).toEqual({
      enabled: true,
      scheduleCron: "0 3 * * *",
      timezone: "UTC",
      retention: { mode: "calendar", daily: 7, weekly: 8, monthly: 6 },
    }));
    // Saved: back to the sentence, with focus on its button.
    expect(await screen.findByText(/keeps 7 daily, 8 weekly, and 6 monthly/)).toBeInTheDocument();
    expect(screen.queryByLabelText("Which backups to keep")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Change the schedule" })).toHaveFocus();
    // Typing into number fields is slow under jsdom on a busy runner.
  }, 20_000);

  it("asks before closing the schedule with unsaved changes", async () => {
    answer({ "GET /api/backups": () => jsonResponse(200, overview()) });
    const user = userEvent.setup();
    render(<BackupsPage />);
    render(<ConfirmHost />);
    await user.click(await screen.findByRole("button", { name: "Change the schedule" }));
    await user.click(screen.getByRole("switch", { name: "Back up on a schedule" }));
    await user.click(screen.getByRole("button", { name: "Close the schedule settings" }));
    await user.click(await screen.findByRole("button", { name: "Keep editing" }));
    expect(screen.getByRole("switch", { name: "Back up on a schedule" })).not.toBeChecked();
    await user.click(screen.getByRole("button", { name: "Close the schedule settings" }));
    await user.click(await screen.findByRole("button", { name: "Discard" }));
    await waitFor(() => expect(screen.queryByRole("switch", { name: "Back up on a schedule" })).not.toBeInTheDocument());
  });

  it("deletes a backup after confirming", async () => {
    answer({
      "GET /api/backups": () => jsonResponse(200, overview()),
      [`DELETE /api/backups/${encodeURIComponent(upgrade.filename)}`]: () => ({ status: 204, ok: true, json: () => Promise.resolve(undefined) }),
    });
    const user = userEvent.setup();
    render(<BackupsPage />);
    await screen.findByText("Before upgrade");
    const row = screen.getByText("Before upgrade").closest("li") as HTMLElement;
    render(<ConfirmHost />);
    await user.click(within(row).getByRole("button", { name: /^More actions for the backup/ }));
    await user.click(await screen.findByRole("menuitem", { name: "Delete…" }));
    await user.click(await screen.findByRole("button", { name: "Delete backup" }));
    await waitFor(() => expect(screen.queryByText("Before upgrade")).not.toBeInTheDocument());
  });
});
