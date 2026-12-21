// Whether a logo is dark lettering on a transparent background (#384),
// which disappears wherever the email's background turns dark: dark mode
// without a dark-mode version, and Gmail's phone apps, which darken the
// background themselves and never swap the image.

import { useEffect, useState } from "react";

// A pixel this transparent counts as background; this opaque, as the logo.
const CLEAR_ALPHA = 16;
const SOLID_ALPHA = 128;

/**
 * True when at least 5% of the image is see-through and at least 60% of
 * its solid pixels are dark. `rgba` is canvas ImageData: 4 values a pixel.
 */
export function isDarkOnTransparent(rgba: ArrayLike<number>): boolean {
  let clear = 0;
  let solid = 0;
  let dark = 0;
  const pixels = Math.floor(rgba.length / 4);
  for (let i = 0; i < pixels; i++) {
    const alpha = rgba[i * 4 + 3]!;
    if (alpha < CLEAR_ALPHA) clear++;
    else if (alpha >= SOLID_ALPHA) {
      solid++;
      const lightness = (0.2126 * rgba[i * 4]! + 0.7152 * rgba[i * 4 + 1]! + 0.0722 * rgba[i * 4 + 2]!) / 255;
      if (lightness < 0.3) dark++;
    }
  }
  if (pixels === 0 || solid === 0) return false;
  return clear / pixels >= 0.05 && dark / solid >= 0.6;
}

const SAMPLE_SIZE = 64;

/**
 * Loads `src` and checks it with isDarkOnTransparent. False until it has
 * loaded, and for an image it can't read: a URL on another site that
 * doesn't allow it (the canvas is then off limits), or no canvas at all.
 */
export function useDarkOnTransparent(src: string | null): boolean {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    setDark(false);
    if (!src) return;
    let current = true;
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => {
      if (!current) return;
      try {
        const scale = Math.min(1, SAMPLE_SIZE / Math.max(image.naturalWidth, image.naturalHeight, 1));
        const width = Math.max(1, Math.round(image.naturalWidth * scale));
        const height = Math.max(1, Math.round(image.naturalHeight * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext("2d");
        if (!context) return;
        context.drawImage(image, 0, 0, width, height);
        setDark(isDarkOnTransparent(context.getImageData(0, 0, width, height).data));
      } catch {
        // Unreadable: say nothing rather than guess.
      }
    };
    image.src = src;
    return () => {
      current = false;
      image.onload = null;
    };
  }, [src]);
  return dark;
}
