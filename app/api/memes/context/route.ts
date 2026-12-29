import { NextRequest, NextResponse } from "next/server";
import { lookup } from "dns/promises";
import { isIP } from "net";
import { auth } from "../../auth";
import { ModelProvider } from "@/app/constant";

// Memes: serverless web search (Exa/Tavily) + URL reading with SSRF guard.
// Env: SEARCH_API_KEY, SEARCH_PROVIDER=exa|tavily (default exa).
export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_URLS = 3;
const MAX_BYTES = 200_000;
const MAX_CHARS = 8_000;

function isPrivateIp(ip: string): boolean {
  if (ip.includes(":")) {
    const v = ip.toLowerCase();
    return (
      v === "::1" ||
      v.startsWith("fe80") ||
      v.startsWith("fc") ||
      v.startsWith("fd") ||
      v.startsWith("::ffff:127.") ||
      v.startsWith("::ffff:10.") ||
      v.startsWith("::ffff:192.168.")
    );
  }
  const p = ip.split(".").map(Number);
  if (p.length !== 4 || p.some((n) => Number.isNaN(n))) return true;
  const [a, b] = p;
  return (
    a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127)
  );
}

async function assertPublicUrl(raw: string): Promise<URL> {
  const url = new URL(raw);
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("protocol");
  const host = url.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new Error("host");
  }
  if (isIP(host)) {
    if (isPrivateIp(host)) throw new Error("private ip");
  } else {
    const addrs = await lookup(host, { all: true });
    if (!addrs.length || addrs.some((a) => isPrivateIp(a.address))) {
      throw new Error("private dns");
    }
  }
  return url;
}

function htmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_CHARS);
}

async function readUrl(raw: string) {
  let url = await assertPublicUrl(raw);
  for (let hop = 0; hop < 4; hop++) {
    const res = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(15000),
      headers: { "user-agent": "Memes/1.0 (+url-reader)" },
    });
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (!loc) throw new Error("redirect");
      url = await assertPublicUrl(new URL(loc, url).toString());
      continue;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    const text = htmlToText(buf.subarray(0, MAX_BYTES).toString("utf-8"));
    return { url: url.toString(), text };
  }
  throw new Error("too many redirects");
}

async function webSearch(query: string) {
  const key = process.env.SEARCH_API_KEY;
  if (!key) return null;
  const provider = (process.env.SEARCH_PROVIDER || "exa").toLowerCase();
  if (provider === "tavily") {
    const res = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify({ query, max_results: 5, include_answer: false }),
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) throw new Error(`tavily HTTP ${res.status}`);
    const j: any = await res.json();
    return (j.results ?? []).map((r: any) => ({
      title: r.title ?? r.url, url: r.url, text: (r.content ?? "").slice(0, 1500),
    }));
  }
  const res = await fetch("https://api.exa.ai/search", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": key },
    body: JSON.stringify({ query, numResults: 5, contents: { text: { maxCharacters: 1500 } } }),
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`exa HTTP ${res.status}`);
  const j: any = await res.json();
  return (j.results ?? []).map((r: any) => ({
    title: r.title ?? r.url, url: r.url, text: (r.text ?? "").slice(0, 1500),
  }));
}

export async function POST(req: NextRequest) {
  const authResult = auth(req, ModelProvider.GPT);
  if (authResult.error) return NextResponse.json(authResult, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const query = String(body.query ?? "").slice(0, 500);
  const urls: string[] = Array.isArray(body.urls) ? body.urls.slice(0, MAX_URLS) : [];
  const parts: string[] = [];
  const sources: { title: string; url: string }[] = [];

  if (body.search && query) {
    try {
      const results = await webSearch(query);
      if (results === null) {
        return NextResponse.json({ context: "", sources, searchConfigured: false });
      }
      for (const r of results) {
        sources.push({ title: r.title, url: r.url });
        parts.push(`[${r.title}](${r.url})\n${r.text}`);
      }
    } catch (e: any) {
      parts.push(`(pencarian web gagal: ${e.message})`);
    }
  }
  for (const u of urls) {
    try {
      const page = await readUrl(u);
      sources.push({ title: page.url, url: page.url });
      parts.push(`Isi halaman ${page.url}:\n${page.text}`);
    } catch (e: any) {
      parts.push(`(gagal membaca ${u}: ${e.message})`);
    }
  }
  const context = parts.length
    ? `Konteks tambahan dari web (gunakan untuk menjawab, cantumkan sumbernya):\n\n${parts.join("\n\n---\n\n")}`
    : "";
  return NextResponse.json({ context, sources, searchConfigured: !!process.env.SEARCH_API_KEY });
}
