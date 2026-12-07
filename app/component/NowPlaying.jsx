/** @format */
"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

const LASTFM_DEFAULT_STAR_HASH = "2a96cbd8b46e442fc41c2b86b821562f";

function sanitizeArtwork(url) {
  if (!url || typeof url !== "string") return null;
  if (url.includes(LASTFM_DEFAULT_STAR_HASH)) return null;
  return url;
}

const MusicNoteIcon = ({ size = 14 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M9 18V5l12-2v13" />
    <circle cx="6" cy="18" r="3" />
    <circle cx="18" cy="16" r="3" />
  </svg>
);

const YTMusicIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="10" fill="#FF0000" />
    <circle cx="12" cy="12" r="5.8" fill="none" stroke="white" strokeWidth="1.4" />
    <path d="M10.3 8.9v6.2l5.3-3.1-5.3-3.1Z" fill="white" />
  </svg>
);

const SpotifyIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="10" fill="#1ED760" />
    <path
      d="M7.2 9.3c3.3-1 6.9-.7 9.7 1 .4.2.9.1 1.1-.3.2-.4.1-.9-.3-1.1-3.2-1.9-7.2-2.3-11-1.1-.4.1-.7.6-.5 1 .1.4.6.7 1 .5Zm.4 3.2c2.8-.8 5.4-.5 7.7.9.4.2.8.1 1-.2.2-.4.1-.8-.2-1-2.7-1.6-5.7-2-8.9-1-.4.1-.6.5-.5.9.1.3.5.6.9.4Zm.5 2.9c2-.6 4-.4 5.7.6.3.2.7.1.9-.2.2-.3.1-.7-.2-.9-2-1.2-4.4-1.5-6.8-.8-.3.1-.5.5-.4.8.1.4.4.6.8.5Z"
      fill="#111"
    />
  </svg>
);

const AppleMusicIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
    <defs>
      <linearGradient id="am-grad" x1="5" x2="19" y1="3" y2="21">
        <stop stopColor="#FB5C74" />
        <stop offset="1" stopColor="#FA243C" />
      </linearGradient>
    </defs>
    <circle cx="12" cy="12" r="10" fill="url(#am-grad)" />
    <path
      d="M16.2 6.5v8.3c0 1.2-.9 2-2.2 2-1 0-1.8-.5-1.8-1.4 0-.9.9-1.5 2-1.5.3 0 .5 0 .7.1V8.8l-5.4 1.1v5.8c0 1.2-.9 2-2.2 2-1 0-1.8-.5-1.8-1.4 0-.9.9-1.5 2-1.5.3 0 .5 0 .7.1V8.8l8-1.7Z"
      fill="white"
    />
  </svg>
);

const WaveBars = () => (
  <span className="now-playing-waves" aria-hidden="true">
    <span className="now-playing-bar np-bar-1" />
    <span className="now-playing-bar np-bar-2" />
    <span className="now-playing-bar np-bar-3" />
  </span>
);

function NowPlayingModal({ track, onClose }) {
  const [imgError, setImgError] = useState(false);
  const artwork = sanitizeArtwork(track.image);
  const query = encodeURIComponent(`${track.title} ${track.artist}`);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const platforms = [
    {
      label: "YT Music",
      fullLabel: "YouTube Music",
      href: `https://music.youtube.com/search?q=${query}`,
      icon: <YTMusicIcon />,
    },
    {
      label: "Spotify",
      fullLabel: "Spotify",
      href: `https://open.spotify.com/search/${query}`,
      icon: <SpotifyIcon />,
    },
    {
      label: "Apple Music",
      fullLabel: "Apple Music",
      href: `https://music.apple.com/search?term=${query}`,
      icon: <AppleMusicIcon />,
    },
  ];

  return createPortal(
    <div
      className="np-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={track.title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="np-modal-card">
        <button
          type="button"
          className="modal-close-btn"
          onClick={onClose}
          aria-label="Close now playing"
        >
          ×
        </button>

        <div className="np-artwork-wrap">
          {artwork && !imgError ? (
            <img
              src={artwork}
              alt={`${track.title} cover art`}
              className="np-artwork-img"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
            />
          ) : (
            <span style={{ color: "var(--color-accent)" }}>
              <MusicNoteIcon size={40} />
            </span>
          )}
        </div>

        <div className="np-modal-status-row">
          <span>
            {track.isPlaying ? "I’m currently listening to" : "Last listened to"}
          </span>
          {track.isPlaying && <WaveBars />}
        </div>

        <h2 className="np-modal-title">{track.title}</h2>
        <p className="np-modal-artist">{track.artist}</p>
        {track.album && <p className="np-modal-album">{track.album}</p>}

        <span className="np-device-pill">
          {track.device
            ? `${track.source || "Playing"} · ${track.device}`
            : track.source || "Spotify & YouTube Music"}
        </span>

        <div className="np-platform-links">
          {platforms.map((p) => (
            <a
              key={p.fullLabel}
              href={p.href}
              target="_blank"
              rel="noreferrer"
              className="np-platform-btn"
              title={`Listen on ${p.fullLabel}`}
            >
              {p.icon}
              <span>{p.label}</span>
            </a>
          ))}
        </div>
      </div>
    </div>,
    document.body,
  );
}

export default function NowPlaying() {
  const [track, setTrack] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    let canceled = false;

    async function fetchTrack() {
      try {
        const res = await fetch("/api/now-playing", { cache: "no-store" });
        if (!res.ok) {
          if (!canceled) setLoaded(true);
          return;
        }
        const data = await res.json();
        if (!canceled) {
          if (data?.track) {
            setTrack(data.track);
          }
          setLoaded(true);
        }
      } catch {
        if (!canceled) {
          setLoaded(true);
        }
      }
    }

    fetchTrack();
    const interval = setInterval(fetchTrack, 10000);
    return () => {
      canceled = true;
      clearInterval(interval);
    };
  }, []);

  if (!loaded) {
    return (
      <div className="now-playing-wrap">
        <div className="now-playing-skeleton" aria-hidden="true" />
      </div>
    );
  }

  if (!track) {
    return null;
  }

  const activeTrack = track;

  return (
    <div className="now-playing-wrap">
      <button
        type="button"
        className="now-playing-trigger"
        onClick={() => setIsOpen(true)}
        aria-label={`View track details: ${activeTrack.title} by ${activeTrack.artist}`}
      >
        {activeTrack.isPlaying ? (
          <>
            <WaveBars />
            <span className="now-playing-label">
              I’m currently listening to{" "}
              <span className="now-playing-title">{activeTrack.title}</span>
              {" · "}
              {activeTrack.artist}
            </span>
          </>
        ) : (
          <>
            <span className="now-playing-icon">
              <MusicNoteIcon size={14} />
            </span>
            <span className="now-playing-label">
              <span className="now-playing-title">{activeTrack.title}</span>
              {" · "}
              {activeTrack.artist}
            </span>
          </>
        )}
      </button>

      {isOpen && (
        <NowPlayingModal track={activeTrack} onClose={() => setIsOpen(false)} />
      )}
    </div>
  );
}
