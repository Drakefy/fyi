// SPDX-License-Identifier: AGPL-3.0-only

import fs from "node:fs";
import path from "node:path";

interface HastNode {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

function parseImageDimensions(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 10) return null;

  // PNG / APNG signature: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf.length >= 24 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    if (width > 0 && height > 0) return { width, height };
  }

  // GIF signature: GIF87a / GIF89a
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46) {
    const width = buf.readUInt16LE(6);
    const height = buf.readUInt16LE(8);
    if (width > 0 && height > 0) return { width, height };
  }

  // WebP signature: RIFF....WEBP
  if (
    buf.length >= 30 &&
    buf.toString("ascii", 0, 4) === "RIFF" &&
    buf.toString("ascii", 8, 12) === "WEBP"
  ) {
    const chunk = buf.toString("ascii", 12, 16);
    if (chunk === "VP8X") {
      const width = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
      const height = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
      if (width > 0 && height > 0) return { width, height };
    } else if (chunk === "VP8 " && buf[23] === 0x9d && buf[24] === 0x01 && buf[25] === 0x2a) {
      const width = buf.readUInt16LE(26) & 0x3fff;
      const height = buf.readUInt16LE(28) & 0x3fff;
      if (width > 0 && height > 0) return { width, height };
    } else if (chunk === "VP8L" && buf[20] === 0x2f) {
      const bits = buf.readUInt32LE(21);
      const width = (bits & 0x3fff) + 1;
      const height = ((bits >> 14) & 0x3fff) + 1;
      if (width > 0 && height > 0) return { width, height };
    }
  }

  // JPEG signature: FF D8
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let offset = 2;
    while (offset + 8 < buf.length) {
      if (buf[offset] !== 0xff) {
        offset += 1;
        continue;
      }
      while (offset < buf.length && buf[offset] === 0xff) offset += 1;
      if (offset >= buf.length) break;
      const marker = buf[offset++];
      if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        continue;
      }
      if (offset + 2 > buf.length) break;
      const segLen = buf.readUInt16BE(offset);
      if (
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf)
      ) {
        if (offset + 7 <= buf.length) {
          const height = buf.readUInt16BE(offset + 3);
          const width = buf.readUInt16BE(offset + 5);
          if (width > 0 && height > 0) return { width, height };
        }
        break;
      }
      if (segLen < 2) break;
      offset += segLen;
    }
  }

  return null;
}

function readImageAspectRatio(src: string, fileDir?: string): number | null {
  if (!src || /^https?:\/\//i.test(src)) return null;
  const clean = src.split("?")[0].split("#")[0];
  const normalized = clean.replace(/\\/g, "/");
  const basename = path.posix.basename(normalized);
  const candidates: string[] = [];

  if (fileDir && !normalized.startsWith("/")) {
    candidates.push(path.resolve(fileDir, normalized));
  }
  if (normalized.startsWith("/")) {
    candidates.push(path.resolve(process.cwd(), "public", normalized.slice(1)));
  }
  candidates.push(
    path.resolve(process.cwd(), "src/assets/images", basename),
    path.resolve(process.cwd(), "public/assets/images", basename)
  );

  for (const filePath of candidates) {
    if (!fs.existsSync(filePath)) continue;
    let fd: number | null = null;
    try {
      fd = fs.openSync(filePath, "r");
      const maxRead = /\.jpe?g$/i.test(filePath) ? 65536 : 64;
      const buf = Buffer.alloc(maxRead);
      const bytesRead = fs.readSync(fd, buf, 0, maxRead, 0);
      if (bytesRead < 10) continue;

      const dims = parseImageDimensions(buf.subarray(0, bytesRead));
      if (dims) {
        return Number((dims.width / dims.height).toFixed(4));
      }
    } catch {
      // Ignore unreadable files and let runtime fallback handle it
    } finally {
      if (fd !== null) {
        try {
          fs.closeSync(fd);
        } catch {
          // ignore close errors
        }
      }
    }
  }
  return null;
}

function getImageSrc(node: HastNode): string {
  if (typeof node.properties?.src === "string") {
    return node.properties.src;
  }
  const astroImg = node.properties?.__ASTRO_IMAGE_;
  if (typeof astroImg === "string") {
    try {
      const parsed = JSON.parse(astroImg) as { src?: string };
      if (typeof parsed.src === "string") return parsed.src;
    } catch {
      // ignore
    }
  }
  return "";
}

function findAspectRatio(node: HastNode, fileDir?: string): number | null {
  if (node.type !== "element") return null;
  if (node.tagName === "img") {
    return readImageAspectRatio(getImageSrc(node), fileDir);
  }
  if (Array.isArray(node.children)) {
    for (const child of node.children) {
      const found = findAspectRatio(child, fileDir);
      if (found !== null) return found;
    }
  }
  return null;
}

function wrapPairedImage(node: HastNode, fileDir?: string): HastNode {
  const ar = findAspectRatio(node, fileDir);
  return {
    type: "element",
    tagName: "span",
    properties: {
      className: ["figure-item"],
      ...(ar !== null
        ? { "data-ar": String(ar), style: `--ar: ${ar};` }
        : {}),
    },
    children: [node],
  };
}

function isWhitespaceText(node: HastNode): boolean {
  return node.type === "text" && (!node.value || node.value.trim() === "");
}

function isImageLike(node: HastNode): boolean {
  if (node.type !== "element") return false;
  if (node.tagName === "img" || node.tagName === "picture") return true;
  if (node.tagName === "a" && Array.isArray(node.children)) {
    const meaningful = node.children.filter((c) => !isWhitespaceText(c));
    return meaningful.length === 1 && isImageLike(meaningful[0]);
  }
  return false;
}

function getParagraphImages(node: HastNode): HastNode[] | null {
  if (
    node.type !== "element" ||
    node.tagName !== "p" ||
    !Array.isArray(node.children)
  ) {
    return null;
  }
  const images: HastNode[] = [];
  for (const child of node.children) {
    if (isWhitespaceText(child)) continue;
    if (child.type === "element" && child.tagName === "br") continue;
    if (isImageLike(child)) {
      images.push(child);
    } else {
      return null;
    }
  }
  return images.length > 0 ? images : null;
}

function getCaptionChildren(node: HastNode): HastNode[] | null {
  if (
    node.type !== "element" ||
    node.tagName !== "p" ||
    !Array.isArray(node.children)
  ) {
    return null;
  }
  const meaningful = node.children.filter((c) => !isWhitespaceText(c));
  if (
    meaningful.length === 1 &&
    meaningful[0].type === "element" &&
    meaningful[0].tagName === "em"
  ) {
    return meaningful[0].children ?? [];
  }
  return null;
}

function transformContainer(container: HastNode, fileDir?: string) {
  if (!Array.isArray(container.children)) return;

  for (let i = 0; i < container.children.length; i += 1) {
    const child = container.children[i];
    const images = getParagraphImages(child);
    if (!images) {
      transformContainer(child, fileDir);
      continue;
    }

    let captionIdx = -1;
    let captionNodes: HastNode[] | null = null;
    for (let j = i + 1; j < container.children.length; j += 1) {
      const sibling = container.children[j];
      if (isWhitespaceText(sibling)) continue;
      captionNodes = getCaptionChildren(sibling);
      if (captionNodes) {
        captionIdx = j;
      }
      break;
    }

    const isPaired = images.length >= 2;
    const mediaChildren = isPaired
      ? images.map((img) => wrapPairedImage(img, fileDir))
      : images;

    const countClass = isPaired ? "figure-group--2" : "figure-group--1";
    const figureChildren: HastNode[] = [
      {
        type: "element",
        tagName: "div",
        properties: { className: ["figure-media"] },
        children: mediaChildren,
      },
    ];

    if (captionNodes && captionNodes.length > 0) {
      figureChildren.push({
        type: "element",
        tagName: "figcaption",
        properties: {},
        children: captionNodes,
      });
    }

    const figure: HastNode = {
      type: "element",
      tagName: "figure",
      properties: { className: ["figure-group", countClass] },
      children: figureChildren,
    };

    if (captionIdx !== -1) {
      container.children.splice(i, captionIdx - i + 1, figure);
    } else {
      container.children[i] = figure;
    }
  }
}

/**
 * Converts image-only paragraphs (and optional immediately following italic
 * caption paragraphs) into semantic `<figure>` groups with matched-height
 * aspect-ratio metadata on paired images.
 */
export default function rehypeFigureGroups() {
  return (tree: unknown, file?: { path?: string; history?: string[] }) => {
    const sourceFile = file?.path ?? file?.history?.[0];
    const fileDir = sourceFile ? path.dirname(sourceFile) : undefined;
    transformContainer(tree as HastNode, fileDir);
  };
}
