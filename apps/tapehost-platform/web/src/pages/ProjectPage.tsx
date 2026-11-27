import { FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, Deployment, GitHubInstallation, GitHubRepository, Project } from '../api/client';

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

  const [installations, setInstallations] = useState<GitHubInstallation[]>([]);
  const [installationId, setInstallationId] = useState<number | ''>('');
  const [repos, setRepos] = useState<GitHubRepository[]>([]);
  const [repoId, setRepoId] = useState<number | ''>('');
  const [branch, setBranch] = useState('main');
  const [rootDir, setRootDir] = useState('');
  const [ghInstall, setGhInstall] = useState('');
  const [ghBuild, setGhBuild] = useState('');
  const [ghOutput, setGhOutput] = useState('dist');
  const [ghNode, setGhNode] = useState('');
  const [autoDeploy, setAutoDeploy] = useState(true);
  const [ghBusy, setGhBusy] = useState(false);

  const load = () => {
    if (!projectId) return;
    Promise.all([api.getProject(projectId), api.listDeployments(projectId)])
      .then(([p, d]) => {
        setProject(p);
        setDeployments(d.deployments);
        if (p.github) {
          setBranch(p.github.branch || 'main');
          setGhOutput(p.github.outputDirectory || 'dist');
          setRootDir(p.github.rootDirectory || '');
          setGhInstall(p.github.installCommand || '');
          setGhBuild(p.github.buildCommand || '');
          setGhNode(p.github.nodeVersion || '');
          setAutoDeploy(p.github.autoDeploy);
        }
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed'));
  };

  useEffect(load, [projectId]);

  useEffect(() => {
    api.listGitHubInstallations().then((r) => setInstallations(r.installations)).catch(() => {});
  }, []);

  useEffect(() => {
    if (installationId === '') {
      setRepos([]);
      return;
    }
    api
      .listGitHubRepos(installationId)
      .then((r) => setRepos(r.repositories))
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to list repos'));
  }, [installationId]);

  useEffect(() => {
    const r = repos.find((x) => x.id === repoId);
    if (r?.defaultBranch) setBranch(r.defaultBranch);
  }, [repoId, repos]);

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

  const connectGitHub = async () => {
    if (!projectId || installationId === '' || repoId === '') {
      setError('Select installation and repository');
      return;
    }
    const repo = repos.find((r) => r.id === repoId);
    if (!repo) return;
    setGhBusy(true);
    setError('');
    try {
      const p = await api.connectGitHub(projectId, {
        installationId,
        repoOwner: repo.owner,
        repoName: repo.name,
        repoId: repo.id,
        branch,
        rootDirectory: rootDir || undefined,
        installCommand: ghInstall || undefined,
        buildCommand: ghBuild || undefined,
        outputDirectory: ghOutput || undefined,
        nodeVersion: ghNode || undefined,
        autoDeploy,
      });
      setProject(p);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Connect failed');
    } finally {
      setGhBusy(false);
    }
  };

  const deployFromGitHub = async () => {
    if (!projectId || !project?.github) return;
    try {
      const d = await api.createDeployment(projectId, 'public-testnet-1952', 1952, { sourceGitHub: true });
      nav(`/deployments/${d.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    }
  };

  const disconnectGitHub = async () => {
    if (!projectId || !confirm('Disconnect GitHub repository?')) return;
    try {
      const p = await api.disconnectGitHub(projectId);
      setProject(p);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    }
  };

  const startGitHubInstall = async () => {
    try {
      const { url } = await api.githubInstallURL();
      window.location.href = url;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'GitHub App not configured');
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
        <h3>GitHub</h3>
        {project.github ? (
          <>
            <p>
              Connected: <code>
                {project.github.repoOwner}/{project.github.repoName}
              </code>{' '}
              @ <code>{project.github.branch}</code>
            </p>
            {project.github.lastCommitSha ? (
              <p className="muted">Latest commit: {project.github.lastCommitSha.slice(0, 7)}</p>
            ) : null}
            <p className="muted">Auto-deploy: {project.github.autoDeploy ? 'on' : 'off'}</p>
            <button type="button" onClick={() => void deployFromGitHub()}>
              Deploy from GitHub
            </button>{' '}
            <button type="button" className="secondary" onClick={() => void disconnectGitHub()}>
              Disconnect
            </button>
          </>
        ) : (
          <>
            <p className="muted">Connect a repository to use the same build → publish pipeline as ZIP uploads.</p>
            <button type="button" className="secondary" onClick={() => void startGitHubInstall()}>
              Connect GitHub account
            </button>
            {installations.length > 0 ? (
              <div style={{ marginTop: '1rem' }}>
                <label className="muted">
                  Installation{' '}
                  <select
                    value={installationId}
                    onChange={(e) => setInstallationId(e.target.value ? Number(e.target.value) : '')}
                  >
                    <option value="">Select…</option>
                    {installations.map((i) => (
                      <option key={i.installationId} value={i.installationId}>
                        {i.accountLogin} (#{i.installationId})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="muted" style={{ display: 'block', marginTop: '0.5rem' }}>
                  Repository{' '}
                  <select value={repoId} onChange={(e) => setRepoId(e.target.value ? Number(e.target.value) : '')}>
                    <option value="">Select…</option>
                    {repos.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.fullName}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="muted" style={{ display: 'block', marginTop: '0.5rem' }}>
                  Branch <input value={branch} onChange={(e) => setBranch(e.target.value)} />
                </label>
                <label className="muted" style={{ display: 'block', marginTop: '0.5rem' }}>
                  Root directory <input value={rootDir} onChange={(e) => setRootDir(e.target.value)} placeholder="." />
                </label>
                <label className="muted" style={{ display: 'block', marginTop: '0.5rem' }}>
                  Output directory <input value={ghOutput} onChange={(e) => setGhOutput(e.target.value)} />
                </label>
                <label className="muted" style={{ display: 'block', marginTop: '0.5rem' }}>
                  Install command <input value={ghInstall} onChange={(e) => setGhInstall(e.target.value)} placeholder="pnpm install" />
                </label>
                <label className="muted" style={{ display: 'block', marginTop: '0.5rem' }}>
                  Build command <input value={ghBuild} onChange={(e) => setGhBuild(e.target.value)} placeholder="pnpm run build" />
                </label>
                <label className="muted" style={{ display: 'block', marginTop: '0.5rem' }}>
                  Node version <input value={ghNode} onChange={(e) => setGhNode(e.target.value)} placeholder="20" />
                </label>
                <label className="muted" style={{ display: 'block', marginTop: '0.5rem' }}>
                  <input type="checkbox" checked={autoDeploy} onChange={(e) => setAutoDeploy(e.target.checked)} /> Automatic
                  deployments on push
                </label>
                <button type="button" style={{ marginTop: '0.75rem' }} disabled={ghBusy} onClick={() => void connectGitHub()}>
                  Save GitHub connection
                </button>
              </div>
            ) : null}
          </>
        )}
      </div>

      <div className="card">
        <h3>New build (ZIP)</h3>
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
                {project.activeProductionDeploymentId === d.id ? (
                  <span className="badge ready">production</span>
                ) : null}{' '}
                {d.deploymentKind && d.deploymentKind !== 'build' ? (
                  <span className="muted">{d.deploymentKind} · </span>
                ) : null}
                {d.sourceCommitSha ? <span className="muted">{d.sourceCommitSha.slice(0, 7)} · </span> : null}
                {d.containerAddress ? <span className="muted">{d.containerAddress.slice(0, 10)}… · </span> : null}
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