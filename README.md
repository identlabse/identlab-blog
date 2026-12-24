# identlab.se — content

Markdown source for my blog <https://identlab.se>.

## Structure

```
content/
├── writeups/                 ← CTF writeups  (navbar "Writeups")
│   └── ctf_platform/         ← a platform     (left-menu level 1)
│       ├── _index.md
│       ├── pwn/              ← a track         (level 2)
│       │   ├── _index.md
│       │   ├── 01-warmup/    ← a level writeup (level 3, a folder)
│       │   │   └── index.md
│       │   └── … XX-final-boss/
│       └── web/
├── thoughts/                 ← essays by topic (navbar "Thoughts")
│   ├── pwn/                  ←   _index.md + dated posts
│   ├── network/
│   └── web/
└── <other-section>/          ← any new top-level section (see below)
    └── <subsection>/
```

Order writeups by level with `weight:` in the front matter; leave `weight` off
dated essays and they sort newest-first automatically. A new top-level section is
just a folder + a `menu.main` entry in `hugo.yaml` (details in the blog's separate
deployment repo).

## Assets next to a writeup (scripts, payloads, wordlists, images)

Make each writeup a **folder** — a Hugo *leaf bundle* (`index.md` + its files).
Everything in the folder is published next to the page, so a **relative** link
just works:

```
writeups/ctf_platform/pwn/
├── _shared/common-paths.txt     ← shared by the whole track
└── 01-warmup/
    ├── index.md                 ← [solve.py](solve.py) · ![](img/shot.png)
    ├── solve.py                 ← served at /…/01-warmup/solve.py
    ├── scripts/fuzz.py
    └── img/shot.png
```

In `index.md`:

```markdown
- solver: [`solve.py`](solve.py)
- helper: [`scripts/fuzz.py`](scripts/fuzz.py)
- shared across the track: [`wl`](../_shared/common-paths.txt)
- ![screenshot](img/shot.png)
```

Rules of thumb:

- URL-safe filenames only: letters, digits, `-`, `_`, `.` — **no spaces or `&`**.
- Source files (`.py .sh .txt .c …`) are served as UTF-8 text: readers open them
  in the browser. They can't execute — the site is static and the CSP forbids it.
- Everything here is committed to a **public** repo. Keep large captures/wordlists
  small or link out, and never commit secrets or client data.

> Why a folder per writeup: in a flat layout (many `*.md` + scripts in one folder)
> relative links break, because each `.md` gets its own URL directory while the
> scripts sit one level up. Leaf bundles avoid that.

Built with [Hugo](https://gohugo.io) and the
[Hextra](https://github.com/imfing/hextra) theme.
