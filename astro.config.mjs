// SPDX-License-Identifier: AGPL-3.0-only

import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import rehypeSlug from "rehype-slug";
import rehypeAutolinkHeadings from "rehype-autolink-headings";
import remarkStaticAnimated from "./src/plugins/remark-static-animated.ts";
import rehypeResponsiveTables from "./src/plugins/rehype-responsive-tables.ts";
import rehypeFigureGroups from "./src/plugins/rehype-figure-groups.ts";

export default defineConfig({
  site: "https://drake.fyi",
  trailingSlash: "always",
  integrations: [sitemap()],
  markdown: {
    shikiConfig: {
      themes: {
        light: "github-light",
        dark: "github-dark-dimmed",
      },
      defaultColor: false,
    },
    remarkPlugins: [
      remarkStaticAnimated,
      [remarkMath, { singleDollarTextMath: false }],
    ],
    rehypePlugins: [
      rehypeSlug,
      [
        rehypeAutolinkHeadings,
        {
          behavior: "append",
          properties: {
            className: ["heading-anchor"],
            ariaLabel: "Copy link to section",
          },
          content: { type: "text", value: "#" },
        },
      ],
      rehypeKatex,
      rehypeResponsiveTables,
      rehypeFigureGroups,
    ],
  },
});
