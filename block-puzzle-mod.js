(() => {
  'use strict';
  if (window.__bpMod) return window.__bpMod.show();

  // Utopia opened from the paper corner lives in an iframe (?via=corner).
  // In that case install in-place on this frame instead of requiring "top".
  const IN_PLACE = window !== window.top;

  // Prefer a clean utopia URL (drop via=corner) when we need to reload.
  const rawUrl = location.href;
  const URL_ = rawUrl
    .replace(/([?&])via=corner(&)?/, (_, a, b) => (b ? a : ''))
    .replace(/\?$/, '')
    .replace(/&&/g, '&')
    .replace(/\?&/, '?');
  const IS_UTOPIA = /utopia\.html/i.test(location.pathname + location.href);
  const PREFIX = IS_UTOPIA ? 'bp.utopia.' : 'bp.';
  const LEVEL_KEY = PREFIX + 'level';
  const CLEAR_KEY = PREFIX + 'clear';
  const CLEAR_DB = IS_UTOPIA ? 'bp.utopia.clears' : 'bp.clears';
  const MAX = 30, PID = 9001, CFG_KEY = 'bpmod.cfg';
  const cfg = { skin: 'default', custom: '#ff3df2', auto: false, infinite: true, min: false, intro: 'normal' };
  try { Object.assign(cfg, JSON.parse(localStorage.getItem(CFG_KEY))); } catch {}
  const saveCfg = () => { try { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); } catch {} };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const isUtopia = () => IS_UTOPIA || !!(api()?.revolt);

  /* ---------- 1. shell: iframe (standalone) or in-place (embedded utopia) ---------- */
  let frame = null;

  const panelCss = `
    #mm{position:fixed!important;top:60px!important;right:12px!important;left:auto!important;width:290px!important;z-index:2147483646!important;
      background:#15171ef5!important;color:#e8eaf2!important;border:2px solid #3DDC78!important;
      border-radius:12px!important;font:13px system-ui,sans-serif!important;box-shadow:0 12px 40px #000a!important;user-select:none!important;
      display:block!important;max-height:none!important;opacity:1!important;visibility:visible!important;pointer-events:auto!important}
    #mm header{display:flex!important;justify-content:space-between;align-items:center;padding:10px 12px;cursor:move;font-weight:700;touch-action:none}
    #mm main{display:block!important;padding:0 12px 12px!important;max-height:70vh!important;overflow:auto!important;visibility:visible!important;opacity:1!important}
    #mm .row{display:flex;gap:6px;margin-top:6px;align-items:center}
    #mm button,#mm input[type=number],#mm select{background:#242938;color:inherit;border:1px solid #3a4155;border-radius:7px;padding:6px 8px;font:inherit;min-width:0}
    #mm button{cursor:pointer;flex:1}
    #mm button:hover{background:#303750}
    #mm header button{flex:none;padding:4px 10px;font-size:16px;line-height:1}
    #mm input[type=number]{flex:1;width:60px}
    #mm select{flex:1}
    #mm input[type=color]{width:42px;height:30px;padding:0;border:0;background:none}
    #mm h4{margin:12px 0 0;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#8d96ad}
    #mm label{display:flex;gap:6px;margin-top:6px;cursor:pointer}
    #mm #log{margin-top:10px;height:92px;overflow:auto;background:#0b0c11;border-radius:7px;padding:6px;font:11px ui-monospace,monospace;color:#8fe3a4;user-select:text}
  `;

  if (!IN_PLACE) {
    try { window.__bp?.manual(true); window.__bp?.SND.suspend(); } catch {}
    document.open();
    document.write('<!doctype html><html><head><meta charset="utf-8"><title>Block Puzzle + Mod</title></head><body></body></html>');
    document.close();
    const css = document.createElement('style');
    css.textContent = `html,body{margin:0;height:100%;overflow:hidden;background:#111}#game{position:fixed;inset:0;width:100%;height:100%;border:0}` + panelCss;
    document.head.append(css);
    frame = document.createElement('iframe');
    frame.id = 'game';
    frame.allow = 'autoplay';
  } else {
    // Keep the live Utopia frame; only overlay the panel.
    const css = document.createElement('style');
    css.textContent = panelCss;
    document.head.append(css);
  }

  const panel = document.createElement('div');
  panel.id = 'mm';
  panel.innerHTML = `
    <header><span>🧩 ${IS_UTOPIA ? 'Utopia Mod' : 'Puzzle Mod'}</span><button data-a="min" title="Hide/show">–</button></header>
    <main>
      <h4>Level</h4>
      <div class="row"><input id="lv" type="number" min="1" max="${MAX}" value="1"><button data-a="load">Load Level</button></div>
      <div class="row"><button data-a="prev">◀ Prev</button><button data-a="next">Next ▶</button></div>
      <div class="row"><button data-a="unlock">🔓 Unlock All ${MAX} Levels</button></div>
      <h4>Level Builder</h4>
      <div class="row"><button data-a="builder">🛠 Open Builder</button><button data-a="leave">↩ Exit Custom</button></div>
      <h4>Save</h4>
      <div class="row"><button data-a="backup">💾 Backup</button><button data-a="restore">⏪ Restore</button></div>
      <div class="row"><button data-a="file">📂 Restore from file</button><input type="file" id="file" accept=".json" hidden></div>
      <h4>Solver</h4>
      <div class="row"><button data-a="solve">🤖 Auto-Solve Level</button><button data-a="stop">⏹ Stop</button></div>
      <label><input type="checkbox" id="auto">Auto-Advance Next Level</label>
      <label><input type="checkbox" id="inf">✂ Infinite scissors</label>
      <h4>🎨 Block Skins</h4>
      <div class="row">
        <select id="skin">
          <option value="default">Default</option><option value="cyber">Cyberpunk Neon</option>
          <option value="pastel">Pastel Candy</option><option value="gold">Gold &amp; Obsidian</option>
          <option value="rainbow">Rainbow Cycle</option><option value="custom">Custom</option>
        </select>
        <input type="color" id="color">
      </div>
      <h4>🎬 Intro</h4>
      <div class="row"><select id="intro">
        <option value="normal">Normal</option><option value="skip">Skip it</option>
        <option value="drop">Sky Drop</option><option value="pop">Pop In</option>
        <option value="burst">Board Burst</option><option value="slide">Side Slide</option>
        <option value="rain">Block Rain</option><option value="random">Random</option>
      </select></div>
      <h4>Utilities</h4>
      <div class="row"><button data-a="reset">↺ Reset Board</button><button data-a="style">✨ Classic / Current</button></div>
      <div id="log"></div>
    </main>`;
  const modal = document.createElement('div');
  modal.id = 'builder';
  modal.innerHTML = `<div class="box">
    <div class="row"><b>🛠 Level Builder</b><span style="flex:1"></span><button data-b="close">✕</button></div>
    <div class="row">Board <select id="size"><option>4</option><option>5</option><option>6</option><option>7</option></select>
      Scissors <select id="cuts"><option>0</option><option>1</option><option>2</option><option>3</option></select></div>
    <div class="row" id="swatches"></div>
    <p>Fill the board. Each color is one block.</p><div class="grid" id="bgrid"></div>
    <p>Decoy blocks to trash (at least 1).</p><div class="grid" id="dgrid"></div>
    <div class="row"><button data-b="play">▶ Play</button><button data-b="clear">Clear</button>
      <button data-b="link">🔗 Copy link</button><button data-b="export">Copy code</button><button data-b="import">Load code</button></div>
    <div id="msg"></div></div>`;
  {
    const builderCss = document.createElement('style');
    builderCss.textContent = `
      #builder{position:fixed;inset:0;display:none;place-items:center;background:#0009;z-index:2147483647;color:#e8eaf2;font:13px system-ui,sans-serif;user-select:none}
      #builder .box{background:#15171e;border:1px solid #333a4a;border-radius:12px;padding:14px;max-height:92vh;overflow:auto;width:340px}
      #builder .row{display:flex;gap:6px;margin-top:8px;align-items:center;flex-wrap:wrap}
      #builder button,#builder select{background:#242938;color:inherit;border:1px solid #3a4155;border-radius:7px;padding:5px 9px;font:inherit;cursor:pointer}
      #builder p{margin:12px 0 6px;color:#8d96ad}
      #builder .grid{display:grid;gap:2px;touch-action:none}
      #builder #bgrid{max-width:230px;margin:0 auto}
      #builder .cell{aspect-ratio:1;background:#2a2f40;border-radius:3px;cursor:crosshair}
      #builder .sw{width:22px;height:22px;padding:0;background:#2a2f40}
      #builder .sw.on{outline:2px solid #fff}
      #builder #msg{margin-top:8px;color:#ffb4a8;min-height:16px}
    `;
    document.head.append(builderCss);
  }
  if (frame) document.body.append(frame, panel, modal);
  else document.body.append(panel, modal);
  const $ = s => panel.querySelector(s) || modal.querySelector(s);

  const log = msg => {
    const d = document.createElement('div');
    d.textContent = new Date().toLocaleTimeString([], { hour12: false }) + '  ' + msg;
    $('#log').append(d);
    while ($('#log').childElementCount > 60) $('#log').firstChild.remove();
    $('#log').scrollTop = 1e6;
  };

  /* ---------- 2. access to the game ---------- */
  // In-place (embedded Utopia): the game is this window. Standalone: the iframe.
  const win = () => (frame ? frame.contentWindow : window);
  const doc = () => (frame ? frame.contentDocument : document);
  const api = () => { try { return win().__bp || null; } catch { return null; } };
  const el = sel => doc().querySelector(sel);

  async function waitFor(test, ms = 15000, alive = () => true) {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if (!alive()) throw new Error('stopped');
      try { const v = test(); if (v) return v; } catch {}
      await sleep(60);
    }
    throw new Error('timed out waiting for the game');
  }

  function reload() {
    if (IN_PLACE) {
      // Full navigation keeps the mod only if the user pastes again — use location
      // reload of this frame; parent paper shell stays.
      return new Promise(resolve => {
        const done = () => { window.removeEventListener('load', done); resolve(); };
        window.addEventListener('load', done);
        location.reload();
      }).then(() => waitFor(gameReady, 45000));
    }
    return new Promise(resolve => {
      frame.addEventListener('load', resolve, { once: true });
      win().location.reload();
    }).then(() => waitFor(gameReady, 45000));
  }

  /* ---------- 3. levels ---------- */
  // The game restores progress from bp.level AND a "last clear" checkpoint
  // (localStorage bp.clear + IndexedDB bp.clears), so all of them must agree.
  async function writeFrontier(L) {
    const S = win().localStorage;
    S.setItem(LEVEL_KEY, String(L));
    try {
      const r = JSON.parse(S.getItem(CLEAR_KEY));
      if (r) { r.frontier = L; S.setItem(CLEAR_KEY, JSON.stringify(r)); }
    } catch {}
    await new Promise(resolve => {
      const open = win().indexedDB.open(CLEAR_DB, 1);
      open.onupgradeneeded = () => open.result.createObjectStore('progress');
      open.onerror = resolve;
      open.onsuccess = () => {
        const db = open.result, tx = db.transaction('progress', 'readwrite'), store = tx.objectStore('progress');
        const get = store.get('latest');
        get.onsuccess = () => { const r = get.result; if (r) { r.frontier = L; store.put(r, 'latest'); } };
        tx.oncomplete = tx.onabort = () => { db.close(); resolve(); };
      };
    });
  }

  // Uses the game's own replay grid, which calls its internal playLevel(L).
  function pickLevel(L) {
    const b = doc().createElement('button');
    b.dataset.level = L;
    el('#levelGrid').append(b);
    b.click();
    b.remove();
  }

  /* ---------- 3b. save backup / restore ---------- */
  const SLOT = IS_UTOPIA ? 'bpmod.utopia.backup' : 'bpmod.backup';
  const gameKeys = S => Object.keys(S).filter(k => k.startsWith(PREFIX) || (!IS_UTOPIA && k.startsWith('bp.') && !k.startsWith('bp.utopia.')));

  // Reads (no argument), replaces (object) or deletes (null) the IndexedDB checkpoint.
  function checkpoint(value) {
    return new Promise((resolve, reject) => {
      const open = win().indexedDB.open(CLEAR_DB, 1);
      open.onupgradeneeded = () => open.result.createObjectStore('progress');
      open.onerror = () => reject(new Error('could not open the save database'));
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction('progress', value === undefined ? 'readonly' : 'readwrite');
        const store = tx.objectStore('progress');
        const req = value === undefined ? store.get('latest') : value === null ? store.delete('latest') : store.put(value, 'latest');
        tx.oncomplete = () => { db.close(); resolve(value === undefined ? req.result ?? null : null); };
        tx.onabort = () => { db.close(); reject(new Error('save database write failed')); };
      };
    });
  }

  async function backup() {
    await waitFor(api);
    const S = win().localStorage;
    const data = {
      type: 'block-puzzle-save', date: new Date().toISOString(),
      local: Object.fromEntries(gameKeys(S).map(k => [k, S.getItem(k)])),
      checkpoint: await checkpoint(),
    };
    const text = JSON.stringify(data);
    let slot = true;
    try { localStorage.setItem(SLOT, text); } catch { slot = false; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = `block-puzzle-save-${data.date.slice(0, 19).replace(/[:T]/g, '-')}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    log(`Backed up level ${data.local[LEVEL_KEY] || 1} (file downloaded${slot ? ' + quick slot' : ''}).`);
  }

  async function restore(text) {
    if (busy) return;
    busy = true;
    try {
      const data = JSON.parse(text);
      if (data?.type !== 'block-puzzle-save' || !data.local) throw new Error('not a Block Puzzle save');
      stop();
      await exitCustom();
      const g = await waitFor(api);
      await waitFor(() => !g.G.dropping);
      g.manual(true); // freeze the running game so it can't write over the restored save
      const S = win().localStorage;
      gameKeys(S).forEach(k => S.removeItem(k));
      for (const [k, v] of Object.entries(data.local)) if (k.startsWith(PREFIX) || k.startsWith('bp.')) S.setItem(k, v);
      await checkpoint(data.checkpoint ?? null);
      await reload();
      log(`Save restored (level ${data.local[LEVEL_KEY] || data.local['bp.level'] || 1}).`);
    } catch (e) {
      api()?.manual(false);
      log('Restore failed: ' + e.message);
    } finally { busy = false; }
  }

  /* ---------- 3c. level builder ---------- */
  const COLORS = ['#ff5a48', '#ff9a2e', '#ffcd30', '#a2d83a', '#3fc868', '#1dbfae', '#36b2f2', '#4a78ff', '#7c66f2', '#bb68f0', '#ff5cad', '#d9365f'];
  const DW = 10, DH = 5; // decoy canvas
  const blank = n => ({ n, board: Array(n * n).fill(-1), extra: Array(DW * DH).fill(-1), cuts: 0 });
  const valid = d => d && [4, 5, 6, 7].includes(d.n) && d.board?.length === d.n * d.n && d.extra?.length === DW * DH
    && [...d.board, ...d.extra].every(c => Number.isInteger(c) && c >= -1 && c < 12) && [0, 1, 2, 3].includes(d.cuts);
  let draft = valid(cfg.draft) ? cfg.draft : blank(4), brush = 0, custom = null;

  // Turns painted cells into blocks: one connected, same-colored group = one block.
  function groups(cells, width) {
    const seen = new Set(), out = [];
    cells.forEach((color, start) => {
      if (color < 0 || seen.has(start)) return;
      const todo = [start], list = [];
      seen.add(start);
      while (todo.length) {
        const i = todo.pop(), x = i % width, y = Math.floor(i / width);
        list.push([x, y]);
        for (const j of [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width]) {
          if (j >= 0 && j < cells.length && cells[j] === color && !seen.has(j)) { seen.add(j); todo.push(j); }
        }
      }
      const x0 = Math.min(...list.map(c => c[0])), y0 = Math.min(...list.map(c => c[1]));
      const rel = list.map(([x, y]) => [x - x0, y - y0]);
      out.push({ color, x0, y0, cells: rel, w: Math.max(...rel.map(c => c[0])) + 1, h: Math.max(...rel.map(c => c[1])) + 1 });
    });
    return out;
  }

  function compile(d) {
    if (d.board.includes(-1)) throw new Error('paint every board cell first');
    const solution = groups(d.board, d.n), decoys = groups(d.extra, DW);
    if (new Set(solution.map(b => b.color)).size < solution.length) throw new Error('a board color is split in two; each color must be one connected block');
    if (!decoys.length) throw new Error('add at least 1 decoy block (the game needs something to trash)');
    if ([...solution, ...decoys].some(b => b.w > 5 || b.h > 5)) throw new Error('blocks can be at most 5×5');
    if (solution.length + decoys.length > 14) throw new Error('use 14 blocks or fewer');
    return { n: d.n, cuts: d.cuts, blocks: [...solution.map(b => ({ ...b, sol: { x: b.x0, y: b.y0 } })), ...decoys.map(b => ({ ...b, sol: null }))] };
  }

  // Share links: #level=<size>.<scissors>.<board>.<decoys>, one character per square.
  const pack = d => [d.n, d.cuts, ...[d.board, d.extra].map(a => a.map(c => c < 0 ? '_' : c.toString(12)).join(''))].join('.');
  const linkFor = d => location.origin + location.pathname + '#level=' + pack(d);
  function unpack(text) {
    const m = /#level=([4-7])\.([0-3])\.([0-9ab_]+)\.([0-9ab_]+)/.exec(text);
    if (!m) return null;
    const cells = str => [...str].map(c => c === '_' ? -1 : parseInt(c, 12));
    const d = { n: +m[1], cuts: +m[2], board: cells(m[3]), extra: cells(m[4]) };
    return valid(d) ? d : null;
  }

  // While a custom level runs, the game is not allowed to write progress.
  function sandbox() {
    const W = win(), proto = W.Storage.prototype, set = proto.setItem;
    const keep = /^bp\.(language|sound|splashStyle)$/;
    proto.setItem = function (k, v) {
      if (this === W.localStorage && k.startsWith('bp.') && !keep.test(k)) return;
      return set.call(this, k, v);
    };
    W.IDBObjectStore.prototype.put = function () {};
  }

  function build() {
    const g = api(), G = g.G, { n, cuts, blocks } = custom.level;
    const shuffled = blocks.map(b => ({ b, k: Math.random() })).sort((a, z) => a.k - z.k).map(o => o.b);
    const plan = {};
    const pieces = shuffled.map((b, i) => {
      const id = G.nextId++;
      plan[id] = b.sol ? { type: 'whole', pos: b.sol } : { type: 'decoy' };
      return {
        id, block: id, cells: b.cells.map(c => [...c]), w: b.w, h: b.h, color: b.color, texSeed: 1000 + i, seed: Math.random() * 10,
        pos: null, discarded: false, state: 'run', wp: g.BOARD.group.position.clone().set(0, 0, 0), sc: 0.6, heading: 0,
        mood: 'hope', tmpMood: null, tmpUntil: 0, blinkIn: 1 + Math.random() * 2, look: null, canCut: true, isPart: false, hasFace: true,
      };
    });
    const spec = { ...g.levelSpec(1), cuts, src: 'custom' };
    for (const id of ['#titleDlg', '#clearDlg', '#pickDlg', '#pauseDlg']) el(id)?.classList.remove('open');
    custom.spec = spec;
    g.setupLevel(1, { spec, plan, pieces, n, cuts });
    g.setCam(G.camIntro);
    g.startIntro('keepcam');
    el('#levelLabel').textContent = 'Custom';
  }

  async function playCustom(data = draft) {
    if (busy) return;
    busy = true;
    try {
      const level = compile(data);
      stop();
      modal.style.display = 'none';
      await exitCustom();
      const g = await waitFor(api);
      if (g.rescue && g.G.rescue) throw new Error('leave the bin world first');
      if (g.G.mode === 'title') el('#startBtn').click(); // unlocks sound like a normal start
      await waitFor(() => !g.G.dropping && !g.G.lift && !g.G.restartSweep);
      sandbox();
      custom = { level };
      build();
      log('Custom level loaded. Your real save is protected.');
    } catch (e) { log('Builder: ' + e.message); }
    finally { busy = false; }
  }

  // Reloading the frame drops the sandbox and returns to the real save.
  async function exitCustom() {
    if (!custom) return;
    stop();
    custom = null;
    await reload();
  }

  let busy = false;
  async function loadLevel(L, unlockTo = 0) {
    if (busy) return;
    busy = true;
    try {
      stop();
      await exitCustom();
      L = Math.max(1, Math.min(MAX, L | 0));
      const g = await waitFor(api);
      const frontier = Math.max(g.G.frontier || 1, L, unlockTo); // never lose unlocked levels
      await writeFrontier(frontier);
      g.G.frontier = Math.max(g.G.frontier || 1, frontier);
      if (IN_PLACE && typeof g.setupLevel === 'function') {
        // Stay in the paper-door frame; rebuild the board without a full reload
        // (a reload would wipe this console-injected mod).
        try {
          if (g.G.mode === 'title') el('#startBtn')?.click();
          await sleep(80);
          g.setupLevel(L);
          if (typeof g.startIntro === 'function') g.startIntro('keepcam');
          else if (g.G.mode === 'title') el('#startBtn')?.click();
        } catch (e) {
          log('In-place level switch failed: ' + e.message);
        }
      } else {
        await reload();
        if (L < frontier) pickLevel(L); else el('#startBtn').click();
      }
      $('#lv').value = L;
      log(`Level ${L} loaded (unlocked up to ${frontier}).`);
    } catch (e) { log('Load failed: ' + e.message); }
    finally { busy = false; }
  }

  /* ---------- 4. auto-solver (real pointer events on the game canvas) ---------- */
  // Coordinates from screenOf() are CSS pixels inside the iframe's viewport, which is
  // exactly what events dispatched inside the iframe expect (no DPR/rect offset).
  function pointer(type, s) {
    el('#scene').dispatchEvent(new (win().PointerEvent)(type, {
      bubbles: true, cancelable: true, pointerId: PID, pointerType: 'mouse', isPrimary: true,
      button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' ? 0 : 1,
      clientX: s.x, clientY: s.y,
    }));
  }
  const vec = (g, x, y, z) => g.BOARD.group.position.clone().set(x, y, z);
  const topOf = p => { p.m.geo.computeBoundingBox(); return p.m.geo.boundingBox.max.y; };

  async function glide(from, to, steps = 8) {
    for (let i = 1; i <= steps; i++) {
      pointer('pointermove', { x: from.x + (to.x - from.x) * i / steps, y: from.y + (to.y - from.y) * i / steps });
      await sleep(18);
    }
  }

  // Press on one of the block's own cells until the game reports it is holding it.
  function grab(g, p) {
    const r = p.m.root.position, top = topOf(p) * p.sc;
    for (const f of [0.5, 0.3, 0.7]) for (const [u, v] of p.cells) {
      const s = g.screenOf(vec(g, r.x + (u + f - p.w / 2) * p.sc, r.y + top, r.z + (v + f - p.h / 2) * p.sc));
      pointer('pointerdown', s);
      if (g.G.hold?.p === p) return s;
      if (g.G.hold) pointer('pointercancel', s);
    }
    return null;
  }

  async function place(g, p, pos) {
    const G = g.G, n = G.N, cs = g.BOARD.cs, surf = g.BOARD.surf;
    const onTarget = c => c && c.x === pos.x && c.y === pos.y;
    const from = p.pos ? { ...p.pos } : null;
    const start = grab(g, p);
    if (start) {
      const grip = { ...G.hold.grip };
      let s = g.screenOf(vec(g, (pos.x - n / 2 + grip.x) * cs, surf + 0.55 + topOf(p) * cs, (pos.y - n / 2 + grip.z) * cs));
      await glide(start, s);
      for (let i = 0; i < 20 && G.hold && !onTarget(G.hold.cand); i++) { // closed-loop correction
        const x = (p.wp.x - p.w / 2 * p.sc) / cs + n / 2, y = (p.wp.z - p.h / 2 * p.sc) / cs + n / 2;
        const a = g.screenOf(vec(g, x * cs, surf, y * cs)), b = g.screenOf(vec(g, pos.x * cs, surf, pos.y * cs));
        s = { x: s.x + b.x - a.x, y: s.y + b.y - a.y };
        pointer('pointermove', s);
        await sleep(16);
      }
      pointer(onTarget(G.hold?.cand) ? 'pointerup' : 'pointercancel', s);
    }
    if (!onTarget(p.pos) && g.fits(p, pos.x, pos.y)) g.putDown(p, pos, { from }); // fallback
  }

  async function lift(g, p) { // board -> rack
    const start = grab(g, p);
    if (!start) return el('#restartBtn').click();
    const home = g.screenOf(p.spot);
    await glide(start, home);
    pointer('pointerup', home);
  }

  async function trash(g, p, alive) {
    const G = g.G, start = grab(g, p);
    if (start) {
      const b = g.BIN.root.position, mouth = g.screenOf(vec(g, b.x, g.BIN.H * g.BIN.scale, b.z));
      let s = mouth;
      await glide(start, s);
      for (let i = 0; i < 30 && alive() && G.hold; i++) {
        const q = g.screenOf(p.m.root.position), dx = mouth.x - q.x, dy = mouth.y - q.y;
        if (Math.hypot(dx, dy) < 8) break;
        s = { x: s.x + dx * 0.7, y: s.y + dy * 0.7 };
        pointer('pointermove', s);
        await sleep(30);
      }
      pointer('pointerup', s);
    }
    await sleep(50);
    if (G.dropping !== p && !p.discarded && G.mode === 'dispose') g.startDrop(p); // fallback
  }

  async function cut(g, p, seam, alive) {
    const G = g.G;
    if (!G.cut) el('#cutBtn').click();
    if (!G.cut) return;
    g.chooseCutTarget(p);
    await waitFor(() => p.state === 'cutspot', 6000, alive);
    const has = new Set(p.cells.map(String)), h = seam.axis === 'h', k = seam.k;
    const span = p.cells.filter(([x, y]) => h ? y === k && has.has(String([x, k - 1])) : x === k && has.has(String([k - 1, y])))
      .map(c => c[h ? 0 : 1]);
    const r = p.m.root.position;
    const at = u => g.screenOf(vec(g,
      r.x + ((h ? u : k) - p.w / 2) * p.sc, g.cutPlaneY(), r.z + ((h ? k : u) - p.h / 2) * p.sc));
    const a = at(Math.min(...span) + 0.02), b = at(Math.max(...span) + 0.98);
    pointer('pointerdown', a);
    await glide(a, b);
    pointer('pointerup', b);
    await sleep(60);
    if (G.cut && G.cut.mode === 'aim' && G.cut.p === p) g.startCutFx(p, { ...seam, dir: 1 }); // fallback
    // Skip the long scissors/tear cinematic when intros are skipped.
    if (cfg.intro !== 'normal') skipCutAnim(g);
  }

  const idle = G => {
    try {
      const R = api()?.revolt?.R;
      if (R?.action || R?.pending && R?.tool && false) { /* pending is ok while planning */ }
      if (R?.action) return false;
    } catch {}
    return !G.hold && !G.dropping && !G.lift && !G.restartSweep && !G.restartQueued && !(G.cut?.mode === 'anim')
      && G.mode !== 'rebuild' && G.mode !== 'stack'
      && !G.pieces.some(p => ['tween', 'drop', 'cutfx', 'run', 'held'].includes(p.state));
  };

  function hint(g) { // same solver as the game's Hint button, with the real cut budget
    // Utopia: hammer-repair planner (place / remove / pry / join)
    if (isUtopia() && g.revolt?.planHint) {
      try {
        const R = g.revolt.R;
        return g.revolt.planHint(g.G.pieces, R.area, g.G.N, g.G.cutsLeft, R.pending, R.goal, null);
      } catch {}
    }
    const G = g.G, real = G.cutsLeft;
    G.cutsLeft = Math.min(real, G.cutsTotal);
    try { return g.findHint(null); } finally { G.cutsLeft = real; }
  }

  // Utopia hammer: pry a rim tile or join a pending rail (key is "x,y").
  async function utopiaRepair(g, key, kind, alive) {
    const R = g.revolt?.R;
    if (!R || !key) return;
    // Turn the hammer on (cut button is rebound to rvTool in Utopia).
    if (!R.tool) {
      el('#cutBtn')?.click();
      await sleep(40);
    }
    R.hint = key; // first click on this tile strikes immediately
    R.aim = key;
    // Screen position of the board cell
    let x, y;
    if (typeof key === 'string' && key.includes(',')) {
      [x, y] = key.split(',').map(Number);
    } else {
      // numeric-ish fallback
      x = Number(key); y = 0;
    }
    const n = g.G.N, cs = g.BOARD.cs, surf = g.BOARD.surf;
    const s = g.screenOf(vec(g, (x - n / 2 + 0.5) * cs, surf + 0.2, (y - n / 2 + 0.5) * cs));
    pointer('pointerdown', s);
    pointer('pointerup', s);
    await sleep(30);
    // If still not acting, force the action the way the game would after a confirmed aim
    if (!R.action && R.choices?.has?.(key)) {
      try {
        if (R.pending) {
          R.action = { kind: 'join', k: key, t: 0, blows: 0 };
        } else {
          R.action = { kind: 'pry', k: key, t: 0, blows: 0, hinted: true };
        }
      } catch {}
    }
    // Fast-forward the hammer swing / rail break
    withMuted(g, () => {
      for (let i = 0; i < 60 && alive() && (R.action || g.G.pieces.some(p => p.state === 'tween')); i++) g.advance(0.2);
    });
    if (R.tool) el('#cutBtn')?.click(); // put the hammer away
  }

  let run = 0;
  function stop() { if (run) { run = 0; log('Solver stopped.'); } }

  async function solve() {
    if (run) return;
    const me = run = Date.now(), alive = () => run === me;
    let actions = 0, level = 0, binRound = 0, warned = false, binCleared = 0;
    log('Auto-solve started.');
    try {
      while (alive()) {
        await sleep(120);
        const g = api();
        if (!g) continue;
        const G = g.G;
        const R = G.rescue;
        const inBin = !!(g.rescue && R);

        if (G.paused) {
          // Confirm the redo dialog if the solver opened it, otherwise ask the player to resume.
          if (el('#redoDlg')?.classList.contains('open')) { el('#redoYes')?.click(); continue; }
          if (!warned) log('Game is paused; resume it to continue.');
          warned = true;
          continue;
        }
        warned = false;

        if (G.mode === 'title') { el('#startBtn').click(); continue; }

        // ---- Bin world (rescue) ----
        // findHint already routes to rescueHint when G.rescue is set.
        // Play phase uses mode 'play'; win cinematics use mode 'rescue' + phase pour/fly/kiln/lay/fall.
        if (inBin) {
          if (R.phase === 'play' && G.mode === 'play') {
            if (R.T !== binRound) {
              binRound = R.T;
              actions = 0;
              log(`Solving bin round ${binRound}…`);
            }
            if (!idle(G)) continue;
            if (++actions > 100) throw new Error('no progress in bin; press Restart and retry');
            if (G.cut) { el('#cutBtn').click(); continue; }
            const h = hint(g);
            if (h?.kind === 'place') await place(g, h.p, h.pos);
            else if (h?.kind === 'cut') await cut(g, h.p, h.seam, alive);
            else if (h?.kind === 'remove') await lift(g, h.p);
            else if (h?.kind === 'stuck') {
              log(`Bin round ${binRound}: stuck — restarting.`);
              el('#restartBtn')?.click();
              await sleep(400);
            } else {
              // Board may already be full with the right count while the win check runs.
              if (g.isFull && g.isFull()) continue;
              el('#restartBtn')?.click();
              await sleep(400);
            }
            continue;
          }

          // Between-round / kiln cinematic: skip when allowed, then wait for the next play phase.
          if (R.phase && R.phase !== 'play') {
            if (binRound && R.phase === 'pour' && binCleared !== binRound) {
              binCleared = binRound;
              log(`Bin round ${binRound} cleared ✔`);
              if (!cfg.auto) break;
            }
            const skip = el('#skipKiln');
            if (skip && !skip.hidden && (R.phase === 'fly' || R.phase === 'kiln')) skip.click();
            continue;
          }

          // Entering / exiting / other non-play states: wait.
          continue;
        }

        // ---- Main world ----
        if (G.level !== level) {
          level = G.level;
          actions = 0;
          if (G.mode !== 'cleared') log(`Solving level ${level}…`);
        }
        if (G.mode === 'cleared') {
          if (!G.clearShown) continue;
          log(`Level ${level} cleared ✔`);
          if (!cfg.auto || custom || level >= MAX) break;
          const want = level + 1;
          el('#nextBtn').click();
          await waitFor(() => G.mode !== 'cleared' && G.mode !== 'lift', 30000, alive);
          if (G.level !== want) pickLevel(want); // after a replay the game would jump to the frontier
          continue;
        }
        if (!idle(G) || (G.mode !== 'play' && G.mode !== 'dispose')) continue;
        if (++actions > 80) throw new Error('no progress; press Reset Board and retry');
        if (G.mode === 'dispose') {
          const p = G.pieces.find(q => q.state === 'rack' && !q.pos && !q.discarded);
          if (p) await trash(g, p, alive);
          continue;
        }
        if (g.isFull()) continue;
        // Utopia: cut button is the hammer — only exit cut-mode on main/bin
        if (G.cut && !isUtopia()) { el('#cutBtn').click(); continue; }
        const h = hint(g);
        if (h?.kind === 'place') await place(g, h.p, h.pos);
        else if (h?.kind === 'cut') await cut(g, h.p, h.seam, alive);
        else if (h?.kind === 'remove') await lift(g, h.p);
        else if (h?.kind === 'pry' || h?.kind === 'join') await utopiaRepair(g, h.key, h.kind, alive);
        else if (h?.kind === 'stuck' || h?.kind === 'unknown') {
          log(isUtopia() ? 'Utopia: stuck — restarting.' : 'Stuck — restarting.');
          el('#restartBtn')?.click();
          await sleep(400);
        } else el('#restartBtn')?.click();
      }
    } catch (e) { if (e.message !== 'stopped') log('Solver: ' + e.message); }
    finally { if (run === me) run = 0; }
  }

  /* ---------- 5. skins (only the block materials are touched) ---------- */
  const PALETTES = {
    cyber: ['#ff00c8', '#00f0ff', '#b6ff00', '#7a00ff', '#ff2a6d', '#05d9e8'],
    pastel: ['#ffb3ba', '#ffdfba', '#fff5ba', '#baffc9', '#bae1ff', '#d9c2ff'],
    gold: ['#e6b422', '#26222e', '#c9971c', '#3a3446', '#f5d06f', '#17141d'],
  };
  const lum = c => c.r * 0.299 + c.g * 0.587 + c.b * 0.114;

  function paint(p) {
    const m = p.m;
    if (!m?.capMat || p.state === 'bin') return;
    let s = m.bpSkin;
    if (!s) {
      if (cfg.skin === 'default') return;
      s = m.bpSkin = {
        orig: m.col.clone(),
        u: { bpTint: { value: m.col.clone() }, bpOn: { value: 0 }, bpBase: { value: Math.max(0.05, lum(m.col)) } },
      };
      // The top face is a painted texture, so recolor it in the shader and keep its grain.
      m.capMat.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, s.u);
        shader.fragmentShader = 'uniform vec3 bpTint;uniform float bpOn;uniform float bpBase;\n' +
          shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
            float bpL = dot(diffuseColor.rgb, vec3(0.299,0.587,0.114));
            diffuseColor.rgb = mix(diffuseColor.rgb, bpTint * clamp(bpL / bpBase, 0.0, 1.35), bpOn);`);
      };
      m.capMat.customProgramCacheKey = () => 'bp-skin';
      m.capMat.needsUpdate = true;
    }
    const c = m.col;
    if (cfg.skin === 'default') c.copy(s.orig);
    else if (cfg.skin === 'rainbow') c.setHSL((performance.now() / 6000 + p.color / 12) % 1, 0.85, 0.55);
    else if (cfg.skin === 'custom') c.set(cfg.custom);
    else c.set(PALETTES[cfg.skin][p.color % 6]);
    s.u.bpOn.value = cfg.skin === 'default' ? 0 : 1;
    s.u.bpTint.value.copy(c);
    m.sideMat.color.copy(c).multiplyScalar(0.8);
    m.armMat.color.copy(c).multiplyScalar(0.92);
    m.limbMat.color.copy(c).multiplyScalar(0.55);
  }

  /* ---------- 5b. intros ---------- */
  // Each entry says where a block starts before it flies to its place.
  const INTROS = {
    drop: (to) => ({ from: to.clone().setY(9), arc: 0, dur: 0.6 }),
    pop: (to) => ({ from: to.clone(), s0: 0.01, arc: 1.2, dur: 0.45 }),
    burst: (to) => ({ from: to.clone().set(0, 0.5, 0), s0: 0.1, arc: 3.5, dur: 0.8 }),
    slide: (to, i) => ({ from: to.clone().setX(to.x + (i % 2 ? 14 : -14)), arc: 0, dur: 0.7 }),
    rain: (to) => ({ from: to.clone().set(to.x + Math.random() * 10 - 5, 8 + Math.random() * 6, to.z - 4), arc: 0, dur: 0.9 }),
  };

  // Mute every SND method, run fn, then restore.
  function withMuted(g, fn) {
    const muted = Object.entries(Object.getOwnPropertyDescriptors(g.SND))
      .filter(([, d]) => typeof d.value === 'function' && d.writable);
    muted.forEach(([k]) => { g.SND[k] = () => {}; });
    try { return fn(); }
    finally { muted.forEach(([k, d]) => { g.SND[k] = d.value; }); }
  }

  // Runs the game's clock forward with sound muted, so the arrival finishes at once.
  function fastForward(g) {
    withMuted(g, () => {
      for (let i = 0; i < 40 && (g.G.mode === 'intro' || g.G.mode === 'lift'); i++) g.advance(0.5);
    });
  }

  // Skip the scissors / tear cut cinematic by fast-forwarding the game clock until it ends.
  function skipCutAnim(g) {
    const G = g.G;
    // Utopia hammer swing
    const R = g.revolt?.R;
    if (R?.action) {
      withMuted(g, () => {
        for (let i = 0; i < 60 && R.action; i++) g.advance(0.2);
      });
      return;
    }
    if (!G.cut || G.cut.mode !== 'anim') return;
    withMuted(g, () => {
      // Typical cut FX is a few seconds; step in chunks until the cut object is cleared.
      for (let i = 0; i < 80 && G.cut && G.cut.mode === 'anim'; i++) g.advance(0.2);
      // After the anim, halves still fly to the rack — nudge that too.
      for (let i = 0; i < 20 && G.pieces.some(p => p.state === 'tween' || p.state === 'cutfx'); i++) g.advance(0.25);
    });
  }

  // The game only stops showing "how to cut" after these keys are set (or after a real cut).
  // Main: bp.cutKnown  |  Bin: bp.bin.cutKnown  — either works in bin because cutKnown() ORs them.
  function markCutKnown() {
    const keys = ['bp.cutKnown', 'bp.bin.cutKnown', 'bp.utopia.cutKnown', 'bp.utopia.bin.cutKnown'];
    const write = (store) => {
      try { keys.forEach(k => store.setItem(k, '1')); } catch {}
    };
    write(localStorage);
    try { write(win().localStorage); } catch {}
  }

  // Make cutKnown() always true inside the game iframe while the mod is loaded.
  // (The delayed cut-intro timeout still fires if it was scheduled before the key existed —
  //  clearHint covers that case.)
  function installCutKnownHook() {
    try {
      const W = win();
      if (!W || W.__bpCutHook) return;
      W.__bpCutHook = true;
      const proto = W.Storage.prototype;
      const orig = proto.getItem;
      const known = new Set(['bp.cutKnown', 'bp.bin.cutKnown', 'bp.utopia.cutKnown', 'bp.utopia.bin.cutKnown']);
      proto.getItem = function (key) {
        if (known.has(key)) return '1';
        return orig.call(this, key);
      };
      markCutKnown();
    } catch {}
  }

  function clearHint() {
    try {
      const h = el('#hint');
      if (!h) return;
      h.textContent = '';
      h.classList.remove('flash');
      // gameText may keep a bound key on a child span
      h.querySelectorAll('[data-i18n]').forEach(n => { n.textContent = ''; });
    } catch {}
  }

  // Tracks when a bin round entered play so we can blank the delayed title/cut tips.
  let binPlayStamp = 0, binPlayRound = -1;

  function intro(g) {
    const G = g.G;
    installCutKnownHook();
    markCutKnown();

    // ---- Bin world ----
    if (g.rescue && G.rescue) {
      const R = G.rescue;
      // Set before toPlay() so the title branch is skipped entirely.
      if (cfg.intro !== 'normal') R.titled = true;

      if (R.phase === 'play') {
        if (R.T !== binPlayRound) {
          binPlayRound = R.T;
          binPlayStamp = performance.now();
        }
        // Title shows immediately; cut tip is scheduled ~2.7s later — blank both.
        if (cfg.intro !== 'normal' && performance.now() - binPlayStamp < 7000) clearHint();
      } else {
        binPlayRound = -1;
      }
      return;
    }

    // ---- Main world: skip or custom arrival ----
    if (cfg.intro === 'normal' || G.paused) return;
    if (G.mode !== 'intro' && G.mode !== 'lift') return;
    fastForward(g);
    if (G.mode !== 'play' || cfg.intro === 'skip') return;
    const names = Object.keys(INTROS);
    const style = cfg.intro === 'random' ? names[Math.floor(Math.random() * names.length)] : cfg.intro;
    G.pieces.filter(p => p.m && p.spot && !p.pos && !p.discarded).forEach((p, i) => {
      const to = p.spot.clone(), a = INTROS[style](to, i), s0 = a.s0 ?? G.rackScale;
      p.state = 'tween';
      p.wp.copy(a.from);
      p.sc = s0;
      p.tw = { from: a.from, to, s0, s1: G.rackScale, t: -i * 0.15, dur: a.dur, carryY: 0, arc: a.arc, lift: 0,
        done: () => { p.state = 'rack'; g.setMood(p, 'cheer', 0.8); } };
    });
  }

  /* ---------- 6. per-frame upkeep (survives iframe reloads) ---------- */
  function upkeep() {
    requestAnimationFrame(upkeep);
    const g = api();
    if (!g) return;
    try {
      const G = g.G;
      // Restart and Next rebuild a normal level; put the custom one back.
      if (custom?.spec && G.spec !== custom.spec && G.mode !== 'restart') build();
      if (custom) el('#levelLabel').textContent = 'Custom';
      intro(g);
      // Skip scissors/tear cut cinematics when intro is Skip or a custom style.
      if (cfg.intro !== 'normal') skipCutAnim(g);
      G.pieces.forEach(paint);
      if (cfg.infinite && G.cutsTotal > 0) {
        if (G.cutsLeft < 9) G.cutsLeft = 9;
        el('#cutN').textContent = '∞';
        if (G.mode === 'play' && !G.dropping && !g.isFull()) el('#cutBtn').disabled = false;
      }
    } catch {}
  }

  /* ---------- 7. builder UI ---------- */
  const shade = (node, c) => { node.style.background = c < 0 ? '' : COLORS[c]; };
  const keep = () => { cfg.draft = draft; saveCfg(); };
  const say = text => { $('#msg').textContent = text; };

  function grid(host, cells, width) {
    host.style.gridTemplateColumns = `repeat(${width},1fr)`;
    host.replaceChildren(...cells.map((c, i) => {
      const d = document.createElement('div');
      d.className = 'cell';
      shade(d, c);
      const dab = () => { cells[i] = brush; shade(d, brush); say(''); keep(); };
      d.onpointerdown = e => { d.releasePointerCapture(e.pointerId); dab(); };
      d.onpointerenter = e => { if (e.buttons & 1) dab(); };
      return d;
    }));
  }

  function renderBuilder() {
    $('#size').value = draft.n;
    $('#cuts').value = draft.cuts;
    $('#swatches').replaceChildren(...[...COLORS.keys(), -1].map(c => {
      const b = document.createElement('button');
      b.className = 'sw' + (c === brush ? ' on' : '');
      b.textContent = c < 0 ? '⌫' : '';
      shade(b, c);
      b.onclick = () => { brush = c; renderBuilder(); };
      return b;
    }));
    grid($('#bgrid'), draft.board, draft.n);
    grid($('#dgrid'), draft.extra, DW);
  }

  $('#size').onchange = e => { draft = { ...blank(+e.target.value), extra: draft.extra, cuts: draft.cuts }; keep(); renderBuilder(); };
  $('#cuts').onchange = e => { draft.cuts = +e.target.value; keep(); };
  modal.addEventListener('click', e => {
    const a = e.target.closest('button[data-b]')?.dataset.b;
    if (a === 'close') modal.style.display = 'none';
    if (a === 'clear') { draft = blank(draft.n); keep(); renderBuilder(); say(''); }
    if (a === 'play') {
      try { compile(draft); } catch (err) { return say(err.message); }
      playCustom();
    }
    if (a === 'link') {
      try { compile(draft); } catch (err) { return say(err.message); }
      const link = linkFor(draft), show = () => prompt('Copy this link:', link);
      if (navigator.clipboard) navigator.clipboard.writeText(link).then(() => say('Link copied. Your friend also needs the mod.'), show);
      else show();
    }
    if (a === 'export') prompt('Copy this level code:', JSON.stringify(draft));
    if (a === 'import') {
      const text = prompt('Paste a level code or link:');
      if (!text) return;
      try {
        const d = unpack(text) || JSON.parse(text);
        if (!valid(d)) throw 0;
        draft = d; keep(); renderBuilder(); say('');
      } catch { say('That is not a valid level code.'); }
    }
  });

  /* ---------- 8. UI ---------- */
  const current = () => api()?.G.level || 1;
  const actions = {
    min() {
      // Collapse only via inline style; always recoverable by clicking header or +
      cfg.min = !cfg.min;
      const main = panel.querySelector('main');
      if (main) {
        if (cfg.min) {
          main.style.setProperty('display', 'none', 'important');
        } else {
          main.style.setProperty('display', 'block', 'important');
          main.style.setProperty('padding', '0 12px 12px', 'important');
          main.style.setProperty('max-height', '70vh', 'important');
          main.style.setProperty('overflow', 'auto', 'important');
        }
      }
      const b = panel.querySelector('[data-a=min]');
      if (b) b.textContent = cfg.min ? '+' : '–';
      // Don't persist minimized — always reopen expanded next paste.
    },
    load() { loadLevel(+$('#lv').value); },
    prev() { loadLevel(current() - 1); },
    next() { loadLevel(current() + 1); },
    builder() { renderBuilder(); modal.style.display = 'grid'; },
    leave() { custom ? exitCustom().then(() => log('Back to your normal game.')) : log('Not in a custom level.'); },
    async unlock() {
      try {
        await exitCustom();
        const g = await waitFor(api);
        if (g.G.frontier < MAX) await backup(); // automatic, so unlocking can be undone
        await loadLevel(current(), MAX);
      } catch (e) { log('Unlock cancelled, backup failed: ' + e.message); }
    },
    backup() { backup().catch(e => log('Backup failed: ' + e.message)); },
    restore() {
      const text = localStorage.getItem(SLOT);
      if (!text) return log('No backup yet.');
      if (confirm('Replace your current progress with the last backup?')) restore(text);
    },
    file() { $('#file').click(); },
    solve, stop,
    reset() {
      stop();
      if (!api() || api().G.mode === 'title') return log('Start the level first.');
      el('#restartBtn').click(); log('Board reset.');
    },
    style() {
      const other = [...doc().querySelectorAll('#effectsSetting input')].find(i => !i.checked);
      if (!other) return log('Game not ready.');
      other.checked = true;
      other.dispatchEvent(new (win().Event)('change', { bubbles: true }));
      log('Visual style: ' + other.value + ' (juice and cut effects).');
    },
  };
  panel.addEventListener('click', e => { const b = e.target.closest('button[data-a]'); if (b) actions[b.dataset.a](); });

  $('#auto').checked = cfg.auto;
  $('#inf').checked = cfg.infinite;
  $('#skin').value = cfg.skin;
  $('#color').value = cfg.custom;
  $('#intro').value = cfg.intro;
  $('#intro').onchange = e => {
    cfg.intro = e.target.value; saveCfg();
    markCutKnown();
    installCutKnownHook();
    if (cfg.intro === 'skip') log('Skip: no intros, no cut tutorials (main + bin).');
    else if (cfg.intro === 'normal') log('Normal intro. Cut tutorials still suppressed by the mod.');
    else log('Custom intro on main levels. Bin title/cut tips skipped. Reset Board to preview.');
  };
  // Always open expanded — ignore any saved minimized state.
  cfg.min = false;
  try {
    const raw = JSON.parse(localStorage.getItem(CFG_KEY) || '{}');
    raw.min = false;
    localStorage.setItem(CFG_KEY, JSON.stringify(raw));
  } catch {}
  panel.classList.remove('min');
  const mainEl = panel.querySelector('main');
  if (mainEl) mainEl.style.cssText = 'display:block!important;padding:0 12px 12px;max-height:calc(100vh - 130px);overflow:auto';
  const minBtn = panel.querySelector('[data-a=min]');
  if (minBtn) minBtn.textContent = '–';
  panel.style.display = 'block';
  panel.style.zIndex = '2147483646';
  $('#auto').onchange = e => { cfg.auto = e.target.checked; saveCfg(); };
  $('#inf').onchange = e => {
    cfg.infinite = e.target.checked; saveCfg();
    const G = api()?.G;
    if (!cfg.infinite && G) { G.cutsLeft = Math.min(G.cutsLeft, G.cutsTotal); el('#cutN').textContent = G.cutsLeft + ' left'; }
  };
  $('#skin').onchange = e => { cfg.skin = e.target.value; saveCfg(); };
  $('#color').oninput = e => { cfg.custom = e.target.value; cfg.skin = $('#skin').value = 'custom'; saveCfg(); };

  $('#file').onchange = async e => {
    const f = e.target.files[0];
    e.target.value = '';
    if (f && confirm(`Replace your current progress with ${f.name}?`)) restore(await f.text());
  };

  const header = $('header');
  header.addEventListener('pointerdown', e => {
    // Clicking the header while minimized expands it (no need to hit the tiny +).
    if (cfg.min && !e.target.closest('button')) {
      actions.min();
      return;
    }
    if (e.target.closest('button')) return;
    const box = panel.getBoundingClientRect(), dx = e.clientX - box.left, dy = e.clientY - box.top;
    header.setPointerCapture(e.pointerId);
    if (frame) frame.style.pointerEvents = 'none';
    header.onpointermove = m => {
      panel.style.left = Math.max(0, Math.min(innerWidth - box.width, m.clientX - dx)) + 'px';
      panel.style.top = Math.max(0, Math.min(innerHeight - 40, m.clientY - dy)) + 'px';
      panel.style.right = 'auto';
    };
    header.onlostpointercapture = () => { header.onpointermove = null; if (frame) frame.style.pointerEvents = ''; };
  });

  // A level in the address bar loads once on start, and again if the link changes.
  let shared = location.hash;
  function openShared(hash) {
    if (!hash.startsWith('#level=')) return;
    const d = unpack(hash);
    if (d) playCustom(d); else log('That level link is damaged.');
  }
  window.addEventListener('hashchange', () => openShared(location.hash));

  window.__bpMod = { show: () => { panel.style.display = ''; }, loadLevel, solve, stop, cfg };
  function gameReady() {
    const g = api();
    if (!g || !g.G) return false;
    const btn = el('#startBtn');
    // Title: wait until Start is clickable. In-play / intro: API alone is enough.
    if (btn && g.G.mode === 'title') return !btn.disabled;
    return true;
  }

  function onGameReady() {
    custom = null;
    return waitFor(gameReady, 45000)
      .then(() => {
        $('#lv').value = current();
        markCutKnown();
        installCutKnownHook();
        log(
          (isUtopia() ? 'Utopia connected' : 'Game connected') +
          (IN_PLACE ? ' (in-place / paper door).' : '.')
        );
        const hash = shared;
        shared = '';
        openShared(hash);
      })
      .catch(e => log('Connect failed: ' + e.message));
  }

  if (frame) {
    frame.addEventListener('load', onGameReady);
    frame.src = URL_;
  } else {
    // Already inside the live Utopia frame.
    onGameReady();
  }
  requestAnimationFrame(upkeep);
})();
