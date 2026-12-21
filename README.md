# accesscheck — a broken-access-control probe

[![CI](https://github.com/tinasheshoko509-sudo/broken-access-control-probe/actions/workflows/ci.yml/badge.svg)](https://github.com/tinasheshoko509-sudo/broken-access-control-probe/actions/workflows/ci.yml)
[![Node](https://img.shields.io/badge/node-%E2%89%A520-green)](https://nodejs.org)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Benchmark: 80% vs ZAP 27%](https://img.shields.io/badge/benchmark-80%25%20vs%20ZAP%2027%25-success)](benchmarks/RESULTS.md)

![accesscheck proving two unauthenticated writes on OWASP Juice Shop](demo/demo.svg)

> *A 12-second run: the probe replays two admin-only writes as an anonymous
> caller and proves both are accepted with no token.*

Broken access control is the [#1 risk on the OWASP Top 10](https://owasp.org/Top10/A01_2021-Broken_Access_Control/)
and the class most scanners miss, because no single request looks wrong. A
`PUT /api/Products/1` is a valid request — it is only a vulnerability when the
*wrong caller* is allowed to make it.

`accesscheck` finds those holes the only way they can be found: by replaying
each request as the wrong user and reporting every time the server says yes when
it should have said no.

![Proven broken access control against OWASP Juice Shop](screenshots/proven-access-control.png)

> Above: the same technique running inside the larger security platform I built,
> proving two write endpoints on OWASP Juice Shop accept changes with **no
> authentication token at all**. This repository is a small, standalone,
> dependency-free implementation of that technique that you can read and run in
> a minute.

---

## Quick start

```bash
# 1. Start an intentionally vulnerable target (safe, local)
docker run --rm -p 3000:3000 bkimminich/juice-shop

# 2. Run the probe
node src/cli.js demo/juice-shop.json --allow-writes
```

Output:

```
accesscheck — http://localhost:3000
2 unauthorized attempts replayed, 2 access-control hole(s) proven

  CRITICAL  PUT /api/Products/1
            Product catalogue entry should only be editable by an admin
            PUT /api/Products/1 returned 200 with no token — anyone can reach it

  CRITICAL  PUT /api/Hints/1
            Challenge hint should only be editable by an admin
            PUT /api/Hints/1 returned 200 with no token — anyone can reach it
```

A machine-readable report is one flag away — see [`demo/sample-report.json`](demo/sample-report.json):

```bash
node src/cli.js demo/juice-shop.json --allow-writes --json
```

The process exits non-zero when any hole is proven, so it can gate a CI pipeline. Run the unit tests with `npm test` (offline, no install required beyond Node 20+).

---

## How it works

You declare **principals** (an anonymous caller, plus logged-in users with their
tokens) and **checks** (a request, and the one principal allowed to make it).
For each check the engine replays the request as every *other* principal — each
replay should be refused. A non-owner who still succeeds is the finding:

- **Missing authentication** — an anonymous caller is allowed (critical).
- **Broken access control** — a different logged-in user is allowed (IDOR /
  privilege escalation).

Mutating requests (PUT/PATCH/POST/DELETE) actually change state, so they are
**skipped unless you pass `--allow-writes`**, and then only against a disposable
copy. Read-only probing is safe against a live app.

Full write-up: [`docs/architecture.md`](docs/architecture.md).

---

## The manifest

```json
{
  "baseUrl": "http://localhost:3000",
  "principals": [
    { "name": "anon" },
    { "name": "alice", "headers": { "Authorization": "Bearer <alice-token>" } },
    { "name": "bob",   "headers": { "Authorization": "Bearer <bob-token>" } }
  ],
  "checks": [
    { "name": "Only an admin may edit a product",
      "method": "PUT", "path": "/api/Products/1", "owner": "admin",
      "body": { "description": "edited-by-accesscheck" } },

    { "name": "A basket is readable only by its owner (IDOR)",
      "method": "GET", "path": "/rest/basket/2", "owner": "bob" }
  ]
}
```

---

## Screenshots: the same technique at platform scale

These are from a full security platform I built in which this access-control
engine is one component. All are scoped to the public OWASP Juice Shop demo
target.

| | |
|---|---|
| **Live Testing** — register a target and run it from the outside | ![live testing](screenshots/live-testing-juice.png) |
| **Choose the test mode** — read-only (safe on a live site) or active read-and-write, with two test accounts to compare what each can reach | ![mode select](screenshots/live-testing-mode-select.png) |
| **Read-only pass** (safe against a live app) | ![look mode](screenshots/look-mode-findings.png) |
| **Active pass** (proves what the read-only pass suspects) | ![strong mode](screenshots/strong-mode-findings.png) |
| **A proven finding**, with the exact request and endpoint | ![evidence](screenshots/proven-access-control.png) |

A full **DAST report** is generated from the run — executive summary, severity
breakdown, methodology, and every finding with its evidence:

![DAST report](screenshots/dast-report-juice.png)

---

## Tools

- **Node.js** (≥20) — runtime for the `accesscheck` CLI; zero third-party dependencies (uses the built-in `fetch` and `node:fs`).
- **OWASP Juice Shop** — the intentionally-vulnerable application used as the demo target.
- **OWASP ZAP** — the industry-standard DAST scanner used as the benchmark baseline (see below).
- **SentinelShield** *(custom-built — my own security platform)* — where the screenshots come from; this repository ships a small standalone re-implementation of its access-control technique, not the platform itself.

---

## Benchmarking

The platform's access-control checking was benchmarked against
[OWASP ZAP](https://www.zaproxy.org/) on the same intentionally vulnerable
targets, using independently hand-written answer sheets of the real holes in each
app as ground truth.

**On public practice apps, it caught 80% of real access-control holes versus
ZAP's 27%** — same apps, same frozen lists, zero false alarms.

| App | Real holes | ZAP caught | This technique caught |
|---|---|---|---|
| OWASP Juice Shop | 9 | 2 / 9 — 22% | **8 / 9 — 89%** |
| VAmPI | 6 | 2 / 6 — 33% | **4 / 6 — 67%** |
| **Total** | **15** | **4 / 15 — 27%** | **12 / 15 — 80%** |

An active, UI-driven pass against OWASP NodeGoat confirmed **6 / 7 (86%)** holes
versus ZAP's **0 / 7**.

Full figures, methodology and the frozen answer sheets are in
[**`benchmarks/`**](benchmarks/) — see [`benchmarks/RESULTS.md`](benchmarks/RESULTS.md).
The sheets are tool-independent (nothing on them came from any scanner), so you
can re-run and check the numbers yourself. A full write-up of the method and
**what the technique still misses** is in
[`docs/benchmark-writeup.md`](docs/benchmark-writeup.md).

> Results on private client systems are excluded on purpose — only public,
> intentionally-vulnerable apps are shown.

### How the answer sheets were built

Each app's answer sheet — the list of real vulnerabilities a tool is scored
against — is built the same way, from the same sources, in the same order.

**Rules**

- The sheet is written and frozen **before** any scanner runs on the app.
- Nothing on the sheet comes from any scanner's output, so no tool is scored
  against its own results.
- A vulnerability goes on the sheet only after a direct request confirms it.
- The sheet also lists things a tool **must stay quiet on** (to catch false
  alarms) and excluded items, each with a reason.
- Each tool runs once against the frozen sheet, with no tool changes in between.

**Sources — all five, every app**

1. **Published findings** — the app author's official list of known
   vulnerabilities.
2. **Reading the code** — routes with no sign-in check, record-by-id routes with
   no ownership check, missing role checks, extra or secret fields in responses,
   headers, cross-origin sharing, cookies, error handling, exposed docs and debug
   routes.
3. **Known vulnerabilities in dependencies** — library versions checked against
   published CVEs.
4. **The OWASP Web Security Testing Guide** — walked item by item.
5. **Confirmation by hand** — every candidate from sources 1–4 is tested
   directly and marked confirmed, real-but-not-reachable, or false (dropped, with
   the reason).

---

## Safety

Read [`SECURITY.md`](SECURITY.md) before running. Only test systems you own or
are explicitly authorized to test. The demo target exists precisely so this can
be run safely and legally.

---

## Why this repository exists

It is a focused demonstration of one hard-to-automate security technique:
comparing authorization decisions across callers to surface broken access
control. The engine is intentionally tiny and dependency-free so the whole idea
can be read in a single file — [`src/probe.js`](src/probe.js).
