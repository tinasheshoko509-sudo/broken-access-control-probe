# Benchmark results — access-control / live testing vs OWASP ZAP

These are the measured results of the full security platform's access-control
testing (the technique `accesscheck` re-implements) against **OWASP ZAP**, the
most widely used free DAST scanner. ZAP was given a generous setup: signed in,
API spec imported, browser crawler on.

**Only public, intentionally-vulnerable practice apps are shown here.** Results
on private client systems are excluded on purpose.

Every app was scored against a frozen answer sheet written **before** any scan —
the sheets are published in this folder, so the numbers can be re-checked:

- [`juice-shop-live-answer-sheet.json`](juice-shop-live-answer-sheet.json)
- [`vampi-live-answer-sheet.json`](vampi-live-answer-sheet.json)
- [`nodegoat-live-answer-sheet.json`](nodegoat-live-answer-sheet.json)

## Results (public apps)

| App | Real holes | ZAP caught | This technique caught |
|---|---|---|---|
| OWASP Juice Shop | 9 | 2 / 9 — 22% | **8 / 9 — 89%** |
| VAmPI | 6 | 2 / 6 — 33% | **4 / 6 — 67%** |
| **Total** | **15** | **4 / 15 — 27%** | **12 / 15 — 80%** |

**Bottom line:** 80% caught vs ZAP's 27% on the same public apps, same frozen
lists. Every hole ZAP found was also found here, with zero false alarms.

### Active ("strong") pass — OWASP NodeGoat, driven through the real UI

A separate, active read-and-write pass against NodeGoat, confirming each
suspected hole by actually exercising it:

| App | Holes probed | ZAP confirmed | This technique confirmed |
|---|---|---|---|
| OWASP NodeGoat (UI-driven) | 7 | 0 / 7 — 0% | **6 / 7 — 86%** |

## How to read the answer sheets

Each sheet lists the real holes in that app (`id`, `what`, and where known the
file/line or endpoint). The list is **tool-independent** — nothing on it came
from any scanner's output; every hole was hand-confirmed by a direct request
before scoring. That is what makes a catch-rate meaningful rather than a count
of alerts.

*Measured 10–24 November 2026. Baseline tool: OWASP ZAP. Targets: public OWASP
practice apps only.*
