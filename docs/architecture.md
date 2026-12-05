# How it works

Broken access control is the hardest vulnerability class for a scanner to find,
because nothing about a single request looks wrong. `PUT /api/Products/1` is a
perfectly valid request. It is only a vulnerability when the *wrong caller* is
allowed to make it. Finding it means comparing what different callers are
allowed to do — not inspecting any one request in isolation.

`accesscheck` does exactly that comparison.

## The model

A **manifest** declares two things:

1. **Principals** — the identities you can act as: an anonymous caller (no
   token), and one or more logged-in users, each with its own auth header.
2. **Checks** — a request plus the one principal that is *supposed* to be
   allowed to make it (`owner`).

## The run

For each check, the engine replays the request as **every principal except the
owner**. Each replay has an expected outcome — refusal. The access-control rule
is only correct if every one of those replays is denied.

- A non-owner logged-in user who still succeeds → **broken access control**
  (horizontal/IDOR or privilege escalation).
- An anonymous caller who succeeds → **missing authentication** (the endpoint
  forgot to require a token at all); reported as critical.

The owner's own request is sent only as a reachability sanity check.

## Read-safe by default

Mutating methods (PUT/PATCH/POST/DELETE) actually change state, so they are
**skipped unless `--allow-writes` is passed**. Read-only probing (GET) is safe
to run against a live app; write probing is for a disposable copy. This mirrors
the two testing postures security teams use: a passive, read-only pass that is
safe anywhere, and an active pass that proves what the passive pass can only
suspect.

## Output

A ranked list (worst first) and a machine-readable `--json` report. The process
exits non-zero when any hole is proven, so it can fail a CI pipeline.

## Scope and honesty

This repository is a compact, standalone demonstration of the access-control
testing technique. It is deliberately small: a few dozen lines of probe logic
with no dependencies. The screenshots under [`screenshots/`](../screenshots)
show the same technique inside a larger platform I built, running against OWASP
Juice Shop; the two agree on the same holes (`PUT /api/Products/1` and
`PUT /api/Hints/1` reachable with no token).
