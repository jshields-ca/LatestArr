import { render, screen, waitFor, within } from "@testing-library/react";
import { ConfirmHost } from "@/components/confirm-dialog";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SourcesPage } from "./sources-page";
import { openSelect, selectOption } from "@/test/select";
import { chooseFromMore } from "@/test/more-menu";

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

const ALL_KINDS = ["tautulli", "plex", "jellyfin", "emby", "booklore", "bookorbit", "grimmory", "audiobookshelf", "romm", "pley"];

// SourcesPage fetches the sources list and the available adapter kinds
// in parallel on mount, so every render in these tests needs both queued.
// The import dialog loads its users, the groups, then the recipients, when it opens.
function mockLoad(sourcesBody: unknown, kinds: string[] = ALL_KINDS) {
  fetchMock.mockResolvedValueOnce(jsonResponse(200, sourcesBody));
  fetchMock.mockResolvedValueOnce(jsonResponse(200, { kinds }));
}

// Finds a POST/PATCH call by URL instead of a fixed array index, so an
// unrelated fetch added earlier in SourcesPage's mount sequence (or
// queued in a different order — Promise.all resolution order isn't
// guaranteed) doesn't silently break every mutating-call assertion here.
function findMutatingCall(url: string): [string, RequestInit] {
  const call = fetchMock.mock.calls.find(
    ([calledUrl, init]) => calledUrl === url && (init as RequestInit | undefined)?.method !== undefined,
  );
  if (!call) throw new Error(`No mutating call found for ${url}`);
  return call as [string, RequestInit];
}

const exampleSource = {
  id: "1",
  name: "Home Tautulli",
  kind: "tautulli",
  baseUrl: "http://localhost:8181",
  publicUrl: null,
  status: "unconfigured" as const,
  lastCheckedAt: null,
  lastError: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

// The form tests type a lot under jsdom, which can be slow on a busy machine.
describe("SourcesPage", { timeout: 30_000 }, () => {
  it("renders the empty state when there are no sources", async () => {
    mockLoad({ sources: [] });

    render(<SourcesPage />);

    expect(await screen.findByText("No sources yet")).toBeInTheDocument();
  });

  it("lists existing sources with their status", async () => {
    mockLoad({ sources: [exampleSource] });

    render(<SourcesPage />);

    expect(await screen.findByText("Home Tautulli")).toBeInTheDocument();
    expect(screen.getByText("Not yet tested")).toBeInTheDocument();
  });

  it("shows a friendly label for the source's kind rather than the raw adapter id", async () => {
    mockLoad({ sources: [{ ...exampleSource, kind: "bookorbit" }] });

    render(<SourcesPage />);

    expect(await screen.findByText("BookOrbit")).toBeInTheDocument();
    expect(screen.queryByText("bookorbit")).not.toBeInTheDocument();
  });

  it("shows the service's logo as a source's icon, with its type as a label", async () => {
    mockLoad({ sources: [exampleSource] });

    const { container } = render(<SourcesPage />);
    await screen.findByText("Home Tautulli");

    expect(container.querySelector('[data-kind="tautulli"] img')).toBeInTheDocument();
    expect(screen.getByText("Tautulli")).toBeInTheDocument();
  });

  it("lists source types alphabetically, each with its logo", async () => {
    const user = userEvent.setup();
    mockLoad({ sources: [] });
    render(<SourcesPage />);
    await screen.findByText("No sources yet");

    await user.click(screen.getByRole("button", { name: "Add source" }));
    const dialog = await screen.findByRole("dialog");
    openSelect(within(dialog).getByLabelText("Source type"));
    const options = screen.getAllByRole("option");
    const labels = options.map((option) => option.textContent);
    expect(labels).toEqual([...labels].sort((a, b) => a!.localeCompare(b!)));
    expect(labels).toContain("Jellyfin");
    for (const kind of ["jellyfin", "emby"]) {
      expect(document.querySelector(`[role="option"] [data-kind="${kind}"] img`)).toBeInTheDocument();
    }
  });

  it("adds a new source through the dialog", async () => {
    const user = userEvent.setup();
    mockLoad({ sources: [] });
    render(<SourcesPage />);
    await screen.findByText("No sources yet");

    await user.click(screen.getByRole("button", { name: "Add source" }));
    const dialog = await screen.findByRole("dialog");

    expect(within(dialog).getByLabelText("Source type")).toHaveTextContent("Audiobookshelf");
    selectOption(within(dialog).getByLabelText("Source type"), "Tautulli");
    await user.type(within(dialog).getByLabelText("Name"), "Home Tautulli");
    await user.type(within(dialog).getByLabelText("Base URL"), "http://localhost:8181");
    await user.type(within(dialog).getByLabelText("Tautulli API key"), "secret-key");

    fetchMock.mockResolvedValueOnce(jsonResponse(201, { source: exampleSource }));
    await user.click(within(dialog).getByRole("button", { name: "Add source" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByText("Home Tautulli")).toBeInTheDocument();

    const [, init] = findMutatingCall("/api/sources");
    expect(JSON.parse(init.body as string)).toEqual({
      name: "Home Tautulli",
      kind: "tautulli",
      baseUrl: "http://localhost:8181",
      credentials: { apiKey: "secret-key" },
    });
  });

  // Pley keeps a sign-in, never the password (#526), and asks for a
  // two-step code only when the account has one.
  it("signs in to Pley, moving to the two-step code when Pley asks for it", async () => {
    const user = userEvent.setup();
    mockLoad({ sources: [] });
    render(<SourcesPage />);
    await screen.findByText("No sources yet");

    await user.click(screen.getByRole("button", { name: "Add source" }));
    const dialog = await screen.findByRole("dialog");
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { available: false, reason: "Needs WEB_ORIGIN." }));
    selectOption(within(dialog).getByLabelText("Source type"), "Pley");
    expect(within(dialog).getByText(/keeps only that sign-in, never the password/)).toBeInTheDocument();
    // Pley's page can't be used without a public address, and says why.
    expect(await within(dialog).findByText("Needs WEB_ORIGIN.")).toBeInTheDocument();
    expect(within(dialog).getByRole("radio", { name: /On Pley's page/ })).toBeDisabled();
    await user.type(within(dialog).getByLabelText("Name"), "Home Pley");
    await user.type(within(dialog).getByLabelText("Base URL"), "http://localhost:7539");
    await user.type(within(dialog).getByLabelText("Pley username"), "jo");
    await user.type(within(dialog).getByLabelText("Pley password"), "hunter22");
    const code = within(dialog).getByLabelText("Two-step code (if the account uses it)");
    expect(code).not.toBeRequired();

    fetchMock.mockResolvedValueOnce(
      jsonResponse(400, { error: "This Pley account uses two-step sign-in. Enter the code from your authenticator app in Two-step code.", needs: "code" }),
    );
    await user.click(within(dialog).getByRole("button", { name: "Add source" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(/uses two-step sign-in/);
    await waitFor(() => expect(code).toHaveFocus());

    await user.type(code, "123456");
    fetchMock.mockResolvedValueOnce(jsonResponse(201, { source: { ...exampleSource, name: "Home Pley", kind: "pley" } }));
    await user.click(within(dialog).getByRole("button", { name: "Add source" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    const posts = fetchMock.mock.calls.filter(([url, init]) => url === "/api/sources" && (init as RequestInit | undefined)?.method === "POST");
    expect(JSON.parse((posts[1]![1] as RequestInit).body as string).credentials).toEqual({
      username: "jo",
      password: "hunter22",
      code: "123456",
    });
  });

  it("signs a Pley source in again only with a username and password", async () => {
    const user = userEvent.setup();
    mockLoad({ sources: [{ ...exampleSource, name: "Home Pley", kind: "pley" }] });
    render(<SourcesPage />);
    await screen.findByText("Home Pley");

    fetchMock.mockResolvedValueOnce(jsonResponse(200, { available: false, reason: "Needs WEB_ORIGIN." }));
    await user.click(screen.getByRole("button", { name: "Edit Home Pley" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByLabelText("Pley username (leave blank to keep the current sign-in)")).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText("Two-step code (if the account uses it)"), "123456");
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));

    expect(
      await within(dialog).findByText("Fill in the username and password to sign in again, or leave them blank to keep the current sign-in."),
    ).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([, init]) => (init as RequestInit | undefined)?.method === "PATCH")).toBe(false);
  });

  describe("signing in on Pley's page (#526)", () => {
    const assign = vi.fn();
    beforeEach(() => {
      vi.stubGlobal("location", { ...window.location, assign, href: window.location.href });
    });
    afterEach(() => assign.mockReset());

    it("picks Pley's page where it works, and sends the browser there instead of asking for a password", async () => {
      const user = userEvent.setup();
      mockLoad({ sources: [] });
      render(<SourcesPage />);
      await screen.findByText("No sources yet");

      await user.click(screen.getByRole("button", { name: "Add source" }));
      const dialog = await screen.findByRole("dialog");
      fetchMock.mockResolvedValueOnce(jsonResponse(200, { available: true }));
      selectOption(within(dialog).getByLabelText("Source type"), "Pley");
      // Pley's page is picked for you where it works; a password stays one click away.
      const page = within(dialog).getByRole("radio", { name: /On Pley's page/ });
      await waitFor(() => expect(page).toBeChecked());
      expect(within(dialog).queryByLabelText("Pley password")).not.toBeInTheDocument();
      await user.click(within(dialog).getByRole("radio", { name: /With a username and password/ }));
      expect(within(dialog).getByLabelText("Pley password")).toBeInTheDocument();
      await user.click(page);
      expect(within(dialog).queryByLabelText("Pley password")).not.toBeInTheDocument();

      await user.type(within(dialog).getByLabelText("Name"), "Home Pley");
      await user.type(within(dialog).getByLabelText("Base URL"), "http://localhost:7539");
      fetchMock.mockResolvedValueOnce(jsonResponse(200, { url: "https://pley.example.com/oauth/authorize?state=x" }));
      await user.click(within(dialog).getByRole("button", { name: "Continue to Pley" }));

      await waitFor(() => expect(assign).toHaveBeenCalledWith("https://pley.example.com/oauth/authorize?state=x"));
      const [, init] = findMutatingCall("/api/pley/authorize");
      expect(JSON.parse(init.body as string)).toEqual({ name: "Home Pley", baseUrl: "http://localhost:7539" });
    });

    it("never sends the browser to an address that isn't a web page", async () => {
      const user = userEvent.setup();
      mockLoad({ sources: [{ ...exampleSource, id: "p1", name: "Home Pley", kind: "pley" }] });
      render(<SourcesPage />);
      await screen.findByText("Home Pley");

      fetchMock.mockResolvedValueOnce(jsonResponse(200, { available: true }));
      await user.click(screen.getByRole("button", { name: "Edit Home Pley" }));
      const dialog = await screen.findByRole("dialog");
      fetchMock.mockResolvedValueOnce(jsonResponse(200, { url: "javascript:alert(1)" }));
      await user.click(await within(dialog).findByRole("button", { name: "Sign in again on Pley's page" }));

      expect(await within(dialog).findByText("Something went wrong. Please try again.")).toBeInTheDocument();
      expect(assign).not.toHaveBeenCalled();
    });

    it("signs an existing source in again on Pley's page", async () => {
      const user = userEvent.setup();
      mockLoad({ sources: [{ ...exampleSource, id: "p1", name: "Home Pley", kind: "pley" }] });
      render(<SourcesPage />);
      await screen.findByText("Home Pley");

      fetchMock.mockResolvedValueOnce(jsonResponse(200, { available: true }));
      await user.click(screen.getByRole("button", { name: "Edit Home Pley" }));
      const dialog = await screen.findByRole("dialog");
      fetchMock.mockResolvedValueOnce(jsonResponse(200, { url: "https://pley.example.com/oauth/authorize?state=y" }));
      await user.click(await within(dialog).findByRole("button", { name: "Sign in again on Pley's page" }));

      await waitFor(() => expect(assign).toHaveBeenCalledWith("https://pley.example.com/oauth/authorize?state=y"));
      const [, init] = findMutatingCall("/api/pley/authorize");
      expect(JSON.parse(init.body as string)).toEqual({ sourceId: "p1" });
    });
  });

  it("explains that a Tautulli source has no item links without a Public URL", async () => {
    const user = userEvent.setup();
    mockLoad({ sources: [] });
    render(<SourcesPage />);
    await screen.findByText("No sources yet");

    await user.click(screen.getByRole("button", { name: "Add source" }));
    const dialog = await screen.findByRole("dialog");
    const publicUrl = () => within(dialog).getByLabelText("Public URL (optional)");

    expect(publicUrl()).toHaveAccessibleDescription(/item links use the Base URL/);
    selectOption(within(dialog).getByLabelText("Source type"), "Tautulli");
    expect(publicUrl()).toHaveAccessibleDescription(/Use https:\/\/app\.plex\.tv/);
    expect(publicUrl()).toHaveAccessibleDescription(/left blank, items have no links/);
    selectOption(within(dialog).getByLabelText("Source type"), "Plex");
    expect(publicUrl()).toHaveAccessibleDescription(/Use https:\/\/app\.plex\.tv/);
    expect(publicUrl()).toHaveAccessibleDescription(/item links use the Base URL/);
  });

  it("adds a new source with an optional publicUrl", async () => {
    const user = userEvent.setup();
    mockLoad({ sources: [] });
    render(<SourcesPage />);
    await screen.findByText("No sources yet");

    await user.click(screen.getByRole("button", { name: "Add source" }));
    const dialog = await screen.findByRole("dialog");
    selectOption(within(dialog).getByLabelText("Source type"), "Tautulli");

    await user.type(within(dialog).getByLabelText("Name"), "Home Tautulli");
    await user.type(within(dialog).getByLabelText("Base URL"), "http://localhost:8181");
    await user.type(within(dialog).getByLabelText("Public URL (optional)"), "https://plex.example.com");
    await user.type(within(dialog).getByLabelText("Tautulli API key"), "secret-key");

    fetchMock.mockResolvedValueOnce(
      jsonResponse(201, { source: { ...exampleSource, publicUrl: "https://plex.example.com" } }),
    );
    await user.click(within(dialog).getByRole("button", { name: "Add source" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    const [, init] = findMutatingCall("/api/sources");
    expect(JSON.parse(init.body as string)).toEqual({
      name: "Home Tautulli",
      kind: "tautulli",
      baseUrl: "http://localhost:8181",
      publicUrl: "https://plex.example.com",
      credentials: { apiKey: "secret-key" },
    });
  });

  it("edits a source's name and base URL without touching credentials", async () => {
    const user = userEvent.setup();
    mockLoad({ sources: [exampleSource] });
    render(<SourcesPage />);
    await screen.findByText("Home Tautulli");

    await user.click(screen.getByRole("button", { name: "Edit Home Tautulli" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByLabelText("Name")).toHaveValue("Home Tautulli");
    expect(within(dialog).getByLabelText("Base URL")).toHaveValue("http://localhost:8181");
    expect(within(dialog).getByLabelText("Tautulli API key (leave blank to keep current)")).toHaveValue("");

    await user.clear(within(dialog).getByLabelText("Name"));
    await user.type(within(dialog).getByLabelText("Name"), "Renamed Tautulli");

    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, { source: { ...exampleSource, name: "Renamed Tautulli" } }),
    );
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await screen.findByText("Renamed Tautulli")).toBeInTheDocument();

    const [, init] = findMutatingCall("/api/sources/1");
    expect(JSON.parse(init.body as string)).toEqual({
      name: "Renamed Tautulli",
      baseUrl: "http://localhost:8181",
      // No publicUrl was ever set on this source and the field was left
      // blank, so it's still sent (always included on save) but as an
      // empty string rather than omitted.
      publicUrl: "",
    });
  });

  it("edits a source's publicUrl and can clear it back out", async () => {
    const user = userEvent.setup();
    mockLoad({ sources: [{ ...exampleSource, publicUrl: "https://plex.example.com" }] });
    render(<SourcesPage />);
    await screen.findByText("Home Tautulli");

    await user.click(screen.getByRole("button", { name: "Edit Home Tautulli" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByLabelText("Public URL (optional)")).toHaveValue("https://plex.example.com");

    await user.clear(within(dialog).getByLabelText("Public URL (optional)"));

    fetchMock.mockResolvedValueOnce(jsonResponse(200, { source: { ...exampleSource, publicUrl: null } }));
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    const [, init] = findMutatingCall("/api/sources/1");
    expect(JSON.parse(init.body as string)).toMatchObject({ publicUrl: "" });
  });

  describe("Where to watch (#540)", () => {
    const jellyfin = {
      ...exampleSource,
      id: "2",
      name: "Home Jellyfin",
      kind: "jellyfin",
      publicUrl: "https://jf.example.com",
      mediaKinds: ["movie", "tv_episode", "tv_season", "book", "audiobook"],
      defaultMediaKinds: ["movie", "tv_episode", "tv_season", "book", "audiobook"],
      libraryChoice: true,
      watchKinds: null,
    };

    it("turns sections off for the source and saves only what changed", async () => {
      const user = userEvent.setup();
      mockLoad({ sources: [jellyfin] });
      render(<SourcesPage />);
      await screen.findByText("Home Jellyfin");

      await user.click(screen.getByRole("button", { name: "Edit Home Jellyfin" }));
      const dialog = await screen.findByRole("dialog");
      const group = within(dialog).getByRole("group", { name: "Where to watch" });
      expect(within(group).getByRole("button", { name: "Books" })).toHaveAttribute("aria-pressed", "true");

      await user.click(within(group).getByRole("button", { name: "Books" }));
      await user.click(within(group).getByRole("button", { name: "Audiobooks" }));
      expect(within(group).getByRole("button", { name: "Books" })).toHaveAttribute("aria-pressed", "false");

      const saved = { ...jellyfin, watchKinds: ["movie", "tv_episode", "tv_season"] };
      fetchMock.mockResolvedValueOnce(jsonResponse(200, { source: saved }));
      await user.click(within(dialog).getByRole("button", { name: "Save changes" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

      const [, init] = findMutatingCall("/api/sources/2");
      expect(JSON.parse(init.body as string)).toMatchObject({ watchKinds: ["movie", "tv_episode", "tv_season"] });
      expect(await screen.findByText("Where to watch: Movies, TV")).toBeInTheDocument();
    });

    it("doesn't send the choice when it wasn't touched", async () => {
      const user = userEvent.setup();
      mockLoad({ sources: [jellyfin] });
      render(<SourcesPage />);
      await screen.findByText("Home Jellyfin");

      await user.click(screen.getByRole("button", { name: "Edit Home Jellyfin" }));
      const dialog = await screen.findByRole("dialog");
      await user.type(within(dialog).getByLabelText("Name"), " 2");
      fetchMock.mockResolvedValueOnce(jsonResponse(200, { source: { ...jellyfin, name: "Home Jellyfin 2" } }));
      await user.click(within(dialog).getByRole("button", { name: "Save changes" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

      const [, init] = findMutatingCall("/api/sources/2");
      expect(JSON.parse(init.body as string)).not.toHaveProperty("watchKinds");
    });

    it("asks for a Public URL before the choice can change", async () => {
      const user = userEvent.setup();
      mockLoad({ sources: [{ ...jellyfin, publicUrl: null }] });
      render(<SourcesPage />);
      await screen.findByText("Home Jellyfin");

      await user.click(screen.getByRole("button", { name: "Edit Home Jellyfin" }));
      const dialog = await screen.findByRole("dialog");
      const group = within(dialog).getByRole("group", { name: "Where to watch" });
      expect(within(group).getByRole("button", { name: "Movies" })).toBeDisabled();
      expect(within(dialog).getByText("Add a Public URL to show a Where to watch button for this source.")).toBeInTheDocument();
    });

    it("has no accessibility violations with the choice showing", async () => {
      const user = userEvent.setup();
      mockLoad({ sources: [jellyfin] });
      const { container } = render(<SourcesPage />);
      await screen.findByText("Home Jellyfin");
      await user.click(screen.getByRole("button", { name: "Edit Home Jellyfin" }));
      await screen.findByRole("dialog");
      expect(await axe(container.ownerDocument.body)).toHaveNoViolations();
    });
  });

  it("rejects partially-filled credentials on edit rather than sending an incomplete replace", async () => {
    const user = userEvent.setup();
    mockLoad({ sources: [{ ...exampleSource, kind: "booklore" }] }, ALL_KINDS);
    render(<SourcesPage />);
    await screen.findByText("Home Tautulli");

    await user.click(screen.getByRole("button", { name: "Edit Home Tautulli" }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("OPDS username (leave blank to keep current)"), "new-user");
    // OPDS password left blank — booklore needs both fields to replace.
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));

    expect(
      await within(dialog).findByText(
        "Fill in every credential field, or leave them all blank to keep the current ones.",
      ),
    ).toBeInTheDocument();
    // No PATCH request was ever sent.
    expect(fetchMock.mock.calls.some(([, init]) => (init as RequestInit | undefined)?.method === "PATCH")).toBe(
      false,
    );
  });

  // Exercised via the Edit dialog rather than the Add dialog's Source-type
  // Select: the kind is fixed there (no dropdown to open), which sidesteps
  // the real-Radix-Select jsdom slowdown the other tests in this file work
  // around with generous explicit timeouts.
  it("explains OPDS in plain language for BookLore-family source kinds", async () => {
    const user = userEvent.setup();
    mockLoad({ sources: [{ ...exampleSource, kind: "grimmory" }] }, ALL_KINDS);
    render(<SourcesPage />);
    await screen.findByText("Home Tautulli");

    await user.click(screen.getByRole("button", { name: "Edit Home Tautulli" }));
    const dialog = await screen.findByRole("dialog");

    const hint = await within(dialog).findByText(/Use an OPDS account, not your Grimmory sign-in/);
    expect(hint).toHaveTextContent("Create one in Grimmory's settings, under OPDS.");
    expect(
      within(dialog).getByLabelText("OPDS username (leave blank to keep current)"),
    ).toHaveAttribute("aria-describedby", hint.id);
  });

  it("shows no OPDS hint for a non-OPDS source kind", async () => {
    const user = userEvent.setup();
    mockLoad({ sources: [exampleSource] });
    render(<SourcesPage />);
    await screen.findByText("Home Tautulli");

    await user.click(screen.getByRole("button", { name: "Edit Home Tautulli" }));
    const dialog = await screen.findByRole("dialog");

    expect(within(dialog).queryByText(/Use an OPDS account/)).not.toBeInTheDocument();
  });

  // This test does two selectOption round-trips in sequence (RomM, then
  // BookLore) — each is the same real-Radix-Select jsdom slowdown
  // described below, so it needs the same generous, doubled-up timeout
  // as the other two-Select tests in this suite.
  it(
    "switches credential fields when a different source type is picked",
    async () => {
      const user = userEvent.setup();
      mockLoad({ sources: [] });
      render(<SourcesPage />);
      await screen.findByText("No sources yet");

      await user.click(screen.getByRole("button", { name: "Add source" }));
      const dialog = await screen.findByRole("dialog");
      expect(within(dialog).getByLabelText("Audiobookshelf API token")).toBeInTheDocument();

      selectOption(within(dialog).getByLabelText("Source type"), "RomM");
      expect(within(dialog).queryByLabelText("Audiobookshelf API token")).not.toBeInTheDocument();
      expect(within(dialog).getByLabelText("RomM client API token")).toBeInTheDocument();

      selectOption(within(dialog).getByLabelText("Source type"), "BookLore");
      expect(within(dialog).getByLabelText("OPDS username")).toBeInTheDocument();
      expect(within(dialog).getByLabelText("OPDS password")).toBeInTheDocument();
    },
    240000,
  );

  // Measured ~35-45s locally once the Sources page started rendering a
  // real Radix Select (for the Add-source dialog's kind picker) — jsdom's
  // lack of real layout/pointer-capture support seems to slow down the
  // *next* async Testing Library call in the same file even in a test
  // that never opens the dropdown itself. CI runner variance pushes this
  // higher still, so this gets a generous explicit timeout rather than
  // the 5s default.
  it(
    "tests a connection and shows the result",
    async () => {
      const user = userEvent.setup();
      mockLoad({ sources: [exampleSource] });
      render(<SourcesPage />);
      await screen.findByText("Home Tautulli");

      fetchMock.mockResolvedValueOnce(jsonResponse(200, { ok: false, message: "Invalid API key" }));
      await user.click(screen.getByRole("button", { name: "Test connection" }));

      expect(await screen.findByText("Invalid API key")).toBeInTheDocument();
      expect(screen.getByText("Error")).toBeInTheDocument();
    },
    150000,
  );

  it(
    "asks for a Jellyfin API key, says where to find it, and asks for testers",
    async () => {
      const user = userEvent.setup();
      mockLoad({ sources: [] });
      render(<SourcesPage />);
      await screen.findByText("No sources yet");

      await user.click(screen.getByRole("button", { name: "Add source" }));
      const dialog = await screen.findByRole("dialog");
      // Audiobookshelf, first alphabetically, is confirmed working, so it
      // asks for no reports.
      expect(within(dialog).queryByText(/still needs? testers/)).not.toBeInTheDocument();
      expect(within(dialog).getByRole("link", { name: /Setup guide for Audiobookshelf/ })).toHaveAttribute(
        "href",
        "https://www.latestarr.app/docs/sources/audiobookshelf",
      );

      // Emby needs testers: problems go to a bug report, and "it works" to
      // Discussions.
      selectOption(within(dialog).getByLabelText("Source type"), "Emby");
      expect(within(dialog).getByText(/Emby support still needs testers/)).toBeInTheDocument();
      expect(within(dialog).getByRole("link", { name: "open an issue" })).toHaveAttribute(
        "href",
        "https://github.com/jshields-ca/LatestArr/issues/new?template=bug_report.yml",
      );
      expect(within(dialog).getByRole("link", { name: "say so in Discussions" })).toHaveAttribute(
        "href",
        "https://github.com/jshields-ca/LatestArr/discussions/categories/general",
      );

      selectOption(within(dialog).getByLabelText("Source type"), "Jellyfin");
      const hint = within(dialog).getByText("Create one in Jellyfin's Dashboard, under API Keys.");
      expect(within(dialog).getByLabelText("Jellyfin API key")).toHaveAttribute("aria-describedby", hint.id);
      // Movies and TV are confirmed (#517); only books and audiobooks still ask for reports.
      expect(within(dialog).getByText(/Jellyfin's books and audiobooks still need testers/)).toBeInTheDocument();
      expect(within(dialog).queryByText(/Jellyfin support still needs testers/)).not.toBeInTheDocument();
      expect(within(dialog).getByRole("link", { name: /Setup guide for Jellyfin/ })).toHaveAttribute(
        "href",
        "https://www.latestarr.app/docs/sources/jellyfin",
      );
      // Example values match the chosen type, not Tautulli's.
      expect(within(dialog).getByLabelText("Base URL")).toHaveAttribute("placeholder", "http://localhost:8096");
      expect(within(dialog).getByLabelText("Name")).toHaveAttribute("placeholder", "Home Jellyfin");
      expect(within(dialog).getByRole("link", { name: "open an issue" })).toBeInTheDocument();

      // Plex (#520) and Grimmory (Discussion #262) are confirmed working too.
      for (const kind of ["Plex", "Grimmory"]) {
        selectOption(within(dialog).getByLabelText("Source type"), kind);
        expect(within(dialog).queryByText(/still needs? testers/)).not.toBeInTheDocument();
      }
    },
    240000,
  );

  it("deletes a source after confirmation", async () => {
    const user = userEvent.setup();
    mockLoad({ sources: [exampleSource] });
    render(<SourcesPage />);
    await screen.findByText("Home Tautulli");

    render(<ConfirmHost />);
    await chooseFromMore(user, "Home Tautulli", "Delete…");
    expect(await screen.findByRole("alertdialog", { name: "Delete Home Tautulli?" })).toHaveTextContent("Newsletters that use it will stop including its items.");

    fetchMock.mockResolvedValueOnce({ status: 204, ok: true, json: () => Promise.resolve(undefined) });
    await user.click(screen.getByRole("button", { name: "Delete source" }));

    await waitFor(() => expect(screen.queryByText("Home Tautulli")).not.toBeInTheDocument());
    expect(screen.getByText("No sources yet")).toBeInTheDocument();
  });

  it("has no accessibility violations in the empty state", async () => {
    mockLoad({ sources: [] });
    const { container } = render(<SourcesPage />);
    await screen.findByText("No sources yet");

    expect(await axe(container)).toHaveNoViolations();
  });

  it("has no accessibility violations with a populated list", async () => {
    mockLoad({ sources: [exampleSource] });
    const { container } = render(<SourcesPage />);
    await screen.findByText("Home Tautulli");

    expect(await axe(container)).toHaveNoViolations();
  });

  it("has no accessibility violations with the add-source dialog open", async () => {
    const user = userEvent.setup();
    mockLoad({ sources: [] });
    render(<SourcesPage />);
    await screen.findByText("No sources yet");

    await user.click(screen.getByRole("button", { name: "Add source" }));
    await screen.findByRole("dialog");

    expect(await axe(document.body)).toHaveNoViolations();
  });
});

describe("ImportSourceUsersDialog", () => {
  it("only offers Import users for source kinds that support it", async () => {
    mockLoad({
      sources: [exampleSource, { ...exampleSource, id: "2", name: "Book Library", kind: "booklore" }],
    });
    render(<SourcesPage />);
    await screen.findByText("Home Tautulli");
    await screen.findByText("Book Library");

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "More actions for Home Tautulli" }));
    expect(await screen.findByRole("menuitem", { name: "Import users" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "More actions for Book Library" }));
    expect(await screen.findByRole("menuitem", { name: "Delete…" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Import users" })).not.toBeInTheDocument();
  });

  // #473: Plex can list an account with no name.
  it("gives a user with no name one to show and to label its box", async () => {
    const user = userEvent.setup();
    mockLoad({ sources: [exampleSource] });
    fetchMock.mockImplementationOnce(() =>
      Promise.resolve(jsonResponse(200, { users: [{ externalId: "7", username: "" }] })),
    );
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { groups: [] }));
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { recipients: [], memberships: [] }));

    render(<SourcesPage />);
    await screen.findByText("Home Tautulli");
    await chooseFromMore(user, "Home Tautulli", "Import users");
    const dialog = await screen.findByRole("dialog");

    expect(await within(dialog).findByRole("checkbox", { name: "Unnamed user 7" })).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Email for Unnamed user 7")).toBeInTheDocument();
  });

  it("previews users, pre-checking those with an email, takes typed emails for the rest, and imports them into a new group", async () => {
    const user = userEvent.setup();
    mockLoad({ sources: [exampleSource] });
    fetchMock.mockImplementationOnce(() =>
      Promise.resolve(
        jsonResponse(200, {
          users: [
            { externalId: "2", username: "bob" },
            { externalId: "1", username: "alice", email: "alice@example.com" },
          ],
        }),
      ),
    );
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { groups: [] }));
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { recipients: [], memberships: [] }));

    render(<SourcesPage />);
    await screen.findByText("Home Tautulli");

    await chooseFromMore(user, "Home Tautulli", "Import users");
    const dialog = await screen.findByRole("dialog");
    await within(dialog).findByText("alice@example.com");
    // Listed by name, whatever order the source gives (#398).
    const names = within(dialog).getAllByRole("listitem").map((item) => item.textContent ?? "");
    expect(names[0]).toMatch(/^alice/);
    expect(names[1]).toMatch(/^bob/);

    const aliceCheckbox = within(dialog).getByRole("checkbox", { name: /alice/ });
    const bobCheckbox = within(dialog).getByRole("checkbox", { name: /bob/ });
    expect(aliceCheckbox).toBeChecked();
    expect(bobCheckbox).toBeDisabled();

    const bobEmail = within(dialog).getByLabelText("Email for bob");
    await user.type(bobEmail, "bob@example");
    expect(bobCheckbox).toBeDisabled();
    await user.type(bobEmail, ".com");
    expect(bobCheckbox).toBeChecked();

    // By default, a new group named after the source (#472).
    expect(within(dialog).getByLabelText("Group")).toHaveTextContent("New group…");
    expect(within(dialog).getByLabelText("New group name")).toHaveValue("Home Tautulli");

    fetchMock.mockResolvedValueOnce(
      jsonResponse(201, {
        created: [
          { id: "r1", email: "alice@example.com", displayName: "alice", isActive: true },
          { id: "r2", email: "bob@example.com", displayName: "bob", isActive: true },
        ],
        skipped: [],
      }),
    );
    fetchMock.mockResolvedValueOnce(
      jsonResponse(201, { group: { id: "g1", name: "Home Tautulli", description: null } }),
    );
    fetchMock.mockResolvedValueOnce(jsonResponse(204, undefined));
    fetchMock.mockResolvedValueOnce(jsonResponse(204, undefined));

    await user.click(within(dialog).getByRole("button", { name: "Import 2 people" }));

    await waitFor(() => expect(dialog.textContent).toMatch(/Added\s*2\s*recipients.*Home Tautulli/));

    const importCall = fetchMock.mock.calls.find(([url]) => url === "/api/recipients/import") as [
      string,
      RequestInit,
    ];
    expect(JSON.parse(importCall[1].body as string)).toEqual({
      rows: [
        { email: "alice@example.com", displayName: "alice" },
        { email: "bob@example.com", displayName: "bob" },
      ],
    });

    const createGroupCall = fetchMock.mock.calls.find(
      ([url, init]) => url === "/api/recipient-groups" && (init as RequestInit | undefined)?.method === "POST",
    ) as [string, RequestInit];
    expect(JSON.parse(createGroupCall[1].body as string)).toEqual({ name: "Home Tautulli" });

    const addMemberCall = fetchMock.mock.calls.find(([url]) => url === "/api/recipient-groups/g1/members") as [
      string,
      RequestInit,
    ];
    expect(JSON.parse(addMemberCall[1].body as string)).toEqual({ recipientId: "r1" });
  });

  // #472: the group is a choice, not a must.
  describe("choosing the group", () => {
    const friends = { id: "g7", name: "Friends", description: null };
    async function openWith(groups: unknown[]) {
      const user = userEvent.setup();
      mockLoad({ sources: [exampleSource] });
      fetchMock.mockImplementationOnce(() =>
        Promise.resolve(jsonResponse(200, { users: [{ externalId: "1", username: "alice", email: "alice@example.com" }] })),
      );
      fetchMock.mockResolvedValueOnce(jsonResponse(200, { groups }));
      fetchMock.mockResolvedValueOnce(jsonResponse(200, { recipients: [], memberships: [] }));
      render(<SourcesPage />);
      await screen.findByText("Home Tautulli");
      await chooseFromMore(user, "Home Tautulli", "Import users");
      const dialog = await screen.findByRole("dialog");
      await within(dialog).findByText("alice@example.com");
      return { user, dialog };
    }
    function mockImport() {
      fetchMock.mockResolvedValueOnce(
        jsonResponse(201, { created: [{ id: "r1", email: "alice@example.com", displayName: "alice", isActive: true }], skipped: [] }),
      );
    }
    const groupCalls = () =>
      fetchMock.mock.calls.filter(([url]) => typeof url === "string" && url.startsWith("/api/recipient-groups") && url !== "/api/recipient-groups");
    const createCalls = () =>
      fetchMock.mock.calls.filter(([url, init]) => url === "/api/recipient-groups" && (init as RequestInit | undefined)?.method === "POST");

    it("imports without a group when told not to add one", async () => {
      const { user, dialog } = await openWith([friends]);
      selectOption(within(dialog).getByLabelText("Group"), "Don't add to a group");
      expect(within(dialog).queryByLabelText("New group name")).not.toBeInTheDocument();
      mockImport();

      await user.click(within(dialog).getByRole("button", { name: "Import 1 person" }));

      await waitFor(() => expect(dialog.textContent).toMatch(/Added\s*1\s*recipient\./));
      expect(createCalls()).toHaveLength(0);
      expect(groupCalls()).toHaveLength(0);
    });

    it("adds them to a group you already have, picked from the list", async () => {
      const { user, dialog } = await openWith([friends]);
      selectOption(within(dialog).getByLabelText("Group"), "Friends");
      mockImport();
      fetchMock.mockResolvedValueOnce(jsonResponse(204, undefined));

      await user.click(within(dialog).getByRole("button", { name: "Import 1 person" }));

      await waitFor(() => expect(dialog.textContent).toMatch(/Added\s*1\s*recipient\s*to\s*Friends/));
      expect(createCalls()).toHaveLength(0);
      expect(groupCalls().map(([url]) => url)).toEqual(["/api/recipient-groups/g7/members"]);
    });

    it("starts on the group named after the source when there is one, whatever its case", async () => {
      const { dialog } = await openWith([friends, { id: "g9", name: "home tautulli", description: null }]);
      expect(within(dialog).getByLabelText("Group")).toHaveTextContent("home tautulli");
    });

    it("joins a group with the typed name rather than making a second one", async () => {
      const { user, dialog } = await openWith([friends]);
      const name = within(dialog).getByLabelText("New group name");
      await user.clear(name);
      await user.type(name, " friends ");
      expect(within(dialog).getByText("You already have Friends; they're added to it.")).toBeInTheDocument();
      mockImport();
      fetchMock.mockResolvedValueOnce(jsonResponse(204, undefined));

      await user.click(within(dialog).getByRole("button", { name: "Import 1 person" }));

      await waitFor(() => expect(dialog.textContent).toMatch(/to\s*Friends/));
      expect(createCalls()).toHaveLength(0);
    });

    it("asks for a name before importing into a new group", async () => {
      const { user, dialog } = await openWith([]);
      await user.clear(within(dialog).getByLabelText("New group name"));
      expect(within(dialog).getByText("Name the new group, or choose Don't add to a group.")).toBeInTheDocument();
      expect(within(dialog).getByRole("button", { name: "Import 1 person" })).toBeDisabled();
    });
  });

  // #452: someone already on the list is shown as such and left alone,
  // rather than imported again under their username.
  it("leaves people already on the list out of the import", async () => {
    const user = userEvent.setup();
    mockLoad({ sources: [exampleSource] });
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, {
        users: [
          { externalId: "1", username: "alice_plex", email: "Alice@Example.com" },
          { externalId: "2", username: "bob", email: "bob@example.com" },
          { externalId: "3", username: "cy" },
        ],
      }),
    );
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { groups: [] }));
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, {
        recipients: [{ id: "r1", email: "alice@example.com", displayName: "Alice Smith", isActive: true }],
        memberships: [],
      }),
    );

    render(<SourcesPage />);
    await screen.findByText("Home Tautulli");
    await chooseFromMore(user, "Home Tautulli", "Import users");
    const dialog = await screen.findByRole("dialog");
    await within(dialog).findByText("bob@example.com");

    const alice = within(dialog).getByRole("checkbox", { name: /alice_plex/ });
    expect(alice).toHaveAccessibleName(/Already on your list/);
    expect(alice).not.toBeChecked();
    expect(alice).toBeDisabled();
    expect(within(dialog).getByRole("checkbox", { name: /bob/ })).toBeChecked();

    // A typed email that's already on the list doesn't pick the person either.
    await user.type(within(dialog).getByLabelText("Email for cy"), "ALICE@example.com");
    expect(within(dialog).getByRole("checkbox", { name: /cy/ })).not.toBeChecked();
    expect(within(dialog).getByRole("checkbox", { name: /cy/ })).toBeDisabled();
    await user.clear(within(dialog).getByLabelText("Email for cy"));

    fetchMock.mockResolvedValueOnce(
      jsonResponse(201, {
        created: [{ id: "r2", email: "bob@example.com", displayName: "bob", isActive: true }],
        skipped: [],
      }),
    );
    fetchMock.mockResolvedValueOnce(jsonResponse(201, { group: { id: "g1", name: "Home Tautulli", description: null } }));
    fetchMock.mockResolvedValueOnce(jsonResponse(204, undefined));
    await user.click(within(dialog).getByRole("button", { name: "Import 1 person" }));
    await waitFor(() => expect(dialog.textContent).toMatch(/1 already on your list was left as they are/));

    const importCall = fetchMock.mock.calls.find(([url]) => url === "/api/recipients/import") as [string, RequestInit];
    expect(JSON.parse(importCall[1].body as string)).toEqual({ rows: [{ email: "bob@example.com", displayName: "bob" }] });
  });

  // #453: Select all, none, and partly ticked, counting only who can be imported.
  it("selects everyone or no one to import", async () => {
    const user = userEvent.setup();
    mockLoad({ sources: [exampleSource] });
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, {
        users: [
          { externalId: "1", username: "ann", email: "ann@example.com" },
          { externalId: "2", username: "bob", email: "bob@example.com" },
          { externalId: "3", username: "cy" },
          { externalId: "4", username: "dee", email: "dee@example.com" },
        ],
      }),
    );
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { groups: [] }));
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, {
        recipients: [{ id: "r1", email: "dee@example.com", displayName: "Dee", isActive: true }],
        memberships: [],
      }),
    );

    render(<SourcesPage />);
    await screen.findByText("Home Tautulli");
    await chooseFromMore(user, "Home Tautulli", "Import users");
    const dialog = await screen.findByRole("dialog");
    await within(dialog).findByText("ann@example.com");

    // Cy has no email and Dee is already on the list, so two can be imported.
    const all = within(dialog).getByRole("checkbox", { name: "Select all" }) as HTMLInputElement;
    expect(all).toBeChecked();
    expect(within(dialog).getByText("2 of 2 selected")).toBeInTheDocument();

    await user.click(within(dialog).getByRole("checkbox", { name: /bob/ }));
    expect(all).not.toBeChecked();
    expect(all.indeterminate).toBe(true);
    expect(within(dialog).getByRole("button", { name: "Import 1 person" })).toBeEnabled();

    await user.click(all);
    expect(all).toBeChecked();
    expect(all.indeterminate).toBe(false);
    expect(within(dialog).getByRole("checkbox", { name: /bob/ })).toBeChecked();

    await user.click(all);
    expect(all).not.toBeChecked();
    expect(all.indeterminate).toBe(false);
    expect(within(dialog).getByText("0 of 2 selected")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Import" })).toBeDisabled();
    expect(within(dialog).getByRole("checkbox", { name: /dee/ })).not.toBeChecked();

    // Typing an email for Cy makes three who can be imported.
    await user.type(within(dialog).getByLabelText("Email for cy"), "cy@example.com");
    expect(within(dialog).getByText("1 of 3 selected")).toBeInTheDocument();
    await user.click(all);
    expect(within(dialog).getByText("3 of 3 selected")).toBeInTheDocument();

    fetchMock.mockResolvedValueOnce(jsonResponse(201, { created: [], skipped: [] }));
    fetchMock.mockResolvedValueOnce(jsonResponse(201, { group: { id: "g1", name: "Home Tautulli", description: null } }));
    await user.click(within(dialog).getByRole("button", { name: "Import 3 people" }));
    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => url === "/api/recipients/import")).toBe(true));
    const importCall = fetchMock.mock.calls.find(([url]) => url === "/api/recipients/import") as [string, RequestInit];
    expect(JSON.parse(importCall[1].body as string).rows.map((row: { email: string }) => row.email)).toEqual([
      "ann@example.com",
      "bob@example.com",
      "cy@example.com",
    ]);
  });

  it("has no accessibility violations with the import-users dialog open", async () => {
    const user = userEvent.setup();
    mockLoad({ sources: [exampleSource] });
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, {
        users: [
          { externalId: "1", username: "alice", email: "alice@example.com" },
          { externalId: "2", username: "bob", email: "bob@example.com" },
        ],
      }),
    );
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { groups: [] }));
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, {
        recipients: [{ id: "r1", email: "bob@example.com", displayName: "Bob", isActive: true }],
        memberships: [],
      }),
    );

    render(<SourcesPage />);
    await screen.findByText("Home Tautulli");
    await chooseFromMore(user, "Home Tautulli", "Import users");
    await screen.findByRole("dialog");

    expect(await axe(document.body)).toHaveNoViolations();
  });
});
