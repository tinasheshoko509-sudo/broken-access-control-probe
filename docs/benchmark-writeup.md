# How this was benchmarked, and what it still misses

A catch-rate only means something if three things are true: the list of holes was
written before any tool ran, nothing on the list came from a tool's output, and
every hole was confirmed by hand. This note explains how that was done for the
access-control testing, and — just as importantly — where the technique still
falls short.

## 1. Building the answer sheet

For each public app I wrote a frozen list of the real access-control holes
*before* scanning. The sheets are in [`../benchmarks/`](../benchmarks). Each hole
was found from five sources, in the same order every time:

1. **The author's published list** — Juice Shop's challenge file, VAmPI's and
   NodeGoat's documented holes.
2. **Reading the code** — routes with no sign-in check, records fetched by id
   with no ownership check, missing role checks, extra fields in responses.
3. **Known library flaws** — the dependency list checked against published CVEs.
4. **The OWASP Web Security Testing Guide** — walked item by item.
5. **Confirmation by hand** — every candidate tested with a direct request and
   marked confirmed, real-but-not-reachable, or false (dropped, with a reason).

The sheet also lists things a tool **must stay quiet on**, so false alarms are
caught, not just misses.

## 2. The result

On the public apps the technique caught **12 / 15 (80%)** real access-control
holes versus OWASP ZAP's **4 / 15 (27%)** — every hole ZAP found was also found
here, with zero false alarms. A separate active, UI-driven pass against NodeGoat
confirmed **6 / 7 (86%)** versus ZAP's **0 / 7**. Full tables:
[`../benchmarks/RESULTS.md`](../benchmarks/RESULTS.md).

## 3. Why it beats a generic scanner here

A scanner like ZAP fires known attack payloads and watches for error signatures.
Broken access control has no error signature: `PUT /api/Products/1` returning
`200` is a perfectly normal response — it is only a hole because the *wrong
caller* was allowed. The only way to see it is to replay the same request as a
caller who should be refused and notice that the server said yes. That is exactly
what this technique does and what a payload-based scanner cannot.

## 4. What it misses (stated honestly)

- **It needs the resource map.** You must declare the endpoints, the principals
  and who owns what. It does not discover routes on its own — the full platform
  crawls and infers these; this standalone version expects a manifest.
- **Semantic ownership.** It proves "a non-owner was allowed", but deciding which
  principal *should* own a resource is human knowledge encoded in the manifest.
- **Multi-step flows.** Holes that only appear after a sequence of state changes
  (add to basket → checkout → re-read) are not modelled by single-request replay.
- **Rate-limit and timing holes** are out of scope — this is an authorization
  oracle, not a fuzzer.

These limits are the honest edge of the technique: it is deliberately a sharp
tool for one hard class, not a general scanner.
