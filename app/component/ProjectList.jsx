/** @format */

const ArrowRightIcon = () => (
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
    <path d="M5 12h14" />
    <path d="m12 5 7 7-7 7" />
  </svg>
);

export default function ProjectList({ projects }) {
  return (
    <div className="projects-grid">
      {projects.map((p) => (
        <a
          key={p.name}
          href={p.link}
          target="_blank"
          rel="noreferrer"
          className="project-row"
        >
          <div className="project-row-header">
            <span className="project-row-name">{p.name}</span>
            <span className="project-row-arrow">
              <ArrowRightIcon />
            </span>
          </div>
          <p className="project-row-desc">{p.description}</p>
        </a>
      ))}
    </div>
  );
}
