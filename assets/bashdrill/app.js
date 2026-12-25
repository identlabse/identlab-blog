/* bashdrill UI. Mounts into <div class="bd" id="bashdrill"> rendered by the Hugo
   shortcode. No inline code, no network, no eval: works under script-src 'self'.
   All dynamic text goes through esc(). */
(function () {
  'use strict';
  const root = document.getElementById('bashdrill');
  if (!root || root.dataset.ready) return;
  root.dataset.ready = '1';
  root.innerHTML = SKELETON();
  const $ = (s) => root.querySelector(s);
  const $$ = (s) => root.querySelectorAll(s);

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toks = tokenize;
  const NAMES = { CR: 'Enter', BS: 'Backspace', Del: 'Delete', Up: '↑', Down: '↓', Left: '←', Right: '→', lt: '<', gt: '>', '-': '-' };
  // <M-C-y> → Alt-Ctrl-Y
  function keyName(x) {
    if (x === ' ') return '␣';
    const m = x.length > 1 && /^<(M-)?(C-)?(.+)>$/.exec(x); if (!m) return x;
    const n = NAMES[m[3]] || (/^[a-z]$/.test(m[3]) ? m[3].toUpperCase() : m[3]);
    return (m[1] ? 'Alt-' : '') + (m[2] ? 'Ctrl-' : '') + n;
  }
  const k1 = (x) => `<kbd${x.length > 1 ? ' class="wide"' : ''}>${esc(keyName(x))}</kbd>`;
  // Runs of typed text become one key cap, special keys get their own
  function capsOf(ts) {
    let out = '', txt = '';
    const flush = () => { if (txt) { out += `<kbd class="wide">${esc(txt.replace(/^ | $/g, '␣'))}</kbd>`; txt = ''; } };
    for (const x of ts) { if (x.length === 1) txt += x; else { flush(); out += k1(x); } }
    flush(); return out;
  }
  const caps = (seq) => capsOf(toks(seq));

  /* ---------- progress: localStorage is read as untrusted ---------- */
  const KEY = 'bashdrill.v1';
  let store = { tasks: {}, cards: {}, stage: 0 };
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && typeof s === 'object') {
      for (const [k, v] of Object.entries(s.tasks || {})) if (Number.isFinite(v) && v > 0) store.tasks[k] = Math.floor(v);
      for (const k of Object.keys(s.cards || {})) store.cards[k] = 1;
      if (Number.isInteger(s.stage)) store.stage = s.stage;
    }
  } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {} };

  /* ---------- text ---------- */
  const t = (k, ...a) => { const v = UI[k]; return typeof v === 'function' ? v(...a) : v; };
  STAGES.forEach((s) => {
    s.cards = s.keys.filter((k) => !k.nd).map((k) => ({ id: s.id + ':' + k.k[0], alts: k.k.map(toks), k, q: k.q || k.d[0].toUpperCase() + k.d.slice(1) }));
    s.tasks.forEach((x) => { x.par = toks(x.sol).length; });
  });
  function fillStatic() {
    $$('[data-t]').forEach((el) => { el.textContent = t(el.dataset.t); });
    $$('[data-t2]').forEach((el) => { const [k, i] = el.dataset.t2.split('.'); el.textContent = UI[k][i]; });
    $('.bd-rail').setAttribute('aria-label', t('stages'));
  }
  const stageDone = (s) => s.tasks.filter((x) => store.tasks[x.id]).length + s.cards.filter((c) => store.cards[c.id]).length;
  const stageTotal = (s) => s.tasks.length + s.cards.length;

  /* ---------- keyboard ---------- */
  // Letters are read from the character the layout produces. On a non-Latin layout, and
  // with Alt on macOS (where Option types symbols), they are read by physical position
  // (KeyboardEvent.code) as on a US layout, so nothing here needs a layout switch.
  const US = {
    Minus: ['-', '_'], Equal: ['=', '+'], BracketLeft: ['[', '{'], BracketRight: [']', '}'], Backslash: ['\\', '|'],
    Semicolon: [';', ':'], Quote: ["'", '"'], Comma: [',', '<'], Period: ['.', '>'], Slash: ['/', '?'], Backquote: ['`', '~'],
    Digit1: ['1', '!'], Digit2: ['2', '@'], Digit3: ['3', '#'], Digit4: ['4', '$'], Digit5: ['5', '%'],
    Digit6: ['6', '^'], Digit7: ['7', '&'], Digit8: ['8', '*'], Digit9: ['9', '('], Digit0: ['0', ')']
  };
  const usChar = (e) => {
    const m = /^Key([A-Z])$/.exec(e.code);
    if (m) return e.shiftKey ? m[1] : m[1].toLowerCase();
    const u = US[e.code]; return u ? u[e.shiftKey ? 1 : 0] : null;
  };
  const NON_ASCII = /[^\x00-\x7f]/;
  // Ctrl-W/N/T close the tab or open windows and never reach the page, and Ctrl-Q quits
  // Firefox on Linux. On macOS those actions live on Cmd.
  const MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '');
  const RESERVED = MAC ? '' : 'wntq';
  const NAMED = { Enter: 'CR', Backspace: 'BS', Tab: 'Tab', Delete: 'Del', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Home: 'Home', End: 'End' };
  let nonLatin = false, esc1 = false; // esc1: Esc pressed, the next key gets Alt
  const base = (e) => (/^[\x21-\x7e]$/.test(e.key) && !(MAC && e.altKey) ? e.key : usChar(e));
  // Returns a token, 'esc' when Esc waits for its key, or null for keys left to the browser
  function keyTok(e, search) {
    if (e.metaKey || /^(Shift|Control|Alt|Meta|AltGraph|CapsLock)$/.test(e.key)) return null;
    const altGr = e.getModifierState && e.getModifierState('AltGraph') && e.key.length === 1;
    const alt = (e.altKey && !altGr) || esc1, ctrl = e.ctrlKey && !altGr;
    if (e.key === 'Escape' || (ctrl && e.code === 'BracketLeft')) { if (search) return '<Esc>'; esc1 = true; return 'esc'; }
    let t = null;
    if (NAMED[e.key]) {
      const n = NAMED[e.key];
      t = n === 'BS' && alt ? '<M-BS>' : ctrl || (alt && n !== 'BS') ? null : `<${n}>`;
    } else if (e.code === 'Space') t = ctrl ? '<C-Space>' : alt ? '<C-Space>' : ' ';
    else if (ctrl) {
      const c = base(e), k = c && c.toLowerCase();
      if (!k) return null;
      if (e.shiftKey && /^[a-z]$/.test(k)) return null; // copy, developer tools
      if (!alt && RESERVED.includes(k)) return null;
      // Ctrl-_ and Ctrl-/ send the same code in a terminal
      t = k === '_' || k === '/' || (k === '-' && e.shiftKey) ? '<C-_>' : /^[a-z\]\\]$/.test(k) ? `<${alt ? 'M-' : ''}C-${k}>` : null;
    } else if (alt) {
      const c = base(e); t = c ? `<M-${c === '<' ? 'lt' : c === '>' ? 'gt' : /^[A-Z]$/.test(c) ? c.toLowerCase() : c}>` : null;
    } else {
      if (e.key.length !== 1) return e.key === 'Dead' ? usChar(e) : null;
      if (/^[a-z]$/i.test(e.key)) nonLatin = false; else if (NON_ASCII.test(e.key)) nonLatin = true;
      t = nonLatin || NON_ASCII.test(e.key) ? usChar(e) || e.key : e.key;
    }
    if (t) esc1 = false;
    return t;
  }

  /* ---------- sticky blog chrome: keep the editor clear of the footer ---------- */
  const footer = () => document.querySelector('footer.hextra-footer');
  const navbar = () => document.querySelector('.hextra-nav-container');
  function measureChrome() {
    const f = footer();
    const h = f && getComputedStyle(f).position === 'sticky' ? f.getBoundingClientRect().height : 0;
    root.style.setProperty('--bd-footer-h', Math.ceil(h) + 'px');
  }
  function keepVisible() {
    const p = pad(); if (!p) return;
    const r = p.getBoundingClientRect(), f = footer(), n = navbar();
    const fr = f && getComputedStyle(f).position === 'sticky' ? f.getBoundingClientRect() : null;
    const bottom = fr && fr.top < innerHeight ? fr.top : innerHeight;
    const top = n ? n.getBoundingClientRect().bottom : 0;
    if (r.bottom > bottom - 8 && r.height < bottom - top - 16) window.scrollBy(0, r.bottom - bottom + 16);
    else if (r.top < top + 8) window.scrollBy(0, r.top - top - 16);
  }
  window.addEventListener('resize', measureChrome);

  /* ---------- state ---------- */
  let stage, mode = 'tasks', taskIdx = 0, sh = null, task = null, typed = [], solved = false, showSol = false, drill = null;
  const pad = () => $('.bd-pad');

  function selectStage(i) {
    store.stage = i; save(); stage = STAGES[i];
    mode = stage.tasks.length ? 'tasks' : 'drill';
    const firstOpen = stage.tasks.findIndex((x) => !store.tasks[x.id]);
    taskIdx = firstOpen < 0 ? 0 : firstOpen;
    if (mode === 'tasks') loadTask(taskIdx); else startDrill();
    renderAll();
  }
  function loadTask(i) {
    taskIdx = i; task = stage.tasks[i];
    sh = createShell(task.line, task); esc1 = false;
    typed = []; solved = false; showSol = false;
  }
  function startDrill() {
    const q = stage.cards.slice();
    for (let i = q.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [q[i], q[j]] = [q[j], q[i]]; }
    esc1 = false;
    drill = { q, typed: [], fix: false, first: true, ok: 0, miss: 0, streak: 0, total: q.length, done: false, flash: '' };
  }

  /* ---------- render ---------- */
  function renderRail() {
    let all = 0, got = 0;
    $('.bd-rail').innerHTML = STAGES.map((s, i) => {
      const d = stageDone(s), n = stageTotal(s); all += n; got += d;
      return `<button type="button" class="bd-st${i === store.stage ? ' on' : ''}${d === n ? ' full' : ''}" data-i="${i}"${i === store.stage ? ' aria-current="step"' : ''}>
        <span class="n">${i}</span><span class="t">${esc(s.title)}</span><span class="p">${d}/${n}</span>
        <span class="w">${esc(s.when)}</span><span></span>
        <span class="m"><i style="width:${Math.round(100 * d / n)}%"></i></span></button>`;
    }).join('');
    $('.bd-meter i').style.width = (100 * got / all).toFixed(1) + '%';
    $('.bd-count').textContent = t('of', got, all);
  }
  function renderStage() {
    $('.bd-stagehead').innerHTML = `<p class="bd-eyebrow">${esc(t('stage', store.stage, stage.when))}</p><h2>${esc(stage.title)}</h2><p class="bd-goal">${esc(stage.goal)}</p>`;
    $('.bd-cheat').innerHTML = `<h3 class="bd-h3">${esc(t('cheat'))}</h3><div class="bd-keys">` + stage.keys.map((k) => {
      const id = k.nd ? '' : stage.id + ':' + k.k[0];
      const keys = k.show ? `<span class="bd-alt sep">${esc(k.show).split(' or ').map((x) => `<kbd class="wide">${x}</kbd>`).join(' ' + esc(t('or')) + ' ')}</span>` : k.k.map((a) => `<span class="bd-alt">${caps(a)}</span>`).join('');
      const fn = k.fn ? `<span class="bd-fn">${esc(k.fn)}</span>` : '';
      const why = k.why && UI.why[k.why] ? `<span class="bd-why">${esc(UI.why[k.why])}</span>` : '';
      return `<div class="bd-krow${store.cards[id] ? ' got' : ''}"><span class="bd-kk">${keys}</span><span class="bd-kd">${esc(k.d)}${fn}${why}</span></div>`;
    }).join('') + `</div>`;
    $('.bd-how').innerHTML = `<h3 class="bd-h3">${esc(t('outside'))}</h3><ul>${stage.how.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>`;
  }
  function renderTabs() {
    const tn = stage.tasks.length, td = stage.tasks.filter((x) => store.tasks[x.id]).length;
    const cd = stage.cards.filter((c) => store.cards[c.id]).length;
    $('.bd-tabs').innerHTML =
      (tn ? `<button type="button" role="tab" aria-selected="${mode === 'tasks'}" class="bd-tab${mode === 'tasks' ? ' on' : ''}" data-m="tasks">${esc(t('tabTasks'))}<span>${td}/${tn}</span></button>` : '') +
      `<button type="button" role="tab" aria-selected="${mode === 'drill'}" class="bd-tab${mode === 'drill' ? ' on' : ''}" data-m="drill">${esc(t('tabDrill'))}<span>${cd}/${stage.cards.length}</span></button>`;
  }
  const PS = '$ ';
  const show = (c) => (c === '\t' ? '⇥' : c);
  // One command line with cursor, dashed goal cell and search match
  function lineHtml(text, o) {
    let row = '';
    for (let c = 0; c <= text.length; c++) {
      const k = [];
      if (o.hit && c >= o.hit[0] && c < o.hit[1]) k.push('bd-hit');
      if (o.tgt === c) k.push('bd-tgt');
      if (o.cur === c) k.push('bd-cur');
      if (c === text.length && !k.length) break;
      const ch = esc(c < text.length ? show(text[c]) : ' ');
      row += k.length ? `<span class="${k.join(' ')}">${ch}</span>` : ch;
    }
    return row;
  }
  // Expected line: the part that already matches at both ends is muted
  function diffHtml(want, have) {
    let a = 0, b = 0; const n = Math.min(want.length, have.length);
    while (a < n && want[a] === have[a]) a++;
    while (b < n - a && want[want.length - 1 - b] === have[have.length - 1 - b]) b++;
    const part = (cls, x) => (x ? `<span class="${cls}">${esc(x.split('').map(show).join(''))}</span>` : '');
    return part('same', want.slice(0, a)) + part('diff', want.slice(a, want.length - b)) + part('same', want.slice(want.length - b)) || `<span class="same">${esc(t('wantEmpty'))}</span>`;
  }
  function targetHtml(S) {
    const g = task.goal, box = (l, body) => `<div><span class="bd-lbl">${esc(t(l))}</span>${body}</div>`;
    let h = '';
    const runs = g.ran || g.argv;
    if (runs) h += box(runs.length > 1 ? 'wantRuns' : 'wantRun', `<pre>${runs.map((x) => `<span class="diff">${esc(x)}</span>`).join('\n')}</pre>`);
    if (g.line !== undefined) {
      const p = parseLine(g.line);
      if (p.marked && p.line === S.line) h += box('wantCur', `<pre><span class="same">${lineHtml(p.line, { tgt: p.point })}</span></pre>`);
      else h += box(runs ? 'wantThen' : 'want', `<pre>${diffHtml(p.line, S.line)}</pre>`);
    }
    if (task.hist) h += box('histLbl', `<pre><span class="same">${task.hist.map(esc).join('\n')}</span></pre>`);
    if (task.files) h += box('filesLbl', `<pre><span class="same">${task.files.map(esc).join('\n')}</span></pre>`);
    return `<div class="bd-target">${h}</div>`;
  }
  function renderTasks() {
    const S = sh.S, g = task.goal, p = g.line !== undefined ? parseLine(g.line) : null;
    const past = S.out.slice(-10).map((o) => (o.p !== undefined
      ? `<div class="bd-row past"><span class="bd-ps">${PS}</span>${esc(o.p.replace(/\t/g, '⇥'))}</div>`
      : `<div class="bd-row ${o.err ? 'err' : 'out'}">${o.exp ? '→ ' : ''}${esc(o.t)}</div>`)).join('');
    const q = S.is;
    const ps = q ? `(${q.fail ? 'failed ' : ''}${q.dir < 0 ? 'reverse-' : ''}i-search)\`${q.pat}': ` : PS;
    const hit = q && q.pat && !q.fail ? [S.point, S.point + q.pat.length] : null;
    const rows = past + `<div class="bd-row${q ? ' search' : ''}"><span class="bd-ps">${esc(ps)}</span>${lineHtml(S.line, { cur: S.point, tgt: p && p.marked && p.line === S.line && !solved ? p.point : -1, hit })}</div>`;
    const md = q ? 'modeSearch' : S.pend === 'q' ? 'modeQuote' : S.pend ? 'modeFind' : S.rec ? 'modeRec' : 'mode';
    const cut = S.ring.length ? S.ring[S.ringAt] : '';
    const left = S.msg ? `<span class="bd-msg">${esc(S.msg)}</span>`
      : `<span class="bd-md${md === 'mode' ? '' : ' s'}">${esc(t(md))}</span>${cut && !q ? `<span class="bd-cut">${esc(t('lastCut', cut.replace(/\t/g, '⇥')))}</span>` : ''}`;
    const pend = (S.arg !== null ? `(arg: ${S.arg}) ` : '') + (S.pre ? keyName(S.pre) + ' …' : '') + (esc1 ? 'Esc …' : '');
    const status = `<div class="bd-status${S.bell ? ' bad' : ''}">${left}<span class="bd-pend">${esc(pend)}</span><span class="bd-pos">${S.point}/${S.line.length}</span></div>`;
    const chips = stage.tasks.map((x, i) =>
      `<button type="button" class="bd-chip${i === taskIdx ? ' on' : ''}${store.tasks[x.id] ? ' done' : ''}" data-task="${i}" title="${esc(x.t)}"${i === taskIdx ? ' aria-current="true"' : ''}>${i + 1}</button>`).join('');
    const target = targetHtml(S);
    const best = store.tasks[task.id];
    let foot;
    if (solved) {
      const n = typed.length, good = n <= task.par;
      foot = `<div class="bd-result ${good ? 'gold' : 'ok'}" role="status"><b>${esc(good ? t('clean') : t('ok'))}</b> ${esc(t('score', n, task.par))} ${good ? '' : esc(t('shorter')) + ' <span>' + caps(task.sol) + '</span>'}
        <span class="bd-next">${esc(taskIdx < stage.tasks.length - 1 ? t('nextTask') : t('toDrill'))}</span></div>`;
    } else {
      foot = `<div class="bd-log"><span class="bd-lbl">${esc(t('pressed', typed.length, task.par))}${best ? esc(t('best', best)) : ''}</span><span class="bd-typed">${capsOf(typed.slice(-60))}</span></div>` +
        (showSol ? `<div class="bd-result">${esc(t('solution'))} <span>${caps(task.sol)}</span></div>` : '');
    }
    $('.bd-panel').innerHTML = `
      <div class="bd-thead"><div class="bd-chips">${chips}</div>
        <div class="bd-acts"><button type="button" class="idlab-btn bd-btn" data-a="reset">${esc(t('restart'))}</button><button type="button" class="idlab-btn bd-btn" data-a="sol">${esc(showSol ? t('hideSol') : t('showSol'))}</button></div></div>
      <p class="bd-tt">${esc(task.t)}</p><p class="bd-td">${esc(task.d)}</p>
      <div class="bd-work"><div class="bd-pad" tabindex="0" role="application" aria-label="${esc(t('ariaEd'))}">
        <div class="bd-term">${rows}</div>${status}<div class="bd-veil">${esc(t('veil'))}</div></div>${target}</div>${foot}`;
  }
  function renderDrill() {
    const d = drill; let body;
    if (d.done) {
      body = `<div class="bd-dq"><p class="bd-dlbl">${esc(t('roundDone'))}</p><p class="bd-dprompt">${esc(t('firstTry', d.ok, d.total))}</p>
        <p class="bd-dnote">${esc(d.miss ? t('roundMiss', d.miss) : t('roundClean'))}</p></div>`;
    } else {
      const c = d.q[0];
      const ans = c.alts.map(capsOf).join(` ${esc(t('or'))} `);
      body = `<div class="bd-dq${d.flash ? ' ' + d.flash : ''}"><p class="bd-dlbl">${esc(t('what', d.q.length))}</p><p class="bd-dprompt">${esc(c.q)}</p>
        <div class="bd-dtyped">${capsOf(d.typed) + (esc1 ? '<kbd class="wide">Esc</kbd>' : '') || '<span class="bd-ph">…</span>'}</div>
        <p class="bd-dnote">${d.fix ? esc(t('fix', '§')).replace('§', ans) : esc(t('typeIt'))}</p></div>`;
    }
    const intro = stage.tasks.length ? '' : `<p class="bd-td">${esc(t('noTasks'))}</p>`;
    $('.bd-panel').innerHTML = `
      <div class="bd-thead"><div class="bd-stats"><span>${esc(t('sRight'))} <b>${d.ok}</b></span><span>${esc(t('sMiss'))} <b>${d.miss}</b></span><span>${esc(t('sStreak'))} <b>${d.streak}</b></span></div>
        <div class="bd-acts"><button type="button" class="idlab-btn bd-btn" data-a="redrill">${esc(t('again'))}</button></div></div>${intro}
      <div class="bd-work single"><div class="bd-pad" tabindex="0" role="application" aria-label="${esc(t('ariaDrill'))}">${body}<div class="bd-veil">${esc(t('veil'))}</div></div></div>`;
  }
  function renderPanel(focus) {
    const had = focus || document.activeElement === pad();
    if (mode === 'tasks') renderTasks(); else renderDrill();
    if (had) { pad().focus({ preventScroll: true }); keepVisible(); }
  }
  function renderAll(focus) { renderRail(); renderStage(); renderTabs(); renderPanel(focus); }

  /* ---------- input ---------- */
  function taskKey(e) {
    if (solved) {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (taskIdx < stage.tasks.length - 1) loadTask(taskIdx + 1); else { mode = 'drill'; startDrill(); renderTabs(); }
        renderPanel(true);
      }
      return;
    }
    const x = keyTok(e, !!sh.S.is); if (!x) return;
    e.preventDefault();
    if (x === 'esc') return renderPanel(true);
    const ends = sh.S.ends;
    sh.feed(x); typed.push(x);
    const again = retry(sh, task, ends);
    if (again) { sh = again; typed = []; sh.S.msg = t('retry'); return renderPanel(true); }
    if (goalMet(sh, task.goal)) {
      solved = true;
      const b = store.tasks[task.id]; store.tasks[task.id] = b ? Math.min(b, typed.length) : typed.length; save();
      renderRail(); renderTabs();
    }
    renderPanel(true);
  }
  function drillKey(e) {
    const d = drill;
    if (d.done) { if (e.key === 'Enter') { e.preventDefault(); startDrill(); renderPanel(true); } return; }
    const x = keyTok(e, false); if (!x) return;
    e.preventDefault(); d.flash = '';
    if (x === 'esc') return renderPanel(true);
    const c = d.q[0];
    const prefix = (ty) => c.alts.some((a) => ty.length <= a.length && ty.every((y, i) => y === a[i]));
    if (x === '<BS>' && d.typed.length && !prefix(d.typed.concat(x))) { d.typed.pop(); return renderPanel(true); }
    d.typed.push(x);
    if (!prefix(d.typed)) {
      if (d.first) { d.miss++; d.streak = 0; }
      d.first = false; d.fix = true; d.typed = []; d.flash = 'wrong';
    } else if (c.alts.some((a) => a.length === d.typed.length && a.every((y, i) => y === d.typed[i]))) {
      d.q.shift();
      if (d.first) { d.ok++; d.streak++; store.cards[c.id] = 1; save(); renderRail(); renderTabs(); renderStage(); }
      else d.q.splice(Math.min(3, d.q.length), 0, c);
      d.typed = []; d.fix = false; d.first = true; d.flash = 'right';
      if (!d.q.length) d.done = true;
    }
    renderPanel(true);
  }
  // Capture phase on window: runs before the theme's document-level hotkeys
  // (search on "/" and Ctrl/Cmd-K), so typing in the editor never opens search.
  // Outside the editor nothing is intercepted.
  window.addEventListener('keydown', (e) => {
    if (document.activeElement !== pad()) return;
    // Shift-Tab always leaves the terminal; Tab too once there is nothing left to type
    if (e.key === 'Tab' && (e.shiftKey || (mode === 'tasks' ? solved : drill.done))) return;
    e.stopImmediatePropagation();
    if (mode === 'tasks') taskKey(e); else drillKey(e);
  }, true);
  root.addEventListener('focusin', (e) => { if (e.target === pad()) keepVisible(); });

  // Bash fingers press Ctrl-W. In a browser it closes the tab, so while a task is in
  // progress in the focused terminal the browser is asked to confirm. The listener
  // exists only while the terminal has focus.
  const inWork = () => document.activeElement === pad() && (mode === 'tasks' ? typed.length > 0 && !solved : !drill.done && drill.ok + drill.miss > 0);
  const confirmLeave = (e) => { if (inWork()) { e.preventDefault(); e.returnValue = ''; } };
  root.addEventListener('focusin', (e) => { if (e.target === pad()) window.addEventListener('beforeunload', confirmLeave); });
  root.addEventListener('focusout', (e) => { if (e.target === pad()) window.removeEventListener('beforeunload', confirmLeave); });

  root.addEventListener('click', (e) => {
    const st = e.target.closest('.bd-st'), tab = e.target.closest('.bd-tab'), chip = e.target.closest('.bd-chip');
    const act = e.target.closest('[data-a]');
    if (st) return selectStage(+st.dataset.i);
    if (tab) {
      if (tab.dataset.m === mode) return;
      mode = tab.dataset.m; if (mode === 'tasks') loadTask(taskIdx); else startDrill();
      renderTabs(); return renderPanel(true);
    }
    if (chip) { loadTask(+chip.dataset.task); return renderPanel(true); }
    if (!act) return;
    const a = act.dataset.a;
    if (a === 'reset') { loadTask(taskIdx); renderPanel(true); }
    else if (a === 'sol') { showSol = !showSol; renderPanel(true); }
    else if (a === 'redrill') { startDrill(); renderPanel(true); }
    else if (a === 'share') share();
    else if (a === 'wipe') wipe(act);
  });
  function wipe(b) {
    if (b.dataset.arm) {
      store = { tasks: {}, cards: {}, stage: 0 }; save(); delete b.dataset.arm; b.textContent = t('reset'); selectStage(0);
    } else {
      b.dataset.arm = '1'; b.textContent = t('resetSure');
      setTimeout(() => { delete b.dataset.arm; b.textContent = t('reset'); }, 3000);
    }
  }
  // The Clipboard API exists only in a secure context (https, localhost). Over a
  // plain-http LAN preview fall back to a hidden textarea + execCommand('copy').
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise((resolve, reject) => {
      const ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.top = '-9999px';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy') ? resolve() : reject(new Error('copy failed')); } catch (err) { reject(err); }
      finally { document.body.removeChild(ta); }
    });
  }
  // Share: system share sheet where available, else copy the link, else show it
  async function share() {
    const fromPage = root.dataset.shareUrl || '';
    const url = /^https?:\/\//.test(fromPage) ? fromPage : location.href.split('#')[0];
    const out = $('.bd-shareout');
    try {
      if (navigator.share) { await navigator.share({ title: t('title'), text: t('shareText'), url }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    try {
      await copyText(url);
      out.textContent = t('copied'); out.hidden = false; setTimeout(() => { out.hidden = true; }, 2500);
    } catch (e) {
      out.textContent = t('copyHint');
      const inp = document.createElement('input'); inp.readOnly = true; inp.value = url; inp.setAttribute('aria-label', t('copyHint'));
      out.appendChild(inp); out.hidden = false; inp.focus(); inp.select();
    }
  }

  function SKELETON() {
    return `
    <div class="bd-bar">
      <div class="bd-progress"><span class="bd-chrome" data-t="progress"></span><b class="bd-count">0</b><div class="bd-meter"><i></i></div></div>
      <div class="bd-tools">
        <button type="button" class="idlab-btn bd-btn" data-a="share" data-t="share"></button>
        <button type="button" class="bd-linkbtn" data-a="wipe" data-t="reset"></button>
      </div>
      <div class="bd-shareout" role="status" hidden></div>
    </div>
    <ul class="bd-rules">
      <li><b data-t2="r1.0"></b><span data-t2="r1.1"></span></li>
      <li><b data-t2="r2.0"></b><span data-t2="r2.1"></span></li>
      <li><b data-t2="r3.0"></b><span data-t2="r3.1"></span></li>
    </ul>
    <div class="bd-body">
      <nav class="bd-rail"></nav>
      <div class="bd-main">
        <section class="bd-stagehead"></section>
        <section class="bd-trainer"><div class="bd-tabs" role="tablist"></div><div class="bd-panel"></div></section>
        <p class="bd-note" data-t="note"></p>
        <section class="bd-cheat"></section>
        <section class="bd-how"></section>
      </div>
    </div>`;
  }

  fillStatic();
  measureChrome();
  selectStage(Math.min(Math.max(store.stage || 0, 0), STAGES.length - 1));
})();
