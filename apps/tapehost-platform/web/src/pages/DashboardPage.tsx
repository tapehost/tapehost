import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, Project } from '../api/client';

export function DashboardPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .listProjects()
      .then((r) => setProjects(r.projects))
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load'));
  }, []);

  return (
    <div>
      <h2>Overview</h2>
      <p className="muted">Manage static site projects and deployments.</p>
      {error ? <p className="error">{error}</p> : null}
      <div className="card">
        <h3>Projects</h3>
        {projects.length === 0 ? (
          <p className="muted">
            No projects yet. <Link to="/projects/new">Create one</Link>
          </p>
        ) : (
          <ul>
            {projects.slice(0, 5).map((p) => (
              <li key={p.id}>
                <Link to={`/projects/${p.id}`}>{p.name}</Link> <span className="muted">/{p.slug}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}