import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, Deployment, LogLine } from '../api/client';

const ACTIVE = new Set(['queued', 'building', 'validating', 'publishing', 'verifying']);

export function DeploymentPage() {
  const { deploymentId } = useParams();
  const [deployment, setDeployment] = useState<Deployment | null>(null);
  const [logs, setLogs] = useState<LogLine[]>([]);
  const [error, setError] = useState('');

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

  if (!deployment) return <p className="muted">Loading…</p>;

  return (
    <div>
      <p className="muted">
        <Link to={`/projects/${deployment.projectId}`}>← Project</Link>
      </p>
      <h2>Deployment</h2>
      <div className="card">
        <p>
          Status: <strong>{deployment.status}</strong>
          {deployment.failurePhase ? ` (${deployment.failurePhase})` : ''}
        </p>
        <p className="muted">ID: {deployment.id}</p>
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
        {deployment.artifactFileCount != null ? (
          <p className="muted">
            Artifact: {deployment.artifactFileCount} files, {deployment.artifactTotalSize} bytes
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