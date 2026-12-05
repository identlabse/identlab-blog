---
title: "Level 1 — warmup"
weight: 1
date: 2026-09-14 22:15:25 +0200
description: "BreachLab PWN level 1: warmup."
tags: [pwn, breachlab]
---
## Recon
Enumerate the binary and its protections.
### Checksec
What checksec reports.
#### Mitigations present
NX and partial RELRO.
##### Implication
No canary, so a linear overflow reaches saved RIP.
###### Caveat
ASLR is still on, so we need a leak. (h6 — deepest level)
## Vulnerability
A `gets()` call into a 64-byte buffer.
## Exploit
```python
from pwn import *
p = process("./chall")
```
## Mitigation
Replace `gets`; enable a canary.
