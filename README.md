# accesscheck — a broken-access-control probe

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

The process exits non-zero when any hole is proven, so it can gate a CI pipeline.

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
targets (Juice Shop, NodeGoat), using independently hand-written answer sheets of
the real holes in each app as ground truth. Detailed figures are kept out of this
public repository.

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
