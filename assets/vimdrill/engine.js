/* vimdrill — a small Vim emulator for the trainer.
   Modes: Normal, Insert, Visual (char, line, block), command line.
   No DOM, no network, no eval: the UI feeds key tokens and reads state.
   Key tokens use Vim notation: single characters, <Esc>, <CR>, <BS>, <C-x>. */
const MORE = 1, BAD = 2;
const VIM_MSG = {
  nf: 'E486: Pattern not found: ', old: 'Already at oldest change', nw: 'Already at newest change',
  badpat: 'E486: Invalid pattern', subs: 'Substitutions on lines: ', written: '"task.txt" written',
  noquit: 'No need to quit the trainer. In real Vim this command works.',
  notcmd: 'E492: Not an editor command: ', noreg: 'E353: Nothing in register ',
  nomark: 'E20: Mark not set', norange: 'E16: Invalid range', noprev: 'E35: No previous regular expression',
  notem: 'Not emulated here: ', onebuf: 'Only one buffer in the trainer', confirm: 'Confirm (c) is not emulated: all matches replaced'
};
const vmsg = (k, a = '') => VIM_MSG[k] + a;
function tokenize(s) { return s.match(/<[^<>\s]+>|[\s\S]/g) || []; }

/* Vim "magic" pattern -> JavaScript RegExp source (flag u). */
const WORDCH = '[\\p{L}\\p{N}_]';
function vimToJs(p) {
  let out = '', i = 0, very = false;
  const lit = (ch) => /[\\^$.*+?()[\]{}|/]/.test(ch) ? '\\' + ch : ch;
  while (i < p.length) {
    const ch = p[i++];
    if (ch === '\\' && i < p.length) {
      const n = p[i++];
      if (n === 'v') { very = true; continue; }
      if (n === 'V' || n === 'm' || n === 'M') { very = false; continue; }
      if (n === '<') { out += '(?<!' + WORDCH + ')(?=' + WORDCH + ')'; continue; }
      if (n === '>') { out += '(?<=' + WORDCH + ')(?!' + WORDCH + ')'; continue; }
      if (very) { out += '\\' + n; continue; }
      if (n === '{') {
        const j = p.indexOf('}', i); if (j < 0) { out += '\\{'; continue; }
        let body = p.slice(i, j); i = j + 1;
        if (body.startsWith('-')) { body = body.slice(1); out += body === '' ? '*?' : '{' + body + '}?'; }
        else out += body === '' ? '*' : '{' + body + '}';
        continue;
      }
      if ('()|+?'.includes(n)) { out += n; continue; }
      if (n === '=') { out += '?'; continue; }
      if ('sSdDwW'.includes(n)) { out += '\\' + n; continue; }
      if (n === 't') { out += '\\t'; continue; }
      out += lit(n); continue;
    }
    if (very) {
      if (ch === '<') { out += '(?<!' + WORDCH + ')(?=' + WORDCH + ')'; continue; }
      if (ch === '>') { out += '(?<=' + WORDCH + ')(?!' + WORDCH + ')'; continue; }
      if (ch === '=') { out += '?'; continue; }
      out += ch === '/' ? '\\/' : ch; continue;
    }
    if (ch === '[') {
      const j = p.indexOf(']', i + (p[i] === ']' ? 1 : 0));
      if (j > 0) { out += '[' + p.slice(i, j).replace(/\\(?![\]\\^-])/g, '\\\\') + ']'; i = j + 1; continue; }
      out += '\\['; continue;
    }
    if (ch === '.' || ch === '*' || ch === '^' || ch === '$') { out += ch; continue; }
    if (ch === '~') { out += '~'; continue; }
    out += lit(ch);
  }
  return out;
}

function createVim(text, cur, opts) {
  opts = opts || {};
  const S = {
    lines: text.slice(), r: cur[0], c: cur[1], want: cur[1], mode: 'n', buf: [],
    regs: {}, undo: [], redo: [], last: null, rec: null, find: null,
    search: null, vis: null, lastVis: null, cmd: '', cmdType: '', cmdPend: false, msg: '',
    macros: {}, mrec: null, lastMacro: null, replay: 0, changed: false, bad: false,
    marks: {}, jumpPrev: null, jl: [], ji: 0, changes: [], chi: null,
    insStart: null, insTyped: '', insPend: false, insOne: null, block: null, lastIns: null,
    lastSub: null, lastEx: null, batch: 0,
    tw: opts.tw || 79, cms: opts.cms || '// %s', sw: opts.sw || 4
  };
  const last = () => S.lines.length - 1;
  const len = (r) => S.lines[r].length;
  const cls = (ch, big) => /\s/.test(ch) ? 0 : (big || /[\p{L}\p{N}_]/u.test(ch)) ? 1 : 2;
  const fnb = (r) => { const m = S.lines[r].search(/\S/); return m < 0 ? Math.max(0, len(r) - 1) : m; };
  const snap = () => ({ lines: S.lines.slice(), r: S.r, c: S.c });
  const change = () => { if (!S.batch) { S.undo.push(snap()); S.redo = []; } S.changed = true; };
  const pos = () => ({ r: S.r, c: S.c });
  const before = (a, b) => a.r < b.r || (a.r === b.r && a.c < b.c);
  function clamp() {
    S.r = Math.min(Math.max(S.r, 0), last());
    const mx = S.mode === 'i' ? len(S.r) : Math.max(0, len(S.r) - 1);
    S.c = Math.min(Math.max(S.c, 0), mx);
  }

  /* ---------- registers ---------- */
  function setReg(name, val, kind) {
    if (name === '_') return;
    if (name && /^[A-Z]$/.test(name)) {
      const lo = name.toLowerCase(), ex = S.regs[lo];
      if (ex) {
        const lw = ex.lw || val.lw;
        val = { t: ex.t + (ex.lw || val.lw ? '\n' : '') + val.t, lw };
      }
      S.regs[lo] = val; S.regs['"'] = val; return;
    }
    if (name && name !== '"') { S.regs[name] = val; S.regs['"'] = val; return; }
    S.regs['"'] = val;
    if (kind === 'y') S.regs['0'] = val;
    else if (val.lw || val.t.includes('\n')) {
      for (let n = 9; n > 1; n--) if (S.regs[String(n - 1)]) S.regs[String(n)] = S.regs[String(n - 1)];
      S.regs['1'] = val;
    } else S.regs['-'] = val;
  }
  function getReg(name) {
    name = name || '"';
    if (name === '/') return S.search ? { t: S.search.p, lw: false } : null;
    if (name === ':') return S.lastEx ? { t: S.lastEx, lw: false } : null;
    if (name === '.') return S.regs['.'] || null;
    if (/^[A-Z]$/.test(name)) name = name.toLowerCase();
    if (name === '+' || name === '*') return S.regs[name] || S.regs['"'] || null;
    return S.regs[name] || null;
  }
  const validReg = (ch) => /^[a-zA-Z0-9"_+*\-/.:]$/.test(ch);

  /* ---------- search ---------- */
  function compile(p) { try { return new RegExp(vimToJs(p), 'gu'); } catch (e) { return null; } }
  function allMatches() {
    const out = []; if (!S.search || !S.search.p) return out;
    const re = compile(S.search.p); if (!re) return out;
    S.lines.forEach((L, r) => {
      re.lastIndex = 0; let m;
      while ((m = re.exec(L))) {
        if (m[0].length === 0) { re.lastIndex++; if (re.lastIndex > L.length) break; continue; }
        out.push({ r, c: m.index, n: m[0].length });
      }
    });
    return out;
  }
  function doSearch(dir, from) {
    const ms = allMatches(), p = from || pos();
    if (!ms.length) { S.msg = vmsg('nf', S.search ? S.search.p : ''); return null; }
    if (dir > 0) return ms.find((m) => m.r > p.r || (m.r === p.r && m.c > p.c)) || ms[0];
    const b = ms.filter((m) => m.r < p.r || (m.r === p.r && m.c < p.c));
    return b.length ? b[b.length - 1] : ms[ms.length - 1];
  }
  function matchHere() {
    const ms = allMatches();
    return ms.find((m) => m.r > S.r || (m.r === S.r && m.c + m.n > S.c)) || ms[0] || null;
  }
  function wordAt(big) {
    const L = S.lines[S.r]; let c = S.c;
    while (c < L.length && cls(L[c], big) !== 1) c++;
    if (c >= L.length) return null;
    let a = c, b = c + 1;
    while (a > 0 && cls(L[a - 1], big) === 1) a--;
    while (b < L.length && cls(L[b], big) === 1) b++;
    return L.slice(a, b);
  }
  const escPat = (w) => w.replace(/[\\/.*$^~[\]]/g, '\\$&');

  /* ---------- motions ---------- */
  function wFwd(p, big) {
    let r = p.r, c = p.c; const L = S.lines[r];
    if (c < L.length) {
      const k = cls(L[c], big);
      if (k !== 0) while (c < L.length && cls(L[c], big) === k) c++;
      while (c < L.length && cls(L[c], big) === 0) c++;
      if (c < L.length) return { r, c };
    }
    while (r < last()) {
      r++; const M = S.lines[r];
      if (M.length === 0) return { r, c: 0 };
      let i = 0; while (i < M.length && cls(M[i], big) === 0) i++;
      if (i < M.length) return { r, c: i };
    }
    return { r, c: len(r) };
  }
  function eFwd(p, big, stay) {
    let r = p.r, c = p.c; if (!stay) c++;
    for (;;) {
      const L = S.lines[r];
      while (c < L.length && cls(L[c], big) === 0) c++;
      if (c < L.length) break;
      if (r >= last()) return { r, c: Math.max(0, L.length - 1) };
      r++; c = 0;
    }
    const L = S.lines[r], k = cls(L[c], big);
    while (c + 1 < L.length && cls(L[c + 1], big) === k) c++;
    return { r, c };
  }
  function bBack(p, big) {
    let r = p.r, c = p.c - 1;
    for (;;) {
      const L = S.lines[r];
      while (c >= 0 && cls(L[c], big) === 0) c--;
      if (c >= 0) break;
      if (r === 0) return { r: 0, c: 0 };
      r--; c = len(r) - 1;
      if (len(r) === 0) return { r, c: 0 };
    }
    const L = S.lines[r], k = cls(L[c], big);
    while (c > 0 && cls(L[c - 1], big) === k) c--;
    return { r, c };
  }
  function geBack(p, big) {
    let r = p.r, c = p.c;
    const L = S.lines[r];
    if (c < L.length && cls(L[c], big) !== 0) { const k = cls(L[c], big); while (c >= 0 && cls(L[c], big) === k) c--; }
    else c--;
    for (;;) {
      while (c >= 0 && cls(S.lines[r][c], big) === 0) c--;
      if (c >= 0) return { r, c };
      if (r === 0) return { r: 0, c: 0 };
      r--; c = len(r) - 1;
      if (len(r) === 0) return { r, c: 0 };
    }
  }
  function findChar(type, ch, cnt, repeat) {
    const L = S.lines[S.r], fwd = type === 'f' || type === 't';
    let p = S.c;
    for (let n = 0; n < cnt; n++) {
      if (fwd) {
        let st = p + 1; if (n === 0 && repeat && type === 't') st++;
        const i = L.indexOf(ch, st); if (i < 0) return null; p = i;
      } else {
        let st = p - 1; if (n === 0 && repeat && type === 'T') st--;
        if (st < 0) return null;
        const i = L.lastIndexOf(ch, st); if (i < 0) return null; p = i;
      }
    }
    if (type === 't') p--; if (type === 'T') p++;
    return { r: S.r, c: p, incl: fwd };
  }
  function matchFwd(p, o, cl) {
    let r = p.r, c = p.c + 1, d = 0;
    while (r <= last()) {
      const L = S.lines[r];
      for (; c < L.length; c++) {
        if (L[c] === o) d++;
        else if (L[c] === cl) { if (d === 0) return { r, c }; d--; }
      }
      r++; c = 0;
    }
    return null;
  }
  function matchBack(p, o, cl) {
    let r = p.r, c = p.c - 1, d = 0;
    while (r >= 0) {
      const L = S.lines[r];
      for (; c >= 0; c--) {
        if (L[c] === cl) d++;
        else if (L[c] === o) { if (d === 0) return { r, c }; d--; }
      }
      r--; if (r >= 0) c = len(r) - 1;
    }
    return null;
  }
  function markPos(ch) {
    if (ch === "'" || ch === '`') return S.jumpPrev;
    if (ch === '.') return S.changes.length ? S.changes[S.changes.length - 1] : null;
    if (ch === '^') return S.lastIns;
    return S.marks[ch] || null;
  }

  // reads a motion starting at k[i]; returns {r,c,lw,incl,keep,jump} | MORE | BAD
  function readMotion(k, i, cnt, has) {
    const c = k[i++], L = S.lines[S.r];
    let p = pos();
    switch (c) {
      case 'h': case '<BS>': return { r: S.r, c: Math.max(0, S.c - cnt) };
      case 'l': case ' ': return { r: S.r, c: Math.min(L.length, S.c + cnt) };
      case 'j': case 'k': {
        const r = Math.min(last(), Math.max(0, S.r + (c === 'j' ? cnt : -cnt)));
        return { r, c: Math.min(S.want, Math.max(0, len(r) - 1)), lw: true, keep: true };
      }
      case 'w': case 'W': for (let n = 0; n < cnt; n++) p = wFwd(p, c === 'W'); return p;
      case 'e': case 'E': for (let n = 0; n < cnt; n++) p = eFwd(p, c === 'E'); p.incl = true; return p;
      case 'b': case 'B': for (let n = 0; n < cnt; n++) p = bBack(p, c === 'B'); return p;
      case '0': return { r: S.r, c: 0 };
      case '^': return { r: S.r, c: fnb(S.r) };
      case '$': { const r = Math.min(last(), S.r + cnt - 1); return { r, c: Math.max(0, len(r) - 1), incl: true, want: 1e9 }; }
      case 'H': return { r: 0, c: fnb(0), lw: true, jump: true };
      case 'L': return { r: last(), c: fnb(last()), lw: true, jump: true };
      case 'M': { const r = Math.floor(last() / 2); return { r, c: fnb(r), lw: true, jump: true }; }
      case 'g': {
        if (i >= k.length) return MORE;
        const n = k[i];
        if (n === 'g') { const r = Math.min(last(), (has ? cnt : 1) - 1); return { r, c: fnb(r), lw: true, jump: true }; }
        if (n === 'e' || n === 'E') { for (let x = 0; x < cnt; x++) p = geBack(p, n === 'E'); p.incl = true; return p; }
        if (n === 'D' || n === 'd') {
          const w = wordAt(); if (!w) return BAD;
          S.search = { p: '\\<' + escPat(w) + '\\>', dir: 1 };
          const m = allMatches()[0]; return m ? { r: m.r, c: m.c, jump: true } : BAD;
        }
        if (n === '_') { const r = Math.min(last(), S.r + cnt - 1); const m = S.lines[r].search(/\s*$/); return { r, c: Math.max(0, m - 1), incl: true }; }
        return BAD;
      }
      case 'G': { const r = has ? Math.min(last(), cnt - 1) : last(); return { r, c: fnb(r), lw: true, jump: true }; }
      case 'f': case 't': case 'F': case 'T': {
        if (i >= k.length) return MORE;
        const ch = k[i]; if (ch.length !== 1) return BAD;
        S.find = { type: c, ch };
        return findChar(c, ch, cnt, false) || BAD;
      }
      case ';': case ',': {
        if (!S.find) return BAD;
        let t = S.find.type;
        if (c === ',') t = t === t.toLowerCase() ? t.toUpperCase() : t.toLowerCase();
        return findChar(t, S.find.ch, cnt, true) || BAD;
      }
      case '%': {
        const pr = { '(': ')', '[': ']', '{': '}' }, rv = { ')': '(', ']': '[', '}': '{' };
        for (let x = S.c; x < L.length; x++) {
          if (pr[L[x]]) { const m = matchFwd({ r: S.r, c: x }, L[x], pr[L[x]]); return m ? { ...m, incl: true, jump: true } : BAD; }
          if (rv[L[x]]) { const m = matchBack({ r: S.r, c: x }, rv[L[x]], L[x]); return m ? { ...m, incl: true, jump: true } : BAD; }
        }
        return BAD;
      }
      case '}': {
        let r = S.r;
        for (let n = 0; n < cnt; n++) {
          while (r < last() && len(r) === 0) r++;
          while (r < last() && len(r) !== 0) r++;
        }
        return { r, c: len(r) === 0 ? 0 : len(r), jump: true };
      }
      case '{': {
        let r = S.r;
        for (let n = 0; n < cnt; n++) {
          while (r > 0 && len(r) === 0) r--;
          while (r > 0 && len(r) !== 0) r--;
        }
        return { r, c: 0, jump: true };
      }
      case 'n': case 'N': {
        if (!S.search) { S.msg = vmsg('noprev'); return BAD; }
        const m = doSearch(c === 'n' ? S.search.dir : -S.search.dir); return m ? { r: m.r, c: m.c, jump: true } : BAD;
      }
      case '*': case '#': {
        const w = wordAt(); if (!w) return BAD;
        S.search = { p: '\\<' + escPat(w) + '\\>', dir: c === '*' ? 1 : -1 };
        const m = doSearch(S.search.dir); return m ? { r: m.r, c: m.c, jump: true } : BAD;
      }
      case "'": case '`': {
        if (i >= k.length) return MORE;
        const mp = markPos(k[i]);
        if (!mp) { S.msg = vmsg('nomark'); return BAD; }
        const r = Math.min(mp.r, last());
        return c === "'" ? { r, c: fnb(r), lw: true, jump: true } : { r, c: Math.min(mp.c, Math.max(0, len(r) - 1)), jump: true };
      }
    }
    return BAD;
  }

  /* ---------- text objects: {s,e,lw}, e is exclusive ---------- */
  function textObj(t, ch) {
    const r = S.r, L = S.lines[r], around = t === 'a';
    if (ch === 'w' || ch === 'W') {
      const big = ch === 'W';
      if (!L.length) return { s: { r, c: 0 }, e: { r, c: 0 } };
      const c = Math.min(S.c, L.length - 1), k = cls(L[c], big);
      let a = c, b = c + 1;
      while (a > 0 && cls(L[a - 1], big) === k) a--;
      while (b < L.length && cls(L[b], big) === k) b++;
      if (around) {
        if (k === 0) { if (b < L.length) { const k2 = cls(L[b], big); while (b < L.length && cls(L[b], big) === k2) b++; } }
        else if (b < L.length && cls(L[b], big) === 0) { while (b < L.length && cls(L[b], big) === 0) b++; }
        else { while (a > 0 && cls(L[a - 1], big) === 0) a--; }
      }
      return { s: { r, c: a }, e: { r, c: b } };
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      const ix = []; for (let i = 0; i < L.length; i++) if (L[i] === ch && L[i - 1] !== '\\') ix.push(i);
      let p0 = -1, p1 = -1;
      for (let i = 0; i + 1 < ix.length; i += 2) {
        if ((S.c >= ix[i] && S.c <= ix[i + 1]) || ix[i] > S.c) { p0 = ix[i]; p1 = ix[i + 1]; break; }
      }
      if (p0 < 0) return null;
      if (!around) return { s: { r, c: p0 + 1 }, e: { r, c: p1 } };
      let a = p0, b = p1 + 1;
      if (b < L.length && /\s/.test(L[b])) while (b < L.length && /\s/.test(L[b])) b++;
      else while (a > 0 && /\s/.test(L[a - 1])) a--;
      return { s: { r, c: a }, e: { r, c: b } };
    }
    if (ch === 't') return tagObj(around);
    const br = { '(': '()', ')': '()', b: '()', '[': '[]', ']': '[]', '{': '{}', '}': '{}', B: '{}', '<': '<>', '>': '<>' }[ch];
    if (br) {
      const o = br[0], cl = br[1];
      const op = L[S.c] === o ? { r, c: S.c } : matchBack({ r, c: S.c }, o, cl);
      if (!op) return null;
      const en = matchFwd(op, o, cl); if (!en) return null;
      if (around) {
        // Vim: a multi-line block that starts at the first non-blank and ends the line is deleted linewise
        if (op.r < en.r && !S.lines[op.r].slice(0, op.c).trim() && en.c === len(en.r) - 1) return { s: { r: op.r, c: 0 }, e: { r: en.r, c: 0 }, lw: true };
        return { s: op, e: { r: en.r, c: en.c + 1 } };
      }
      if (op.r < en.r && op.c === len(op.r) - 1 && S.lines[en.r].slice(0, en.c).trim() === '') {
        if (en.r - op.r < 2) return { s: en, e: en };
        return { s: { r: op.r + 1, c: 0 }, e: { r: en.r - 1, c: 0 }, lw: true };
      }
      return { s: { r: op.r, c: op.c + 1 }, e: en };
    }
    if (ch === 'p') {
      const blank = (x) => S.lines[x].trim() === '', b0 = blank(r);
      let a = r, b = r;
      while (a > 0 && blank(a - 1) === b0) a--;
      while (b < last() && blank(b + 1) === b0) b++;
      if (around) {
        if (!b0) { if (b < last()) while (b < last() && blank(b + 1)) b++; else while (a > 0 && blank(a - 1)) a--; }
        else while (b < last() && !blank(b + 1)) b++;
      }
      return { s: { r: a, c: 0 }, e: { r: b, c: 0 }, lw: true };
    }
    return null;
  }
  function tagObj(around) {
    const text = S.lines.join('\n');
    const off = (p) => S.lines.slice(0, p.r).reduce((a, l) => a + l.length + 1, 0) + p.c;
    const at = (o) => { let r = 0; while (o > S.lines[r].length) { o -= S.lines[r].length + 1; r++; } return { r, c: o }; };
    const cur = off(pos()), re = /<(\/?)([A-Za-z][\w-]*)[^>]*?(\/?)>/g, stack = [];
    let m, best = null;
    const pairs = [];
    while ((m = re.exec(text))) {
      if (m[3]) continue;
      if (!m[1]) stack.push({ name: m[2], s: m.index, e: m.index + m[0].length });
      else {
        for (let j = stack.length - 1; j >= 0; j--) if (stack[j].name === m[2]) {
          const o = stack.splice(j)[0]; pairs.push({ os: o.s, oe: o.e, cs: m.index, ce: m.index + m[0].length }); break;
        }
      }
    }
    for (const p of pairs) if (p.os <= cur && cur < p.ce && (!best || p.os > best.os)) best = p;
    if (!best) return null;
    return around ? { s: at(best.os), e: at(best.ce) } : { s: at(best.oe), e: at(best.cs) };
  }

  /* ---------- operators ---------- */
  function rangeText(s, e) {
    const A = S.lines[s.r], B = S.lines[e.r];
    return s.r === e.r ? A.slice(s.c, e.c) : [A.slice(s.c), ...S.lines.slice(s.r + 1, e.r), B.slice(0, e.c)].join('\n');
  }
  function caseFn(op) {
    return op === 'gU' ? (x) => x.toUpperCase() : op === 'gu' ? (x) => x.toLowerCase()
      : (x) => x.replace(/./gu, (ch) => ch === ch.toLowerCase() ? ch.toUpperCase() : ch.toLowerCase());
  }
  // charwise operator on [s, e)
  function applyOp(op, s, e, reg) {
    if (op === 'gU' || op === 'gu' || op === 'g~') {
      change(); const f = caseFn(op);
      for (let r = s.r; r <= e.r; r++) {
        const L = S.lines[r], a = r === s.r ? s.c : 0, b = r === e.r ? e.c : L.length;
        S.lines[r] = L.slice(0, a) + f(L.slice(a, b)) + L.slice(b);
      }
      S.r = s.r; S.c = s.c; return;
    }
    if (op === '>' || op === '<' || op === 'gq' || op === 'gc' || op === '=') return opLines(op, s.r, e.r, reg);
    const A = S.lines[s.r], B = S.lines[e.r];
    setReg(reg, { t: rangeText(s, e), lw: false }, op === 'y' ? 'y' : 'd');
    if (op === 'y') { S.r = s.r; S.c = s.c; return; }
    change();
    S.lines.splice(s.r, e.r - s.r + 1, A.slice(0, s.c) + B.slice(e.c));
    S.r = s.r; S.c = s.c;
    if (op === 'c') startIns();
  }
  function opLines(op, r1, r2, reg) {
    r2 = Math.min(r2, last());
    if (op === '>' || op === '<') {
      change(); const pad = ' '.repeat(S.sw);
      for (let r = r1; r <= r2; r++) {
        if (op === '>') { if (S.lines[r].length) S.lines[r] = pad + S.lines[r]; }
        else S.lines[r] = S.lines[r].replace(new RegExp('^ {1,' + S.sw + '}|^\\t'), '');
      }
      S.r = r1; S.c = fnb(r1); return;
    }
    if (op === 'gU' || op === 'gu' || op === 'g~') {
      change(); const f = caseFn(op);
      for (let r = r1; r <= r2; r++) S.lines[r] = f(S.lines[r]);
      S.r = r1; return;
    }
    if (op === 'gq') return formatLines(r1, r2);
    if (op === 'gc') return toggleComment(r1, r2);
    if (op === '=') { S.msg = vmsg('notem', 'reindent (=)'); return; }
    setReg(reg, { t: S.lines.slice(r1, r2 + 1).join('\n'), lw: true }, op === 'y' ? 'y' : 'd');
    if (op === 'y') { S.r = Math.min(S.r, r1); return; }
    change();
    if (op === 'c') {
      const ind = (S.lines[r1].match(/^\s*/) || [''])[0];
      S.lines.splice(r1, r2 - r1 + 1, ind); S.r = r1; S.c = ind.length; startIns(); return;
    }
    S.lines.splice(r1, r2 - r1 + 1);
    if (!S.lines.length) S.lines = [''];
    S.r = Math.min(r1, last()); S.c = fnb(S.r);
  }
  function opMotion(op, m, reg) {
    let s = pos(), e = { r: m.r, c: m.c };
    const incl = m.incl;
    if (before(e, s)) { const t = s; s = e; e = t; }
    if (m.lw) return opLines(op, s.r, e.r, reg);
    if (incl) e.c++;
    else if (e.c === 0 && e.r > s.r && op !== 'gU' && op !== 'gu' && op !== 'g~') {
      e = { r: e.r - 1, c: len(e.r - 1) };
      if ((s.c <= fnb(s.r) && len(s.r) > 0) || s.c === 0) return opLines(op, s.r, e.r, reg);
    }
    e.c = Math.min(e.c, len(e.r));
    applyOp(op, s, e, reg);
  }
  function commentParts() { const i = S.cms.indexOf('%s'); return [S.cms.slice(0, i).trim(), S.cms.slice(i + 2).trim()]; }
  function toggleComment(r1, r2) {
    const [lead, tail] = commentParts();
    const esc = (x) => x.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
    const isC = new RegExp('^\\s*' + esc(lead) + (tail ? '.*' + esc(tail) + '\\s*$' : ''));
    const rows = []; for (let r = r1; r <= r2; r++) if (S.lines[r].trim()) rows.push(r);
    if (!rows.length) return;
    change();
    const all = rows.every((r) => isC.test(S.lines[r]));
    if (all) {
      const unre = new RegExp('^(\\s*)' + esc(lead) + ' ?(.*?)' + (tail ? ' ?' + esc(tail) + '\\s*' : '') + '$');
      for (const r of rows) S.lines[r] = S.lines[r].replace(unre, '$1$2');
    } else {
      const ind = Math.min(...rows.map((r) => S.lines[r].search(/\S/)));
      for (const r of rows) {
        const L = S.lines[r];
        S.lines[r] = L.slice(0, ind) + lead + ' ' + L.slice(ind) + (tail ? ' ' + tail : '');
      }
    }
    S.r = r1; S.c = fnb(r1);
  }
  function formatLines(r1, r2) {
    change();
    const out = [];
    let r = r1;
    while (r <= r2) {
      if (!S.lines[r].trim()) { out.push(S.lines[r]); r++; continue; }
      let e = r; while (e + 1 <= r2 && S.lines[e + 1].trim()) e++;
      const first = S.lines[r];
      const lm = first.match(/^(\s*)((?:\/\/|#|--|;|\*)\s?)?/);
      const ind = lm[1], lead = lm[2] || '';
      const strip = new RegExp('^\\s*' + (lead ? lead.trim().replace(/[.*+?^${}()|[\]\\/]/g, '\\$&') + '\\s?' : ''));
      const words = [];
      for (let x = r; x <= e; x++) words.push(...S.lines[x].replace(strip, '').trim().split(/\s+/).filter(Boolean));
      let line = '';
      for (const w of words) {
        const cand = line ? line + ' ' + w : w;
        if (line && (ind + lead + cand).length > S.tw) { out.push(ind + lead + line); line = w; } else line = cand;
      }
      if (line) out.push(ind + lead + line);
      r = e + 1;
    }
    S.lines.splice(r1, r2 - r1 + 1, ...out);
    S.r = Math.min(r1 + out.length - 1, last()); S.c = fnb(S.r);
  }
  function paste(after, cnt, reg) {
    const v = getReg(reg);
    if (!v) { S.msg = vmsg('noreg', reg || '"'); return; }
    change();
    if (v.blk) {
      const ls = v.t.split('\n'), col = after && len(S.r) ? S.c + 1 : S.c;
      ls.forEach((piece, j) => {
        const r = S.r + j; if (r > last()) S.lines.push('');
        let L = S.lines[r]; if (L.length < col) L += ' '.repeat(col - L.length);
        S.lines[r] = L.slice(0, col) + piece.repeat(cnt) + L.slice(col);
      });
      S.c = col; return;
    }
    if (v.lw) {
      let ls = []; for (let n = 0; n < cnt; n++) ls = ls.concat(v.t.split('\n'));
      const at = after ? S.r + 1 : S.r;
      S.lines.splice(at, 0, ...ls); S.r = at; S.c = fnb(at); return;
    }
    const txt = v.t.repeat(cnt), L = S.lines[S.r];
    const p = after && L.length ? S.c + 1 : S.c, pre = L.slice(0, p), post = L.slice(p);
    if (!txt.includes('\n')) { S.lines[S.r] = pre + txt + post; S.c = p + txt.length - 1; return; }
    const ps = txt.split('\n');
    S.lines.splice(S.r, 1, pre + ps[0], ...ps.slice(1, -1), ps[ps.length - 1] + post);
    S.c = p;
  }
  function restore(st) { S.lines = st.lines.slice(); S.r = st.r; S.c = st.c; }
  function replayKeys(keys, times) {
    S.replay++;
    for (let n = 0; n < times; n++) for (const t of keys) feed(t);
    S.replay--; S.changed = false;
  }
  function startIns() { S.mode = 'i'; S.insStart = pos(); S.insTyped = ''; }
  function jumpFrom(p) {
    S.jumpPrev = { r: p.r, c: p.c };
    S.jl = S.jl.slice(0, S.ji); S.jl.push({ r: p.r, c: p.c }); S.ji = S.jl.length;
  }
  function recordChange(p) {
    const lastC = S.changes[S.changes.length - 1];
    if (!lastC || lastC.r !== p.r || lastC.c !== p.c) S.changes.push({ r: p.r, c: p.c });
    S.chi = null;
  }

  /* ---------- Normal mode ---------- */
  function readCount(k, i) {
    let n = '';
    while (i < k.length && /^\d$/.test(k[i]) && !(n === '' && k[i] === '0')) n += k[i++];
    return [n, i];
  }
  // operator at k[i]: returns [op, nextIndex] | MORE | null
  function readOp(k, i) {
    const c = k[i];
    if ('dcy<>='.includes(c)) return [c, i + 1];
    if (c === 'g') {
      if (i + 1 >= k.length) return MORE;
      if ('Uu~qc'.includes(k[i + 1])) return ['g' + k[i + 1], i + 2];
    }
    return null;
  }
  function parseNormal(k) {
    let i = 0, reg = null;
    if (k[0] === '"') { if (k.length < 2) return MORE; if (!validReg(k[1])) return BAD; reg = k[1]; i = 2; }
    let n1; [n1, i] = readCount(k, i);
    if (i >= k.length) return MORE;
    const has1 = n1 !== '', c1 = has1 ? +n1 : 1;
    const opr = readOp(k, i);
    if (opr === MORE) return MORE;
    const L = S.lines[S.r], here = pos();
    if (opr) {
      const [op, j] = opr; i = j;
      let n2; [n2, i] = readCount(k, i);
      if (i >= k.length) return MORE;
      const cnt = c1 * (n2 ? +n2 : 1), has = has1 || n2 !== '', t = k[i];
      // doubled operator: dd cc yy >> << == gUU guu g~~ gqq gcc (and gUgU style)
      if (t === op[op.length - 1] && (op.length === 1 || true)) {
        if (op.length === 2 && t === op[1]) return () => opLines(op, S.r, S.r + cnt - 1, reg);
        if (op.length === 1) return () => opLines(op, S.r, S.r + cnt - 1, reg);
      }
      if (op.length === 2 && t === 'g') {
        if (i + 1 >= k.length) return MORE;
        if (k[i + 1] === op[1]) return () => opLines(op, S.r, S.r + cnt - 1, reg);
        if (k[i + 1] === 'n') {
          const m = matchHere(); if (!m) return BAD;
          return () => applyOp(op, { r: m.r, c: m.c }, { r: m.r, c: m.c + m.n }, reg);
        }
      }
      if (t === 'g' && op.length === 1) {
        if (i + 1 >= k.length) return MORE;
        if (k[i + 1] === 'n') {
          const m = matchHere(); if (!m) { S.msg = vmsg('nf', S.search ? S.search.p : ''); return BAD; }
          return () => applyOp(op, { r: m.r, c: m.c }, { r: m.r, c: m.c + m.n }, reg);
        }
      }
      if (t === 'i' || t === 'a') {
        if (i + 1 >= k.length) return MORE;
        const o = textObj(t, k[i + 1]); if (!o) return BAD;
        return () => o.lw ? opLines(op, o.s.r, o.e.r, reg) : applyOp(op, o.s, o.e, reg);
      }
      if ((t === 'w' || t === 'W') && op === 'c' && L.length && cls(L[S.c]) !== 0) {
        let p = here; for (let n = 0; n < cnt; n++) p = eFwd(p, t === 'W', n === 0);
        return () => opMotion(op, { ...p, incl: true }, reg);
      }
      let m = readMotion(k, i, cnt, has);
      if (m === MORE || m === BAD) return m;
      if ((t === 'w' || t === 'W') && m.r > S.r) m = { r: m.r - 1, c: len(m.r - 1), incl: false, eol: true };
      return () => m.eol ? applyOp(op, here, { r: m.r, c: m.c }, reg) : opMotion(op, m, reg);
    }
    const c = k[i++];
    switch (c) {
      case '<Esc>': return () => {};
      case 'x': return () => { if (L.length) applyOp('d', here, { r: S.r, c: Math.min(L.length, S.c + c1) }, reg); };
      case 'X': return () => { if (S.c > 0) applyOp('d', { r: S.r, c: Math.max(0, S.c - c1) }, here, reg); };
      case 'D': return () => applyOp('d', here, { r: S.r, c: L.length }, reg);
      case 'C': return () => applyOp('c', here, { r: S.r, c: L.length }, reg);
      case 's': return () => applyOp('c', here, { r: S.r, c: Math.min(L.length, S.c + c1) }, reg);
      case 'S': return () => opLines('c', S.r, S.r + c1 - 1, reg);
      case 'Y': return () => opLines('y', S.r, S.r + c1 - 1, reg);
      case 'p': case 'P': return () => paste(c === 'p', c1, reg);
      case 'u': return () => {
        for (let n = 0; n < c1; n++) {
          if (!S.undo.length) { S.msg = vmsg('old'); break; }
          S.redo.push(snap()); restore(S.undo.pop());
        }
      };
      case 'U': return () => { S.msg = vmsg('notem', 'U (line undo); use u'); };
      case '<C-r>': return () => {
        if (!S.redo.length) { S.msg = vmsg('nw'); return; }
        S.undo.push(snap()); restore(S.redo.pop());
      };
      case 'i': return () => { change(); startIns(); };
      case 'a': return () => { change(); if (L.length) S.c++; startIns(); };
      case 'I': return () => { change(); S.c = S.lines[S.r].search(/\S/) < 0 ? L.length : fnb(S.r); startIns(); };
      case 'A': return () => { change(); S.c = L.length; startIns(); };
      case 'o': return () => { change(); const ind = (L.match(/^\s*/) || [''])[0]; S.lines.splice(S.r + 1, 0, ind); S.r++; S.c = ind.length; startIns(); };
      case 'O': return () => { change(); const ind = (L.match(/^\s*/) || [''])[0]; S.lines.splice(S.r, 0, ind); S.c = ind.length; startIns(); };
      case 'r': {
        if (i >= k.length) return MORE;
        const ch = k[i]; if (ch.length !== 1 || S.c + c1 > L.length) return BAD;
        return () => { change(); S.lines[S.r] = L.slice(0, S.c) + ch.repeat(c1) + L.slice(S.c + c1); S.c += c1 - 1; };
      }
      case 'J': {
        if (S.r === last()) return BAD;
        return () => {
          change();
          for (let n = 0; n < Math.max(c1 - 1, 1) && S.r < last(); n++) {
            const A = S.lines[S.r], nx = S.lines[S.r + 1].replace(/^\s+/, '');
            const sep = (A === '' || nx === '' || /\s$/.test(A) || nx[0] === ')') ? '' : ' ';
            S.lines.splice(S.r, 2, A + sep + nx); S.c = A.length;
          }
        };
      }
      case '~': return () => {
        if (!L.length) return; change();
        const e = Math.min(L.length, S.c + c1);
        S.lines[S.r] = L.slice(0, S.c) + caseFn('g~')(L.slice(S.c, e)) + L.slice(e); S.c = e;
      };
      case '<C-a>': case '<C-x>': {
        const re = /-?\d+/g; let m;
        while ((m = re.exec(L))) if (m.index + m[0].length > S.c) break;
        if (!m) return BAD;
        return () => {
          change();
          const v = String(+m[0] + (c === '<C-a>' ? c1 : -c1));
          S.lines[S.r] = L.slice(0, m.index) + v + L.slice(m.index + m[0].length);
          S.c = m.index + v.length - 1;
        };
      }
      case '.': {
        if (!S.last) return BAD;
        const keys = S.last.slice();
        return () => replayKeys(keys, 1);
      }
      case '&': return () => subRepeat(S.r, S.r, false);
      case 'q': {
        if (S.mrec) return () => {
          S.mrec.k.pop();
          const nm = S.mrec.n.toLowerCase(), prev = /^[A-Z]$/.test(S.mrec.n) && S.macros[nm] ? S.macros[nm] : [];
          S.macros[nm] = prev.concat(S.mrec.k);
          S.regs[nm] = { t: S.macros[nm].join(''), lw: false }; S.mrec = null;
        };
        if (i >= k.length) return MORE;
        if (k[i] === ':') return () => { S.msg = vmsg('notem', 'the command-line window (q:)'); };
        if (!/^[a-zA-Z]$/.test(k[i])) return BAD;
        const n = k[i]; return () => { S.mrec = { n, k: [] }; };
      }
      case '@': {
        if (i >= k.length) return MORE;
        if (k[i] === ':' || (k[i] === '@' && S.lastMacro === ':')) {
          if (!S.lastEx) return BAD;
          return () => { S.lastMacro = ':'; for (let n = 0; n < c1; n++) runEx(S.lastEx, true); };
        }
        const n = k[i] === '@' ? S.lastMacro : k[i].toLowerCase();
        if (!n || !S.macros[n]) return BAD;
        const keys = S.macros[n].slice();
        return () => { S.lastMacro = n; replayKeys(keys, c1); };
      }
      case 'Q': return () => { S.msg = vmsg('notem', 'multiple cursors (Q, Nvim 0.13)'); };
      case 'm': {
        if (i >= k.length) return MORE;
        if (!/^[a-zA-Z]$/.test(k[i])) return BAD;
        const n = k[i]; return () => { S.marks[n] = pos(); };
      }
      case 'v': case 'V': return () => { S.vis = pos(); S.mode = c; };
      case '<C-v>': return () => { S.vis = pos(); S.mode = 'B'; };
      case '/': case '?': case ':': return () => { S.mode = 'cmd'; S.cmdType = c; S.cmd = has1 && c === ':' ? '.,.+' + (c1 - 1) : ''; };
      case 'z': {
        if (i >= k.length) return MORE;
        const z = k[i];
        if ('ztb'.includes(z) || z === '<CR>' || z === '.' || z === '-') return () => {};
        if ('foOcCaAvxXmMrRjknNEdD'.includes(z)) return () => { S.msg = vmsg('notem', 'folds (z' + z + ')'); };
        return BAD;
      }
      case 'Z': {
        if (i >= k.length) return MORE;
        if (k[i] === 'Z' || k[i] === 'Q') return () => { S.msg = vmsg('noquit'); };
        return BAD;
      }
      case '<C-o>': case '<C-i>': return () => {
        if (c === '<C-o>') {
          if (S.ji === S.jl.length) { S.jl.push(pos()); S.ji = S.jl.length - 1; }
          if (S.ji <= 0) return;
          S.ji--;
          const p = S.jl[S.ji]; S.r = p.r; S.c = p.c; clamp(); S.want = S.c;
        } else {
          if (S.ji >= S.jl.length - 1) return;
          S.ji++; const p = S.jl[S.ji]; S.r = p.r; S.c = p.c; clamp(); S.want = S.c;
        }
      };
      case '[': case ']': {
        if (i >= k.length) return MORE;
        const n = k[i];
        if (n === ' ') return () => {
          change();
          const blanks = Array(c1).fill('');
          if (c === '[') { S.lines.splice(S.r, 0, ...blanks); S.r += c1; } else S.lines.splice(S.r + 1, 0, ...blanks);
        };
        if ('bBqQlLaAtTdDsC'.includes(n) || n === '<C-q>') return () => {
          S.msg = n === 'b' || n === 'B' ? vmsg('onebuf') : vmsg('notem', c + n);
        };
        return BAD;
      }
      case 'K': return () => { S.msg = vmsg('notem', 'K (documentation)'); };
      case 'g': {
        if (i >= k.length) return MORE;
        const n = k[i];
        if (n === 'i') return () => {
          if (!S.lastIns) return;
          change(); S.r = Math.min(S.lastIns.r, last()); S.c = Math.min(S.lastIns.c, len(S.r)); startIns();
        };
        if (n === 'v') return () => {
          if (!S.lastVis) return;
          S.vis = { ...S.lastVis.vis }; S.r = S.lastVis.cur.r; S.c = S.lastVis.cur.c; S.mode = S.lastVis.mode; clamp();
        };
        if (n === ';' || n === ',') return () => {
          if (!S.changes.length) return;
          let idx;
          if (n === ';') {
            idx = S.chi === null ? S.changes.length - 1 : S.chi - 1;
            const p0 = S.changes[idx];
            if (S.chi === null && p0 && p0.r === S.r && p0.c === S.c) idx--;
          } else idx = S.chi === null ? S.changes.length : S.chi + 1;
          if (idx < 0 || idx >= S.changes.length) return;
          S.chi = idx; const p = S.changes[idx]; S.r = Math.min(p.r, last()); S.c = p.c; clamp(); S.want = S.c;
        };
        if (n === '&') return () => subRepeat(0, last(), true);
        if (n === 'J') return () => {
          if (S.r === last()) return; change();
          for (let x = 0; x < Math.max(c1 - 1, 1) && S.r < last(); x++) { const A = S.lines[S.r]; S.lines.splice(S.r, 2, A + S.lines[S.r + 1]); S.c = A.length; }
        };
        if (n === 'x' || n === 'f' || n === 'F' || n === 'O' || n === 'r' || n === 't' || n === 'T' || n === 'Q') return () => {
          S.msg = vmsg('notem', { x: 'gx (open link)', f: 'gf (open file)', F: 'gF', O: 'gO (outline)', r: 'gr (LSP keys)', t: 'gt (tabs)', T: 'gT (tabs)', Q: 'gQ (multiple cursors)' }[n]);
        };
        break;
      }
    }
    const m = readMotion(k, i - 1, c1, has1);
    if (m === MORE || m === BAD) return m;
    return () => moveTo(m);
  }
  function moveTo(m) {
    const from = pos();
    if (m.jump) jumpFrom(from);
    S.r = m.r; S.c = m.c; clamp();
    if (!m.keep) S.want = m.want || S.c;
  }

  /* ---------- Visual mode ---------- */
  function visRange() {
    let s = { r: S.vis.r, c: S.vis.c }, e = pos();
    if (before(e, s)) { const t = s; s = e; e = t; }
    return [s, e];
  }
  function blockRect() {
    const top = Math.min(S.vis.r, S.r), bot = Math.max(S.vis.r, S.r);
    const left = Math.min(S.vis.c, S.c), right = Math.max(S.vis.c, S.c);
    return { top, bot, left, right, eol: S.want >= 1e9 };
  }
  function saveVis() {
    S.lastVis = { mode: S.mode, vis: { ...S.vis }, cur: pos() };
    const [s, e] = visRange();
    if (S.mode === 'V') { S.marks['<'] = { r: s.r, c: 0 }; S.marks['>'] = { r: e.r, c: Math.max(0, len(e.r) - 1) }; }
    else if (S.mode === 'B') { const b = blockRect(); S.marks['<'] = { r: b.top, c: b.left }; S.marks['>'] = { r: b.bot, c: b.right }; }
    else { S.marks['<'] = s; S.marks['>'] = e; }
  }
  function blockOp(c, reg) {
    const b = blockRect(); saveVis(); S.mode = 'n';
    const seg = (r) => { const L = S.lines[r]; const a = Math.min(b.left, L.length); const e = b.eol ? L.length : Math.min(b.right + 1, L.length); return [a, e]; };
    if (c === 'd' || c === 'x' || c === 'y' || c === 'c' || c === 's') {
      const parts = []; for (let r = b.top; r <= b.bot; r++) { const [a, e] = seg(r); parts.push(S.lines[r].slice(a, e)); }
      setReg(reg, { t: parts.join('\n'), lw: false, blk: true }, c === 'y' ? 'y' : 'd');
      if (c === 'y') { S.r = b.top; S.c = b.left; return; }
      change();
      for (let r = b.top; r <= b.bot; r++) { const [a, e] = seg(r); const L = S.lines[r]; S.lines[r] = L.slice(0, a) + L.slice(e); }
      S.r = b.top; S.c = b.left;
      if (c === 'c' || c === 's') { S.block = { top: b.top, bot: b.bot, col: b.left, eol: false, pad: false, base: len(b.top), skipShort: true }; startIns(); }
      return;
    }
    if (c === 'I' || c === 'A') {
      change();
      const col = c === 'I' ? b.left : b.right + 1;
      S.r = b.top;
      if (c === 'A' && b.eol) { S.c = len(b.top); S.block = { top: b.top, bot: b.bot, col: -1, eol: true, base: len(b.top) }; }
      else {
        if (c === 'A' && len(b.top) < col) S.lines[b.top] += ' '.repeat(col - len(b.top));
        S.c = col; S.block = { top: b.top, bot: b.bot, col, eol: false, pad: c === 'A', base: len(b.top), skipShort: c === 'I' };
      }
      startIns(); return;
    }
    change();
    for (let r = b.top; r <= b.bot; r++) {
      const [a, e] = seg(r), L = S.lines[r];
      let mid = L.slice(a, e);
      if (c === 'U' || c === 'u' || c === '~') mid = caseFn(c === 'U' ? 'gU' : c === 'u' ? 'gu' : 'g~')(mid);
      else if (c.startsWith('r:')) mid = c.slice(2).repeat(mid.length);
      S.lines[r] = L.slice(0, a) + mid + L.slice(e);
    }
    S.r = b.top; S.c = b.left;
  }
  function visOp(c, reg) {
    if (S.mode === 'B' && ['<', '>', '=', 'gq', 'gc', 'J'].includes(c)) {
      const b = blockRect(); saveVis(); S.mode = 'n';
      if (c !== 'J') return opLines(c, b.top, b.bot, reg);
      S.vis = { r: b.top, c: 0 }; S.r = b.bot; S.mode = 'V';
    }
    if (S.mode === 'B' && (c === 'p' || c === 'P')) { saveVis(); S.mode = 'n'; S.msg = vmsg('notem', 'pasting over a block'); return; }
    if (S.mode === 'B') return blockOp(c, reg);
    const lw = S.mode === 'V', [s, e] = visRange();
    saveVis(); S.mode = 'n';
    if (c === 'p' || c === 'P') {
      const v = getReg(reg); if (!v) { S.msg = vmsg('noreg', reg || '"'); return; }
      const old = lw ? { t: S.lines.slice(s.r, e.r + 1).join('\n'), lw: true } : { t: rangeText(s, { r: e.r, c: Math.min(len(e.r), e.c + 1) }), lw: false };
      change(); S.batch++;
      if (lw) { S.lines.splice(s.r, e.r - s.r + 1); if (!S.lines.length) S.lines = ['']; S.r = s.r; }
      else { const A = S.lines[s.r], B = S.lines[e.r]; S.lines.splice(s.r, e.r - s.r + 1, A.slice(0, s.c) + B.slice(Math.min(len(e.r), e.c + 1))); S.r = s.r; S.c = s.c; }
      if (v.lw && !lw) {
        const L = S.lines[S.r]; S.lines.splice(S.r, 1, L.slice(0, S.c), ...v.t.split('\n'), L.slice(S.c)); S.r++; S.c = 0;
      } else if (lw) {
        const at = S.r, ls = v.lw ? v.t.split('\n') : [v.t];
        S.lines.splice(at, 0, ...ls);
        S.r = at; S.c = fnb(at);
      } else {
        const L = S.lines[S.r]; S.lines[S.r] = L.slice(0, S.c) + v.t + L.slice(S.c); S.c = S.c + v.t.length - 1;
      }
      S.batch--;
      if (c === 'p') setReg(null, old, 'd');
      return;
    }
    const op = c === 'x' ? 'd' : c === 's' ? 'c' : c === 'U' ? 'gU' : c === 'u' ? 'gu' : c === '~' ? 'g~' : c === 'J' ? 'J' : c;
    if (op === 'J') {
      change(); S.r = s.r;
      for (let n = 0; n < Math.max(1, e.r - s.r) && S.r < last(); n++) {
        const A = S.lines[S.r], nx = S.lines[S.r + 1].replace(/^\s+/, '');
        S.lines.splice(S.r, 2, A + (A === '' || nx === '' || /\s$/.test(A) ? '' : ' ') + nx); S.c = A.length;
      }
      return;
    }
    if (op === '>' || op === '<' || op === 'gq' || op === 'gc' || op === '=') return opLines(op, s.r, e.r, reg);
    if (lw) opLines(op, s.r, e.r, reg);
    else applyOp(op, s, { r: e.r, c: Math.min(len(e.r), e.c + 1) }, reg);
  }
  function visIncrement(step, seq, cnt) {
    const lw = S.mode === 'V', blk = S.mode === 'B', [s, e] = visRange();
    const b = blk ? blockRect() : null;
    saveVis(); S.mode = 'n'; change();
    let n = 0;
    for (let r = s.r; r <= e.r; r++) {
      const L = S.lines[r];
      const from = blk ? b.left : (lw || r > s.r ? 0 : s.c);
      const re = /-?\d+/g; re.lastIndex = from; const m = re.exec(L);
      if (!m) continue;
      n++;
      const delta = (seq ? n : 1) * cnt * step;
      const v = String(+m[0] + delta);
      S.lines[r] = L.slice(0, m.index) + v + L.slice(m.index + m[0].length);
    }
    S.r = s.r; S.c = blk ? b.left : lw ? fnb(s.r) : s.c;
  }
  function parseVisual(k) {
    let i = 0, reg = null;
    if (k[0] === '"') { if (k.length < 2) return MORE; if (!validReg(k[1])) return BAD; reg = k[1]; i = 2; }
    let n; [n, i] = readCount(k, i);
    if (i >= k.length) return MORE;
    const has = n !== '', cnt = has ? +n : 1, c = k[i++];
    const modeKey = { v: 'v', V: 'V', '<C-v>': 'B' }[c];
    if (c === '<Esc>' || modeKey === S.mode) return () => { saveVis(); S.mode = 'n'; };
    if (modeKey) return () => { S.mode = modeKey; };
    if (c === 'o') return () => { const t = pos(); S.r = S.vis.r; S.c = S.vis.c; S.vis = t; };
    if ('dxycsUu~pPJ<>='.includes(c)) return () => visOp(c, reg);
    if ((c === 'I' || c === 'A') && S.mode === 'B') return () => visOp(c, reg);
    if (c === 'r') {
      if (i >= k.length) return MORE;
      if (k[i].length !== 1) return BAD;
      const ch = k[i];
      if (S.mode === 'B') return () => blockOp('r:' + ch, reg);
      return () => {
        const lw = S.mode === 'V', [s, e] = visRange(); saveVis(); S.mode = 'n'; change();
        for (let r = s.r; r <= e.r; r++) {
          const L = S.lines[r], a = lw || r > s.r ? 0 : s.c, b = lw || r < e.r ? L.length : Math.min(L.length, e.c + 1);
          S.lines[r] = L.slice(0, a) + ch.repeat(b - a) + L.slice(b);
        }
        S.r = s.r; S.c = lw ? 0 : s.c;
      };
    }
    if (c === '<C-a>' || c === '<C-x>') return () => visIncrement(c === '<C-a>' ? 1 : -1, false, cnt);
    if (c === ':') return () => { saveVis(); S.mode = 'cmd'; S.cmdType = ':'; S.cmd = "'<,'>"; };
    if (c === 'g') {
      if (i >= k.length) return MORE;
      const g = k[i];
      if (g === '<C-a>' || g === '<C-x>') return () => visIncrement(g === '<C-a>' ? 1 : -1, true, cnt);
      if (g === 'q' || g === 'c' || g === 'U' || g === 'u' || g === '~') return () => visOp(g === 'q' || g === 'c' ? 'g' + g : g, reg);
      if (g === 'v') return () => {};
    }
    if (c === 'i' || c === 'a') {
      if (i >= k.length) return MORE;
      const o = textObj(c, k[i]); if (!o) return BAD;
      return () => {
        S.vis = { r: o.s.r, c: o.s.c }; S.r = o.e.r;
        if (o.lw) { S.mode = 'V'; S.c = 0; } else S.c = Math.max(0, o.e.c - 1);
      };
    }
    const m = readMotion(k, i - 1, cnt, has);
    if (m === MORE || m === BAD) return m;
    return () => moveTo(m);
  }

  /* ---------- Insert mode ---------- */
  function insertText(t) {
    const L = S.lines[S.r];
    if (!t.includes('\n')) { S.lines[S.r] = L.slice(0, S.c) + t + L.slice(S.c); S.c += t.length; S.insTyped += t; return; }
    const ps = t.split('\n'), pre = L.slice(0, S.c), post = L.slice(S.c);
    S.lines.splice(S.r, 1, pre + ps[0], ...ps.slice(1, -1), ps[ps.length - 1] + post);
    S.r += ps.length - 1; S.c = ps[ps.length - 1].length; S.insTyped += t;
  }
  function finishBlock() {
    const b = S.block; S.block = null;
    if (!b || S.r !== b.top) return;
    const added = len(b.top) - b.base; if (added <= 0) return;
    const at = b.eol ? b.base : b.col;
    const ins = S.lines[b.top].slice(at, at + added);
    if (ins.includes('\n')) return;
    for (let r = b.top + 1; r <= b.bot; r++) {
      let L = S.lines[r];
      if (b.eol) { S.lines[r] = L + ins; continue; }
      if (L.length < b.col) { if (b.skipShort) continue; if (b.pad) L += ' '.repeat(b.col - L.length); }
      S.lines[r] = L.slice(0, b.col) + ins + L.slice(b.col);
    }
    S.c = b.eol ? b.base : b.col;
  }
  function leaveInsert() {
    S.lastIns = pos();
    if (S.insTyped) S.regs['.'] = { t: S.insTyped, lw: false };
    const p = { r: S.r, c: Math.max(0, S.c - 1) };
    S.mode = 'n'; S.rec = null;
    if (S.block) { finishBlock(); S.want = S.c; clamp(); recordChange(pos()); return; }
    if (S.c > 0) S.c--;
    clamp(); S.want = S.c;
    recordChange(p);
  }
  function feedInsert(key) {
    if (S.rec && !S.replay) S.rec.push(key);
    const L = S.lines[S.r];
    if (S.insPend) {
      S.insPend = false;
      if (key.length !== 1 || !validReg(key)) return;
      const v = getReg(key); if (!v) return;
      insertText(v.lw ? v.t + '\n' : v.t); return;
    }
    if (key === '<Esc>') return leaveInsert();
    if (key === '<C-o>') {
      if (S.rec && !S.replay) { S.rec.pop(); S.rec.push('<Esc>'); }
      S.rec = null;
      const eol = S.c >= L.length && L.length > 0;
      S.insOne = { eol }; S.mode = 'n'; clamp(); S.insOne.at = pos(); S.want = S.c; return;
    }
    if (key === '<C-r>') { S.insPend = true; return; }
    if (key === '<C-u>') {
      const st = S.insStart && S.insStart.r === S.r && S.insStart.c < S.c ? S.insStart.c : (S.c > fnb(S.r) && L.trim() ? fnb(S.r) : 0);
      S.lines[S.r] = L.slice(0, st) + L.slice(S.c); S.c = st;
      if (S.insStart && S.insStart.r === S.r && S.insStart.c > st) S.insStart.c = st;
      return;
    }
    if (key === '<C-w>') {
      if (S.c === 0) return;
      let c = S.c - 1; while (c > 0 && /\s/.test(L[c])) c--;
      const k = cls(L[c]); while (c > 0 && cls(L[c - 1]) === k && k !== 0) c--;
      S.lines[S.r] = L.slice(0, c) + L.slice(S.c); S.c = c; return;
    }
    if (key === '<C-t>' || key === '<C-d>') {
      const ind = (L.match(/^\s*/) || [''])[0].length;
      if (key === '<C-t>') { S.lines[S.r] = ' '.repeat(S.sw) + L; S.c += S.sw; }
      else { const cut = Math.min(S.sw, ind); S.lines[S.r] = L.slice(cut); S.c = Math.max(0, S.c - cut); }
      return;
    }
    if (key === '<C-n>' || key === '<C-p>' || key === '<C-s>' || key === '<C-x>') { S.msg = vmsg('notem', 'completion and signature help'); return; }
    if (key === '<BS>' || key === '<C-h>') {
      if (S.c > 0) { S.lines[S.r] = L.slice(0, S.c - 1) + L.slice(S.c); S.c--; S.insTyped = S.insTyped.slice(0, -1); }
      else if (S.r > 0) { const p = S.lines[S.r - 1]; S.lines.splice(S.r - 1, 2, p + L); S.r--; S.c = p.length; }
      return;
    }
    if (key === '<CR>') {
      const ind = (L.match(/^\s*/) || [''])[0];
      S.lines.splice(S.r, 1, L.slice(0, S.c), ind + L.slice(S.c).replace(/^\s+/, '')); S.r++; S.c = ind.length; S.insTyped += '\n'; return;
    }
    if (key.length === 1) insertText(key);
  }

  /* ---------- command line ---------- */
  function parseAddr(s, i) {
    let base = null, j = i;
    const ch = s[j];
    if (ch === '.') { base = S.r; j++; }
    else if (ch === '$') { base = last(); j++; }
    else if (ch === "'") {
      const mp = markPos(s[j + 1]); if (!mp) return { err: 'nomark' };
      base = mp.r; j += 2;
    } else if (/\d/.test(ch || '')) { let n = ''; while (/\d/.test(s[j] || '')) n += s[j++]; base = +n - 1; }
    else if (ch === '/' || ch === '?') {
      const end = s.indexOf(ch, j + 1); const pat = end < 0 ? s.slice(j + 1) : s.slice(j + 1, end);
      if (pat) S.search = { p: pat, dir: ch === '/' ? 1 : -1 };
      const m = doSearch(ch === '/' ? 1 : -1, ch === '/' ? { r: S.r, c: 1e9 } : { r: S.r, c: -1 });
      if (!m) return { err: 'nf' };
      base = m.r; j = end < 0 ? s.length : end + 1;
    }
    let off = 0, any = base !== null;
    while (s[j] === '+' || s[j] === '-') {
      const sg = s[j] === '+' ? 1 : -1; j++;
      let n = ''; while (/\d/.test(s[j] || '')) n += s[j++];
      off += sg * (n ? +n : 1); any = true;
    }
    if (!any) return null;
    return { v: (base === null ? S.r : base) + off, j };
  }
  function parseRange(s) {
    if (s[0] === '%') return { a: 0, b: last(), rest: s.slice(1), has: true };
    const A = parseAddr(s, 0);
    if (A && A.err) return A;
    if (!A) return { a: null, b: null, rest: s, has: false };
    let j = A.j, b = A.v;
    if (s[j] === ',' || s[j] === ';') {
      if (s[j] === ';') { S.r = Math.min(Math.max(A.v, 0), last()); }
      const B = parseAddr(s, j + 1);
      if (B && B.err) return B;
      if (B) { b = B.v; j = B.j; } else j++;
    }
    let a = A.v; if (a > b) { const t = a; a = b; b = t; }
    if (a < 0 || b > last()) return { err: 'norange' };
    return { a, b, rest: s.slice(j), has: true };
  }
  function replFn(rep) {
    return (m, ...g) => {
      let out = '';
      for (let i = 0; i < rep.length; i++) {
        const ch = rep[i];
        if (ch === '\\' && i + 1 < rep.length) {
          const n = rep[++i];
          if (/\d/.test(n)) out += (n === '0' ? m : g[+n - 1]) || '';
          else if (n === 'r' || n === 'n') out += '\n';
          else if (n === 't') out += '\t';
          else out += n;
        } else if (ch === '&') out += m;
        else out += ch;
      }
      return out;
    };
  }
  function substitute(a, b, pat, rep, flags) {
    if (!pat) { if (!S.search) { S.msg = vmsg('noprev'); return false; } pat = S.search.p; }
    else S.search = { p: pat, dir: 1 };
    let re; try { re = new RegExp(vimToJs(pat), (flags.includes('g') ? 'g' : '') + (flags.includes('i') ? 'i' : '') + 'u'); } catch (e) { S.msg = vmsg('badpat'); return false; }
    S.lastSub = { pat, rep, flags: flags.replace(/[c&]/g, '') };
    let hit = 0, lastRow = -1, r = a, end = b;
    const f = replFn(rep);
    const st = snap();
    while (r <= end) {
      re.lastIndex = 0;
      const nl = S.lines[r].replace(re, f);
      if (nl !== S.lines[r]) {
        hit++;
        const parts = nl.split('\n');
        S.lines.splice(r, 1, ...parts); lastRow = r + parts.length - 1; end += parts.length - 1; r += parts.length;
      } else r++;
    }
    if (!hit) { if (!flags.includes('e')) S.msg = vmsg('nf', pat); return false; }
    if (!S.batch) { S.undo.push(st); S.redo = []; }
    S.changed = true;
    S.r = lastRow; S.c = fnb(lastRow);
    S.msg = flags.includes('c') ? vmsg('confirm') : hit > 1 ? vmsg('subs', hit) : '';
    return true;
  }
  function subRepeat(a, b, keepFlags) {
    if (!S.lastSub) { S.msg = vmsg('noprev'); return; }
    substitute(a, b, S.lastSub.pat, S.lastSub.rep, keepFlags ? S.lastSub.flags : '');
    recordChange(pos());
  }
  function splitDelim(s) {
    const d = s[0], parts = []; let cur = '';
    for (let i = 1; i < s.length; i++) {
      if (s[i] === '\\' && s[i + 1] === d) { cur += d; i++; continue; }
      if (s[i] === '\\' && i + 1 < s.length) { cur += s[i] + s[i + 1]; i++; continue; }
      if (s[i] === d) { parts.push(cur); cur = ''; continue; }
      cur += s[i];
    }
    parts.push(cur);
    return parts;
  }
  function runNormal(r, keys) {
    S.r = r; S.c = 0; S.mode = 'n'; S.buf = []; S.want = 0;
    S.replay++;
    for (const t of keys) feed(t);
    if (S.mode === 'i') feed('<Esc>');
    if (S.mode !== 'n') { S.mode = 'n'; }
    S.buf = []; S.replay--;
  }
  function globalCmd(a, b, pat, cmd, invert) {
    if (!pat) { if (!S.search) { S.msg = vmsg('noprev'); return; } pat = S.search.p; } else S.search = { p: pat, dir: 1 };
    const re = compile(pat); if (!re) { S.msg = vmsg('badpat'); return; }
    const marked = [];
    for (let r = a; r <= b; r++) { re.lastIndex = 0; if (re.test(S.lines[r]) !== !!invert) marked.push(r); }
    if (!marked.length) { S.msg = vmsg('nf', pat); return; }
    const st = snap(); S.batch++;
    let delta = 0;
    cmd = cmd.trim() || 'p';
    for (const r0 of marked) {
      const r = r0 + delta; if (r < 0 || r > last()) continue;
      const n0 = S.lines.length;
      S.r = r; S.c = 0;
      runEx(cmd, false, true);
      delta += S.lines.length - n0;
    }
    S.batch--;
    if (S.lines.join('\n') !== st.lines.join('\n')) { S.undo.push(st); S.redo = []; S.changed = true; recordChange(pos()); }
    clamp();
  }
  function runEx(cmd, isRepeat, inGlobal) {
    cmd = cmd.replace(/^[:\s]+/, '');
    if (!isRepeat && !inGlobal && cmd) S.lastEx = cmd;
    const R = parseRange(cmd);
    if (R.err) { S.msg = vmsg(R.err); return; }
    let { a, b } = R;
    const rest = R.rest.trim(), restRaw = R.rest.replace(/^\s+/, ''), has = R.has;
    const cur = () => [has ? a : S.r, has ? b : S.r];
    if (!rest) { if (has) { jumpFrom(pos()); S.r = Math.min(Math.max(b, 0), last()); S.c = fnb(S.r); } return; }
    let m;
    if ((m = /^(s(?:ubstitute)?)([^\w\s"|])(.*)$/.exec(rest))) {
      const [pat, rep = '', fl = ''] = splitDelim(m[2] + m[3]);
      const [x, y] = cur();
      substitute(x, y, pat, rep, fl.trim());
      if (S.changed) recordChange(pos());
      return;
    }
    if ((m = /^(&&?|~)$/.exec(rest)) || rest === 's') { const [x, y] = cur(); return subRepeat(x, y, rest === '&&'); }
    if ((m = /^(g(?:lobal)?!?|v(?:global)?)([^\w\s"|])(.*)$/.exec(rest))) {
      const invert = m[1].endsWith('!') || m[1][0] === 'v';
      const parts = splitDelim(m[2] + m[3]);
      const pat = parts[0], sub = parts.slice(1).join(m[2]);
      return globalCmd(has ? a : 0, has ? b : last(), pat, sub, invert);
    }
    if ((m = /^norm(?:al)?!?\s(.*)$/.exec(restRaw))) {
      const [x, y] = cur(), keys = [...m[1]];
      if (inGlobal) { runNormal(S.r, keys); return; }
      const st = snap(); S.batch++;
      for (let r = x; r <= y && r <= last(); r++) runNormal(r, keys);
      S.batch--;
      if (S.lines.join('\n') !== st.lines.join('\n')) { S.undo.push(st); S.redo = []; S.changed = true; recordChange(pos()); }
      return;
    }
    if ((m = /^(d(?:elete)?)(?:\s+([a-zA-Z"_]))?$/.exec(rest))) { const [x, y] = cur(); opLines('d', x, y, m[2] || null); recordChange(pos()); return; }
    if ((m = /^(y(?:ank)?)(?:\s+([a-zA-Z"_]))?$/.exec(rest))) { const [x, y] = cur(); setReg(m[2] || null, { t: S.lines.slice(x, y + 1).join('\n'), lw: true }, 'y'); return; }
    if ((m = /^(m(?:ove)?|t|co(?:py)?)\s*([.$'0-9+-].*)$/.exec(rest))) {
      const [x, y] = cur(), A = m[2].trim() === '0' ? { v: -1, j: 1 } : parseAddr(m[2].trim(), 0);
      if (!A || A.err) { S.msg = vmsg('norange'); return; }
      const dest = A.v, block = S.lines.slice(x, y + 1);
      if (m[1][0] === 'm') {
        if (dest >= x && dest < y) { S.msg = 'E134: Cannot move a range of lines into itself'; return; }
        change();
        S.lines.splice(x, y - x + 1);
        const at = dest >= y ? dest - block.length + 1 : dest + 1;
        S.lines.splice(at, 0, ...block); S.r = at + block.length - 1;
      } else {
        change();
        S.lines.splice(dest + 1, 0, ...block); S.r = dest + block.length;
      }
      S.c = fnb(S.r); recordChange(pos()); return;
    }
    if ((m = /^(j(?:oin)?)(!?)$/.exec(rest))) {
      let [x, y] = cur(); if (x === y) y = Math.min(x + 1, last()); if (x === y) return;
      change(); const parts = [S.lines[x]];
      for (let r = x + 1; r <= y; r++) parts.push(m[2] ? S.lines[r] : S.lines[r].replace(/^\s+/, ''));
      const joined = m[2] ? parts.join('') : parts.reduce((acc, p) => acc === '' || p === '' || /\s$/.test(acc) ? acc + p : acc + ' ' + p);
      S.lines.splice(x, y - x + 1, joined); S.r = x; S.c = fnb(x); recordChange(pos()); return;
    }
    if ((m = /^([<>]+)$/.exec(rest))) { const [x, y] = cur(); for (let n = 0; n < m[1].length; n++) opLines(m[1][0], x, y); recordChange(pos()); return; }
    if (/^\d+$/.test(rest)) { jumpFrom(pos()); S.r = Math.min(last(), Math.max(0, +rest - 1)); S.c = fnb(S.r); return; }
    if (/^(w|up(?:date)?|wa)!?$/.test(rest)) { S.msg = vmsg('written'); return; }
    if (/^(q|q!|wq|wq!|x|xa|qa|qa!|wqa|cq)$/.test(rest)) { S.msg = vmsg('noquit'); return; }
    if (/^(noh(?:lsearch)?)$/.test(rest)) return;
    if (/^(reg(?:isters)?|di(?:splay)?)$/.test(rest)) {
      const show = ['"', '0', '1', '-', 'a', 'b', 'c', '.', '/', ':'].map((n) => { const v = getReg(n); return v ? '"' + n + ' ' + v.t.replace(/\n/g, '^J').slice(0, 18) : null; }).filter(Boolean);
      S.msg = show.join('  ') || 'Registers are empty'; return;
    }
    if (/^(marks)$/.test(rest)) { S.msg = Object.keys(S.marks).map((n) => n + ':' + (S.marks[n].r + 1)).join('  ') || 'No marks set'; return; }
    if (/^(p(?:rint)?|nu(?:mber)?|#)$/.test(rest)) return;
    const word = rest.split(/\s/)[0];
    const NOTEM = { e: 'opening files', edit: 'opening files', sp: 'windows', split: 'windows', vs: 'windows', vsplit: 'windows', new: 'windows', vnew: 'windows',
      tabnew: 'tabs', tabe: 'tabs', ls: 'buffers', bn: 'buffers', bp: 'buffers', bd: 'buffers', b: 'buffers', buffers: 'buffers',
      grep: 'project search', vimgrep: 'project search', vim: 'project search', copen: 'the quickfix list', cn: 'the quickfix list', cp: 'the quickfix list',
      cnext: 'the quickfix list', cprev: 'the quickfix list', cdo: 'the quickfix list', cfdo: 'the quickfix list', ccl: 'the quickfix list', cclose: 'the quickfix list',
      h: 'help', help: 'help', term: 'the terminal', terminal: 'the terminal', checkhealth: ':checkhealth', Tutor: ':Tutor', find: 'opening files', Ex: 'the file browser',
      set: 'options', earlier: 'undo history by time', later: 'undo history by time', undolist: 'undo history', Undotree: 'undo history', fold: 'folds' };
    if (NOTEM[word]) { S.msg = vmsg('notem', NOTEM[word]); return; }
    S.msg = vmsg('notcmd', rest);
  }
  function cmdWord(big) { const w = wordAt(big); return w || ''; }
  function feedCmd(key) {
    if (S.cmdPend) {
      S.cmdPend = false;
      if (key === '<C-w>') { S.cmd += cmdWord(false); return; }
      if (key === '<C-a>') { S.cmd += cmdWord(true); return; }
      if (key.length === 1 && validReg(key)) { const v = getReg(key); if (v) S.cmd += v.t.replace(/\n/g, '\r'); }
      return;
    }
    if (key === '<Esc>' || key === '<C-c>') { S.mode = 'n'; backFromCmd(); return; }
    if (key === '<C-r>') { S.cmdPend = true; return; }
    if (key === '<C-u>') { S.cmd = ''; return; }
    if (key === '<C-w>') { S.cmd = S.cmd.replace(/(\w+|[^\w\s]+)?\s*$/, ''); return; }
    if (key === '<BS>') { if (!S.cmd) { S.mode = 'n'; backFromCmd(); } else S.cmd = S.cmd.slice(0, -1); return; }
    if (key === '<CR>') {
      S.mode = 'n';
      if (S.cmdType === ':') { S.changed = false; runEx(S.cmd); }
      else {
        const dir = S.cmdType === '/' ? 1 : -1;
        if (S.cmd) S.search = { p: S.cmd, dir }; else if (S.search) S.search.dir = dir;
        if (S.search) { const m = doSearch(dir); if (m) moveTo({ r: m.r, c: m.c, jump: true }); }
      }
      clamp(); backFromCmd(); return;
    }
    if (key.length === 1) S.cmd += key;
  }
  function backFromCmd() {
    if (S.insOne && S.mode === 'n') endInsOne();
  }
  function endInsOne() {
    const o = S.insOne; S.insOne = null;
    if (S.mode !== 'n') return;
    const L = S.lines[S.r];
    const moved = !o.at || o.at.r !== S.r || o.at.c !== S.c;
    S.c = S.want >= 1e9 || (!moved && o.eol) ? L.length : S.c;
    S.mode = 'i';
  }

  function feed(key) {
    if (S.replay > 40) return;
    if (S.mrec && !S.replay) S.mrec.k.push(key);
    if (key === '<C-c>' && S.mode !== 'cmd') key = '<Esc>';
    S.msg = ''; S.bad = false;
    if (S.mode === 'i') return feedInsert(key);
    if (S.mode === 'cmd') return feedCmd(key);
    S.buf.push(key);
    if (key === '<Esc>' && S.buf.length > 1) { S.buf = []; return; }
    const vis = S.mode !== 'n';
    const res = (vis ? parseVisual : parseNormal)(S.buf);
    if (res === MORE) return;
    const keys = S.buf; S.buf = [];
    if (res === BAD) { S.bad = true; if (S.insOne && S.mode === 'n') endInsOne(); return; }
    const wasN = !vis; S.changed = false;
    const before0 = S.undo.length;
    res();
    if (S.changed && S.mode !== 'i' && S.mode !== 'cmd') recordChange(pos());
    if (wasN && S.changed && !S.replay && keys[0] !== '&' && !(keys[0] === '@')) { S.last = keys; S.rec = S.mode === 'i' ? keys : null; }
    void before0;
    clamp();
    if (S.insOne && S.mode === 'i') S.insOne = null;
    if (S.insOne && S.mode === 'n' && !S.buf.length) endInsOne();
  }
  function sel() {
    if (S.mode === 'B') {
      const b = blockRect();
      return (r, c) => r >= b.top && r <= b.bot && c >= b.left && (b.eol ? c < Math.max(len(r), 1) : c <= b.right);
    }
    if (S.mode !== 'v' && S.mode !== 'V') return null;
    const [s, e] = visRange(), lw = S.mode === 'V';
    return (r, c) => r >= s.r && r <= e.r && (lw || ((r > s.r || c >= s.c) && (r < e.r || c <= e.c)));
  }
  const idle = () => S.mode === 'n' && !S.buf.length && !S.mrec && !S.insOne;
  if (opts.pre) { S.replay++; for (const t of tokenize(opts.pre)) feed(t); S.replay--; S.last = null; S.msg = ''; S.undo = []; S.redo = []; }
  return { S, feed, sel, idle };
}
/* Key drills. An answer is complete only when the typed keys equal one alternative in
   full; a prefix of a longer alternative is still in progress, even when it has the
   length of another alternative (":w" on a card with ":wq<CR>" and "ZZ"). */
function drillToks(s) { return tokenize(s).map((x) => (x === '<lt>' ? '<' : x)); }
function drillMatch(alts, typed) {
  const starts = (a) => typed.length <= a.length && typed.every((y, i) => y === a[i]);
  if (alts.some((a) => a.length === typed.length && starts(a))) return 'done';
  return alts.some(starts) ? 'more' : 'wrong';
}
if (typeof module !== 'undefined') module.exports = { createVim, tokenize, vimToJs, drillToks, drillMatch };
