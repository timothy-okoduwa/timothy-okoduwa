/** @format */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

const LOCAL_CACHE_KEY = "guestbook-local-entries";

const SignPenIcon = () => (
  <svg
    width="14"
    height="14"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z" />
  </svg>
);

const ExternalArrowIcon = () => (
  <svg
    width="12"
    height="12"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M7 17 17 7" />
    <path d="M7 7h10v10" />
  </svg>
);

function formatDate(iso) {
  try {
    return new Date(iso).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return "";
  }
}

function Avatar({ name, avatarUrl }) {
  const [failed, setFailed] = useState(false);
  const initial = (name || "?").trim().charAt(0).toUpperCase();

  if (!avatarUrl || failed) {
    return (
      <span className="guestbook-avatar" aria-hidden="true">
        {initial}
      </span>
    );
  }

  return (
    <img
      src={avatarUrl}
      alt=""
      width={28}
      height={28}
      className="guestbook-avatar"
      onError={() => setFailed(true)}
    />
  );
}

function SignaturePad({ onChange }) {
  const canvasRef = useRef(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef(null);
  const [hasStroke, setHasStroke] = useState(false);

  const setupCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = "#edece6";
  }, []);

  useEffect(() => {
    setupCanvas();
    window.addEventListener("resize", setupCanvas);
    return () => window.removeEventListener("resize", setupCanvas);
  }, [setupCanvas]);

  const getPoint = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pt = getPoint(e);
    lastPointRef.current = pt;
    const ctx = canvasRef.current.getContext("2d");
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 1.1, 0, Math.PI * 2);
    ctx.fillStyle = "#edece6";
    ctx.fill();
    setHasStroke(true);
  };

  const handlePointerMove = (e) => {
    if (!drawingRef.current || !lastPointRef.current) return;
    const pt = getPoint(e);
    const ctx = canvasRef.current.getContext("2d");
    ctx.beginPath();
    ctx.moveTo(lastPointRef.current.x, lastPointRef.current.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    lastPointRef.current = pt;
  };

  const handlePointerUp = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    lastPointRef.current = null;
    if (canvasRef.current) {
      onChange(canvasRef.current.toDataURL("image/png"));
    }
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
    setHasStroke(false);
    onChange("");
  };

  return (
    <div>
      <div className="guestbook-field-label">
        <span>Signature (optional)</span>
        {hasStroke && (
          <button
            type="button"
            className="guestbook-clear-btn"
            onClick={clearCanvas}
          >
            Clear
          </button>
        )}
      </div>
      <div className="signature-canvas-wrap">
        <div className="signature-baseline" aria-hidden="true" />
        {!hasStroke && (
          <div className="signature-placeholder" aria-hidden="true">
            Draw your signature here
          </div>
        )}
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          style={{
            width: "100%",
            height: "100%",
            display: "block",
            cursor: "crosshair",
          }}
        />
      </div>
    </div>
  );
}

function SignModal({ onClose, onCreated }) {
  const [name, setName] = useState("");
  const [githubUsername, setGithubUsername] = useState("");
  const [message, setMessage] = useState("");
  const [signature, setSignature] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const nameInputRef = useRef(null);

  useEffect(() => {
    nameInputRef.current?.focus();
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim() || !message.trim()) {
      setError("Please fill in both your name and a message.");
      return;
    }

    setSubmitting(true);
    setError("");

    try {
      const res = await fetch("/api/guestbook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          githubUsername: githubUsername.trim(),
          message: message.trim(),
          signature,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Could not save your note.");
        setSubmitting(false);
        return;
      }

      if (!data.persistent && data.entry) {
        try {
          const cached = JSON.parse(
            localStorage.getItem(LOCAL_CACHE_KEY) || "[]",
          );
          localStorage.setItem(
            LOCAL_CACHE_KEY,
            JSON.stringify([data.entry, ...cached].slice(0, 20)),
          );
        } catch {}
      }

      onCreated(data.entry);
      onClose();
    } catch {
      setError("Network error while posting. Please try again.");
      setSubmitting(false);
    }
  };

  return createPortal(
    <div
      className="np-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Sign the guestbook"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="guestbook-modal-card">
        <button
          type="button"
          className="modal-close-btn"
          onClick={onClose}
          aria-label="Close guestbook composer"
        >
          ×
        </button>

        <h2 className="section-heading" style={{ marginBottom: 4 }}>
          Sign the guestbook
        </h2>
        <p style={{ fontSize: 13, color: "var(--color-muted)" }}>
          Leave a short note and optionally draw your signature.
        </p>

        <form className="guestbook-form" onSubmit={handleSubmit}>
          <div>
            <label className="guestbook-field-label" htmlFor="gb-name">
              <span>Name</span>
            </label>
            <input
              ref={nameInputRef}
              id="gb-name"
              type="text"
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your name"
              className="guestbook-input"
              required
            />
          </div>

          <div>
            <label className="guestbook-field-label" htmlFor="gb-github">
              <span>GitHub username (optional)</span>
            </label>
            <input
              id="gb-github"
              type="text"
              maxLength={39}
              value={githubUsername}
              onChange={(e) => setGithubUsername(e.target.value)}
              placeholder="octocat (used for avatar)"
              className="guestbook-input"
            />
          </div>

          <div>
            <label className="guestbook-field-label" htmlFor="gb-message">
              <span>Message</span>
              <span style={{ color: "var(--color-faint)", fontWeight: 400 }}>
                {message.length}/400
              </span>
            </label>
            <textarea
              id="gb-message"
              maxLength={400}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Say hello..."
              className="guestbook-textarea"
              required
            />
          </div>

          <SignaturePad onChange={setSignature} />

          {error && <p className="guestbook-form-error">{error}</p>}

          <button
            type="submit"
            className="guestbook-submit-btn"
            disabled={submitting}
          >
            {submitting ? "Posting..." : "Post note"}
          </button>
        </form>
      </div>
    </div>,
    document.body,
  );
}

export default function GuestbookClient() {
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    let canceled = false;

    async function load() {
      try {
        const res = await fetch("/api/guestbook", { cache: "no-store" });
        const data = await res.json();
        const serverEntries = Array.isArray(data?.entries) ? data.entries : [];

        let localEntries = [];
        try {
          const raw = localStorage.getItem(LOCAL_CACHE_KEY);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) localEntries = parsed;
          }
        } catch {}

        const seen = new Set(serverEntries.map((e) => e.id));
        const merged = [
          ...localEntries.filter((e) => e && e.id && !seen.has(e.id)),
          ...serverEntries,
        ];

        if (!canceled) {
          setEntries(merged);
          setLoading(false);
        }
      } catch {
        if (!canceled) setLoading(false);
      }
    }

    load();
    return () => {
      canceled = true;
    };
  }, []);

  const handleCreated = (entry) => {
    if (!entry) return;
    setEntries((prev) => [entry, ...prev.filter((e) => e.id !== entry.id)]);
  };

  return (
    <>
      <header className="guestbook-header">
        <div>
          <h1 className="page-title" data-breaker-trigger="true">
            Guestbook<span className="text-accent">.</span>
          </h1>
          <p className="guestbook-subtitle">Say hello</p>
        </div>

        <button
          type="button"
          className="guestbook-cta"
          onClick={() => setModalOpen(true)}
        >
          <SignPenIcon />
          <span>Sign the guestbook</span>
          <ExternalArrowIcon />
        </button>
      </header>

      <section aria-label="Guestbook entries">
        <div className="guestbook-list-header">
          <h2 className="section-heading">Notes from visitors</h2>
          <span className="guestbook-sort-label">Newest first</span>
        </div>

        {loading ? (
          <div className="guestbook-grid" aria-busy="true">
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="guestbook-skeleton" />
            ))}
          </div>
        ) : (
          <div className="guestbook-grid">
            {entries.map((entry) => (
              <article key={entry.id} className="guestbook-card">
                <div className="guestbook-card-top">
                  <div className="guestbook-author">
                    <Avatar name={entry.name} avatarUrl={entry.avatarUrl} />
                    <h3 className="guestbook-author-name">{entry.name}</h3>
                  </div>
                  <time
                    className="guestbook-date"
                    dateTime={entry.createdAt}
                  >
                    {formatDate(entry.createdAt)}
                  </time>
                </div>

                <blockquote className="guestbook-quote">
                  {entry.message}
                </blockquote>

                {entry.signature && (
                  <img
                    src={entry.signature}
                    alt={`${entry.name}'s signature`}
                    className="guestbook-signature-img"
                  />
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      {modalOpen && (
        <SignModal
          onClose={() => setModalOpen(false)}
          onCreated={handleCreated}
        />
      )}
    </>
  );
}
