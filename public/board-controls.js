// Per-device board preferences contain column IDs and display options only.
// options.version: bump to reset saved layout once (the sort choice is kept); boards that never pass one are never reset.
// options.stars: add the Most/Fewest stars sorts; cards without a star count keep the recent order.
// options.visibility: add Public first / Private first sorts (grouped inside each row, recent order within a group); /private only.
// options.rows: full-width rows; focus dims the other rows instead of hiding them.
export function createBoardControls(board, key, columns, render, { rows = false, version = 0, stars = false, visibility = false } = {}) {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch {}
  if (version && saved.version !== version) saved = { sort: saved.sort };
  const ids = columns.map(column => column.id);
  const sorts = ['recent', 'name', 'oldest', ...(stars ? ['stars', 'fewest'] : []), ...(visibility ? ['public', 'private'] : [])];
  const state = {
    order: [...(Array.isArray(saved.order) ? saved.order.filter((id, i, all) => ids.includes(id) && all.indexOf(id) === i) : []), ...ids.filter(id => !saved.order?.includes?.(id))],
    collapsed: Array.isArray(saved.collapsed) ? saved.collapsed.filter(id => ids.includes(id)) : [],
    hidden: saved.hidden && typeof saved.hidden === 'object' && !Array.isArray(saved.hidden) ? saved.hidden : {},
    sort: sorts.includes(saved.sort) ? saved.sort : 'recent',
    sizes: saved.sizes && typeof saved.sizes === 'object' && !Array.isArray(saved.sizes) ? saved.sizes : {},
    ...(version ? { version } : {})
  };
  // Focus is a view state only: never saved, so a reload returns to all columns.
  let focused = null, returnY = 0;
  const persist = () => { try { localStorage.setItem(key, JSON.stringify(state)); } catch {} };
  const tabHost = document.createElement('div');
  tabHost.className = 'board-hidden-tabs';
  document.body.append(tabHost);
  const motion = { duration: 240, easing: 'cubic-bezier(.23,1,.32,1)' };
  const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  function transition(update, { hidden, restored, collapse, keyboard = false } = {}) {
    const before = new Map([...board.querySelectorAll('.board-column')].map(section => [section.dataset.column, section.getBoundingClientRect()]));
    let ghost, closingList;
    if (collapse && !keyboard && !reducedMotion()) {
      const list = board.querySelector(`[data-column="${collapse}"] .board-list:not([hidden])`);
      if (list) closingList = list.cloneNode(true);
    }
    if (hidden && !keyboard && !reducedMotion()) {
      const source = board.querySelector(`[data-column="${hidden.id}"]`), rect = before.get(hidden.id);
      if (source && rect) {
        ghost = source.cloneNode(true);
        Object.assign(ghost.style, { position: 'fixed', left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px`, margin: '0', zIndex: '19', pointerEvents: 'none', overflow: 'hidden' });
        ghost.inert = true;
        ghost.setAttribute('aria-hidden', 'true');
        document.body.append(ghost);
        const distance = hidden.side === 'left' ? -rect.right : innerWidth - rect.left;
        ghost.animate([{ transform: 'translateX(0)', opacity: 1 }, { transform: `translateX(${distance}px)`, opacity: 0 }], motion).finished.finally(() => ghost.remove());
      }
    }
    update();
    if (keyboard || reducedMotion()) return;
    for (const section of board.querySelectorAll('.board-column')) {
      const rect = section.getBoundingClientRect(), old = before.get(section.dataset.column);
      if (restored && section.dataset.column === restored.id) {
        const distance = restored.side === 'left' ? -rect.right : innerWidth - rect.left;
        section.animate([{ transform: `translateX(${distance}px)`, opacity: 0 }, { transform: 'translateX(0)', opacity: 1 }], motion);
      } else if (old) {
        const dx = old.left - rect.left, dy = old.top - rect.top;
        if (dx || dy) section.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0, 0)' }], motion);
        if (collapse === section.dataset.column && Math.abs(old.height - rect.height) > 1) {
          section.style.overflow = 'hidden';
          const list = section.querySelector('.board-list');
          if (closingList) {
            closingList.inert = true;
            closingList.setAttribute('aria-hidden', 'true');
            section.append(closingList);
            closingList.animate([{ opacity: 1 }, { opacity: 0 }], motion);
          } else if (list && !list.hidden) {
            list.animate([{ opacity: 0 }, { opacity: 1 }], motion);
          }
          const animation = section.animate([{ height: `${old.height}px` }, { height: `${rect.height}px` }], motion);
          animation.finished.finally(() => { closingList?.remove(); section.style.overflow = ''; });
        }
      }
    }
  }
  const tip = document.createElement('div');
  tip.className = 'board-tip';
  tip.setAttribute('role', 'tooltip');
  document.body.append(tip);
  let tipTimer;
  const hideTip = () => { clearTimeout(tipTimer); tip.classList.remove('show'); };
  function showTip(el, point) {
    if (!el.isConnected) return;
    clearTimeout(tipTimer);
    tip.textContent = el.dataset.tooltip;
    tip.style.left = tip.style.top = '0px';
    let r = el.getBoundingClientRect();
    // Restore tabs only peek; anchor to where they sit once revealed.
    if (el.classList.contains('board-return')) r = new DOMRect(el.classList.contains('board-return-left') ? 0 : innerWidth - r.width, r.top, r.width, r.height);
    const resizing = el.classList.contains('board-resize');
    if (resizing) {
      const x = point ? point.x : r.left + r.width / 2, y = point ? point.y : Math.min(Math.max(r.top + r.height / 2, 0), innerHeight);
      r = new DOMRect(x, y, 0, 14);
    }
    const t = tip.getBoundingClientRect(), gap = 8, edge = 4;
    let y = r.bottom + gap;
    if (y + t.height > innerHeight - edge) y = r.top - t.height - gap;
    tip.style.left = `${Math.min(Math.max(r.left + r.width / 2 - t.width / 2, edge), Math.max(edge, innerWidth - t.width - edge))}px`;
    tip.style.top = `${Math.min(Math.max(y, edge), Math.max(edge, innerHeight - t.height - edge))}px`;
    tip.classList.add('show');
  }
  const tipTarget = event => event.target.closest?.('[data-tooltip]');
  document.addEventListener('pointerover', event => {
    const el = tipTarget(event);
    if (el && event.pointerType !== 'touch') showTip(el, { x: event.clientX, y: event.clientY });
  });
  document.addEventListener('pointerout', event => { if (tipTarget(event) && event.pointerType !== 'touch') hideTip(); });
  document.addEventListener('focusin', event => {
    const el = tipTarget(event);
    if (el && el.matches(':focus-visible')) showTip(el);
  });
  document.addEventListener('focusout', event => { if (tipTarget(event)) hideTip(); });
  document.addEventListener('pointerdown', event => {
    const el = tipTarget(event);
    if (event.pointerType !== 'touch' || !el) { hideTip(); return; }
    showTip(el, { x: event.clientX, y: event.clientY });
    tipTimer = setTimeout(hideTip, 2500);
  });
  document.addEventListener('keydown', event => { if (event.key === 'Escape') hideTip(); });
  addEventListener('scroll', hideTip, { capture: true, passive: true });
  addEventListener('resize', hideTip);
  const MIN_WIDTH = 220;
  const boardMetrics = () => {
    const style = getComputedStyle(board);
    const content = board.clientWidth - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0);
    return { content, gap: parseFloat(style.columnGap) || 0 };
  };
  // Collapsed columns only lose height, so they still count; below 701px columns stack.
  function maxColumnWidth() {
    const { content, gap } = boardMetrics();
    if (!matchMedia('(min-width:701px)').matches) return Math.max(MIN_WIDTH, content);
    const others = Math.max(0, board.querySelectorAll('[data-column]').length - 1);
    return Math.max(MIN_WIDTH, Math.floor(Math.min(content, content - others * (MIN_WIDTH + gap))));
  }
  // The saved value is kept as the user's intent and only clamped for display, so it recovers when the board grows.
  function layout(priority) {
    const sections = [...board.querySelectorAll('[data-column]')];
    if (rows) {
      board.classList.add('board-rows');
      board.classList.toggle('board-dim', !!focused);
      sections.forEach(section => { section.style.flex = ''; section.classList.toggle('is-focus', section.dataset.column === focused); });
      return;
    }
    board.classList.toggle('board-focus', !!focused);
    if (focused) {
      board.classList.remove('board-nowrap');
      sections.forEach(section => { section.style.flex = ''; });
      return;
    }
    const desktop = matchMedia('(min-width:701px)').matches;
    const { content, gap } = boardMetrics(), cap = maxColumnWidth();
    const widths = sections.map(section => {
      const id = section.dataset.column, size = state.sizes[id] || {};
      const fallback = columns.find(item => item.id === id).defaultWidth;
      const width = Number.isFinite(size.width) ? size.width : Number.isFinite(fallback) && desktop ? fallback : null;
      return width === null ? null : Math.min(cap, Math.max(MIN_WIDTH, width));
    });
    const oneRow = desktop && sections.length * (MIN_WIDTH + gap) - gap <= content;
    board.classList.toggle('board-nowrap', oneRow);
    if (oneRow) {
      const total = widths.reduce((sum, width) => sum + (width ?? MIN_WIDTH), 0) + (sections.length - 1) * gap;
      let excess = total - content;
      const give = sections.map((section, i) => widths[i] !== null && section.dataset.column !== priority ? widths[i] - MIN_WIDTH : 0);
      const room = give.reduce((sum, value) => sum + value, 0);
      if (excess > 0 && room > 0) {
        excess = Math.min(excess, room);
        sections.forEach((section, i) => { if (give[i]) widths[i] -= excess * give[i] / room; });
      }
    }
    sections.forEach((section, i) => { section.style.flex = widths[i] === null ? '' : `0 1 ${Math.floor(widths[i])}px`; });
  }
  addEventListener('resize', () => layout());
  addEventListener('orientationchange', () => layout());
  function setFocus(next, keyboard) {
    const entering = next && !focused;
    if (rows && entering) returnY = window.scrollY;
    focused = next;
    transition(render, { keyboard });
    if (!rows) return;
    const behavior = reducedMotion() ? 'auto' : 'smooth';
    if (next) board.querySelector(`[data-column="${next}"]`)?.scrollIntoView({ block: 'start', behavior });
    else window.scrollTo({ top: returnY, behavior });
  }
  function updateTabs() {
    for (const section of board.querySelectorAll('[data-column]')) {
      const id = section.dataset.column;
      for (const edge of ['left', 'right']) {
        const handle = document.createElement('button');
        handle.type = 'button';
        handle.className = `board-resize board-resize-${edge}`;
        handle.dataset.edge = edge;
        handle.setAttribute('aria-label', `Resize ${columns.find(item => item.id === id).label} column ${edge} edge`);
        handle.dataset.tooltip = 'Resize column edge';
        section.append(handle);
      }
    }
    // The first and last rows on screen cannot move further.
    const shown = [...board.querySelectorAll('[data-column]')];
    shown.forEach((section, i) => {
      if (i === 0) section.querySelector('[data-action="move"][data-direction="-1"]').disabled = true;
      if (i === shown.length - 1) section.querySelector('[data-action="move"][data-direction="1"]').disabled = true;
    });
    layout();
    tabHost.hidden = !!focused;
    tabHost.replaceChildren();
    for (const id of state.order) {
      if (!['left', 'right'].includes(state.hidden[id])) continue;
      const column = columns.find(item => item.id === id);
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.column = id;
      button.className = `board-return board-return-${state.hidden[id]}`;
      button.textContent = column.label;
      button.setAttribute('aria-label', `Show ${column.label} column`);
      button.dataset.tooltip = 'Show hidden column';
      button.addEventListener('click', event => {
        const side = state.hidden[id];
        delete state.hidden[id];
        persist();
        transition(render, { restored: { id, side }, keyboard: event.detail === 0 });
        board.querySelector(`[data-column="${id}"] [data-action="hide"]`)?.focus();
      });
      tabHost.append(button);
    }
  }
  board.addEventListener('click', event => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const section = button.closest('[data-column]');
    if (!section) return;
    const id = section.dataset.column;
    if (button.dataset.action === 'collapse') {
      state.collapsed = state.collapsed.includes(id) ? state.collapsed.filter(item => item !== id) : [...state.collapsed, id];
      persist(); transition(render, { collapse: id, keyboard: event.detail === 0 });
      board.querySelector(`[data-column="${id}"] [data-action="collapse"]`)?.focus();
    } else if (button.dataset.action === 'focus') {
      setFocus(focused === id ? null : id, event.detail === 0);
      board.querySelector(`[data-column="${id}"] [data-action="focus"]`)?.focus();
    } else if (button.dataset.action === 'move') {
      // Swap with the next row that is on screen: rows hidden or left out of this view are skipped.
      const shown = [...board.querySelectorAll('[data-column]')].map(item => item.dataset.column), index = state.order.indexOf(id), direction = Number(button.dataset.direction);
      let next = index + direction;
      while (next >= 0 && next < state.order.length && !shown.includes(state.order[next])) next += direction;
      if (next < 0 || next >= state.order.length) return;
      [state.order[index], state.order[next]] = [state.order[next], state.order[index]];
      persist(); transition(render, { keyboard: event.detail === 0 });
      board.querySelector(`[data-column="${id}"] [data-action="move"][data-direction="${button.dataset.direction}"]`)?.focus();
    } else if (button.dataset.action === 'hide') {
      const rect = section.getBoundingClientRect();
      const side = rect.left + rect.width / 2 < innerWidth / 2 ? 'left' : 'right';
      state.hidden[id] = side;
      persist();
      transition(render, { hidden: { id, side }, keyboard: event.detail === 0 });
      const tab = tabHost.querySelector(`[data-column="${id}"]`);
      if (tab && !reducedMotion()) { tab.classList.add('hide-glow'); tab.addEventListener('animationend', () => tab.classList.remove('hide-glow'), { once: true }); }
      tab?.focus();
    }
  });
  function resize(section, edge, delta) {
    const current = state.sizes[section.dataset.column] || {};
    const starting = section.getBoundingClientRect().width;
    const value = Math.round(Math.min(maxColumnWidth(), Math.max(MIN_WIDTH, starting + (edge === 'left' ? -delta : delta))));
    state.sizes[section.dataset.column] = { ...current, width: value };
    layout(section.dataset.column);
    // Pointer distance actually consumed, so a clamped drag resumes only when the pointer returns to the edge.
    return (value - starting) * (edge === 'left' ? -1 : 1);
  }
  board.addEventListener('pointerdown', event => {
    const handle = event.target.closest('.board-resize');
    if (!handle || event.button !== 0) return;
    const section = handle.closest('[data-column]'), edge = handle.dataset.edge;
    event.preventDefault();
    handle.setPointerCapture(event.pointerId);
    let previous = event.clientX;
    const move = e => { previous += resize(section, edge, e.clientX - previous); };
    const finish = () => { handle.removeEventListener('pointermove', move); persist(); };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', finish, { once: true });
    handle.addEventListener('pointercancel', finish, { once: true });
  });
  board.addEventListener('keydown', event => {
    const handle = event.target.closest('.board-resize');
    if (!handle) return;
    const delta = event.key === 'ArrowLeft' ? -16 : event.key === 'ArrowRight' ? 16 : 0;
    if (!delta) return;
    event.preventDefault();
    resize(handle.closest('[data-column]'), handle.dataset.edge, delta);
    persist();
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !focused || event.defaultPrevented) return;
    const id = focused;
    setFocus(null, true);
    board.querySelector(`[data-column="${id}"] [data-action="focus"]`)?.focus();
  });
  const sort = document.createElement('label');
  sort.className = 'board-sort';
  sort.innerHTML = 'Sort <select aria-label="Sort repositories"><option value="recent">Recently pushed</option><option value="name">Name A–Z</option><option value="oldest">Oldest push</option>' + (stars ? '<option value="stars">Most stars</option><option value="fewest">Fewest stars</option>' : '') + (visibility ? '<option value="public">Public first</option><option value="private">Private first</option>' : '') + '</select>';
  const select = sort.querySelector('select');
  select.value = state.sort;
  select.addEventListener('change', () => { state.sort = select.value; persist(); render(); });
  board.previousElementSibling.append(sort);
  return {
    ordered: () => state.order.filter(id => focused && !rows ? id === focused : !state.hidden[id]).map(id => columns.find(column => column.id === id)),
    sort(items, starsOf = () => undefined) {
      const pushed = item => Date.parse(item.pushed_at) || 0;
      const byRecent = (a, b) => pushed(b) - pushed(a);
      if (state.sort === 'stars' || state.sort === 'fewest') {
        const sign = state.sort === 'stars' ? -1 : 1, count = item => Number.isFinite(starsOf(item)) ? starsOf(item) : null;
        return items.sort((a, b) => (count(a) === null) - (count(b) === null) || (count(a) === null ? 0 : sign * (count(a) - count(b))) || byRecent(a, b));
      }
      if (state.sort === 'public' || state.sort === 'private') {
        const sign = state.sort === 'public' ? 1 : -1, kind = item => item.private ? 1 : 0;
        return items.sort((a, b) => sign * (kind(a) - kind(b)) || byRecent(a, b));
      }
      return items.sort((a, b) => state.sort === 'name' ? a.name.localeCompare(b.name) : state.sort === 'oldest' ? pushed(a) - pushed(b) : byRecent(a, b));
    },
    view: () => ({ sort: state.sort, focus: focused, returnY }),
    restoreView(saved) {
      if (sorts.includes(saved.sort)) { state.sort = saved.sort; select.value = saved.sort; }
      if (ids.includes(saved.focus)) { focused = saved.focus; returnY = Number.isFinite(saved.returnY) ? saved.returnY : 0; }
    },
    heading(id, label, count) {
      const collapsed = focused !== id && state.collapsed.includes(id), isFocus = focused === id;
      const unit = rows ? 'row' : 'column', held = isFocus && !rows, [before, after] = rows ? ['↑', '↓'] : ['←', '→'], [earlier, later] = rows ? ['up', 'down'] : ['left', 'right'];
      return `<div class="board-heading"><h3>${label}</h3><span>${count}</span><div class="board-actions" aria-label="${label} ${unit} controls"><button type="button" data-action="move" data-direction="-1" aria-label="Move ${label} earlier" data-tooltip="Move ${unit} ${earlier}" ${held ? 'disabled' : ''}>${before}</button><button type="button" data-action="move" data-direction="1" aria-label="Move ${label} later" data-tooltip="Move ${unit} ${later}" ${held ? 'disabled' : ''}>${after}</button><span class="board-actions-spacer"></span><button type="button" data-action="focus" aria-pressed="${isFocus}" aria-label="Focus ${label} ${unit}" data-tooltip="${isFocus ? `Back to all ${unit}s` : `Focus this ${unit}`}"><svg viewBox="0 0 24 24" aria-hidden="true">${isFocus ? '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.35-4.35M8 11h6"/>' : '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.35-4.35M8 11h6M11 8v6"/>'}</svg></button><button type="button" data-action="collapse" ${isFocus ? 'disabled' : ''} aria-expanded="${!collapsed}" aria-controls="list-${id}" aria-label="${collapsed ? 'Expand' : 'Collapse'} ${label} column" data-tooltip="${collapsed ? 'Expand this column' : 'Collapse this column'}"><svg viewBox="0 0 24 24" aria-hidden="true">${collapsed ? '<path d="M9 15 4 20m0 0v-5m0 5h5M15 9l5-5m0 0h-5m5 0v5"/>' : '<path d="m4 20 5-5m0 0H4m5 0v5M20 4l-5 5m0 0V4m0 5h5"/>'}</svg></button><button type="button" data-action="hide" ${isFocus ? 'disabled' : ''} aria-label="Hide ${label} column" data-tooltip="Hide this column"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.5 10.5a2.2 2.2 0 0 0 3 3M9.5 5.4A11 11 0 0 1 12 5c5.5 0 9.5 7 9.5 7a16 16 0 0 1-3.1 3.8M6.1 6.3A16.4 16.4 0 0 0 2.5 12s4 7 9.5 7a10 10 0 0 0 3-.5"/></svg></button></div></div>`;
    },
    collapsed: id => focused !== id && state.collapsed.includes(id),
    updateTabs
  };
}

// Targets come from a fixed map, never from the query string.
export function initBackControl(isPrivate, skillsUrl) {
  const BACK_FROM = skillsUrl ? { skills: { href: skillsUrl, label: 'Back to Skills' } } : {};
  const header = document.querySelector('header.top');
  if (!header) return;
  let from = new URLSearchParams(window.location.search).get('from');
  try {
    if (Object.hasOwn(BACK_FROM, from)) sessionStorage.setItem('github-back-from', from);
    else if (from === null && !isPrivate) from = sessionStorage.getItem('github-back-from');
  } catch {}
  const target = Object.hasOwn(BACK_FROM, from) ? BACK_FROM[from] : isPrivate ? { href: '/?from=private', label: 'Back to public' } : null;
  if (!target) return;
  const link = document.createElement('a');
  link.className = 'back-tab';
  link.href = target.href;
  link.dataset.tooltip = target.label;
  link.setAttribute('aria-label', target.label);
  link.innerHTML = '<span></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5m6-6-6 6 6 6"/></svg>';
  link.firstChild.textContent = target.label;
  header.prepend(link);
}

// Identity comes from the Worker (/api/config), so a fork only changes wrangler.jsonc.
export async function loadConfig() {
  const config = await (await fetch('/api/config')).json();
  if (typeof config.user !== 'string' || !config.user) throw new Error('No user');
  return { user: config.user, skillsUrl: typeof config.skillsUrl === 'string' ? config.skillsUrl : '', privateUrl: typeof config.privateUrl === 'string' ? config.privateUrl : '', navLinks: config.navLinks !== false };
}
export function applyIdentity(user, title) {
  document.title = title;
  document.getElementById('user-name').textContent = user;
  document.getElementById('profile-link').href = `https://github.com/${encodeURIComponent(user)}`;
  document.querySelector('a.mark').setAttribute('aria-label', `${user} GitHub index`);
}

export function saveViewState(key, state) {
  try { sessionStorage.setItem(key, JSON.stringify(state)); } catch {}
}
// Returned only when the page was entered by coming back.
export function takeViewState(key, returned = false) {
  let raw = null;
  try { raw = sessionStorage.getItem(key); sessionStorage.removeItem(key); } catch {}
  const from = new URLSearchParams(location.search).get('from');
  const back = returned || ['skills', 'private'].includes(from) || performance.getEntriesByType?.('navigation')[0]?.type === 'back_forward';
  if (!raw || !back) return null;
  try { const state = JSON.parse(raw); return state && typeof state === 'object' && !Array.isArray(state) ? state : null; } catch { return null; }
}
