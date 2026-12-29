// SPDX-License-Identifier: AGPL-3.0-only

import fs from "node:fs";
import path from "node:path";
import { visit } from "unist-util-visit";

interface MdastImage {
  type: "image";
  url?: string;
}

/**
 * Parses a GIF binary block structure to determine whether it contains more
 * than one image frame (animated GIF vs. single-frame static GIF).
 */
function isAnimatedGif(filePath: string): boolean {
  try {
    const buf = fs.readFileSync(filePath);
    if (buf.length < 14) return false;
    const header = buf.toString("ascii", 0, 6);
    if (header !== "GIF87a" && header !== "GIF89a") return false;

    let pos = 13;
    const packed = buf[10];
    if (packed & 0x80) {
      pos += 3 * (1 << ((packed & 0x07) + 1));
    }

    let frames = 0;
    while (pos < buf.length) {
      const introducer = buf[pos++];
      if (introducer === 0x3b) break; // Trailer
      if (introducer === 0x2c) {
        // Image Descriptor
        frames += 1;
        if (frames > 1) return true;
        if (pos + 9 > buf.length) break;
        const imgPacked = buf[pos + 8];
        pos += 9;
        if (imgPacked & 0x80) {
          pos += 3 * (1 << ((imgPacked & 0x07) + 1));
        }
        pos += 1; // LZW minimum code size
        while (pos < buf.length) {
          const blockSize = buf[pos++];
          if (blockSize === 0) break;
          pos += blockSize;
        }
      } else if (introducer === 0x21) {
        // Extension block
        pos += 1; // Label
        while (pos < buf.length) {
          const blockSize = buf[pos++];
          if (blockSize === 0) break;
          pos += blockSize;
        }
      } else {
        break;
      }
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Rewrites relative animated image links (`.apng` and multi-frame `.gif`)
 * to static `/assets/images/<basename>` so Astro serves them from `public/`
 * without Sharp failing or stripping animation frames, while keeping valid
 * relative paths in Markdown for native GitHub rendering.
 */
export default function remarkStaticAnimated() {
  return (tree: unknown) => {
    visit(tree as Parameters<typeof visit>[0], "image", (node: unknown) => {
      const img = node as MdastImage;
      if (typeof img.url !== "string" || /^https?:\/\//i.test(img.url)) return;

      const cleanUrl = img.url.split("?")[0].split("#")[0];
      const isApng = /\.apng$/i.test(cleanUrl);
      const isGif = /\.gif$/i.test(cleanUrl);
      if (!isApng && !isGif) return;

      const basename = path.posix.basename(cleanUrl.replace(/\\/g, "/"));
      if (isGif) {
        const srcPath = path.resolve(process.cwd(), "src/assets/images", basename);
        if (!isAnimatedGif(srcPath)) return;
      }

      img.url = `/assets/images/${basename}`;
    });
  };
}
