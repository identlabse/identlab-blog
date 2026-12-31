# AUTHORING.md — writing content for identlab.se

A cheat-sheet for this blog: the **front matter** fields we use, how **`weight`**
orders things, and every **shortcode** available with the parameters of the
*pinned* theme version. Ground truth is the vendored theme at
`themes/hextra/layouts/_shortcodes/` — **Hextra v0.13.0**. The online Hextra docs
(<https://imfing.github.io/hextra/>) track the latest release, so if a parameter
there doesn't work here, check the source file (or the `THEME-OVERRIDES.md` notes
kept in the blog's separate deployment repo).

---

## 1. Front matter

Front matter is the YAML block at the very top of a `.md` file, between two `---`
fences. It holds the page's metadata; the body starts after the closing `---`.

```markdown
---
title: "Level 2 — ret2win"
date: 2026-09-14T22:15:25+02:00
weight: 2
tags: ["pwn", "rop"]
soundtrack:
  artist: "Aphex Twin"
  title: "Xtal"
---

Body starts here.
```

Fields used on this site:

| Field | Type | What it does |
|---|---|---|
| `title` | string | Page title (H1, breadcrumb, sidebar label, `<title>`). |
| `date` | datetime | Publish date. Shown under the H1, used for `/all` ordering & RSS. Prefer a full RFC-3339 stamp with offset (`+02:00`); the build zone is `Europe/Stockholm` (`hugo.yaml timeZone`). |
| `weight` | integer | Ordering within a section — see §2. |
| `tags` | list | Taxonomy tags (lowercase). Appear on the page, on `/tags`, and in listings. |
| `description` | string | Meta description / OG description. Falls back to a summary if unset. |
| `draft` | bool | `true` hides the page from production builds (visible only with `hugo server -D`). |
| `aliases` | list | Old URLs that should redirect here (e.g. after a rename). |
| `sidebar` | map | `open: true` expands this branch in the left tree by default; `exclude: true` hides the page from the sidebar. |
| `excludeSearch` | bool | `true` keeps the page out of the site search index (it still builds and is reachable by URL). |
| `toc` | bool | `false` hides the right-hand table of contents (e.g. `about`). |
| `soundtrack` | map | Custom: the "best read to" callout under the H1. See §1.1. |
| `dateFormat` | string | Custom: override the date format for this page (Go layout, e.g. `"2006-01-02"`). |

> Sections (`_index.md`) all get the **docs** layout (left tree + right TOC) via
> the `cascade` rules in `hugo.yaml` for `/writeups`, `/misc`, `/drills`,
> `/engagements`, `/roadmap`. You don't set `type: docs` per page.

### 1.1 `soundtrack` (custom)

Rendered by `layouts/_partials/custom/content-begin.html`, under the H1, as a
`🎧 Soundtrack — best read to …` note. Shown **only** on pages that define it.

```yaml
soundtrack:
  artist: "Boards of Canada"   # required (artist OR title must be present)
  title: "Roygbiv"             # optional — rendered in italics
  url: "https://…"             # optional — makes it a link (opens in a new tab)
```

---

## 2. `weight` — ordering pages & sections

`weight` controls the order of items **among their siblings** — the left sidebar,
section listings, and the auto-index cards. **Lower weight sorts first** (ascending).

- It orders **within one level only**: pages inside a section, or subsections
  inside a parent. It does not reach across the tree.
- Applies to both leaf pages (`index.md`) and section indexes (`_index.md`).
- Gaps are fine — `1, 2, 5, 10` is perfectly valid; you don't need to renumber
  everything when you insert one.

How this site uses it:

```
writeups/
  breachlab/_index.md      weight: 1     # BreachLab before Hack The Box
  hackthebox/_index.md     weight: 2
  breachlab/pwn/_index.md  weight: 1     # PWN track before Web track
  breachlab/web/_index.md  weight: 2
  breachlab/pwn/02-ret2win/index.md   weight: 2   # level order inside the track
  breachlab/pwn/03-canary-bypass/index.md weight: 3
```

### ⚠️ The `weight: 0` gotcha

**Hugo treats `weight: 0` as "unset" and sorts those pages *after* all weighted
siblings** (then by date/title). So a page you meant to put *first* with `weight: 0`
actually lands **last**.

This is live on the site: `writeups/breachlab/mirage-ii/level-00/index.md` has
`weight: 0`, so in the MIRAGE II track the sidebar shows **Level 1 above Level 0**.

Fixes (pick one):
- Give the "zeroth" page a **negative** weight: `weight: -1` (negatives sort before
  positives — this is exactly why the navbar theme-toggle uses `weight: -1`).
- Or start the track at `weight: 1` and shift the rest up.

Rule of thumb: **never use `weight: 0` for "first"** — use `1`, or `-1` to sit
ahead of a `1`.

---

## 3. Shortcodes

Shortcodes are `{{</* name params */>}}` calls inside the Markdown body. Most use
the `{{</* … */>}}` form; a few that contain **Markdown** in their body use the
`{{%/* … */%}}` form — noted below. Parameters are for **Hextra v0.13.0**.

### Callouts & collapsibles

**`callout`** — a colored note box. Paired (has a body).
`type`: `info` | `warning` | `error` | `important` | default. Also `emoji`, `icon`.
```markdown
{{</* callout type="warning" */>}}
Only run these against targets you are authorized to test.
{{</* /callout */>}}
```

**`details`** — collapsible block. Uses the `{{%/* … */%}}` form (Markdown body).
`title` (string), `closed` (bool, default false).
```markdown
{{%/* details title="Full exploit" closed="true" */%}}
…markdown / code here…
{{%/* /details */%}}
```

### Cards & grids

**`cards`** (container) + **`card`** (item). `cards` takes `cols` (number).
`card`: `link`, `title`, `icon`, `subtitle`, `tag`, `tagColor`, `image`, `alt`.
```markdown
{{</* cards cols="2" */>}}
  {{</* card link="pwn/" title="PWN track" icon="chip" subtitle="12 levels" */>}}
  {{</* card link="web/" title="Web track" icon="globe" */>}}
{{</* /cards */>}}
```

**`hextra/feature-grid`** + **`hextra/feature-card`** — the fancier landing-style
cards. Grid: `cols`, `style`. Card: `title`, `subtitle`, `icon`, `image`,
`imageClass`, `link`, `class`, `style`. (Mostly for the home page.)

### Tabs & steps

**`tabs`** (container) + **`tab`**. `tab`: `name`, `icon`, `selected` (bool).
```markdown
{{</* tabs */>}}
  {{</* tab name="x86-64" */>}}…{{</* /tab */>}}
  {{</* tab name="aarch64" */>}}…{{</* /tab */>}}
{{</* /tabs */>}}
```

**`steps`** — numbered step list. `{{%/* … */%}}` form; put `###` headings inside.
```markdown
{{%/* steps */%}}
### Leak libc
…
### Overwrite __free_hook
…
{{%/* /steps */%}}
```

### Inline bits

**`badge`** — small pill. `content` (or positional `0`), `color`, `icon`, `link`, `class`.
`{{</* badge content="High" color="red" */>}}` or `{{</* badge "High" */>}}`.

**`icon`** — inline SVG icon. `name` (or positional `0`), `attributes`.
`{{</* icon name="github" */>}}`.

**`term`** — highlight a glossary term. `entry` (or positional `0`).
`{{</* term "MAC" */>}}`.

### Media & files

**`filetree/container`** + **`filetree/folder`** (`name`, `state`) +
**`filetree/file`** (`name`) — a directory tree.
```markdown
{{</* filetree/container */>}}
  {{</* filetree/folder name="level-00" */>}}
    {{</* filetree/file name="solve.py" */>}}
  {{</* /filetree/folder */>}}
{{</* /filetree/container */>}}
```

**`gallery`** (`type`: grid|mosaic|masonry|carousel, `cols`, `gap`) +
**`gallery-item`** (`src` required, `alt`, `caption`, `link`, `width`/`height` for
remote images, `thumb`, `span`).

**`pdf`** — embed a PDF. Positional path: `{{</* pdf "notes.pdf" */>}}`.

**`asciinema`** — terminal cast. `file` (or positional `0`), `theme`, `speed`,
`autoplay`, `loop`, `poster`, `markers`.

**`jupyter`** — render a notebook. `src` (or positional `0`), `prompts` (bool).
`{{</* jupyter src="exploit.ipynb" prompts=true */>}}`.

**`include`** — inline another content file. `{{%/* … */%}}` form, positional path.

### Home-page hero (customized)

`hextra/hero-headline`, `hextra/hero-subtitle`, `hextra/hero-button`,
`hextra/hero-badge`, `hextra/hero-container`, `hextra/hero-section` — used in
`content/_index.md`. **We override** headline/subtitle/button (lowercase bracket-free
button, TLS-style color, line spacing) — see `THEME-OVERRIDES.md` in the blog's
separate deployment repo.

**Headline taglines.** Write one tagline per line inside `{{< hextra/hero-headline >}}`
in `content/_index.md` — plain text, one line each, no markdown and no trailing
punctuation needed. The override tiers every line automatically: the **first word**
is the accent (solid colour) and the **rest** fades out toward the end of the line,
into the page background (horizontal with a slight upward tilt). The accent colours,
the fade start, angle and how close it gets to the background live in
`assets/css/custom.css` under `.idlab-h-acc` / `.idlab-h-rest`, per theme.

---

## 4. Conventions on this site

- **Page bundles**: each writeup/level is a folder with `index.md` plus its assets
  (`solve.py`, `scripts/…`). Link to them **relatively** (`solve.py`,
  `scripts/vhost-fuzz.py`) so links survive wherever the site is hosted.
- **Sections & order**: a section is a folder with `_index.md`; its `weight` orders
  it among sibling sections; pages' `weight` orders them inside it (§2).
- **Nav**: top menu lives in `hugo.yaml` (`menu.main`). Roadmap is currently
  hidden; Drills is a landing stub.
- **Hiding a section**: the navbar, the left sidebar and the search index are built
  **separately**, so hiding a whole section takes three places — comment its
  `menu.main` entry in `hugo.yaml`, add `sidebar: { exclude: true }` to its
  `_index.md` (otherwise it still shows in the sidebar on top-level pages like
  About), **and** add `excludeSearch: true` (otherwise it still turns up in site
  search). It then stays reachable by URL; delete the folder to remove it entirely.
  Restore = reverse all three. (Roadmap is the live example.) To hide it from
  outsiders too, add `noindex: true` (keeps it out of search engines) and
  `sitemap: { disable: true }` (drops its `<loc>` from `sitemap.xml`, which
  `robots.txt` points at) — Roadmap uses both.
- **Engagements**: never publish anything under an NDA or before an agreed
  disclosure date. Scrub non-public scope, credentials and client identifiers
  before committing; data that is already public (an open challenge's scope and
  hosts, say) can stay as-is.
- **Tags**: lowercase; they render on the page, `/tags`, and in `/all`.
- **Version note**: shortcodes above are for Hextra **v0.13.0** (vendored). On a
  theme bump, re-verify against the new source — see `THEME-OVERRIDES.md` in the
  blog's separate deployment repo.
