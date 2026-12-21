import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { SaveBar } from "./save-bar";

function Form({ onSave }: { onSave: (name: string) => void }) {
  const [saved, setSaved] = useState("Weekly digest");
  const [name, setName] = useState(saved);
  return (
    <main>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onSave(name);
          setSaved(name);
        }}
      >
        <label htmlFor="name">Name</label>
        <input id="name" value={name} onChange={(e) => setName(e.target.value)} />
        <SaveBar dirty={name !== saved} saving={false} disabled={name === ""} onDiscard={() => setName(saved)} />
      </form>
    </main>
  );
}

describe("SaveBar (#512)", () => {
  it("appears only once something changes, and saves", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    const { container } = render(<Form onSave={onSave} />);
    expect(screen.queryByRole("button", { name: "Save changes" })).toBeNull();

    await user.type(screen.getByLabelText("Name"), "!");
    expect(screen.getByRole("status")).toHaveTextContent("Unsaved changes");
    expect(await axe(container)).toHaveNoViolations();

    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(onSave).toHaveBeenCalledWith("Weekly digest!");
    expect(screen.queryByRole("status")).toBeNull();
    // The button that was pressed is gone, so focus goes to the form.
    expect(document.activeElement).toBe(container.querySelector("form"));
  });

  it("puts the form back on Discard", async () => {
    const user = userEvent.setup();
    render(<Form onSave={vi.fn()} />);
    await user.type(screen.getByLabelText("Name"), " news");
    await user.click(screen.getByRole("button", { name: "Discard" }));
    expect(screen.getByLabelText("Name")).toHaveValue("Weekly digest");
    expect(screen.queryByRole("button", { name: "Discard" })).toBeNull();
  });

  it("holds Save back while a field isn't valid", async () => {
    const user = userEvent.setup();
    render(<Form onSave={vi.fn()} />);
    await user.clear(screen.getByLabelText("Name"));
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Discard" })).toBeEnabled();
  });
});
