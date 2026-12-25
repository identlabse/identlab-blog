/* bashdrill engine: a GNU readline (emacs mode) line editor with bash history,
   history expansion, brace expansion and file name completion. No DOM.
   Behaviour follows bash 5.2 / readline 8.2 defaults and is replayed against
   real bash by tests/bash-crosscheck.py.

   Keys are tokens: a printable character, or <C-a>, <M-f>, <M-C-y>, <Tab>, <CR>,
   <BS>, <M-BS>, <Del>, <Esc>, <Up>, <Down>, <Left>, <Right>, <Home>, <End>.
   Inside <M-...> the characters < and > are written lt and gt. */
const TOKEN = /<(?:M-)?C-(?:lt|gt|Space|[^\s<>])>|<M-(?:lt|gt|BS|[^\s<>])>|<(?:Tab|CR|BS|Del|Esc|Up|Down|Left|Right|Home|End)>|[\s\S]/g;
function tokenize(s) { return s.match(TOKEN) || []; }

const CARET = '\u2038'; // marks the cursor in task lines
function parseLine(s) {
  const i = s.indexOf(CARET);
  return i < 0 ? { line: s, point: s.length, marked: false } : { line: s.slice(0, i) + s.slice(i + 1), point: i, marked: true };
}

/* ---------- words the way the history library splits them ---------- */
function historyWords(s) {
  const out = []; let i = 0;
  while (i < s.length) {
    if (/\s/.test(s[i])) { i++; continue; }
    const st = i;
    if (s[i] === '#') break; // a comment has no words
    if (/[;&|<>()]/.test(s[i])) {
      const two = s.slice(i, i + 2);
      if (/^(<\(|>\()$/.test(two)) { i += 2; let d = 1; while (i < s.length && d) { if (s[i] === '(') d++; if (s[i] === ')') d--; i++; } }
      else if (s.slice(i, i + 3) === '<<<') i += 3;
      else if (/^(;;|&&|\|\||<<|>>|<&|>&|&>|>\||\|&|<>)$/.test(two)) i += 2;
      else i++;
      if (!/^[<>]\(/.test(s.slice(st, i))) { out.push(s.slice(st, i)); continue; }
    }
    let q = '', d = 0;
    for (; i < s.length; i++) {
      const c = s[i];
      if (q) { if (c === '\\' && q === '"') i++; else if (c === q) q = ''; continue; }
      if (c === '\\') { i++; continue; }
      if (c === '"' || c === "'" || c === '`') { q = c; continue; }
      if (c === '$' && s[i + 1] === '(') { d++; i++; continue; }
      if (d) { if (c === '(') d++; if (c === ')') d--; continue; }
      if (/[\s;&|<>()]/.test(c)) break;
    }
    out.push(s.slice(st, Math.min(i, s.length)));
  }
  return out;
}

/* ---------- history expansion: ! and ^ ---------- */
// Returns { text, changed, print, error }
function expandHistory(line, hist) {
  if (line[0] === '^') line = '!!:s' + line;
  let out = '', i = 0, changed = false, print = false, sq = false, dq = false;
  while (i < line.length) {
    const c = line[i];
    if (c === '\\') { out += line.slice(i, i + 2); i += 2; continue; }
    if (c === "'" && !dq) { sq = !sq; out += c; i++; continue; }
    if (c === '"' && !sq) { dq = !dq; out += c; i++; continue; }
    if (c === '#' && !sq && !dq && (!i || /\s/.test(line[i - 1]))) { out += line.slice(i); break; }
    const nx = line[i + 1];
    if (c !== '!' || sq || nx === undefined || /[\s=]/.test(nx) || nx === '(' || (dq && nx === '"')) { out += c; i++; continue; }
    const start = i; i++;
    let ev = null, m; const rest = () => line.slice(i);
    if (nx === '!') { ev = hist[hist.length - 1]; i++; }
    else if (/[:$^*]/.test(nx)) ev = hist[hist.length - 1];
    else if ((m = /^-?\d+/.exec(rest()))) { const n = +m[0]; ev = n < 0 ? hist[hist.length + n] : hist[n - 1]; i += m[0].length; }
    else if (nx === '#') { ev = out; i++; }
    else if (nx === '?') {
      m = /^\?([^?]*)\??/.exec(rest()); i += m[0].length;
      for (let h = hist.length - 1; h >= 0 && ev === null; h--) if (hist[h].includes(m[1])) ev = hist[h];
    } else {
      m = /^[^\s:;&()|<>"^$*]+/.exec(rest()); if (!m) { out += c; continue; }
      i += m[0].length;
      for (let h = hist.length - 1; h >= 0 && ev === null; h--) if (hist[h].startsWith(m[0])) ev = hist[h];
    }
    if (ev === null || ev === undefined) return { error: line.slice(start, i) + ': event not found' };
    // word designator
    const w = historyWords(ev), last = w.length - 1; let a = -1, b = -1, spec = '';
    const D = /^:?([\^$*])|^:(\d+)-(\d+)|^:(\d+)-\$|^:(\d+)([*-])|^:(\d+)|^:?-(\d+)/;
    if ((m = D.exec(rest()))) {
      spec = m[0]; i += m[0].length;
      if (m[1] === '^') a = b = 1; else if (m[1] === '$') a = b = last; else if (m[1] === '*') { a = 1; b = last; }
      else if (m[2]) { a = +m[2]; b = +m[3]; } else if (m[4]) { a = +m[4]; b = last; }
      else if (m[5]) { a = +m[5]; b = m[6] === '*' ? last : last - 1; }
      else if (m[7]) a = b = +m[7]; else { a = 0; b = +m[8]; }
      if (m[1] === '*' && last < 1) ev = '';
      else if (a > last || b > last || a > b) return { error: spec + ': bad word specifier' };
      else ev = w.slice(a, b + 1).join(' ');
    }
    // modifiers
    while (line[i] === ':') {
      m = /^:(g|a)?(s|&|[htrepq])/.exec(rest()); if (!m) break;
      i += m[0].length; const g = !!m[1];
      if (m[2] === 'h') ev = ev.includes('/') ? ev.slice(0, ev.lastIndexOf('/')) || '/' : ev;
      else if (m[2] === 't') ev = ev.slice(ev.lastIndexOf('/') + 1);
      else if (m[2] === 'r') ev = ev.includes('.') ? ev.slice(0, ev.lastIndexOf('.')) : ev;
      else if (m[2] === 'e') ev = ev.includes('.') ? ev.slice(ev.lastIndexOf('.')) : ev;
      else if (m[2] === 'p') print = true;
      else if (m[2] === 'q') ev = "'" + ev.replace(/'/g, "'\\''") + "'";
      else if (m[2] === 's') {
        const del = line[i++]; const take = () => { let t = ''; while (i < line.length && line[i] !== del) { if (line[i] === '\\' && line[i + 1] === del) i++; t += line[i++]; } i++; return t; };
        const from = take(), to = take(); i = Math.min(i, line.length);
        if (!from || !ev.includes(from)) return { error: line.slice(start, i) + ': substitution failed' };
        const rep = to.replace(/\\?&/g, (x) => (x === '&' ? from : '&'));
        ev = g ? ev.split(from).join(rep) : ev.replace(from, () => rep);
      }
    }
    out += ev; changed = true;
  }
  return { text: out, changed, print };
}

/* ---------- brace expansion ---------- */
function expandBraces(word) {
  let q = '';
  for (let i = 0; i < word.length; i++) {
    const c = word[i];
    if (q) { if (c === q) q = ''; continue; }
    if (c === '\\') { i++; continue; }
    if (c === '"' || c === "'") { q = c; continue; }
    if (c !== '{' || word[i - 1] === '$') continue;
    let d = 0, j = i, cuts = [i];
    for (; j < word.length; j++) {
      if (word[j] === '\\') { j++; continue; }
      if (word[j] === '{') d++;
      else if (word[j] === '}') { if (!--d) break; }
      else if (word[j] === ',' && d === 1) cuts.push(j);
    }
    if (j >= word.length) continue;
    const pre = word.slice(0, i), post = expandBraces(word.slice(j + 1)), body = word.slice(i + 1, j);
    let items = null, m;
    if (cuts.length > 1) { cuts.push(j); items = []; for (let k = 0; k + 1 < cuts.length; k++) items.push(...expandBraces(word.slice(cuts[k] + 1, cuts[k + 1]))); }
    else if ((m = /^(-?\d+)\.\.(-?\d+)(?:\.\.(-?\d+))?$/.exec(body))) {
      const a = +m[1], b = +m[2], s = Math.abs(+(m[3] || 1)) || 1; items = [];
      const pad = /^-?0\d/.test(m[1]) || /^-?0\d/.test(m[2]) ? Math.max(m[1].length, m[2].length) : 0;
      for (let v = a; a <= b ? v <= b : v >= b; v += a <= b ? s : -s) items.push(String(v).padStart(pad, '0'));
    } else if ((m = /^([a-z])\.\.([a-z])$/i.exec(body))) {
      const a = m[1].charCodeAt(0), b = m[2].charCodeAt(0); items = [];
      for (let v = a; a <= b ? v <= b : v >= b; v += a <= b ? 1 : -1) items.push(String.fromCharCode(v));
    }
    if (!items) continue;
    const out = [];
    for (const it of items) for (const p of post) out.push(pre + it + p);
    return out;
  }
  return [word];
}
const expandCommand = (s) => historyWords(s).map((w) => expandBraces(w).filter((x) => x !== '').join(' ')).join(' ');

/* ---------- the line editor ---------- */
// opts: hist: [lines, oldest first], files: ['src/', 'src/main.c'], cmds: [names], pre: keys
function createShell(line0, opts) {
  opts = opts || {};
  const start = parseLine(line0 || '');
  const S = {
    line: start.line, point: start.point, mark: 0,
    hist: (opts.hist || []).slice(), hpos: 0, edits: {},
    ring: [], ringAt: 0, undo: [], out: [], ran: [], argv: [],
    arg: null, argNeg: false, argDigits: false, pre: '', pend: '', is: null, lastIs: '',
    msg: '', bell: false, macro: null, rec: null, ends: 0
  };
  S.hpos = S.hist.length;
  const files = opts.files || [], cmds = (opts.cmds || []).slice().sort();
  let last = '', cmd = '', depth = 0; // last/current command name, macro depth
  let yank = null, larg = null, tabMoved = false, pendN = 1;

  const ding = (m) => { S.bell = true; if (m) S.msg = m; };
  const isw = (c) => c !== undefined && /[\p{L}\p{N}]/u.test(c);

  /* text changes with readline's undo records */
  function ins(t, at) {
    if (!t) return;
    const p = at === undefined ? S.point : at;
    S.line = S.line.slice(0, p) + t + S.line.slice(p); S.point = p + t.length;
    const u = S.undo[S.undo.length - 1];
    if (t.length === 1 && u && u.k === 'i' && u.e === p && u.e - u.s < 20) u.e++;
    else S.undo.push({ k: 'i', s: p, e: p + t.length });
  }
  function del(a, b) {
    if (a > b) [a, b] = [b, a];
    if (a === b) return '';
    const t = S.line.slice(a, b);
    S.line = S.line.slice(0, a) + S.line.slice(b);
    S.undo.push({ k: 'd', s: a, t });
    if (S.point > b) S.point -= b - a; else if (S.point > a) S.point = a;
    return t;
  }
  const group = (f) => { S.undo.push({ k: '(' }); f(); S.undo.push({ k: ')' }); };
  function undo1() {
    let d = 0;
    if (!S.undo.length) return false;
    do {
      const u = S.undo.pop(); if (!u) break;
      if (u.k === ')') d++; else if (u.k === '(') d--;
      else if (u.k === 'i') { S.line = S.line.slice(0, u.s) + S.line.slice(u.e); S.point = u.s; }
      else { S.line = S.line.slice(0, u.s) + u.t + S.line.slice(u.s); S.point = u.s + u.t.length; }
    } while (d > 0);
    return true;
  }
  const setLine = (l, p) => { S.line = l; S.point = p === undefined ? l.length : p; };

  /* words */
  function fw(p) { const L = S.line; while (p < L.length && !isw(L[p])) p++; while (p < L.length && isw(L[p])) p++; return p; }
  function bw(p) { const L = S.line; while (p > 0 && !isw(L[p - 1])) p--; while (p > 0 && isw(L[p - 1])) p--; return p; }
  function words(n, p) { p = p === undefined ? S.point : p; for (let i = 0; i < Math.abs(n); i++) p = n > 0 ? fw(p) : bw(p); return p; }
  function bigBack(p) { const L = S.line; while (p > 0 && /\s/.test(L[p - 1])) p--; while (p > 0 && !/\s/.test(L[p - 1])) p--; return p; }

  /* kill ring */
  function kill(from, to) {
    if (from === to) return;
    const back = from > to, t = del(from, to);
    if (/^kill/.test(last) && S.ring.length) S.ring[S.ring.length - 1] = back ? t + S.ring[S.ring.length - 1] : S.ring[S.ring.length - 1] + t;
    else { S.ring.push(t); if (S.ring.length > 10) S.ring.shift(); }
    S.ringAt = S.ring.length - 1;
  }

  /* history */
  const entry = (i) => (S.edits[i] ? S.edits[i].line : i === S.hist.length ? '' : S.hist[i]);
  function goHist(i, p) {
    if (i < 0 || i > S.hist.length) return ding();
    if (i === S.hpos) { if (p !== undefined) S.point = p; return; }
    S.edits[S.hpos] = { line: S.line, undo: S.undo };
    const e = S.edits[i]; S.hpos = i; setLine(entry(i), p); S.undo = e ? e.undo : [];
  }
  function pushHist(l) { if (l.trim()) S.hist.push(l); }
  // ends counts the lines finished by Enter, Ctrl-C, Ctrl-O or Alt-#
  function newPrompt() { S.ends++; S.edits = {}; S.hpos = S.hist.length; S.undo = []; S.mark = 0; setLine('', 0); }
  function accept() {
    const typed = S.line; let lookOnly = false; // !cmd:p only prints and stores the command
    S.out.push({ p: typed });
    if (typed.trim()) {
      const x = expandHistory(typed, S.hist);
      if (x.error) { S.out.push({ t: 'bash: ' + x.error, err: true }); newPrompt(); return false; }
      if (x.changed) S.out.push({ t: x.text });
      pushHist(x.text);
      lookOnly = !!x.print;
      if (!x.print) {
        const a = expandCommand(x.text);
        S.ran.push(x.text); S.argv.push(a);
        if (a !== historyWords(x.text).join(' ')) S.out.push({ t: a, exp: true });
      }
    }
    if (S.out.length > 60) S.out.splice(0, S.out.length - 60);
    newPrompt(); if (lookOnly) S.ends--; return true;
  }

  /* incremental search: same walk as readline's isearch.c */
  function isStart(dir) {
    const lines = S.hist.map((h, i) => entry(i)); lines[S.hist.length] = entry(S.hist.length); lines[S.hpos] = S.line;
    S.is = { dir, pat: '', lines, h: S.hpos, x: S.point, found: S.hpos, orig: S.hpos, line0: S.line, point0: S.point, prev: null, fail: false };
  }
  function isFind() {
    const q = S.is, n = q.pat.length; q.fail = false;
    if (!n) return;
    let L = q.lines[q.h];
    for (;;) {
      let hit = false;
      while (q.dir < 0 ? q.x >= 0 : q.x <= L.length - n) { if (L.startsWith(q.pat, q.x)) { hit = true; break; } q.x += q.dir; }
      if (hit) break;
      do {
        q.h += q.dir;
        if (q.h < 0 || q.h >= q.lines.length) { q.fail = true; break; }
        L = q.lines[q.h];
      } while (L === q.prev || n > L.length);
      if (q.fail) break;
      q.x = q.dir < 0 ? L.length - n : 0;
    }
    // as in bash: after a failed search the cursor goes to the start of the last match line
    if (q.fail) { q.h = q.found; q.x = q.dir < 0 ? -1 : L.length; ding(); return; }
    q.prev = L; q.found = q.h; S.line = L; S.point = q.x;
  }
  function isEnd() {
    const q = S.is; S.is = null; if (q.pat) S.lastIs = q.pat;
    const L = S.line, p = q.fail ? (q.dir < 0 ? 0 : L.length) : S.point; S.line = q.line0; S.point = q.point0;
    if (q.found !== S.hpos) goHist(q.found, p); else { S.line = L; S.point = p; }
  }
  // returns true when the key was consumed by the search
  function isKey(t) {
    const q = S.is;
    if (t === '<C-r>' || t === '<C-s>') {
      const dir = t === '<C-r>' ? -1 : 1;
      if (!q.pat) { q.dir = dir; if (S.lastIs) { q.pat = S.lastIs; isFind(); } return true; }
      // turning around only changes the direction, the next press moves
      if (q.dir === dir && (dir > 0 || q.x >= 0)) q.x += dir;
      q.dir = dir; isFind(); return true;
    }
    if (t === '<C-g>') { S.is = null; S.line = q.line0; S.point = q.point0; ding(); return true; }
    if (t === '<BS>' || t === '<C-h>') {
      if (!q.pat) { ding(); return true; }
      q.pat = q.pat.slice(0, -1); isFind(); return true;
    }
    if (t === '<C-w>' || t === '<C-y>') { // take more of the found line into the search
      const a = S.point + q.pat.length; let b = a;
      if (a >= S.line.length || (t === '<C-w>' && !isw(S.line[a]))) { ding(); return true; }
      if (t === '<C-y>') b = S.line.length; else { while (b < S.line.length && isw(S.line[b])) b++; b++; }
      q.pat += S.line.slice(a, b); isFind(); return true;
    }
    if (t.length === 1) { q.pat += t; isFind(); return true; }
    isEnd(); return t === '<Esc>' || t === '<C-j>';
  }

  /* arguments of earlier commands: M-. and M-C-y */
  function yankArg(which) {
    let a;
    if (last === 'lastarg' && which === 'last' && larg) { undo1(); larg.skip++; a = larg; }
    else a = larg = { skip: 1, n: S.arg !== null ? S.arg : which === 'last' ? '$' : 1 };
    const src = S.hist[S.hpos - a.skip];
    if (src === undefined) { a.skip--; ding(); return; }
    const w = historyWords(src), n = a.n === '$' ? w.length - 1 : a.n < 0 ? w.length + a.n - 1 : a.n;
    if (w[n] === undefined) return ding();
    group(() => ins(w[n]));
  }

  /* completion */
  const quoteName = (s) => s.replace(/[\s'"\\$&()|;<>*?[\]#!`]/g, '\\$&');
  function compWord() {
    const L = S.line; let a = S.point;
    while (a > 0 && !(/[\s"'|&;()<>=:]/.test(L[a - 1]) && L[a - 2] !== '\\')) a--;
    const raw = L.slice(a, S.point);
    return { a, raw, text: raw.replace(/\\(.)/g, '$1'), first: /(^|[|&;(])\s*$/.test(L.slice(0, a)) };
  }
  function globRe(p) { return new RegExp('^' + p.replace(/[.+^${}()|\\]/g, '\\$&').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]') + '$'); }
  const names = files.map((f) => f.replace(/\/$/, '')).sort();
  const isDir = (n) => files.includes(n + '/');
  function matches(w, kind) {
    if (w.first && !w.text.includes('/') && kind !== 'file') return cmds.filter((c) => c.startsWith(w.text)).map((c) => ({ n: c, s: ' ' }));
    const dir = w.text.slice(0, w.text.lastIndexOf('/') + 1);
    return names.filter((n) => n.startsWith(w.text) && !n.slice(dir.length).includes('/')).map((n) => ({ n, s: isDir(n) ? '/' : ' ' }));
  }
  const lcp = (a) => a.reduce((x, y) => { let i = 0; while (i < x.length && x[i] === y[i]) i++; return x.slice(0, i); });
  const replaceWord = (w, t) => group(() => { del(w.a, S.point); ins(t); });
  const listing = (ms) => { S.out.push({ p: S.line }); S.out.push({ t: ms.map((m) => m.n.slice(m.n.lastIndexOf('/') + 1) + (m.s === '/' ? '/' : '')).join('  '), list: true }); };
  function complete(list, kind) {
    const w = compWord(), ms = matches(w, kind);
    if (!ms.length) return ding();
    if (list) return listing(ms);
    const p = lcp(ms.map((m) => m.n)), one = ms.length === 1;
    const next = quoteName(p) + (one ? (ms[0].s === ' ' && S.line[S.point] === ' ' ? '' : ms[0].s) : '');
    if (next !== w.raw) { replaceWord(w, next); tabMoved = true; }
    if (!one) ding();
  }

  function insertAll() {
    const w = compWord(), ms = matches(w); if (!ms.length) return ding();
    replaceWord(w, ms.map((m) => quoteName(m.n) + ' ').join(''));
  }
  // names that share a longer common part are grouped into a nested list, as bash does
  function braceList(ns) {
    const p = lcp(ns), rest = ns.map((n) => n.slice(p.length));
    if (ns.length === 1) return quoteName(ns[0]);
    const groups = [];
    for (const r of rest) { const g = groups[groups.length - 1]; if (g && r && g[0] && g[0][0] === r[0]) g.push(r); else groups.push([r]); }
    return quoteName(p) + '{' + groups.map(braceList).join(',') + '}';
  }
  function braceAll() {
    const w = compWord(), ms = matches(w, 'file'); if (!ms.length) return ding();
    replaceWord(w, ms.length === 1 ? quoteName(ms[0].n) + ms[0].s : braceList(ms.map((m) => m.n)) + ' ');
  }
  function globWord(list) {
    let a = S.point; while (a > 0 && !/\s/.test(S.line[a - 1])) a--;
    const raw = S.line.slice(a, S.point), re = globRe(raw), ms = names.filter((n) => re.test(n));
    if (!list && (!raw || (!/[*?]/.test(raw) && names.includes(raw.replace(/\/$/, ''))))) return ins(' ');
    if (!ms.length) return ding();
    if (list) { S.out.push({ p: S.line }); S.out.push({ t: ms.join('  '), list: true }); return; }
    replaceWord({ a }, ms.map((n) => quoteName(n) + ' ').join(''));
  }

  /* case, transpose */
  function changeCase(op, n) {
    let a = S.point, b = words(n); if (b < a) [a, b] = [b, a];
    let inw = false, t = '';
    for (const c of S.line.slice(a, b)) { if (!isw(c)) { inw = false; t += c; } else { t += op === 'u' ? c.toUpperCase() : op === 'l' ? c.toLowerCase() : inw ? c.toLowerCase() : c.toUpperCase(); inw = true; } }
    group(() => { del(a, b); ins(t, a); }); S.point = b;
  }
  function transposeWords(n) {
    const w2e = words(n), w2b = bw(w2e), w1b = words(-n, w2b), w1e = fw(w1b), L = S.line;
    if (w1b === w2b || w2b < w1e) return ding();
    group(() => { del(w1b, w2e); ins(L.slice(w2b, w2e) + L.slice(w1e, w2b) + L.slice(w1b, w1e), w1b); }); S.point = w2e;
  }
  function transposeChars() {
    if (!S.point || S.line.length < 2) return ding();
    const p = S.point === S.line.length ? S.point - 1 : S.point, two = S.line[p] + S.line[p - 1];
    group(() => { del(p - 1, p + 1); ins(two, p - 1); }); S.point = p + 1;
  }
  function charSearch(ch, n) {
    let p = S.point;
    for (let i = 0; i < Math.abs(n) && p >= 0; i++) p = n > 0 ? S.line.indexOf(ch, p + 1) : p ? S.line.lastIndexOf(ch, p - 1) : -1;
    if (p < 0) ding(); else S.point = p;
  }
  function playMacro(n) {
    if (S.rec || !S.macro || !S.macro.length || depth) return ding();
    depth++; for (let i = 0; i < n; i++) S.macro.forEach((t) => run(t)); depth--;
  }
  const clampP = (p) => Math.max(0, Math.min(S.line.length, p));

  const CMDS = {
    '<C-a>': ['bol', () => { S.point = 0; }], '<Home>': ['bol', () => { S.point = 0; }],
    '<C-e>': ['eol', () => { S.point = S.line.length; }], '<End>': ['eol', () => { S.point = S.line.length; }],
    '<C-f>': ['fc', (n) => { S.point = clampP(S.point + n); }], '<Right>': ['fc', (n) => { S.point = clampP(S.point + n); }],
    '<C-b>': ['bc', (n) => { S.point = clampP(S.point - n); }], '<Left>': ['bc', (n) => { S.point = clampP(S.point - n); }],
    '<M-f>': ['fw', (n) => { S.point = words(n); }], '<M-b>': ['bw', (n) => { S.point = words(-n); }],
    '<C-l>': ['clear', () => { S.out = []; }],
    '<C-]>': ['csearch', (n) => { S.pend = 'c'; pendN = n; }], '<M-C-]>': ['csearch', (n) => { S.pend = 'c'; pendN = -n; }],
    '<C-Space>': ['mark', () => { S.mark = S.point; }],
    '<BS>': ['bs', (n, has) => (S.point ? (has ? kill(S.point, clampP(S.point - n)) : del(S.point - 1, S.point)) : ding())],
    '<C-d>': ['dc', (n, has) => {
      if (!S.line) { S.msg = 'EOF: real bash exits here'; return ding(); }
      if (S.point >= S.line.length) return ding();
      if (has) kill(S.point, clampP(S.point + n)); else del(S.point, S.point + 1);
    }],
    '<Del>': ['dc', () => (S.point < S.line.length ? del(S.point, S.point + 1) : ding())],
    '<C-t>': ['tc', () => transposeChars()], '<M-t>': ['tw', (n) => transposeWords(n)],
    '<M-u>': ['case', (n) => changeCase('u', n)], '<M-l>': ['case', (n) => changeCase('l', n)], '<M-c>': ['case', (n) => changeCase('c', n)],
    '<M-\\>': ['hspace', () => { let a = S.point, b = a; while (a && /[ \t]/.test(S.line[a - 1])) a--; while (/[ \t]/.test(S.line[b] || '')) b++; del(a, b); }],
    '<C-k>': ['kill', (n) => kill(S.point, n < 0 ? 0 : S.line.length)],
    '<C-u>': ['kill', () => (S.point ? kill(S.point, 0) : ding())],
    '<C-w>': ['kill', (n) => { if (!S.point) return ding(); let p = S.point; for (let i = 0; i < n; i++) p = bigBack(p); kill(S.point, p); }],
    '<M-d>': ['kill', (n) => kill(S.point, words(n))], '<M-BS>': ['kill', (n) => kill(S.point, words(-n))],
    '<C-y>': ['yank', () => { if (!S.ring.length) return ding(); S.mark = S.point; const a = S.point; ins(S.ring[S.ringAt]); yank = [a, S.point]; }],
    '<M-y>': ['yank', () => {
      if (last !== 'yank' || !yank) return ding();
      S.ringAt = (S.ringAt - 1 + S.ring.length) % S.ring.length;
      del(yank[0], yank[1]); ins(S.ring[S.ringAt], yank[0]); yank = [yank[0], S.point];
    }],
    '<C-_>': ['undo', (n) => { for (let i = 0; i < n; i++) if (!undo1()) { ding(); break; } }],
    '<M-r>': ['revert', () => { while (undo1()); }],
    '<C-p>': ['hist', (n) => goHist(S.hpos - n)], '<Up>': ['hist', (n) => goHist(S.hpos - n)],
    '<C-n>': ['hist', (n) => goHist(S.hpos + n)], '<Down>': ['hist', (n) => goHist(S.hpos + n)],
    '<M-lt>': ['hist', () => goHist(0)], '<M-gt>': ['hist', () => goHist(S.hist.length)],
    '<C-r>': ['search', (n) => isStart(n < 0 ? 1 : -1)], '<C-s>': ['search', (n) => isStart(n < 0 ? -1 : 1)],
    '<C-o>': ['operate', () => { const at = S.hpos; if (accept() && at + 1 < S.hist.length) goHist(at + 1); }],
    '<M-.>': ['lastarg', () => yankArg('last')], '<M-_>': ['lastarg', () => yankArg('last')], '<M-C-y>': ['nth', () => yankArg('nth')],
    '<CR>': ['accept', () => accept()], '<C-j>': ['accept', () => accept()],
    '<C-c>': ['int', () => { S.out.push({ p: S.line + '^C' }); newPrompt(); }],
    '<C-g>': ['abort', () => ding()],
    '<C-v>': ['quote', () => { S.pend = 'q'; }], '<C-q>': ['quote', () => { S.pend = 'q'; }],
    '<Tab>': ['tab', () => { const again = last === 'tab' && !tabMoved; tabMoved = false; complete(again); }],
    '<M-?>': ['list', () => complete(true)], '<M-=>': ['list', () => complete(true)], '<M-/>': ['file', () => complete(false, 'file')],
    '<M-*>': ['all', () => insertAll()], '<M-{>': ['braces', () => braceAll()],
    '<M-#>': ['comment', () => { group(() => ins('#', 0)); accept(); }],
    '<M-^>': ['hexp', () => { const x = expandHistory(S.line, S.hist); if (x.error) return ding(x.error); if (x.changed) { const o = S.line; group(() => { del(0, o.length); ins(x.text, 0); }); } S.point = S.line.length; }],
    '<C-x><C-x>': ['xpm', () => { const m = clampP(S.mark); S.mark = S.point; S.point = m; }],
    '<C-x><C-u>': ['undo', () => { if (!undo1()) ding(); }],
    '<C-x><BS>': ['kill', () => kill(S.point, 0)],
    '<C-x>*': ['glob', () => globWord(false)], '<C-x>g': ['glob', () => globWord(true)],
    '<C-x>(': ['mstart', () => { if (S.rec) return ding(); S.rec = []; }],
    '<C-x>)': ['mend', () => { if (!S.rec) return ding(); S.macro = S.rec.slice(0, -2); S.rec = null; }],
    '<C-x>e': ['mrun', (n) => playMacro(n)]
  };
  const OUTSIDE = {
    '<C-x><C-e>': 'Opens the line in $EDITOR and runs it on exit. Not emulated here.',
    '<M-C-e>': 'Expands variables, aliases and $(...) in the line. Not emulated here.',
    '<C-x><C-r>': 'Re-reads ~/.inputrc. Nothing to read here.',
    '<C-x><C-v>': 'Shows the bash version. This is an emulator of bash 5.2.',
    '<C-z>': 'Suspends the running program. Nothing is running here.',
    '<C-\\>': 'Sends SIGQUIT to the running program. Nothing is running here.'
  };

  function run(t) {
    S.msg = ''; S.bell = false;
    if (S.rec && !depth) S.rec.push(t);
    if (S.is) { if (isKey(t)) { last = 'search'; return; } }
    if (S.pend) {
      const p = S.pend; S.pend = '';
      const ch = t.length === 1 ? t : t === '<Tab>' ? '\t' : /^<C-([a-z])>$/.test(t) ? String.fromCharCode(t.charCodeAt(3) - 96) : t === '<Esc>' ? '\x1b' : null;
      if (ch === null) return ding();
      if (p === 'q') ins(ch); else charSearch(ch, pendN);
      last = 'pend'; return;
    }
    // numeric arguments
    let m;
    if (!S.pre && t === '<M-->' && S.argDigits) t = '-'; // Alt-3 Alt-- inserts three minus signs, as in bash
    if (!S.pre && (m = /^<M-([0-9-])>$/.exec(t))) {
      if (m[1] === '-') { S.argNeg = true; S.arg = -1; } else { S.arg = (S.argDigits ? Math.abs(S.arg) * 10 : 0) + +m[1]; if (S.argNeg) S.arg = -S.arg; S.argDigits = true; }
      return;
    }
    if (!S.pre && S.arg !== null && /^[0-9]$/.test(t)) {
      const v = (S.argDigits ? Math.abs(S.arg) * 10 : 0) + +t; S.arg = Math.min(v, 9999) * (S.argNeg ? -1 : 1); S.argDigits = true; return;
    }
    if (t === '<C-x>' && !S.pre) { S.pre = t; return; }
    if (t === '<C-h>') t = '<BS>'; if (t === '<C-i>') t = '<Tab>'; if (t === '<C-m>') t = '<CR>'; if (t === '<M-C-h>') t = '<M-BS>';
    const key = S.pre + t, has = S.arg !== null, n = has ? S.arg : 1;
    const c = Object.prototype.hasOwnProperty.call(CMDS, key) ? CMDS[key] : null; S.pre = '';
    if (c) { cmd = c[0]; if (cmd !== 'tab') tabMoved = false; c[1](n, has); last = cmd; }
    else if (OUTSIDE[key]) { S.msg = OUTSIDE[key]; last = ''; }
    else if (key.length === 1) { if (has) group(() => ins(t.repeat(Math.max(0, n)))); else ins(t); last = 'ins'; }
    else { ding(); last = ''; }
    S.arg = null; S.argNeg = S.argDigits = false;
  }

  if (opts.pre) { tokenize(opts.pre).forEach(run); S.out = []; S.msg = ''; S.bell = false; }
  return { S, feed: run, idle: () => !S.is && !S.pre && !S.pend && S.arg === null };
}

/* ---------- task goals ---------- */
// goal: line (with a caret mark = cursor counts too), ran: commands run, argv: commands after expansion
function goalMet(sh, goal) {
  const S = sh.S; if (!sh.idle()) return false;
  const tail = (a, g) => a.length >= g.length && g.every((x, i) => a[a.length - g.length + i] === x);
  if (goal.line !== undefined) {
    const g = parseLine(goal.line);
    if (g.marked ? S.line !== g.line || S.point !== g.point : S.line.trimEnd() !== g.line.trimEnd()) return false;
  }
  if (goal.ran && !tail(S.ran, goal.ran)) return false;
  if (goal.argv && !tail(S.argv, goal.argv)) return false;
  return true;
}

// A finished line that did not solve the task would leave it without its starting line,
// history or undo. Returns a fresh shell for the task (the screen is kept), or null when
// the current one can go on: no line was finished, the task is solved, or the commands
// run so far are the beginning of the expected sequence.
function retry(sh, task, endsBefore) {
  const S = sh.S, g = task.goal;
  if (S.ends === endsBefore || goalMet(sh, g)) return null;
  const want = g.ran || g.argv, have = g.ran ? S.ran : S.argv;
  if (want) {
    let begun = 0;
    for (let k = 1; k <= Math.min(want.length, have.length); k++) if (want.slice(0, k).every((x, i) => x === have[have.length - k + i])) begun = k;
    // the line that is still expected must be there to paste
    if (begun && (g.line === undefined || S.ring.includes(parseLine(g.line).line))) return null;
  }
  const next = createShell(task.line, task);
  next.S.out = S.out;
  return next;
}

if (typeof module !== 'undefined') module.exports = { tokenize, parseLine, historyWords, expandHistory, expandBraces, expandCommand, createShell, goalMet, retry, CARET };
