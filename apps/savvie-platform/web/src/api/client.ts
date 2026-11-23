let csrfToken = '';

export function setCsrf(token: string) {
  csrfToken = token;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (!init.body || !(init.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (csrfToken && init.method && init.method !== 'GET') {
    headers.set('X-CSRF-Token', csrfToken);
  }
  const res = await fetch(`/api/v1${path}`, {
    ...init,
    headers,
    credentials: 'include',
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error((body as { error?: string }).error || res.statusText);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export type User = { id: string; email: string; createdAt: string };
export type ProjectGitHub = {
  installationId?: number;
  repoOwner?: string;
  repoName?: string;
  repoId?: number;
  branch?: string;
  rootDirectory: string;
  installCommand?: string;
  buildCommand?: string;
  outputDirectory: string;
  nodeVersion?: string;
  autoDeploy: boolean;
  lastCommitSha?: string;
};

export type Project = {
  id: string;
  name: string;
  slug: string;
  description?: string;
  github?: ProjectGitHub;
  activeProductionDeploymentId?: string;
  createdAt: string;
  updatedAt: string;
};

export type GitHubInstallation = {
  installationId: number;
  accountLogin: string;
  accountType: string;
  suspended: boolean;
};

export type GitHubRepository = {
  id: number;
  name: string;
  fullName: string;
  owner: string;
  defaultBranch: string;
};
export type Deployment = {
  id: string;
  projectId: string;
  status: string;
  failurePhase?: string;
  networkProfile?: string;
  chainId?: number;
  frameworkDetected?: string;
  outputDirectory?: string;
  artifactFileCount?: number;
  artifactTotalSize?: number;
  artifactHash?: string;
  containerAddress?: string;
  verificationStatus?: string;
  publishedAt?: string;
  transactionHashes?: string[];
  openSiteUrl?: string;
  sourceKind?: string;
  sourceCommitSha?: string;
  deploymentKind?: string;
  parentDeploymentId?: string;
  isActiveProduction?: boolean;
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
};
export type LogLine = { id: string; timestamp: string; level: string; message: string };
export type SourceUpload = {
  id: string;
  projectId: string;
  originalName: string;
  sizeBytes: number;
  sha256: string;
};

export const api = {
  me: () => request<{ user: User; session: { csrfToken: string } }>('/auth/me'),
  login: (email: string, password: string) =>
    request<{ user: User; session: { csrfToken: string } }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  register: (email: string, password: string) =>
    request<{ user: User; session: { csrfToken: string } }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  logout: () => request<void>('/auth/logout', { method: 'POST' }),
  listProjects: () => request<{ projects: Project[] }>('/projects'),
  createProject: (name: string, description?: string) =>
    request<Project>('/projects', { method: 'POST', body: JSON.stringify({ name, description }) }),
  getProject: (id: string) => request<Project>(`/projects/${id}`),
  deleteProject: (id: string) => request<void>(`/projects/${id}`, { method: 'DELETE' }),
  uploadSource: (projectId: string, file: File, onProgress?: (pct: number) => void) => {
    const form = new FormData();
    form.append('archive', file);
    return new Promise<SourceUpload>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `/api/v1/projects/${projectId}/uploads`);
      xhr.withCredentials = true;
      if (csrfToken) xhr.setRequestHeader('X-CSRF-Token', csrfToken);
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && onProgress) onProgress(Math.round((100 * e.loaded) / e.total));
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(JSON.parse(xhr.responseText) as SourceUpload);
        } else {
          try {
            const body = JSON.parse(xhr.responseText) as { error?: string };
            reject(new Error(body.error || xhr.statusText));
          } catch {
            reject(new Error(xhr.statusText));
          }
        }
      };
      xhr.onerror = () => reject(new Error('upload failed'));
      xhr.send(form);
    });
  },
  listDeployments: (projectId: string) =>
    request<{ deployments: Deployment[] }>(`/projects/${projectId}/deployments`),
  createDeployment: (
    projectId: string,
    networkProfile: string,
    chainId: number,
    opts?: {
      uploadId?: string;
      sourceGitHub?: boolean;
      commitSha?: string;
      installCommand?: string;
      buildCommand?: string;
      outputDirectory?: string;
      nodeVersion?: string;
    },
  ) =>
    request<Deployment>(`/projects/${projectId}/deployments`, {
      method: 'POST',
      body: JSON.stringify({
        networkProfile,
        chainId,
        uploadId: opts?.uploadId,
        sourceGitHub: opts?.sourceGitHub,
        commitSha: opts?.commitSha,
        installCommand: opts?.installCommand,
        buildCommand: opts?.buildCommand,
        outputDirectory: opts?.outputDirectory,
        nodeVersion: opts?.nodeVersion,
      }),
    }),
  getDeployment: (id: string) => request<Deployment>(`/deployments/${id}`),
  deploymentLogs: (id: string) => request<{ logs: LogLine[] }>(`/deployments/${id}/logs`),
  redeploy: (deploymentId: string) =>
    request<Deployment>(`/deployments/${deploymentId}/redeploy`, { method: 'POST', body: '{}' }),
  rollback: (deploymentId: string) =>
    request<Deployment>(`/deployments/${deploymentId}/rollback`, {
      method: 'POST',
      body: JSON.stringify({ confirm: true }),
    }),
  githubInstallURL: () => request<{ url: string }>('/github/install'),
  listGitHubInstallations: () => request<{ installations: GitHubInstallation[] }>('/github/installations'),
  listGitHubRepos: (installationId: number) =>
    request<{ repositories: GitHubRepository[] }>(`/github/installations/${installationId}/repositories`),
  connectGitHub: (
    projectId: string,
    body: {
      installationId: number;
      repoOwner: string;
      repoName: string;
      repoId: number;
      branch: string;
      rootDirectory?: string;
      installCommand?: string;
      buildCommand?: string;
      outputDirectory?: string;
      nodeVersion?: string;
      autoDeploy: boolean;
    },
  ) =>
    request<Project>(`/projects/${projectId}/github`, { method: 'PUT', body: JSON.stringify(body) }),
  disconnectGitHub: (projectId: string) =>
    request<Project>(`/projects/${projectId}/github`, { method: 'DELETE' }),
};