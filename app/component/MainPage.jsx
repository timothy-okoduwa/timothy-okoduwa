/** @format */
"use client";

import Link from "next/link";
import projectData from "./project";
import SiteNav from "./SiteNav";
import SiteFooter from "./SiteFooter";
import ProjectList from "./ProjectList";
import NowPlaying from "./NowPlaying";

const ExternalArrowIcon = () => (
  <svg
    width="12"
    height="12"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M7 17 17 7" />
    <path d="M7 7h10v10" />
  </svg>
);

const SOCIAL_LINKS = [
  { label: "GitHub", href: "https://github.com/timothy-okoduwa" },
  { label: "Email", href: "mailto:timothyokoduwa4@gmail.com" },
  { label: "Twitter", href: "https://x.com/TimothyOkoduwa" },
  {
    label: "LinkedIn",
    href: "https://www.linkedin.com/in/timothy-okoduwa-b4771b293/",
  },
  {
    label: "Instagram",
    href: "https://www.instagram.com/timothy_okoduwa/",
  },
];

export default function MainPage() {
  const featuredProjects = projectData.slice(0, 5);

  return (
    <div className="site-shell">
      <SiteNav />

      <main className="site-main">
        {/* ─── Hero / Intro ─────────────────────────────────────────────── */}
        <header className="intro">
          <h1 className="intro-title" data-breaker-trigger="true">
            Timothy Okoduwa<span className="text-accent">.</span>
          </h1>

          <p className="intro-bio">
            Software engineer. I make things for the web, macOS, and beyond.
            Creator of{" "}
            <a
              href="https://billioo.vercel.app/"
              target="_blank"
              rel="noreferrer"
              className="inline-project-link"
            >
              <span className="logo-box">
                <img src="/billio.svg" alt="" className="inline-icon" />
              </span>
              <span className="inline-project-link-text">Billio</span>
            </a>
            ,{" "}
            <a
              href="https://marklyy.vercel.app/"
              target="_blank"
              rel="noreferrer"
              className="inline-project-link"
            >
              <span className="logo-box">
                <img src="/markly.svg" alt="" className="inline-icon" />
              </span>
              <span className="inline-project-link-text">Markly</span>
            </a>
            ,{" "}
            <a
              href="https://inkkclash.vercel.app/"
              target="_blank"
              rel="noreferrer"
              className="inline-project-link"
            >
              <span className="logo-box">
                <img src="/inkclash.svg" alt="" className="inline-icon" />
              </span>
              <span className="inline-project-link-text">InkClash</span>
            </a>
            ,{" "}
            <a
              href="https://www.usefreedom.top/"
              target="_blank"
              rel="noreferrer"
              className="inline-project-link"
            >
              <span className="logo-box">
                <img src="/freedom.png" alt="" className="inline-icon" />
              </span>
              <span className="inline-project-link-text">Freedom</span>
            </a>
            , and{" "}
            <a
              href="https://usecloak.top/"
              target="_blank"
              rel="noreferrer"
              className="inline-project-link"
            >
              <span className="logo-box">
                <img src="/cloak.png" alt="" className="inline-icon" />
              </span>
              <span className="inline-project-link-text">Cloak</span>
            </a>
            .
          </p>

          <div className="social-links" aria-label="Find me online">
            {SOCIAL_LINKS.map((s) => (
              <a
                key={s.label}
                href={s.href}
                target={s.href.startsWith("mailto:") ? undefined : "_blank"}
                rel={s.href.startsWith("mailto:") ? undefined : "noreferrer"}
                className="social-link"
              >
                <span>{s.label}</span>
                <ExternalArrowIcon />
              </a>
            ))}
          </div>

          <NowPlaying />
        </header>

        {/* ─── Bio / About Section ──────────────────────────────────────── */}
        <section className="about-section">
          <h2 className="section-heading">A little about me</h2>
          <div className="about-copy">
            <p>
              It’s been about 10 years since I first started coding, and 6 of
              those professionally. Whenever an idea pops into my head, I
              usually can’t leave it alone—which is how I end up{" "}
              <Link href="/projects" className="inline-text-link">
                building so many things
              </Link>
              .
            </p>
            <p>
              Off the keyboard, I keep things pretty low-key: listening to{" "}
              <a
                href="https://powfu.store/"
                target="_blank"
                rel="noreferrer"
                className="inline-text-link"
              >
                Powfu
              </a>
              , watching cooking videos on YouTube, and going out with my
              girlfriend. I genuinely just love fixing things.
            </p>
          </div>
        </section>

        {/* ─── Projects Section ─────────────────────────────────────────── */}
        <section className="projects-section">
          <h2 className="section-heading">Projects</h2>
          <ProjectList projects={featuredProjects} />

          <div className="more-projects-wrap">
            <Link href="/projects" className="more-projects-link">
              More projects →
            </Link>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
