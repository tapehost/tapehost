import { FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, Deployment, Project } from '../api/client';

function statusClass(s: string) {
  if (s === 'ready' || s === 'validating') return 'badge ready';
  if (s === 'failed') return 'badge failed';
  if (s === 'building') return 'badge queued';
  return 'badge queued';
}

export function ProjectPage() {
  const { projectId } = useParams();
  const nav = useNavigate();
  const [project, setProject] = useState<Project | null>(null);
  const [deployments, setDeployments] = useState<Deployment[]>([]);
  const [error, setError] = useState('');
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [uploadId, setUploadId] = useState('');
  const [outputDir, setOutputDir] = useState('dist');
  const [buildCmd, setBuildCmd] = useState('');
  const [installCmd, setInstallCmd] = useState('');

  const load = () => {
    if (!projectId) return;
    Promise.all([api.getProject(projectId), api.listDeployments(projectId)])
      .then(([p, d]) => {
        setProject(p);
        setDeployments(d.deployments);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed'));
  };

  useEffect(load, [projectId]);

  const onFile = async (file: File | null) => {
    if (!projectId || !file) return;
    setError('');
    setUploadPct(0);
    try {
      const u = await api.uploadSource(projectId, file, setUploadPct);
      setUploadId(u.id);
      setUploadPct(null);
    } catch (err) {
      setUploadPct(null);
      setError(err instanceof Error ? err.message : 'Upload failed');
    }
  };

  const startBuild = async (e: FormEvent) => {
    e.preventDefault();
    if (!projectId || !uploadId) {
      setError('Upload a ZIP archive first');
      return;
    }
    try {
      const d = await api.createDeployment(projectId, 'public-testnet-1952', 1952, {
        uploadId,
        outputDirectory: outputDir || undefined,
        buildCommand: buildCmd || undefined,
        installCommand: installCmd || undefined,
      });
      nav(`/deployments/${d.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    }
  };

  const remove = async () => {
    if (!projectId || !confirm('Delete this project?')) return;
    try {
      await api.deleteProject(projectId);
      nav('/projects');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    }
  };

  if (!project) return <p className="muted">Loading…</p>;

  return (
    <div>
      <h2>{project.name}</h2>
      <p className="muted">/{project.slug}</p>
      {error ? <p className="error">{error}</p> : null}
      <div className="card">
        <h3>New build</h3>
        <p className="muted">Upload a ZIP of your static site source, then start an isolated build.</p>
        <input
          type="file"
          accept=".zip,application/zip"
          onChange={(ev) => void onFile(ev.target.files?.[0] ?? null)}
        />
        {uploadPct != null ? <p className="muted">Uploading… {uploadPct}%</p> : null}
        {uploadId ? <p className="muted">Source ready ({uploadId.slice(0, 8)}…)</p> : null}
        <form onSubmit={startBuild} style={{ marginTop: '1rem' }}>
          <label className="muted">
            Output directory{' '}
            <input value={outputDir} onChange={(e) => setOutputDir(e.target.value)} placeholder="dist" />
          </label>
          <label className="muted" style={{ display: 'block', marginTop: '0.5rem' }}>
            Install command (optional){' '}
            <input value={installCmd} onChange={(e) => setInstallCmd(e.target.value)} placeholder="pnpm install" />
          </label>
          <label className="muted" style={{ display: 'block', marginTop: '0.5rem' }}>
            Build command (optional){' '}
            <input value={buildCmd} onChange={(e) => setBuildCmd(e.target.value)} placeholder="pnpm run build" />
          </label>
          <button type="submit" style={{ marginTop: '0.75rem' }}>
            Start build
          </button>
        </form>
      </div>
      <div className="card">
        <h3>Deployments</h3>
        {deployments.length === 0 ? (
          <p className="muted">No deployments yet.</p>
        ) : (
          <ul>
            {deployments.map((d) => (
              <li key={d.id}>
                <Link to={`/deployments/${d.id}`}>
                  <span className={statusClass(d.status)}>{d.status}</span>
                </Link>{' '}
                <span className="muted">{new Date(d.createdAt).toLocaleString()}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <button type="button" className="secondary" onClick={() => void remove()}>
        Delete project
      </button>
    </div>
  );
}