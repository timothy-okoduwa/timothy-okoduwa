/** @format */

/**
 * Guestbook API Route
 *
 * Supports two storage backends:
 * 1. Supabase (recommended for production serverless deployments):
 *    Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in your env,
 *    then run this SQL once in your Supabase SQL Editor:
 *
 *      create table if not exists guestbook_entries (
 *        id uuid default gen_random_uuid() primary key,
 *        name text not null,
 *        github_username text,
 *        avatar_url text,
 *        message text not null,
 *        signature text,
 *        created_at timestamptz default now()
 *      );
 *      alter table guestbook_entries enable row level security;
 *      create policy "Public read" on guestbook_entries for select using (true);
 *      create policy "Public insert" on guestbook_entries for insert with check (true);
 *
 * 2. Local JSON file (`data/guestbook.json`) with an in-memory fallback for
 *    read-only serverless filesystems when Supabase is not configured.
 */

import { promises as fs } from "fs";
import path from "path";
import crypto from "crypto";
import { createClient } from "@supabase/supabase-js";

export const revalidate = 0;

const DATA_FILE = path.join(process.cwd(), "data", "guestbook.json");
const MAX_SIGNATURE_BYTES = 150 * 1024;
const GITHUB_USER_RE = /^[a-zA-Z0-9-]{1,39}$/;

const SEED_ENTRIES = [
  {
    id: "seed-timothy-welcome",
    name: "Timothy Okoduwa",
    githubUsername: "timothy-okoduwa",
    avatarUrl: "https://github.com/timothy-okoduwa.png?size=64",
    message:
      "Thanks for stopping by. Drop a quick note or leave your signature below.",
    signature: null,
    createdAt: "2026-09-14T12:00:00.000Z",
  },
];

let memoryEntries = [...SEED_ENTRIES];

function getSupabaseClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key);
}

function mapSupabaseRow(row) {
  return {
    id: row.id,
    name: row.name,
    githubUsername: row.github_username || null,
    avatarUrl: row.avatar_url || null,
    message: row.message,
    signature: row.signature || null,
    createdAt: row.created_at,
  };
}

async function readLocalEntries() {
  try {
    const raw = await fs.readFile(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      memoryEntries = parsed;
      return parsed;
    }
  } catch (err) {
    if (err?.code === "ENOENT") {
      return [...memoryEntries];
    }
  }
  return [...memoryEntries];
}

async function writeLocalEntry(entry) {
  const current = await readLocalEntries();
  const next = [entry, ...current].slice(0, 200);
  memoryEntries = next;

  try {
    await fs.mkdir(path.dirname(DATA_FILE), { recursive: true });
    await fs.writeFile(DATA_FILE, JSON.stringify(next, null, 2), "utf8");
    return { persistent: true };
  } catch {
    return { persistent: false };
  }
}

export async function GET() {
  const supabase = getSupabaseClient();

  if (supabase) {
    const { data, error } = await supabase
      .from("guestbook_entries")
      .select("id, name, github_username, avatar_url, message, signature, created_at")
      .order("created_at", { ascending: false })
      .limit(100);

    if (!error && Array.isArray(data)) {
      const entries = data.length > 0 ? data.map(mapSupabaseRow) : SEED_ENTRIES;
      return Response.json({ entries, persistent: true });
    }
  }

  const entries = await readLocalEntries();
  return Response.json({ entries, persistent: true });
}

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }

  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const message = typeof body?.message === "string" ? body.message.trim() : "";
  const rawGithub =
    typeof body?.githubUsername === "string"
      ? body.githubUsername.trim().replace(/^@/, "")
      : "";
  const rawSignature =
    typeof body?.signature === "string" ? body.signature.trim() : "";

  if (!name || name.length > 60) {
    return Response.json(
      { error: "Please enter a name between 1 and 60 characters." },
      { status: 400 },
    );
  }

  if (!message || message.length > 400) {
    return Response.json(
      { error: "Please write a message between 1 and 400 characters." },
      { status: 400 },
    );
  }

  let githubUsername = null;
  let avatarUrl = null;
  if (rawGithub) {
    if (!GITHUB_USER_RE.test(rawGithub)) {
      return Response.json(
        { error: "GitHub username may only contain letters, numbers, and hyphens." },
        { status: 400 },
      );
    }
    githubUsername = rawGithub;
    avatarUrl = `https://github.com/${rawGithub}.png?size=64`;
  }

  let signature = null;
  if (rawSignature) {
    if (
      !rawSignature.startsWith("data:image/png;base64,") ||
      Buffer.byteLength(rawSignature, "utf8") > MAX_SIGNATURE_BYTES
    ) {
      return Response.json(
        { error: "Signature must be a PNG under 150 KB." },
        { status: 400 },
      );
    }
    signature = rawSignature;
  }

  const supabase = getSupabaseClient();
  if (supabase) {
    const { data, error } = await supabase
      .from("guestbook_entries")
      .insert([
        {
          name,
          github_username: githubUsername,
          avatar_url: avatarUrl,
          message,
          signature,
        },
      ])
      .select("id, name, github_username, avatar_url, message, signature, created_at")
      .single();

    if (!error && data) {
      return Response.json(
        { entry: mapSupabaseRow(data), persistent: true },
        { status: 201 },
      );
    }
  }

  const entry = {
    id: crypto.randomUUID(),
    name,
    githubUsername,
    avatarUrl,
    message,
    signature,
    createdAt: new Date().toISOString(),
  };

  const { persistent } = await writeLocalEntry(entry);
  return Response.json({ entry, persistent }, { status: 201 });
}
