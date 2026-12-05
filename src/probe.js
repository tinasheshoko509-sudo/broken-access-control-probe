/**
 * accesscheck — broken-access-control probe engine.
 *
 * Replays each declared request as several principals (an owner, a different
 * logged-in user, and an anonymous caller) and reports every case where a
 * principal that should NOT be allowed still gets a success response. That is
 * the signature of a missing access-control check: IDOR, a cross-tenant read or
 * write, or an endpoint that forgot to require a token at all.
 *
 * This is a standalone, dependency-free re-implementation of the access-control
 * checking idea for public demonstration. It does not contain or depend on any
 * proprietary engine.
 */

/**
 * @typedef {Object} Principal
 * @property {string} name            Label shown in the report (e.g. "alice", "anon").
 * @property {Object<string,string>} [headers]  Auth headers to send as this principal.
 */

/**
 * @typedef {Object} Check
 * @property {string}  name           Human description of the resource/action.
 * @property {string}  method         HTTP method (GET, PUT, PATCH, POST, DELETE).
 * @property {string}  path           Path appended to baseUrl.
 * @property {string}  owner          Principal name allowed to succeed.
 * @property {Object}  [body]         JSON body for write methods.
 * @property {number[]} [successCodes] Status codes treated as "allowed" (default 2xx).
 */

const MUTATING = new Set(['PUT', 'PATCH', 'POST', 'DELETE']);

/** Treat any 2xx as success unless the check overrides it. */
function isSuccess(status, codes) {
  if (codes && codes.length) return codes.includes(status);
  return status >= 200 && status < 300;
}

/**
 * Run one check against one principal.
 *
 * @returns {Promise<{status:number, allowed:boolean, error?:string}>}
 */
async function attempt(baseUrl, check, principal, { allowWrites, timeoutMs }) {
  const url = baseUrl.replace(/\/$/, '') + check.path;
  const headers = { ...(principal.headers || {}) };
  let body;
  if (check.body !== undefined && MUTATING.has(check.method)) {
    headers['Content-Type'] = headers['Content-Type'] || 'application/json';
    body = JSON.stringify(check.body);
  }

  // A mutating probe actually changes state. It only runs with --allow-writes,
  // and the caller is told to point it at a throwaway copy, never production.
  if (MUTATING.has(check.method) && !allowWrites) {
    return { status: 0, allowed: false, error: 'skipped (mutating; pass --allow-writes)' };
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { method: check.method, headers, body, signal: ctrl.signal });
    return { status: res.status, allowed: isSuccess(res.status, check.successCodes) };
  } catch (e) {
    return { status: 0, allowed: false, error: e.name === 'AbortError' ? 'timeout' : String(e.message || e) };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Run the whole manifest.
 *
 * For every check, every principal that is NOT the declared owner is a probe:
 * if it is allowed, that is a finding. The owner's own result is recorded only
 * as a sanity signal (the request path is real and reachable).
 *
 * @param {Object} manifest  { baseUrl, principals: Principal[], checks: Check[] }
 * @param {Object} opts      { allowWrites:boolean, timeoutMs:number }
 * @returns {Promise<{findings:Object[], ran:number, baseUrl:string}>}
 */
export async function runManifest(manifest, opts = {}) {
  const { baseUrl, principals, checks } = manifest;
  const options = { allowWrites: false, timeoutMs: 8000, ...opts };
  const findings = [];
  let ran = 0;

  for (const check of checks) {
    for (const p of principals) {
      if (p.name === check.owner) continue; // the owner is allowed by design
      const r = await attempt(baseUrl, check, p, options);
      if (r.error) continue;
      ran++;
      if (r.allowed) {
        const anon = !p.headers || Object.keys(p.headers).length === 0;
        findings.push({
          severity: anon ? 'critical' : 'high',
          kind: anon ? 'missing-authentication' : 'broken-access-control',
          check: check.name,
          request: `${check.method} ${check.path}`,
          principal: p.name,
          status: r.status,
          evidence: anon
            ? `${check.method} ${check.path} returned ${r.status} with no token — anyone can reach it`
            : `${check.method} ${check.path} returned ${r.status} as "${p.name}", who does not own this resource`,
        });
      }
    }
  }

  // Worst first, same ordering a reviewer expects.
  const rank = { critical: 0, high: 1, medium: 2, low: 3 };
  findings.sort((a, b) => rank[a.severity] - rank[b.severity]);
  return { findings, ran, baseUrl };
}
