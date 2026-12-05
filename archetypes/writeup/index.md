---
# A CTF level writeup. This whole FOLDER is the page ("leaf bundle"):
# anything you drop next to this file (scripts, payloads, wordlists, images)
# is published next to the page and can be linked with a RELATIVE path.
title: "Level N — short-name"      # shown in the left menu, breadcrumb, title
weight: 0                          # = the level number → controls left-menu order
date: {{ .Date }}                  # Stockholm time is applied automatically
tags: [pwn, breachlab]
# soundtrack:            # optional: artist/track to read this to
#   artist: ""
#   title:  ""
# description: "one line shown on the track's landing card"
---

## Recon

## Vulnerability

### Root cause

## Exploit

Link assets that live in this folder with relative paths, e.g.:

- solver: [`solve.py`](solve.py)
- a script in a subfolder: [`scripts/fuzz.py`](scripts/fuzz.py)
- a payload: [`payload.txt`](payload.txt)
- a screenshot: `![caption](img/shot.png)`
- something shared by the whole track: [`wl`](../_shared/wordlist.txt)

```python
# paste the key part here; link the full file above
```

## Mitigation
