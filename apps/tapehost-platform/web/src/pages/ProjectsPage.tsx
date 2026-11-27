import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, Project } from '../api/client';

export function ProjectsPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .listProjects()
      .then((r) => setProjects(r.projects))
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed'));
  }, []);

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2>Projects</h2>
        <Link to="/projects/new" className="btn">
          New project
        </Link>
      </div>
      {error ? <p className="error">{error}</p> : null}
      {projects.map((p) => (
        <div className="card" key={p.id}>
          <Link to={`/projects/${p.id}`}>
            <strong>{p.name}</strong>
          </Link>
          <div className="muted">/{p.slug}</div>
        </div>
      ))}
    </div>
  );
}