import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, Deployment, LogLine } from '../api/client';

const ACTIVE = new Set(['queued', 'building', 'validating', 'publishing', 'verifying']);

export function DeploymentPage() {
  const { deploymentId } = useParams();
  const nav = useNavigate();
  const [deployment, setDeployment] = useState<Deployment | null>(null);
  const [logs, setLogs] = useState<LogLine[]>([]);
  const [error, setError] = useState('');
  const [actionMsg, setActionMsg] = useState('');

  const refresh = () => {
    if (!deploymentId) return;
    Promise.all([api.getDeployment(deploymentId), api.deploymentLogs(deploymentId)])
      .then(([d, l]) => {
        setDeployment(d);
        setLogs(l.logs);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed'));
  };

  useEffect(() => {
    refresh();
    const id = setInterval(() => {
      if (deploymentId) {
        api.getDeployment(deploymentId).then((d) => {
          setDeployment(d);
          if (ACTIVE.has(d.status)) {
            return api.deploymentLogs(deploymentId).then((l) => setLogs(l.logs));
          }
        });
      }
    }, 3000);
    return () => clearInterval(id);
  }, [deploymentId]);

  const canRedeploy = deployment?.status === 'ready' && deployment.verificationStatus === 'verified';

  const onRedeploy = async () => {
    if (!deploymentId) return;
    setError('');
    setActionMsg('');
    try {
      const d = await api.redeploy(deploymentId);
      setActionMsg('Redeploy queued (new container will be created).');
      nav(`/deployments/${d.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Redeploy failed');
    }
  };

  const onRollback = async () => {
    if (!deploymentId) return;
    const ok = confirm(
      'Rollback creates a new deployment and a new on-chain container. It does not delete or reverse past blockchain transactions. Continue?',
    );
    if (!ok) return;
    setError('');
    setActionMsg('');
    try {
      const d = await api.rollback(deploymentId);
      setActionMsg('Rollback queued (new container will be created).');
      nav(`/deployments/${d.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Rollback failed');
    }
  };

  if (!deployment) return <p className="muted">Loading…</p>;

  return (
    <div>
      <p className="muted">
        <Link to={`/projects/${deployment.projectId}`}>← Project</Link>
      </p>
      <h2>Deployment</h2>
      {deployment.isActiveProduction ? <p className="badge ready">Active production</p> : null}
      <div className="card">
        <p>
          Status: <strong>{deployment.status}</strong>
          {deployment.failurePhase ? ` (${deployment.failurePhase})` : ''}
        </p>
        <p className="muted">ID: {deployment.id}</p>
        {deployment.deploymentKind && deployment.deploymentKind !== 'build' ? (
          <p className="muted">Kind: {deployment.deploymentKind}</p>
        ) : null}
        {deployment.parentDeploymentId ? (
          <p className="muted">
            From deployment:{' '}
            <Link to={`/deployments/${deployment.parentDeploymentId}`}>{deployment.parentDeploymentId.slice(0, 8)}…</Link>
          </p>
        ) : null}
        {deployment.networkProfile ? <p className="muted">Network: {deployment.networkProfile}</p> : null}
        {deployment.containerAddress ? (
          <p className="muted">
            Container: <code>{deployment.containerAddress}</code>
          </p>
        ) : null}
        {deployment.verificationStatus ? (
          <p className="muted">Verification: {deployment.verificationStatus}</p>
        ) : null}
        {deployment.frameworkDetected ? (
          <p className="muted">Framework: {deployment.frameworkDetected}</p>
        ) : null}
        {deployment.sourceCommitSha ? (
          <p className="muted">
            Source: GitHub commit <code>{deployment.sourceCommitSha}</code>
          </p>
        ) : (
          deployment.sourceKind === 'upload' && <p className="muted">Source: ZIP upload</p>
        )}
        {deployment.artifactFileCount != null ? (
          <p className="muted">
            Artifact: {deployment.artifactFileCount} files, {deployment.artifactTotalSize} bytes
            {deployment.artifactHash ? ` · ${deployment.artifactHash.slice(0, 12)}…` : ''}
          </p>
        ) : null}
        {deployment.publishedAt ? (
          <p className="muted">Published: {new Date(deployment.publishedAt).toLocaleString()}</p>
        ) : null}
        {deployment.openSiteUrl ? (
          <p>
            <a href={deployment.openSiteUrl} target="_blank" rel="noreferrer">
              Open website
            </a>{' '}
            <span className="muted">(testnet viewer)</span>
          </p>
        ) : null}
        {canRedeploy ? (
          <p style={{ marginTop: '1rem' }}>
            <button type="button" onClick={() => void onRedeploy()}>
              Redeploy this artifact
            </button>{' '}
            <button type="button" className="secondary" onClick={() => void onRollback()}>
              Roll back to this version
            </button>
          </p>
        ) : null}
        {actionMsg ? <p className="muted">{actionMsg}</p> : null}
        {deployment.transactionHashes?.length ? (
          <details>
            <summary className="muted">Transaction hashes ({deployment.transactionHashes.length})</summary>
            <ul>
              {deployment.transactionHashes.map((tx) => (
                <li key={tx}>
                  <code>{tx}</code>
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </div>
      {error ? <p className="error">{error}</p> : null}
      <div className="card">
        <h3>Logs</h3>
        {logs.length === 0 ? (
          <p className="muted">No log lines yet.</p>
        ) : (
          <pre style={{ fontSize: '0.85rem', whiteSpace: 'pre-wrap' }}>
            {logs.map((l) => `${l.timestamp} [${l.level}] ${l.message}\n`)}
          </pre>
        )}
      </div>
    </div>
  );
}