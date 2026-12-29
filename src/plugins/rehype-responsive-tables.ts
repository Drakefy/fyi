// SPDX-License-Identifier: AGPL-3.0-only

import { visit } from "unist-util-visit";

interface HastNode {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

function extractText(node: HastNode): string {
  if (node.type === "text" && typeof node.value === "string") {
    return node.value;
  }
  if (!Array.isArray(node.children)) return "";
  return node.children.map(extractText).join("");
}

/**
 * Wraps every Markdown `<table>` in a responsive scroll container with
 * column count metadata (`data-cols`) and adds `data-label` to `<td>` cells.
 */
export default function rehypeResponsiveTables() {
  return (tree: unknown) => {
    visit(
      tree as Parameters<typeof visit>[0],
      "element",
      (node: unknown, index: number | undefined, parent: unknown) => {
        const el = node as HastNode;
        const parentNode = parent as HastNode | undefined;
        if (el.tagName !== "table" || !parentNode?.children || index === undefined) {
          return;
        }
        if (
          parentNode.tagName === "div" &&
          Array.isArray(parentNode.properties?.className) &&
          parentNode.properties.className.includes("table-wrap")
        ) {
          return;
        }

        const headers: string[] = [];
        const thead = el.children?.find((c) => c.tagName === "thead");
        const headerRow = thead?.children?.find((c) => c.tagName === "tr");
        if (headerRow?.children) {
          for (const cell of headerRow.children) {
            if (cell.tagName === "th") {
              headers.push(extractText(cell).trim());
            }
          }
        }

        const tbody = el.children?.find((c) => c.tagName === "tbody");
        if (tbody?.children && headers.length > 0) {
          for (const row of tbody.children) {
            if (row.tagName !== "tr" || !row.children) continue;
            let colIdx = 0;
            for (const cell of row.children) {
              if (cell.tagName !== "td") continue;
              const label = headers[colIdx];
              if (label) {
                cell.properties = {
                  ...(cell.properties ?? {}),
                  "data-label": label,
                };
              }
              colIdx += 1;
            }
          }
        }

        const wrapper: HastNode = {
          type: "element",
          tagName: "div",
          properties: {
            className: ["table-wrap"],
            "data-cols": String(headers.length || 0),
          },
          children: [el],
        };

        parentNode.children[index] = wrapper;
      }
    );
  };
}
