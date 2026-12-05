---
title: "External pentest — ACME (redacted)"
weight: 1
date: 2026-10-05 10:00:00 +0200
tags: [engagement, external, web]
---
> Sanitised write-up. Client = “ACME”, all hosts/IPs redacted. Published with
> permission after remediation.

## Scope
One external web application and its API. Black-box, time-boxed to 5 days.

## Findings (summary)
| # | Severity | Issue |
|---|---|---|
| 1 | High | Auth bypass via JWT `alg` confusion |
| 2 | Medium | IDOR on the reporting endpoint |

## Finding 1 — JWT alg confusion
Root cause, impact, reproduction. Helper used:
[`scripts/forge-jwt.py`](scripts/forge-jwt.py).

## Remediation
What was fixed and verified in the retest.
