#!/usr/bin/env node
/**
 * accesscheck CLI — run a broken-access-control probe from a manifest.
 *
 * Usage:
 *   node src/cli.js <manifest.json> [--allow-writes] [--json] [--timeout 8000]
 *
 * Reads a JSON manifest of principals and checks, replays each check as every
 * non-owner principal, and prints the access-control holes it proves. Exit code
 * is 1 when any finding is reported, so it can gate CI.
 */
import { readFile } from 'node:fs/promises';
import { runManifest } from './probe.js';

function parseArgs(argv) {
  const args = { manifest: null, allowWrites: false, json: false, timeoutMs: 8000 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--allow-writes') args.allowWrites = true;
    else if (a === '--json') args.json = true;
    else if (a === '--timeout') args.timeoutMs = Number(argv[++i]) || 8000;
    else if (!a.startsWith('--')) args.manifest = a;
  }
  return args;
}

const COLORS = { critical: '\x1b[31m', high: '\x1b[33m', reset: '\x1b[0m', dim: '\x1b[2m' };

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.manifest) {
    console.error('usage: node src/cli.js <manifest.json> [--allow-writes] [--json] [--timeout ms]');
    process.exit(2);
  }

  const manifest = JSON.parse(await readFile(args.manifest, 'utf8'));
  const result = await runManifest(manifest, { allowWrites: args.allowWrites, timeoutMs: args.timeoutMs });

  if (args.json) {
    console.log(JSON.stringify(result, null, 2));
    process.exit(result.findings.length ? 1 : 0);
  }

  console.log(`\naccesscheck — ${result.baseUrl}`);
  console.log(`${result.ran} unauthorized attempts replayed, ${result.findings.length} access-control hole(s) proven\n`);

  if (!result.findings.length) {
    console.log('  No holes proven. Every probed request was correctly refused.\n');
  }
  for (const f of result.findings) {
    const c = COLORS[f.severity] || '';
    console.log(`  ${c}${f.severity.toUpperCase()}${COLORS.reset}  ${f.request}`);
    console.log(`         ${f.check}`);
    console.log(`         ${COLORS.dim}${f.evidence}${COLORS.reset}\n`);
  }
  process.exit(result.findings.length ? 1 : 0);
}

main().catch((e) => {
  console.error('error:', e.message);
  process.exit(2);
});
