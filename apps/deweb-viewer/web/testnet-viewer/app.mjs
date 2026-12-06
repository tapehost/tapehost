// X Layer testnet viewer — TapeKit kernel resolution + SiteRegistry file serving.
import {
  createKernel,
  createRpc,
  createMemoryCache,
  parseInput,
  collectReferences,
  resolvePath,
  scanHtml,
  scanCss,
  statusText,
  setLocale,
  InputError,
  toChecksumAddress,
} from '../../../../vendor/TapeKit/kernel/src/index.js';
import {
  buildXLayerTestnet1952Network,
  domainBindingConfigured,
  XLAYER_TESTNET_NETWORK_KEY,
} from '../../config/build-xlayer-testnet-network.mjs';
import {
  buildXLayerMainnet196Network,
  XLAYER_MAINNET_NETWORK_KEY,
} from '../../config/build-xlayer-mainnet-network.mjs';

setLocale('en');

const TESTNET_VIEWER_CFG_URL = '/apps/deweb-viewer/config/testnet-viewer.json';
const MAINNET_VIEWER_CFG_URL = '/apps/deweb-viewer/config/mainnet-viewer.json';
const TESTNET_ADDR_URL = '/apps/testnet-contracts/config/addresses.testnet.json';
const TESTNET_VIEWER_PREFIX = '/testnet';
const FRAME_HTML = '/apps/deweb-viewer/web/local-viewer/frame.html';
const MAINNET_VIEWER_HOME = '/mainnet';

function networkDisplayLabel(mode) {
  return mode === 'testnet' ? 'X Layer Testnet' : 'X Layer Mainnet';
}

function viewerHomePath(mode = viewerNetworkMode()) {
  return mode === 'testnet' ? TESTNET_VIEWER_PREFIX : MAINNET_VIEWER_HOME;
}

let netSwitchOpen = false;

function setNetSwitchOpen(open) {
  netSwitchOpen = open;
  const btn = $('netSwitchBtn');
  const menu = $('netSwitchMenu');
  btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  menu.hidden = !open;
}

function syncNetSwitchUi() {
  const mode = viewerNetworkMode();
  const label = networkDisplayLabel(mode);
  $('netSwitchLabel').textContent = label;
  $('netSwitchBtn').setAttribute('aria-label', `Network: ${label}`);
  for (const el of document.querySelectorAll('.net-switch-option')) {
    const active = el.dataset.network === mode;
    el.setAttribute('aria-selected', active ? 'true' : 'false');
  }
}

function urlForViewerNetwork(mode) {
  const tape = tapeFromLocation();
  if (tape) {
    const parts = splitTapeTarget(tape);
    if (parts) {
      const tail =
        parts.kind === 'name'
          ? parts.base + (parts.path ? `/${parts.path}` : '')
          : parts.base + (parts.path ? `/${parts.path}` : '');
      const path = mode === 'testnet' ? `${TESTNET_VIEWER_PREFIX}/${tail}` : `/${tail}`;
      return `${path}${location.search}`;
    }
  }
  return `${viewerHomePath(mode)}${location.search}`;
}

function switchViewerNetwork(mode) {
  if (mode !== 'testnet' && mode !== 'mainnet') return;
  setNetSwitchOpen(false);
  if (mode === viewerNetworkMode()) return;
  location.assign(urlForViewerNetwork(mode));
}

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const short = (a) => (a ? a.slice(0, 6) + '…' + a.slice(-4) : '');
const cs = (a) => { try { return toChecksumAddress(a); } catch { return a || ''; } };
const fmtBytes = (n) =>
	n < 1024
		? `${n} B`
		: n < 1048576
			? `${(n / 1024).toFixed(1)} KB`
			: `${(n / 1048576).toFixed(2)} MB`;
const fmtDate = (sec) =>
  new Date(Number(sec) * 1000).toLocaleDateString('en-GB', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });

/** @type {{ chainId: number, rpcProxyPath: string, defaultContainer?: string, networkKey: string }} */
let cfg;
let kernel;
let current = null;
let runtimeBlocked = [];
let detailsOpen = false;
let openSeq = 0;
let frame = null;
/** @type {string[]} */
let visitUrls = [];
let visitAt = 0;

function currentHistoryUrl() {
  return `${location.pathname}${location.search}`;
}

function syncNavButtons() {
  $('backBtn').disabled = visitAt <= 0;
  $('forwardBtn').disabled = visitAt >= visitUrls.length - 1;
}

function recordHistory(url, mode) {
  if (mode === 'replace') {
    visitUrls = [url];
    visitAt = 0;
  } else if (mode === 'push') {
    visitUrls = visitUrls.slice(0, visitAt + 1);
    visitUrls.push(url);
    visitAt = visitUrls.length - 1;
  }
  syncNavButtons();
}

function commitHistory(url, mode) {
  if (mode === 'push') history.pushState(null, '', url);
  else if (mode === 'replace') history.replaceState(null, '', url);
  recordHistory(url, mode);
}

function syncHistoryCursorFromUrl() {
  const url = currentHistoryUrl();
  const idx = visitUrls.lastIndexOf(url);
  if (idx >= 0) visitAt = idx;
  syncNavButtons();
}

function applyHarnessSearchOverrides(addrs) {
  const sp = new URLSearchParams(location.search);
  for (const [param, key] of [
    ['factory', 'factory'],
    ['opener', 'opener'],
    ['siteRegistry', 'siteRegistry'],
    ['domainBinding', 'domainBinding'],
  ]) {
    const v = sp.get(param)?.trim();
    if (v && /^0x[0-9a-fA-F]{40}$/.test(v)) addrs[key] = v;
  }
  return addrs;
}

function viewerNetworkMode() {
  const path = location.pathname;
  return path === TESTNET_VIEWER_PREFIX || path.startsWith(`${TESTNET_VIEWER_PREFIX}/`)
    ? 'testnet'
    : 'mainnet';
}

function viewerPathPrefix() {
  return viewerNetworkMode() === 'testnet' ? TESTNET_VIEWER_PREFIX : '';
}

function stripViewerPathPrefix(path) {
  if (path === TESTNET_VIEWER_PREFIX) return '/';
  if (path.startsWith(`${TESTNET_VIEWER_PREFIX}/`)) {
    return path.slice(TESTNET_VIEWER_PREFIX.length);
  }
  return path;
}

async function loadConfig() {
  const mode = viewerNetworkMode();
  const cfgUrl = mode === 'testnet' ? TESTNET_VIEWER_CFG_URL : MAINNET_VIEWER_CFG_URL;
  const r = await fetch(cfgUrl, { cache: 'no-store' });
  if (!r.ok) throw new Error(`missing ${cfgUrl}`);
  cfg = await r.json();
  cfg.viewerMode = mode;

  const addrUrl =
    mode === 'testnet'
      ? TESTNET_ADDR_URL
      : cfg.addressesConfigPath || '/config/addresses.mainnet-fork.json';
  const ar = await fetch(addrUrl, { cache: 'no-store' });
  let addrs = {};
  if (ar.ok) addrs = await ar.json();
  const jsonSiteRegistry = String(addrs.siteRegistry || '').toLowerCase();
  addrs = applyHarnessSearchOverrides({ ...addrs });
  if (!addrs.factory || !addrs.opener) {
    throw new Error(
      mode === 'testnet'
        ? 'addresses.testnet.json missing TapeKit stack (run deploy-testnet)'
        : `${addrUrl} missing TapeKit stack (mainnet pins)`,
    );
  }
  const sp = new URLSearchParams(location.search);
  const qReg = sp.get('siteRegistry')?.trim().toLowerCase();
  if (
    mode === 'testnet' &&
    qReg &&
    jsonSiteRegistry &&
    qReg !== jsonSiteRegistry &&
    !sp.get('factory')?.trim()
  ) {
    throw new Error(
      'This site used a different testnet harness than addresses.testnet.json. Open by container address, redeploy the site, or add factory=…&siteRegistry=… query params from the deployment record.',
    );
  }
  const proxyPath = cfg.rpcProxyPath || (mode === 'testnet' ? '/testnet-rpc' : '/mainnet-rpc');
  const rpcProxyUrl = proxyPath.startsWith('http') ? proxyPath : new URL(proxyPath, location.origin).href;
  if (addrs.siteRegistry) cfg.siteRegistry = addrs.siteRegistry;
  if (addrs.defaultContainer) cfg.defaultContainer = addrs.defaultContainer;
  cfg.networkKey = mode === 'testnet' ? XLAYER_TESTNET_NETWORK_KEY : XLAYER_MAINNET_NETWORK_KEY;
  cfg.rpcProxyUrl = rpcProxyUrl;

  const net =
    mode === 'testnet'
      ? buildXLayerTestnet1952Network({
          factory: addrs.factory,
          opener: addrs.opener,
          siteRegistry: addrs.siteRegistry || cfg.siteRegistry,
          domainBinding: addrs.domainBinding,
          rpcProxyUrl,
        })
      : buildXLayerMainnet196Network({
          factory: addrs.factory,
          opener: addrs.opener,
          siteRegistry: addrs.siteRegistry || cfg.siteRegistry,
          domainBinding: addrs.domainBinding,
          rpcProxyUrl,
        });
  cfg.domainBindingConfigured = domainBindingConfigured(net);

  // IndexedDB open can hang in some embedded/automation contexts; memory is enough for testnet viewer.
  const cache = createMemoryCache({ maxBytes: 32 * 1024 * 1024 });

  const rpc = createRpc({
    urls: [rpcProxyUrl],
    quorum: 1,
    strictQuorum: 1,
    operators: { [rpcProxyUrl]: 'tapehost-testnet-proxy' },
    // Public X Layer testnet RPC rejects batched eth_call when combined gas > 50M (typical Vite JS/CSS reads).
    maxBatch: 1,
    pin: 'latest',
    timeoutMs: 60_000,
    retries: 4,
    hedgeMs: 0,
    shuffle: false,
  });

  // X Layer public testnet RPC caps eth_call gas at 50M; dense chunk trees need smaller readRange steps.
  const readRangeBytes = cfg.readRangeBytes ?? 16_384;

  kernel = createKernel({
    network: net,
    rpc,
    cache,
    skipImplCheck: true,
    resolveTtlMs: 30_000,
    rangeBytes: readRangeBytes,
    locale: 'en',
  });
}

function clearFrame() {
  if (frame) {
    frame.remove();
    frame = null;
  }
}

function message(kind, title, html = '', actions = []) {
  clearFrame();
  const box = document.createElement('div');
  box.id = 'message';
  box.className = 'message ' + (kind || '');
  box.innerHTML = `<h1>${esc(title)}</h1>${html}`;
  if (actions.length) {
    const row = document.createElement('div');
    row.className = 'actions';
    for (const [label, fn] of actions) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.addEventListener('click', fn);
      row.append(b);
    }
    box.append(row);
  }
  $('stage').replaceChildren(box);
  return box;
}

const DOT_LOADER_HTML =
  '<span class="dot-loader" role="status" aria-label="Loading"><span></span><span></span><span></span></span>';

const STAGE_LOADER_HTML =
  '<div class="stage-loader" role="status" aria-label="Loading"></div>';

function showResolving(tapeInput) {
  return message(
    'resolve',
    'Resolving…',
    `<p class="load-inline"><span class="load-target">${esc(tapeInput)}</span>${DOT_LOADER_HTML}</p>`,
  );
}

function showReadingFromChain() {
  return message(
    'load',
    'Reading files from chain…',
    `<p class="load-status">Preparing…</p>${STAGE_LOADER_HTML}`,
  );
}

const isHtml = (f) => /html/i.test(f.contentType) || /\.html?$/i.test(f.path);
const isCss = (f) => /css/i.test(f.contentType) || /\.css$/i.test(f.path);
const isJs = (f) => /javascript|ecmascript/i.test(f.contentType) || /\.(m?js)$/i.test(f.path);

function setDetailsOpen(open) {
  detailsOpen = open;
  const panel = $('identity');
  if (open) panel.removeAttribute('hidden');
  else panel.setAttribute('hidden', '');
  $('detailsBtn').setAttribute('aria-expanded', open ? 'true' : 'false');
  const backdrop = $('identityBackdrop');
  if (backdrop) {
    const sheet = window.matchMedia('(max-width: 720px)').matches;
    const showBackdrop = open && sheet;
    backdrop.hidden = !showBackdrop;
    backdrop.setAttribute('aria-hidden', showBackdrop ? 'false' : 'true');
  }
  document.body.classList.toggle(
    'details-open',
    open && window.matchMedia('(max-width: 720px)').matches,
  );
}

function syncChromeHeight() {
  const chrome = document.querySelector('.chrome');
  if (!chrome) return;
  const h = chrome.getBoundingClientRect().height;
  document.documentElement.style.setProperty('--chrome-h', `${Math.ceil(h)}px`);
}

function toggleDetails() {
  if (!current) return;
  setDetailsOpen(!detailsOpen);
}

function scanFile(f) {
  const td = new TextDecoder('utf-8', { fatal: false });
  if (isHtml(f)) return scanHtml(td.decode(f.bytes)).map((e) => e.url);
  if (isCss(f)) return scanCss(td.decode(f.bytes)).map((e) => e.url);
  return [];
}

function admit(f) {
  if (!current || !f || !(f.status === 'ok' || f.status === 'no-hash')) return [];
  if (!current.external.has(f.path)) {
    const ext = scanFile(f);
    if (ext.length) current.external.set(f.path, ext);
  }
  const td = new TextDecoder('utf-8', { fatal: false });
  const dir = f.path.includes('/') ? f.path.slice(0, f.path.lastIndexOf('/') + 1) : '';
  return isHtml(f)
    ? collectReferences(td.decode(f.bytes), 'html', dir)
    : isCss(f)
      ? collectReferences(td.decode(f.bytes), 'css', dir)
      : [];
}

function setIdentity(res, extra = {}) {
  $('detailsBtn').disabled = false;
  const display = res.name || res.input || cs(res.container);
  $('idName').textContent = display;
  $('idTitle').textContent = extra.title ? ` — ${extra.title}` : '';
  $('idSub').textContent = res.name
    ? `processor #${res.cpu}${res.cpuName ? ` (${res.cpuName})` : ''}, circuit #${res.tokenId} · Container ${short(cs(res.container))}${res.holder ? ` · Holder ${short(cs(res.holder))}` : ''}`
    : `container ${short(cs(res.container))}${res.holder ? ` · Holder ${short(cs(res.holder))}` : ''}`;

  const badges = [];
  const add = (cls, text) => badges.push(`<li class="${cls}">${esc(text)}</li>`);
  if (res.status === 'ok') {
    const via = res.paidVia === 'container' ? ' (container paid)' : '';
    const until = res.paidUntil ? ` · until ${fmtDate(res.paidUntil)}` : '';
    add('ok', `Live${via}${until}`);
  } else if (res.status === 'unpaid') {
    add('warn', 'Not paid / not bound');
  } else if (res.status) {
    add('bad', statusText(res.status) || res.status);
  }

  const site = current?.site;
  if (site) {
    const files = [...site.files.values()];
    const bad = files.filter((f) => f.status === 'incomplete' || f.status === 'too-large').length;
    const noHash = files.filter((f) => f.status === 'no-hash').length;
    const total = site.manifest.paths.length;
    if (bad) add('bad', `${bad} file(s) do not match chain`);
    else if (noHash) add('warn', `${noHash} file(s) without declared hash`);
    else if (files.length < total) add('ok', `${files.length} / ${total} files read, all match chain`);
    else add('ok', `all ${files.length} file(s) match chain`);
    const fromCache = files.filter((f) => f.fromCache).length;
    if (fromCache) add('', `${fromCache} from local cache`);
    const ext =
      [...(current.external?.values() ?? [])].reduce((s, a) => s + a.length, 0) + runtimeBlocked.length;
    add(ext ? 'warn' : 'ok', ext ? `${ext} off-chain reference(s)` : '100% on-chain');
  }

  add('', cfg.viewerMode === 'mainnet' ? 'X Layer mainnet' : 'Tapehost testnet');
  $('badges').innerHTML = badges.join('');

  const rows = [];
  const row = (k, v) => rows.push(`<dt>${esc(k)}</dt><dd>${v}</dd>`);
  if (res.name) row('URL', esc(res.url || `tape://${res.name}${res.path ? '/' + res.path : ''}`));
  if (res.circuits) row('Processor contract', esc(cs(res.circuits)));
  if (res.container) row('Container', esc(cs(res.container)));
  if (res.holder) row('Holder', esc(cs(res.holder)));
  if (res.block != null) row('Block read', `#${BigInt(res.block).toString()}`);
  if (res.stores?.stores) {
    row(
      'Store implementations',
      res.stores.stores
        .map(
          (s) =>
            `${esc(short(s.address))} → ${esc(short(s.impl || '?'))} ${s.ok ? '✓ pinned' : '✗ not pinned'}`,
        )
        .join('<br>'),
    );
  }
  if (site) {
    const list = [...site.files.values()].map(
      (f) =>
        `<li>${esc(f.path)} · ${fmtBytes(f.size)} · ${f.verified ? 'sha256 ✓' : 'unverified'}${f.fromCache ? ' · cache' : ''} <span title="${esc(f.sha256 || '')}">${esc((f.sha256 || '').slice(0, 12))}…</span></li>`,
    );
    row('Files', `<ul>${list.join('')}</ul>`);
    const extList = [
      ...[...(current.external?.entries() ?? [])].flatMap(([p, urls]) => urls.map((u) => `${p}: ${u}`)),
      ...runtimeBlocked.map((u) => `off-chain code blocked: ${u}`),
    ];
    if (extList.length) row('Off-chain references', `<ul>${extList.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`);
  }
  $('idDetails').innerHTML = rows.join('');
  document.title = `${display}${extra.title ? ` — ${extra.title}` : ''} · tape://`;
  if (detailsOpen) setDetailsOpen(true);
}

function showWelcome() {
  openSeq++;
  current = null;
  $('detailsBtn').disabled = true;
  setDetailsOpen(false);
  document.title = 'Tapehost · DeWEB preview';
  message(
    'welcome',
    'DeWEB preview',
  `<p class="lede">Open TapeKit sites stored on-chain — enter a Tape name or container in the bar above.</p><p class="hint">${networkDisplayLabel(cfg.viewerMode)} · content verified before render</p>`,
  );
}

async function loadEntry(site, entryPath, onProgress) {
  const entry = await site.get(entryPath);
  if (!entry) return null;
  const scripts = site.manifest.paths.filter((p) => /\.(m?js)$/i.test(p) && !site.files.has(p));
  if (scripts.length) await site.prefetch(scripts, onProgress);
  for (const p of scripts) {
    const f = site.files.get(p);
    if (f) admit(f);
  }
  const ensure = async (path) => {
    if (site.files.has(path)) return site.files.get(path);
    const f = await site.get(path);
    if (f) site.files.set(f.path, f);
    return f;
  };
  let frontier = admit(entry);
  const seen = new Set([entry.path]);
  for (let depth = 0; depth < 6 && frontier.length; depth++) {
    const todo = frontier.filter((p) => !seen.has(p));
    todo.forEach((p) => seen.add(p));
    if (!todo.length) break;
    await site.prefetch(todo, onProgress);
    frontier = todo.flatMap((p) => {
      const f = site.files.get(p);
      return f ? admit(f) : [];
    });
  }
  for (const f of [...site.files.values()].filter(isHtml)) {
    const html = new TextDecoder().decode(f.bytes);
    for (const m of html.matchAll(/(?:src|href)=["']([^"']+\.(?:m?js|css))["']/gi)) {
      const cleaned = m[1].replace(/^\.\//, '').replace(/^\//, '');
      if (cleaned) {
        const got = await ensure(cleaned);
        if (got) admit(got);
      }
    }
  }
  return entry;
}

const TAPE_PATH_RE = /^\/(?:testnet\/)?[0-9]+(?:\.[0-9]+)+\.tape(?:\/|$)/i;
const CONTAINER_PATH_RE = /^\/(?:testnet\/)?0x[0-9a-fA-F]{40}(?:\/|$)/;

function pathTapeUrlMode() {
  return TAPE_PATH_RE.test(location.pathname) || CONTAINER_PATH_RE.test(location.pathname);
}

function fromPathname() {
  const path = stripViewerPathPrefix(location.pathname);
  const tape = path.match(/^\/([0-9]+(?:\.[0-9]+)+\.tape)(?:\/(.*))?$/i);
  if (tape) return tape[2] ? `${tape[1]}/${tape[2]}` : tape[1];
  const cont = path.match(/^\/(0x[0-9a-fA-F]{40})(?:\/(.*))?$/i);
  if (cont) return cont[2] ? `${cont[1]}/${cont[2]}` : cont[1];
  return null;
}

/** @returns {{ kind: 'name' | 'container', base: string, path: string } | null} */
function splitTapeTarget(target) {
  const tape = target.match(/^([0-9]+(?:\.[0-9]+)+\.tape)(?:\/(.*))?$/i);
  if (tape) return { kind: 'name', base: tape[1], path: tape[2] || '' };
  const cont = target.match(/^(0x[0-9a-fA-F]{40})(?:\/(.*))?$/i);
  if (cont) return { kind: 'container', base: cont[1], path: cont[2] || '' };
  return null;
}

function sameOpenSite(res, parts) {
  if (!res || !parts) return false;
  if (parts.kind === 'name' && res.name && res.name === parts.base) return true;
  if (parts.kind === 'container' && res.container && res.container.toLowerCase() === parts.base.toLowerCase()) {
    return true;
  }
  return false;
}

function hashFor(res, path) {
  if (res.name) return '#/' + res.name + (path ? '/' + path : '');
  return '#' + res.container;
}

function browserUrlFor(res, subPath) {
  const q = location.search;
  const prefix = viewerPathPrefix();
  if (res.name) {
    const sub = subPath ? `/${subPath}` : '';
    return `${prefix}/${res.name}${sub}${q}`;
  }
  return `${prefix}/${res.container}${q}`;
}

function canDisplayAfterResolve(res, parsed) {
  if (res.status === 'ok') return true;
  if (parsed.kind === 'container' && res.opened && res.status === 'unpaid') {
    return true;
  }
  return false;
}

function unpaidMessage(res) {
  if (!cfg.domainBindingConfigured) {
    return message(
      'warn',
      'Tape URL not available',
      `<p>DomainBinding is not configured on this testnet harness (legacy stack). Open by container address, or redeploy with <code>deploy-testnet</code>.</p><p class="hint">Container ${esc(cs(res.container))}</p>`,
    );
  }
  return message(
    'warn',
    'Tape name not live',
    `<p><strong>${esc(res.name)}</strong> is not paid or not bound to container ${esc(cs(res.container))}.</p>
     <p class="hint">Binding is checked on-chain via DomainBinding — not inferred from the URL alone.</p>`,
  );
}

function goHome() {
  const homePath = viewerHomePath();
  const onShell = location.pathname === homePath && !tapeFromLocation();
  if (!onShell) {
    location.assign(homePath);
    return;
  }
  $('addr').value = '';
  const url = `${homePath}${location.search}`;
  commitHistory(url, 'push');
  showWelcome();
}

async function open(input, opts = {}) {
  const seq = ++openSeq;
  input = input.trim();
  if (!input) return;
  current = null;
  runtimeBlocked = [];
  detailsOpen = false;
  $('addr').value = input;
  $('detailsBtn').disabled = true;
  setDetailsOpen(false);
  showResolving(input);

  let parsed;
  try {
    parsed = parseInput(input);
  } catch (e) {
    if (seq !== openSeq) return;
    return message('bad', 'Invalid input', `<p>${esc(e.message)}</p>`);
  }

  let res;
  try {
    res = await kernel.resolve(input, { fresh: !!opts.fresh });
  } catch (e) {
    if (seq !== openSeq) return;
    const title = e instanceof InputError ? 'Invalid Tape name' : 'Resolution failed';
    return message('bad', title, `<p>${esc(e.message)}</p>`);
  }
  if (seq !== openSeq) return;

  if (res.network !== cfg.networkKey && res.network !== undefined) {
    return message('bad', 'Wrong network', `<p>This page serves ${esc(cfg.networkKey)} only — use ${cfg.viewerMode === 'testnet' ? 'a mainnet Tape URL (no /testnet prefix)' : '/testnet/… for testnet'}.</p>`);
  }

  if (!canDisplayAfterResolve(res, parsed)) {
    if (res.status === 'unpaid' && parsed.kind === 'name') return unpaidMessage(res);
    return message('bad', statusText(res.status) || 'Cannot open', `<p>${esc(res.name || input)}</p>`);
  }

  showReadingFromChain();
  let site;
  try {
    site = await kernel.openSite(res);
    const entryPath = res.path || '';
    await loadEntry(site, entryPath, () => {});
  } catch (e) {
    if (seq !== openSeq) return;
    const rpcHints = e?.detail?.errors?.filter(Boolean) ?? [];
    const main =
      rpcHints.length === 1 && /nodes must agree/i.test(String(e.message))
        ? rpcHints[0]
        : e.message;
    const hint =
      rpcHints.length && main !== e.message
        ? `<p class="hint">${esc(e.message)}</p>`
        : rpcHints.length > 1
          ? `<p class="hint">${esc(rpcHints.join(' · '))}</p>`
          : '';
    return message('bad', 'Read failed', `<p>${esc(main)}</p>${hint}`);
  }
  if (seq !== openSeq) return;

  if (site.files.size === 0) {
    return message('bad', 'No files', `<p>No published paths for this container.</p>`);
  }

  current = { res, site, parsed, external: new Map() };
  setIdentity(res);
  if (parsed.kind === 'name' && res.name) {
    $('addr').value = res.name + (res.path ? '/' + res.path : '');
  } else {
    $('addr').value = res.container + (res.path ? '/' + res.path : '');
  }
  const historyMode = opts.history ?? 'push';
  const url = browserUrlFor(res, res.path || '');
  if (historyMode === 'push') commitHistory(url, 'push');
  else if (historyMode === 'replace') commitHistory(url, 'replace');
  render(res.path || '');
}

function render(path, seq = openSeq) {
  if (!current || seq !== openSeq) return;
  const { res, site } = current;
  const entry = resolvePath(path || '', site.manifest.pathSet, site.manifest.fallback);
  const file = entry && site.files.get(entry);
  if (!file) {
    return message('bad', '404', `<p>${esc(res.name || res.container)}/${esc(path || '')}</p>`);
  }
  if (!isHtml(file)) {
    return message('', entry, `<p>${esc(file.contentType)} · ${fmtBytes(file.size)}</p>`);
  }
  const missingJs = [...site.files.values()].filter(isJs).length === 0
    && /<script[^>]+src=/i.test(new TextDecoder().decode(file.bytes));
  if (missingJs) {
    return message('bad', 'Assets missing', `<p>HTML references JS that is not on chain for this container.</p>`);
  }
  clearFrame();
  frame = document.createElement('iframe');
  frame.setAttribute('sandbox', 'allow-scripts');
  frame.setAttribute('referrerpolicy', 'no-referrer');
  frame.src = FRAME_HTML;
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
        .filter((f) => f.status === 'ok' || f.status === 'no-hash')
        .map((f) => ({ path: f.path, type: f.contentType, bytes: f.bytes.slice().buffer }));
      target.contentWindow.postMessage({
        type: 'hp-render',
        files: payload,
        entry,
        known: [...site.manifest.pathSet],
      }, '*', payload.map((f) => f.bytes));
    } else if (m.type === 'hp-need' && typeof m.path === 'string') {
      let f = site.files.get(m.path);
      if (!f) {
        try {
          f = await site.get(m.path);
          if (f) {
            site.files.set(f.path, f);
            admit(f);
            setIdentity(res);
          }
        } catch {
          f = null;
        }
      }
      if (!target.isConnected) return;
      if (f && (f.status === 'ok' || f.status === 'no-hash')) {
        const bytes = f.bytes.slice().buffer;
        target.contentWindow.postMessage({
          type: 'hp-file', id: m.id, path: m.path, ok: true, bytes, contentType: f.contentType,
        }, '*', [bytes]);
      } else {
        target.contentWindow.postMessage({ type: 'hp-file', id: m.id, path: m.path, ok: false }, '*');
      }
    } else if (m.type === 'hp-nav' && typeof m.path === 'string') {
      navigate(m.path);
    } else if (m.type === 'hp-csp' && typeof m.url === 'string') {
      if (m.url && !runtimeBlocked.includes(m.url)) {
        runtimeBlocked.push(m.url);
        setIdentity(res);
      }
    } else if (m.type === 'hp-title' && typeof m.title === 'string') {
      setIdentity(res, { title: m.title.slice(0, 120) });
    }
  };
  addEventListener('message', onMsg);
}

async function navigate(path, { pushHistory = true } = {}) {
  if (!current) return;
  const { res, site } = current;
  if (pushHistory) commitHistory(browserUrlFor(res, path), 'push');
  $('addr').value = (res.name || res.container) + (path ? '/' + path : '');
  const entry = resolvePath(path || '', site.manifest.pathSet, site.manifest.fallback);
  if (entry && !site.files.has(entry)) {
    try {
      await loadEntry(site, path || '', () => {});
    } catch {
      /* render shows 404 */
    }
  }
  setIdentity(res);
  render(path);
}

function fromHash() {
  const raw = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
  return raw || null;
}

function tapeFromLocation() {
  return fromPathname() || fromHash();
}

$('go').addEventListener('submit', (e) => {
  e.preventDefault();
  const v = $('addr').value.trim();
  if (v) open(v);
});

$('homeBtn').addEventListener('click', () => goHome());
$('backBtn').addEventListener('click', () => {
  if (!$('backBtn').disabled) history.back();
});
$('forwardBtn').addEventListener('click', () => {
  if (!$('forwardBtn').disabled) history.forward();
});

$('detailsBtn').addEventListener('click', (e) => {
  e.stopPropagation();
  toggleDetails();
});

$('detailsClose').addEventListener('click', (e) => {
  e.stopPropagation();
  setDetailsOpen(false);
});

$('identityBackdrop')?.addEventListener('click', (e) => {
  e.stopPropagation();
  setDetailsOpen(false);
});

document.addEventListener('click', (e) => {
  if (detailsOpen && current) {
    const panel = $('identity');
    const btn = $('detailsBtn');
    if (!panel.contains(e.target) && !btn.contains(e.target)) {
      setDetailsOpen(false);
    }
  }
  if (netSwitchOpen) {
    const wrap = $('netSwitch');
    if (!wrap.contains(e.target)) {
      setNetSwitchOpen(false);
    }
  }
});

$('netSwitchBtn').addEventListener('click', (e) => {
  e.stopPropagation();
  setNetSwitchOpen(!netSwitchOpen);
});

for (const opt of document.querySelectorAll('.net-switch-option')) {
  opt.addEventListener('click', (e) => {
    e.stopPropagation();
    switchViewerNetwork(opt.dataset.network);
  });
}

addEventListener('popstate', () => {
  syncHistoryCursorFromUrl();
  const target = tapeFromLocation();
  if (!target) {
    if (current) showWelcome();
    return;
  }
  const parts = splitTapeTarget(target);
  if (current && parts && sameOpenSite(current.res, parts)) {
    navigate(parts.path, { pushHistory: false });
    return;
  }
  open(target, { history: 'none' });
});

syncChromeHeight();
addEventListener('resize', () => {
  syncChromeHeight();
  if (detailsOpen) setDetailsOpen(true);
});
if (typeof ResizeObserver !== 'undefined') {
  const chromeEl = document.querySelector('.chrome');
  if (chromeEl) new ResizeObserver(syncChromeHeight).observe(chromeEl);
}

try {
  await loadConfig();
  $('netSwitch').hidden = false;
  syncNetSwitchUi();
  const initial =
    tapeFromLocation()
    || new URLSearchParams(location.search).get('container')
    || cfg.defaultContainer;
  $('addr').placeholder = 'Tape name or 0x…';
  visitUrls = [currentHistoryUrl()];
  visitAt = 0;
  syncNavButtons();
  if (initial) open(initial, { history: 'replace' });
  else showWelcome();
} catch (e) {
  message('bad', 'Viewer setup failed', `<p>${esc(e.message)}</p>`);
}