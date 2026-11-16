#!/usr/bin/env node
// Assembles the GitHub Pages demo in _site/ from site/ and data/.
// The data is validated with the same schema and editorial checks as
// scripts/build.mjs first, so an invalid macros.json never gets published.
// Node 22 built-ins only. Run: node scripts/build-site.mjs
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, build, loadJson } from './build.mjs';
import { monthLabel, sourcePages } from '../site/builder.js';

const { errors } = build();
if (errors.length) {
  for (const e of errors) console.error(`error  ${e}`);
  console.error(`${errors.length} problem(s) in data/macros.json, site not built`);
  process.exit(1);
}

const out = join(ROOT, '_site');
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'data'), { recursive: true });
cpSync(join(ROOT, 'site'), out, { recursive: true });
for (const file of ['macros.json', 'macros.schema.json']) {
  cpSync(join(ROOT, 'data', file), join(out, 'data', file));
}

const data = loadJson(join(ROOT, 'data', 'macros.json'));

// The facts in the page header. Every {{NAME}} in site/index.html must get a
// value from the data, or the site is not built.
const all = [...data.tracking_platforms, ...data.offerwall_networks];
const sha = process.env.GITHUB_SHA || '';
if (sha && !/^[0-9a-f]{40}$/.test(sha)) throw new Error(`GITHUB_SHA ${JSON.stringify(sha)} is not a commit hash`);
const fill = {
  TRACKING: data.tracking_platforms.length,
  TRACKERS: data.tracking_platforms.filter((p) => p.kind === 'tracker').length,
  NETWORK_PLATFORMS: data.tracking_platforms.filter((p) => p.kind === 'network platform').length,
  NETWORKS: data.offerwall_networks.length,
  SIGNED: data.offerwall_networks.filter((n) => n.signature).length,
  MACROS: all.reduce((n, x) => n + x.macros.length, 0).toLocaleString('en-US'),
  CONCEPTS: data.concepts.length,
  PAGES: sourcePages(data).size,
  CHECKED: monthLabel(all.map((x) => x.checked).sort().at(-1)),
  BUILT: new Date().toISOString().slice(0, 10),
  NODE: process.version,
  COMMIT: sha ? `<a class="mono" href="https://github.com/moonetix/affiliate-postback-macros/commit/${sha}">${sha.slice(0, 7)}</a>` : 'local build',
};
let html = readFileSync(join(ROOT, 'site', 'index.html'), 'utf8');
for (const [name, value] of Object.entries(fill)) {
  if (value === undefined || value === null || value === '' || Number.isNaN(value) || String(value).includes('undefined')) {
    throw new Error(`site/index.html: no value for {{${name}}}`);
  }
  html = html.replaceAll(`{{${name}}}`, String(value));
}
const left = html.match(/\{\{[A-Z0-9_]+\}\}/g);
if (left) throw new Error(`site/index.html: unknown placeholders ${[...new Set(left)].join(', ')}`);
writeFileSync(join(out, 'index.html'), html);

console.log(`Built _site/ (${data.tracking_platforms.length} tracking platforms, ${data.offerwall_networks.length} offerwall networks, edition ${data.edition})`);
