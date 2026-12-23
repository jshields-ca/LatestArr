import { describe, expect, it } from "vitest";

import { landingPath } from "./nav-items";

describe("landingPath", () => {
  it("returns to the page that asked for a sign-in, if the role can open it", () => {
    expect(landingPath(undefined, "admin")).toBe("/");
    expect(landingPath("/settings", "admin")).toBe("/settings");
    expect(landingPath("/settings", "editor")).toBe("/");
    expect(landingPath("/account", "viewer")).toBe("/account");
  });

  it("treats the old Notifications page as part of Settings", () => {
    expect(landingPath("/notifications", "admin")).toBe("/notifications");
    expect(landingPath("/notifications", "editor")).toBe("/");
  });
});
