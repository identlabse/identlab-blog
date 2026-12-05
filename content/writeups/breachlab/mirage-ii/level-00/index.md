---
title: "Level 0 — recon & SSRF"
weight: 0
date: 2026-09-20 18:00:00 +0200
tags: [web, ssrf, breachlab]
soundtrack:
  artist: "Aphex Twin"
  title: "Xtal"
---
Everything for this level lives in this folder. Links are **relative** to the
page, so they keep working wherever the site is hosted.

## Recon

I fuzzed the virtual hosts with a small script:

- solver: [`solve.py`](solve.py)
- the fuzzer: [`scripts/vhost-fuzz.py`](scripts/vhost-fuzz.py)
- wordlist used: [`scripts/vhosts.txt`](scripts/vhosts.txt)
- a wordlist shared by the whole track: [`common-paths.txt`](../_shared/common-paths.txt)

![the admin panel we found](img/panel.png)

## Exploitation

The final payload:

{{< callout type="warning" >}}
Only run these against targets you are authorised to test.
{{< /callout >}}

```python
import requests
# see solve.py for the full chain
```
