/** @format */

/**
 * Now Playing API Route
 *
 * Supports 4 providers in priority order (activated automatically by env vars):
 * 1. Spotify Web API (free, real-time + recently played)
 * 2. ListenBrainz (free, Spotify & YouTube Music via Web Scrobbler / Pano Scrobbler)
 * 3. Direct Push Webhook (POST /api/now-playing authenticated via NOW_PLAYING_SECRET)
 * 4. Last.fm fallback (requires Last.fm Pro for user.getrecenttracks)
 */

import { promises as fs } from "fs";
import path from "path";
import crypto from "crypto";

export const revalidate = 0;

const LASTFM_STAR_HASH = "2a96cbd8b46e442fc41c2b86b821562f";
const PUSH_DATA_FILE = path.join(process.cwd(), "data", "now-playing.json");
const PUSH_STALE_MS = 5 * 60 * 1000;

let memoryPushedTrack = null;

async function fetchJsonSafe(url, options = {}) {
  try {
    const res = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(4500),
      ...options,
    });
    if (!res.ok) return null;
    const ct = (res.headers.get("content-type") || "").toLowerCase();
    if (!ct.includes("json")) return null;
    return await res.json();
  } catch {
    return null;
  }
}

async function fetchItunesArtwork(title, artist) {
  if (!title || !artist) return null;
  const query = encodeURIComponent(`${title} ${artist}`);
  const data = await fetchJsonSafe(
    `https://itunes.apple.com/search?term=${query}&entity=song&limit=1`,
  );
  const art = data?.results?.[0]?.artworkUrl100;
  return art ? art.replace("100x100bb", "600x600bb") : null;
}

// ─── 1. Spotify Web API ──────────────────────────────────────────────────────
async function getSpotifyTrack() {
  const clientId = process.env.SPOTIFY_CLIENT_ID;
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;
  const refreshToken = process.env.SPOTIFY_REFRESH_TOKEN;

  if (!clientId || !clientSecret || !refreshToken) return null;

  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  const tokenData = await fetchJsonSafe(
    "https://accounts.spotify.com/api/token",
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${basic}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: refreshToken,
      }).toString(),
    },
  );

  const accessToken = tokenData?.access_token;
  if (!accessToken) return null;

  const headers = { Authorization: `Bearer ${accessToken}` };

  const current = await fetchJsonSafe(
    "https://api.spotify.com/v1/me/player/currently-playing",
    { headers },
  );

  if (current?.item) {
    const item = current.item;
    return {
      title: item.name || "Unknown Track",
      artist:
        item.artists?.map((a) => a.name).join(", ") || "Unknown Artist",
      album: item.album?.name || null,
      image: item.album?.images?.[0]?.url || null,
      source: "Spotify",
      isPlaying: Boolean(current.is_playing),
      playedAt: new Date().toISOString(),
      url: item.external_urls?.spotify || null,
    };
  }

  const recent = await fetchJsonSafe(
    "https://api.spotify.com/v1/me/player/recently-played?limit=1",
    { headers },
  );
  const recentItem = recent?.items?.[0];
  if (!recentItem?.track) return null;

  const t = recentItem.track;
  return {
    title: t.name || "Unknown Track",
    artist: t.artists?.map((a) => a.name).join(", ") || "Unknown Artist",
    album: t.album?.name || null,
    image: t.album?.images?.[0]?.url || null,
    source: "Spotify",
    isPlaying: false,
    playedAt: recentItem.played_at || new Date().toISOString(),
    url: t.external_urls?.spotify || null,
  };
}

// ─── 2. ListenBrainz ─────────────────────────────────────────────────────────
async function getListenBrainzTrack() {
  const username = process.env.LISTENBRAINZ_USERNAME;
  if (!username) return null;

  const token = process.env.LISTENBRAINZ_TOKEN;
  const headers = {
    "User-Agent": "TimothyPortfolio/1.0 (https://github.com/timothy-okoduwa)",
    ...(token ? { Authorization: `Token ${token}` } : {}),
  };

  const encodedUser = encodeURIComponent(username);
  const nowPlaying = await fetchJsonSafe(
    `https://api.listenbrainz.org/1/user/${encodedUser}/playing-now`,
    { headers },
  );

  const nowListen = nowPlaying?.payload?.listens?.[0];
  if (nowListen?.track_metadata) {
    const meta = nowListen.track_metadata;
    const title = meta.track_name || "Unknown Track";
    const artist = meta.artist_name || "Unknown Artist";
    const image = await fetchItunesArtwork(title, artist);
    return {
      title,
      artist,
      album: meta.release_name || null,
      image,
      source: "Spotify & YouTube Music",
      isPlaying: true,
      playedAt: new Date().toISOString(),
      url: null,
    };
  }

  const recent = await fetchJsonSafe(
    `https://api.listenbrainz.org/1/user/${encodedUser}/listens?count=1`,
    { headers },
  );
  const recentListen = recent?.payload?.listens?.[0];
  if (!recentListen?.track_metadata) return null;

  const meta = recentListen.track_metadata;
  const title = meta.track_name || "Unknown Track";
  const artist = meta.artist_name || "Unknown Artist";
  const image = await fetchItunesArtwork(title, artist);

  return {
    title,
    artist,
    album: meta.release_name || null,
    image,
    source: "Spotify & YouTube Music",
    isPlaying: false,
    playedAt: recentListen.listened_at
      ? new Date(recentListen.listened_at * 1000).toISOString()
      : new Date().toISOString(),
    url: null,
  };
}

// ─── 3. Direct Push Webhook ──────────────────────────────────────────────────
async function getPushedTrack() {
  let track = memoryPushedTrack;
  if (!track) {
    try {
      const raw = await fs.readFile(PUSH_DATA_FILE, "utf8");
      track = JSON.parse(raw);
      memoryPushedTrack = track;
    } catch {
      return null;
    }
  }
  if (!track?.title) return null;

  const ageMs = track.playedAt
    ? Date.now() - new Date(track.playedAt).getTime()
    : PUSH_STALE_MS + 1;

  return {
    ...track,
    isPlaying: Boolean(track.isPlaying) && ageMs <= PUSH_STALE_MS,
  };
}

function timingSafeEqualSecret(provided, expected) {
  if (!provided || !expected) return false;
  const a = crypto.createHash("sha256").update(provided).digest();
  const b = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

// ─── 4. Last.fm Fallback ─────────────────────────────────────────────────────
async function getLastFmTrack() {
  const apiKey = process.env.LASTFM_API_KEY;
  const username = process.env.LASTFM_USERNAME || "T8m0thy";
  if (!apiKey) return null;

  const url = `https://ws.audioscrobbler.com/2.0/?method=user.getrecenttracks&user=${encodeURIComponent(
    username,
  )}&api_key=${encodeURIComponent(apiKey)}&format=json&limit=1`;

  const data = await fetchJsonSafe(url);
  const tracks = data?.recenttracks?.track;
  if (!tracks || tracks.length === 0) return null;

  const latest = Array.isArray(tracks) ? tracks[0] : tracks;
  const title = latest.name || "Unknown Track";
  const artist = latest.artist?.["#text"] || "Unknown Artist";

  const images = latest.image || [];
  const getImage = (size) => images.find((img) => img.size === size)?.["#text"];
  const imageUrl =
    getImage("extralarge") ||
    getImage("mega") ||
    getImage("large") ||
    getImage("medium") ||
    null;

  let cleanImage =
    imageUrl &&
    imageUrl.trim() !== "" &&
    !imageUrl.includes(LASTFM_STAR_HASH)
      ? imageUrl
      : null;

  if (!cleanImage && title !== "Unknown Track") {
    cleanImage = await fetchItunesArtwork(title, artist);
  }

  return {
    title,
    artist,
    album: latest.album?.["#text"] || null,
    image: cleanImage,
    source: "Spotify & YouTube Music",
    isPlaying: latest["@attr"]?.nowplaying === "true",
    playedAt: new Date().toISOString(),
    url: latest.url || null,
  };
}

export async function GET() {
  try {
    const track =
      (await getSpotifyTrack()) ||
      (await getListenBrainzTrack()) ||
      (await getPushedTrack()) ||
      (await getLastFmTrack());

    return Response.json({ track: track || null });
  } catch (err) {
    console.error("Now playing fetch error:", err);
    return Response.json({ track: null });
  }
}

export async function POST(request) {
  const secret = process.env.NOW_PLAYING_SECRET;
  if (!secret) {
    return Response.json(
      { error: "NOW_PLAYING_SECRET is not configured." },
      { status: 503 },
    );
  }

  const authHeader = request.headers.get("authorization") || "";
  const bearer = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";
  const headerSecret = request.headers.get("x-now-playing-secret") || "";

  if (
    !timingSafeEqualSecret(bearer, secret) &&
    !timingSafeEqualSecret(headerSecret, secret)
  ) {
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const title = typeof body?.title === "string" ? body.title.trim() : "";
  const artist = typeof body?.artist === "string" ? body.artist.trim() : "";

  if (!title || !artist) {
    return Response.json(
      { error: "Both title and artist are required." },
      { status: 400 },
    );
  }

  const album =
    typeof body?.album === "string" && body.album.trim()
      ? body.album.trim()
      : null;
  const source =
    typeof body?.source === "string" && body.source.trim()
      ? body.source.trim()
      : "Spotify & YouTube Music";
  const device =
    typeof body?.device === "string" && body.device.trim()
      ? body.device.trim()
      : null;

  let image =
    typeof body?.image === "string" && body.image.trim()
      ? body.image.trim()
      : null;
  if (!image) {
    image = await fetchItunesArtwork(title, artist);
  }

  const track = {
    title,
    artist,
    album,
    image,
    source,
    device,
    isPlaying: body?.isPlaying !== false,
    playedAt: new Date().toISOString(),
    url: typeof body?.url === "string" ? body.url.trim() || null : null,
  };

  memoryPushedTrack = track;
  try {
    await fs.mkdir(path.dirname(PUSH_DATA_FILE), { recursive: true });
    await fs.writeFile(PUSH_DATA_FILE, JSON.stringify(track, null, 2), "utf8");
  } catch {}

  return Response.json({ track }, { status: 200 });
}
