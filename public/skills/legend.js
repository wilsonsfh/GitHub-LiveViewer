const bookmarkButton = document.getElementById('bookmarks-view');
if (bookmarkButton && !document.getElementById('library-legend')) {
  const button = document.createElement('button');
  button.id = 'library-legend';
  button.className = bookmarkButton.className;
  button.type = 'button';
  button.setAttribute('aria-label', 'Legend');
  button.setAttribute('aria-haspopup', 'dialog');
  button.dataset.tooltip = 'Legend';
  button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="4.5" r="2.2"/><path d="M11 4.5h11M11 12h11M11 19.5h11"/><rect x="2.8" y="9.8" width="4.4" height="4.4"/><path d="m5 17 2.5 4H2.5Z"/></svg>';

  const dialog = document.createElement('dialog');
  dialog.id = 'library-legend-dialog';
  dialog.setAttribute('aria-labelledby', 'legend-title');
  dialog.innerHTML = `<style>
    #library-legend-dialog{width:min(620px,calc(100vw - 32px));max-height:min(80vh,680px);padding:0;border:1px solid var(--line);border-radius:12px 6px/7px 12px;background:var(--paper);color:var(--ink)}
    #library-legend-dialog::backdrop{background:#1b161288}
    #library-legend-dialog .legend-head{display:flex;align-items:center;justify-content:space-between;padding:16px 20px;border-bottom:1px solid var(--line)}
    #library-legend-dialog h2{margin:0;font:500 24px/1.1 var(--serif)}
    #library-legend-dialog .legend-close{width:40px;height:40px;border:1px solid var(--line);border-radius:50%;background:none;color:var(--ink);font:22px var(--sans);cursor:pointer}
    #library-legend-dialog .legend-tabs{display:flex;gap:4px;overflow-x:auto;padding:0 16px;border-bottom:1px solid var(--line)}
    #library-legend-dialog .legend-tab{flex:none;min-height:44px;padding:0 10px;border:0;border-bottom:2px solid transparent;background:none;color:var(--muted);font:600 13px var(--sans);cursor:pointer}
    #library-legend-dialog .legend-tab[aria-selected=true]{border-bottom-color:var(--red);color:var(--ink)}
    #library-legend-dialog .legend-panel{min-height:150px;padding:20px;font:15px/1.6 var(--sans)}
    #library-legend-dialog .legend-panel h3{margin:0 0 8px;font:500 22px/1.2 var(--serif)}
    #library-legend-dialog .legend-panel p{margin:0;color:var(--muted)}
    #library-legend:focus-visible,#library-legend-dialog :focus-visible{outline:2px solid var(--red);outline-offset:2px}
    @media(max-width:600px){#library-legend-dialog .legend-head{padding:12px 14px}#library-legend-dialog .legend-panel{padding:16px}}
  </style>
  <div class="legend-head"><h2 id="legend-title">Legend</h2><button class="legend-close" type="button" aria-label="Close legend">×</button></div>
  <div class="legend-tabs" role="tablist" aria-label="Tool tabs">
    <button class="legend-tab" id="legend-tab-overall" role="tab" aria-selected="true" aria-controls="legend-panel" tabindex="0">Overall</button>
    <button class="legend-tab" id="legend-tab-claude" role="tab" aria-selected="false" aria-controls="legend-panel" tabindex="-1">Claude</button>
    <button class="legend-tab" id="legend-tab-codex" role="tab" aria-selected="false" aria-controls="legend-panel" tabindex="-1">Codex</button>
    <button class="legend-tab" id="legend-tab-manus" role="tab" aria-selected="false" aria-controls="legend-panel" tabindex="-1">Manus</button>
    <button class="legend-tab" id="legend-tab-shared" role="tab" aria-selected="false" aria-controls="legend-panel" tabindex="-1">Shared</button>
    <button class="legend-tab" id="legend-tab-project" role="tab" aria-selected="false" aria-controls="legend-panel" tabindex="-1">Project</button>
  </div>
  <section class="legend-panel" id="legend-panel" role="tabpanel" aria-labelledby="legend-tab-overall" tabindex="0"><h3>Overall</h3><p>Combines the skills and MCPs from Claude, Codex, Manus, Shared and Project into one list. Each Overall card names its home tool; “also in” lists other tools with a same-named item.</p></section>`;

  const pages = {
    overall: ['Overall', 'Combines the skills and MCPs from Claude, Codex, Manus, Shared and Project into one list. Each Overall card names its home tool; “also in” lists other tools with a same-named item.'],
    claude: ['Claude', 'Skills and MCP servers set up for Claude (Claude Code and Claude apps).'],
    codex: ['Codex', 'Skills and MCP servers set up for Codex.'],
    manus: ['Manus', 'Skills set up for Manus.'],
    shared: ['Shared', 'Skills kept in a shared directory that more than one tool reads.'],
    project: ['Project', 'Skills that live inside a single project instead of a tool’s global directory.'],
  };
  document.body.append(dialog);
  (document.getElementById('changed-count') || bookmarkButton).insertAdjacentElement('afterend', button);

  const tabs = [...dialog.querySelectorAll('[role=tab]')];
  const panel = dialog.querySelector('[role=tabpanel]');
  const select = tab => {
    const [heading, text] = pages[tab.id.replace('legend-tab-', '')];
    for (const item of tabs) {
      const selected = item === tab;
      item.setAttribute('aria-selected', String(selected));
      item.tabIndex = selected ? 0 : -1;
    }
    panel.setAttribute('aria-labelledby', tab.id);
    panel.innerHTML = `<h3>${heading}</h3><p>${text}</p>`;
  };
  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => select(tab));
    tab.addEventListener('keydown', event => {
      const next = { ArrowRight: (index + 1) % tabs.length, ArrowLeft: (index + tabs.length - 1) % tabs.length, Home: 0, End: tabs.length - 1 }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      tabs[next].focus();
      select(tabs[next]);
    });
  });
  button.addEventListener('click', () => dialog.showModal());
  dialog.querySelector('.legend-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => button.focus());
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });
}
