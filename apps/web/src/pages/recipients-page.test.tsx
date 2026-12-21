import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RecipientsPage } from "./recipients-page";
import { chooseFromMore } from "@/test/more-menu";

// People and Groups are tabs (#512); the other tab's content is hidden.
async function showTab(user: { click: (element: Element) => Promise<void> }, name: "People" | "Groups") {
  await user.click(screen.getByRole("tab", { name: new RegExp(`^${name}`) }));
}
import { ConfirmHost } from "@/components/confirm-dialog";
import { selectOption } from "@/test/select";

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

const alice = {
  id: "r1",
  email: "alice@example.com",
  displayName: "Alice",
  isActive: true,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const everyoneGroup = {
  id: "g1",
  name: "Everyone",
  description: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

describe("RecipientsPage", () => {
  it("shows empty states for both recipients and groups", async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url === "/api/recipients") return Promise.resolve(jsonResponse(200, { recipients: [] }));
      if (url === "/api/recipient-groups") return Promise.resolve(jsonResponse(200, { groups: [] }));
      throw new Error(`Unexpected fetch to ${url}`);
    });

    render(<MemoryRouter><RecipientsPage /></MemoryRouter>);

    expect(await screen.findByText("No recipients yet")).toBeInTheDocument();
    expect(await screen.findByText("No groups yet")).toBeInTheDocument();
  });

  // #398: the setup checklist sends people here after connecting a source.
  it("imports a source's users from the Recipients page", async () => {
    const user = userEvent.setup();
    const recipients: unknown[] = [];
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url === "/api/recipients") return Promise.resolve(jsonResponse(200, { recipients: [...recipients] }));
      if (url === "/api/recipient-groups" && !init?.method) return Promise.resolve(jsonResponse(200, { groups: [] }));
      if (url === "/api/sources")
        return Promise.resolve(
          jsonResponse(200, {
            sources: [
              { id: "s1", name: "Home Tautulli", kind: "tautulli" },
              { id: "s2", name: "Books", kind: "booklore" },
            ],
          }),
        );
      if (url === "/api/sources/s1/users")
        return Promise.resolve(
          jsonResponse(200, { users: [{ externalId: "1", username: "Alice", email: "alice@example.com" }] }),
        );
      if (url === "/api/recipients/import") {
        recipients.push(alice);
        return Promise.resolve(jsonResponse(201, { created: recipients, skipped: [] }));
      }
      if (url === "/api/recipient-groups" && init?.method === "POST")
        return Promise.resolve(jsonResponse(201, { group: { id: "g1", name: "Home Tautulli", description: null } }));
      if (url === "/api/recipient-groups/g1/members") return Promise.resolve(jsonResponse(204, undefined));
      return Promise.resolve(jsonResponse(404, { error: "Not found" }));
    });

    render(<MemoryRouter><RecipientsPage /></MemoryRouter>);
    await screen.findByText("No recipients yet");
    await user.click(await screen.findByRole("button", { name: "From a source" }));
    // Only sources that can list users are offered.
    expect(screen.queryByRole("button", { name: "Import users from Books" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Import users from Home Tautulli" }));

    const dialog = await screen.findByRole("dialog", { name: "Import users from Home Tautulli" });
    await within(dialog).findByText("alice@example.com");
    await user.click(within(dialog).getByRole("button", { name: "Import 1 person" }));
    await waitFor(() => expect(dialog.textContent).toMatch(/Added\s*1\s*recipient/));
    // The page reloads its lists, so the new recipient shows.
    await user.click(within(dialog).getByRole("button", { name: "Done" }));
    expect(await screen.findByText("Alice")).toBeInTheDocument();
  });

  it("points to the Sources page when no source can import users", async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation((url: string) => {
      if (url === "/api/recipients") return Promise.resolve(jsonResponse(200, { recipients: [] }));
      if (url === "/api/recipient-groups") return Promise.resolve(jsonResponse(200, { groups: [] }));
      if (url === "/api/sources") return Promise.resolve(jsonResponse(200, { sources: [] }));
      return Promise.resolve(jsonResponse(404, { error: "Not found" }));
    });

    render(
      <MemoryRouter>
        <RecipientsPage />
      </MemoryRouter>,
    );
    await user.click(await screen.findByRole("button", { name: "From a source" }));
    expect(screen.getByRole("link", { name: "Sources" })).toHaveAttribute("href", "/sources");
  });

  // #512: status is a badge on the row, changed in Edit (or in bulk).
  it("shows status as a badge and pauses someone from the edit dialog", async () => {
    const user = userEvent.setup();
    const patches: unknown[] = [];
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url === "/api/recipients" && (!init || init.method === undefined))
        return Promise.resolve(jsonResponse(200, { recipients: [alice] }));
      if (url === "/api/recipient-groups") return Promise.resolve(jsonResponse(200, { groups: [] }));
      if (url === "/api/recipients/r1/groups") return Promise.resolve(jsonResponse(200, { groups: [] }));
      if (url === "/api/recipients/r1" && init?.method === "PATCH") {
        patches.push(JSON.parse(init.body as string));
        return Promise.resolve(jsonResponse(200, { recipient: { ...alice, isActive: false } }));
      }
      throw new Error(`Unexpected fetch to ${url}`);
    });

    render(<MemoryRouter><RecipientsPage /></MemoryRouter>);
    const row = (await screen.findByText("Alice")).closest("tr")!;
    expect(within(row).getByText("Active")).toBeInTheDocument();
    expect(within(row).queryByRole("switch")).not.toBeInTheDocument();

    await user.click(within(row).getByRole("button", { name: "Edit alice@example.com" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("switch", { name: "Active" }));
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(within(row).getByText("Inactive")).toBeInTheDocument());
    expect(patches).toEqual([expect.objectContaining({ isActive: false })]);
  });

  it("opens on Groups from ?tab=groups, and switches tabs", async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation((url: string) => {
      if (url === "/api/recipients") return Promise.resolve(jsonResponse(200, { recipients: [alice] }));
      if (url === "/api/recipient-groups") return Promise.resolve(jsonResponse(200, { groups: [everyoneGroup] }));
      throw new Error(`Unexpected fetch to ${url}`);
    });
    render(
      <MemoryRouter initialEntries={["/recipients?tab=groups"]}>
        <RecipientsPage />
      </MemoryRouter>,
    );
    expect(await screen.findByRole("tab", { name: /^Groups/ })).toHaveAttribute("aria-selected", "true");
    await user.click(screen.getByRole("tab", { name: /^People/ }));
    expect(screen.getByRole("tab", { name: /^People/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Alice");
  });

  // #383: their own choice, which an editor can't switch back.
  it("shows when someone unsubscribed, with no switch to turn them back on", async () => {
    const gone = { ...alice, id: "r2", email: "gone@example.com", displayName: "Gone", unsubscribedAt: "2026-11-12T10:00:00.000Z" };
    fetchMock.mockImplementation((url: string) => {
      if (url === "/api/recipients") return Promise.resolve(jsonResponse(200, { recipients: [alice, gone], memberships: [] }));
      if (url === "/api/recipient-groups") return Promise.resolve(jsonResponse(200, { groups: [] }));
      throw new Error(`Unexpected fetch to ${url}`);
    });
    render(<MemoryRouter><RecipientsPage /></MemoryRouter>);
    const row = (await screen.findByText("Gone")).closest("tr")!;
    expect(within(row).getByText("Unsubscribed")).toBeInTheDocument();
    expect(within(row).getByText(/Nov/)).toBeInTheDocument();
    expect(within(row).getByText(/by their link/)).toBeInTheDocument();
    expect(screen.queryAllByRole("switch")).toHaveLength(0);
    // The explainer is behind one button now (#512).
    await userEvent.click(screen.getByRole("button", { name: "What Inactive and Unsubscribed mean" }));
    expect(await screen.findByRole("link", { name: "More about the difference" })).toHaveAttribute(
      "href",
      "https://www.latestarr.app/docs/recipients#active-inactive-and-unsubscribed",
    );
  });

  // Someone who asked by reply: marked by an editor, undone only by an admin.
  it("marks someone unsubscribed from the edit dialog, and an admin can subscribe them again", async () => {
    const user = userEvent.setup();
    const marked = { ...alice, unsubscribedAt: "2026-11-27T10:00:00.000Z", unsubscribedBy: "Jeremy" };
    const posts: string[] = [];
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      if (url === "/api/recipients" && method === "GET") return Promise.resolve(jsonResponse(200, { recipients: [alice] }));
      if (url === "/api/recipient-groups") return Promise.resolve(jsonResponse(200, { groups: [] }));
      if (url === "/api/recipients/r1/groups") return Promise.resolve(jsonResponse(200, { groups: [] }));
      if (method === "POST") posts.push(url);
      if (url === "/api/recipients/r1/unsubscribe") return Promise.resolve(jsonResponse(200, { recipient: marked }));
      if (url === "/api/recipients/r1/resubscribe") return Promise.resolve(jsonResponse(200, { recipient: { ...alice, unsubscribedAt: null, unsubscribedBy: null } }));
      throw new Error(`Unexpected fetch to ${method} ${url}`);
    });
    render(
      <MemoryRouter>
        <RecipientsPage />
        <ConfirmHost />
      </MemoryRouter>,
    );
    await screen.findByText("Alice");

    await user.click(screen.getByRole("button", { name: "Edit alice@example.com" }));
    let dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Mark as unsubscribed" }));
    const ask = await screen.findByRole("alertdialog", { name: "Mark alice@example.com as unsubscribed?" });
    expect(ask).toHaveTextContent("kept even if they're deleted and added again");
    await user.click(within(ask).getByRole("button", { name: "Mark as unsubscribed" }));

    await waitFor(() => expect(posts).toEqual(["/api/recipients/r1/unsubscribe"]));
    const row = screen.getByText("Alice").closest("tr")!;
    expect(await within(row).findByText("Unsubscribed")).toBeInTheDocument();
    expect(within(row).getByText(/marked by Jeremy/)).toBeInTheDocument();

    dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("marked by Jeremy");
    await user.click(within(dialog).getByRole("button", { name: "Subscribe again" }));
    const again = await screen.findByRole("alertdialog", { name: "Subscribe alice@example.com again?" });
    expect(again).toHaveTextContent("Only do this if they asked");
    await user.click(within(again).getByRole("button", { name: "Subscribe again" }));
    await waitFor(() => expect(posts).toEqual(["/api/recipients/r1/unsubscribe", "/api/recipients/r1/resubscribe"]));
    // The open dialog hides the page from role queries, so look past it.
    expect(await within(row).findByText("Active")).toBeInTheDocument();
  }, 60000);

  it("adds a recipient through the dialog", async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation((url: string) => {
      if (url === "/api/recipients") return Promise.resolve(jsonResponse(200, { recipients: [] }));
      if (url === "/api/recipient-groups") return Promise.resolve(jsonResponse(200, { groups: [] }));
      throw new Error(`Unexpected fetch to ${url}`);
    });

    render(<MemoryRouter><RecipientsPage /></MemoryRouter>);
    await screen.findByText("No recipients yet");

    await user.click(screen.getByRole("button", { name: "Add recipient" }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Email"), "alice@example.com");
    await user.type(within(dialog).getByLabelText("Name (optional)"), "Alice");

    fetchMock.mockResolvedValueOnce(jsonResponse(201, { recipient: alice }));
    await user.click(within(dialog).getByRole("button", { name: "Add recipient" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByText("Alice")).toBeInTheDocument();
  });

  it("filters recipients by name or email as the search box changes", async () => {
    const user = userEvent.setup();
    const bob = {
      id: "r2",
      email: "bob@example.com",
      displayName: "Bob",
      isActive: true,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    };
    fetchMock.mockImplementation((url: string) => {
      if (url === "/api/recipients") return Promise.resolve(jsonResponse(200, { recipients: [alice, bob] }));
      if (url === "/api/recipient-groups") return Promise.resolve(jsonResponse(200, { groups: [] }));
      throw new Error(`Unexpected fetch to ${url}`);
    });

    render(<MemoryRouter><RecipientsPage /></MemoryRouter>);
    await screen.findByText("Alice");
    expect(screen.getByText("Bob")).toBeInTheDocument();
    expect(screen.getByText("2 recipients")).toBeInTheDocument();

    await user.type(screen.getByLabelText("Search recipients by name or email"), "bob@");

    expect(screen.queryByText("Alice")).not.toBeInTheDocument();
    expect(screen.getByText("Bob")).toBeInTheDocument();
    expect(screen.getByText("1 of 2 match")).toBeInTheDocument();

    await user.clear(screen.getByLabelText("Search recipients by name or email"));
    await user.type(screen.getByLabelText("Search recipients by name or email"), "nobody-matches-this");
    expect(await screen.findByText(/No recipients match/)).toBeInTheDocument();
  });

  it("paginates a large recipient list with Previous/Next controls", async () => {
    const user = userEvent.setup();
    // Zero-padded so alphabetical (the default Name sort) matches numeric order.
    const many = Array.from({ length: 30 }, (_, i) => ({
      id: `r${i}`,
      email: `person${String(i).padStart(2, "0")}@example.com`,
      displayName: `Person ${String(i).padStart(2, "0")}`,
      isActive: true,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    }));
    fetchMock.mockImplementation((url: string) => {
      if (url === "/api/recipients") return Promise.resolve(jsonResponse(200, { recipients: many }));
      if (url === "/api/recipient-groups") return Promise.resolve(jsonResponse(200, { groups: [] }));
      throw new Error(`Unexpected fetch to ${url}`);
    });

    render(<MemoryRouter><RecipientsPage /></MemoryRouter>);
    await screen.findByText("Person 00");

    expect(screen.getByText("Person 24")).toBeInTheDocument();
    expect(screen.queryByText("Person 25")).not.toBeInTheDocument();
    expect(screen.getByText("Page 1 of 2")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Next" }));

    expect(await screen.findByText("Person 29")).toBeInTheDocument();
    expect(screen.queryByText("Person 00")).not.toBeInTheDocument();
    expect(screen.getByText("Page 2 of 2")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  });

  it("sorts recipients by clicking a column header, toggling direction on repeat clicks", async () => {
    const user = userEvent.setup();
    const bob = {
      id: "r2",
      email: "bob@example.com",
      displayName: "Bob",
      isActive: false,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    };
    fetchMock.mockImplementation((url: string) => {
      if (url === "/api/recipients") return Promise.resolve(jsonResponse(200, { recipients: [alice, bob] }));
      if (url === "/api/recipient-groups") return Promise.resolve(jsonResponse(200, { groups: [] }));
      throw new Error(`Unexpected fetch to ${url}`);
    });

    function names() {
      // The Name cell's first line; a second, phone-only line repeats the
      // email. It's the second cell, after the row's checkbox.
      return screen
        .getAllByRole("row")
        .slice(1)
        .map((row) => within(row).getAllByRole("cell")[1]!.querySelector("p")!.textContent);
    }

    render(<MemoryRouter><RecipientsPage /></MemoryRouter>);
    await screen.findByText("Alice");

    // Default sort is by name ascending: Alice, then Bob.
    expect(names()).toEqual(["Alice", "Bob"]);

    const nameHeader = screen.getByRole("columnheader", { name: "Name" });
    expect(nameHeader).toHaveAttribute("aria-sort", "ascending");

    await user.click(within(nameHeader).getByRole("button", { name: "Name" }));
    expect(nameHeader).toHaveAttribute("aria-sort", "descending");
    expect(names()).toEqual(["Bob", "Alice"]);

    await user.click(screen.getByRole("button", { name: "Status" }));
    expect(names()).toEqual(["Bob", "Alice"]);
  });

  it("edits a recipient's email and name through the edit dialog", async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url === "/api/recipients" && (!init || init.method === undefined))
        return Promise.resolve(jsonResponse(200, { recipients: [alice] }));
      if (url === "/api/recipient-groups" && (!init || init.method === undefined))
        return Promise.resolve(jsonResponse(200, { groups: [] }));
      if (url === "/api/recipients/r1/groups") return Promise.resolve(jsonResponse(200, { groups: [] }));
      if (url === "/api/recipients/r1" && init?.method === "PATCH") {
        return Promise.resolve(
          jsonResponse(200, {
            recipient: { ...alice, email: "alice2@example.com", displayName: "Alice Two" },
          }),
        );
      }
      throw new Error(`Unexpected fetch to ${url}`);
    });

    render(<MemoryRouter><RecipientsPage /></MemoryRouter>);
    await screen.findByText("Alice");

    await user.click(screen.getByRole("button", { name: "Edit alice@example.com" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByLabelText("Email")).toHaveValue("alice@example.com");
    expect(within(dialog).getByLabelText("Name (optional)")).toHaveValue("Alice");

    await user.clear(within(dialog).getByLabelText("Email"));
    await user.type(within(dialog).getByLabelText("Email"), "alice2@example.com");
    await user.clear(within(dialog).getByLabelText("Name (optional)"));
    await user.type(within(dialog).getByLabelText("Name (optional)"), "Alice Two");
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));

    expect(await screen.findByText("Alice Two")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    const patchCall = fetchMock.mock.calls.find(
      ([, init]) => init?.method === "PATCH",
    ) as [string, RequestInit];
    expect(JSON.parse(patchCall[1].body as string)).toEqual({
      email: "alice2@example.com",
      displayName: "Alice Two",
    });
  });

  // Group changes wait for Save, like the name and email (#295 follow-up).
  it("changes a recipient's groups from the edit dialog when saved, including a new group", async () => {
    const user = userEvent.setup();
    const vips = { ...everyoneGroup, id: "g2", name: "VIPs" };
    const writes: string[] = [];
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      if (method !== "GET") writes.push(`${method} ${url}`);
      if (url === "/api/recipients") return Promise.resolve(jsonResponse(200, { recipients: [alice] }));
      if (url === "/api/recipient-groups" && method === "GET")
        return Promise.resolve(jsonResponse(200, { groups: [everyoneGroup] }));
      if (url === "/api/recipients/r1/groups") return Promise.resolve(jsonResponse(200, { groups: [everyoneGroup] }));
      if (url === "/api/recipient-groups" && method === "POST") return Promise.resolve(jsonResponse(201, { group: vips }));
      if (url.startsWith("/api/recipient-groups/g") && url.includes("/members"))
        return Promise.resolve({ status: 204, ok: true, json: () => Promise.resolve(undefined) });
      if (url.match(/^\/api\/recipient-groups\/g\d$/))
        return Promise.resolve(jsonResponse(200, { group: everyoneGroup, members: [] }));
      throw new Error(`Unexpected fetch to ${method} ${url}`);
    });

    render(<MemoryRouter><RecipientsPage /></MemoryRouter>);
    await screen.findByText("Alice");

    await user.click(screen.getByRole("button", { name: "Edit alice@example.com" }));
    const dialog = await screen.findByRole("dialog");
    const theirGroups = await within(dialog).findByRole("list", { name: "Their groups" });
    expect(within(theirGroups).getByText("Everyone")).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Remove from Everyone" }));
    await user.type(within(dialog).getByLabelText("New group name"), "VIPs{Enter}");
    expect(within(dialog).getByText("VIPs")).toBeInTheDocument();
    expect(within(dialog).getByText("(new)")).toBeInTheDocument();
    // A new group with an existing group's name just adds them to it.
    await user.type(within(dialog).getByLabelText("New group name"), "everyone");
    await user.click(within(dialog).getByRole("button", { name: "New group" }));
    await user.click(within(dialog).getByRole("button", { name: "Remove from Everyone" }));
    // Nothing is saved yet.
    expect(writes).toEqual([]);
    expect(within(dialog).getByText("Unsaved changes")).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(writes).toEqual([
      "POST /api/recipient-groups",
      "POST /api/recipient-groups/g2/members",
      "DELETE /api/recipient-groups/g1/members/r1",
    ]);
  });

  it("asks before closing with group changes that aren't saved", async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation((url: string) => {
      if (url === "/api/recipients") return Promise.resolve(jsonResponse(200, { recipients: [alice] }));
      if (url === "/api/recipient-groups") return Promise.resolve(jsonResponse(200, { groups: [everyoneGroup] }));
      if (url === "/api/recipients/r1/groups") return Promise.resolve(jsonResponse(200, { groups: [] }));
      throw new Error(`Unexpected fetch to ${url}`);
    });
    render(
      <MemoryRouter>
        <RecipientsPage />
        <ConfirmHost />
      </MemoryRouter>,
    );
    await screen.findByText("Alice");
    await user.click(screen.getByRole("button", { name: "Edit alice@example.com" }));
    const dialog = await screen.findByRole("dialog");
    selectOption(await within(dialog).findByLabelText("Add to a group"), "Everyone");
    await user.click(within(dialog).getByRole("button", { name: "Add" }));

    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    const ask = await screen.findByRole("alertdialog", { name: "Discard unsaved changes?" });
    await user.click(within(ask).getByRole("button", { name: "Keep editing" }));
    expect(screen.getByRole("dialog", { name: "Edit recipient" })).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await user.click(await screen.findByRole("button", { name: "Discard" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Edit recipient" })).not.toBeInTheDocument());
  });

  // #286: changes made in the edit panel used to show in the Groups section
  // only after a page refresh.
  it(
    "updates the Groups section straight away when the edit panel changes groups",
    async () => {
      const user = userEvent.setup();
      const members: Record<string, (typeof alice)[]> = { g1: [] };
      const vips = { ...everyoneGroup, id: "g2", name: "VIPs" };
      fetchMock.mockImplementation((url: string, init?: RequestInit) => {
        const method = init?.method ?? "GET";
        if (url === "/api/recipients") return Promise.resolve(jsonResponse(200, { recipients: [alice] }));
        if (url === "/api/recipient-groups" && method === "GET")
          return Promise.resolve(jsonResponse(200, { groups: [everyoneGroup] }));
        if (url === "/api/recipient-groups" && method === "POST") {
          members.g2 = [];
          return Promise.resolve(jsonResponse(201, { group: vips }));
        }
        if (url === "/api/recipients/r1/groups") return Promise.resolve(jsonResponse(200, { groups: [] }));
        const member = url.match(/^\/api\/recipient-groups\/(g\d)\/members$/);
        if (member && method === "POST") {
          members[member[1]!] = [alice];
          return Promise.resolve({ status: 204, ok: true, json: () => Promise.resolve(undefined) });
        }
        const group = url.match(/^\/api\/recipient-groups\/(g\d)$/);
        if (group) return Promise.resolve(jsonResponse(200, { group: everyoneGroup, members: members[group[1]!] }));
        throw new Error(`Unexpected fetch to ${method} ${url}`);
      });

      render(<MemoryRouter><RecipientsPage /></MemoryRouter>);
      await screen.findByText("Everyone");
      await showTab(user, "Groups");
      await user.click(screen.getByRole("button", { name: "Everyone" }));
      expect(await screen.findByText("No members yet.")).toBeInTheDocument();

      await showTab(user, "People");
      await user.click(screen.getByRole("button", { name: "Edit alice@example.com" }));
      const dialog = await screen.findByRole("dialog");
      await within(dialog).findByText("Not in any groups yet.");
      selectOption(within(dialog).getByLabelText("Add to a group"), "Everyone");
      await user.click(within(dialog).getByRole("button", { name: "Add" }));
      await user.type(within(dialog).getByLabelText("New group name"), "VIPs");
      await user.click(within(dialog).getByRole("button", { name: "New group" }));
      await within(dialog).findByText("VIPs");

      await user.click(within(dialog).getByRole("button", { name: "Save changes" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

      await showTab(user, "Groups");
      expect(await screen.findByLabelText("Remove alice@example.com from group")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "VIPs" })).toBeInTheDocument();
    },
    150000,
  );

  // #287: a searchable picker, sorted by name, instead of a plain dropdown
  // in the order people were added.
  describe("adding people to a group", () => {
    const people = [
      { ...alice, id: "r1", email: "zed@example.com", displayName: "Zed" },
      { ...alice, id: "r2", email: "effuse@example.com", displayName: "Effuse" },
      { ...alice, id: "r3", email: "2fast@example.com", displayName: null },
      { ...alice, id: "r4", email: "old@example.com", displayName: "Émile", isActive: false },
    ];

    function mockGroupWithMembers() {
      fetchMock.mockImplementation((url: string, init?: RequestInit) => {
        if (url === "/api/recipients") return Promise.resolve(jsonResponse(200, { recipients: people }));
        if (url === "/api/recipient-groups") return Promise.resolve(jsonResponse(200, { groups: [everyoneGroup] }));
        if (url === "/api/recipient-groups/g1")
          return Promise.resolve(jsonResponse(200, { group: everyoneGroup, members: [] }));
        if (url === "/api/recipient-groups/g1/members" && init?.method === "POST")
          return Promise.resolve({ status: 204, ok: true, json: () => Promise.resolve(undefined) });
        throw new Error(`Unexpected fetch to ${url}`);
      });
    }

    async function openGroup(user: ReturnType<typeof userEvent.setup>) {
      render(<MemoryRouter><RecipientsPage /></MemoryRouter>);
      await screen.findByText("Everyone");
      await showTab(user, "Groups");
      await user.click(screen.getByRole("button", { name: "Everyone" }));
      await screen.findByText("No members yet.");
      return screen.getByRole("combobox", { name: "Add a recipient to this group" });
    }

    it("lists people by name, numbers first, and marks inactive ones", async () => {
      const user = userEvent.setup();
      mockGroupWithMembers();
      const picker = await openGroup(user);

      await user.click(picker);
      const options = within(await screen.findByRole("listbox")).getAllByRole("option");
      expect(options.map((option) => option.textContent)).toEqual([
        "2fast@example.com",
        "Effuseeffuse@example.com",
        "Émileold@example.com · inactive",
        "Zedzed@example.com",
      ]);
    });

    it("narrows the list by name or email as you type, ignoring case and accents", async () => {
      const user = userEvent.setup();
      mockGroupWithMembers();
      const picker = await openGroup(user);

      await user.type(picker, "EFF");
      expect(within(screen.getByRole("listbox")).getAllByRole("option").map((o) => o.textContent)).toEqual([
        "Effuseeffuse@example.com",
      ]);
      await user.clear(picker);
      await user.type(picker, "emile");
      expect(screen.getAllByRole("option")).toHaveLength(1);
      await user.clear(picker);
      await user.type(picker, "zed@");
      expect(screen.getByRole("option", { name: /^Zed/ })).toBeInTheDocument();
      await user.clear(picker);
      await user.type(picker, "nobody");
      expect(screen.getByText("Nobody matches.")).toBeInTheDocument();
    });

    it("adds people by click or keyboard, one after another, without closing", async () => {
      const user = userEvent.setup();
      mockGroupWithMembers();
      const picker = await openGroup(user);

      await user.type(picker, "eff");
      await user.click(screen.getByRole("option", { name: /^Effuse/ }));
      expect(await screen.findByLabelText("Remove effuse@example.com from group")).toBeInTheDocument();
      expect(picker).toHaveValue("");
      expect(picker).toHaveFocus();

      await user.type(picker, "z");
      await user.keyboard("{Enter}");
      expect(await screen.findByLabelText("Remove zed@example.com from group")).toBeInTheDocument();

      // Arrow keys move through the list; people already added are gone from it.
      await user.keyboard("{ArrowDown}{ArrowDown}");
      expect(picker).toHaveAttribute("aria-expanded", "true");
      const active = document.getElementById(picker.getAttribute("aria-activedescendant")!);
      expect(active?.textContent).toBe("Émileold@example.com · inactive");
      await user.keyboard("{Escape}");
      expect(picker).toHaveAttribute("aria-expanded", "false");

      const adds = fetchMock.mock.calls.filter(([url]) => url === "/api/recipient-groups/g1/members");
      expect(adds.map(([, init]) => JSON.parse((init as RequestInit).body as string).recipientId)).toEqual(["r2", "r1"]);
    });

    it("has no accessibility violations with the list open", async () => {
      const user = userEvent.setup();
      mockGroupWithMembers();
      const picker = await openGroup(user);
      await user.click(picker);
      await screen.findByRole("listbox");
      // The list is in a portal, outside the render container.
      expect(await axe(document.body, { rules: { region: { enabled: false } } })).toHaveNoViolations();
    });
  });

  it("sorts the recipient list by name naturally, ignoring case and accents", async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url === "/api/recipients")
        return Promise.resolve(
          jsonResponse(200, {
            recipients: [
              { ...alice, id: "a", displayName: "item 10", email: "a@example.com" },
              { ...alice, id: "b", displayName: "Item 2", email: "b@example.com" },
              { ...alice, id: "c", displayName: "éclair", email: "c@example.com" },
              { ...alice, id: "d", displayName: "Echo", email: "d@example.com" },
            ],
          }),
        );
      if (url === "/api/recipient-groups") return Promise.resolve(jsonResponse(200, { groups: [] }));
      throw new Error(`Unexpected fetch to ${url}`);
    });
    render(<MemoryRouter><RecipientsPage /></MemoryRouter>);
    await screen.findByText("Echo");
    const table = screen.getByRole("table", { name: "Recipients" });
    const names = within(table)
      .getAllByRole("row")
      .slice(1)
      .map((row) => within(row).getAllByRole("cell")[1]!.textContent);
    expect(names.map((name) => name?.split("@")[0])).toEqual([
      expect.stringMatching(/^Echo/),
      expect.stringMatching(/^éclair/),
      expect.stringMatching(/^Item 2/),
      expect.stringMatching(/^item 10/),
    ]);
  });

  it("edits a group's name through the edit dialog", async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url === "/api/recipients") return Promise.resolve(jsonResponse(200, { recipients: [] }));
      if (url === "/api/recipient-groups" && (!init || init.method === undefined))
        return Promise.resolve(jsonResponse(200, { groups: [everyoneGroup] }));
      if (url === "/api/recipient-groups/g1" && init?.method === "PATCH") {
        return Promise.resolve(
          jsonResponse(200, { group: { ...everyoneGroup, name: "Everyone (renamed)" } }),
        );
      }
      throw new Error(`Unexpected fetch to ${url}`);
    });

    render(<MemoryRouter><RecipientsPage /></MemoryRouter>);
    await screen.findByText("Everyone");
    await showTab(user, "Groups");

    await user.click(screen.getByRole("button", { name: "Edit Everyone" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByLabelText("Name")).toHaveValue("Everyone");

    await user.clear(within(dialog).getByLabelText("Name"));
    await user.type(within(dialog).getByLabelText("Name"), "Everyone (renamed)");
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await screen.findByText("Everyone (renamed)")).toBeInTheDocument();

    const patchCall = fetchMock.mock.calls.find(
      ([, init]) => init?.method === "PATCH",
    ) as [string, RequestInit];
    expect(JSON.parse(patchCall[1].body as string)).toEqual({ name: "Everyone (renamed)" });
  });

  it("deletes a group after confirmation", async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation((url: string) => {
      if (url === "/api/recipients") return Promise.resolve(jsonResponse(200, { recipients: [] }));
      if (url === "/api/recipient-groups") return Promise.resolve(jsonResponse(200, { groups: [everyoneGroup] }));
      throw new Error(`Unexpected fetch to ${url}`);
    });

    render(<MemoryRouter><RecipientsPage /></MemoryRouter>);
    await screen.findByText("Everyone");

    render(<ConfirmHost />);
    await showTab(user, "Groups");
    await chooseFromMore(user, "Everyone", "Delete…");
    fetchMock.mockResolvedValueOnce({ status: 204, ok: true, json: () => Promise.resolve(undefined) });
    await user.click(await screen.findByRole("button", { name: "Delete group" }));

    await waitFor(() => expect(screen.queryByText("Everyone")).not.toBeInTheDocument());
  });

  // #332 finding 13 and #400: the table shows and filters by group, and
  // several people can be changed at once.
  describe("groups in the table and changing several recipients at once", () => {
    const bob = { ...alice, id: "r2", email: "bob@example.com", displayName: "Bob" };
    const cara = { ...alice, id: "r3", email: "cara@example.com", displayName: "Cara" };
    const family = { ...everyoneGroup, id: "g1", name: "Family" };
    const friends = { ...everyoneGroup, id: "g2", name: "Friends" };

    interface BulkBody {
      action: string;
      ids: string[];
      groupId?: string;
    }

    // A server that remembers bulk changes, so the page's reload shows them.
    function fakeServer(initial: {
      recipients: (typeof alice)[];
      groups?: (typeof everyoneGroup)[];
      memberships?: { recipientId: string; groupId: string }[];
    }) {
      const state = {
        recipients: [...initial.recipients],
        groups: initial.groups ?? [],
        memberships: [...(initial.memberships ?? [])],
      };
      const bulk: BulkBody[] = [];
      fetchMock.mockImplementation((url: string, init?: RequestInit) => {
        const method = init?.method ?? "GET";
        if (url === "/api/recipients" && method === "GET")
          return Promise.resolve(
            jsonResponse(200, { recipients: [...state.recipients], memberships: [...state.memberships] }),
          );
        if (url === "/api/recipient-groups" && method === "GET")
          return Promise.resolve(jsonResponse(200, { groups: state.groups }));
        if (url === "/api/recipients/bulk" && method === "POST") {
          const body = JSON.parse(init!.body as string) as BulkBody;
          bulk.push(body);
          const ids = new Set(body.ids);
          const inGroup = (id: string) =>
            state.memberships.some((m) => m.recipientId === id && m.groupId === body.groupId);
          let changed = 0;
          if (body.action === "activate" || body.action === "deactivate") {
            const isActive = body.action === "activate";
            changed = state.recipients.filter((r) => ids.has(r.id) && r.isActive !== isActive).length;
            state.recipients = state.recipients.map((r) => (ids.has(r.id) ? { ...r, isActive } : r));
          } else if (body.action === "unsubscribe") {
            changed = state.recipients.filter((r) => ids.has(r.id) && !("unsubscribedAt" in r)).length;
            state.recipients = state.recipients.map((r) =>
              ids.has(r.id) ? ({ ...r, unsubscribedAt: "2026-11-27T10:00:00.000Z", unsubscribedBy: "Admin" } as typeof r) : r,
            );
          } else if (body.action === "delete") {
            changed = state.recipients.filter((r) => ids.has(r.id)).length;
            state.recipients = state.recipients.filter((r) => !ids.has(r.id));
          } else if (body.action === "addToGroup") {
            const joining = body.ids.filter((id) => !inGroup(id));
            changed = joining.length;
            state.memberships.push(...joining.map((recipientId) => ({ recipientId, groupId: body.groupId! })));
          } else if (body.action === "removeFromGroup") {
            changed = body.ids.filter(inGroup).length;
            state.memberships = state.memberships.filter((m) => !(ids.has(m.recipientId) && m.groupId === body.groupId));
          }
          return Promise.resolve(jsonResponse(200, { changed, requested: body.ids.length }));
        }
        throw new Error(`Unexpected fetch to ${method} ${url}`);
      });
      return { state, bulk };
    }

    const rowOf = (name: string) => screen.getByText(name).closest("tr")!;
    const bar = () => screen.getByRole("group", { name: "Change the selected recipients" });

    it("shows each person's groups and narrows the list to one group, or to nobody's", async () => {
      fakeServer({
        recipients: [alice, bob],
        groups: [friends, family],
        memberships: [
          { recipientId: "r1", groupId: "g2" },
          { recipientId: "r1", groupId: "g1" },
        ],
      });
      render(<MemoryRouter><RecipientsPage /></MemoryRouter>);
      await screen.findByText("Alice");

      // By name, whatever order they were joined in.
      await waitFor(() =>
        expect(
          within(rowOf("Alice"))
            .getAllByRole("listitem")
            .map((item) => item.textContent),
        ).toEqual(["Family", "Friends"]),
      );
      expect(rowOf("Bob")).toHaveTextContent("No groups");
      expect(screen.getByText("2 recipients")).toBeInTheDocument();

      selectOption(screen.getByLabelText("Show recipients in"), "Not in a group");
      expect(screen.queryByText("Alice")).not.toBeInTheDocument();
      expect(screen.getByText("Bob")).toBeInTheDocument();
      expect(screen.getByText("1 of 2 match")).toBeInTheDocument();

      selectOption(screen.getByLabelText("Show recipients in"), "Family");
      expect(screen.getByText("Alice")).toBeInTheDocument();
      expect(screen.queryByText("Bob")).not.toBeInTheDocument();
    });

    it("makes the ticked recipients inactive in one request", async () => {
      const user = userEvent.setup();
      const { bulk } = fakeServer({ recipients: [alice, bob, cara] });
      render(<MemoryRouter><RecipientsPage /></MemoryRouter>);
      await screen.findByText("Alice");

      await user.click(screen.getByRole("checkbox", { name: "Select alice@example.com" }));
      await user.click(screen.getByRole("checkbox", { name: "Select cara@example.com" }));
      expect(within(bar()).getByText("2 selected")).toBeInTheDocument();
      // The actions take the search row's place.
      expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();

      await user.click(within(bar()).getByRole("button", { name: "Make inactive" }));
      await waitFor(() => expect(screen.getAllByText("Inactive")).toHaveLength(2));
      expect(bulk).toEqual([{ action: "deactivate", ids: ["r1", "r3"] }]);
      expect(within(rowOf("Bob")).getByText("Active")).toBeInTheDocument();
      // Still ticked, ready for a second change to the same people.
      expect(within(bar()).getByText("2 selected")).toBeInTheDocument();

      await user.click(within(bar()).getByRole("button", { name: "Clear selection" }));
      expect(screen.getByRole("searchbox")).toBeInTheDocument();
      // Focus isn't left on a button that's gone.
      expect(screen.getByRole("checkbox", { name: "Select everyone" })).toHaveFocus();
    });

    it("selects everyone that matches, beyond the page, and adds them to a group", async () => {
      const user = userEvent.setup();
      const crowd = Array.from({ length: 30 }, (_, i) => ({
        ...alice,
        id: `p${i}`,
        email: `person${String(i).padStart(2, "0")}@example.com`,
        displayName: `Person ${String(i).padStart(2, "0")}`,
      }));
      const { bulk } = fakeServer({ recipients: crowd, groups: [family] });
      render(<MemoryRouter><RecipientsPage /></MemoryRouter>);
      await screen.findByText("Person 00");

      const everyone = screen.getByRole("checkbox", { name: "Select everyone on this page" });
      await user.click(screen.getByRole("checkbox", { name: "Select person03@example.com" }));
      expect(everyone).toBePartiallyChecked();
      await user.click(everyone);
      expect(within(bar()).getByText("25 selected")).toBeInTheDocument();
      await user.click(within(bar()).getByRole("button", { name: "Select all 30" }));
      expect(within(bar()).getByText("30 selected")).toBeInTheDocument();

      await user.click(within(bar()).getByRole("button", { name: "Add to group" }));
      const dialog = await screen.findByRole("dialog", { name: "Add 30 recipients to a group" });
      // The only group is already chosen.
      await user.click(within(dialog).getByRole("button", { name: "Add to group" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

      expect(bulk).toHaveLength(1);
      expect(bulk[0]).toMatchObject({ action: "addToGroup", groupId: "g1" });
      expect(bulk[0]!.ids).toHaveLength(30);
      await waitFor(() => expect(within(rowOf("Person 00")).getByRole("list")).toHaveTextContent("Family"));
    }, 60000);

    it("offers only the groups someone ticked is in when removing from a group", async () => {
      const user = userEvent.setup();
      const { bulk } = fakeServer({
        recipients: [alice, bob],
        groups: [family, friends],
        memberships: [{ recipientId: "r1", groupId: "g2" }],
      });
      render(<MemoryRouter><RecipientsPage /></MemoryRouter>);
      await screen.findByText("Alice");

      await user.click(screen.getByRole("checkbox", { name: "Select bob@example.com" }));
      await user.click(within(bar()).getByRole("button", { name: "Remove from group" }));
      let dialog = await screen.findByRole("dialog", { name: "Remove 1 recipient from a group" });
      expect(within(dialog).getByText("They aren't in any groups.")).toBeInTheDocument();
      await user.keyboard("{Escape}");

      await user.click(screen.getByRole("checkbox", { name: "Select alice@example.com" }));
      await user.click(within(bar()).getByRole("button", { name: "Remove from group" }));
      dialog = await screen.findByRole("dialog", { name: "Remove 2 recipients from a group" });
      // Friends is the only group either is in, so it's the one offered.
      expect(within(dialog).getByLabelText("Group")).toHaveTextContent("Friends");
      await user.click(within(dialog).getByRole("button", { name: "Remove from group" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

      expect(bulk).toEqual([{ action: "removeFromGroup", ids: ["r1", "r2"], groupId: "g2" }]);
      await waitFor(() => expect(rowOf("Alice")).toHaveTextContent("No groups"));
    }, 60000);

    it("asks before deleting the ticked recipients, with how many", async () => {
      const user = userEvent.setup();
      const { bulk } = fakeServer({ recipients: [alice, bob, cara] });
      render(
        <MemoryRouter>
          <RecipientsPage />
          <ConfirmHost />
        </MemoryRouter>,
      );
      await screen.findByText("Alice");

      await user.click(screen.getByRole("checkbox", { name: "Select alice@example.com" }));
      await user.click(screen.getByRole("checkbox", { name: "Select bob@example.com" }));
      await user.click(within(bar()).getByRole("button", { name: "Delete" }));
      let dialog = await screen.findByRole("alertdialog", { name: "Delete 2 recipients?" });
      expect(dialog).toHaveTextContent("This can't be undone.");
      await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
      expect(bulk).toEqual([]);
      expect(screen.getByText("Alice")).toBeInTheDocument();

      await user.click(within(bar()).getByRole("button", { name: "Delete" }));
      dialog = await screen.findByRole("alertdialog", { name: "Delete 2 recipients?" });
      await user.click(within(dialog).getByRole("button", { name: "Delete 2 recipients" }));

      await waitFor(() => expect(screen.queryByText("Alice")).not.toBeInTheDocument());
      expect(bulk).toEqual([{ action: "delete", ids: ["r1", "r2"] }]);
      expect(screen.getByText("Cara")).toBeInTheDocument();
      // Nobody is ticked any more, so the search row is back.
      expect(screen.getByRole("searchbox")).toBeInTheDocument();
    }, 60000);

    it("asks before marking the ticked recipients unsubscribed", async () => {
      const user = userEvent.setup();
      const { bulk } = fakeServer({ recipients: [alice, bob, cara] });
      render(
        <MemoryRouter>
          <RecipientsPage />
          <ConfirmHost />
        </MemoryRouter>,
      );
      await screen.findByText("Alice");

      await user.click(screen.getByRole("checkbox", { name: "Select alice@example.com" }));
      await user.click(screen.getByRole("checkbox", { name: "Select cara@example.com" }));
      await user.click(within(bar()).getByRole("button", { name: "Mark unsubscribed" }));
      const dialog = await screen.findByRole("alertdialog", { name: "Mark 2 recipients as unsubscribed?" });
      await user.click(within(dialog).getByRole("button", { name: "Mark as unsubscribed" }));

      await waitFor(() => expect(within(rowOf("Alice")).getByText("Unsubscribed")).toBeInTheDocument());
      expect(bulk).toEqual([{ action: "unsubscribe", ids: ["r1", "r3"] }]);
      expect(within(rowOf("Bob")).getByText("Active")).toBeInTheDocument();
    }, 60000);

    it("says being inactive isn't kept when deleting someone inactive", async () => {
      const user = userEvent.setup();
      fakeServer({ recipients: [alice, { ...bob, isActive: false }] });
      render(
        <MemoryRouter>
          <RecipientsPage />
          <ConfirmHost />
        </MemoryRouter>,
      );
      await screen.findByText("Bob");
      await user.click(screen.getByRole("checkbox", { name: "Select bob@example.com" }));
      await user.click(within(bar()).getByRole("button", { name: "Delete" }));
      const dialog = await screen.findByRole("alertdialog", { name: "Delete 1 recipient?" });
      expect(dialog).toHaveTextContent("Being inactive isn't kept");
      expect(dialog).toHaveTextContent("mark them unsubscribed instead");
      // Answered, so no question is left open for the next test.
      await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    }, 60000);

    it("has no accessibility violations with recipients ticked", async () => {
      const user = userEvent.setup();
      fakeServer({
        recipients: [alice, bob],
        groups: [family, friends],
        memberships: [{ recipientId: "r1", groupId: "g1" }],
      });
      const { container } = render(<MemoryRouter><RecipientsPage /></MemoryRouter>);
      await screen.findByText("Alice");
      await user.click(screen.getByRole("checkbox", { name: "Select alice@example.com" }));
      expect(within(bar()).getByText("1 selected")).toBeInTheDocument();
      expect(await axe(container)).toHaveNoViolations();
    });
  });

  it("has no accessibility violations with both empty states shown", async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url === "/api/recipients") return Promise.resolve(jsonResponse(200, { recipients: [] }));
      if (url === "/api/recipient-groups") return Promise.resolve(jsonResponse(200, { groups: [] }));
      throw new Error(`Unexpected fetch to ${url}`);
    });

    const { container } = render(<MemoryRouter><RecipientsPage /></MemoryRouter>);
    await screen.findByText("No recipients yet");
    await screen.findByText("No groups yet");

    expect(await axe(container)).toHaveNoViolations();
  });

  it("has no accessibility violations with recipients and groups populated", async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url === "/api/recipients") return Promise.resolve(jsonResponse(200, { recipients: [alice] }));
      if (url === "/api/recipient-groups") return Promise.resolve(jsonResponse(200, { groups: [everyoneGroup] }));
      throw new Error(`Unexpected fetch to ${url}`);
    });

    const { container } = render(<MemoryRouter><RecipientsPage /></MemoryRouter>);
    await screen.findByText("Alice");
    await screen.findByText("Everyone");

    expect(await axe(container)).toHaveNoViolations();
  });

  it("has no accessibility violations with the add-recipient dialog open", async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation((url: string) => {
      if (url === "/api/recipients") return Promise.resolve(jsonResponse(200, { recipients: [] }));
      if (url === "/api/recipient-groups") return Promise.resolve(jsonResponse(200, { groups: [] }));
      throw new Error(`Unexpected fetch to ${url}`);
    });

    render(<MemoryRouter><RecipientsPage /></MemoryRouter>);
    await screen.findByText("No recipients yet");
    await user.click(screen.getByRole("button", { name: "Add recipient" }));
    await screen.findByRole("dialog");

    expect(await axe(document.body)).toHaveNoViolations();
  });

  // #453: new people can be left out on the review, without editing the file.
  it("leaves unticked new people out of a file import", async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url === "/api/recipients" && !init?.method) return Promise.resolve(jsonResponse(200, { recipients: [], memberships: [] }));
      if (url === "/api/recipient-groups") return Promise.resolve(jsonResponse(200, { groups: [] }));
      if (url === "/api/recipients/imports/latest") return Promise.resolve(jsonResponse(200, { import: null }));
      if (url === "/api/recipients/import" && init?.method === "POST") {
        const body = JSON.parse(init.body as string);
        if (body.dryRun) {
          return Promise.resolve(
            jsonResponse(200, {
              plan: {
                create: [
                  { email: "ann@example.com", groups: ["Club"] },
                  { email: "bo@example.com", groups: ["Club"] },
                  { email: "cy@example.com" },
                ],
                update: [],
                nameDifferences: 0,
                unchanged: [],
                skipped: [],
                groups: [{ name: "Club", isNew: true, adding: 2 }],
              },
            }),
          );
        }
        return Promise.resolve(
          jsonResponse(201, { created: [], updated: [], unchanged: [], skipped: [], createdGroups: [], membershipsAdded: 0 }),
        );
      }
      return Promise.resolve(jsonResponse(404, { error: "Not found" }));
    });

    render(<MemoryRouter><RecipientsPage /></MemoryRouter>);
    await screen.findByText("No recipients yet");
    await user.click(screen.getByRole("button", { name: "Import" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Paste recipients"), {
      target: { value: "email,groups\nann@example.com,Club\nbo@example.com,Club\ncy@example.com," },
    });
    await user.click(within(dialog).getByRole("button", { name: "Review" }));
    await within(dialog).findByText(/3 new recipients/);
    const newPeople = within(dialog).getByRole("region", { name: "New" });
    const all = within(newPeople).getByRole("checkbox", { name: "Select all" }) as HTMLInputElement;
    expect(all).toBeChecked();
    expect(await axe(document.body)).toHaveNoViolations();

    await user.click(within(newPeople).getByRole("checkbox", { name: /ann@example\.com/ }));
    expect(all.indeterminate).toBe(true);
    expect(within(dialog).getByText(/^2 new recipients/)).toBeInTheDocument();
    expect(within(dialog).getByRole("region", { name: "Groups" })).toHaveTextContent("Adding 1 person");
    expect(within(dialog).getByRole("button", { name: "Import 3 changes" })).toBeInTheDocument();

    // None, then the Club group goes too, as no one would join it.
    await user.click(all);
    expect(all).toBeChecked();
    await user.click(all);
    expect(within(newPeople).getByText("0 of 3 selected")).toBeInTheDocument();
    expect(within(dialog).queryByRole("region", { name: "Groups" })).not.toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Nothing to import" })).toBeDisabled();

    await user.click(within(newPeople).getByRole("checkbox", { name: /cy@example\.com/ }));
    await user.click(within(dialog).getByRole("button", { name: "Import 1 change" }));
    await within(dialog).findByText("Your list is updated.");
    const sent = fetchMock.mock.calls.filter(([url]) => url === "/api/recipients/import").at(-1)!;
    expect(JSON.parse((sent[1] as RequestInit).body as string)).toEqual({ rows: [{ email: "cy@example.com" }] });
  });

  // #288: nothing changes until the review is confirmed.
  it("reviews an import before applying it, then adds and renames recipients", async () => {
    const user = userEvent.setup();
    const existing = { id: "r1", email: "old@example.com", displayName: "Old", isActive: true };
    const added = { id: "r2", email: "new@example.com", displayName: "New Person", isActive: true };
    let imported = false;
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url === "/api/recipients" && (!init || init.method === undefined))
        return Promise.resolve(
          jsonResponse(
            200,
            imported
              ? {
                  recipients: [{ ...existing, displayName: "Renamed" }, added],
                  memberships: [{ recipientId: "r2", groupId: "g9" }],
                }
              : { recipients: [existing], memberships: [] },
          ),
        );
      if (url === "/api/recipient-groups") return Promise.resolve(jsonResponse(200, { groups: [] }));
      if (url === "/api/recipients/import" && init?.method === "POST") {
        const body = JSON.parse(init.body as string);
        if (body.dryRun) {
          // #452: names are only changed when asked.
          return Promise.resolve(
            jsonResponse(200, {
              plan: {
                create: [{ email: "new@example.com", displayName: "New Person" }],
                update: body.updateNames
                  ? [{ id: "r1", email: "old@example.com", displayName: "Renamed", previousName: "Old" }]
                  : [],
                nameDifferences: 1,
                unchanged: body.updateNames ? [] : [{ email: "old@example.com" }],
                skipped: [{ email: "bad", reason: "Invalid email address" }],
                groups: [{ name: "Book club", isNew: true, adding: 1 }],
              },
            }),
          );
        }
        imported = true;
        return Promise.resolve(
          jsonResponse(201, {
            created: [added],
            updated: [{ ...existing, displayName: "Renamed" }],
            unchanged: [],
            skipped: [{ email: "bad", reason: "Invalid email address" }],
            createdGroups: [{ id: "g9", name: "Book club", description: null }],
            membershipsAdded: 1,
          }),
        );
      }
      throw new Error(`Unexpected fetch to ${url}`);
    });

    render(<MemoryRouter><RecipientsPage /></MemoryRouter>);
    await screen.findByText("Old");

    await user.click(screen.getByRole("button", { name: "Import" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("File format")).toBeInTheDocument();

    fireEvent.change(within(dialog).getByLabelText("Paste recipients"), {
      target: { value: "email,name,groups\nnew@example.com,New Person,Book club\nold@example.com,Renamed,\nbad,x,\nnot a row at all" },
    });
    expect(within(dialog).getByText(/2 rows found, 2 lines couldn't be read/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Review" }));

    // The review: nothing imported yet, and names are kept unless asked (#452).
    expect(await within(dialog).findByText(/1 new recipient, 1 already on the list/)).toBeInTheDocument();
    expect(within(dialog).queryByRole("region", { name: "Name changes" })).not.toBeInTheDocument();
    const useNames = within(dialog).getByRole("checkbox", { name: "Use the names in the file" });
    expect(useNames).toHaveAccessibleDescription(/In the file, 1 person has a different name from the one on your list/);
    expect(useNames).not.toBeChecked();
    await user.click(useNames);
    expect(await within(dialog).findByText(/1 new recipient, 1 name change, 0 already on the list/)).toBeInTheDocument();
    expect(within(dialog).getByRole("region", { name: "Name changes" })).toHaveTextContent("Old → Renamed");
    expect(within(dialog).getByRole("region", { name: "Skipped" })).toHaveTextContent("Couldn't read this line");
    expect(within(dialog).getByRole("region", { name: "Groups" })).toHaveTextContent(/Book clubNew groupAdding 1 person/);
    const calls = () => fetchMock.mock.calls.filter(([url]) => url === "/api/recipients/import");
    expect(calls()).toHaveLength(2);
    const rows = [
      { email: "new@example.com", displayName: "New Person", groups: ["Book club"] },
      { email: "old@example.com", displayName: "Renamed" },
    ];
    expect(JSON.parse(calls()[0]![1].body as string)).toEqual({ rows, dryRun: true });
    expect(JSON.parse(calls()[1]![1].body as string)).toEqual({ rows, dryRun: true, updateNames: true });

    await user.click(within(dialog).getByRole("button", { name: "Import 3 changes" }));
    await within(dialog).findByText("Group memberships");
    const values = within(dialog).getAllByRole("definition");
    expect(within(dialog).getAllByRole("term").map((term, i) => `${term.textContent} ${values[i]!.textContent}`)).toEqual([
      "Added 1",
      "Renamed 1",
      "Group memberships 1",
      "Groups created 1",
      "Skipped 1",
    ]);
    expect(JSON.parse(calls()[2]![1].body as string)).toEqual({ rows, updateNames: true });

    await user.click(within(dialog).getByRole("button", { name: "Done" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await screen.findByText("New Person")).toBeInTheDocument();
    expect(screen.getByText("Renamed")).toBeInTheDocument();
    // The new group appears under Groups without a reload, and in the
    // table beside the person who joined it.
    expect(within(screen.getByText("New Person").closest("tr")!).getByRole("list")).toHaveTextContent("Book club");
    await showTab(user, "Groups");
    expect(screen.getByRole("button", { name: "Book club" })).toBeInTheDocument();
  });

  // #288 part 3: the latest import can be undone for a day.
  it("undoes the last import from the page, then reloads the lists", async () => {
    const user = userEvent.setup();
    let undone = false;
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url === "/api/recipients" && (!init || init.method === undefined)) {
        const people = [{ id: "r1", email: "kept@example.com", displayName: "Kept", isActive: true }];
        if (!undone) people.push({ id: "r2", email: "added@example.com", displayName: "Added", isActive: true });
        return Promise.resolve(jsonResponse(200, { recipients: people }));
      }
      if (url === "/api/recipient-groups") return Promise.resolve(jsonResponse(200, { groups: [] }));
      if (url === "/api/recipients/imports/latest") {
        return Promise.resolve(
          jsonResponse(200, {
            import: {
              id: "imp1",
              createdAt: "2026-10-11T10:00:00.000Z",
              undoneAt: null,
              counts: { created: 1, renamed: 0, joined: 0, createdGroups: 0 },
              canUndo: !undone,
            },
          }),
        );
      }
      if (url === "/api/recipients/imports/imp1/undo" && init?.method === "POST") {
        undone = true;
        return Promise.resolve(
          jsonResponse(200, { undone: { removed: 1, renamed: 0, leftGroups: 0, removedGroups: 0 }, skipped: [] }),
        );
      }
      throw new Error(`Unexpected fetch to ${url}`);
    });
    render(
      <MemoryRouter>
        <RecipientsPage />
        <ConfirmHost />
      </MemoryRouter>,
    );
    await screen.findByText("Added");
    await user.click(await screen.findByRole("button", { name: "Undo last import" }));

    const ask = await screen.findByRole("alertdialog", { name: "Undo the last import?" });
    expect(ask).toHaveTextContent("removes the 1 person it added");
    await user.click(within(ask).getByRole("button", { name: "Undo import" }));
    await waitFor(() => expect(screen.queryByText("Added")).not.toBeInTheDocument());
    expect(screen.getByText("Kept")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Undo last import" })).not.toBeInTheDocument();
  });

  it("has no accessibility violations with the import-recipients dialog open", async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation((url: string) => {
      if (url === "/api/recipients") return Promise.resolve(jsonResponse(200, { recipients: [] }));
      if (url === "/api/recipient-groups") return Promise.resolve(jsonResponse(200, { groups: [] }));
      throw new Error(`Unexpected fetch to ${url}`);
    });

    render(<MemoryRouter><RecipientsPage /></MemoryRouter>);
    await screen.findByText("No recipients yet");
    await user.click(screen.getByRole("button", { name: "Import" }));
    await screen.findByRole("dialog");

    expect(await axe(document.body)).toHaveNoViolations();
  });
});
