"use client";
import { getHeaders } from "../client/api";
import { useAccessStore } from "../store/access";

// Memes: fetch web-search / URL context from the server route.
export function extractUrls(text: string): string[] {
  return [...new Set(text.match(/https?:\/\/[^\s<>"')]+/g) ?? [])].slice(0, 3);
}

export async function fetchWebContext(
  content: string,
): Promise<{ context: string; searchConfigured: boolean }> {
  const search = useAccessStore.getState().memesSearch;
  const urls = extractUrls(content);
  if (!search && urls.length === 0) return { context: "", searchConfigured: true };
  try {
    const res = await fetch("/api/memes/context", {
      method: "POST",
      headers: { "content-type": "application/json", ...getHeaders() },
      body: JSON.stringify({ query: content.slice(0, 500), search, urls }),
      signal: AbortSignal.timeout(45000),
    });
    if (!res.ok) return { context: "", searchConfigured: true };
    const j = await res.json();
    return { context: j.context ?? "", searchConfigured: j.searchConfigured !== false };
  } catch {
    return { context: "", searchConfigured: true };
  }
}
