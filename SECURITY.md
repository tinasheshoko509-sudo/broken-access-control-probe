# Security & authorized use

`accesscheck` sends real HTTP requests to whatever target you point it at. With
`--allow-writes` it sends state-changing requests (PUT/PATCH/POST/DELETE).

**Only run it against systems you own or are explicitly authorized to test.**
Unauthorized access-control testing against systems you do not own may be
illegal. The demo manifest targets [OWASP Juice Shop](https://github.com/juice-shop/juice-shop),
an intentionally vulnerable application built for this purpose — run it locally.

Guidance:

- Run write-mode probes against a disposable copy, never production.
- Do not exfiltrate real data to prove a finding — the tool records only the
  status code and the request that was replayed.
- Treat any report this tool produces as sensitive and store it accordingly.

## Reporting a vulnerability in this tool

If you find a security issue in `accesscheck` itself, please open an issue
describing the problem without including sensitive details, and I will follow up.
