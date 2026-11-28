// The PIN gate and the private data request for /private. The board itself is app.js, shared with `/`.
import { showLock, unlockPage } from './lock.js';
let repositories = [];
document.getElementById('snapshot').innerHTML = '<svg class="lock-ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>Private board<span class="sr-only"> Locked</span>';

async function login(pin) {
  try {
    const response = await fetch('/api/private/login', { method: 'POST', cache: 'no-store', headers: { 'X-Private-Pin': pin } });
    if (response.status === 401) return (await response.json().catch(() => null))?.error || 'Incorrect PIN.';
    if (response.status === 429) return 'Too many attempts. Please try again later.';
    if (response.status === 503) return 'Private access is not configured yet.';
    if (!response.ok) throw new Error('Login failed');
    return '';
  } catch { return 'Could not sign in. Please try again.'; }
}
async function loadRepositories(pin) {
  try {
    const response = await fetch('/api/private/repositories', { cache: 'no-store', headers: pin ? { 'X-Private-Pin': pin } : {} });
    if (response.status === 401) return (await response.json().catch(() => null))?.error || 'Incorrect PIN.';
    if (response.status === 429) return 'Too many attempts. Please try again later.';
    if (response.status === 503) return 'Private repository access is not configured yet.';
    if (!response.ok) throw new Error('Repository request failed');
    const payload = await response.json();
    if (!payload || !Array.isArray(payload.repositories) || !payload.repositories.every(repo => repo && typeof repo.name === 'string' && typeof repo.html_url === 'string' && typeof repo.private === 'boolean' && typeof repo.archived === 'boolean')) throw new Error('Invalid repository response');
    repositories = payload.repositories;
    return '';
  } catch {
    return 'Could not load repositories. Please try again later.';
  }
}
// Resolves with the repositories once the PIN (or a valid session cookie) has opened the page. The caller draws the board, then calls unlockPage.
export async function openPrivate() {
  sessionStorage.removeItem('private-pin');
  if (await loadRepositories()) {
    // The PIN check is quick; the repository list comes from GitHub and is slow. Start it once the cookie is set so it loads while the lock animation plays.
    let pending;
    await showLock(async pin => {
      const message = await login(pin);
      if (!message) pending = loadRepositories();
      return message;
    });
    if (await pending) await showLock(loadRepositories);
  }
  return repositories;
}
export { unlockPage };
