import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { DEFAULT_DESIGN_SETTINGS, type DesignLogo } from "@/lib/design";

// Image loading and canvas don't exist in the test DOM, so the check itself
// is tested in lib/logo-tone.test.ts; here it's whatever the test says.
const tone = vi.hoisted(() => ({ dark: false, checked: [] as (string | null)[] }));
vi.mock("@/lib/logo-tone", () => ({
  useDarkOnTransparent: (src: string | null) => {
    tone.checked.push(src);
    return src ? tone.dark : false;
  },
}));

import { DesignLogoFields } from "./design-logo-fields";

const urlLogo: DesignLogo = { ...DEFAULT_DESIGN_SETTINGS.logo, source: "url", url: "https://example.com/logo.png" };

describe("DesignLogoFields dark logo warning (#384)", () => {
  beforeEach(() => {
    tone.dark = false;
    tone.checked = [];
  });

  it("warns about dark lettering on a transparent background", () => {
    tone.dark = true;
    render(<DesignLogoFields logo={urlLogo} showLayout onChange={() => {}} />);
    expect(screen.getByRole("status")).toHaveTextContent("This logo may disappear in dark mode.");
    expect(screen.getByRole("status")).toHaveTextContent("thin light outline");
    expect(tone.checked.at(-1)).toBe("https://example.com/logo.png");
  });

  it("stays quiet for a light logo", () => {
    render(<DesignLogoFields logo={urlLogo} showLayout onChange={() => {}} />);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getByText(/A dark mode version helps/)).toBeInTheDocument();
  });

  it("doesn't check once there's a dark mode version", () => {
    tone.dark = true;
    render(<DesignLogoFields logo={{ ...urlLogo, darkUrl: "https://example.com/logo-dark.png" }} showLayout onChange={() => {}} />);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(tone.checked.at(-1)).toBeNull();
  });
});
