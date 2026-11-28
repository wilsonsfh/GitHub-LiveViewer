import { illustrate } from './illustrations.js';
import { createBoardControls, initBackControl, loadConfig, applyIdentity, saveViewState, takeViewState } from './board-controls.js';
import { searchScore, initSkillsCommand, isSkillsCommand } from './search.js';
import './private-shortcut.js';
import { pullBookmarks, pushBookmarks, union } from './bookmark-sync.js';
const $ = id => document.getElementById(id);
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[char]));
let user = '';
let repositories = [];
let starred = [], starredStatus = 'loading';
let view = 'all';
let bookmarks = [];
try { const saved = JSON.parse(localStorage.getItem('github-bookmarks')); if (Array.isArray(saved)) bookmarks = saved.filter(key => typeof key === 'string'); } catch {}
const bookmarkKey = repo => repo.full_name || `${user}/${repo.name}`;
let skillsUrl = '';
// /private runs this same board behind the PIN lock (private-app.js); only its data differs, and its cards add a Public/Private label.
const isPrivate = document.documentElement.dataset.board === 'private';
const VIEW_KEY = isPrivate ? 'private-view-state' : 'github-view-state';
const readList = key => { try { const saved = JSON.parse(localStorage.getItem(key)); return Array.isArray(saved) ? saved.filter(item => typeof item === 'string') : []; } catch { return []; } };
const columns = [{ id: 'active', label: 'Active', archived: false }, { id: 'bookmarks', label: 'Mine', bookmarked: true }, { id: 'archived', label: 'Archived', archived: true, defaultWidth: 220 }, { id: 'starred', label: 'Starred', starred: true }];
// Mine shows its own row and the Starred row; Starred shows only itself; the default view shows the repository rows.
const inView = column => view === 'starred' ? !!column.starred : view === 'bookmarks' ? !!(column.bookmarked || column.starred) : !column.starred && !column.bookmarked;
// Only keys of repositories known to be public go to the public list; anything else (private repos, unloaded keys) is stored behind the PIN.
const saveBookmarks = () => {
  try { localStorage.setItem('github-bookmarks', JSON.stringify(bookmarks)); } catch {}
  const open = new Set([...repositories.filter(repo => !repo.private), ...starred].map(bookmarkKey));
  pushBookmarks({ public: { repos: bookmarks.filter(key => open.has(key)) }, private: { repos: bookmarks.filter(key => !open.has(key)) } });
};
async function syncBookmarks() {
  const data = await pullBookmarks();
  if (!data) return;
  const remote = [...(data.public?.repos || []), ...(data.private?.repos || [])].filter(key => typeof key === 'string');
  const merged = union(bookmarks, remote);
  if (merged.length === bookmarks.length && remote.length >= bookmarks.length) return;
  const added = merged.length > bookmarks.length;
  bookmarks = merged;
  saveBookmarks();
  if (added) render();
}
const controls = createBoardControls($('board'), isPrivate ? 'github-board-private' : 'github-board-public', columns, render, { rows: true, version: isPrivate ? 2 : 3, stars: true, visibility: isPrivate });

const repoName = repo => repo.owner?.login?.toLowerCase() === user.toLowerCase() ? repo.name : repo.full_name || repo.name;
const compact = n => n >= 1000 ? `${Math.floor(n / 100) / 10}k` : String(n);
const nameHtml = name => /[-\/]/.test(name) ? name.split(/(?<=[-\/])/).map(part => `<span class="card-name-part">${esc(part)}</span>`).join('<wbr>') : esc(name);
function card(repo, isStarred) {
  const name = repoName(repo);
  const stars = isStarred && Number.isFinite(repo.stargazers_count) ? `<span class="repo-stars"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2.8 2.8 5.9 6.4.8-4.7 4.4 1.2 6.4-5.7-3.2-5.7 3.2 1.2-6.4-4.7-4.4 6.4-.8Z"/></svg>${compact(repo.stargazers_count)}<span class="sr-only"> stars</span></span>` : '';
  return `<li class="board-card">
        <div class="repo-art" data-art="${isStarred ? `starred/${esc(name)}` : esc(repo.name)}" aria-hidden="true"></div><div class="board-card-title"><span class="card-name${/[-\/]/.test(name) ? '' : ' card-name--single'}" data-tooltip="${esc(name)}">${nameHtml(name)}</span><span class="board-card-links"><button type="button" class="repo-link bookmark-toggle" data-bookmark="${esc(bookmarkKey(repo))}" aria-pressed="${bookmarks.includes(bookmarkKey(repo))}" aria-label="Bookmark ${esc(name)}" data-tooltip="Bookmark"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3.5h11a1 1 0 0 1 1 1V21L12 16.5 5.5 21V4.5a1 1 0 0 1 1-1Z"/></svg></button><span class="repo-gh"><a class="repo-link" href="${esc(repo.html_url)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(name)} on GitHub" title="GitHub repository"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 .9a11.1 11.1 0 0 0-3.51 21.63c.55.1.76-.24.76-.53v-2.08c-3.1.67-3.76-1.32-3.76-1.32-.5-1.28-1.23-1.62-1.23-1.62-1.01-.69.08-.68.08-.68 1.12.08 1.71 1.15 1.71 1.15 1 .1.78 1.8 2.65 1.37.1-.72.39-1.21.7-1.49-2.48-.28-5.09-1.24-5.09-5.51 0-1.22.44-2.21 1.15-2.99-.12-.28-.5-1.42.11-2.95 0 0 .94-.3 3.05 1.14a10.6 10.6 0 0 1 5.55 0c2.12-1.44 3.05-1.14 3.05-1.14.61 1.53.23 2.67.11 2.95.72.78 1.15 1.77 1.15 2.99 0 4.28-2.61 5.23-5.1 5.51.4.35.75 1.02.75 2.06V22c0 .29.2.63.77.52A11.1 11.1 0 0 0 12 .9Z"/></svg></a>${stars}</span>${!isStarred && /^https?:\/\//i.test(repo.homepage || '') ? `<a class="repo-link" href="${esc(repo.homepage)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(repo.name)} live site" title="Live site"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.25"/><path d="M2.9 12h18.2M12 2.75c2.3 2.5 3.5 5.58 3.5 9.25S14.3 18.75 12 21.25C9.7 18.75 8.5 15.67 8.5 12S9.7 5.25 12 2.75Z"/></svg></a>` : ''}</span></div>
        <p>${esc(repo.description || 'No description added yet.')}</p>
        <div class="board-card-meta"><span>${isStarred ? esc(repo.language || 'Starred') : [isPrivate && (repo.private ? 'Private' : 'Public'), repo.fork && 'Fork'].filter(Boolean).join(' · ')}</span><span>Last push ${repo.pushed_at ? new Date(repo.pushed_at).toLocaleDateString() : '—'}</span></div>
      </li>`;
}

function render() {
  const query = isSkillsCommand($('search').value) ? '' : $('search').value.trim().toLowerCase();
  const score = repo => searchScore(query, repoName(repo), repo.description, repo.language);
  const scores = new Map([...repositories, ...starred].map(repo => [repo, score(repo)]));
  const filtered = repositories.filter(repo => scores.get(repo) > 0);
  const filteredStarred = starred.filter(repo => scores.get(repo) > 0);
  const starredSet = new Set(starred);
  const starsOf = repo => starredSet.has(repo) ? repo.stargazers_count : undefined;
  const starredKeys = new Set(starred.map(bookmarkKey));
  const bookmarked = filtered.filter(repo => bookmarks.includes(bookmarkKey(repo)) && !starredKeys.has(bookmarkKey(repo)));
  $('repo-count').textContent = repositories.length;
  $('active-count').textContent = repositories.filter(repo => !repo.archived).length;
  $('archived-count').textContent = repositories.filter(repo => repo.archived).length;
  $('view-bookmarks').setAttribute('aria-pressed', view === 'bookmarks');
  $('view-starred').setAttribute('aria-pressed', view === 'starred');
  $('board').innerHTML = controls.ordered().filter(inView).map(column => {
    const { id, label, archived } = column;
    const items = controls.sort((column.starred ? (view === 'bookmarks' ? filteredStarred.filter(repo => bookmarks.includes(bookmarkKey(repo))) : filteredStarred) : column.bookmarked ? bookmarked : filtered).filter(repo => column.bookmarked || column.starred || !!repo.archived === archived), starsOf);
    if (query) items.sort((a, b) => scores.get(b) - scores.get(a));
    const empty = column.bookmarked ? (bookmarks.length ? 'No bookmarks to show here.' : 'No bookmarks yet. Use the bookmark on a card.') : column.starred && starredStatus === 'loading' ? 'Loading starred repositories…' : column.starred && starredStatus === 'error' ? 'Could not load starred repositories.' : column.starred ? (view === 'bookmarks' ? 'No bookmarked starred repositories to show.' : 'No starred repositories to show.') : 'No repositories in this column.';
    return `<section class="board-column" data-column="${id}" aria-label="${label} repositories">
      ${controls.heading(id, label, items.length)}
      <ul id="list-${id}" class="board-list" ${controls.collapsed(id) ? 'hidden' : ''}>${items.length ? items.map(repo => card(repo, starredSet.has(repo))).join('') :`<li class="list-empty">${empty}</li>`}</ul>
    </section>`;
  }).join('');
  controls.updateTabs();
  $('board').querySelectorAll('[data-art]').forEach(container => {
    const svg = illustrate(container.dataset.art, { commands: repositories.find(repo => repo.name === container.dataset.art)?.art || null });
    svg.classList.add('draw', 'small');
    container.append(svg);
  });
}

async function fetchDirect(url, keep) {
  const all = [];
  for (let page = 1; ; page++) {
    const response = await fetch(`${url}&page=${page}`);
    if (!response.ok) throw new Error('GitHub request failed');
    const batch = await response.json();
    if (!Array.isArray(batch)) throw new Error('Invalid GitHub response');
    all.push(...batch.filter(keep));
    if (batch.length < 100) break;
  }
  return { data: all, fetchedAt: new Date() };
}

async function fetchFeedOrDirect(url, direct, keep) {
  try { return await fetchFeed(url); } catch { return fetchDirect(direct, keep); }
}

async function fetchFeed(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Feed request failed');
  const data = await response.json();
  if (!Array.isArray(data)) throw new Error('Invalid feed response');
  const fetchedAt = Number(response.headers.get('X-Fetched-At'));
  return { data, fetchedAt: fetchedAt > 0 ? new Date(fetchedAt) : new Date() };
}

async function loadRepositories() {
  try {
    const feed = await fetchFeedOrDirect('/api/repos', `https://api.github.com/users/${user}/repos?per_page=100&sort=pushed`, repo => repo.owner?.login?.toLowerCase() === user.toLowerCase() && repo.private === false);
    repositories = feed.data;
    render();
    $('snapshot').textContent = `Updated ${feed.fetchedAt.toLocaleString()}`;
    $('announce').textContent = `Loaded ${repositories.length} public repositories.`;
  } catch {
    $('snapshot').textContent = 'Could not load repositories. Refresh to try again.';
    $('announce').textContent = 'Could not load repositories from GitHub.';
  }
}

async function loadStarred() {
  try {
    starred = (await fetchFeedOrDirect('/api/starred', `https://api.github.com/users/${user}/starred?per_page=100`, repo => repo.private === false)).data;
    starredStatus = 'ok';
  } catch {
    starredStatus = 'error';
  }
  render();
}
document.addEventListener('keydown', event => {
  if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'f') {
    event.preventDefault();
    $('search').focus();
  }
});
$('search').addEventListener('input', render);
$('view-bookmarks').addEventListener('click', () => { view = view === 'bookmarks' ? 'all' : 'bookmarks'; render(); });
$('view-starred').addEventListener('click', () => { view = view === 'starred' ? 'all' : 'starred'; render(); });
$('board').addEventListener('click', event => {
  const button = event.target.closest('[data-bookmark]');
  if (!button) return;
  const column = button.closest('[data-column]')?.dataset.column;
  const key = button.dataset.bookmark;
  bookmarks = bookmarks.includes(key) ? bookmarks.filter(item => item !== key) : [...bookmarks, key];
  saveBookmarks();
  render();
  const again = [...$('board').querySelectorAll('[data-bookmark]')].filter(item => item.dataset.bookmark === key);
  (again.find(item => item.closest('[data-column]')?.dataset.column === column) || again[0])?.focus();
});

const searchBox = $('search');
const isCommand = value => ['/skills', '/private'].includes(value.trim().toLowerCase());
addEventListener('pagehide', () => saveViewState(VIEW_KEY, { ...controls.view(), view, search: isCommand(searchBox.value) ? '' : searchBox.value.slice(0, 200), scrollY: Math.round(scrollY) }));
function restoreView(saved) {
  if (!saved) return 0;
  view = ['starred', 'bookmarks'].includes(saved.view) ? saved.view : 'all';
  searchBox.value = typeof saved.search === 'string' ? saved.search.slice(0, 200) : '';
  const column = columns.find(item => item.id === saved.focus);
  controls.restoreView({ sort: saved.sort, focus: column && inView(column) ? column.id : null, returnY: saved.returnY });
  return Number.isFinite(saved.scrollY) && saved.scrollY > 0 ? saved.scrollY : 0;
}
let pendingScroll = 0;
const applyScroll = () => { if (pendingScroll) scrollTo({ top: pendingScroll, behavior: 'instant' }); pendingScroll = 0; };
addEventListener('pageshow', event => {
  if (!event.persisted || $('index').hidden) return;
  pendingScroll = restoreView(takeViewState(VIEW_KEY, true));
  render();
  applyScroll();
});

async function start() {
  let config = { user: '', skillsUrl: '', privateUrl: '' };
  try { config = await loadConfig(); } catch (error) {
    if (!isPrivate) {
      $('snapshot').textContent = error.message === 'No user' ? 'GITHUB_USER is not set. See the README.' : 'Could not load the configuration. Refresh to try again.';
      return;
    }
  }
  user = config.user;
  skillsUrl = config.skillsUrl;
  // /private hides Skills / MCPs (they sit behind the PIN too). The header buttons show only where HIDE_NAV_LINKS is off (the open-source copy); a PIN must be configured for Private.
  if (skillsUrl && !isPrivate && config.navLinks) { $('skills-link').href = skillsUrl; $('skills-link').hidden = false; }
  if (config.privateUrl && !isPrivate && config.navLinks) { $('private-link').href = config.privateUrl; $('private-link').hidden = false; }
  pendingScroll = restoreView(takeViewState(VIEW_KEY));
  if (user) applyIdentity(user, `${user}’s ${isPrivate ? 'private ' : ''}GitHub board`);
  initSkillsCommand($('search'), $('snapshot'), isPrivate ? '' : config.skillsUrl);
  initBackControl(isPrivate, config.skillsUrl);
  render();
  if (isPrivate) {
    const { openPrivate, unlockPage } = await import('./private-app.js');
    repositories = await openPrivate();
    $('index').hidden = false;
    render();
    $('snapshot').textContent = `Updated ${new Date().toLocaleString()}`;
    $('announce').textContent = `Loaded ${repositories.length} repositories.`;
    unlockPage();
    await loadStarred();
  } else {
    await Promise.all([loadRepositories(), loadStarred()]);
  }
  applyScroll();
  syncBookmarks();
}
start();
