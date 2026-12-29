// SPDX-License-Identifier: AGPL-3.0-only

import { defineCollection, z } from "astro:content";
import { glob } from "astro/loaders";

const posts = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/posts" }),
  schema: z.object({
    title: z.string(),
    description: z.string().optional(),
    date: z.coerce.date(),
    date_modified: z.coerce.date().optional(),
    categories: z.array(z.string()).default([]),
    permalink: z.string().optional(),
    author: z.string().optional(),
    license: z.string().optional(),
    filterable: z.boolean().default(false),
    draft: z.boolean().default(false),
  }),
});

export const collections = { posts };
