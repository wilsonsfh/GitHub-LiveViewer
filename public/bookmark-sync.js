// Cross-device bookmarks. localStorage stays the offline cache; /api/bookmarks (Workers KV) is merged in on load and rewritten on each toggle.
// The server returns `private` only to a browser holding the PIN session, and only that browser may write; anyone else just reads `public`.
let writable = false;
export const union = (...lists) => [...new Set(lists.flat())];
export async function pullBookmarks() {
  try {
    const response = await fetch('/api/bookmarks', { cache: 'no-store' });
    const data = response.ok ? await response.json() : null;
    writable = !!data?.private;
    return data && typeof data === 'object' ? data : null;
  } catch { return null; }
}
export async function pushBookmarks(body) {
  if (!writable) return;
  try { await fetch('/api/bookmarks', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); } catch {}
}
