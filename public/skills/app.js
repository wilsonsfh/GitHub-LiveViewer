import { searchScore } from '/search.js';
import { createBoardControls } from '/board-controls.js';
import { showLock, unlockPage } from '/lock.js';
import './legend.js';
import { pullBookmarks, pushBookmarks, union } from '/bookmark-sync.js';
const drawings = {
  spark: '<path d="M48 12 52 27 66 32 52 37 48 52 43 37 29 32 43 27Z"/><path d="M20 19v10m-5-5h10M72 46v10m-5-5h10"/>',
  terminal: '<rect x="16" y="13" width="66" height="43" rx="3"/><path d="M16 23h66M25 33l7 6-7 6m13 0h13M22 18h1m5 0h1"/>',
  tools: '<path d="M18 45 47 16l10 10-29 29-10-10Zm24-24 10 10M56 38l14 14M61 33l14 14-5 5-14-14M15 54l6-2"/><circle cx="67" cy="18" r="7"/>',
  pages: '<path d="M25 13h36l12 12v33H25zM61 13v12h12M34 33h30M34 40h30M34 47h21"/><path d="M18 20v43h45"/>',
  plug: '<path d="M38 14v14m22-14v14M30 28h38v10a19 19 0 0 1-38 0zM49 57v8"/>',
};
const toolArt = { claude: 'spark', codex: 'terminal', shared: 'tools', project: 'tools', manus: 'pages' };
const artKeys = ['spark', 'terminal', 'tools', 'pages'];
let generatedMotifs = {};
function skillDrawing(item, fallback) {
  if (item.kind === 'mcp') return drawings.plug;
  if (generatedMotifs[item.name]) return generatedMotifs[item.name];
  const name = item.name.toLowerCase();
  if (/search|research|find|review|audit|inspect|analy/.test(name)) return '<circle cx="43" cy="30" r="15"/><path d="m54 42 17 17"/>';
  if (/doc|note|pdf|writing|write|text|resume|lecture/.test(name)) return drawings.pages;
  if (/code|git|dev|terminal|worker|api|sdk|cloudflare/.test(name)) return drawings.terminal;
  if (/design|paint|image|visual|diagram|draw|art/.test(name)) return '<rect x="19" y="12" width="62" height="48" rx="4"/><circle cx="62" cy="25" r="5"/><path d="m23 54 19-19 11 11 7-7 17 15"/>';
  if (/sheet|excel|data|chart|table/.test(name)) return '<rect x="19" y="13" width="62" height="46" rx="3"/><path d="M19 28h62M19 43h62M40 13v46M60 13v46"/>';
  if (/mail|email|message|social|contact/.test(name)) return '<rect x="17" y="17" width="66" height="39" rx="3"/><path d="m19 20 31 23 31-23"/>';
  if (/animat|motion|video|present|slide/.test(name)) return '<rect x="19" y="14" width="62" height="43" rx="4"/><path d="m43 25 19 11-19 11z"/>';
  return drawings[fallback];
}
function initials(name) { return name.split(/[^a-z0-9]+/i).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase(); }
const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $ = id => document.getElementById(id);
const safeUrl = value => { try { const url = new URL(value); return /^https?:$/.test(url.protocol) ? url.href.replace(/\/$/, '') : ''; } catch { return ''; } };
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const detached = document.createElement('div');
detached.append(document.createElement('div'), document.createElement('div'));
createBoardControls(detached.lastChild, 'skills-board', [], () => {}, { rows: true, version: 2 });

let lib = { tools: [], categories: [], items: [] };
let drift = { items: {} };
let byId = new Map(), toolName = new Map(), catName = new Map();
let overall = [], hasUsage = false, title = 'Skills & MCPs';
const DAY = 864e5;
const now = Date.now();
const KIND = { skill: ['Skills', 'skills'], mcp: ['MCPs', 'MCPs'] };
const ORIGIN = { own: 'own', installed: 'installed', bundled: 'bundled', unknown: 'unknown origin' };
const DRIFT_NOTE = {
  nomatch: ['no upstream match', 'The source repository has no single matching SKILL.md, so it cannot be compared.'],
  dead: ['source gone', 'The source repository no longer exists.'],
  unverified: ['unverified', 'The source could not be checked (private repository or a temporary error).'],
  nosource: ['no source', 'No source repository is recorded for this item.'],
};

const storageKey = 'skills-board-preferences', viewKey = 'skills-view', bookmarkKey = 'skills-bookmarks';
const SORTS = ['name', 'name-desc', 'used', 'least', 'recent'];
// expanded holds the category branches the visitor opened; every branch starts closed, and opening one closes the others (Expand all opens everything). collapsed is kept only so old saved preferences still load.
let preferences = { sort: 'name', view: 'categories', expanded: [], collapsed: [] };
try {
  const saved = JSON.parse(localStorage.getItem(storageKey));
  if (saved && typeof saved === 'object') {
    if (SORTS.includes(saved.sort)) preferences.sort = saved.sort;
    if (saved.view === 'skills') preferences.view = 'skills';
    for (const list of ['expanded', 'collapsed']) if (Array.isArray(saved[list])) preferences[list] = saved[list].filter(key => typeof key === 'string');
  }
} catch {}
let bookmarks = [];
try { const saved = JSON.parse(localStorage.getItem(bookmarkKey)); if (Array.isArray(saved)) bookmarks = saved.filter(key => typeof key === 'string'); } catch {}
function save() { try { localStorage.setItem(storageKey, JSON.stringify(preferences)); } catch {} }
function saveBookmarks() { try { localStorage.setItem(bookmarkKey, JSON.stringify(bookmarks)); } catch {} pushBookmarks({ private: { skills: bookmarks } }); }
async function syncBookmarks() {
  const remote = (await pullBookmarks())?.private?.skills;
  if (!Array.isArray(remote)) return;
  const merged = union(bookmarks, remote.filter(key => typeof key === 'string'));
  if (merged.length === bookmarks.length && remote.length >= bookmarks.length) return;
  const added = merged.length > bookmarks.length;
  bookmarks = merged;
  saveBookmarks();
  if (added) render();
}
const ui = { tab: '', sclosed: new Set(), scroll: 0 };
let initialQuery = '';
try {
  const saved = JSON.parse(sessionStorage.getItem(viewKey));
  if (saved && typeof saved === 'object') {
    if (typeof saved.tab === 'string') ui.tab = saved.tab;
    if (typeof saved.q === 'string') initialQuery = saved.q.slice(0, 200);
    if (Number.isFinite(saved.scroll) && saved.scroll >= 0) ui.scroll = saved.scroll;
  }
} catch {}
function saveView() {
  try { sessionStorage.setItem(viewKey, JSON.stringify({ tab: ui.tab, q: $('search').value.slice(0, 200), scroll: Math.round(diffOpen ? ui.scroll : scrollY) })); } catch {}
}
let scrollTimer;
addEventListener('scroll', () => { if (diffOpen) return; clearTimeout(scrollTimer); scrollTimer = setTimeout(saveView, 150); }, { passive: true });

const driftKey = item => item.driftId || item.id;
const driftOf = item => drift.items?.[driftKey(item)]?.status || '';
const copiesOf = item => item.copies || [item];
const isMarked = item => copiesOf(item).some(copy => bookmarks.includes(copy.id));
const lastUsed = item => item.usage?.lastUsed ? Date.parse(item.usage.lastUsed) : NaN;
const usedRecently = item => lastUsed(item) >= now - 30 * DAY;
const fmtDate = iso => {
  const date = new Date(iso);
  if (isNaN(date)) return '';
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(date.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) });
};
function usageHint(item) {
  if (!hasUsage) return '';
  const count = item.usage?.count || 0;
  return count ? `used ${count}x${fmtDate(item.usage.lastUsed) ? `, last ${fmtDate(item.usage.lastUsed)}` : ''}` : 'never used';
}
// Overall shows one card per skill: copies with the same name and kind that are linked by alsoIn merge into one.
function groupCopies(items) {
  const groups = new Map(), out = [];
  for (const item of items) {
    if (!item.alsoIn?.length) { out.push(item); continue; }
    const key = `${item.kind}\n${item.name}`;
    if (!groups.has(key)) { groups.set(key, []); out.push(groups.get(key)); }
    groups.get(key).push(item);
  }
  return out.map(entry => {
    if (!Array.isArray(entry)) return entry;
    if (entry.length < 2) return entry[0];
    const base = entry.find(copy => copy.source) || entry[0], used = entry.filter(copy => copy.usage);
    const lastUsed = used.map(copy => copy.usage.lastUsed).filter(Boolean).sort().pop();
    const driftId = (entry.find(copy => driftOf(copy) === 'changed') || entry.find(driftOf) || base).id;
    return { ...base, copies: entry, driftId, usage: used.length ? { count: used.reduce((sum, copy) => sum + (copy.usage.count || 0), 0), lastUsed } : undefined };
  });
}
function prepare() {
  byId = new Map(lib.items.map(item => [item.id, item]));
  toolName = new Map(lib.tools.map(tool => [tool.id, tool.name]));
  catName = new Map(lib.categories.map(cat => [cat.id, cat.name]));
  hasUsage = lib.items.some(item => item.usage);
  overall = groupCopies(lib.items);
  const legacy = new Map();
  for (const item of lib.items) for (const path of item.legacyPaths || []) legacy.set(path, item.id);
  const fix = key => byId.has(key) ? key : legacy.get(key) || key;
  const migrated = [...new Set(bookmarks.map(fix))];
  if (migrated.join('\n') !== bookmarks.join('\n')) { bookmarks = migrated; saveBookmarks(); }
  const known = new Set(lib.items.flatMap(item => [item.tool, 'overall'].map(tool => branchKey(tool, item.kind, item.category))));
  for (const list of ['expanded', 'collapsed']) preferences[list] = preferences[list].filter(key => known.has(key));
}
const isFlat = () => preferences.view === 'skills';
function leafOrder() {
  const byName = (a, b) => a.name.localeCompare(b.name);
  const time = item => isNaN(lastUsed(item)) ? -1 : lastUsed(item);
  switch (preferences.sort) {
    case 'name-desc': return (a, b) => byName(b, a);
    case 'used': return (a, b) => (b.usage?.count || 0) - (a.usage?.count || 0) || byName(a, b);
    case 'least': return (a, b) => (a.usage?.count || 0) - (b.usage?.count || 0) || byName(a, b);
    case 'recent': return (a, b) => time(b) - time(a) || byName(a, b);
    default: return byName;
  }
}

let query = '', bookmarkView = false, filtering = false;
let scores = new Map(), shown = [], merged = [], branchItems = new Map();
const filterOn = () => !!query || bookmarkView;
const branchKey = (tool, kind, cat) => `${tool}/${kind}/${cat}`;
function filterItems() {
  const raw = $('search').value.trim().toLowerCase();
  query = raw;
  filtering = filterOn();
  scores = new Map();
  const pass = item => {
    const score = searchScore(query, item.name, item.description, `${catName.get(item.category) || item.category} ${copiesOf(item).map(copy => toolName.get(copy.tool) || copy.tool).join(' ')}`);
    scores.set(item, score);
    return score > 0 && (!bookmarkView || isMarked(item));
  };
  shown = lib.items.filter(pass);
  merged = overall.filter(pass);
}
function overlapBadge(item) {
  if (item.copies) return '';
  const names = (item.alsoIn || []).map(id => toolName.get(id) || id);
  if (!names.length) return '';
  const full = `also in ${names.join(', ')}`;
  return `<span class="tag tag-also" title="${esc(`Same name in ${names.join(', ')}`)}">${esc(full)}</span>`;
}
function card(item) {
  const status = driftOf(item), link = status === 'dead' ? '' : safeUrl(item.source);
  const art = toolArt[item.tool] || artKeys[Math.max(0, lib.tools.findIndex(tool => tool.id === item.tool)) % artKeys.length];
  const meta = [ui.tab === 'overall' ? copiesOf(item).map(copy => toolName.get(copy.tool) || copy.tool).join(' · ') : '', item.kind === 'mcp' ? [item.transport, item.scope].filter(Boolean).join(' · ') : ORIGIN[item.origin] || ORIGIN.unknown].filter(Boolean).join(' · ');
  const hint = usageHint(item), off = item.state === 'disabled' || item.state === 'idle';
  const note = DRIFT_NOTE[status] && item.kind === 'skill' ? `<span class="tag tag-drift" title="${esc(DRIFT_NOTE[status][1])}">${esc(DRIFT_NOTE[status][0])}</span>` : '';
  const tags = `${off ? `<span class="tag tag-off">${esc(item.state)}</span>` : ''}${overlapBadge(item)}${note}`;
  const title = `${esc(item.name)}${link ? ' <span aria-hidden="true">↗</span>' : ''}`;
  const controls = `<button type="button" class="bookmark-btn card-action" data-bookmark="${esc(item.id)}" aria-pressed="${isMarked(item)}" data-tooltip="Bookmark" aria-label="Bookmark ${esc(item.name)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3.5h11a1 1 0 0 1 1 1V21L12 16.5 5.5 21V4.5a1 1 0 0 1 1-1Z"/></svg></button>${link ? `<a class="source-btn card-action" href="${esc(link)}" target="_blank" rel="noopener noreferrer" data-tooltip="Open source" aria-label="Open ${esc(item.name)} source"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 .9a11.1 11.1 0 0 0-3.51 21.63c.55.1.76-.24.76-.53v-2.08c-3.1.67-3.76-1.32-3.76-1.32-.5-1.28-1.23-1.62-1.23-1.62-1.01-.69.08-.68.08-.68 1.12.08 1.71 1.15 1.71 1.15 1 .1.78 1.8 2.65 1.37.1-.72.39-1.21.7-1.49-2.48-.28-5.09-1.24-5.09-5.51 0-1.22.44-2.21 1.15-2.99-.12-.28-.5-1.42.11-2.95 0 0 .94-.3 3.05 1.14a10.6 10.6 0 0 1 5.55 0c2.12-1.44 3.05-1.14 3.05-1.14.61 1.53.23 2.67.11 2.95.72.78 1.15 1.77 1.15 2.99 0 4.28-2.61 5.23-5.1 5.51.4.35.75 1.02.75 2.06V22c0 .29.2.63.77.52A11.1 11.1 0 0 0 12 .9Z"/></svg></a>` : ''}${status === 'changed' ? `<button type="button" class="drift-dot card-action" data-diff="${esc(item.id)}" data-tooltip="Changed upstream: compare" aria-label="${esc(item.name)} changed upstream, open comparison"><i></i></button>` : ''}`;
  return `<li class="card${off ? ' is-off' : ''}" data-id="${esc(item.id)}"><div class="card-main"><span class="card-art" aria-hidden="true"><svg viewBox="0 0 100 72"><ellipse class="wash" cx="50" cy="38" rx="35" ry="25"/><g class="ink">${skillDrawing(item, art)}</g><text x="82" y="67" text-anchor="end" class="art-initials">${esc(initials(item.name))}</text></svg></span>${link ? `<a class="card-title-link" href="${esc(link)}" target="_blank" rel="noopener noreferrer" title="${esc(item.description || item.name)}">${title}</a>` : `<span class="card-title">${esc(item.name)}</span>`}<div class="item-controls">${controls}</div>${item.description ? `<span class="card-desc">${esc(item.description)}</span>` : ''}<span class="card-meta">${esc(meta)}${hint ? ` · ${esc(hint)}` : ''}</span></div>${tags ? `<div class="card-tags">${tags}</div>` : ''}</li>`;
}
function currentTool() {
  if (ui.tab === 'overall') return 'overall';
  return lib.tools.some(tool => tool.id === ui.tab) ? ui.tab : (lib.tools.find(tool => lib.items.some(item => item.tool === tool.id)) || lib.tools[0] || {}).id;
}
function isOpen(key) {
  return filtering && !ui.sclosed.has(key);
}
function branchHtml(tool, kind, cat, items, open) {
  const key = branchKey(tool, kind, cat);
  branchItems.set(key, items);
  const used = items.filter(usedRecently).length, changed = items.filter(item => driftOf(item) === 'changed');
  const name = catName.get(cat) || cat;
  const uses = items.reduce((sum, item) => sum + (item.usage?.count || 0), 0);
  const stats = hasUsage ? `<span class="b-stat" title="${used} of ${items.length} used in the last 30 days">${used} | ${items.length}</span><span class="b-uses" title="Total recorded uses in this category">${uses ? `${uses.toLocaleString()} ${uses === 1 ? 'use' : 'uses'}` : 'never used'}</span>${used ? '' : '<span class="tag tag-idle">idle</span>'}` : `<span class="b-stat">${items.length}</span>`;
  return `<li class="branch${open ? ' open' : ''}" data-key="${esc(key)}" data-cat="${esc(cat)}"><div class="branch-head"><button type="button" class="branch-toggle" aria-expanded="${open}" aria-controls="b-${esc(key)}"><svg class="chev chev-expand" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9V3h6m6 0h6v6M21 15v6h-6m-6 0H3v-6M3 3l7 7m11-7-7 7m-4 4-7 7m11-7 7 7"/></svg><svg class="chev chev-collapse" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5M3 8l6 6m12-6-6 6m-6 2 6-6m-6 0 6 6"/></svg><span class="b-name">${esc(name)}</span>${stats}</button>${changed.length ? `<button type="button" class="drift-dot with-count" data-diff="${esc(driftKey(changed[0]))}" data-tooltip="${changed.length} changed upstream" aria-label="${changed.length} changed upstream in ${esc(name)}, open comparison"><i></i>${changed.length}</button>` : ''}</div><div class="branch-body" id="b-${esc(key)}" role="dialog" aria-label="${esc(name)}"><div class="focus-head"><h3>${esc(name)}</h3>${stats}<button type="button" class="focus-close" data-focus-close aria-label="Close ${esc(name)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div><div class="branch-inner"><ul class="leaves"></ul></div></div></li>`;
}
function fillBranch(branch) {
  const list = branch.querySelector('.leaves');
  if (list.childElementCount) return;
  const items = [...(branchItems.get(branch.dataset.key) || [])].sort(query ? (a, b) => scores.get(b) - scores.get(a) : leafOrder());
  list.innerHTML = items.map(card).join('');
}
function render() {
  filterItems();
  const tool = currentTool();
  ui.tab = tool || '';
  branchItems = new Map();
  const counts = new Map();
  for (const item of shown) counts.set(item.tool, (counts.get(item.tool) || 0) + 1);
  const tabs = $('tabs');
  const hadFocus = tabs.contains(document.activeElement);
  tabs.innerHTML = [{ id: 'overall', name: 'Overall', count: merged.length }, ...lib.tools.map(t => ({ ...t, count: counts.get(t.id) || 0 }))].map(t => `<button type="button" role="tab" id="tab-${esc(t.id)}" data-tool="${esc(t.id)}" aria-selected="${t.id === tool}" aria-controls="panel" tabindex="${t.id === tool ? 0 : -1}">${esc(t.name)}<span class="tab-count">${t.count}</span></button>`).join('');
  if (hadFocus) tabs.querySelector('[aria-selected=true]')?.focus();
  $('panel').setAttribute('aria-labelledby', `tab-${tool}`);
  const mine = tool === 'overall' ? merged : shown.filter(item => item.tool === tool);
  const sections = ['skill', 'mcp'].map(kind => {
    const items = mine.filter(item => item.kind === kind);
    if (!items.length) return null;
    const cats = lib.categories.filter(cat => items.some(item => item.category === cat.id)).map(cat => cat.id);
    for (const item of items) if (!cats.includes(item.category)) cats.push(item.category);
    const label = cat => catName.get(cat) || cat;
    const stat = new Map(cats.map(cat => { const own = items.filter(item => item.category === cat); return [cat, { uses: own.reduce((sum, item) => sum + (item.usage?.count || 0), 0), time: Math.max(-1, ...own.map(item => isNaN(lastUsed(item)) ? -1 : lastUsed(item))) }]; }));
    const byLabel = (a, b) => label(a).localeCompare(label(b));
    cats.sort({ 'name-desc': (a, b) => byLabel(b, a), used: (a, b) => stat.get(b).uses - stat.get(a).uses || byLabel(a, b), least: (a, b) => stat.get(a).uses - stat.get(b).uses || byLabel(a, b), recent: (a, b) => stat.get(b).time - stat.get(a).time || byLabel(a, b) }[preferences.sort] || byLabel);
    return { kind, items, cats };
  }).filter(Boolean);
  let html = sections.map(({ kind, items, cats }) => `<section class="kind" aria-label="${KIND[kind][0]}"><h2 class="kind-head">${KIND[kind][0]}<span>${items.length}</span></h2>${isFlat() ? `<ul class="leaves">${[...items].sort(query ? (a, b) => scores.get(b) - scores.get(a) : leafOrder()).map(card).join('')}</ul>` : `<ul class="tree">${cats.map(cat => branchHtml(tool, kind, cat, items.filter(item => item.category === cat), isOpen(branchKey(tool, kind, cat)))).join('')}</ul>`}</section>`).join('');
  if (!html) html = `<p class="empty">${bookmarkView ? (bookmarks.length ? 'No bookmarks to show here.' : 'No bookmarks yet. Use the bookmark on a card.') : query ? `No matches in ${esc(toolName.get(tool) || 'this tool')}. Other tools are counted on their tabs.` : `Nothing in ${esc(toolName.get(tool) || 'this tool')} yet.`}</p>`;
  $('panel').innerHTML = html;
  if (filtering) $('panel').dataset.filter = '1'; else delete $('panel').dataset.filter;
  document.documentElement.classList.remove('cat-focus');
  for (const branch of $('panel').querySelectorAll('.branch.open')) fillBranch(branch);
  updateExpandAll();
  $('announce').textContent = `${mine.length} items shown`;
}
function updateExpandAll() {
  const branches = [...$('panel').querySelectorAll('.branch')];
  $('expand-all').hidden = !branches.length || !filtering;
  const allOpen = branches.every(branch => branch.querySelector('.branch-toggle').getAttribute('aria-expanded') === 'true');
  $('expand-all').setAttribute('aria-label', allOpen ? 'Collapse all categories' : 'Expand all categories');
  $('expand-all').title = allOpen ? 'Collapse all' : 'Expand all';
  $('expand-all').dataset.mode = allOpen ? 'collapse' : 'expand';
  $('expand-all').innerHTML = allOpen ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5M3 8l6 6m12-6-6 6m-6 2 6-6m-6 0 6 6"/></svg>' : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9V3h6m6 0h6v6M21 15v6h-6m-6 0H3v-6M3 3l7 7m11-7-7 7m-4 4-7 7m11-7 7 7"/></svg>';
}
function remember(key, open) {
  if (filtering) { open ? ui.sclosed.delete(key) : ui.sclosed.add(key); return; }
  // Outside search a category opens as a focus popup and is never remembered.
}
function setOpen(branch, open, record = true) {
  if (branch.classList.contains('open') === open) return;
  if (open) fillBranch(branch);
  branch.querySelector('.branch-toggle').setAttribute('aria-expanded', String(open));
  if (record) remember(branch.dataset.key, open);
  requestAnimationFrame(() => branch.classList.toggle('open', open));
  if (reducedMotion()) branch.classList.toggle('open', open);
  if (!filtering) {
    document.documentElement.classList.toggle('cat-focus', open || [...$('panel').querySelectorAll('.branch.open')].some(other => other !== branch));
    if (open) requestAnimationFrame(() => branch.querySelector('[data-focus-close]').focus({ preventScroll: true }));
  }
}
function setAll(open) {
  const branches = [...$('panel').querySelectorAll('.branch')];
  for (const branch of branches) { remember(branch.dataset.key, open); setOpen(branch, open, false); }
  updateExpandAll(); save(); saveView();
}

$('tabs').addEventListener('click', event => {
  const tab = event.target.closest('[role=tab]');
  if (!tab || tab.dataset.tool === ui.tab) return;
  ui.tab = tab.dataset.tool; render(); saveView();
});
$('tabs').addEventListener('keydown', event => {
  const tabs = [...$('tabs').querySelectorAll('[role=tab]')], at = tabs.indexOf(document.activeElement);
  if (at < 0) return;
  const to = { ArrowRight: (at + 1) % tabs.length, ArrowLeft: (at - 1 + tabs.length) % tabs.length, Home: 0, End: tabs.length - 1 }[event.key];
  if (to === undefined) return;
  event.preventDefault();
  ui.tab = tabs[to].dataset.tool; render(); saveView();
  $('tabs').querySelector('[aria-selected=true]').scrollIntoView({ block: 'nearest', inline: 'nearest' });
});
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || filtering || event.defaultPrevented) return;
  const open = $('panel').querySelector('.branch.open');
  if (open && !document.querySelector('#diff:not([hidden])')) { event.preventDefault(); setOpen(open, false); open.querySelector('.branch-toggle').focus({ preventScroll: true }); }
});
$('expand-all').addEventListener('click', () => setAll($('expand-all').dataset.mode === 'expand'));
$('panel').addEventListener('click', event => {
  const closer = event.target.closest('[data-focus-close]'), scrim = event.target.classList.contains('branch') && event.target.classList.contains('open') && !filtering ? event.target : null;
  if (closer || scrim) { const branch = (closer || scrim).closest('.branch'); setOpen(branch, false); branch.querySelector('.branch-toggle').focus({ preventScroll: true }); updateExpandAll(); return; }
  const toggle = event.target.closest('.branch-toggle');
  if (toggle) {
    const branch = toggle.closest('.branch'), open = !branch.classList.contains('open');
    if (open && !filtering) for (const other of $('panel').querySelectorAll('.branch.open')) setOpen(other, false);
    setOpen(branch, open); updateExpandAll(); save(); saveView(); return;
  }
  const dot = event.target.closest('[data-diff]');
  if (dot) { openDiff(dot.dataset.diff, dot); return; }
  const mark = event.target.closest('button[data-bookmark]');
  if (mark) {
    const key = mark.dataset.bookmark;
    const ids = ui.tab === 'overall' ? copiesOf(merged.find(item => item.id === key) || { id: key }).map(copy => copy.id) : [key];
    const on = !ids.some(id => bookmarks.includes(id));
    bookmarks = on ? [...new Set([...bookmarks, ...ids])] : bookmarks.filter(id => !ids.includes(id));
    saveBookmarks();
    if (bookmarkView) { render(); ($('panel').querySelector(`[data-bookmark="${CSS.escape(key)}"]`) || $('bookmarks-view')).focus(); }
    else mark.setAttribute('aria-pressed', String(on));
    return;
  }
});
$('bookmarks-view').addEventListener('click', () => { bookmarkView = !bookmarkView; ui.sclosed.clear(); $('bookmarks-view').setAttribute('aria-pressed', String(bookmarkView)); render(); });
$('search').addEventListener('input', () => { ui.sclosed.clear(); render(); saveView(); });
$('search').addEventListener('keydown', event => { if (event.key !== 'Enter') return; const command = $('search').value.trim().toLowerCase(); if (command === '/github') { event.preventDefault(); location.href = '/?from=skills'; } else if (command === '/private') { event.preventDefault(); location.href = '/private'; } });
let flips = [];
$('sort').value = preferences.sort;
const syncView = () => { for (const button of $('view').querySelectorAll('[data-view]')) button.setAttribute('aria-pressed', String(button.dataset.view === preferences.view)); };
syncView();
function shuffle(apply) {
  const wasFlat = isFlat(), key = el => el.matches('.branch') ? `b:${el.dataset.cat}` : `c:${el.dataset.id}`;
  const old = [...$('panel').querySelectorAll('.branch, .card')].map(el => [key(el), el, el.getBoundingClientRect()]);
  for (const anim of flips) anim.cancel();
  flips = [];
  apply(); save();
  render();
  if (reducedMotion()) return;
  const rects = new Map(old.map(([k, , rect]) => [k, rect])), tile = id => $('panel').querySelector(`.branch[data-cat="${CSS.escape(byId.get(id)?.category || '')}"]`);
  const centre = rect => [rect.left + rect.width / 2, rect.top + rect.height / 2];
  const fly = (el, a, b, i, frames) => {
    const [ax, ay] = centre(a), [bx, by] = centre(b), at = `translate(${ax - bx}px, ${ay - by}px)`;
    const anim = el.animate(frames(at), { duration: 300, delay: Math.min(i * 10, 180), easing: 'cubic-bezier(.23,1,.32,1)', fill: 'backwards' });
    flips.push(anim);
    return anim;
  };
  [...$('panel').querySelectorAll('.branch, .card')].forEach((el, i) => {
    const to = el.getBoundingClientRect(), from = rects.get(key(el)) || (el.matches('.card') ? rects.get(`b:${byId.get(el.dataset.id)?.category}`) : old.find(([k]) => k[0] === 'c' && byId.get(k.slice(2))?.category === el.dataset.cat)?.[2]);
    if (from) fly(el, from, to, i, at => rects.has(key(el)) ? [{ transform: at }, { transform: 'none' }] : [{ transform: `${at} scale(.6)`, opacity: 0 }, { transform: 'none', opacity: 1 }]);
    else el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, fill: 'backwards' });
  });
  if (wasFlat && !isFlat()) old.forEach(([k, el, rect], i) => {
    const target = tile(k.slice(2))?.getBoundingClientRect(), ghost = el.cloneNode(true);
    if (!target) return;
    ghost.inert = true;
    ghost.style.cssText = `position:fixed;left:${rect.left}px;top:${rect.top}px;width:${rect.width}px;height:${rect.height}px;margin:0;z-index:50;pointer-events:none`;
    document.body.append(ghost);
    const anim = fly(ghost, target, rect, i, at => [{ transform: 'none', opacity: 1 }, { transform: `${at} scale(.6)`, opacity: 0 }]);
    anim.onfinish = anim.oncancel = () => ghost.remove();
  });
}
$('sort').addEventListener('change', event => shuffle(() => { preferences.sort = event.target.value; }));
$('view').addEventListener('click', event => {
  const button = event.target.closest('[data-view]');
  if (button && button.dataset.view !== preferences.view) shuffle(() => { preferences.view = button.dataset.view; syncView(); });
});
document.addEventListener('keydown', event => {
  if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'f') { event.preventDefault(); if (!diffOpen) $('search').focus(); }
  else if (event.key === 'Escape' && diffOpen) closeDiff();
});

function renderSummary() {
  const items = lib.items, skills = items.filter(item => item.kind === 'skill').length;
  const changed = items.filter(item => driftOf(item) === 'changed').length;
  const parts = [`<span><strong>${skills}</strong> skills</span>`, `<span><strong>${items.length - skills}</strong> MCPs</span>`];
  if (hasUsage) parts.push(`<span><strong>${items.filter(usedRecently).length}</strong> used in the last 30 days</span>`, `<span><strong>${items.filter(item => !item.usage?.count).length}</strong> never used</span>`);
  $('summary').innerHTML = parts.join('<i></i>');
  const changedButton = $('changed-count');
  changedButton.hidden = !changed;
  changedButton.querySelector('span').textContent = `${changed} changed upstream`;
  changedButton.setAttribute('aria-label', `${changed} changed upstream, compare`);
}
$('changed-count').addEventListener('click', () => openDiff('', $('changed-count')));

const D_CAP = 3000;
function myers(a, b, s, ea, eb) {
  const n = ea - s, m = eb - s, max = Math.min(n + m, D_CAP), off = max + 1, v = new Int32Array(2 * max + 3), trace = [];
  let found = -1;
  for (let d = 0; d <= max && found < 0; d++) {
    trace.push(v.slice(off - d - 1, off + d + 2));
    for (let k = -d; k <= d; k += 2) {
      let x = (k === -d || (k !== d && v[off + k - 1] < v[off + k + 1])) ? v[off + k + 1] : v[off + k - 1] + 1, y = x - k;
      while (x < n && y < m && a[s + x] === b[s + y]) { x++; y++; }
      v[off + k] = x;
      if (x >= n && y >= m) { found = d; break; }
    }
  }
  if (found < 0) return null;
  const ops = [];
  let x = n, y = m;
  for (let d = found; d > 0; d--) {
    const prev = trace[d], at = k => prev[k + d + 1], k = x - y;
    const down = k === -d || (k !== d && at(k - 1) < at(k + 1));
    const px = at(down ? k + 1 : k - 1), py = px - (down ? k + 1 : k - 1);
    const mx = down ? px : px + 1, my = down ? py + 1 : py;
    while (x > mx && y > my) { x--; y--; ops.push('eq'); }
    ops.push(down ? 'add' : 'del');
    x = px; y = py;
  }
  while (x > 0 && y > 0) { x--; y--; ops.push('eq'); }
  return ops.reverse();
}
function diffRows(localText, upstreamText) {
  const split = text => text.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n');
  const left = split(localText), right = split(upstreamText), ids = new Map();
  const key = line => { const t = line.replace(/\s+$/, ''); let id = ids.get(t); if (id === undefined) ids.set(t, id = ids.size); return id; };
  const a = left.map(key), b = right.map(key);
  let s = 0; while (s < a.length && s < b.length && a[s] === b[s]) s++;
  let ea = a.length, eb = b.length; while (ea > s && eb > s && a[ea - 1] === b[eb - 1]) { ea--; eb--; }
  let ops = myers(a, b, s, ea, eb), coarse = false;
  if (!ops) { coarse = true; ops = [...Array(ea - s).fill('del'), ...Array(eb - s).fill('add')]; }
  const all = [...Array(s).fill('eq'), ...ops, ...Array(a.length - ea).fill('eq')];
  const rows = [];
  let i = 0, j = 0;
  for (let at = 0; at < all.length;) {
    if (all[at] === 'eq') { rows.push({ t: 'eq', l: i, r: j }); i++; j++; at++; continue; }
    const dels = [], adds = [];
    while (all[at] === 'del') { dels.push(i++); at++; }
    while (all[at] === 'add') { adds.push(j++); at++; }
    while (all[at] === 'del' || all[at] === 'add') { (all[at] === 'del' ? dels : adds).push(all[at] === 'del' ? i++ : j++); at++; }
    for (let q = 0; q < Math.max(dels.length, adds.length); q++) rows.push({ t: 'chg', l: dels[q] ?? -1, r: adds[q] ?? -1 });
  }
  return { left, right, rows, coarse, added: all.filter(op => op === 'add').length, removed: all.filter(op => op === 'del').length };
}

let diffOpen = false, diffIds = [], diffSel = '', diffReturn = null, diffExpanded = new Set();
const diffCache = new Map();
const CONTEXT = 3, FOLD = 8;
function changedItems() {
  const order = new Map(lib.tools.map((tool, index) => [tool.id, index]));
  return lib.items.filter(item => driftOf(item) === 'changed').sort((a, b) => (order.get(a.tool) - order.get(b.tool)) || a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name));
}
function openDiff(id, trigger) {
  const list = changedItems();
  if (!list.length) return;
  diffIds = list.map(item => item.id);
  diffSel = diffIds.includes(id) ? id : diffIds[0];
  diffReturn = trigger || null;
  ui.scroll = scrollY; saveView();
  diffOpen = true;
  $('library').hidden = true; $('diff').hidden = false;
  $('diff').innerHTML = `<div class="diff-top"><button type="button" class="text-btn" id="diff-back">← Back to library</button><span class="diff-checked">${drift.checked ? `Checked ${esc(fmtDate(drift.checked))}` : ''}</span></div><p class="diff-hint">Read-only comparison. Nothing here changes your library.</p><div class="diff-layout"><ul id="diff-list" class="diff-list" role="listbox" tabindex="0" aria-label="Changed items">${list.map(item => `<li role="option" id="dl-${esc(item.id)}" data-id="${esc(item.id)}" aria-selected="false"><span class="dl-name">${esc(item.name)}</span><span class="dl-sub">${esc(toolName.get(item.tool) || item.tool)} · ${esc(KIND[item.kind][0])}</span></li>`).join('')}</ul><div id="diff-main" class="diff-main"></div></div>`;
  $('diff-back').addEventListener('click', closeDiff);
  const listEl = $('diff-list');
  listEl.addEventListener('click', event => { const row = event.target.closest('[role=option]'); if (row) { selectDiff(row.dataset.id); listEl.focus(); } });
  listEl.addEventListener('keydown', event => {
    const at = diffIds.indexOf(diffSel), to = { ArrowDown: Math.min(at + 1, diffIds.length - 1), ArrowUp: Math.max(at - 1, 0), Home: 0, End: diffIds.length - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault(); selectDiff(diffIds[to]);
  });
  selectDiff(diffSel); listEl.focus(); scrollTo(0, 0);
}
function closeDiff() {
  diffOpen = false;
  $('diff').hidden = true; $('library').hidden = false; $('diff').innerHTML = '';
  scrollTo(0, ui.scroll);
  (diffReturn?.isConnected ? diffReturn : $('changed-count'))?.focus({ preventScroll: true });
}
function selectDiff(id) {
  diffSel = id; diffExpanded = new Set();
  const list = $('diff-list');
  for (const row of list.children) row.setAttribute('aria-selected', String(row.dataset.id === id));
  const row = list.querySelector(`[data-id="${CSS.escape(id)}"]`);
  list.setAttribute('aria-activedescendant', row.id);
  row.scrollIntoView({ block: 'nearest' });
  paintDiff();
}
function diffFor(id) {
  if (diffCache.has(id)) return diffCache.get(id);
  const info = drift.items[id], result = typeof info.localText === 'string' ? diffRows(info.localText, info.upstreamText || '') : null;
  diffCache.set(id, result);
  return result;
}
function cell(side, number, text, cls) {
  return `<div class="dc ${side}${cls ? ` ${cls}` : ''}"><span class="ln">${number >= 0 ? number + 1 : ''}</span><span class="tx">${number >= 0 ? esc(text) || '&nbsp;' : ''}</span></div>`;
}
function paintDiff() {
  const item = byId.get(diffSel), info = drift.items[diffSel], main = $('diff-main');
  const upstream = info.upstream, url = safeUrl(upstream?.url);
  const head = `<h2 class="diff-title" tabindex="-1">${esc(item.name)}</h2><p class="diff-sub">${esc(toolName.get(item.tool) || item.tool)} · ${esc(KIND[item.kind][0])} · ${esc(catName.get(item.category) || item.category)}${upstream?.repo ? ` · upstream ${url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(upstream.repo)}${upstream.path ? `/${esc(upstream.path)}` : ''} ↗</a>` : esc(upstream.repo)}` : ''}</p>`;
  if (typeof info.localText !== 'string') {
    main.innerHTML = `${head}<p class="diff-note">The library copy is not included in the drift data, so only the upstream text is shown.</p><pre class="plain">${esc(info.upstreamText || '')}</pre>`;
    return;
  }
  const t0 = performance.now(), result = diffFor(diffSel);
  main.dataset.ms = Math.round(performance.now() - t0);
  const { left, right, rows } = result;
  const out = [];
  for (let at = 0; at < rows.length;) {
    if (rows[at].t === 'chg') { const row = rows[at++]; out.push(`<div class="drow chg">${cell('l', row.l, left[row.l], row.l >= 0 ? 'del' : 'blank')}${cell('r', row.r, right[row.r], row.r >= 0 ? 'add' : 'blank')}</div>`); continue; }
    let end = at; while (end < rows.length && rows[end].t === 'eq') end++;
    const fold = end - at > FOLD && !diffExpanded.has(at), lead = at === 0 ? 0 : CONTEXT, trail = end === rows.length ? 0 : CONTEXT;
    for (let q = at; q < end; q++) {
      if (fold && q === at + lead) { out.push(`<button type="button" class="fold" data-run="${at}">${end - at - lead - trail} unchanged lines</button>`); q = end - trail - 1; continue; }
      out.push(`<div class="drow">${cell('l', rows[q].l, left[rows[q].l])}${cell('r', rows[q].r, right[rows[q].r])}</div>`);
    }
    at = end;
  }
  const notes = [];
  if (info.truncated) notes.push('Upstream text was cut at 200 KB, so lines after the cut show as removed.');
  if (result.coarse) notes.push('The two texts differ too much to align line by line; the changed block is shown as removed and added.');
  main.innerHTML = `${head}<p class="diff-stats"><b class="plus">+${result.added}</b> <b class="minus">−${result.removed}</b> lines upstream vs your copy</p>${notes.map(note => `<p class="diff-note">${esc(note)}</p>`).join('')}<div class="dgrid" aria-label="Line comparison"><div class="dhead"><span>Library copy</span><span>Upstream</span></div>${out.join('')}</div>`;
}
$('diff').addEventListener('click', event => {
  const fold = event.target.closest('.fold');
  if (fold) { diffExpanded.add(Number(fold.dataset.run)); const y = scrollY; paintDiff(); scrollTo(0, y); $('diff-main').querySelector('.diff-title').focus({ preventScroll: true }); }
});

async function loadConfig() {
  document.title = title;
  $('site-title').textContent = title;
  document.querySelector('a.mark').setAttribute('aria-label', `${title} home`);
}
const early = new Map();
const authFetch = name => { const pending = early.get(name); early.delete(name); return pending || fetch(`/api/private/skills/${name}`, { cache: 'no-store' }); };
// Once the PIN is accepted, request the data while the unlock animation plays instead of after it.
async function loginThenPrefetch(pin) {
  const message = await login(pin);
  if (!message) for (const name of ['library.json', 'drift.json', 'generated-motifs.json']) early.set(name, fetch(`/api/private/skills/${name}`, { cache: 'no-store' }));
  return message;
}
function showLogin() { return showLock(loginThenPrefetch).then(loadData); }
function showBoard() { $('app').hidden = false; $('lock').hidden = false; $('bookmarks-view').hidden = false; }
function showEmpty() {
  $('library').innerHTML = '<p class="empty-library">Nothing in the library yet. Add a skill with <code>npm run add:skill</code> or an MCP with <code>npm run add:mcp</code>, then run <code>npm run library:build</code>.</p>';
  $('bookmarks-view').hidden = true;
}
async function optionalJson(name) {
  try {
    const response = await authFetch(name);
    if (response.status === 401) return 401;
    return response.ok ? await response.json() : null;
  } catch { return null; }
}
async function loadData() {
  try {
    const response = await authFetch('library.json');
    if (response.status === 401) return showLogin();
    if (!response.ok) throw new Error('Library unavailable');
    const data = await response.json();
    lib = { tools: Array.isArray(data.tools) ? data.tools : [], categories: Array.isArray(data.categories) ? data.categories : [], items: Array.isArray(data.items) ? data.items : [] };
    showBoard();
    const [driftData, motifs] = await Promise.all([optionalJson('drift.json'), optionalJson('generated-motifs.json')]);
    if (driftData === 401 || motifs === 401) return showLogin();
    if (driftData && typeof driftData.items === 'object') drift = driftData;
    if (motifs && typeof motifs === 'object') generatedMotifs = motifs;
    if (!lib.items.length) { showEmpty(); unlockPage(); return; }
    prepare();
    renderSummary();
    $('search').value = initialQuery;
    render();
    unlockPage();
    syncBookmarks();
    if (ui.scroll) requestAnimationFrame(() => scrollTo(0, ui.scroll));
  } catch { showBoard(); $('announce').textContent = 'Could not load the library. Refresh to try again.'; $('library').innerHTML = '<p class="empty-library">Could not load the library. Refresh to try again.</p>'; unlockPage(); }
}
async function login(pin) {
  try {
    const response = await fetch('/api/private/login', { method: 'POST', cache: 'no-store', headers: { 'X-Private-Pin': pin } });
    if (response.status === 401) return (await response.json().catch(() => null))?.error || 'Incorrect PIN.';
    if (response.status === 429) return 'Too many attempts. Please try again later.';
    if (response.status === 503) return 'Access is not configured yet.';
    if (!response.ok) throw new Error('Login failed');
    return '';
  } catch { return 'Could not sign in. Please try again.'; }
}
$('lock').addEventListener('click', async () => { try { await fetch('/api/private/logout', { method: 'POST' }); } catch { } location.reload(); });
loadConfig().then(() => loadData());
