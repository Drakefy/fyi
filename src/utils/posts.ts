// SPDX-License-Identifier: AGPL-3.0-only

import { getCollection, type CollectionEntry } from "astro:content";

export type PostEntry = CollectionEntry<"posts">;

export async function getPublishedPosts(): Promise<PostEntry[]> {
  const posts = await getCollection("posts", ({ data }) => !data.draft);
  return posts.sort((a, b) => b.data.date.getTime() - a.data.date.getTime());
}

export function getPostSlug(post: PostEntry): string {
  if (post.data.permalink) {
    return post.data.permalink.replace(/^\/+|\/+$/g, "");
  }
  return post.id.replace(/^\d{4}-\d{2}-\d{2}-/, "").replace(/\.md$/, "");
}

export function getPostUrl(post: PostEntry): string {
  return `/${getPostSlug(post)}/`;
}

export function getPostSourcePath(post: PostEntry): string {
  const id = post.id.endsWith(".md") ? post.id : `${post.id}.md`;
  return `src/content/posts/${id}`;
}

export function formatDate(date: Date): string {
  const day = String(date.getUTCDate()).padStart(2, "0");
  const month = date.toLocaleString("en-US", { month: "short", timeZone: "UTC" });
  const year = date.getUTCFullYear();
  return `${day} ${month} ${year}`;
}

export function slugifyCategory(category: string): string {
  return category
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function getAllCategories(posts: PostEntry[]): {
  name: string;
  slug: string;
  count: number;
}[] {
  const map = new Map<string, { name: string; slug: string; count: number }>();
  for (const post of posts) {
    for (const cat of post.data.categories) {
      const slug = slugifyCategory(cat);
      const existing = map.get(slug);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(slug, { name: cat, slug, count: 1 });
      }
    }
  }
  return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
}

export function postHasMath(body: string | undefined): boolean {
  return Boolean(body && body.includes("$$"));
}
