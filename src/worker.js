// Private repository data and the skills catalog stay server-side and require a configured PIN; one login cookie opens both.
const privateHeaders = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const reply = (message, status) => Response.json({ error: message }, { status, headers: privateHeaders });

async function matchesPin(value, secret) {
  const encoder = new TextEncoder();
  const [a, b] = await Promise.all([crypto.subtle.digest('SHA-256', encoder.encode(value)), crypto.subtle.digest('SHA-256', encoder.encode(secret))]);
  const x = new Uint8Array(a), y = new Uint8Array(b);
  let difference = 0;
  for (let i = 0; i < x.length; i++) difference |= x[i] ^ y[i];
  return difference === 0;
}

async function sessionSignature(expiry, secret) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const bytes = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(expiry));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
}
async function validSession(request, secret) {
  const cookie = request.headers.get('Cookie')?.split(';').map(part => part.trim()).find(part => part.startsWith('private_session='));
  const [expiry, signature] = (cookie?.slice('private_session='.length) || '').split('.');
  if (!/^\d+$/.test(expiry || '') || Number(expiry) <= Date.now() || Number(expiry) > Date.now() + 86400000 || !signature) return false;
  return matchesPin(signature, await sessionSignature(expiry, secret));
}
const wrongPin = env => reply(`Incorrect PIN.${env.PIN_HINT ? ` Hint: ${env.PIN_HINT}.` : ''}`, 401);
// One bucket per client IP, so one visitor cannot lock the owner out.
// IPv6 clients are bucketed by /64 (first four hextets) so one subscriber cannot rotate through addresses; IPv4 is unchanged.
function clientKey(request) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  if (!ip.includes(':')) return ip;
  const [head, tail = ''] = ip.toLowerCase().split('::');
  const first = head.split(':').filter(Boolean), last = tail.split(':').filter(Boolean);
  return [...first, ...Array(Math.max(0, 8 - first.length - last.length)).fill('0'), ...last].slice(0, 4).join(':');
}
const pinAttempt = (env, request) => env.PRIVATE_RATE_LIMITER.limit({ key: `private-pin:${clientKey(request)}` });
const sessionSecret = env => env.SESSION_SECRET || env.GH_REPOS_TOKEN || env.PRIVATE_PIN;
async function sessionCookie(secret, maxAge = 86400) {
  const expiry = String(Date.now() + 86400000);
  return `private_session=${maxAge ? `${expiry}.${await sessionSignature(expiry, secret)}` : ''}; Path=/api; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Strict`;
}
const skillsData = ['generated-motifs.json', 'library.json', 'drift.json'];
const skillsPublic = ['/skills/app.js', '/skills/style.css', '/skills/legend.js'];
async function repositories(env) {
  if (!env.GH_REPOS_TOKEN) return reply('Private repository access is not configured.', 503);
  const all = [];
  try {
    for (let page = 1; ; page++) {
      const response = await fetch(`https://api.github.com/user/repos?per_page=100&sort=pushed&page=${page}`, {
        headers: {
          Authorization: `Bearer ${env.GH_REPOS_TOKEN}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          'User-Agent': 'GitHub-LiveViewer',
        },
      });
      if (!response.ok) return reply('Could not load repositories from GitHub.', 502);
      const batch = await response.json();
      if (!Array.isArray(batch)) return reply('Could not load repositories from GitHub.', 502);
      all.push(...batch.filter(repo => repo.owner?.login?.toLowerCase() === env.GITHUB_USER.toLowerCase()).map(repo => ({
        name: repo.name, html_url: repo.html_url, homepage: repo.homepage, private: repo.private, archived: repo.archived,
        fork: repo.fork, description: repo.description, pushed_at: repo.pushed_at,
      })));
      if (batch.length < 100) break;
    }
    const parts = [env.PRIVATE_ART_1, env.PRIVATE_ART_2, env.PRIVATE_ART_3];
    if (parts.every(Boolean)) {
      const bytes = Uint8Array.from(atob(parts.join('')), char => char.charCodeAt(0));
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      const art = JSON.parse(await new Response(stream).text());
      for (const repo of all) {
        if (repo.private && Object.hasOwn(art, repo.name)) repo.art = art[repo.name];
      }
    }
    return Response.json({ repositories: all }, { headers: privateHeaders });
  } catch {
    return reply('Could not load repositories from GitHub.', 502);
  }
}

// Public GitHub data (repos and stars) is cached in the Worker so visitors never hit GitHub's per-IP limit.
const PUBLIC_TTL = 600;
const publicFeeds = {
  '/api/repos': { path: user => `users/${user}/repos?per_page=100&sort=pushed`, keep: (repo, user) => repo.owner?.login?.toLowerCase() === user.toLowerCase() && repo.private === false },
  '/api/starred': { path: user => `users/${user}/starred?per_page=100`, keep: repo => repo.private === false },
};
async function publicFeed(route, env, ctx) {
  const user = env.GITHUB_USER;
  if (!user || !/^[A-Za-z0-9-]{1,39}$/.test(user)) return reply('GITHUB_USER is missing or invalid.', 500);
  const feed = publicFeeds[route];
  const cache = caches.default;
  const key = new Request(`https://cache.internal/github-liveviewer/${route.slice(5)}/${user.toLowerCase()}`);
  const cached = await cache.match(key);
  const age = cached ? (Date.now() - Number(cached.headers.get('X-Fetched-At'))) / 1000 : Infinity;
  const send = (response) => {
    const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=60', 'X-Content-Type-Options': 'nosniff', 'X-Fetched-At': response.headers.get('X-Fetched-At') });
    return new Response(response.body, { headers });
  };
  if (cached && age < PUBLIC_TTL) return send(cached);
  try {
    const headers = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'github-liveviewer' };
    if (env.GITHUB_PUBLIC_TOKEN) headers.Authorization = `Bearer ${env.GITHUB_PUBLIC_TOKEN}`;
    const all = [];
    for (let page = 1; page <= 20; page++) {
      const response = await fetch(`https://api.github.com/${feed.path(user)}&page=${page}`, { headers });
      if (!response.ok) throw new Error('GitHub request failed');
      const batch = await response.json();
      if (!Array.isArray(batch)) throw new Error('Invalid GitHub response');
      all.push(...batch.filter(repo => feed.keep(repo, user)));
      if (batch.length < 100) break;
    }
    const fetchedAt = String(Date.now());
    // Kept for a day so a stale copy can be served if GitHub fails; freshness is decided by X-Fetched-At.
    const stored = new Response(JSON.stringify(all), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=86400', 'X-Fetched-At': fetchedAt } });
    ctx.waitUntil(cache.put(key, stored.clone()));
    return send(stored);
  } catch {
    if (cached) return send(cached);
    return reply('Could not load data from GitHub.', 502);
  }
}

const skillsOn = env => env.SKILLS_ENABLED === 'true';

// Cross-device bookmarks in KV: `public` holds {repos} (public repository keys), `private` holds {repos, skills}. Anonymous readers get `public` only; writes need the PIN session.
const isList = value => Array.isArray(value) && value.length <= 2000 && value.every(item => typeof item === 'string' && item.length <= 200);
async function bookmarks(request, env) {
  if (!env.BOOKMARKS) return reply('Bookmark sync is not configured.', 503);
  const signedIn = !!env.PRIVATE_PIN && await validSession(request, sessionSecret(env));
  try {
    if (request.method === 'GET') {
      const [open, closed] = await Promise.all([env.BOOKMARKS.get('public', 'json'), signedIn ? env.BOOKMARKS.get('private', 'json') : null]);
      return Response.json(signedIn ? { public: open || {}, private: closed || {} } : { public: open || {} }, { headers: privateHeaders });
    }
    if (request.method !== 'PUT') return reply('Method not allowed.', 405);
    if (!signedIn) return reply('PIN required.', 401);
    const body = await request.json().catch(() => null);
    const lists = { public: ['repos'], private: ['repos', 'skills'] };
    if (!body || Object.keys(body).some(key => !lists[key] || !body[key] || Object.keys(body[key]).some(name => !lists[key].includes(name) || !isList(body[key][name])))) return reply('Invalid bookmarks.', 400);
    for (const key of Object.keys(body)) await env.BOOKMARKS.put(key, JSON.stringify({ ...(await env.BOOKMARKS.get(key, 'json')), ...body[key] }));
    return Response.json({ ok: true }, { headers: privateHeaders });
  } catch {
    return reply('Bookmark storage failed.', 502);
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    let path;
    try { path = decodeURIComponent(url.pathname); } catch { return reply('Invalid path.', 400); }
    if (path === '/api/config') {
      if (request.method !== 'GET') return reply('Method not allowed.', 405);
      if (!/^[A-Za-z0-9-]{1,39}$/.test(env.GITHUB_USER || '')) return reply('GITHUB_USER is missing or invalid.', 500);
      return Response.json({ user: env.GITHUB_USER, skillsUrl: skillsOn(env) ? '/skills' : '', privateUrl: env.PRIVATE_PIN ? '/private' : '', navLinks: env.HIDE_NAV_LINKS !== 'true' }, { headers: privateHeaders });
    }
    if (path === '/api/bookmarks') return bookmarks(request, env);
    if (path === '/api/private/repositories') {
      if (request.method !== 'GET') return reply('Method not allowed.', 405);
      if (!env.PRIVATE_PIN || !env.PRIVATE_RATE_LIMITER) return reply('Private access is not configured.', 503);
      if (!env.GH_REPOS_TOKEN) return reply('Private repository access is not configured.', 503);
      if (await validSession(request, sessionSecret(env))) return repositories(env);
      const pin = request.headers.get('X-Private-Pin');
      if (!pin) return reply('PIN required.', 401);
      const limit = await pinAttempt(env, request);
      if (!limit.success) return reply('Too many attempts. Please try again later.', 429);
      if (!await matchesPin(pin, env.PRIVATE_PIN)) return wrongPin(env);
      const response = await repositories(env);
      if (!response.ok) return response;
      const headers = new Headers(response.headers);
      headers.append('Set-Cookie', await sessionCookie(sessionSecret(env)));
      return new Response(response.body, { status: response.status, headers });
    }
    if (path === '/api/private/login') {
      if (request.method !== 'POST') return reply('Method not allowed.', 405);
      if (!env.PRIVATE_PIN || !env.PRIVATE_RATE_LIMITER) return reply('Private access is not configured.', 503);
      const pin = request.headers.get('X-Private-Pin');
      if (!pin || pin.length > 128) return reply('PIN required.', 401);
      const limit = await pinAttempt(env, request);
      if (!limit.success) return reply('Too many attempts. Please try again later.', 429);
      if (!await matchesPin(pin, env.PRIVATE_PIN)) return wrongPin(env);
      return Response.json({ ok: true }, { headers: { ...privateHeaders, 'Set-Cookie': await sessionCookie(sessionSecret(env)) } });
    }
    if (path === '/api/private/logout') {
      if (request.method !== 'POST') return reply('Method not allowed.', 405);
      return Response.json({ ok: true }, { headers: { ...privateHeaders, 'Set-Cookie': await sessionCookie('', 0) } });
    }
    if (path.startsWith('/api/private/skills/')) {
      const name = path.slice('/api/private/skills/'.length);
      if (!skillsOn(env) || !skillsData.includes(name)) return reply('Not found.', 404);
      if (request.method !== 'GET') return reply('Method not allowed.', 405);
      if (!env.PRIVATE_PIN) return reply('Private access is not configured.', 503);
      if (!await validSession(request, sessionSecret(env))) return reply('PIN required.', 401);
      url.pathname = `/skills/data/${name}`;
      const response = await env.ASSETS.fetch(new Request(url, request));
      return new Response(response.body, { status: response.status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...privateHeaders } });
    }
    if (Object.hasOwn(publicFeeds, path)) {
      if (request.method !== 'GET') return reply('Method not allowed.', 405);
      return publicFeed(path, env, ctx);
    }
    const privatePage = path === '/private' || path === '/private/' || path === '/private.html';
    if (privatePage) {
      if (request.method !== 'GET') return reply('Method not allowed.', 405);
      url.pathname = '/private.html';
      const response = await env.ASSETS.fetch(new Request(url, request));
      const headers = new Headers(response.headers);
      for (const [name, value] of Object.entries(privateHeaders)) headers.set(name, value);
      return new Response(response.body, { status: response.status, headers });
    }
    if (path === '/skills' || path === '/skills/' || path === '/skills.html') {
      if (!skillsOn(env)) return new Response('Not found', { status: 404 });
      if (request.method !== 'GET') return reply('Method not allowed.', 405);
      url.pathname = '/skills.html';
      return env.ASSETS.fetch(new Request(url, request));
    }
    if (skillsPublic.includes(url.pathname) && !skillsOn(env)) return new Response('Not found', { status: 404 });
    const publicAssets = ['/', '/index.html', '/app.js', '/style.css', '/illustrations.js', '/sketch.js', '/active-art.js', '/archived-art.js', '/generated-art.js', '/private-app.js', '/board-controls.js', '/search.js', '/private-shortcut.js', '/lock.js', '/lock.css', '/bookmark-sync.js', '/favicon.svg', ...skillsPublic];
    if (!publicAssets.includes(url.pathname)) return new Response('Not found', { status: 404 });
    if (url.pathname === '/') { url.pathname = '/index.html'; return env.ASSETS.fetch(new Request(url, request)); }
    return env.ASSETS.fetch(request);
  },
};
