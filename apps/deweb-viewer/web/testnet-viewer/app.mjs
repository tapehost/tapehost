// Minimal on-chain site viewer for TapeoutTestnet SiteRegistry (public X Layer 1952).
import { encodeCall, decodeResult } from '../../../../vendor/TapeKit/kernel/src/abi.js';
import { SEL } from '../../../../vendor/TapeKit/kernel/src/selectors.js';
import { toChecksumAddress } from '../../../../vendor/TapeKit/kernel/src/keccak.js';
import { resolvePath } from '../../../../vendor/TapeKit/kernel/src/path.js';
import { collectReferences } from '../../../../vendor/TapeKit/kernel/src/purity.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const short = (a) => (a ? a.slice(0, 6) + '…' + a.slice(-4) : '');
const fmtBytes = (n) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(2)} MB`);
const td = new TextDecoder('utf-8', { fatal: false });

/** @type {{ chainId: number, rpcProxyPath: string, siteRegistry: string, defaultContainer: string, seedPaths: string[], savvieManifestBase?: string }} */
let cfg;
let trustedManifest = null;

async function loadConfig() {
  const r = await fetch('../../config/testnet-viewer.json', { cache: 'no-store' });
  if (!r.ok) throw new Error('missing apps/deweb-viewer/config/testnet-viewer.json (run deploy-testnet + proof-deweb-testnet)');
  cfg = await r.json();
  const ar = await fetch('../../../testnet-contracts/config/addresses.testnet.json', { cache: 'no-store' });
  if (ar.ok) {
    const addrs = await ar.json();
    if (addrs.siteRegistry) cfg.siteRegistry = addrs.siteRegistry;
    if (addrs.defaultContainer) cfg.defaultContainer = addrs.defaultContainer;
  }
}

async function rpcCall(to, sel, types, values, out) {
  const data = encodeCall(sel, types, values);
  const body = {
    jsonrpc: '2.0',
    id: 1,
    method: 'eth_call',
    params: [{ to, data }, 'latest'],
  };
  const res = await fetch(cfg.rpcProxyPath, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  if (json.error) throw new Error(json.error.message || 'eth_call failed');
  if (!json.result || json.result === '0x') throw new Error('empty eth_call result');
  return decodeResult(out, json.result);
}

async function sha256Hex(bytes) {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex) {
  const h = hex.startsWith('0x') ? hex.slice(2) : hex;
  const out = new Uint8Array(h.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(h.slice(i * 2, i * 2 + 2), 16);
  return out;
}

async function fileInfo(container, path) {
  const [size, contentType, sha, chunkCount, stored] = await rpcCall(
    cfg.siteRegistry, SEL.fileInfo, ['address', 'string'], [container, path],
    ['uint', 'string', 'bytes32', 'uint', 'uint'],
  );
  return {
    size: Number(size),
    contentType,
    sha: String(sha).toLowerCase().replace(/^0x/, ''),
    chunkCount: Number(chunkCount),
    stored: Number(stored),
  };
}

async function readFile(container, path) {
  const [raw] = await rpcCall(cfg.siteRegistry, SEL.read, ['address', 'string'], [container, path], ['bytes']);
  return raw instanceof Uint8Array ? raw : hexToBytes(raw);
}

async function fallbackPath(container) {
  try {
    const [p] = await rpcCall(cfg.siteRegistry, SEL.fallbackPath, ['address'], [container], ['string']);
    return p || '';
  } catch {
    return '';
  }
}

async function fetchSavvieManifest(container) {
  const base = cfg.savvieManifestBase;
  if (!base) return null;
  try {
    const url = `${base.replace(/\/$/, '')}/${encodeURIComponent(container)}/manifest`;
    const r = await fetch(url, { cache: 'no-store' });
    if (!r.ok) return null;
    const doc = await r.json();
    if (!doc?.container || doc.container.toLowerCase() !== container.toLowerCase()) {
      throw new Error('Savvie manifest container mismatch');
    }
    if (doc.chainId && Number(doc.chainId) !== Number(cfg.chainId)) {
      throw new Error('Savvie manifest chain mismatch');
    }
    return doc;
  } catch (err) {
    if (err?.message?.includes('mismatch')) throw err;
    return null;
  }
}

async function discoverSeedPaths(container) {
  trustedManifest = await fetchSavvieManifest(container);
  const paths = new Set(cfg.seedPaths || []);
  if (trustedManifest?.files?.length) {
    for (const f of trustedManifest.files) paths.add(f.path);
  }
  const fb = trustedManifest?.fallbackPath || (await fallbackPath(container));
  if (fb) paths.add(fb);
  if (!paths.size) paths.add('index.html');
  const expect = new Map();
  if (trustedManifest?.files) {
    for (const f of trustedManifest.files) expect.set(f.path, String(f.sha256 || '').toLowerCase());
  }
  return { seeds: [...paths], fallback: fb || 'index.html', expectedSHA: expect };
}

let current = null;
let frame = null;

function message(kind, title, html = '') {
  if (frame) { frame.remove(); frame = null; }
  const box = document.createElement('div');
  box.id = 'message';
  box.className = 'message ' + (kind || '');
  box.innerHTML = `<h1>${esc(title)}</h1>${html}`;
  $('stage').replaceChildren(box);
}

function setIdentity(container, files) {
  $('identity').hidden = false;
  $('idName').textContent = toChecksumAddress(container);
  $('idSub').textContent = `SiteRegistry ${short(cfg.siteRegistry)} · ${files.length} file(s)`;
  const ok = files.filter((f) => f.verified).length;
  $('badges').innerHTML = `<li class="ok">${ok} verified on chain</li><li class="warn">testnet harness</li>`;
}

const isHtml = (f) => /html/i.test(f.contentType) || /\.html?$/i.test(f.path);
const isCss = (f) => /css/i.test(f.contentType) || /\.css$/i.test(f.path);
const isJs = (f) => /javascript|ecmascript/i.test(f.contentType) || /\.(m?js)$/i.test(f.path);
const dirOf = (p) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/') + 1) : '');

async function loadOneFile(container, path, expectedSHA) {
  const info = await fileInfo(container, path);
  if (info.chunkCount === 0 && info.stored === 0) {
    throw new Error(`empty on chain: ${path}`);
  }
  const bytes = await readFile(container, path);
  const actual = await sha256Hex(bytes);
  const declared = info.sha.replace(/^0x/, '').toLowerCase();
  let verified = declared.length === 64 && declared === actual;
  const want = expectedSHA?.get(path);
  if (want && want.length === 64 && want !== actual) verified = false;
  if (want && want.length === 64 && want === actual && declared.length === 64) {
    verified = declared === actual;
  }
  return {
    path,
    bytes,
    size: bytes.length,
    contentType: info.contentType || 'application/octet-stream',
    sha256: actual,
    verified,
    status: verified ? 'ok' : 'incomplete',
  };
}

function refsFromFile(f) {
  if (isHtml(f)) return collectReferences(td.decode(f.bytes), 'html', dirOf(f.path));
  if (isCss(f)) return collectReferences(td.decode(f.bytes), 'css', dirOf(f.path));
  return [];
}

/** Load seed HTML/CSS then crawl script/link/url refs (Vite /assets/*.js etc.). */
async function loadSite(container) {
  const seed = await discoverSeedPaths(container);
  const files = new Map();
  const pathSet = new Set();
  const progress = (msg) => {
    message('', 'Reading from chain…', `<p>${esc(container)}</p><p class="hint">${esc(msg)}</p>`);
  };

  const ensure = async (path) => {
    if (files.has(path)) return files.get(path);
    progress(`loading ${path}`);
    try {
      const f = await loadOneFile(container, path, seed.expectedSHA);
      files.set(path, f);
      pathSet.add(path);
      return f;
    } catch {
      return null;
    }
  };

  for (const p of seed.seeds) {
    await ensure(p);
  }

  // Crawl HTML/CSS references; always prefetch every .js/.mjs we discover (import maps need them up front).
  let frontier = [...files.values()].flatMap(refsFromFile);
  for (let depth = 0; depth < 6 && frontier.length; depth++) {
    const next = [];
    for (const p of frontier) {
      if (files.has(p)) continue;
      const f = await ensure(p);
      if (f) next.push(...refsFromFile(f));
    }
    frontier = next;
  }

  // If any JS file is listed only via absolute /assets paths and crawl missed it, try common Vite names from HTML.
  for (const f of [...files.values()].filter(isHtml)) {
    const html = td.decode(f.bytes);
    for (const m of html.matchAll(/(?:src|href)=["']([^"']+\.(?:m?js|css))["']/gi)) {
      const raw = m[1];
      const cleaned = raw.replace(/^\.\//, '').replace(/^\//, '');
      if (cleaned && !files.has(cleaned)) await ensure(cleaned);
    }
  }

  return {
    container,
    manifest: {
      paths: [...pathSet],
      pathSet,
      fallback: seed.fallback,
      expectedSHA: seed.expectedSHA,
    },
    files,
  };
}

async function fetchOnDemand(site, path) {
  if (site.files.has(path)) return site.files.get(path);
  try {
    const f = await loadOneFile(site.container, path, site.manifest.expectedSHA);
    site.files.set(path, f);
    site.manifest.pathSet.add(path);
    site.manifest.paths = [...site.manifest.pathSet];
    setIdentity(site.container, [...site.files.values()]);
    return f;
  } catch {
    return null;
  }
}

function renderFrame(entryPath) {
  if (!current) return;
  const { site } = current;
  const entry = resolvePath(entryPath || '', site.manifest.pathSet, site.manifest.fallback);
  const file = entry && site.files.get(entry);
  if (!file) return message('bad', '404', `<p>${esc(entryPath)}</p>`);
  if (!isHtml(file)) {
    return message('', entry, `<p>${esc(file.contentType)} · ${fmtBytes(file.size)}</p>`);
  }
  const missingJs = [...site.files.values()].filter(isJs).length === 0
    && /<script[^>]+src=/i.test(td.decode(file.bytes));
  if (missingJs) {
    return message(
      'bad',
      'Assets missing on chain',
      `<p>HTML references JS/CSS that were not fully published (deploy may have failed mid-upload). Redeploy after funding the publisher wallet.</p>`,
    );
  }
  frame = document.createElement('iframe');
  frame.setAttribute('sandbox', 'allow-scripts');
  frame.setAttribute('referrerpolicy', 'no-referrer');
  frame.src = '../local-viewer/frame.html';
  $('stage').replaceChildren(frame);
  const target = frame;
  const onMsg = async (ev) => {
    if (!target.isConnected) {
      removeEventListener('message', onMsg);
      return;
    }
    if (ev.source !== target.contentWindow || !ev.data?.type) return;
    const m = ev.data;
    if (m.type === 'hp-ready') {
      const payload = [...site.files.values()]
        .filter((f) => f.status === 'ok' || f.status === 'incomplete')
        .map((f) => ({ path: f.path, type: f.contentType, bytes: f.bytes.slice().buffer }));
      target.contentWindow.postMessage({
        type: 'hp-render',
        files: payload,
        entry,
        known: [...site.manifest.pathSet],
      }, '*', payload.map((f) => f.bytes));
    } else if (m.type === 'hp-need' && typeof m.path === 'string') {
      let f = site.files.get(m.path);
      if (!f) f = await fetchOnDemand(site, m.path);
      if (!target.isConnected) return;
      if (f) {
        const bytes = f.bytes.slice().buffer;
        target.contentWindow.postMessage({
          type: 'hp-file', id: m.id, path: m.path, ok: true, bytes, contentType: f.contentType,
        }, '*', [bytes]);
      } else {
        target.contentWindow.postMessage({ type: 'hp-file', id: m.id, path: m.path, ok: false }, '*');
      }
    } else if (m.type === 'hp-nav' && typeof m.path === 'string') {
      renderFrame(m.path);
    }
  };
  addEventListener('message', onMsg);
}

async function open(input) {
  input = input.trim();
  if (!/^0x[a-fA-F0-9]{40}$/.test(input)) return message('bad', 'Invalid container', `<p>Enter a 0x… container address.</p>`);
  message('', 'Reading from chain…', `<p>${esc(input)}</p>`);
  try {
    const site = await loadSite(input);
    if (!site.files.size) {
      return message('bad', 'No files', `<p>No published paths found for this container.</p>`);
    }
    current = { site };
    setIdentity(input, [...site.files.values()]);
    $('addr').value = input;
    history.replaceState(null, '', '#' + input);
    const entry = site.manifest.fallback || [...site.files.keys()][0];
    renderFrame(entry);
  } catch (e) {
    message('bad', 'Read failed', `<p>${esc(e.message)}</p>`);
  }
}

$('go').addEventListener('submit', (e) => {
  e.preventDefault();
  const v = $('addr').value.trim();
  if (v) open(v);
});

try {
  await loadConfig();
  cfg.rpcProxyPath = cfg.rpcProxyPath || '/testnet-rpc';
  $('net').textContent = `chain ${cfg.chainId} · registry ${short(cfg.siteRegistry)}`;
  const initial = decodeURIComponent(location.hash.replace(/^#/, '')) || new URLSearchParams(location.search).get('container') || cfg.defaultContainer;
  if (initial) {
    $('addr').placeholder = short(cfg.defaultContainer) + ' (default)';
    open(initial);
  }
} catch (e) {
  message('bad', 'Viewer setup failed', `<p>${esc(e.message)}</p>`);
}