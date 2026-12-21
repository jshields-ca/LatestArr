import { describe, expect, it } from "vitest";

import { isDarkOnTransparent } from "./logo-tone";

// Ten pixels: `clear` transparent ones, the rest solid in `colour`.
function image(clear: number, colour: [number, number, number]): number[] {
  return Array.from({ length: 10 }, (_, i) => (i < clear ? [0, 0, 0, 0] : [...colour, 255])).flat();
}

describe("isDarkOnTransparent", () => {
  it("spots dark lettering on a transparent background", () => {
    expect(isDarkOnTransparent(image(6, [20, 20, 30]))).toBe(true);
  });

  it("leaves light lettering alone", () => {
    expect(isDarkOnTransparent(image(6, [240, 240, 240]))).toBe(false);
  });

  it("leaves a dark logo on its own solid background alone", () => {
    expect(isDarkOnTransparent(image(0, [20, 20, 30]))).toBe(false);
  });

  it("says nothing about an empty or fully clear image", () => {
    expect(isDarkOnTransparent([])).toBe(false);
    expect(isDarkOnTransparent(image(10, [0, 0, 0]))).toBe(false);
  });
});
