/* vimdrill UI. Mounts into <div class="vd" id="vimdrill"> rendered by the Hugo
   shortcode. No inline code, no network, no eval: works under script-src 'self'.
   All dynamic text goes through esc(). */
(function () {
  'use strict';
  const root = document.getElementById('vimdrill');
  if (!root || root.dataset.ready) return;
  root.dataset.ready = '1';
  root.innerHTML = SKELETON();
  const $ = (s) => root.querySelector(s);
  const $$ = (s) => root.querySelectorAll(s);

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toks = (s) => tokenize(s).map((x) => (x === '<lt>' ? '<' : x));
  const KEY_NAMES = { '<Esc>': 'Esc', '<CR>': 'Enter', '<BS>': '⌫', ' ': '␣' };
  const keyName = (x) => KEY_NAMES[x] || (/^<C-(.+)>$/.test(x) ? 'Ctrl-' + x.slice(3, -1) : x);
  const k1 = (x) => `<kbd${x.length > 1 ? ' class="wide"' : ''}>${esc(keyName(x))}</kbd>`;
  const kbd = (seq) => toks(seq).map(k1).join('');
  // Command-line commands (:w, /foo) as one key cap, everything else key by key
  function kbdCompact(seq) {
    const ts = toks(seq);
    if (!/^[:/?]$/.test(ts[0])) return kbd(seq);
    let out = '', txt = '';
    const flush = () => { if (txt) { out += `<kbd class="wide">${esc(txt)}</kbd>`; txt = ''; } };
    for (const x of ts) { if (x.length === 1) txt += x; else { flush(); out += `<kbd class="wide">${esc(keyName(x))}</kbd>`; } }
    flush(); return out;
  }

  /* ---------- progress: localStorage is read as untrusted ---------- */
  const KEY = 'vimdrill.v1';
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
    $('.vd-rail').setAttribute('aria-label', t('stages'));
  }
  const stageDone = (s) => s.tasks.filter((x) => store.tasks[x.id]).length + s.cards.filter((c) => store.cards[c.id]).length;
  const stageTotal = (s) => s.tasks.length + s.cards.length;

  /* ---------- keyboard ---------- */
  // On a non-Latin keyboard layout, Normal-mode keys are read by physical
  // position (KeyboardEvent.code) as on a US layout, so commands work without
  // switching layouts. Text typed in Insert mode and on the command line is kept.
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
  // Ctrl-W/N/T close the tab or open windows and never reach the page,
  // except on macOS, where those actions live on Cmd.
  const MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '');
  const RESERVED = MAC ? '' : 'WNT';
  let nonLatin = false;
  function keyTok(e, raw) {
    if (e.metaKey || e.altKey) return null;
    if (e.ctrlKey) {
      if (e.code === 'BracketLeft') return '<Esc>';
      if (e.code === 'BracketRight') return '<C-]>';
      if (e.code === 'Backslash') return '<C-\\>';
      if (e.code === 'Digit6') return '<C-^>';
      const m = /^Key([A-Z])$/.exec(e.code);
      return m && !RESERVED.includes(m[1]) ? '<C-' + m[1].toLowerCase() + '>' : null;
    }
    if (e.key === 'Escape') return '<Esc>';
    if (e.key === 'Enter') return '<CR>';
    if (e.key === 'Backspace') return '<BS>';
    if (e.key.length !== 1) return null;
    const ch = e.key;
    if (/^[a-z]$/i.test(ch)) nonLatin = false; else if (NON_ASCII.test(ch)) nonLatin = true;
    if (raw) return ch;
    if (nonLatin || NON_ASCII.test(ch)) return usChar(e) || ch;
    return ch;
  }

  /* ---------- sticky blog chrome: keep the editor clear of the footer ---------- */
  const footer = () => document.querySelector('footer.hextra-footer');
  const navbar = () => document.querySelector('.hextra-nav-container');
  function measureChrome() {
    const f = footer();
    const h = f && getComputedStyle(f).position === 'sticky' ? f.getBoundingClientRect().height : 0;
    root.style.setProperty('--vd-footer-h', Math.ceil(h) + 'px');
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
  let stage, mode = 'tasks', taskIdx = 0, vim = null, task = null, typed = [], solved = false, showSol = false, drill = null;
  const pad = () => $('.vd-pad');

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
    vim = createVim(task.text, task.cur, { pre: task.pre, tw: task.tw, cms: task.cms });
    typed = []; solved = false; showSol = false;
  }
  function startDrill() {
    const q = stage.cards.slice();
    for (let i = q.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [q[i], q[j]] = [q[j], q[i]]; }
    drill = { q, typed: [], fix: false, first: true, ok: 0, miss: 0, streak: 0, total: q.length, done: false, flash: '' };
  }

  /* ---------- render ---------- */
  function renderRail() {
    let all = 0, got = 0;
    $('.vd-rail').innerHTML = STAGES.map((s, i) => {
      const d = stageDone(s), n = stageTotal(s); all += n; got += d;
      return `<button type="button" class="vd-st${i === store.stage ? ' on' : ''}${d === n ? ' full' : ''}" data-i="${i}"${i === store.stage ? ' aria-current="step"' : ''}>
        <span class="n">${i}</span><span class="t">${esc(s.title)}</span><span class="p">${d}/${n}</span>
        <span class="w">${esc(s.when)}</span><span></span>
        <span class="m"><i style="width:${Math.round(100 * d / n)}%"></i></span></button>`;
    }).join('');
    $('.vd-meter i').style.width = (100 * got / all).toFixed(1) + '%';
    $('.vd-count').textContent = t('of', got, all);
  }
  function renderStage() {
    $('.vd-stagehead').innerHTML = `<p class="vd-eyebrow">${esc(t('stage', store.stage, stage.when))}</p><h2>${esc(stage.title)}</h2><p class="vd-goal">${esc(stage.goal)}</p>`;
    $('.vd-cheat').innerHTML = `<h3 class="vd-h3">${esc(t('cheat'))}</h3><div class="vd-keys">` + stage.keys.map((k) => {
      const id = stage.id + ':' + k.k[0];
      const keys = k.show ? `<span class="vd-alt sep">${k.show.split(/\s{2,}/).map((x) => `<kbd class="wide">${esc(x)}</kbd>`).join(' ')}</span>` : k.k.map((a) => `<span class="vd-alt">${kbdCompact(a)}</span>`).join('');
      const since = k.since ? `<span class="vd-since">Nvim ${esc(k.since)}</span>` : '';
      const why = k.why && UI.why[k.why] ? `<span class="vd-why">${esc(UI.why[k.why])}</span>` : '';
      return `<div class="vd-krow${store.cards[id] ? ' got' : ''}"><span class="vd-kk">${keys}</span><span class="vd-kd">${esc(k.d)}${since}${why}</span></div>`;
    }).join('') + `</div>`;
    $('.vd-how').innerHTML = `<h3 class="vd-h3">${esc(t('outside'))}</h3><ul>${stage.how.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>`;
  }
  function renderTabs() {
    const tn = stage.tasks.length, td = stage.tasks.filter((x) => store.tasks[x.id]).length;
    const cd = stage.cards.filter((c) => store.cards[c.id]).length;
    $('.vd-tabs').innerHTML =
      (tn ? `<button type="button" role="tab" aria-selected="${mode === 'tasks'}" class="vd-tab${mode === 'tasks' ? ' on' : ''}" data-m="tasks">${esc(t('tabTasks'))}<span>${td}/${tn}</span></button>` : '') +
      `<button type="button" role="tab" aria-selected="${mode === 'drill'}" class="vd-tab${mode === 'drill' ? ' on' : ''}" data-m="drill">${esc(t('tabDrill'))}<span>${cd}/${stage.cards.length}</span></button>`;
  }
  const MODE_LABEL = { n: 'NORMAL', i: '-- INSERT --', v: '-- VISUAL --', V: '-- VISUAL LINE --', B: '-- VISUAL BLOCK --', cmd: 'COMMAND' };
  function renderTasks() {
    const S = vim.S, sel = vim.sel(), tg = task.goal.cur;
    let rows = '';
    S.lines.forEach((L, r) => {
      let row = '';
      for (let c = 0; c <= L.length; c++) {
        const ch = c < L.length ? L[c] : ' '; let k = '';
        if (sel && sel(r, c) && (c < L.length || L.length === 0)) k += ' vd-sel';
        if (tg && tg[0] === r && tg[1] === c) k += ' vd-tgt';
        if (r === S.r && c === S.c) k += S.mode === 'i' ? ' vd-cur ins' : S.mode === 'cmd' ? ' vd-cur dim' : ' vd-cur';
        row += k ? `<span class="${k.trim()}">${esc(ch)}</span>` : esc(ch);
      }
      rows += `<div class="vd-ln${r === S.r ? ' on' : ''}"><span class="vd-no">${r + 1}</span><span>${row}</span></div>`;
    });
    const label = S.insOne && S.mode === 'n' ? '-- (insert) --' : MODE_LABEL[S.mode];
    const left = S.mode === 'cmd' ? `<span class="vd-cmdl">${esc(S.cmdType + S.cmd)}<i class="vd-caret"></i></span>`
      : S.msg ? `<span class="vd-msg">${esc(S.msg)}</span>`
      : `<span class="vd-md ${S.insOne ? 'i' : S.mode}">${label}</span>${S.mrec ? `<span class="vd-rec">recording @${esc(S.mrec.n)}</span>` : ''}`;
    const status = `<div class="vd-status${S.bad ? ' bad' : ''}">${left}<span class="vd-pend">${esc(S.buf.map(keyName).join(''))}</span><span class="vd-pos">${S.r + 1},${S.c + 1}</span></div>`;
    const chips = stage.tasks.map((x, i) =>
      `<button type="button" class="vd-chip${i === taskIdx ? ' on' : ''}${store.tasks[x.id] ? ' done' : ''}" data-task="${i}" title="${esc(x.t)}"${i === taskIdx ? ' aria-current="true"' : ''}>${i + 1}</button>`).join('');
    const target = task.goal.text
      ? `<div class="vd-target"><span class="vd-lbl">${esc(t('want'))}</span><pre>${task.goal.text.map((l, r) => `<span class="${S.lines[r] === l ? 'same' : 'diff'}">${esc(l) || ' '}</span>`).join('\n')}</pre></div>`
      : `<div class="vd-target"><span class="vd-lbl">${esc(t('goal'))}</span><p>${esc(t('goalCur', tg[0] + 1, tg[1] + 1))}</p></div>`;
    const best = store.tasks[task.id];
    let foot;
    if (solved) {
      const n = typed.length, good = n <= task.par;
      foot = `<div class="vd-result ${good ? 'gold' : 'ok'}" role="status"><b>${esc(good ? t('clean') : t('ok'))}</b> ${esc(t('score', n, task.par))} ${good ? '' : esc(t('shorter')) + ' <span>' + kbd(task.sol) + '</span>'}
        <span class="vd-next">${esc(taskIdx < stage.tasks.length - 1 ? t('nextTask') : t('toDrill'))}</span></div>`;
    } else {
      foot = `<div class="vd-log"><span class="vd-lbl">${esc(t('pressed', typed.length, task.par))}${best ? esc(t('best', best)) : ''}</span><span class="vd-typed">${typed.slice(-28).map(k1).join('')}</span></div>` +
        (showSol ? `<div class="vd-result">${esc(t('solution'))} <span>${kbd(task.sol)}</span></div>` : '');
    }
    $('.vd-panel').innerHTML = `
      <div class="vd-thead"><div class="vd-chips">${chips}</div>
        <div class="vd-acts"><button type="button" class="idlab-btn vd-btn" data-a="reset">${esc(t('restart'))}</button><button type="button" class="idlab-btn vd-btn" data-a="sol">${esc(showSol ? t('hideSol') : t('showSol'))}</button></div></div>
      <p class="vd-tt">${esc(task.t)}</p><p class="vd-td">${esc(task.d)}</p>
      <div class="vd-work"><div class="vd-pad" tabindex="0" role="application" aria-label="${esc(t('ariaEd'))}">
        <div class="vd-ed">${rows}</div>${status}<div class="vd-veil">${esc(t('veil'))}</div></div>${target}</div>${foot}`;
  }
  function renderDrill() {
    const d = drill; let body;
    if (d.done) {
      body = `<div class="vd-dq"><p class="vd-dlbl">${esc(t('roundDone'))}</p><p class="vd-dprompt">${esc(t('firstTry', d.ok, d.total))}</p>
        <p class="vd-dnote">${esc(d.miss ? t('roundMiss', d.miss) : t('roundClean'))}</p></div>`;
    } else {
      const c = d.q[0];
      const ans = c.alts.map((a) => a.map(k1).join('')).join(` ${esc(t('or'))} `);
      body = `<div class="vd-dq${d.flash ? ' ' + d.flash : ''}"><p class="vd-dlbl">${esc(t('what', d.q.length))}</p><p class="vd-dprompt">${esc(c.q)}</p>
        <div class="vd-dtyped">${d.typed.map(k1).join('') || '<span class="vd-ph">…</span>'}</div>
        <p class="vd-dnote">${d.fix ? esc(t('fix', '§')).replace('§', ans) : esc(t('typeIt'))}</p></div>`;
    }
    const intro = stage.tasks.length ? '' : `<p class="vd-td">${esc(t('noTasks'))}</p>`;
    $('.vd-panel').innerHTML = `
      <div class="vd-thead"><div class="vd-stats"><span>${esc(t('sRight'))} <b>${d.ok}</b></span><span>${esc(t('sMiss'))} <b>${d.miss}</b></span><span>${esc(t('sStreak'))} <b>${d.streak}</b></span></div>
        <div class="vd-acts"><button type="button" class="idlab-btn vd-btn" data-a="redrill">${esc(t('again'))}</button></div></div>${intro}
      <div class="vd-work single"><div class="vd-pad" tabindex="0" role="application" aria-label="${esc(t('ariaDrill'))}">${body}<div class="vd-veil">${esc(t('veil'))}</div></div></div>`;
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
    const raw = vim.S.mode === 'i' || vim.S.mode === 'cmd';
    const x = keyTok(e, raw); if (!x) return;
    e.preventDefault();
    vim.feed(x); typed.push(x);
    const g = task.goal, S = vim.S;
    if (vim.idle() && (!g.text || S.lines.join('\n') === g.text.join('\n')) && (!g.cur || (S.r === g.cur[0] && S.c === g.cur[1]))) {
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
    const c = d.q[0];
    const prefix = (ty) => c.alts.some((a) => ty.length <= a.length && ty.every((y, i) => y === a[i]));
    if (x === '<BS>' && !prefix(d.typed.concat(x))) { d.typed.pop(); return renderPanel(true); }
    d.typed.push(x);
    if (!prefix(d.typed)) {
      if (d.first) { d.miss++; d.streak = 0; }
      d.first = false; d.fix = true; d.typed = []; d.flash = 'wrong';
    } else if (c.alts.some((a) => a.length === d.typed.length)) {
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
    if (document.activeElement !== pad() || e.key === 'Tab') return;
    e.stopImmediatePropagation();
    if (mode === 'tasks') taskKey(e); else drillKey(e);
  }, true);
  root.addEventListener('focusin', (e) => { if (e.target === pad()) keepVisible(); });

  root.addEventListener('click', (e) => {
    const st = e.target.closest('.vd-st'), tab = e.target.closest('.vd-tab'), chip = e.target.closest('.vd-chip');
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
    const out = $('.vd-shareout');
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
    <div class="vd-bar">
      <div class="vd-progress"><span class="vd-chrome" data-t="progress"></span><b class="vd-count">0</b><div class="vd-meter"><i></i></div></div>
      <div class="vd-tools">
        <button type="button" class="idlab-btn vd-btn" data-a="share" data-t="share"></button>
        <button type="button" class="vd-linkbtn" data-a="wipe" data-t="reset"></button>
      </div>
      <div class="vd-shareout" role="status" hidden></div>
    </div>
    <ul class="vd-rules">
      <li><b data-t2="r1.0"></b><span data-t2="r1.1"></span></li>
      <li><b data-t2="r2.0"></b><span data-t2="r2.1"></span></li>
      <li><b data-t2="r3.0"></b><span data-t2="r3.1"></span></li>
    </ul>
    <div class="vd-body">
      <nav class="vd-rail"></nav>
      <div class="vd-main">
        <section class="vd-stagehead"></section>
        <section class="vd-trainer"><div class="vd-tabs" role="tablist"></div><div class="vd-panel"></div></section>
        <p class="vd-note" data-t="note"></p>
        <section class="vd-cheat"></section>
        <section class="vd-how"></section>
      </div>
    </div>`;
  }

  fillStatic();
  measureChrome();
  selectStage(Math.min(Math.max(store.stage || 0, 0), STAGES.length - 1));
})();
