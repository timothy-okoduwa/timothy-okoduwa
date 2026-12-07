/** @format */

import projectData from "../component/project";
import SiteNav from "../component/SiteNav";
import SiteFooter from "../component/SiteFooter";
import ProjectList from "../component/ProjectList";

export const metadata = {
  title: "Projects",
  description:
    "Projects built by Timothy Okoduwa — games, developer tools, macOS apps, SaaS, and open-source utilities..",
};

export default function ProjectsPage() {
  return (
    <div className="site-shell">
      <SiteNav />

      <main className="site-main">
        <header className="projects-page-header">
          <h1 className="page-title" data-breaker-trigger="true">
            Projects
          </h1>
        </header>

        <ProjectList projects={projectData} />
      </main>

      <SiteFooter />
    </div>
  );
}
