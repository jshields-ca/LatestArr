import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ConfirmHost } from "@/components/confirm-dialog";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DEFAULT_DESIGN_SETTINGS } from "@/lib/design";
import { selectOption } from "@/test/select";
import { DesignEditorPage } from "./design-editor-page";

// CodeMirror needs real layout; a textarea stands in with the same contract.
vi.mock("@/components/code-editor", () => ({
  default: ({
    value,
    onChange,
    label,
    issues,
  }: {
    value: string;
    onChange: (value: string) => void;
    label: string;
    issues: { line: number }[];
  }) => (
    <textarea
      aria-label={label}
      data-issue-lines={issues.map((issue) => issue.line).join(",")}
      defaultValue={value}
      onChange={(e) => onChange(e.target.value)}
    />
  ),
}));

const fetchMock = vi.fn();

function jsonResponse(status: number, body: unknown) {
  return { status, ok: status >= 200 && status < 300, json: () => Promise.resolve(body) };
}

const design = {
  id: "d1",
  name: "Plex dark",
  mode: "design",
  settings: DEFAULT_DESIGN_SETTINGS,
  compiledMjml: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const newsletter = { id: "n1", name: "Weekly Digest" };

const CODE = "<mjml><mj-body>{{newsletterName}}</mj-body></mjml>";
const codeDesign = { ...design, id: "c1", name: "Hand made", mode: "code", compiledMjml: CODE };

let previewBodies: { settings: typeof DEFAULT_DESIGN_SETTINGS; newsletterId?: string; mjml?: string }[];
let previewResponse: () => ReturnType<typeof jsonResponse>;
let uploads: string[];

beforeEach(() => {
  previewBodies = [];
  uploads = [];
  previewResponse = () => jsonResponse(200, { subject: "Sample", html: "<p>Preview body</p>", items: [], warnings: [] });
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    if (url === "/api/templates/c1" && (!init?.method || init.method === "GET")) {
      return Promise.resolve(jsonResponse(200, { template: codeDesign }));
    }
    if (url === "/api/templates/c1" && init?.method === "PATCH") {
      const body = JSON.parse(init.body as string);
      return Promise.resolve(jsonResponse(200, { template: { ...codeDesign, ...body } }));
    }
    if (url === "/api/templates/c1/convert-to-options") {
      return Promise.resolve(jsonResponse(200, { template: { ...codeDesign, mode: "design", compiledMjml: null } }));
    }
    if (url === "/api/templates/d1/convert-to-code") {
      return Promise.resolve(jsonResponse(200, { template: { ...design, mode: "code", compiledMjml: CODE } }));
    }
    if (url === "/api/templates/d1" && (!init?.method || init.method === "GET")) {
      return Promise.resolve(jsonResponse(200, { template: design }));
    }
    if (url === "/api/newsletters") return Promise.resolve(jsonResponse(200, { newsletters: [newsletter] }));
    if (url === "/api/templates/images" && init?.method === "POST") {
      uploads.push(JSON.parse(init.body as string).data);
      return Promise.resolve(
        jsonResponse(201, { image: { id: `img${uploads.length}`, contentType: "image/png", width: 300, height: 80 } }),
      );
    }
    if (url === "/api/templates/preview") {
      previewBodies.push(JSON.parse(init!.body as string));
      return Promise.resolve(previewResponse());
    }
    if (url === "/api/templates/d1" && init?.method === "PATCH") {
      const body = JSON.parse(init.body as string);
      return Promise.resolve(jsonResponse(200, { template: { ...design, ...body } }));
    }
    throw new Error(`Unexpected fetch to ${url}`);
  });
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

function renderEditor(id = "d1") {
  return render(
    <MemoryRouter initialEntries={[`/designs/${id}`]}>
      <Routes>
        <Route path="/designs/:id" element={<DesignEditorPage />} />
        <Route path="/designs" element={<div>Designs list</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

/** Opens one of the design's parts from the list, from wherever it's open. */
async function openPart(user: ReturnType<typeof userEvent.setup>, title: string) {
  const back = screen.queryByRole("button", { name: "All parts" });
  if (back) await user.click(back);
  await user.click(screen.getByRole("button", { name: new RegExp(`^${title}\\b`) }));
  expect(screen.getByRole("heading", { level: 2, name: title })).toHaveFocus();
}

/** What a part's row in the list says is set. */
const row = (title: string) => screen.getByRole("button", { name: new RegExp(`^${title}\\b`) });

// Several tests type into fields and open dropdowns, which under jsdom can
// take longer than the 5s default on a busy CI runner.
describe("DesignEditorPage", { timeout: 30_000 }, () => {
  it("loads the design and previews it with sample content", async () => {
    renderEditor();
    expect(await screen.findByDisplayValue("Plex dark")).toBeInTheDocument();
    const frame = await screen.findByTitle("Design preview");
    expect(frame).toHaveAttribute("srcdoc", "<p>Preview body</p>");
    expect(previewBodies[0]).toEqual({ settings: DEFAULT_DESIGN_SETTINGS });
  });

  // The preview iframe would otherwise follow the browser's dark mode, where
  // a design's dark version makes Background and Text look swapped (#285).
  it("previews in Light by default and switches to Dark, remembering the choice", async () => {
    window.localStorage.removeItem("latestarr:email-preview-scheme");
    previewResponse = () =>
      jsonResponse(200, {
        subject: "Sample",
        html: "<style>@media (prefers-color-scheme: dark) { p { color:#fff; } }</style><p>Preview body</p>",
        items: [],
        warnings: [],
      });
    const user = userEvent.setup();
    renderEditor();
    const frame = await screen.findByTitle("Design preview");
    const light = screen.getByRole("button", { name: "Light" });
    const dark = screen.getByRole("button", { name: "Dark" });
    expect(light).toHaveAttribute("aria-pressed", "true");
    expect(frame.getAttribute("srcdoc")).toContain("@media (max-width: -1px)");

    await user.click(dark);
    expect(dark).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTitle("Design preview").getAttribute("srcdoc")).toContain("@media (min-width: 0px)");
    expect(window.localStorage.getItem("latestarr:email-preview-scheme")).toBe("dark");
    window.localStorage.removeItem("latestarr:email-preview-scheme");
  });

  it("says a dark design looks the same in the Light and Dark previews", async () => {
    const user = userEvent.setup();
    renderEditor();
    await screen.findByTitle("Design preview");
    await openPart(user, "Colours");
    expect(screen.getByText(/Switch the preview to Dark to check it/)).toBeInTheDocument();

    fireEvent.input(screen.getByLabelText("Background"), { target: { value: "#181818" } });
    expect(await screen.findByText(/This design is already dark/)).toBeInTheDocument();
    expect(screen.getByText(/Gmail.s iPhone app may still turn it light/)).toBeInTheDocument();
    expect(screen.queryByText(/Switch the preview to Dark to check it/)).not.toBeInTheDocument();
  });

  it("takes a typed hex colour, applying it only once it's complete", async () => {
    const user = userEvent.setup();
    renderEditor();
    await screen.findByTitle("Design preview");
    await openPart(user, "Colours");
    const hex = screen.getByLabelText("Background");
    expect(hex).toHaveValue("#ffffff");
    const background = () => previewBodies.at(-1)?.settings.colors.background;

    await user.clear(hex);
    await user.type(hex, "1818");
    expect(hex).toBeInvalid();
    await user.type(hex, "18");
    await waitFor(() => expect(background()).toBe("#181818"));
    expect(previewBodies.map((body) => body.settings.colors.background)).not.toContain("#1818");

    // A short form applies on leaving the box.
    await user.clear(hex);
    await user.type(hex, "#abc");
    await user.tab();
    expect(hex).toHaveValue("#aabbcc");
    await waitFor(() => expect(background()).toBe("#aabbcc"));
  });

  // #498: a picker with the design's own colours and a contrast check.
  it("picks a colour from the design's palette, by area or hue, and checks its contrast", async () => {
    const user = userEvent.setup();
    renderEditor();
    await screen.findByTitle("Design preview");
    await openPart(user, "Colours");
    const accent = screen.getByLabelText("Accent");
    const text = (screen.getByLabelText("Text") as HTMLInputElement).value;

    await user.click(screen.getByRole("button", { name: "Pick Accent" }));
    const picker = within(await screen.findByRole("dialog", { name: "Accent picker" }));
    await user.click(picker.getByRole("button", { name: `Text (${text})` }));
    expect(accent).toHaveValue(text);
    await waitFor(() => expect(previewBodies.at(-1)?.settings.colors.accent).toBe(text));

    // The hue slider and the area move it too, by keyboard.
    fireEvent.change(picker.getByRole("slider", { name: "Accent: hue" }), { target: { value: "200" } });
    const area = picker.getByRole("slider", { name: "Accent: saturation and brightness" });
    area.focus();
    await user.keyboard("{ArrowUp}");
    expect(accent).not.toHaveValue(text);
    expect(picker.getByText(/:1/)).toBeInTheDocument();
    expect(await axe(screen.getByRole("dialog", { name: "Accent picker" }))).toHaveNoViolations();
  });

  // #498: one toolbar per text box instead of the same hint three times.
  it("formats the selected text from the toolbar or with Ctrl+B", async () => {
    const user = userEvent.setup();
    renderEditor();
    await screen.findByTitle("Design preview");
    await openPart(user, "Intro");
    const intro = screen.getByLabelText("Intro (optional)") as HTMLTextAreaElement;
    await user.type(intro, "Hello there");

    intro.setSelectionRange(0, 5);
    await user.click(within(screen.getByRole("group", { name: "Intro formatting" })).getByRole("button", { name: /^Bold/ }));
    expect(intro).toHaveValue("**Hello** there");
    // The toolbar puts the cursor back on the next frame.
    await act(() => new Promise((done) => requestAnimationFrame(done)));
    expect(intro.selectionStart).toBe(2);
    expect(intro.selectionEnd).toBe(7);

    intro.focus();
    intro.setSelectionRange(10, 15);
    await user.keyboard("{Control>}i{/Control}");
    expect(intro).toHaveValue("**Hello** *there*");
    await act(() => new Promise((done) => requestAnimationFrame(done)));

    intro.setSelectionRange(0, 0);
    await user.click(within(screen.getByRole("group", { name: "Intro formatting" })).getByRole("button", { name: /^Link/ }));
    expect(intro).toHaveValue("[link text](https://)**Hello** *there*");
    await waitFor(() => expect(previewBodies.at(-1)?.settings.content.intro).toBe("[link text](https://)**Hello** *there*"));
  });

  it("re-previews after a change, marks it unsaved, and saves settings and name together", async () => {
    const user = userEvent.setup();
    renderEditor();
    await screen.findByTitle("Design preview");
    await openPart(user, "Items");
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();

    await user.click(screen.getByRole("radio", { name: /Grid/ }));
    expect(screen.getByText("Unsaved changes")).toBeInTheDocument();
    await waitFor(() => expect(previewBodies.at(-1)?.settings.layout).toBe("grid"));

    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByText("Unsaved changes")).not.toBeInTheDocument());
    const patch = fetchMock.mock.calls.find(([, init]) => init?.method === "PATCH") as [string, RequestInit];
    expect(JSON.parse(patch[1].body as string)).toMatchObject({ name: "Plex dark", settings: { layout: "grid" } });
  });

  // #332: on a phone there's room for one column, so a switch chooses it.
  // (jsdom has no screen width, so both the switch and its effect show.)
  it("switches a narrow screen between the options and the preview, keeping each one's scroll position", async () => {
    const user = userEvent.setup();
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    const scrolledTo = (y: number) => Object.defineProperty(window, "scrollY", { value: y, configurable: true });
    renderEditor();
    const frame = await screen.findByTitle("Design preview");

    const optionsColumn = screen.getByRole("group", { name: "Design options" });
    const previewColumn = frame.closest("div.min-w-0")!;
    const show = within(screen.getByRole("group", { name: "Show" }));
    expect(show.getByRole("button", { name: "Options" })).toHaveAttribute("aria-pressed", "true");
    // Options first: the preview waits its turn below the two-column width.
    expect(optionsColumn).toHaveClass("flex");
    expect(previewColumn).toHaveClass("hidden", "lg:flex");

    // Halfway down the options, then over to the preview, which starts at its top.
    scrolledTo(900);
    await user.click(show.getByRole("button", { name: "Preview" }));
    expect(show.getByRole("button", { name: "Preview" })).toHaveAttribute("aria-pressed", "true");
    expect(previewColumn).toHaveClass("flex");
    expect(optionsColumn).toHaveClass("hidden", "lg:flex");
    await waitFor(() => expect(scrollTo).toHaveBeenLastCalledWith({ top: 0 }));

    // Back to the options, at the place they were left.
    scrolledTo(120);
    await user.click(show.getByRole("button", { name: "Options" }));
    expect(optionsColumn).toHaveClass("flex");
    await waitFor(() => expect(scrollTo).toHaveBeenLastCalledWith({ top: 900 }));

    // And the preview remembers where it was, too.
    await user.click(show.getByRole("button", { name: "Preview" }));
    await waitFor(() => expect(scrollTo).toHaveBeenLastCalledWith({ top: 120 }));

    scrollTo.mockRestore();
    scrolledTo(0);
  });

  it("previews against a real newsletter when one is chosen", async () => {
    const user = userEvent.setup();
    renderEditor();
    await screen.findByTitle("Design preview");

    await user.click(screen.getByRole("combobox", { name: "Preview with" }));
    await user.click(await screen.findByRole("option", { name: "Weekly Digest" }));

    await waitFor(() => expect(previewBodies.at(-1)?.newsletterId).toBe("n1"));
  });

  it("reorders sections, moving TV episodes and seasons together", async () => {
    const user = userEvent.setup();
    renderEditor();
    await screen.findByTitle("Design preview");

    await openPart(user, "Sections");
    expect(screen.getByRole("switch", { name: "Group by type" })).toBeChecked();
    await user.click(screen.getByRole("button", { name: "Move Books up" }));

    const order = within(screen.getByRole("list", { name: "Section order" }))
      .getAllByRole("button", { name: /^Move .* up$/ })
      .map((button) => button.getAttribute("aria-label")!.slice("Move ".length, -" up".length));
    expect(order).toEqual(["Movies", "Books", "TV", "Audiobooks", "Games", "Music", "Podcasts"]);
    await waitFor(() =>
      expect(previewBodies.at(-1)?.settings.sections.order).toEqual(["movie", "book", "tv_episode", "tv_season", "audiobook", "game", "album", "podcast_episode"]),
    );
  });

  // #362: on by default.
  it("can turn off the line saying how many more a section has", async () => {
    const user = userEvent.setup();
    renderEditor();
    await screen.findByTitle("Design preview");

    await openPart(user, "Sections");
    const toggle = screen.getByRole("switch", { name: "Say how many more" });
    expect(toggle).toBeChecked();
    await user.click(toggle);
    await waitFor(() => expect(previewBodies.at(-1)?.settings.sections.showMore).toBe(false));
  });

  // #359: longer summaries, closer to a book's blurb.
  // #332: the email card's top edge.
  it("chooses an airmail stripe for the top edge", async () => {
    const user = userEvent.setup();
    renderEditor();
    await screen.findByTitle("Design preview");
    await openPart(user, "Top edge");
    expect(screen.getByRole("combobox", { name: "Top edge" })).toHaveTextContent("Solid line");
    selectOption(screen.getByRole("combobox", { name: "Top edge" }), "Airmail stripe");
    await waitFor(() => expect(previewBodies.at(-1)?.settings.topEdge).toBe("airmail"));
  });

  // #497: the top edge's own colours, one for solid and two for airmail.
  it("chooses the top edge's colours, keeping them when the style changes", async () => {
    const user = userEvent.setup();
    renderEditor();
    await screen.findByTitle("Design preview");
    await openPart(user, "Top edge");

    // Solid: one colour, following the accent until it's chosen.
    expect(screen.getByLabelText("Line colour")).toHaveValue("#c31d4c");
    expect(screen.queryByLabelText("Second dash")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Line colour: use the default" })).not.toBeInTheDocument();
    fireEvent.input(screen.getByLabelText("Line colour"), { target: { value: "#0b6e4f" } });
    await waitFor(() => expect(previewBodies.at(-1)?.settings.topEdgeColors).toEqual({ first: "#0b6e4f", second: null }));

    // Airmail: two, the first kept from the solid line.
    selectOption(screen.getByRole("combobox", { name: "Top edge" }), "Airmail stripe");
    expect(screen.getByLabelText("First dash")).toHaveValue("#0b6e4f");
    expect(screen.getByLabelText("Second dash")).toHaveValue("#2f5fb8");
    expect(screen.getByText("Airmail blue")).toBeInTheDocument();
    fireEvent.input(screen.getByLabelText("Second dash"), { target: { value: "#f2a900" } });
    await waitFor(() =>
      expect(previewBodies.at(-1)?.settings).toMatchObject({ topEdge: "airmail", topEdgeColors: { first: "#0b6e4f", second: "#f2a900" } }),
    );

    // Use default goes back to following the accent; a blue first dash
    // pairs with rose.
    await user.click(screen.getByRole("button", { name: "Second dash: use the default" }));
    fireEvent.input(screen.getByLabelText("First dash"), { target: { value: "#2563eb" } });
    await waitFor(() => expect(previewBodies.at(-1)?.settings.topEdgeColors).toEqual({ first: "#2563eb", second: null }));
    expect(screen.getByLabelText("Second dash")).toHaveValue("#c31d4c");
    await user.click(screen.getByRole("button", { name: "First dash: use the default" }));
    await waitFor(() => expect(previewBodies.at(-1)?.settings.topEdgeColors).toEqual({ first: null, second: null }));
    expect(screen.getByLabelText("First dash")).toHaveValue("#c31d4c");
  });

  it("chooses how long summaries are, and hides the choice with summaries off", async () => {
    const user = userEvent.setup();
    renderEditor();
    await screen.findByTitle("Design preview");

    await openPart(user, "Items");
    selectOption(screen.getByLabelText("Summary length"), "About 6 lines (100 words)");
    await waitFor(() => expect(previewBodies.at(-1)?.settings.summaryLength).toBe("long"));
    await user.click(screen.getByRole("switch", { name: "Summary" }));
    expect(screen.queryByLabelText("Summary length")).not.toBeInTheDocument();
  });

  it("can turn off grouping a show's episodes", async () => {
    const user = userEvent.setup();
    renderEditor();
    await screen.findByTitle("Design preview");

    await openPart(user, "Items");
    await user.click(screen.getByRole("switch", { name: "Group a show's new episodes" }));
    await waitFor(() => expect(previewBodies.at(-1)?.settings.sections.groupEpisodes).toBe(false));
  });

  it("edits the intro and buttons, holding back Save until a button is complete", async () => {
    const user = userEvent.setup();
    renderEditor();
    await screen.findByTitle("Design preview");

    await openPart(user, "Intro");
    await user.type(screen.getByLabelText("Intro (optional)"), "Hey folks!");
    await openPart(user, "Buttons");
    await user.click(screen.getByRole("button", { name: "Add button" }));
    await user.type(screen.getByLabelText("Button 1 label"), "Open Plex");
    expect(screen.getByText(/Add a label and a full link/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    // The half-finished button is left out of the preview rather than failing it.
    await waitFor(() => expect(previewBodies.at(-1)?.settings.content.intro).toBe("Hey folks!"));
    expect(previewBodies.at(-1)?.settings.content.ctas).toEqual([]);

    await user.type(screen.getByLabelText("Button 1 URL"), "https://app.plex.tv");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByText("Unsaved changes")).not.toBeInTheDocument());
    const patch = fetchMock.mock.calls.find(([, init]) => init?.method === "PATCH") as [string, RequestInit];
    expect(JSON.parse(patch[1].body as string).settings.content).toEqual({
      intro: "Hey folks!",
      introAlign: "left",
      footerNote: "",
      footerAlign: "left",
      ctas: [{ label: "Open Plex", url: "https://app.plex.tv", icon: null }],
      ctaPlacement: "afterIntro",
      notice: { type: "info", title: "", body: "", placement: "afterIntro" },
      sourceButtons: { enabled: true, placement: "end", icons: false },
    });
  });

  // #403: an icon on a button, built in or from an address, and app icons
  // on the Where to watch buttons.
  it("gives a button an icon, and Where to watch buttons their app's icon", async () => {
    const user = userEvent.setup();
    renderEditor();
    await screen.findByTitle("Design preview");
    await openPart(user, "Buttons");

    await user.click(screen.getByRole("button", { name: "Add button" }));
    await user.type(screen.getByLabelText("Button 1 label"), "Request a film");
    await user.type(screen.getByLabelText("Button 1 URL"), "https://requests.example.com");
    selectOption(screen.getByLabelText("Button 1 icon"), "Film");
    await waitFor(() => expect(previewBodies.at(-1)?.settings.content.ctas).toEqual([
      { label: "Request a film", url: "https://requests.example.com", icon: "film" },
    ]));

    // An image address: Save waits for a full one, and the preview shows
    // the button without it meanwhile.
    selectOption(screen.getByLabelText("Button 1 icon"), "Image address…");
    const address = screen.getByLabelText("Button 1 icon address");
    expect(address).toHaveAccessibleDescription(/Add the icon's image address/);
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    await waitFor(() => expect(previewBodies.at(-1)?.settings.content.ctas[0].icon).toBeNull());
    await user.type(address, "https://cdn.example.com/seerr.png");
    expect(address).toHaveAccessibleDescription(/small square PNG/);
    await waitFor(() =>
      expect(previewBodies.at(-1)?.settings.content.ctas[0].icon).toBe("https://cdn.example.com/seerr.png"),
    );

    await user.click(screen.getByRole("switch", { name: "Show each app's icon" }));
    await waitFor(() => expect(previewBodies.at(-1)?.settings.content.sourceButtons.icons).toBe(true));

    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByText("Unsaved changes")).not.toBeInTheDocument());
    const patch = fetchMock.mock.calls.find(([, init]) => init?.method === "PATCH") as [string, RequestInit];
    const { content } = JSON.parse(patch[1].body as string).settings;
    expect(content.ctas).toEqual([
      { label: "Request a film", url: "https://requests.example.com", icon: "https://cdn.example.com/seerr.png" },
    ]);
    expect(content.sourceButtons.icons).toBe(true);

    // Back to no icon.
    selectOption(screen.getByLabelText("Button 1 icon"), "No icon");
    expect(screen.queryByLabelText("Button 1 icon address")).not.toBeInTheDocument();
  });

  // #293: colours that otherwise follow the accent, button styles, and a
  // warning for hard-to-read colour pairs.
  it("sets and resets an advanced colour, styles buttons, and warns about low contrast", async () => {
    const user = userEvent.setup();
    renderEditor();
    await screen.findByTitle("Design preview");
    await openPart(user, "Colours");
    // Four advanced colours, and the top edge's line (#497).
    expect(screen.getAllByText("Follows the accent")).toHaveLength(5);
    // #394: every button starts outlined, so Button text has no effect yet.
    expect(screen.getByText("Not used: every button is outlined")).toBeInTheDocument();

    fireEvent.input(screen.getByLabelText("Button colour"), { target: { value: "#ffff00" } });
    await waitFor(() => expect(previewBodies.at(-1)?.settings.colors.buttonBackground).toBe("#ffff00"));
    expect(screen.getByRole("status")).toHaveTextContent("Button text on the button colour");

    // The part it's in shows the same colour and the same warning.
    await user.click(screen.getByRole("button", { name: "All parts" }));
    expect(row("Buttons")).toHaveAccessibleName(/Some text may be hard to read/);
    expect(row("Colours")).not.toHaveAccessibleName(/hard to read/);
    await openPart(user, "Buttons");
    expect(screen.getByLabelText("Button colour")).toHaveValue("#ffff00");

    selectOption(screen.getByLabelText("Shape"), "Pill");
    // Your buttons' style is offered once there's a button.
    expect(screen.queryByLabelText("Your buttons style")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Add button" }));
    selectOption(screen.getByLabelText("Your buttons style"), "Outlined");
    await waitFor(() =>
      expect(previewBodies.at(-1)?.settings.buttons).toEqual({ shape: "pill", style: "outline", sourceStyle: "outline", size: "regular" }),
    );
    // Outlined, the yellow is checked against the background instead.
    expect(screen.getByRole("status")).not.toHaveTextContent("Button text on the button colour");
    expect(screen.getByRole("status")).toHaveTextContent("Outlined buttons on the background");

    // Filled Where to watch buttons bring the button text check back.
    selectOption(screen.getByLabelText("Where to watch buttons style"), "Filled");
    await waitFor(() => expect(previewBodies.at(-1)?.settings.buttons.sourceStyle).toBe("filled"));
    expect(screen.getByRole("status")).toHaveTextContent("Button text on the button colour");
    expect(screen.queryByText("Not used: every button is outlined")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Button colour: use the accent" }));
    await waitFor(() => expect(previewBodies.at(-1)?.settings.colors.buttonBackground).toBeNull());
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  }, 30000);

  // #518: the count bubbles follow Secondary text and the page tint until set.
  it("sets and resets the count colours, and checks their contrast", async () => {
    const user = userEvent.setup();
    renderEditor();
    await screen.findByTitle("Design preview");
    await openPart(user, "Colours");
    expect(screen.getByText("Follows Secondary text")).toBeInTheDocument();
    expect(screen.getByText("Follows the page tint")).toBeInTheDocument();

    fireEvent.input(screen.getByLabelText("Count text"), { target: { value: "#eeeeee" } });
    await waitFor(() => expect(previewBodies.at(-1)?.settings.colors.countText).toBe("#eeeeee"));
    expect(screen.getByRole("status")).toHaveTextContent("Count text on the count background");
    // Still where it was while it's being changed, and first the next time.
    expect(screen.queryByText("You changed these")).not.toBeInTheDocument();
    await openPart(user, "Colours");
    expect(within(screen.getByRole("group", { name: "You changed these" })).getByLabelText("Count text")).toHaveValue("#eeeeee");
    expect(screen.getByText(/7 more follow the main colours/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Count text: use the default" }));
    await waitFor(() => expect(previewBodies.at(-1)?.settings.colors.countText).toBeNull());
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getByText("Follows Secondary text")).toBeInTheDocument();
  }, 30000);

  // #290: each note has its own alignment, and says what formatting works.
  // #401: without deleting and adding them again.
  it("moves a button up and down, keeping focus on it", async () => {
    const user = userEvent.setup();
    renderEditor();
    await screen.findByTitle("Design preview");
    await openPart(user, "Buttons");

    // One button has nothing to move past.
    await user.click(screen.getByRole("button", { name: "Add button" }));
    expect(screen.queryByRole("button", { name: "Move button 1 up" })).not.toBeInTheDocument();
    await user.type(screen.getByRole("textbox", { name: "Button 1 label" }), "Plex");
    await user.type(screen.getByRole("textbox", { name: "Button 1 URL" }), "https://plex.example.com");
    await user.click(screen.getByRole("button", { name: "Add button" }));
    await user.type(screen.getByRole("textbox", { name: "Button 2 label" }), "Requests");
    await user.type(screen.getByRole("textbox", { name: "Button 2 URL" }), "https://requests.example.com");

    expect(screen.getByRole("button", { name: "Move Plex up" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Move Requests down" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Move Requests up" }));
    expect(screen.getByRole("textbox", { name: "Button 1 label" })).toHaveValue("Requests");
    await waitFor(() =>
      expect(previewBodies.at(-1)?.settings.content.ctas.map((cta) => cta.label)).toEqual(["Requests", "Plex"]),
    );
    // It's at the top now, so focus moves to its other arrow.
    await waitFor(() => expect(screen.getByRole("button", { name: "Move Requests down" })).toHaveFocus());

    await user.keyboard("{Enter}");
    expect(screen.getByRole("textbox", { name: "Button 2 label" })).toHaveValue("Requests");
  });

  // #402: a highlighted notice.
  it("adds a notice with a type, a title, text and where it goes", async () => {
    const user = userEvent.setup();
    const { container } = renderEditor();
    await screen.findByTitle("Design preview");

    await openPart(user, "Notice");
    selectOption(screen.getByLabelText("Notice type"), "Warning");
    await user.type(screen.getByLabelText("Notice title"), "Maintenance on Saturday");
    await user.type(screen.getByLabelText("Notice text"), "Plex is down from 9 to 11 AM.");
    selectOption(screen.getByLabelText("Where the notice goes"), "Before the footer note");
    await waitFor(() =>
      expect(previewBodies.at(-1)?.settings.content.notice).toEqual({
        type: "warning",
        title: "Maintenance on Saturday",
        body: "Plex is down from 9 to 11 AM.",
        placement: "beforeFooter",
      }),
    );
    expect(await axe(container, { iframes: false })).toHaveNoViolations();
    // Its row says what it is, and has moved to where the email shows it.
    await user.click(screen.getByRole("button", { name: "All parts" }));
    expect(row("Notice")).toHaveTextContent("Maintenance on Saturday");
    const rows = within(screen.getByRole("region", { name: "From top to bottom" })).getAllByRole("button");
    expect(rows.indexOf(row("Notice"))).toBe(rows.indexOf(row("Footer note")) - 1);
  });

  it("sets the intro and footer note alignment, and explains the formatting", async () => {
    const user = userEvent.setup();
    renderEditor();
    await screen.findByTitle("Design preview");
    await openPart(user, "Intro");
    expect(screen.getByLabelText("Intro (optional)")).toHaveAccessibleDescription(/\*\*bold\*\*/);
    // Said once for the panel, not under every box (#498).
    expect(screen.getAllByText(/type \*\*bold\*\*/)).toHaveLength(1);

    const introAlign = within(screen.getByRole("group", { name: "Intro alignment" }));
    expect(introAlign.getByRole("button", { name: "Align left" })).toHaveAttribute("aria-pressed", "true");
    await user.click(introAlign.getByRole("button", { name: "Align centre" }));
    expect(introAlign.getByRole("button", { name: "Align centre" })).toHaveAttribute("aria-pressed", "true");
    await openPart(user, "Footer note");
    await user.click(within(screen.getByRole("group", { name: "Footer note alignment" })).getByRole("button", { name: "Align right" }));

    await waitFor(() =>
      expect(previewBodies.at(-1)?.settings.content).toMatchObject({ introAlign: "center", footerAlign: "right" }),
    );
  });

  // Typing a button and two dropdowns takes a few seconds under jsdom, more on CI.
  it("chooses where buttons go, and where the Where to watch buttons go", async () => {
    const user = userEvent.setup();
    renderEditor();
    await screen.findByTitle("Design preview");
    await openPart(user, "Buttons");

    // Only offered once there is a button to place.
    expect(screen.queryByLabelText("Where your buttons go")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Add button" }));
    await user.type(screen.getByLabelText("Button 1 label"), "Requests");
    await user.type(screen.getByLabelText("Button 1 URL"), "https://requests.example.com");
    selectOption(screen.getByLabelText("Where your buttons go"), "Above the intro");
    await waitFor(() => expect(previewBodies.at(-1)?.settings.content.ctaPlacement).toBe("beforeIntro"));

    selectOption(screen.getByLabelText("Where the Where to watch buttons go"), /Under each section/);
    await waitFor(() => expect(previewBodies.at(-1)?.settings.content.sourceButtons.placement).toBe("sections"));

    await user.click(screen.getByRole("switch", { name: "Where to watch buttons" }));
    expect(screen.queryByLabelText("Where the Where to watch buttons go")).not.toBeInTheDocument();
    await waitFor(() => expect(previewBodies.at(-1)?.settings.content.sourceButtons.enabled).toBe(false));
  }, 60000);

  // #302: a logo, uploaded (with a dark mode version) or from a URL.
  it("uploads a logo and its dark mode version, and links it", async () => {
    // Without applyAccept, so the SVG reaches the editor's own check.
    const user = userEvent.setup({ applyAccept: false });
    renderEditor();
    await screen.findByTitle("Design preview");
    await openPart(user, "Logo");

    selectOption(screen.getByRole("combobox", { name: "Logo" }), "Upload an image");
    expect(screen.getByRole("alert")).toHaveTextContent("Upload a logo image, or choose No logo.");
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();

    // Refused before uploading, with the reason.
    await user.upload(screen.getByLabelText("Logo image"), new File(["<svg/>"], "logo.svg", { type: "image/svg+xml" }));
    expect(await screen.findByText(/SVG images aren't supported/)).toBeInTheDocument();
    expect(uploads).toEqual([]);

    await user.upload(screen.getByLabelText("Logo image"), new File(["png-bytes"], "logo.png", { type: "image/png" }));
    await user.upload(
      screen.getByLabelText("Dark mode version (optional)"),
      new File(["dark-bytes"], "dark.png", { type: "image/png" }),
    );
    expect(uploads).toEqual([btoa("png-bytes"), btoa("dark-bytes")]);
    expect(await screen.findAllByRole("button", { name: "Replace" })).toHaveLength(2);

    await user.type(screen.getByLabelText("Link to (optional)"), "https://plex.example.com");
    selectOption(screen.getByLabelText("Placement"), "Replace the name");
    await waitFor(() =>
      expect(previewBodies.at(-1)?.settings.logo).toMatchObject({
        source: "upload",
        imageId: "img1",
        darkImageId: "img2",
        link: "https://plex.example.com",
        placement: "replace",
      }),
    );
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();

    await user.click(screen.getByRole("button", { name: "Remove dark mode version (optional)" }));
    await waitFor(() => expect(previewBodies.at(-1)?.settings.logo.darkImageId).toBeNull());
  });

  it("uses a logo from an image URL, holding back Save until it's a full address", async () => {
    const user = userEvent.setup();
    renderEditor();
    await screen.findByTitle("Design preview");
    await openPart(user, "Logo");

    selectOption(screen.getByRole("combobox", { name: "Logo" }), "Image URL");
    await user.type(screen.getByLabelText("Image URL"), "example.com/logo.png");
    expect(screen.getByRole("alert")).toHaveTextContent("Image URLs need to start with http:// or https://.");
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    // Left out of the preview until it's valid.
    await waitFor(() => expect(previewBodies.at(-1)?.settings.logo.source).toBe("none"));

    await user.clear(screen.getByLabelText("Image URL"));
    await user.type(screen.getByLabelText("Image URL"), "https://example.com/logo.png");
    await user.click(screen.getByRole("radio", { name: /Link to it/ }));
    await waitFor(() =>
      expect(previewBodies.at(-1)?.settings.logo).toMatchObject({
        source: "url",
        url: "https://example.com/logo.png",
        urlMode: "link",
      }),
    );
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
  });

  // #390: "Films" for "Movies", and the day before the month.
  it("renames a section and puts the day first, or does both at once for UK English", async () => {
    const user = userEvent.setup();
    const { container } = renderEditor();
    await screen.findByTitle("Design preview");

    await openPart(user, "Sections");
    const name = screen.getByRole("textbox", { name: "Name for Movies" });
    expect(name).toHaveAttribute("placeholder", "Movies");
    await user.type(name, "Films");
    await waitFor(() =>
      expect(previewBodies.at(-1)?.settings.wording.sectionNames.movie).toEqual({ plural: "Films", singular: "" }),
    );
    // With a name and nothing for one, it's worked out.
    expect(screen.getByRole("textbox", { name: "Name for one of Movies" })).toHaveAttribute(
      "placeholder",
      "Worked out from the name",
    );
    // TV is counted in episodes, so it has no "for one".
    expect(screen.queryByRole("textbox", { name: "Name for one of TV" })).not.toBeInTheDocument();

    await openPart(user, "Title, dates and counts");
    selectOption(screen.getByLabelText("Dates"), "29 September 2026");
    await waitFor(() => expect(previewBodies.at(-1)?.settings.wording.dateOrder).toBe("dayFirst"));
    await user.click(screen.getByRole("button", { name: "All parts" }));
    expect(row("Sections")).toHaveTextContent("Grouped by type, 1 renamed");

    await openPart(user, "Sections");
    await user.clear(screen.getByRole("textbox", { name: "Name for Movies" }));
    await openPart(user, "Title, dates and counts");
    selectOption(screen.getByLabelText("Dates"), "September 29, 2026");
    await user.click(screen.getByRole("button", { name: "Use UK English" }));
    await waitFor(() =>
      expect(previewBodies.at(-1)?.settings.wording).toMatchObject({
        dateOrder: "dayFirst",
        sectionNames: { movie: { plural: "Films", singular: "Film" } },
      }),
    );
    expect(screen.getByRole("button", { name: "Use UK English" })).toBeDisabled();
    expect(await axe(container, { iframes: false })).toHaveNoViolations();
  });

  it("lists the email's parts in order, each saying what's set, and goes back to the row it opened", async () => {
    const user = userEvent.setup();
    renderEditor();
    await screen.findByTitle("Design preview");
    const titles = within(screen.getByRole("region", { name: "From top to bottom" }))
      .getAllByRole("button")
      .map((button) => button.id.slice("design-part-".length));
    expect(titles).toEqual(["top-edge", "logo", "title", "intro", "notice", "sections", "most-watched", "buttons", "footer"]);
    expect(row("Items")).toHaveTextContent("Cards");
    expect(row("Most watched")).toHaveTextContent("Off");

    await openPart(user, "Most watched");
    await user.click(screen.getByRole("switch", { name: "Most watched section" }));
    await user.click(screen.getByRole("button", { name: "All parts" }));
    expect(row("Most watched")).toHaveFocus();
    expect(row("Most watched")).toHaveTextContent(/Top \d+/);
  });

  // Save is held back until it's finished, so a closed part has to say so.
  it("marks a part that's holding back Save", async () => {
    const user = userEvent.setup();
    renderEditor();
    await screen.findByTitle("Design preview");
    await openPart(user, "Buttons");
    await user.click(screen.getByRole("button", { name: "Add button" }));
    await user.click(screen.getByRole("button", { name: "All parts" }));
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    expect(row("Buttons")).toHaveAccessibleName(/A button needs finishing before you can save/);
  });

  it("has no accessibility violations", async () => {
    const { container } = renderEditor();
    await screen.findByTitle("Design preview");
    // The iframe holds the email itself, not app UI.
    expect(await axe(container, { iframes: false })).toHaveNoViolations();
  });

  describe("code designs", () => {
    it("previews the code, lists MJML warnings by line, and saves code with the text", async () => {
      previewResponse = () =>
        jsonResponse(200, {
          subject: "Sample",
          html: "<p>Code preview</p>",
          items: [],
          warnings: [{ line: 1, message: "Attribute bogus is illegal" }],
        });
      const user = userEvent.setup();
      renderEditor("c1");
      const editor = await screen.findByLabelText("Email markup (MJML)");
      expect(await screen.findByTitle("Design preview")).toHaveAttribute("srcdoc", "<p>Code preview</p>");
      expect(previewBodies[0]?.mjml).toBe(CODE);
      expect(await screen.findByText("Line 1 (warning): Attribute bogus is illegal")).toBeInTheDocument();
      expect(editor).toHaveAttribute("data-issue-lines", "1");
      // Options that only apply to options designs aren't offered.
      expect(screen.queryByRole("group", { name: "Design options" })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Edit as code" })).not.toBeInTheDocument();

      await user.type(editor, " ");
      await user.type(screen.getByLabelText("Intro (optional)"), "Hi");
      await user.click(screen.getByRole("button", { name: "Save" }));
      await waitFor(() => expect(screen.queryByText("Unsaved changes")).not.toBeInTheDocument());
      const patch = fetchMock.mock.calls.find(([, init]) => init?.method === "PATCH") as [string, RequestInit];
      expect(JSON.parse(patch[1].body as string)).toMatchObject({
        mode: "code",
        compiledMjml: `${CODE} `,
        settings: { content: { intro: "Hi" } },
      });
    });

    it("shows a Handlebars error against its line instead of a preview update", async () => {
      previewResponse = () =>
        jsonResponse(422, {
          error: "Line 3: {{/if}} closes a {{#each}} block.",
          issues: { errors: [{ line: 3, message: "{{/if}} closes a {{#each}} block." }], warnings: [] },
        });
      renderEditor("c1");
      expect(await screen.findByText("Line 3: {{/if}} closes a {{#each}} block.", { selector: "li" })).toBeInTheDocument();
      expect(screen.getByRole("alert")).toHaveTextContent("Line 3: {{/if}} closes a {{#each}} block.");
      expect(screen.getByLabelText("Email markup (MJML)")).toHaveAttribute("data-issue-lines", "3");
    });

    it("goes back from code to options after confirming", async () => {
      const user = userEvent.setup();
      renderEditor("c1");
      render(<ConfirmHost />);
      await screen.findByLabelText("Email markup (MJML)");

      await user.click(screen.getByRole("button", { name: "Back to options" }));
      const dialog = await screen.findByRole("alertdialog", { name: "Go back to options?" });
      expect(dialog).toHaveTextContent("Changes you made to the code will be lost.");
      await user.click(within(dialog).getByRole("button", { name: "Back to options" }));
      expect(await screen.findByRole("group", { name: "Design options" })).toBeInTheDocument();
      expect(screen.queryByLabelText("Email markup (MJML)")).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Edit as code" })).toBeInTheDocument();
    });

    it("switches an options design to code after confirming", async () => {
      const user = userEvent.setup();
      renderEditor();
      render(<ConfirmHost />);
      await screen.findByTitle("Design preview");

      await user.click(screen.getByRole("button", { name: "Edit as code" }));
      const dialog = await screen.findByRole("alertdialog", { name: "Edit this design as code?" });
      await user.click(within(dialog).getByRole("button", { name: "Edit as code" }));
      expect(await screen.findByLabelText("Email markup (MJML)")).toHaveValue(CODE);
      expect(screen.queryByRole("group", { name: "Design options" })).not.toBeInTheDocument();
      expect(screen.queryByText("Unsaved changes")).not.toBeInTheDocument();
    });
  });
});
