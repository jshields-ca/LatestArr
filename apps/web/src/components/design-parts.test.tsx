import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Type } from "lucide-react";
import { useState } from "react";
import { expect, it } from "vitest";

import { DesignParts } from "./design-parts";

function Example({ disabled }: { disabled: boolean }) {
  const [openPart, setOpenPart] = useState<string | null>(null);
  return (
    <DesignParts
      groups={[
        {
          title: "The whole email",
          parts: [{ id: "font", title: "Font", Icon: Type, summary: "Ubuntu", content: <input aria-label="Font name" /> }],
        },
      ]}
      openPart={openPart}
      onOpenPart={setOpenPart}
      disabled={disabled}
    />
  );
}

// Viewers can look at a design's options but not change them.
it("lets a viewer open and close a part, with its fields read-only", async () => {
  const user = userEvent.setup();
  render(<Example disabled />);
  await user.click(screen.getByRole("button", { name: "Font Ubuntu" }));
  expect(screen.getByRole("textbox", { name: "Font name" })).toBeDisabled();
  await user.click(screen.getByRole("button", { name: "All parts" }));
  expect(screen.getByRole("button", { name: "Font Ubuntu" })).toHaveFocus();
});
