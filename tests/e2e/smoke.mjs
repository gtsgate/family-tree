#!/usr/bin/env node
// End-to-end smoke test for the Grand Family Tree site (local only — NOT part of `node --test`).
//
//   cd family-tree && node tests/e2e/smoke.mjs [--routes-only | --flows-only] [--shots=<dir>] [--quick]
//
// * Serves this folder with a tiny node:http static server on port 8199 (no python needed).
// * Visits every route in Arabic and English, at 360×740 and 1280×800, light and dark; fails on any console error,
//   page error, failed request (Google Fonts are stubbed so the test works offline), missing i18n string,
//   or horizontal overflow at 360px. Saves a screenshot of every route/viewport.
// * Checks the string registry: every key in both languages; no Arabic string starts with a masculine imperative.
// * Runs the main flows end to end: wizard → draft → WhatsApp code that applies in FINAL mode; person-page dialogs;
//   send via "copy code" → #/me → simulated approval (new family.json + changelog + applied ledger) → toast;
//   admin paste → preview → approve-issue URL; home family trees (options, whose chip answers before the trees do; popover,
//   in sight for a name at the window's foot; keyboard; viewer, opened whole or at the tree's foot and placed again when the
//   screen turns; no overlaps; the page narrowed to a phone's width and back; every tree on paper; the ring of «من أنت؟»,
//   somebody pending; the generations key, the ground behind each set of brothers in their generation's colour, a father and
//   his son in different ones; families without a crown named in the «عائلات أخرى» line instead of drawn; «شجرة السادة آل
//   البيت» drawn by the same engine — every man of its line a name, nested forks (الحسن's trunk and الحسين's, which forks
//   again: three trunks with crowns), the blue علي|فاطمة box topping the base with every option, the
//   Imams' numbers, no link cards, its wood checked like the others', a name's popover on a phone tap, the viewer);
//   owner mode (api.github.com routed to tests/fake-github-api.mjs): sign in, a child added from the person page is
//   committed at once and shown without a proposal, "Apply now" on a preview; signed out → the proposal flow again;
//   home-page settings (the «تخصيص الصفحة الرئيسية» panel: drag آل محمود first, hide آل عيد → one commit of
//   config.json only, the page follows at once without scrolling; the lines naming a hidden family go with it; a
//   visitor loading that config sees the same; «إلغاء» discards; the #/admin "Home page" card opens the same panel;
//   «شجرة السادة آل البيت» hidden and shown again from the panel: home.hiddenTrees "ahl-al-bayt", its place "tree:…")
//   and «إخفاء الكنية» from the edit form.
//   Batch add: several relatives in one commit, the lineage «+»; a father picked from the tree placed with his only wife
//   (several wives: «من هي الأم؟» must be answered); a new father trimming the rest of the full name kept in the
//   family-name field («يُحذف «حسن» من اسم العائلة فيصير …، ويبقى الاسم: …», dialog and wizard); the duplicate check reading the «+» and asking
//   «هل هي إحداهن؟» / «هل هو أحد هؤلاء؟»; a family name taking the tree's English spelling; «ابنة واحدة».
// Needs Playwright with Chromium (`require('playwright')` must resolve, e.g. via NODE_PATH or a global install).
// --flow=<text> runs only the flows whose name contains <text> (with the i18n check and route sweep unless --flows-only).
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { encodeProposal, decodeProposal } from '../../js/core/codec.js';
import { applyProposal, newProposal, proposalHash } from '../../js/core/ops.js';
import { normalizeData, serializeData, validateData } from '../../js/core/schema.js';
import { buildGraph } from '../../js/core/graph.js';
import { findRelationship } from '../../js/core/kinship.js';
import { describeProposal } from '../../js/core/describe.js';
import { lineageName, displayName, autoKunya, personName, setFamilyTitleOverrides, familyName } from '../../js/core/names.js';
import { transliterate } from '../../js/core/translit.js';
import { createFakeGitHub, FAKE_TOKEN } from '../fake-github-api.mjs';
import { familyTrees, familyBridges, hasCrown, homeSpecials, absorbInto } from '../../js/views/home-tree.js';

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  console.error('Playwright is not installed. Install it (npm i -g playwright && npx playwright install chromium) or set NODE_PATH.');
  process.exit(2);
}

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const FIXTURES = path.join(SITE, 'tests', 'fixtures'); // the frozen family data the tests check (see tests/fixtures/README.md)
const PORT = Number(process.env.GFT_E2E_PORT || 8199);
const ARGS = process.argv.slice(2);
const argVal = (name) => (ARGS.find((a) => a.startsWith(`--${name}=`)) || '').split('=').slice(1).join('=');
const SHOTS = path.resolve(argVal('shots') || process.env.GFT_E2E_SHOTS || path.join(os.tmpdir(), 'gft-e2e'));
const ROUTES_ONLY = ARGS.includes('--routes-only');
const FLOWS_ONLY = ARGS.includes('--flows-only');
const QUICK = ARGS.includes('--quick'); // light theme only for the route sweep
const ONLY_FLOW = argVal('flow');
fs.mkdirSync(SHOTS, { recursive: true });

// ---------------------------------------------------------------------------------------------------------------
// Static server (root can be switched to a temp copy of the site for the approval simulation; same origin keeps
// localStorage).
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json',
};
const server = { root: SITE };
const httpServer = http.createServer((req, res) => {
  try {
    const url = new URL(req.url, `http://localhost:${PORT}`);
    let rel = decodeURIComponent(url.pathname);
    if (rel.endsWith('/')) rel += 'index.html';
    // (the family data the tests check is the frozen copy in tests/fixtures: the keeper's own edits to data/ never break them)
    const fixture = /^\/data\/(family|changelog|applied)\.json$/.test(rel) ? path.join(FIXTURES, rel.slice('/data/'.length)) : null;
    const file = server.root === SITE && fixture && fs.existsSync(fixture) ? fixture : path.resolve(server.root, `.${rel}`);
    if ((!file.startsWith(server.root) && file !== fixture) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      res.writeHead(404, { 'content-type': 'text/plain' });
      res.end('not found');
      return;
    }
    res.writeHead(200, { 'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
    fs.createReadStream(file).pipe(res);
  } catch (e) {
    res.writeHead(500);
    res.end(String(e));
  }
});
const BASE = `http://localhost:${PORT}/`;

// ---------------------------------------------------------------------------------------------------------------
// Test data
const FAMILY = JSON.parse(fs.readFileSync(path.join(FIXTURES, 'family.json'), 'utf8'));
const DATA = normalizeData(FAMILY);
setFamilyTitleOverrides(JSON.parse(fs.readFileSync(path.join(SITE, 'config.json'), 'utf8')).familyTitles);
const G = buildGraph(DATA);
const ROOT = DATA.meta.rootPersonId;
const people = G.people();
const childOfSomeone = (p) => !!G.birthUnion(p.id);
const UNKNOWN_NAME = people.find((p) => p.nameStatus !== 'known')?.id;
const LIVING = people.find((p) => !p.deceased && childOfSomeone(p) && G.children(p.id).length > 0)?.id;
const MARRIED_IN_WIFE = people.find((p) => p.gender === 'f' && !childOfSomeone(p) && G.spouses(p.id).length && G.children(p.id).length)?.id;
const DEEP = people.map((p) => [p.id, G.ancestors(p.id).size]).sort((a, b) => b[1] - a[1])[0]?.[0];
const LEAF = people.find((p) => !p.deceased && childOfSomeone(p) && !G.children(p.id).length && G.father(p.id))?.id;
for (const [k, v] of Object.entries({ ROOT, UNKNOWN_NAME, LIVING, MARRIED_IN_WIFE, DEEP, LEAF })) {
  if (!v) throw new Error(`could not pick a test person for ${k}`);
}

async function sampleCode() {
  const p = newProposal();
  p.submitter = { name: 'Smoke test', relation: 'cousin', personId: '' };
  p.ops = [
    { op: 'add-person', ref: 'new1', person: { name: { ar: 'يوسف' }, gender: 'm', birth: { date: '2015' } }, link: { as: 'child', of: LIVING, with: null }, unionRef: 'newu2' },
    { op: 'mark', id: ROOT, mark: 'verified' },
  ];
  return { code: await encodeProposal(p), proposal: p };
}

// ---------------------------------------------------------------------------------------------------------------
// Failure bookkeeping
const failures = [];
let checks = 0;
function fail(where, msg) {
  failures.push(`${where}: ${msg}`);
  console.log(`  ✗ ${where}: ${msg}`);
}
function check(cond, where, msg) {
  checks++;
  if (!cond) fail(where, msg);
  return !!cond;
}

const IGNORED_HOSTS = /(^|\.)(fonts\.googleapis\.com|fonts\.gstatic\.com)$/;

/** New context with language/theme preset, external calls stubbed, and error collectors attached. */
async function newContext(browser, { lang = 'ar', theme = 'light', width = 360, height = 740, storage = null } = {}) {
  const context = await browser.newContext({
    viewport: { width, height }, deviceScaleFactor: 1, colorScheme: theme, locale: lang === 'ar' ? 'ar-SA' : 'en-GB',
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  await context.addInitScript(({ lang, theme, storage }) => {
    try {
      if (!sessionStorage.getItem('gft.e2e.init')) {
        sessionStorage.setItem('gft.e2e.init', '1');
        if (storage) for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v);
      }
      localStorage.setItem('gft.lang', lang);
      localStorage.setItem('gft.theme', theme);
    } catch { /* ignore */ }
  }, { lang, theme, storage });
  // Fonts: stub (works offline, deterministic). GitHub REST: no network in tests.
  await context.route((url) => IGNORED_HOSTS.test(url.hostname), (route) => route.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await context.route((url) => url.hostname === 'api.github.com', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  return context;
}

/** Attach collectors; returns an array that receives problem strings. */
function watch(page) {
  const problems = [];
  page.on('console', (msg) => {
    const text = msg.text();
    if (msg.type() === 'error') problems.push(`console error: ${text}`);
    else if (msg.type() === 'warning' && /\[i18n\] missing/.test(text)) problems.push(`i18n: ${text}`);
  });
  page.on('pageerror', (err) => problems.push(`page error: ${err.message}`));
  page.on('requestfailed', (req) => {
    const u = new URL(req.url());
    if (IGNORED_HOSTS.test(u.hostname)) return;
    problems.push(`request failed: ${req.url()} (${req.failure()?.errorText})`);
  });
  page.on('response', (res) => {
    if (res.status() >= 400) problems.push(`HTTP ${res.status()}: ${res.url()}`);
  });
  page.on('dialog', (d) => d.dismiss().catch(() => {}));
  return problems;
}

let navSeq = 0;
/** Full page load of a hash route (cache-busting query forces a real reload, so init scripts run). */
async function load(page, hash) {
  await page.goto(`${BASE}?v=${++navSeq}${hash}`, { waitUntil: 'load' });
  await page.waitForSelector('#app section.view, #app .error-state, #app .empty-state', { timeout: 15000 });
  await settle(page);
}
async function settle(page, ms = 150) {
  try { await page.waitForLoadState('networkidle', { timeout: 5000 }); } catch { /* keep going */ }
  await page.waitForTimeout(ms);
}
/** In-app navigation by hash (no reload). */
async function go(page, hash) {
  await page.evaluate((hsh) => { location.hash = hsh; }, hash);
  await page.waitForFunction((hsh) => location.hash === hsh, hash);
  await settle(page);
}

async function overflowAt(page) {
  return page.evaluate(() => {
    const se = document.scrollingElement;
    if (se.scrollWidth <= innerWidth + 1) return null;
    // Find the widest offenders to make the report useful.
    const out = [];
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect();
      if (r.width && (r.right > innerWidth + 1 || r.left < -1)) {
        const cs = getComputedStyle(el);
        if (cs.position === 'fixed') continue;
        out.push(`${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}.${[...el.classList].join('.')} [${Math.round(r.left)}..${Math.round(r.right)}]`);
      }
      if (out.length > 6) break;
    }
    return `scrollWidth ${se.scrollWidth} > ${innerWidth}: ${out.join(' | ')}`;
  });
}

// ---------------------------------------------------------------------------------------------------------------
// 1. Route sweep
async function routeSweep(browser) {
  const { code } = await sampleCode();
  const routes = [
    ['home', '#/'],
    ['tree', '#/tree'],
    ['tree-chart', `#/tree/${ROOT}?view=chart`],
    ['tree-list', `#/tree/${ROOT}?view=list`],
    ['tree-up', `#/tree/${DEEP}?dir=up`],
    ['p-root', `#/p/${ROOT}`],
    ['p-unknown', `#/p/${UNKNOWN_NAME}`],
    ['p-living', `#/p/${LIVING}`],
    ['p-wife', `#/p/${MARRIED_IN_WIFE}`],
    ['search-ar', `#/search?q=${encodeURIComponent('محمد')}`],
    ['search-en', '#/search?q=Muhammad'],
    ['add-family', '#/add-family'],
    ['draft', '#/draft'],
    ['me', '#/me'],
    ['relationship', `#/relationship/${LEAF}/${MARRIED_IN_WIFE}`],
    ['changes', '#/changes'],
    ['about', '#/about'],
    ['admin', '#/admin'],
    ['preview', `#/preview?code=${encodeURIComponent(code)}`],
  ];
  const combos = [];
  for (const lang of ['ar', 'en']) {
    for (const [width, height] of [[360, 740], [1280, 800]]) {
      for (const theme of QUICK ? ['light'] : ['light', 'dark']) combos.push({ lang, width, height, theme });
    }
    // Largest text size (A++) on a phone: the most likely place for overflow.
    combos.push({ lang, width: 360, height: 740, theme: 'light', textSize: 'xl' });
  }
  for (const combo of combos) {
    const tag = `${combo.lang}-${combo.width}-${combo.theme}${combo.textSize ? `-${combo.textSize}` : ''}`;
    console.log(`• routes ${tag}`);
    const storage = { 'gft.me': JSON.stringify(LEAF), ...(combo.textSize ? { 'gft.textSize': combo.textSize } : {}) };
    const context = await newContext(browser, { ...combo, storage });
    const page = await context.newPage();
    const problems = watch(page);
    for (const [name, hash] of routes) {
      problems.length = 0;
      const where = `${tag} ${name}`;
      try {
        await load(page, hash);
      } catch (e) {
        fail(where, `did not render: ${e.message.split('\n')[0]}`);
        continue;
      }
      const state = await page.evaluate(() => ({
        error: !!document.querySelector('#app .error-state'),
        notFound: !!document.querySelector('#app h1') && /not found|غير موجود/i.test(document.querySelector('#app h1')?.textContent || ''),
        lang: document.documentElement.lang,
        dir: document.documentElement.dir,
        theme: document.documentElement.dataset.theme,
        me: globalThis.__gft?.me || null,
        title: document.title,
        textLen: (document.querySelector('#app')?.innerText || '').trim().length,
        rawKeys: [...(document.querySelector('#app')?.innerText || '').matchAll(/\b[a-z]+\.[a-zA-Z]+(?:\.[a-zA-Z0-9]+)+\b/g)].map((m) => m[0]).filter((s) => !/^(gtsgate|github|wa|api)\./.test(s) && !/\.(com|io|me|json|js|html|jpg|png)$/.test(s)),
      }));
      check(!state.error, where, 'error state rendered');
      check(!state.notFound, where, 'not-found rendered');
      check(state.lang === combo.lang && state.dir === (combo.lang === 'ar' ? 'rtl' : 'ltr'), where, `html lang/dir is ${state.lang}/${state.dir}`);
      check(state.theme === combo.theme, where, `theme is ${state.theme}`);
      check(state.me === LEAF, where, `"me" is ${state.me}, expected ${LEAF}`);
      check(state.textLen > 20, where, 'page looks empty');
      check(!state.rawKeys.length, where, `raw i18n keys visible: ${state.rawKeys.slice(0, 5).join(', ')}`);
      if (combo.width === 360) {
        const over = await overflowAt(page);
        check(!over, where, `horizontal overflow — ${over}`);
      }
      for (const p of problems) fail(where, p);
      await page.screenshot({ path: path.join(SHOTS, `route-${tag}-${name}.png`), fullPage: combo.width === 360 });
    }
    await context.close();
  }
}

// ---------------------------------------------------------------------------------------------------------------
// 2. i18n registry
const IMPERATIVES = ['أضف', 'اختر', 'أرسل', 'اكتب', 'ابحث', 'اضغط', 'تعرّف', 'تعرف', 'ادخل', 'أدخل'];
async function i18nCheck(browser) {
  console.log('• i18n registry');
  const context = await newContext(browser, { lang: 'ar' });
  const page = await context.newPage();
  const problems = watch(page);
  await load(page, '#/about');
  const result = await page.evaluate(async () => {
    const mods = ['home', 'tree', 'person', 'search', 'wizard', 'draft', 'me', 'relationship', 'changes', 'about', 'admin', 'preview']
      .map((m) => `./js/views/${m}.js`).concat(['./js/forms/dialogs.js', './js/forms/person-form.js', './js/forms/picker.js', './js/ui.js', './js/submit.js', './js/owner-ui.js', './js/app.js']);
    for (const m of mods) await import(new URL(m, location.href).href);
    const i18n = await import(new URL('./js/i18n.js', location.href).href);
    const d = i18n.dictionaries();
    const vars = new Proxy({}, { get: (_, k) => (k === 'n' || k === 'count' || k === 'total' ? 3 : typeof k === 'string' ? 'X' : undefined), has: () => true });
    const sample = (v) => {
      if (typeof v !== 'function') return String(v);
      const outs = [];
      for (const n of [0, 1, 2, 3, 11]) {
        try { outs.push(String(v(new Proxy({}, { get: (_, k) => (k === 'n' || k === 'count' || k === 'total' ? n : typeof k === 'string' ? 'X' : undefined), has: () => true })))); } catch { /* ignore */ }
      }
      try { outs.push(String(v(vars))); } catch { /* ignore */ }
      return outs.join('\n');
    };
    const arKeys = Object.keys(d.ar);
    const enKeys = Object.keys(d.en);
    return {
      total: new Set([...arKeys, ...enKeys]).size,
      missingAr: enKeys.filter((k) => !(k in d.ar)),
      missingEn: arKeys.filter((k) => !(k in d.en)),
      emptyAr: arKeys.filter((k) => typeof d.ar[k] === 'string' && !d.ar[k].trim()),
      emptyEn: enKeys.filter((k) => typeof d.en[k] === 'string' && !d.en[k].trim()),
      ar: Object.fromEntries(arKeys.map((k) => [k, sample(d.ar[k])])),
    };
  });
  console.log(`  ${result.total} keys`);
  check(result.total > 300, 'i18n', `only ${result.total} keys registered`);
  check(!result.missingAr.length, 'i18n', `missing Arabic: ${result.missingAr.join(', ')}`);
  check(!result.missingEn.length, 'i18n', `missing English: ${result.missingEn.join(', ')}`);
  check(!result.emptyAr.length && !result.emptyEn.length, 'i18n', `empty strings: ${[...result.emptyAr, ...result.emptyEn].join(', ')}`);
  const bad = [];
  for (const [k, v] of Object.entries(result.ar)) {
    for (const line of v.split('\n')) {
      const first = line.trim().replace(/^[\s«"“(\[•·\-–—:!؟?.،]+/, '').split(/[\s،,.:!؟?»”)]+/)[0] || '';
      // Drop tatweel and harakat except shadda (تعرّف) and damma: "أُرسل" (passive, "was sent") is fine; "أرسل"/"أَرسِل" is not.
      const plain = first.replace(/\u0640/g, '').replace(/[\u064B-\u0652]/g, (m) => (m === '\u0651' || m === '\u064F' ? m : ''));
      if (IMPERATIVES.includes(plain) || IMPERATIVES.includes(plain.replace(/\u0651/g, ''))) bad.push(`${k}: ${line.slice(0, 40)}`);
    }
  }
  check(!bad.length, 'i18n', `Arabic strings starting with a masculine imperative: ${[...new Set(bad)].join(' | ')}`);
  for (const p of problems) fail('i18n', p);
  await context.close();
}

// ---------------------------------------------------------------------------------------------------------------
// 3. Flows
const FLOWS = [];
const flow = (name, fn) => FLOWS.push([name, fn]);

// A father in the tree with exactly one wife and children (wizard "I'm not listed" path), and a father whose
// children have no listed mother (person-page dialogs). The dialogs flow marks DLG_PERSON's father as deceased, so
// that father must still be living in the data (the keeper marks whole generations «في ذمة الله»).
const WIZ_FATHER = people.find((p) => p.gender === 'm' && G.spouses(p.id).length === 1 && G.children(p.id).length >= 2 && G.father(p.id))?.id;
const DLG_PERSON = people.find((p) => p.gender === 'm' && p.id !== WIZ_FATHER && G.children(p.id).length >= 3 && G.father(p.id) && !p.deceased
  && !G.father(p.id).deceased)?.id;
if (!WIZ_FATHER || !DLG_PERSON) throw new Error('could not pick flow test people');

const draftOps = (page) => page.evaluate(() => globalThis.__gft.draft.ops.map((o) => JSON.parse(JSON.stringify(o))));
const modalOpen = async (page) => { await page.waitForSelector('dialog.modal[open]', { timeout: 5000 }); await page.waitForTimeout(250); }; // let the sheet animation finish
const modalClosed = (page) => page.waitForFunction(() => !document.querySelector('dialog.modal[open]'), null, { timeout: 5000 });
async function shot(page, name) {
  await page.screenshot({ path: path.join(SHOTS, `flow-${name}.png`), fullPage: false });
}
function problemsOf(where, problems) { for (const p of problems) fail(where, p); problems.length = 0; }

/** Decode every GFT code inside a wa.me / GitHub URL and return the proposal. */
async function proposalFromUrl(href) {
  const u = new URL(href);
  const text = [...u.searchParams.values()].join('\n');
  return decodeProposal(text);
}

flow('wizard → draft → WhatsApp code applies in final mode (ar, 360px)', async (browser) => {
  const W = 'wizard';
  const context = await newContext(browser, { lang: 'ar', width: 360, height: 740 });
  const page = await context.newPage();
  const problems = watch(page);
  await load(page, '#/add-family');
  await page.locator('.wiz-tile').nth(1).click(); // "I am not listed yet"
  await page.fill('.picker-input', lineageName(G, WIZ_FATHER, 'ar'));
  await page.waitForSelector('.picker-option');
  await page.locator('.picker-option').first().click();
  await page.waitForSelector('.wiz-other-parent .chip');
  await page.locator('.wiz-other-parent .chip').first().click(); // his wife = my mother
  const self = page.locator('.wiz-step-who .wiz-row').first();
  await self.locator('.wiz-ar').fill('سلمان');
  check(/salman/i.test(await self.locator('.wiz-en').inputValue()), W, 'English name is not filled in automatically');
  await self.locator('.wiz-gender button[data-v="m"]').click();
  await self.locator('.wiz-year').fill('١٩٩٠'); // Arabic-Indic digits are accepted
  await shot(page, 'wizard-1-self');
  await page.locator('.wiz-step-who .wiz-next').click();
  await page.waitForSelector('.wiz-step-spouses');
  check((await draftOps(page)).length === 1, W, 'self was not added to the draft');
  const wife = page.locator('.wiz-step-spouses .wiz-row').last();
  await wife.locator('.wiz-ar').fill('نورة');
  if (await wife.locator('.wiz-gender button[data-v="f"]').count()) await wife.locator('.wiz-gender button[data-v="f"]').click();
  await page.locator('.wiz-step-spouses .wiz-next').click();
  await page.waitForSelector('.wiz-step-children');
  const kids = [['ريم', 'f', '2015'], ['فيصل', 'm', '2017'], ['لمى', 'f', '2020']];
  for (let i = 0; i < kids.length; i++) {
    const union = page.locator('.wiz-union').first();
    if (i > 0) { await union.locator('.wiz-another').click(); await page.waitForTimeout(150); }
    const row = page.locator('.wiz-union').first().locator('.wiz-row').last();
    await row.locator('.wiz-ar').fill(kids[i][0]);
    await row.locator(`.wiz-gender button[data-v="${kids[i][1]}"]`).click();
    await row.locator('.wiz-year').fill(kids[i][2]);
  }
  await shot(page, 'wizard-2-children');
  await page.locator('.wiz-step-children .wiz-footer .wiz-next').click();
  await page.waitForSelector('.wiz-step-parents'); // optional step: parents & siblings
  await page.locator('.wiz-step-parents .wiz-skip').click();
  await page.waitForSelector('.wiz-step-review');
  const lines = await page.locator('.wiz-review-list li').allInnerTexts();
  check(lines.length === 5, W, `review lists ${lines.length} changes, expected 5`);
  check(lines.some((l) => l.includes('سلمان')) && lines.some((l) => l.includes('لمى')), W, 'review lines do not name the new people');
  check(await page.locator('.wiz-whatsapp').count() === 1, W, 'no "tell the owner on WhatsApp" link');
  await shot(page, 'wizard-3-review');
  await page.locator('.wiz-send').click();
  await page.waitForSelector('.view-draft .draft-changes .draft-ops');
  check((await page.locator('.draft-changes .draft-ops li').count()) === 5, W, 'draft page does not list the 5 changes');
  // Public-data acknowledgement unlocks the send links.
  await page.check('#draft-ack');
  await page.waitForFunction(() => /GFT[01]:/.test(decodeURIComponent(document.querySelector('.draft-wa')?.getAttribute('href') || '')), null, { timeout: 10000 });
  const wa = await page.locator('.draft-wa').getAttribute('href');
  check(/^https:\/\/wa\.me\//.test(wa), W, `WhatsApp href is ${wa.slice(0, 40)}`);
  const ghHref = await page.locator('a.draft-way').first().getAttribute('href');
  check(ghHref && ghHref.includes('template=family-tree-proposal.yml') && /GFT[01]/.test(decodeURIComponent(ghHref)), W, 'GitHub issue link has no template/code');
  await shot(page, 'wizard-4-draft');
  const proposal = await proposalFromUrl(wa);
  check(proposal.ops.length === 5, W, `decoded proposal has ${proposal.ops.length} ops`);
  const r = applyProposal(DATA, proposal, { mode: 'final', now: new Date().toISOString(), issue: 1, actor: 'e2e' });
  check(r.ok, W, `proposal does not apply in final mode: ${JSON.stringify(r.errors).slice(0, 300)}`);
  if (r.ok) {
    check(r.created.people.length === 5, W, `created ${r.created.people.length} people`);
    check(validateData(r.data).ok, W, 'result does not validate');
    const gg = buildGraph(r.data);
    const salman = r.idMap[proposal.ops[0].ref];
    check(gg.father(salman)?.id === WIZ_FATHER, W, 'self is not a child of the chosen father');
    check(gg.children(salman).length === 3, W, 'self does not have 3 children');
    check(gg.person(salman).birth.date === '1990', W, `birth year stored as ${gg.person(salman).birth.date}`);
  }
  problemsOf(W, problems);
  await context.close();
});

/** Open "More options" and pick an item by its label. */
async function moreOption(page, label) {
  await page.click('.person-btn-more');
  await modalOpen(page);
  await page.locator('dialog.modal[open] .sheet-item', { hasText: label }).first().click();
  await page.waitForTimeout(150);
  await modalOpen(page);
}
/** Radios in dialogs are styled labels: click the label that wraps the input. */
async function pickRadio(page, value) {
  await page.locator(`dialog.modal[open] label:has(input[type="radio"][value="${value}"])`).first().click();
  await page.waitForTimeout(200); // highlight transition
  check(await page.locator(`dialog.modal[open] input[type="radio"][value="${value}"]`).first().isChecked(), 'dialogs', `radio ${value} not checked`);
}
const primaryAction = (page) => page.locator('dialog.modal[open] .modal-actions .btn-primary').last();
/**
 * Save an add dialog for a NEW person named `nameAr` and wait until it closes. The keeper keeps adding relatives, so a
 * near relative may already carry the same name: then «Is it one of these?» comes first — it must list someone with
 * that name — and the test answers «No, add a new person», as a relative adding a namesake would.
 */
async function saveNewPerson(page, nameAr, where) {
  await primaryAction(page).click();
  await page.waitForFunction(() => !document.querySelector('dialog.modal[open]') || !!document.querySelector('dialog.modal[open] .dlg-dupes'), null, { timeout: 5000 });
  const dupes = page.locator('dialog.modal[open] .dlg-dupes');
  if (await dupes.count()) {
    check((await dupes.locator('.dlg-dupe').allInnerTexts()).every((x) => x.includes(nameAr)), where, `«Is it one of these?» lists someone not named ${nameAr}`);
    await dupes.locator('.dlg-dupes-no button').click();
  }
  await modalClosed(page);
}

let SENT_STATE = null; // handed from the dialogs flow to the approval flow

flow('person-page dialogs (en, 360px)', async (browser) => {
  const W = 'dialogs';
  const context = await newContext(browser, { lang: 'en', width: 360, height: 740 });
  const page = await context.newPage();
  const problems = watch(page);
  await load(page, `#/p/${DLG_PERSON}`);
  // (1) add a child
  await page.click('.person-btn-add');
  await modalOpen(page);
  await shot(page, 'dialogs-1-sheet');
  await page.click('dialog.modal[open] .dlg-tile-child');
  await page.waitForSelector('dialog.dlg-add-child[open]');
  await page.locator('dialog.modal[open] input.form-input-ar[id$="-name"]').fill('يوسف');
  await pickRadio(page, 'm');
  await page.locator('dialog.modal[open] input.form-year').first().fill('2019');
  await shot(page, 'dialogs-2-add-child');
  await saveNewPerson(page, 'يوسف', W);
  let ops = await draftOps(page);
  check(ops.length === 1 && ops[0].op === 'add-person' && ops[0].link?.as === 'child' && ops[0].link?.of === DLG_PERSON, W, `add child produced ${JSON.stringify(ops).slice(0, 200)}`);
  await settle(page);
  check(await page.locator('.draft-bar:not([hidden])').count() === 1, W, 'sticky "unsent changes" bar is not shown');
  check((await page.locator('#app').innerText()).includes('Yousef'), W, 'new child is not shown on the person page');
  // (2) mark the father as deceased
  const fatherId = G.father(DLG_PERSON).id;
  await load(page, `#/p/${fatherId}`);
  await moreOption(page, 'Mark as');
  await pickRadio(page, 'deceased');
  await page.waitForTimeout(100);
  await shot(page, 'dialogs-3-mark');
  await primaryAction(page).click();
  await modalClosed(page);
  ops = await draftOps(page);
  check(ops.length === 2 && ops[1].op === 'mark' && ops[1].mark === 'deceased' && ops[1].id === fatherId, W, `mark produced ${JSON.stringify(ops[1])}`);
  await settle(page);
  check(/may god have mercy|رحمه الله|rahimahu/i.test(await page.locator('#app').innerText()), W, 'deceased person page has no "may God have mercy" line');
  check(!/[✝†✞]/.test(await page.locator('#app').innerText()), W, 'a cross symbol is shown for the deceased');
  // (3) re-arrange children
  await load(page, `#/p/${DLG_PERSON}`);
  await moreOption(page, 'Re-arrange children');
  await page.locator('dialog.modal[open] .dlg-order-down').first().click();
  await shot(page, 'dialogs-4-reorder');
  await primaryAction(page).click();
  await modalClosed(page);
  ops = await draftOps(page);
  check(ops.length === 3 && ops[2].op === 'reorder-children', W, `reorder produced ${JSON.stringify(ops[2])}`);
  // (4) request removal is blocked for a person with children
  await moreOption(page, 'Request removal');
  const blocked = await page.locator('dialog.modal[open] .notice-danger').count();
  const removeBtn = await page.locator('dialog.modal[open] .modal-actions .btn-danger').count();
  check(blocked === 1 && removeBtn === 0, W, 'removal of a person with children is not blocked');
  await shot(page, 'dialogs-5-remove-blocked');
  await page.click('dialog.modal[open] .modal-close');
  await modalClosed(page);
  check((await draftOps(page)).length === 3, W, 'blocked removal changed the draft');
  // (5) add a FORMER wife (new person) — the union is recorded as divorced
  await page.click('.person-btn-add');
  await modalOpen(page);
  await page.click('dialog.modal[open] .dlg-tile-spouse');
  await page.waitForSelector('dialog.dlg-add-spouse[open] .dlg-new-person');
  await page.click('dialog.modal[open] .dlg-new-person');
  await page.locator('dialog.modal[open] input.form-input-ar[id$="-name"]').fill('ميسون');
  if (await page.locator('dialog.modal[open] label:has(input[type="radio"][value="f"])').count()) await pickRadio(page, 'f');
  await pickRadio(page, 'former');
  await shot(page, 'dialogs-6-former-wife');
  await saveNewPerson(page, 'ميسون', W);
  ops = await draftOps(page);
  const spouseOp = ops[3];
  check(ops.length === 4 && spouseOp.op === 'add-person' && spouseOp.link?.as === 'spouse' && spouseOp.link?.status === 'divorced', W, `former spouse produced ${JSON.stringify(spouseOp)}`);
  // (6) marriage details of an existing marriage → edit-union with "before"
  await load(page, `#/p/${WIZ_FATHER}`);
  await page.locator('.person-marriage-btn').first().click();
  await page.waitForSelector('dialog.dlg-marriage[open]');
  await page.waitForTimeout(250);
  await page.locator('dialog.modal[open] input.form-year').first().fill('1985');
  await shot(page, 'dialogs-7-marriage');
  await primaryAction(page).click();
  await modalClosed(page);
  ops = await draftOps(page);
  const mOp = ops[4];
  check(ops.length === 5 && mOp.op === 'edit-union' && mOp.set?.['marriage.date'] === '1985' && mOp.before?.['marriage.date'] === '', W, `marriage details produced ${JSON.stringify(mOp)}`);
  await settle(page);
  check(/1985/.test(await page.locator('.person-sec-spouses').innerText()), W, 'marriage year not shown on the person page');
  // (7) the draft page lists the five changes; send via "copy code"
  await load(page, '#/draft');
  check((await page.locator('.draft-changes .draft-ops li').count()) === 5, W, 'draft does not list 5 changes');
  await page.check('#draft-ack');
  await page.locator('details.draft-other > summary').click();
  await page.waitForFunction(() => !document.querySelector('button.draft-way')?.disabled, null, { timeout: 10000 });
  await shot(page, 'dialogs-8-draft');
  const draftId = await page.evaluate(() => globalThis.__gft.draft.id);
  await page.locator('button.draft-way').click();
  await page.waitForFunction(() => globalThis.__gft.sent.length === 1 && globalThis.__gft.draft.ops.length === 0, null, { timeout: 5000 });
  await settle(page);
  const clip = await page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
  check(/^GFT[01]:/.test(clip), W, `clipboard holds ${clip.slice(0, 20)}`);
  check(await page.locator('.draft-thanks').count() === 1, W, 'no thank-you card after sending');
  await shot(page, 'dialogs-9-sent');
  const sent = await page.evaluate(() => globalThis.__gft.sent[0]);
  check(sent.id === draftId && sent.via === 'copy', W, `sent entry ${sent.id}/${sent.via}`);
  if (clip) {
    const decoded = await decodeProposal(clip);
    check(decoded.id === draftId && decoded.ops.length === 5, W, 'copied code does not decode to the draft');
  }
  // #/me shows it as sent
  await load(page, '#/me');
  check(await page.locator('.me-prop-sent').count() === 1, W, '#/me does not list the sent proposal');
  await shot(page, 'dialogs-10-me');
  problemsOf(W, problems);
  SENT_STATE = { context, page, sent, problems };
});

flow('approval simulation → toast, sent proposal disappears (en, 360px)', async () => {
  const W = 'approval';
  if (!SENT_STATE) { fail(W, 'needs the dialogs flow'); return; }
  const { context, page, sent, problems } = SENT_STATE;
  const proposal = sent.proposal;
  const now = new Date().toISOString();
  const r = applyProposal(DATA, proposal, { mode: 'final', now, issue: 4242, actor: 'gtsgate' });
  check(r.ok, W, `sent proposal does not apply in final mode: ${JSON.stringify(r.errors).slice(0, 300)}`);
  if (!r.ok) return;
  const hash = await proposalHash(proposal);
  const en = describeProposal(proposal, G, 'en');
  const ar = describeProposal(proposal, G, 'ar');
  const changelog = { entries: [{
    issue: 4242, proposalId: proposal.id, hash, commit: 'abc1234', rev: r.data.meta.revision, at: now, title: en.title,
    summary: { en: en.lines, ar: ar.lines }, submitter: { name: proposal.submitter?.name || '', relation: proposal.submitter?.relation || '' },
    approvedBy: 'gtsgate', people: [...new Set([...r.created.people, ...r.touched.people])],
    touched: { people: [...new Set([...r.touched.people, ...r.created.people])], unions: [...new Set([...r.touched.unions, ...r.created.unions])] },
    destructive: false, action: 'apply',
  }] };
  const applied = { [hash]: { issue: 4242, proposalId: proposal.id, commit: 'abc1234', idMap: r.idMap, at: now, rev: r.data.meta.revision } };
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gft-site-'));
  for (const entry of ['index.html', 'manifest.json', 'config.json', 'css', 'js', 'img', 'data']) fs.cpSync(path.join(SITE, entry), path.join(tmp, entry), { recursive: true });
  for (const f of ['family.json', 'changelog.json', 'applied.json']) fs.copyFileSync(path.join(FIXTURES, f), path.join(tmp, 'data', f)); // (the frozen data)
  fs.writeFileSync(path.join(tmp, 'data', 'family.json'), serializeData(r.data));
  fs.writeFileSync(path.join(tmp, 'data', 'changelog.json'), `${JSON.stringify(changelog, null, 2)}\n`);
  fs.writeFileSync(path.join(tmp, 'data', 'applied.json'), `${JSON.stringify(applied, null, 2)}\n`);
  server.root = tmp;
  try {
    await load(page, '#/');
    const toast = page.locator('.toast-success');
    check(await toast.count() >= 1, W, 'no "your changes were approved" toast');
    check(/approved/i.test(await toast.first().innerText().catch(() => '')), W, 'toast text does not say approved');
    await shot(page, 'approval-1-toast');
    const st = await page.evaluate(() => ({ sent: globalThis.__gft.sent.length, approved: globalThis.__gft.approved.length, rev: globalThis.__gft.data.meta.revision }));
    check(st.sent === 0, W, `${st.sent} proposals still in the sent queue`);
    check(st.approved === 1, W, 'approved history not recorded');
    check(st.rev === DATA.meta.revision + 1, W, `revision ${st.rev}`);
    await load(page, '#/me');
    check(await page.locator('.me-prop-sent').count() === 0, W, '#/me still lists the proposal as sent');
    check(await page.locator('.me-prop-approved').count() === 1, W, '#/me does not list the approved proposal');
    await shot(page, 'approval-2-me');
    const newChild = r.idMap[proposal.ops[0].ref];
    await load(page, `#/p/${newChild}`);
    const txt = await page.locator('#app').innerText();
    check(/Yousef/.test(txt) && !/Not sent yet|awaiting approval/i.test(txt), W, 'approved child page wrong or still pending');
    await load(page, '#/changes');
    check(/#?4242/.test(await page.locator('#app').innerText()) || (await page.locator('#app .change-entry, #app li').count()) > 0, W, 'changes page does not show the approved entry');
    await shot(page, 'approval-3-changes');
  } finally {
    server.root = SITE;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  problemsOf(W, problems);
  await context.close();
});

flow('admin paste → preview ✅ → approve-issue URL (ar, 1280px)', async (browser) => {
  const W = 'admin';
  const context = await newContext(browser, { lang: 'ar', width: 1280, height: 800 });
  const page = await context.newPage();
  const problems = watch(page);
  const { code } = await sampleCode();
  await load(page, '#/admin');
  const message = `السلام عليكم\nهذه تعديلاتي\n\nرمز التعديلات — يُرجى عدم تغييره / Change code — do not edit\n\`\`\`\n${code}\n\`\`\``;
  await page.fill('#admin-paste', message);
  await page.locator('.admin-section .btn-primary', { hasText: 'معاينة' }).first().click();
  await page.waitForSelector('.preview-status', { timeout: 10000 });
  check(await page.locator('.preview-status-ok').count() === 1, W, 'preview does not show ✅');
  check((await page.locator('.preview-status-ok').innerText()).includes('✅'), W, 'no ✅ mark');
  await page.waitForFunction(() => !!document.querySelector('.preview-approve')?.getAttribute('href'), null, { timeout: 10000 });
  const href = await page.locator('.preview-approve').getAttribute('href');
  const u = new URL(href);
  check(u.searchParams.get('labels') === 'family-tree,approve', W, `labels=${u.searchParams.get('labels')}`);
  check(u.searchParams.get('template') === 'family-tree-proposal.yml', W, 'approve URL without the issue template');
  check(/GFT[01]:/.test(u.searchParams.get('code') || ''), W, 'approve URL without the code');
  await shot(page, 'admin-1-preview');
  // A removal request needs the separate deletion approval label.
  const del = newProposal();
  del.ops = [{ op: 'remove-person', id: LEAF, reasonCode: 'entered-by-mistake' }];
  await page.fill('#admin-paste', await encodeProposal(del));
  await page.locator('.admin-section .btn-primary', { hasText: 'معاينة' }).first().click();
  await page.waitForFunction(() => /approve-deletion/.test(decodeURIComponent(document.querySelector('.preview-approve')?.getAttribute('href') || '')), null, { timeout: 10000 });
  const delHref = new URL(await page.locator('.preview-approve').getAttribute('href'));
  check(delHref.searchParams.get('labels') === 'family-tree,approve-deletion', W, `deletion labels=${delHref.searchParams.get('labels')}`);
  await shot(page, 'admin-2-deletion');
  // The preview route itself (link from the bot comment)
  await load(page, `#/preview?code=${encodeURIComponent(code)}`);
  check(await page.locator('.preview-status-ok').count() === 1, W, '#/preview?code= does not show ✅');
  problemsOf(W, problems);
  await context.close();
});

flow('e-mail relay: failed send shows the other ways; "Send to {owner}" → sent with the request number (ar, 360px)', async (browser) => {
  const W = 'relay';
  const RELAY = 'https://script.google.com/macros/s/AKfy-e2e-relay/exec';
  const context = await newContext(browser, { lang: 'ar', width: 360, height: 740 });
  // The site's config with a relayUrl; the relay itself answers from the test (a failure first, then success).
  const config = JSON.parse(fs.readFileSync(path.join(SITE, 'config.json'), 'utf8'));
  await context.route((url) => url.hostname === 'localhost' && url.pathname === '/config.json',
    (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...config, relayUrl: RELAY }) }));
  let answer = { ok: false, error: 'github_error' };
  const posts = [];
  await context.route((url) => url.href === RELAY, async (route) => {
    const req = route.request();
    posts.push({ method: req.method(), headers: req.headers(), body: req.postData() || '' });
    await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(answer) });
  });
  const page = await context.newPage();
  const problems = watch(page);
  await load(page, `#/p/${LEAF}`);
  const added = await page.evaluate((id) => globalThis.__gft.addOps([{ op: 'mark', id, mark: 'verified' }]).ok, LEAF);
  check(added, W, 'could not add a change to the draft');
  await load(page, '#/draft');
  check(await page.locator('button.draft-relay').count() === 1, W, 'no "Send to {owner}" button although relayUrl is set');
  check(/إرسال إلى/.test(await page.locator('button.draft-relay').innerText()), W, 'relay button label');
  check(await page.locator('a.btn.draft-wa').count() === 0, W, 'WhatsApp is still the primary button');
  check(await page.locator('#draft-ack').count() === 1, W, 'the public-data notice is missing');
  check(await page.locator('.draft-hp input[name="website"]').count() === 1, W, 'no honeypot field');
  await page.check('#draft-ack');
  await page.waitForFunction(() => !document.querySelector('button.draft-relay')?.disabled, null, { timeout: 10000 });
  const draftId = await page.evaluate(() => globalThis.__gft.draft.id);

  // (1) The relay fails → error notice, the other ways open (WhatsApp first), the draft stays unsent.
  await page.click('button.draft-relay');
  await page.waitForSelector('.draft-relay-error:not([hidden])', { timeout: 10000 });
  check(await page.locator('details.draft-other[open]').count() === 1, W, 'other ways are not opened after a failed send');
  const waHref = await page.locator('details.draft-other a.draft-way.draft-wa').getAttribute('href');
  check(/^https:\/\/wa\.me\//.test(waHref || ''), W, `WhatsApp fallback link is ${String(waHref).slice(0, 40)}`);
  check(await page.evaluate(() => globalThis.__gft.sent.length) === 0, W, 'a failed send moved the draft to the sent queue');
  const over = await overflowAt(page);
  check(!over, W, `horizontal overflow — ${over}`);
  await shot(page, 'relay-1-failed');
  check(posts.length === 1, W, `${posts.length} POSTs to the relay`);
  if (posts[0]) {
    check(posts[0].method === 'POST', W, `method ${posts[0].method}`);
    check(/^text\/plain/.test(posts[0].headers['content-type'] || ''), W, `content-type ${posts[0].headers['content-type']} (a preflight would be needed)`);
    const body = JSON.parse(posts[0].body);
    check(body.proposalId === draftId && body.website === '' && body.lang === 'ar', W, 'payload id / honeypot / lang');
    check(Array.isArray(body.summary) && body.summary.length === 2 && /^1\. /.test(body.summary[0]) && /^1\. /.test(body.summary[1]), W, `summary ${JSON.stringify(body.summary)}`);
    const decoded = await decodeProposal(body.code);
    check(decoded.id === draftId && decoded.ops.length === 1 && decoded.ops[0].op === 'mark', W, 'payload code does not decode to the draft');
  }

  // (2) The relay accepts → sent via "relay" with request #7, thank-you panel.
  answer = { ok: true, issue: 7, url: 'https://github.com/gtsgate/family-tree/issues/7' };
  await page.click('button.draft-relay');
  await page.waitForFunction(() => globalThis.__gft.sent.length === 1 && globalThis.__gft.draft.ops.length === 0, null, { timeout: 10000 });
  await settle(page);
  const sent = await page.evaluate(() => globalThis.__gft.sent[0]);
  check(sent.id === draftId && sent.via === 'relay' && sent.issue === 7, W, `sent entry ${sent.id}/${sent.via}/${sent.issue}`);
  check(await page.locator('.draft-thanks-relay').count() === 1, W, 'no relay thank-you panel');
  const thanks = await page.locator('.draft-thanks').innerText();
  check(/أُرسل ✓/.test(thanks) && /#7/.test(thanks), W, `thank-you panel says ${thanks.slice(0, 80)}`);
  check(await page.locator('.draft-thanks-undo').count() === 0, W, '"it was not sent" offered after a confirmed relay send');
  await shot(page, 'relay-2-sent');
  await load(page, '#/me');
  check(/الإرسال المباشر/.test(await page.locator('#app').innerText()), W, '#/me does not say it was sent directly');
  check(await page.locator('#app').innerText().then((x) => !/GitHub \(من الحاسوب\)/.test(x)), W, '#/me shows the draft send options');

  // (3) A proposal sent another way (copy code — e.g. a GitHub request that arrived empty) can be sent again through
  // the relay from the sent list.
  await page.evaluate((id) => globalThis.__gft.addOps([{ op: 'mark', id, mark: 'needs-info', note: 'سنة الميلاد' }]), LEAF);
  await load(page, '#/draft');
  check(/من الحاسوب/.test(await page.locator('details.draft-other').textContent()), W, 'the GitHub option does not say it needs a computer');
  await page.locator('details.draft-other > summary').click();
  await page.waitForFunction(() => !document.querySelector('button.draft-way')?.disabled, null, { timeout: 10000 });
  await page.locator('button.draft-way').click();
  await page.waitForFunction(() => globalThis.__gft.sent.length === 2, null, { timeout: 5000 });
  await load(page, '#/draft');
  check(await page.locator('.draft-sent-relay').count() === 1, W, `${await page.locator('.draft-sent-relay').count()} relay resend buttons (expected 1: only the copied one)`);
  await page.waitForFunction(() => !document.querySelector('.draft-sent-relay')?.disabled, null, { timeout: 10000 });
  answer = { ok: true, issue: 8, url: 'https://github.com/gtsgate/family-tree/issues/8' };
  await page.locator('.draft-sent-relay').click();
  await page.waitForFunction(() => globalThis.__gft.sent.every((x) => x.via === 'relay'), null, { timeout: 10000 });
  const resent = await page.evaluate(() => globalThis.__gft.sent.map((x) => x.issue));
  check(JSON.stringify(resent) === '[7,8]', W, `request numbers ${JSON.stringify(resent)}`);
  await settle(page);
  check(await page.locator('.draft-sent-relay').count() === 0, W, 'relay resend still offered after it was sent');

  // (4) Owner: a code pasted on the Admin page is sent for approval by e-mail; GitHub is the computer-only fallback.
  const { code } = await sampleCode();
  await load(page, '#/admin');
  await page.fill('#admin-paste', code);
  await page.locator('.admin-section .btn-primary', { hasText: 'معاينة' }).first().click();
  await page.waitForSelector('.preview-relay', { timeout: 10000 });
  await page.waitForFunction(() => !document.querySelector('.preview-relay')?.disabled, null, { timeout: 10000 });
  check(!(await page.locator('.preview-approve').getAttribute('class')).includes('btn-primary'), W, 'GitHub link is still the primary owner action');
  check(/الحاسوب/.test(await page.locator('.preview-owner').innerText()), W, 'GitHub link does not say it needs a computer browser');
  answer = { ok: true, issue: 9, url: 'https://github.com/gtsgate/family-tree/issues/9' };
  await page.locator('.preview-relay').click();
  await page.waitForSelector('.preview-relay-sent', { timeout: 10000 });
  check(/رقم 9\b/.test(await page.locator('.preview-relay-sent').innerText()), W, 'admin relay send does not show request #9');
  const adminPost = JSON.parse(posts.at(-1).body);
  check(adminPost.code === code && adminPost.website === '' && adminPost.summary.length >= 2, W, 'admin relay payload');
  await page.waitForTimeout(300); // the panel fades in after a re-render
  await shot(page, 'relay-3-admin');
  // (5) Owner correcting that pasted code: the draft's correction banner sends through the relay too.
  await page.locator('.preview-actions .row .btn').nth(1).click(); // "Correct this proposal"
  await page.waitForSelector('.draft-correction .draft-corr-relay', { timeout: 10000 });
  await page.waitForFunction(() => !document.querySelector('.draft-corr-relay')?.disabled, null, { timeout: 10000 });
  answer = { ok: true, issue: 9, duplicate: true, url: 'https://github.com/gtsgate/family-tree/issues/9' };
  await page.locator('.draft-corr-relay').click();
  await page.waitForSelector('.draft-corr-relay-sent', { timeout: 10000 });
  check(/رقم 9\b/.test(await page.locator('.draft-corr-relay-sent').innerText()), W, 'correction relay send does not name request 9');
  check(await page.locator('.draft-correction a.btn-sm').count() === 1, W, 'no secondary GitHub link in the correction banner');
  problemsOf(W, problems);
  await context.close();
});

// ---------------------------------------------------------------------------------------------------------------
/**
 * In-page check: the leaves, tags and pills of every home tree never overlap, as they are drawn: no point of one's outline
 * lies in another. (A man and the wives fused to him are one unit: their shapes share an edge, or one stem, by design.)
 * → per tree: the pairs that do.
 */
const OVERLAPS = () => [...document.querySelectorAll('.ht-tree .ht-svg')].map((svg) => {
  const shapes = [...svg.querySelectorAll('.ht-leaf, .ht-tag, .ht-pill')].map((g) => {
    const shape = g.querySelector('.ht-leaf-shape, .ht-tag-bg');
    const m = shape.getScreenCTM();
    const len = shape.getTotalLength();
    const pts = Array.from({ length: Math.ceil(len / 1.5) }, (_, i) => shape.getPointAtLength(i * 1.5).matrixTransform(m)); // (screen)
    return { unit: g.getAttribute('data-unit'), name: g.querySelector('title')?.textContent, shape, pts, inv: m.inverse(), r: shape.getBoundingClientRect() };
  });
  const into = (a, b) => a.pts.some((p) => p.x > b.r.left && p.x < b.r.right && p.y > b.r.top && p.y < b.r.bottom && b.shape.isPointInFill(DOMPoint.fromPoint(p.matrixTransform(b.inv))));
  const out = [];
  shapes.forEach((a, i) => { for (const b of shapes.slice(i + 1)) if (!(a.unit && a.unit === b.unit) && (into(a, b) || into(b, a))) out.push(`${a.name} | ${b.name}`); });
  return out;
});

/**
 * In-page check: whatever a branch passes under, a reader takes it to hang from — so no drawn piece of wood (a stem, a limb,
 * a twig, a side shoot) passes over or under any leaf, pip or name tag but the two it joins ([data-from] / [data-to]: whom it
 * grows out of, whom it carries — a stem: who stands on its top), whether of another family, a brother, a sister or a
 * co-wife; the wives of the man at the top of the trunk stand on its own stem. Every wood path is sampled along its outline
 * (getPointAtLength), and each point is tested against the drawn shapes (isPointInFill, in each shape's own coordinates).
 * → per tree: the offending "piece → item" pairs.
 */
const WOOD_CROSSINGS = () => {
  const out = [];
  for (const svg of document.querySelectorAll('.ht-tree .ht-svg')) {
    const shapes = [];
    for (const g of svg.querySelectorAll('.ht-leaf, .ht-tag, .ht-pill')) {
      const k = g.getAttribute('data-k');
      const unit = g.getAttribute('data-unit');
      const name = g.querySelector('title')?.textContent;
      for (const shape of g.querySelectorAll('.ht-leaf-shape, .ht-tag-bg, .ht-pip')) {
        shapes.push({ k, unit, onStem: g.matches('.is-trunk') && g.getAttribute('data-b'), name: shape.classList.contains('ht-pip') ? `${name}'s pip` : name, shape, inv: shape.getScreenCTM().inverse(), r: shape.getBoundingClientRect() });
      }
    }
    const bad = new Set();
    for (const path of svg.querySelectorAll('.ht-wood path[data-b]')) {
      const ends = [path.getAttribute('data-from'), path.getAttribute('data-to')];
      const m = path.getScreenCTM();
      const len = path.getTotalLength();
      for (let l = 0; l <= len; l += 1.5) {
        const p = path.getPointAtLength(l).matrixTransform(m); // (screen)
        for (const it of shapes) {
          // (a piece into a man ends under the unit he and his wives make: their pills)
          if (ends.includes(it.k) || (it.unit && it.unit !== it.k && ends[1] === it.unit)) continue;
          if (it.onStem && it.onStem === path.getAttribute('data-b') && path.getAttribute('data-kind') === 'stem') continue;
          if (p.x < it.r.left || p.x > it.r.right || p.y < it.r.top || p.y > it.r.bottom) continue;
          const q = p.matrixTransform(it.inv);
          if (it.shape.isPointInFill(new DOMPoint(q.x, q.y))) bad.add(`${path.getAttribute('data-kind')} of family ${path.getAttribute('data-b')} → ${it.name}`);
        }
      }
    }
    out.push([...bad]);
  }
  return out;
};

/** Waits till the home trees are drawn for the options that are on. (A phone draws those it does not show later.) */
const treesDrawn = (page) => page.waitForFunction(() => !document.querySelector('.ht-grid[aria-busy]'), null, { timeout: 15000 });
/** Taps option chips of the home trees, in one go; the trees follow. */
async function tapChips(page, ...cats) {
  await page.evaluate((cs) => { for (const c of cs) document.querySelector(`.ht-chip[data-cat="${c}"]`).click(); }, cats);
  await treesDrawn(page);
}
/** Waits till what moves in there has come to rest: the wood grown, a popover faded in. */
const grown = (page, sel) => page.locator(sel).evaluate((el) => Promise.allSettled(el.getAnimations({ subtree: true }).map((a) => a.finished)).then(() => {}));

/**
 * In-page check: the rules every tree keeps (tests/home-tree-rules.mjs), on this page's trees laid out with the browser's own
 * text widths — its language, the options that are on, the screens it draws them for. → per tree: [title, what breaks them].
 */
const TREE_RULES = async () => {
  const [home, { layoutFamily }, { treeProblems }, { store }] = await Promise.all(['/js/views/home-tree.js', '/js/views/tree-layout.js', '/tests/home-tree-rules.mjs', '/js/store.js'].map((f) => import(f)));
  const show = Object.fromEntries(home.LEAF_CATS.map((c) => [c, localStorage.getItem(`gft.hometree.${c}`) === '1']));
  const { lang, dir } = document.documentElement;
  const rtl = dir === 'rtl';
  return [...home.familyTrees(store.working, show).filter(home.hasCrown), ...home.homeSpecials(store.working, store.config, show)]
    .map((fam) => [fam.family.ar, treeProblems(layoutFamily(fam, { rtl, lang, fit: document.querySelector(`.ht-tree[data-head="${fam.head.id}"]`).dataset.fit || 'phone' }), { rtl })]);
};

/** In-page: whom the open pop-up belongs to, whether it stands over or under that name, and how far from it. */
const POP_AT = (scope) => {
  const name = document.querySelector(`${scope} [aria-expanded="true"][data-k]`);
  const pop = document.querySelector(`${scope} .ht-pop`);
  if (!name || !pop) return null;
  const [a, p] = [name, pop].map((x) => x.getBoundingClientRect());
  const mid = (a.left + a.right) / 2;
  return { k: name.dataset.k, who: name.getAttribute('aria-label'), at: mid > p.left && mid < p.right, gap: Math.round(p.top > a.top ? p.top - a.bottom : a.top - p.bottom) };
};

/** In-page: the grounds behind the sets of brothers that are not in their generation's colour. → "the ground's under theirs", each once. */
const GROUNDS = () => {
  const gen = (el) => /\bht-gen-\d+/.exec(el.getAttribute('class'))?.[0];
  const theirs = (g) => [...new Set([...g.ownerSVGElement.querySelectorAll(`:is(.ht-tag, .ht-leaf)[data-b="${g.dataset.b}"]`)].map(gen))].join();
  return [...new Set([...document.querySelectorAll('.ht-tree .ht-clump')].filter((g) => gen(g) !== theirs(g)).map((g) => `${gen(g)} under ${theirs(g)}`))];
};

/** In-page: the tree in the open viewer: its scale, and the one that shows it whole; how far its edges are from the screen's; what
 * is in the middle of the screen (in its units); whether the founder's name is in view. */
const VIEWER_AT = () => {
  const surface = document.querySelector('dialog.ht-viewer .ht-viewer-surface');
  const svg = surface.querySelector('.ht-svg');
  const [s, r] = [surface, svg].map((x) => x.getBoundingClientRect());
  const { width, height } = svg.viewBox.baseVal;
  const scale = r.width / width;
  const n = [...svg.querySelectorAll('.ht-trunk-name')].map((x) => x.getBoundingClientRect()).reduce((p, q) => (q.bottom > p.bottom ? q : p));
  return {
    scale, whole: Math.min(s.width / width, s.height / height), left: r.left - s.left, right: s.right - r.right, top: r.top - s.top, foot: s.bottom - r.bottom,
    middle: [(s.left + s.width / 2 - r.left) / scale, (s.top + s.height / 2 - r.top) / scale],
    founder: n.left > s.left && n.right < s.right && n.top > s.top && n.bottom < s.bottom,
  };
};

/** The men of a special tree's line in the data: its root, the husband of each daughter of "through", and every man
 * descending from her (or from the root) through sons only — each must be drawn as a name, a leaf or a tag. */
function specialMen(sp) {
  const men = new Set([sp.root.id]);
  const starts = [sp.root, ...sp.through];
  for (const w of sp.through) for (const s of G.spouses(w.id) || []) if (s.person?.gender === 'm' && (G.children(w.id) || []).some((c) => G.father(c.id)?.id === s.person.id)) men.add(s.person.id);
  const stack = starts.flatMap((p) => (G.children(p.id) || []).filter((c) => c.gender === 'm').map((c) => c.id));
  while (stack.length) {
    const id = stack.pop();
    if (men.has(id)) continue;
    men.add(id);
    for (const c of G.children(id) || []) if (c.gender === 'm') stack.push(c.id);
  }
  return men;
}

/** The women of a special tree's line (its header's count): the daughters of its men and of its "through" daughters,
 * the wives of the men walked from its root (not the husband of a "through" daughter: his other wives are not of the
 * line); a divorced wife with no children from that marriage left the family. */
function specialWomen(sp, men) {
  const out = new Set();
  const husbands = new Set(sp.through.flatMap((w) => (G.children(w.id) || []).map((c) => G.father(c.id)?.id)));
  for (const id of [...men].filter((x) => !husbands.has(x)).concat(sp.through.map((w) => w.id))) {
    for (const c of G.children(id) || []) if (c.gender === 'f') out.add(c.id);
    if (sp.through.some((w) => w.id === id)) continue;
    for (const s of G.spouses(id) || []) {
      if (s.person?.gender !== 'f' || (s.union?.status === 'divorced' && !(G.childrenOfUnion(s.union.id) || []).length)) continue;
      out.add(s.person.id);
    }
  }
  return out;
}

flow('home family trees: options, popover, keyboard, viewer, other families (ar 1280px + 360px)', async (browser) => {
  const W = 'home-trees';
  // Only families with a crown are drawn; the others (a single line of men) are named under the trees.
  // (the page is served BASE_CONFIG — serveBaseConfig — so the keeper's own hidden trees do not change what is checked)
  const fams = familyTrees(G, {});
  // («شجرة السادة آل البيت», config.json "specialTrees": its own card; its root's family branch is not named again)
  const specials = homeSpecials(G, BASE_CONFIG);
  absorbInto(fams, specials);
  const SP = specials[0]?.special;
  const branches = fams.filter(hasCrown).map((f) => ({ person: f.head, family: f.family }));
  const named = fams.filter((f) => !hasCrown(f) && !f.absorbedBy);
  // --- desktop ---
  let context = await newContext(browser, { lang: 'ar', width: 1280, height: 800 });
  await serveBaseConfig(context); // (nothing hidden: the keeper's live home settings are not what this flow checks)
  let page = await context.newPage();
  let problems = watch(page);
  await load(page, '#/');
  check(await page.locator('#app .home-help').count() === 0, W, 'the home page still shows "help complete the tree"');
  check(await page.locator('.ht-tree:not(.ht-special)').count() === branches.length, W, `${await page.locator('.ht-tree').count()} trees for ${branches.length} families with a crown`);
  check(await page.locator('.ht-tree.ht-special').count() === specials.length, W, `${await page.locator('.ht-tree.ht-special').count()} special trees for ${specials.length}`);
  const titles = await page.locator('.ht-name').allInnerTexts();
  check(branches.every((b) => titles.some((x) => x.includes(`شجرة ${b.family.ar}`))), W, `tree titles: ${titles.join(' | ')}`);
  check(await page.locator('.ht-leaf').count() > 0 && await page.locator('.ht-leaf:not(.ht-c-man)').count() === 0, W, 'by default the trees should show the men only');
  check(await page.locator('.ht-trunk-name').count() >= branches.length, W, 'no names on the trunks');
  // Generations: a key under the counts («الجيل: ● الأول ● الثاني …», text — the dots are decoration), a ground behind
  // every set of brothers whose father is a name tag (the sons of the man at the top of the trunk need none: the trunk
  // groups them), and a father never in his son's generation colour.
  const gens = await page.evaluate(() => [...document.querySelectorAll('.ht-tree:not(.ht-special)')].map((tree) => {
    const key = tree.querySelector('.ht-banner .ht-gens');
    const cls = (el) => [...el.classList].find((c) => /^ht-gen-\d+$/.test(c)) || '';
    const tags = [...tree.querySelectorAll('.ht-tag')];
    return {
      key: key ? key.textContent.replace(/\s+/g, ' ').trim() : null,
      dots: key ? [...key.querySelectorAll('.ht-gen-dot')].every((d) => d.getAttribute('aria-hidden') === 'true') : false,
      keyGens: key ? [...key.querySelectorAll('[data-gen]')].map((x) => Number(x.dataset.gen)) : [],
      drawnGens: [...new Set([...tree.querySelectorAll('.ht-tag, .ht-leaf')].map((el) => Number(cls(el).slice(7))).filter((d) => d >= 1))].sort((a, b) => a - b),
      clumps: tree.querySelectorAll('.ht-clumps .ht-clump').length,
      crowns: [0, 1, 2, 'leaves'].map((x) => tree.querySelectorAll(`.ht-canopy .ht-canopy-${x}`).length),
      tagGens: tags.map(cls),
      tagFonts: tags.map((g) => Number(g.querySelector('.ht-tag-text').getAttribute('font-size'))),
    };
  }));
  for (const [i, g] of gens.entries()) {
    check(g.key && /^الجيل: الأول/.test(g.key) && (g.drawnGens.length < 2 || /^الجيل: الأول، الثاني/.test(g.key)) && g.dots, W, `tree ${i}: generations key «${g.key}»`);
    check(JSON.stringify(g.keyGens) === JSON.stringify(g.drawnGens), W, `tree ${i}: the key lists ${g.keyGens} but the tree has generations ${g.drawnGens}`);
    check(g.clumps === g.tagGens.length, W, `tree ${i}: ${g.clumps} grounds behind the sets of brothers of ${g.tagGens.length} fathers`);
    check(g.crowns.join() === '1,1,1,1', W, `tree ${i}: not one crown round it: ${g.crowns}`);
    check(g.tagGens.every(Boolean), W, `tree ${i}: a name tag without a generation class`);
  }
  // آل عالم: علي (first generation) and his son عصام (second): different classes, the father's pill is bigger.
  const fatherSon = await page.locator('.ht-tree:not(.ht-special)').first().evaluate((tree) => {
    const tag = (name, gen) => [...tree.querySelectorAll(`.ht-tag.ht-gen-${gen}`)].find((g) => g.querySelector('.ht-tag-text').textContent === name);
    const f = tag('علي', 1);
    const s = tag('عصام', 2);
    const stroke = (g) => getComputedStyle(g.querySelector('.ht-tag-bg')).stroke;
    return f && s ? { fClass: f.getAttribute('class'), sClass: s.getAttribute('class'), fStroke: stroke(f), sStroke: stroke(s), fFont: Number(f.querySelector('.ht-tag-text').getAttribute('font-size')), sFont: Number(s.querySelector('.ht-tag-text').getAttribute('font-size')) } : null;
  });
  check(fatherSon && fatherSon.fClass !== fatherSon.sClass && fatherSon.fStroke !== fatherSon.sStroke && fatherSon.fFont > fatherSon.sFont, W, `a father and his son look alike: ${JSON.stringify(fatherSon)}`);
  // «عائلات أخرى: …»: each family without a crown, once, as a link to its detailed tree — never a bare trunk.
  const others = await page.locator('.ht-others .ht-other a').evaluateAll((as) => as.map((a) => [a.getAttribute('href'), a.textContent]));
  check(JSON.stringify(others) === JSON.stringify(named.map((f) => [`#/tree/${f.head.id}`, f.family.ar])), W, `other families line: ${JSON.stringify(others)}`);
  if (named.length) {
    const line = await page.locator('.ht-others').innerText();
    check(/^عائلات أخرى:/.test(line.trim()) && line.includes('،'), W, `other families line text «${line}»`);
    check(await page.locator(named.map((f) => `.ht-tree[data-head="${f.head.id}"]`).join(', ')).count() === 0, W, 'a family without a crown is drawn as a tree');
    check(await page.locator('.ht-others .ht-other-hide').count() === 0, W, 'visitor: hide controls on the other families');
    await page.locator('.ht-others').scrollIntoViewIfNeeded();
    await shot(page, 'home-trees-0-other-families');
  }
  // No piece of wood passes under anyone but its own two ends, the ground behind each set of brothers is in their generation's
  // colour, and every rule of the trees is kept, with each set of options (men only, here).
  const woodClear = async (label) => {
    await grown(page, '.ht-grid');
    const crossings = await page.evaluate(WOOD_CROSSINGS);
    check(crossings.length >= 3, W, `${label}: the trees are not drawn`);
    check(crossings.every((c) => c.length === 0), W, `wood over someone it does not join (${label}): ${JSON.stringify(crossings)}`);
    const grounds = await page.evaluate(GROUNDS);
    check(!grounds.length, W, `grounds in another generation's colour than the people on them (${label}): ${grounds.join(', ')}`);
    const rules = await page.evaluate(TREE_RULES);
    check(rules.length >= 3 && rules.every(([, x]) => !Object.keys(x).length), W, `the rules of the trees (${label}): ${JSON.stringify(rules)}`);
  };
  await woodClear('men only');
  // «تكبير»: the tree whole, in the middle of the screen, when that is clearly bigger than on its card; else bigger than on the
  // card, at its foot — the ground at the bottom of the screen, the founder in view, no side left empty that it could fill.
  const opensWell = (v, card) => v.scale > card * 1.15 - 0.01 && (Math.min(v.whole * 0.96, 2.2) >= card * 1.15
    ? Math.min(v.left, v.right, v.top, v.foot) > 0 && Math.abs(v.left - v.right) < 1.5 && Math.abs(v.top - v.foot) < 1.5
    : Math.abs(v.foot) < 1 && v.founder && (v.left + v.right < 0 ? Math.max(v.left, v.right) < 1 : Math.abs(v.left - v.right) < 1.5));
  const cardScale = (tree) => tree.locator('.ht-svg').evaluate((svg) => svg.getBoundingClientRect().width / svg.viewBox.baseVal.width);
  const viewersOpen = async (label) => {
    for (const head of await page.locator('.ht-tree').evaluateAll((ts) => ts.map((x) => x.dataset.head))) {
      const pick = page.locator(`.ht-switch button[data-head="${head}"]`);
      if (await pick.isVisible()) await pick.click();
      const tree = page.locator(`.ht-tree[data-head="${head}"]`);
      const card = await cardScale(tree);
      await tree.locator('.ht-enlarge').click();
      await page.waitForSelector('dialog.ht-viewer[open]', { timeout: 3000 });
      const v = await page.evaluate(VIEWER_AT);
      check(opensWell(v, card), W, `«تكبير» (${label}, ${head}), ${card.toFixed(2)} on its card: ${JSON.stringify(v)}`);
      await page.keyboard.press('Escape');
      check(await tree.locator('.ht-enlarge').evaluate((b) => b === document.activeElement), W, `${label}, ${head}: the focus is not back on «تكبير» when the viewer closes`);
    }
  };
  await viewersOpen('men only');
  // Every piece of wood names its family and the people it joins; every ground its family; the roots are roots.
  const owned = await page.evaluate(() => [...document.querySelectorAll('.ht-tree:not(.ht-special) .ht-svg')].map((svg) => {
    const wood = [...svg.querySelectorAll('.ht-wood path[data-b]')];
    const keys = new Set([...svg.querySelectorAll('[data-k]')].map((g) => g.getAttribute('data-k')));
    return {
      wood: wood.length,
      // (a stem goes out of somebody — the first out of the trunk —, a limb or a twig into somebody)
      loose: wood.filter((p) => (p.getAttribute('data-kind') === 'stem' ? !keys.has(p.getAttribute('data-from')) && p.getAttribute('data-b') !== '0' : !keys.has(p.getAttribute('data-to')))).length,
      unnamed: svg.querySelectorAll('.ht-wood path:not([data-b]):not(.ht-root):not(.ht-trunk):not(.ht-barkline):not(.ht-lit):not(.ht-dim)').length,
      clumps: svg.querySelectorAll('.ht-clump:not([data-b])').length,
      roots: svg.querySelectorAll('.ht-root').length,
    };
  }));
  check(owned.length >= 2 && owned.every((o) => o.wood > 5 && !o.loose && !o.unnamed && !o.clumps && o.roots === 4), W, `wood / grounds / roots without their owners: ${JSON.stringify(owned)}`);
  // Options: daughters on → rose leaves, remembered across a reload; off again.
  await page.locator('.ht-chip[data-cat="daughters"]').click();
  await treesDrawn(page);
  check(await page.locator('.ht-leaf.ht-c-daughter').count() > 0, W, 'the daughters option adds no leaves');
  check(await page.evaluate(() => localStorage.getItem('gft.hometree.daughters')) === '1', W, 'the daughters option is not remembered');
  await load(page, '#/');
  check(await page.locator('.ht-chip[data-cat="daughters"]').getAttribute('aria-pressed') === 'true', W, 'daughters option lost after reload');
  check(await page.locator('.ht-leaf.ht-c-daughter').count() > 0, W, 'daughter leaves lost after reload');
  check(await page.locator('.ht-chip[data-cat="mothers"], .ht-chip[data-cat="others"]').count() === 0, W, 'separate mothers / others options are back');
  await woodClear('«البنات»');
  // A chip answers at once: the page shows its new state before the trees are laid out again; a tap before that starts over, and
  // they are drawn once for all the taps.
  const quick = await page.evaluate(async () => {
    const grid = document.querySelector('.ht-grid');
    let drawn = 0;
    const watching = new MutationObserver(() => { drawn++; });
    watching.observe(grid, { childList: true });
    const chip = (c) => document.querySelector(`.ht-chip[data-cat="${c}"]`);
    const frame = () => new Promise((ok) => { requestAnimationFrame(ok); });
    chip('wives').click();
    await frame();
    const shown = [chip('wives').getAttribute('aria-pressed'), drawn, document.querySelectorAll('.ht-pill').length];
    chip('daughters').click();
    chip('daughters').click();
    while (grid.hasAttribute('aria-busy')) await frame();
    watching.disconnect();
    return { shown, drawn, wives: document.querySelectorAll('.ht-pill').length > 0, daughters: document.querySelectorAll('.ht-leaf.ht-c-daughter').length > 0 };
  });
  check(quick.shown.join() === 'true,0,0' && quick.drawn === 1 && quick.wives && quick.daughters, W, `a chip does not answer before the trees are drawn, or they are drawn for each of three taps: ${JSON.stringify(quick)}`);
  // (every wife and mother is a pill fused to her husband — in the crown, or on the trunk's bark beside his name: none is
  // a loose leaf)
  check(await page.locator('.ht-pill.ht-c-mother').count() > 0, W, 'mothers & wives pills missing');
  check(await page.locator('.ht-leaf.ht-c-mother').count() === 0, W, 'a mother drawn as a loose leaf');
  const overlaps = await page.evaluate(OVERLAPS);
  check(overlaps.length >= 3 && overlaps.every((x) => !x.length), W, `overlapping leaves / tags with both options on: ${JSON.stringify(overlaps)}`);
  await woodClear('both options');
  await shot(page, 'home-trees-1-wives-daughters');
  await tapChips(page, 'daughters');
  await woodClear('«الأزواج»');
  // A man and his wives are one unit: حسن and إلهام (آل عالم) one capsule — his half and hers touching, joined by the ring,
  // each its own target («زوجة …»); عصام and زلفى, whose marriage ended, with a gap between them and no ring («طليقة …»); a
  // man with two wives (جميل, آل محمود) a bigger tag with two wife pills stuck to it, and each wife's children's wood
  // starting at her (a branch named after her pill); a married man with no children on the tree the same (خالد and عهود,
  // آل محمود: one capsule, not two leaves).
  const couples = await page.evaluate(() => {
    const trees = [...document.querySelectorAll('.ht-tree:not(.ht-special) .ht-svg')];
    const unitOf = (svg, name) => {
      const man = [...svg.querySelectorAll('.ht-tag')].find((g) => g.querySelector('.ht-tag-text').textContent === name);
      if (!man) return null;
      const k = man.getAttribute('data-k');
      const wives = [...svg.querySelectorAll(`.ht-pill[data-unit="${k}"]`)];
      const box = (g) => g.querySelector('.ht-tag-bg').getBoundingClientRect();
      const m = box(man);
      return {
        k, h: m.height, wives: wives.map((w) => {
          const b = box(w);
          const gap = Math.max(b.left - m.right, m.left - b.right, b.top - m.bottom, m.top - b.bottom);
          // (read after him: to his left in Arabic, or below him when the capsule stands upright)
          const after = (b.left + b.right) / 2 < (m.left + m.right) / 2 - 1 || b.top >= m.bottom - 1.5;
          const above = b.bottom <= m.top + 1.5;
          return { name: w.querySelector('.ht-tag-text').textContent, k: w.getAttribute('data-k'), gap, after, above, ring: !!w.querySelector('.ht-joint'), label: w.getAttribute('aria-label'), tab: w.getAttribute('tabindex'), branches: svg.querySelectorAll(`.ht-wood path.ht-branch[data-from="${w.getAttribute('data-k')}"]`).length };
        }),
        tags: [...svg.querySelectorAll('.ht-tag.ht-gen-1')].map((g) => g.querySelector('.ht-tag-bg').getBoundingClientRect().height),
      };
    };
    const leafNamed = (svg, names) => [...svg.querySelectorAll('.ht-leaf .ht-leaf-text')].some((t) => names.includes(t.textContent));
    return {
      hasan: trees[0] ? unitOf(trees[0], 'حسن') : null, essam: trees[0] ? unitOf(trees[0], 'عصام') : null, jamil: trees[1] ? unitOf(trees[1], 'جميل') : null,
      khalid: trees[1] ? { ...unitOf(trees[1], 'خالد'), leaf: leafNamed(trees[1], ['خالد', 'عهود']) } : null,
    };
  });
  const hw = couples.hasan?.wives?.[0];
  check(couples.hasan && couples.hasan.wives.length === 1 && hw.name === 'إلهام' && Math.abs(hw.gap) < 1.5 && hw.ring && /زوجة حسن/.test(hw.label || '') && hw.tab === '0' && hw.branches >= 1 && hw.after, W, `the couple capsule حسن / إلهام: ${JSON.stringify(couples.hasan)}`);
  const z = couples.essam?.wives?.[0];
  check(couples.essam && couples.essam.wives.length === 1 && z.name === 'زلفى' && z.gap > 3 && z.gap < 9 && !z.ring && /طليقة عصام/.test(z.label || '') && z.tab === '0' && z.branches >= 1, W, `عصام / زلفى, whose marriage ended: ${JSON.stringify(couples.essam)}`);
  const jw = couples.jamil?.wives || [];
  // (the first wife read first, on his right — or both on his top edge, she on the right —, the second after her)
  check(couples.jamil && jw.length === 2 && !jw[0].after && jw[1].after && jw[0].above === jw[1].above && jw.every((w) => Math.abs(w.gap) < 1.5 && w.branches >= 1 && /زوجة/.test(w.label || ''))
    && couples.jamil.h > Math.min(...couples.jamil.tags.filter((x) => Math.abs(x - couples.jamil.h) > 0.5)), W, `the two-wife unit of جميل: ${JSON.stringify(couples.jamil)}`);
  const kw = couples.khalid?.wives?.[0];
  check(couples.khalid?.k && !couples.khalid.leaf && couples.khalid.wives.length === 1 && kw.name === 'عهود' && Math.abs(kw.gap) < 1.5 && kw.ring && kw.after && /زوجة خالد/.test(kw.label || '') && kw.tab === '0', W, `the couple خالد / عهود (no children on the tree): ${JSON.stringify(couples.khalid)}`);
  // The wives of the man at the top of the trunk: up the stem it grows on as — محمد علي (آل محمود) and his five, one unit
  // (data-unit: his trunk name's key), each «زوجة محمد علي …», read and tabbed after him; each son grows from his own
  // mother's pill (حسين from «؟» — his mother's name not recorded —, جميل from علوية).
  // آل البيت: لجين on her husband محمد's trunk, and فيصل's wood out of her pill.
  const trunkUnits = await page.evaluate(() => {
    const mahmoud = document.querySelectorAll('.ht-tree:not(.ht-special) .ht-svg')[1];
    const special = document.querySelector('.ht-tree.ht-special .ht-svg');
    const order = (svg) => [...svg.querySelectorAll('[tabindex="0"]')].map((g) => g.getAttribute('data-k'));
    const pills = [...mahmoud.querySelectorAll('.ht-pill.is-trunk')];
    const keyOf = (svg, sel, name) => [...svg.querySelectorAll(sel)].find((g) => g.querySelector('.ht-tag-text, .ht-leaf-text')?.textContent === name)?.getAttribute('data-k');
    const fromOf = (svg, k) => [...svg.querySelectorAll('.ht-wood path')].find((p) => p.getAttribute('data-to') === k)?.getAttribute('data-from');
    const lujain = special && [...special.querySelectorAll('.ht-pill.is-trunk')].find((g) => /^لجين/.test(g.getAttribute('aria-label') || ''));
    return {
      n: pills.length, units: [...new Set(pills.map((g) => g.getAttribute('data-unit')))],
      labels: pills.map((g) => g.getAttribute('aria-label')), tabs: pills.map((g) => g.getAttribute('tabindex')),
      order: (() => { const o = order(mahmoud); const i = o.indexOf('t0'); return pills.map((g) => o.indexOf(g.getAttribute('data-k')) - i); })(),
      hussein: fromOf(mahmoud, keyOf(mahmoud, '.ht-tag.ht-gen-1', 'حسين')), unknown: pills.find((g) => g.querySelector('.ht-tag-text')?.textContent === '؟')?.getAttribute('data-k'),
      jamil: fromOf(mahmoud, keyOf(mahmoud, '.ht-tag.ht-gen-1', 'جميل')), alawiya: pills.find((g) => /^علوية/.test(g.getAttribute('aria-label') || ''))?.getAttribute('data-k'),
      lujain: lujain?.getAttribute('data-k') || null, faisal: special && fromOf(special, keyOf(special, '.ht-item', 'فيصل')),
      above: (() => { const n = mahmoud.querySelector('[data-k="t0"] text')?.getBoundingClientRect(); return !!n && pills.every((g) => g.getBoundingClientRect().bottom < n.top); })(),
    };
  });
  const tu = trunkUnits;
  check(tu.above, W, `محمد علي's wives do not stand above his name: ${JSON.stringify(tu)}`);
  check(tu.n === 5 && tu.units.join() === 't0' && tu.labels.every((x) => /زوجة محمد علي/.test(x || '')) && tu.tabs.every((x) => x === '0') && tu.order.join() === '1,2,3,4,5', W, `محمد علي's wives on the trunk: ${JSON.stringify(tu)}`);
  check(tu.unknown && tu.hussein === tu.unknown && tu.alawiya && tu.jamil === tu.alawiya, W, `the sons of the trunk's wives grow from their mothers' pills: ${JSON.stringify(tu)}`);
  check(tu.lujain && tu.faisal === tu.lujain, W, `آل البيت: لجين on the trunk, فيصل from her: ${JSON.stringify(tu)}`);
  await shot(page, 'home-trees-1b-couples');
  await tapChips(page, 'wives');
  check(await page.locator('.ht-leaf:not(.ht-c-man)').count() === 0, W, 'options do not switch off');
  // «أبناء البنات»: the children of the family's daughters, every one of them (one generation: theirs belong to their own
  // fathers' trees), on the branch of their mother: a daughter with children is a name tag. The counts of the family stay as
  // they are, with the daughters' children after them. With «الأزواج» too, her husband's half is read before hers;
  // زلفى's children (آل البيت), of two marriages, grow each out of their own father's half.
  const counts = () => page.locator('.ht-count').allInnerTexts();
  const before = await counts();
  const grand = page.locator('.ht-chip[data-cat="grand"]');
  check(await page.locator('.ht-chip[data-cat]').count() === 3 && /أبناء البنات/.test(await grand.innerText()) && await grand.getAttribute('aria-pressed') === 'false', W, `the option «أبناء البنات»: ${(await page.locator('.ht-chip').allInnerTexts()).join(' | ')}`);
  await tapChips(page, 'grand');
  check(await grand.getAttribute('aria-pressed') === 'true' && await page.evaluate(() => localStorage.getItem('gft.hometree.grand')) === '1', W, '«أبناء البنات» is not remembered');
  const withThem = await counts();
  check(before.length >= 3 && before.every((c, i) => withThem[i].startsWith(`${c} · `) && /أبناء البنات/.test(withThem[i].slice(c.length))), W, `the counts of the trees with «أبناء البنات»: ${withThem.join(' | ')}, before: ${before.join(' | ')}`);
  const kinOf = () => page.locator('.ht-tree').evaluateAll((trees) => trees.map((tree) => {
    const keyOf = (sel, name) => [...tree.querySelectorAll(sel)].find((g) => g.querySelector('title').textContent.split(' ')[0] === name)?.dataset.k;
    const box = (g) => g.querySelector('.ht-tag-bg').getBoundingClientRect();
    const mothers = [...tree.querySelectorAll('.ht-tag.ht-c-daughter')];
    return {
      head: tree.dataset.head, kin: tree.querySelectorAll('.ht-leaf.ht-c-kin').length, mothers: mothers.length, bare: tree.querySelectorAll('.ht-leaf.ht-c-daughter').length,
      husbands: tree.querySelectorAll('.ht-pill.ht-c-husband').length,
      // (one husband: his half on the side read first — or, upright, above hers —, and reached before hers with Tab; several: after her)
      order: mothers.every((m) => {
        const hs = [...tree.querySelectorAll(`.ht-pill.ht-c-husband[data-unit="${m.dataset.k}"]`)];
        const [h] = hs;
        if (hs.length !== 1) return hs.every((x) => m.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING);
        return h.nextElementSibling === m && (box(h).left > box(m).left + 1 || box(h).top < box(m).top - 1);
      }),
      // (a ring for each marriage that has not ended)
      rings: mothers.every((m) => m.parentNode.querySelectorAll(`[data-k="${m.dataset.k}"] .ht-joint, [data-unit="${m.dataset.k}"] .ht-joint`).length
        === [...tree.querySelectorAll(`.ht-pill.ht-c-husband[data-unit="${m.dataset.k}"]`)].filter((h) => !/طليق/.test(h.getAttribute('aria-label'))).length),
      // (زلفى's: whom each one's branch grows out of)
      zulfa: Object.fromEntries(['علي', 'علياء', 'علاء', 'نوف'].map((x) => [x, tree.querySelector(`.ht-wood path[data-to="${keyOf('.ht-leaf.ht-c-kin', x)}"]`)?.getAttribute('data-from')])),
      hers: keyOf('.ht-tag.ht-c-daughter', 'زلفى'), isam: keyOf('.ht-pill.ht-c-husband', 'عصام'), abdulrahman: keyOf('.ht-pill.ht-c-husband', 'عبدالرحمن'),
    };
  }));
  const kin = await kinOf();
  const kinWant = [...familyTrees(G, { grand: true }).filter(hasCrown), ...homeSpecials(G, BASE_CONFIG, { grand: true })].map((f) => [f.head.id, f.stats.grand]);
  check(kinWant.every(([head, n]) => n > 0 && kin.find((x) => x.head === head)?.kin === n) && kin.every((x) => x.mothers > 0 && x.bare === 0 && x.husbands === 0), W, `the daughters' children: ${JSON.stringify(kin)}, ${JSON.stringify(kinWant)} in the data`);
  const zk = kin.find((x) => x.head === SP?.root.id);
  check(zk?.hers && Object.values(zk.zulfa).every((k) => k === zk.hers), W, `زلفى's children do not grow from her: ${JSON.stringify(zk)}`);
  await woodClear('«أبناء البنات»');
  await page.locator('.ht-tree .ht-tag.ht-c-daughter').first().click();
  await page.waitForSelector('.ht-pop', { timeout: 3000 });
  await page.keyboard.press('Escape');
  await tapChips(page, 'wives', 'daughters');
  await woodClear('every option');
  await viewersOpen('every option');
  const kin3 = await kinOf();
  check(kinWant.every(([head, n]) => kin3.find((x) => x.head === head)?.kin === n) && kin3.every((x) => x.husbands >= x.mothers && x.order && x.rings), W, `the daughters' husbands and children: ${JSON.stringify(kin3)}`);
  const zk3 = kin3.find((x) => x.head === SP?.root.id);
  check(zk3?.isam && zk3.abdulrahman && ['علي', 'علياء', 'علاء'].every((x) => zk3.zulfa[x] === zk3.isam) && zk3.zulfa['نوف'] === zk3.abdulrahman, W, `زلفى's children do not grow each from their own father: ${JSON.stringify(zk3)}`);
  const over3 = await page.evaluate(OVERLAPS);
  check(over3.length >= 3 && over3.every((x) => !x.length), W, `overlapping leaves / tags with every option on: ${JSON.stringify(over3)}`);
  await shot(page, 'home-trees-1c-every-option');
  await load(page, '#/');
  check((await page.locator('.ht-chip[data-cat]').evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-pressed')))).join() === 'true,true,true', W, 'the three options are lost after a reload');
  // The same checks in English (the trees are laid out again, with other names), every option on — in a context of its own:
  // this one's start-up script puts every page it loads back into Arabic.
  {
    const enContext = await newContext(browser, { lang: 'en', width: 1280, height: 800, storage: { 'gft.hometree.wives': '1', 'gft.hometree.daughters': '1', 'gft.hometree.grand': '1' } });
    await serveBaseConfig(enContext);
    const arPage = page;
    page = await enContext.newPage();
    const enProblems = watch(page);
    await load(page, '#/');
    check(await page.evaluate(() => document.documentElement.lang) === 'en' && (await page.locator('.ht-name').first().innerText()).includes('tree'), W, 'the English check is not in English');
    await woodClear('English, every option');
    // (each former wife and husband, a gap from the family's own and from the next one, and no ring: زلفى and عصام on two trees, عبدالرحمن)
    const former = await page.locator('.ht-pill[aria-label*="former wife of"], .ht-pill[aria-label*="former husband of"]').evaluateAll((gs) => gs.map((g) => {
      const box = (x) => x.querySelector('.ht-tag-bg').getBoundingClientRect();
      const a = box(g);
      const others = [...g.ownerSVGElement.querySelectorAll(`[data-k="${g.dataset.unit}"], [data-unit="${g.dataset.unit}"]`)].filter((x) => x !== g).map(box);
      return [g.querySelector('title').textContent, Math.min(...others.map((b) => Math.max(a.left - b.right, b.left - a.right, a.top - b.bottom, b.top - a.bottom))), g.querySelectorAll('.ht-joint').length];
    }));
    check(former.length === 3 && former.every(([, gap, rings]) => gap > 3 && gap < 9 && !rings), W, `marriages that ended, on the trees: ${JSON.stringify(former)}`);
    // A window made as narrow as a phone, and wide again: every tree is laid out for the screen it is on, and keeps the rules.
    const laid = () => page.locator('.ht-tree').evaluateAll((trees) => trees.map((x) => [x.dataset.fit, x.querySelector('.ht-svg')?.getAttribute('viewBox')]));
    const laidFor = (phone) => page.waitForFunction((p) => [...document.querySelectorAll('.ht-tree')].every((x) => x.dataset.fit && (x.dataset.fit === 'phone') === p), phone, { timeout: 8000 }).catch(() => {});
    const wide = await laid();
    await page.setViewportSize({ width: 390, height: 844 });
    await laidFor(true);
    const slim = await laid();
    check(slim.length === wide.length && slim.every(([fit, box], i) => fit === 'phone' && box !== wide[i][1]), W, `the page narrowed to 390 px: ${JSON.stringify(slim)}, before: ${JSON.stringify(wide)}`);
    const slimRules = await page.evaluate(TREE_RULES);
    check(slimRules.length >= 3 && slimRules.every(([, x]) => !Object.keys(x).length), W, `the rules of the trees (narrowed to 390 px): ${JSON.stringify(slimRules)}`);
    await page.setViewportSize({ width: 1280, height: 800 });
    await laidFor(false);
    check(JSON.stringify(await laid()) === JSON.stringify(wide), W, `the page made wide again: ${JSON.stringify(await laid())}, before: ${JSON.stringify(wide)}`);
    problemsOf(W, enProblems);
    await enContext.close();
    page = arPage;
  }
  await page.evaluate(() => { localStorage.setItem('gft.lang', 'ar'); for (const c of ['wives', 'daughters', 'grand']) localStorage.setItem(`gft.hometree.${c}`, '0'); });
  await load(page, '#/');
  check(await page.locator('.ht-leaf:not(.ht-c-man)').count() === 0 && (await page.locator('.ht-name').first().innerText()).includes('شجرة'), W, 'back to Arabic, men only');
  // Popover by pointer.
  const tag = page.locator('.ht-tree:not(.ht-special)').first().locator('.ht-tag').first();
  await tag.click();
  await page.waitForSelector('.ht-pop', { timeout: 3000 });
  const links = await page.locator('.ht-pop a').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  check(links.some((x) => /^#\/p\//.test(x)) && links.some((x) => new RegExp(`^#/tree/${branches[0].person.id}\\?focus=`).test(x)), W, `popover links: ${links.join(' ')}`);
  await shot(page, 'home-trees-2-popover');
  await page.keyboard.press('Escape');
  check(await page.locator('.ht-pop').count() === 0, W, 'Esc does not close the popover');
  // (it stands at the name it belongs to, wherever that is on the tree)
  const popsAt = async (scope) => {
    // (of the names on the screen: the one nearest its right edge, one in the middle, the one nearest its left)
    const keys = await page.locator(`${scope} .ht-tag`).evaluateAll((gs, viewer) => {
      const r = viewer ? document.querySelector('.ht-viewer-surface').getBoundingClientRect() : { top: -1e9, bottom: 1e9, left: 0, right: innerWidth };
      const at = gs.map((g) => ({ k: g.dataset.k, b: g.querySelector('.ht-tag-bg').getBoundingClientRect() })).filter(({ b }) => b.top > r.top && b.bottom < r.bottom && b.left > r.left && b.right < r.right).sort((p, q) => q.b.right - p.b.right).map((x) => x.k);
      return [at[0], at[at.length >> 1], at[at.length - 1]];
    }, /viewer/.test(scope));
    for (const k of keys) {
      await page.locator(`${scope} .ht-tag[data-k="${k}"]`).click();
      await page.waitForSelector(`${scope} .ht-pop`, { timeout: 3000 });
      const at = await page.evaluate(POP_AT, scope);
      check(at?.k === k && at.at && at.gap > -8 && at.gap < 24, W, `the popover of name ${k} (${scope}): ${JSON.stringify(at)}`);
      await page.keyboard.press('Escape');
    }
  };
  await popsAt(`.ht-tree[data-head="${await page.locator('.ht-tree:not(.ht-special)').first().getAttribute('data-head')}"]`);
  // Keyboard: Enter on a focused tag opens the popover with focus inside; Esc returns focus to the tag.
  await tag.focus();
  await page.keyboard.press('Enter');
  await page.waitForSelector('.ht-pop', { timeout: 3000 });
  check(await page.evaluate(() => !!document.activeElement?.closest('.ht-pop')), W, 'keyboard: focus is not in the popover');
  await page.keyboard.press('Escape');
  check(await page.evaluate(() => document.activeElement?.classList.contains('ht-tag')), W, 'keyboard: Esc does not return focus to the tag');
  // Viewer.
  await page.locator('.ht-tree:not(.ht-special) .ht-enlarge').first().click();
  await page.waitForSelector('dialog.ht-viewer[open]', { timeout: 3000 });
  check(await page.locator('dialog.ht-viewer .ht-leaf').count() > 0, W, 'the viewer shows no tree');
  check(await page.locator('dialog.ht-viewer .ht-viewer-bar .ht-gens').count() === 1, W, 'the viewer header has no generations key');
  await popsAt('dialog.ht-viewer');
  await page.locator('dialog.ht-viewer button[aria-label="تكبير"]').click();
  // A name cut by the viewer's edge: a click on what is seen of it opens that very person, and the tree stays where it is.
  {
    const surface = await page.locator('dialog.ht-viewer .ht-viewer-surface').boundingBox();
    const boxes = await page.locator('dialog.ht-viewer .ht-tag').evaluateAll((gs) => gs.map((g) => { const r = g.querySelector('.ht-tag-bg').getBoundingClientRect(); return { k: g.dataset.k, x: r.left + r.width / 2, y: r.top, h: r.height }; }));
    const down = (b) => surface.y - b.h / 2 - b.y; // (how far down the tree is drawn for the edge to cut it in two)
    const b = boxes.filter((q) => q.x > surface.x + 40 && q.x < surface.x + surface.width - 40).reduce((p, q) => (Math.abs(down(q)) < Math.abs(down(p)) ? q : p));
    const [x, y] = [surface.x + surface.width / 2, surface.y + surface.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + down(b), { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(100);
    const place = () => page.locator(`dialog.ht-viewer .ht-tag[data-k="${b.k}"] .ht-tag-bg`).evaluate((g) => { const r = g.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom), Math.round(r.left + r.width / 2)]; });
    const cutAt = await place();
    if (check(cutAt[0] < surface.y - 3 && cutAt[1] > surface.y + 5, W, `the viewer: no name cut by its top edge to click on (${cutAt} at ${Math.round(surface.y)})`)) {
      await page.mouse.click(cutAt[2], (surface.y + cutAt[1]) / 2);
      await page.waitForSelector('dialog.ht-viewer .ht-pop', { timeout: 3000 });
      const at = await page.evaluate(POP_AT, 'dialog.ht-viewer');
      check(at?.k === b.k && (await place()).join() === cutAt.join(), W, `the viewer: a click on a name cut by its edge opened ${JSON.stringify(at)}, and the tree moved from ${cutAt} to ${await place()}`);
      await page.keyboard.press('Escape');
    }
  }
  await page.keyboard.press('Escape');
  check(await page.locator('dialog.ht-viewer').count() === 0, W, 'Esc does not close the viewer');
  // «شجرة السادة آل البيت», drawn by the same engine: its own title and count; every man of its line a name on a trunk,
  // a leaf or a tag (counted against the data — none grouped, no link cards); a base trunk forking into the trunks of
  // الحسن and الحسين, الحسين's forking again (three trunks with crowns); علي and فاطمة one couple box in the men's blue
  // at the top of the base, whatever the options; the Imams' numbers (Arabic-Indic digits) on their names; nothing
  // overlapping or cut off.
  if (check(SP, W, 'config.json "specialTrees": no special tree found in the data')) {
    const spTree = page.locator('.ht-tree.ht-special');
    await spTree.scrollIntoViewIfNeeded();
    const spOf = () => spTree.evaluate((tree) => {
      const svg = tree.querySelector('.ht-svg');
      const vb = svg.viewBox.baseVal;
      const toView = svg.getCTM().inverse();
      const inView = (el) => {
        const b = el.getBBox();
        const m = toView.multiply(el.getCTM());
        return [[b.x, b.y], [b.x + b.width, b.y + b.height]].map(([x, y]) => new DOMPoint(x, y).matrixTransform(m))
          .every((q) => q.x >= vb.x - 0.5 && q.x <= vb.x + vb.width + 0.5 && q.y >= vb.y - 0.5 && q.y <= vb.y + vb.height + 0.5);
      };
      const halves = [...svg.querySelectorAll('.ht-couple-half')];
      const fill = (g) => getComputedStyle(g.querySelector('.ht-tag-bg')).fill;
      const male = getComputedStyle(document.documentElement).getPropertyValue('--male').trim();
      const probe = document.createElement('i');
      probe.style.color = male;
      document.body.append(probe);
      const blue = getComputedStyle(probe).color;
      probe.remove();
      return {
        head: tree.dataset.head,
        title: tree.querySelector('.ht-name').textContent,
        count: tree.querySelector('.ht-count').textContent,
        forks: svg.getAttribute('data-forks'),
        trunks: svg.querySelectorAll('.ht-wood .ht-trunk').length,
        names: svg.querySelectorAll('.ht-trunk-name').length,
        trunkNames: [...svg.querySelectorAll('.ht-trunk-name')].map((g) => g.querySelector('title').textContent),
        menLeaves: svg.querySelectorAll('.ht-leaf.ht-c-man, .ht-tag.ht-c-man').length,
        halves: halves.map((g) => [g.getAttribute('data-k'), g.querySelector('.ht-tag-text').textContent, fill(g) === blue]),
        couples: svg.querySelectorAll('.ht-couple').length,
        // (the top of each part: the couple box tops the base; each trunk of a fork its top name)
        topCouple: svg.querySelectorAll('.ht-couple.is-top').length,
        tops: [...svg.querySelectorAll('.ht-trunk-name.is-top title')].map((x) => x.textContent),
        nums: [...svg.querySelectorAll('.ht-num text')].map((x) => x.textContent),
        imams: [...svg.querySelectorAll('[data-k]')].map((g) => g.getAttribute('aria-label') || '').filter((x) => /^الإمام/.test(x)),
        links: svg.querySelectorAll('.hs-link').length + (/جيلاً/.test(svg.textContent) ? 1 : 0),
        root: [...svg.querySelectorAll('.ht-trunk-name.is-root text')].map((x) => x.textContent).join(' '),
        buttons: [...svg.querySelectorAll('.ht-trunk-name, .ht-couple-half, .ht-tag')].every((g) => g.getAttribute('role') === 'button' && g.getAttribute('tabindex') === '0' && g.getAttribute('aria-label')),
        clipped: [...svg.querySelectorAll('.ht-trunk-name text, .ht-couple-half .ht-tag-bg, .ht-leaf-shape, .ht-tag-bg')].filter((r) => !inView(r)).length,
        tall: svg.getBoundingClientRect().height > 680,
        // the side branch beside علي الهادي (a short family): الحسن العسكري a name tag (11) — he has a child, so not a leaf —
        // and محمد المهدي (12), a leaf or a name tag, on a twig of his; the trunk they grow from goes on up to أحمد صدقي
        branch: (() => {
          const [a, m] = [svg.querySelector('.ht-tag[data-num="11"]'), svg.querySelector(':is(.ht-leaf, .ht-tag)[data-num="12"]')];
          const twigs = [...svg.querySelectorAll('.ht-twig')];
          const stalk = a && twigs.find((t) => t.getAttribute('data-to') === a.dataset.k);
          const twig = a && m && twigs.find((t) => t.getAttribute('data-from') === a.dataset.k && t.getAttribute('data-to') === m.dataset.k);
          const from = stalk && svg.querySelector(`.ht-trunk-name[data-k="${stalk.getAttribute('data-from')}"]`);
          const trunk = from ? [...from.parentNode.querySelectorAll('.ht-trunk-name title')].map((x) => x.textContent) : [];
          return {
            names: [a, m].map((g) => g?.querySelector('title')?.textContent || ''),
            discs: [a, m].map((g) => g?.querySelector('.ht-num text')?.textContent || ''),
            twig: !!twig,
            from: from?.querySelector('title')?.textContent || '',
            trunk: [trunk[0] || '', trunk.length],
          };
        })(),
      };
    });
    const sp = await spOf();
    const digits = (n) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);
    const n = SP.imams.length;
    const men = specialMen(SP);
    // (under the title the line's men and women, as on every tree — not a count of the Imams)
    check(sp.head === SP.root.id && sp.title === 'شجرة السادة آل البيت' && sp.count === `${men.size} رجلاً · ${specialWomen(SP, men).size} امرأة`, W, `special tree card: ${JSON.stringify([sp.head, sp.title, sp.count])}`);
    // (and so does its screen-reader summary: from its root, its men and women — no generations, no count of the Imams)
    const spSum = await page.locator('.sr-only p').filter({ hasText: 'شجرة السادة آل البيت:' }).first().textContent().catch(() => '');
    check(spSum.includes(`وتضمّ ${men.size} رجلاً و${specialWomen(SP, men).size} امرأة.`) && !/جيل|إمام/.test(spSum), W, `the summary of «شجرة السادة آل البيت»: ${spSum}`);
    // every man of the line: the trunks' names (فاطمة's row is the couple box), علي's half of it, the men's leaves and tags
    const drawnMen = sp.names + sp.halves.filter(([k]) => /h$/.test(k)).length + sp.menLeaves;
    check(men.size === 117 && drawnMen === men.size, W, `the men of «شجرة السادة آل البيت»: ${drawnMen} drawn for ${men.size} in the data (${sp.names} names, ${sp.menLeaves} leaves)`);
    check(['أحمد صدقي', 'علي العريضي', 'جعفر الزكي', 'موسى الكاظم', 'جعفر الصادق', 'الحسن المجتبى', 'إدريس الأكبر', 'أحمد المهاجر'].every((x) => sp.trunkNames.some((t) => t.startsWith(x))), W, `names on the trunks: ${sp.trunkNames.slice(0, 8).join(' | ')}…`);
    // three trunks with crowns (الحسن … محمد الزواوي; موسى الكاظم … أحمد صدقي; علي العريضي … عبدالله) and the trunk of
    // الحسين up to جعفر الصادق carrying the last two: five trunk pieces with the base
    const topsOk = sp.tops.length === 4 && ['محمد', 'جعفر الصادق', 'أحمد صدقي', 'عبدالله'].every((x) => sp.tops.some((t) => t.startsWith(x)));
    check(sp.forks === '3' && sp.trunks === 5 && topsOk, W, `the forks: data-forks=${sp.forks} (3 trunks with crowns), ${sp.trunks} trunk pieces (5), the tops of the trunks: ${sp.tops.join(' | ')}`);
    check(sp.couples === 1 && sp.topCouple === 1 && sp.halves.length === 2 && sp.halves.every((x) => x[2]) && /علي بن أبي طالب/.test(sp.halves[0][1]) && /فاطمة الزهراء/.test(sp.halves[1][1]), W, `the blue علي | فاطمة box: ${JSON.stringify(sp.halves)}`);
    check(n === 12 && JSON.stringify([...sp.nums].sort()) === JSON.stringify(SP.imams.map((x) => digits(x.n)).sort()), W, `the Imams' numbers: ${sp.nums.join(' ')}`);
    check(/^الإمام الأول، علي بن أبي طالب/.test(sp.imams.find((x) => /الأول/.test(x)) || '') && sp.imams.some((x) => /^الإمام الرابع، علي السجاد/.test(x)) && sp.imams.some((x) => /^الإمام العاشر، علي الهادي/.test(x)), W, `screen-reader labels of the Imams: ${sp.imams.join(' | ')}`);
    check(sp.links === 0, W, 'link cards («إلى … — N جيلاً») are still drawn');
    const br = sp.branch;
    check(/^الحسن العسكري/.test(br.names[0]) && /^محمد المهدي/.test(br.names[1]) && br.discs.join(' ') === '١١ ١٢' && br.twig && /^علي الهادي/.test(br.from) && /^أحمد صدقي/.test(br.trunk[0]) && br.trunk[1] === 32, W, `the side branch beside علي الهادي (العسكري ١١ → المهدي ١٢), the trunk on up to أحمد صدقي: ${JSON.stringify(br)}`);
    check(sp.root.includes('محمد') && sp.root.includes('صلى الله عليه') && sp.buttons, W, `the trunk «${sp.root}» / every name a button`);
    check(sp.clipped === 0 && sp.tall, W, `special tree: ${sp.clipped} cut off; a tall card: ${sp.tall}`);
    check(await page.locator(`.ht-other[data-head="${SP.root.id}"]`).count() === 0 && !/عائلة محمد/.test(await page.locator('.home-trees').innerText()), W, 'the plain family «السادة آل البيت» is named again under «عائلات أخرى» (or a «عائلة محمد» title)');
    await shot(page, 'home-trees-4-special');
    // The blue box stays with every option (علي and فاطمة are not wives' or daughters' leaves).
    await tapChips(page, 'wives', 'daughters', 'grand');
    const both = await spOf();
    check(both.halves.length === 2 && both.topCouple === 1 && both.halves.every((x) => x[2]) && both.names === sp.names && both.forks === '3' && both.trunks === 5 && both.clipped === 0, W, `with every option: the box ${JSON.stringify(both.halves)}, ${both.names} names, ${both.clipped} cut off`);
    await tapChips(page, 'wives', 'daughters', 'grand');
    // A name opens the popover there: «الإمام الرابع», his profile, the detailed tree from the root focused on him.
    await spTree.locator('[data-k][aria-label^="الإمام الرابع"]').click();
    await page.waitForSelector('.ht-special .ht-pop', { timeout: 3000 });
    const four = SP.imams.find((x) => x.n === 4).p.id;
    const popLinks = await page.locator('.ht-pop a').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
    check(/الإمام الرابع/.test(await page.locator('.ht-pop .ht-pop-role').innerText().catch(() => '')) && popLinks.includes(`#/p/${four}`) && popLinks.includes(`#/tree/${SP.root.id}?focus=${four}`), W, `special tree popover: ${popLinks.join(' ')}`);
    await page.keyboard.press('Escape');
    // The side branch's leaves open theirs too: «الإمام الحادي عشر», «الإمام الثاني عشر».
    for (const [num, role] of [[11, 'الإمام الحادي عشر'], [12, 'الإمام الثاني عشر']]) {
      await spTree.locator(`.ht-leaf[data-num="${num}"], .ht-tag[data-num="${num}"]`).first().click();
      await page.waitForSelector('.ht-special .ht-pop', { timeout: 3000 }).catch(() => {});
      const id = SP.imams.find((x) => x.n === num).p.id;
      const links = await page.locator('.ht-pop a').evaluateAll((as) => as.map((a) => a.getAttribute('href'))).catch(() => []);
      check(new RegExp(role).test(await page.locator('.ht-pop .ht-pop-role').innerText().catch(() => '')) && links.includes(`#/p/${id}`), W, `the side branch: ${num}'s leaf does not open «${role}»`);
      await page.keyboard.press('Escape');
    }
    // فاطمة's half of the box: «زوجة علي …».
    await spTree.locator('.ht-couple-half:not([data-k$="h"])').click();
    await page.waitForSelector('.ht-special .ht-pop', { timeout: 3000 });
    check(/زوجة/.test(await page.locator('.ht-pop .ht-pop-role').innerText().catch(() => '')), W, 'فاطمة\'s popover does not name her as علي\'s wife');
    await page.keyboard.press('Escape');
    // Keyboard: Enter on علي's half of the box.
    await spTree.locator('[data-k][aria-label^="الإمام الأول"]').focus();
    await page.keyboard.press('Enter');
    await page.waitForSelector('.ht-special .ht-pop', { timeout: 3000 });
    check(await page.evaluate(() => !!document.activeElement?.closest('.ht-pop')) && /الإمام الأول/.test(await page.locator('.ht-pop .ht-pop-role').innerText().catch(() => '')), W, 'special tree: Enter does not open «الإمام الأول»\'s popover with the focus in it');
    await page.keyboard.press('Escape');
    // «تكبير»: the viewer in the special tree's colours, every leaf a target there: الحسن العسكري (11) → the detailed tree.
    await spTree.locator('.ht-enlarge').click();
    await page.waitForSelector('dialog.ht-viewer.ht-special[open]', { timeout: 3000 });
    await page.waitForTimeout(200);
    check(await page.locator('dialog.ht-viewer .ht-num').count() === n && await page.locator('dialog.ht-viewer .ht-trunk-name').count() === sp.names, W, 'the viewer does not show the special tree');
    await page.locator('dialog.ht-viewer button[aria-label="ملاءمة الشاشة"]').click();
    const eleven = SP.imams.find((x) => x.n === 11).p.id;
    await page.locator('dialog.ht-viewer [data-k][aria-label^="الإمام الحادي عشر"]').click();
    await page.waitForSelector('dialog.ht-viewer .ht-pop', { timeout: 3000 });
    await page.locator('dialog.ht-viewer .ht-pop a', { hasText: 'عرض في الشجرة المفصّلة' }).click();
    await page.waitForTimeout(500);
    check(await page.evaluate(() => location.hash) === `#/tree/${SP.root.id}?focus=${eleven}` && await page.locator('dialog.ht-viewer').count() === 0, W, `special viewer: «عرض في الشجرة المفصّلة» → ${await page.evaluate(() => location.hash)}`);
  }
  // «من أنت؟»: the ring is on exactly that person, whether a name tag or a leaf.
  const everyone = (items) => items.flatMap((it) => [it, ...everyone(it.children || [])]);
  const [someTag, someLeaf] = ['tag', 'leaf'].map((kind) => everyone(fams.find(hasCrown).items).find((it) => it.kind === kind).p);
  for (const [kind, p] of [['ht-tag', someTag], ['ht-leaf', someLeaf]]) {
    await page.evaluate((id) => localStorage.setItem('gft.me', JSON.stringify(id)), p.id);
    await load(page, '#/');
    const me = await page.evaluate((x) => ['.is-me', `.${x}.is-me`, '.ht-me-ring', '.is-me .ht-me-ring'].map((sel) => document.querySelectorAll(`.ht-tree ${sel}`).length), kind);
    await page.locator('.ht-tree .is-me').first().click();
    await page.waitForSelector('.ht-pop', { timeout: 3000 });
    const whose = await page.locator('.ht-pop a').first().getAttribute('href');
    check(me.join() === '1,1,1,1' && whose === `#/p/${p.id}`, W, `the ring of «من أنت؟» (${p.name.ar}, ${kind}): ${me} (is-me, as such, rings, on it), on ${whose}`);
    await page.keyboard.press('Escape');
  }
  // A name at the foot of the window — of what is seen of the page there — opens its popover over itself, all its links in
  // sight, and the page stays where it is; the highest name of a tree, with no room over it on its card, opens it under itself,
  // and the page moves up for it.
  const popsInSight = async (label) => {
    const out = [];
    for (const [sel, up] of [['.ht-tag', false], ['.ht-leaf', true]]) {
      const [x, y, at] = await page.locator(`.ht-tree.is-selected ${sel}`).evaluateAll((gs, high) => {
        const box = (el) => el.getBoundingClientRect();
        const g = gs.reduce((p, q) => ((box(q).top < box(p).top) === high ? q : p));
        const bars = [...document.querySelectorAll('.main-nav, .draft-bar')].map(box).filter((b) => b.height && b.top > innerHeight / 2);
        scrollBy(0, box(g).bottom + 8 - Math.min(innerHeight, ...bars.map((b) => b.top)));
        return [box(g).left + box(g).width / 2, box(g).top + box(g).height / 2, scrollY];
      }, up);
      await page.mouse.click(x, y);
      await page.waitForSelector('.ht-pop', { timeout: 3000 });
      await grown(page, '.ht-pop');
      out.push(await page.evaluate((from) => {
        const [a, p] = ['.ht-tree [aria-expanded="true"]', '.ht-pop'].map((s) => document.querySelector(s).getBoundingClientRect());
        const seen = [...document.querySelectorAll('.ht-pop a')].map((l) => { const r = l.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('a') === l; });
        return { over: p.bottom < a.top, under: p.top > a.bottom, seen: seen.length >= 2 && seen.every(Boolean), moved: Math.round(scrollY - from) };
      }, at));
      await page.keyboard.press('Escape');
      // A double tap there (the page back where it was): when the page has moved, a link of the popover lies under the finger at its
      // second press, which is not for that link.
      await page.evaluate((to) => scrollTo(0, to), at);
      await page.mouse.click(x, y);
      const under = await page.evaluate(([px, py]) => !!document.elementFromPoint(px, py)?.closest('.ht-pop a'), [x, y]);
      await page.mouse.click(x, y);
      await page.waitForTimeout(150);
      Object.assign(out[out.length - 1], { under, stayed: await page.evaluate(() => location.hash) === '#/' });
      if (await page.locator('.ht-pop').count()) await page.keyboard.press('Escape');
    }
    const [low, high] = out;
    check(low.over && low.seen && !low.moved && low.stayed && high.seen && high.moved > 0, W, `${label}: a name at the window's foot, low and high on its tree: ${JSON.stringify(out)}`);
    check(high.under && high.stayed, W, `${label}: a double tap on a name whose popover moves the page: ${JSON.stringify(high)}`);
  };
  await popsInSight('desktop');
  problemsOf(W, problems);
  await context.close();
  // --- phone ---
  context = await newContext(browser, { lang: 'ar', width: 360, height: 740 });
  await serveBaseConfig(context);
  page = await context.newPage();
  problems = watch(page);
  await load(page, '#/');
  const visible = () => page.locator('.ht-tree').evaluateAll((els) => els.filter((e) => e.offsetParent !== null).map((e) => e.dataset.head));
  check((await visible()).length === 1, W, 'phone: more than one tree visible');
  const nCards = branches.length + specials.length;
  check(await page.locator('.ht-switch button').count() === (nCards > 1 ? nCards : 0), W, 'phone: the family switch does not list exactly the drawn families');
  if (branches.length > 1) {
    await page.locator(`.ht-switch button[data-head="${branches[1].person.id}"]`).click();
    check((await visible())[0] === branches[1].person.id, W, 'phone: the family switch does not change the tree');
    await page.locator(`.ht-switch button[data-head="${branches[0].person.id}"]`).click();
  }
  const svg = page.locator('.ht-tree.is-selected .ht-svg');
  await svg.scrollIntoViewIfNeeded();
  // A tap on a name opens its popover right there — no full-screen viewer, no zooming in.
  await page.locator('.ht-tree.is-selected .ht-tag').first().click();
  await page.waitForSelector('.ht-tree.is-selected .ht-pop', { timeout: 3000 });
  check(await page.locator('dialog.ht-viewer').count() === 0, W, 'phone: a tap on a name opened the viewer');
  await shot(page, 'home-trees-3a-phone-tap');
  await page.locator('.ht-tree.is-selected .ht-pop a', { hasText: 'فتح الصفحة الشخصية' }).click();
  await page.waitForSelector('.person-hero', { timeout: 4000 }).catch(() => {});
  check((await page.evaluate(() => location.hash)).startsWith('#/p/') && await page.locator('.person-hero').count() === 1, W, 'phone: «فتح الصفحة الشخصية» from a tapped name does not open the page');
  await load(page, '#/');
  await page.locator('.ht-tree.is-selected .ht-svg').scrollIntoViewIfNeeded();
  // a tap on the sky (no name): nothing opens
  await svg.click({ position: { x: 6, y: 6 } });
  await page.waitForTimeout(200);
  check(await page.locator('dialog.ht-viewer').count() === 0 && await page.locator('.ht-pop').count() === 0, W, 'phone: a tap on the sky opened something');
  // «تكبير» opens the viewer
  /** A name tag that is on the screen of the open viewer. */
  const tagInView = async () => page.locator(`dialog.ht-viewer .ht-tag[data-k="${await page.locator('dialog.ht-viewer .ht-tag').evaluateAll((gs) => {
    const s = document.querySelector('.ht-viewer-surface').getBoundingClientRect();
    return gs.find((g) => { const b = g.getBoundingClientRect(); return b.left > s.left && b.right < s.right && b.top > s.top && b.bottom < s.bottom; })?.dataset.k;
  })}"]`);
  await page.locator('.ht-tree.is-selected .ht-enlarge').click();
  await page.waitForSelector('dialog.ht-viewer[open]', { timeout: 3000 });
  await page.waitForTimeout(200);
  await (await tagInView()).click();
  await page.waitForSelector('dialog.ht-viewer .ht-pop', { timeout: 3000 });
  await shot(page, 'home-trees-3-phone-viewer');
  await page.keyboard.press('Escape');
  check(await page.locator('dialog.ht-viewer[open]').count() === 1 && await page.locator('.ht-pop').count() === 0, W, 'phone: first Esc should close only the popover');
  await page.keyboard.press('Escape');
  check(await page.locator('dialog.ht-viewer').count() === 0, W, 'phone: second Esc does not close the viewer');
  const over = await overflowAt(page);
  check(!over, W, `phone: horizontal overflow after the viewer — ${over}`);
  // Following a link from the viewer's popover opens that page IN FRONT: the viewer closes by itself.
  for (const [label, route] of [['فتح الصفحة الشخصية', '#/p/'], ['عرض في الشجرة المفصّلة', '#/tree/']]) {
    await load(page, '#/');
    await page.waitForSelector('.ht-tree.is-selected .ht-svg');
    await page.locator('.ht-tree.is-selected .ht-enlarge').scrollIntoViewIfNeeded();
    await page.locator('.ht-tree.is-selected .ht-enlarge').click();
    await page.waitForSelector('dialog.ht-viewer[open]', { timeout: 3000 });
    await page.waitForTimeout(200);
    await (await tagInView()).click();
    await page.waitForSelector('dialog.ht-viewer .ht-pop', { timeout: 3000 });
    await page.locator('dialog.ht-viewer .ht-pop a', { hasText: label }).click();
    await page.waitForTimeout(500);
    const hash = await page.evaluate(() => location.hash);
    check(hash.startsWith(route), W, `phone: «${label}» in the viewer went to ${hash}`);
    check(await page.locator('dialog.ht-viewer').count() === 0, W, `phone: the viewer stays in front after «${label}»`);
    check(!(await page.evaluate(() => document.body.classList.contains('modal-open'))), W, `phone: the page stays locked (modal-open) after «${label}»`);
    if (route === '#/p/') check(await page.locator('.person-hero').count() === 1 && await page.locator('.person-hero').isVisible(), W, 'phone: the person page is not shown after «فتح الصفحة الشخصية»');
  }
  // THE CARD: on a phone every tree is fitted to the width of its card (as tall as that needs, never more than 1.5× its own
  // size): each family on the switch, as wide as its card or 1.5× its width in tree units — with every option on, too.
  for (const on of [[], ['wives', 'daughters', 'grand']]) {
    await load(page, '#/');
    await tapChips(page, ...on);
    for (const head of await page.locator('.ht-switch button').evaluateAll((bs) => bs.map((b) => b.dataset.head))) {
      await page.locator(`.ht-switch button[data-head="${head}"]`).click();
      const [w, room, vbw] = await page.locator('.ht-tree.is-selected .ht-svg').evaluate((svg) => [svg.getBoundingClientRect().width, svg.parentElement.clientWidth, svg.viewBox.baseVal.width]);
      check(Math.abs(w - Math.min(room, vbw * 1.5)) < 2, W, `phone: the tree ${head} is not fitted to its card's width (${Math.round(w)} of ${Math.round(room)}, ${Math.round(vbw)} units)`);
    }
    const rules = await page.evaluate(TREE_RULES);
    check(rules.length >= 3 && rules.every(([, x]) => !Object.keys(x).length), W, `phone: the rules of the trees (${on.length ? 'every option' : 'men only'}): ${JSON.stringify(rules)}`);
    await page.setViewportSize({ width: 390, height: 844 });
    await viewersOpen(`phone, ${on.length ? 'every option' : 'men only'}`);
    await page.setViewportSize({ width: 360, height: 740 });
    if (on.length) {
      await page.locator('.ht-switch button').first().click();
      await page.locator('.ht-tree.is-selected .ht-svg').scrollIntoViewIfNeeded();
      await page.waitForTimeout(1200); // (the wood has grown)
      await shot(page, 'home-trees-3b-phone-every-option');
      await tapChips(page, ...on);
    }
  }
  // The phone turned while the viewer is open: the tree is placed again by the same rule — once the reader has zoomed, what is
  // in the middle stays there, as big as it is. The page under it has drawn its trees again meanwhile: when the viewer closes,
  // its tree is the one shown, with the focus on its «تكبير».
  {
    const { id } = branches[branches.length - 1].person;
    const tree = page.locator(`.ht-tree[data-head="${id}"]`);
    await page.locator(`.ht-switch button[data-head="${id}"]`).click();
    const card = await cardScale(tree);
    await tree.locator('.ht-enlarge').click();
    await page.waitForSelector('dialog.ht-viewer[open]', { timeout: 3000 });
    await page.setViewportSize({ width: 740, height: 360 });
    await page.waitForTimeout(200);
    const turned = await page.evaluate(VIEWER_AT);
    check(opensWell(turned, card), W, `the phone turned with the viewer open: ${JSON.stringify(turned)}`);
    await page.mouse.move(300, 200);
    await page.mouse.wheel(0, -200);
    await page.waitForFunction((s) => new DOMMatrix(document.querySelector('.ht-viewer-canvas').style.transform).a > s * 1.05, turned.scale, { timeout: 3000 }).catch(() => {});
    const zoomed = await page.evaluate(VIEWER_AT);
    await page.setViewportSize({ width: 360, height: 740 });
    await page.waitForTimeout(200);
    const back = await page.evaluate(VIEWER_AT);
    check(zoomed.scale > turned.scale * 1.1 && Math.abs(back.scale - zoomed.scale) < 0.01 && back.middle.every((x, i) => Math.abs(x - zoomed.middle[i]) < 1.5), W, `the phone turned back after a zoom: ${JSON.stringify([zoomed, back])}`);
    // (as small as it goes on the phone lying down: never smaller than it goes on the phone held up, once it is)
    await page.setViewportSize({ width: 740, height: 360 });
    await page.waitForTimeout(200);
    for (let i = 0; i < 12; i++) await page.locator('dialog.ht-viewer button[aria-label="تصغير"]').click();
    const small = await page.evaluate(VIEWER_AT);
    await page.setViewportSize({ width: 360, height: 740 });
    await page.waitForTimeout(200);
    const up = await page.evaluate(VIEWER_AT);
    const least = Math.min(up.whole * 0.96, 1) * 0.7;
    check(small.scale < least - 0.01 && Math.abs(up.scale - least) < 0.01, W, `the phone held up again with the tree as small as it goes: ${JSON.stringify([small, up])}`);
    await page.keyboard.press('Escape');
    check((await visible()).join() === id && await tree.locator('.ht-enlarge').evaluate((b) => b === document.activeElement), W, `the viewer closed after the phone was turned: ${await visible()} shown, the focus on ${await page.evaluate(() => document.activeElement?.className)}`);
  }
  // On paper every family has its tree, as it is laid out on the screen — those the phone has not drawn yet, too —, each on a
  // page of its own.
  {
    await page.evaluate(() => { globalThis.requestIdleCallback = () => 0; }); // (the phone finds no time to draw them)
    await page.locator('.ht-chip[data-cat="wives"]').click();
    await treesDrawn(page);
    const held = await page.locator('.ht-tree.is-pending').count();
    const box = await page.locator('.ht-tree.is-selected .ht-svg').getAttribute('viewBox');
    const paper = await page.pdf({ format: 'A5' });
    const pages = paper.toString('latin1').match(/\/Type\s*\/Page\b/g).length;
    const printed = await page.locator('.ht-tree').evaluateAll((ts) => ts.map((x) => x.dataset.fit || 'nothing'));
    check(held === nCards - 1 && printed.length === nCards && printed.every((x) => x === 'phone') && box === await page.locator('.ht-tree.is-selected .ht-svg').getAttribute('viewBox') && pages > nCards, W, `on paper: ${printed} (${held} not drawn yet before), ${pages} pages`);
    await page.emulateMedia({ media: 'print' });
    const styles = await page.locator('.ht-tree').evaluateAll((ts) => ts.map((x) => { const s = getComputedStyle(x); return [s.display, s.breakBefore, getComputedStyle(x.querySelector('.ht-svg')).animationName].join(); }));
    check(styles.every((x) => x === 'block,page,none'), W, `the trees on paper: ${styles.join(' | ')}`);
    await page.emulateMedia({ media: null });
    // (with a popover open, or a tree on the full screen: neither is printed)
    await page.locator('.ht-tree.is-selected .ht-tag').first().click();
    await page.waitForSelector('.ht-pop', { timeout: 3000 });
    await page.emulateMedia({ media: 'print' });
    const popped = await page.locator('.ht-pop').isVisible();
    await page.emulateMedia({ media: null });
    await page.keyboard.press('Escape');
    await page.locator('.ht-tree.is-selected .ht-enlarge').click();
    await page.waitForSelector('dialog.ht-viewer[open]', { timeout: 3000 });
    await page.emulateMedia({ media: 'print' });
    const viewed = await page.locator('dialog.ht-viewer').isVisible();
    await page.emulateMedia({ media: null });
    await page.keyboard.press('Escape');
    check(!popped && !viewed, W, `on paper, too: the popover ${popped}, the viewer ${viewed}`);
    await page.evaluate(() => localStorage.setItem('gft.hometree.wives', '0'));
  }
  // Somebody added and not sent yet is dashed, and nobody else. (The bar of the changes stands at the window's foot then, over the
  // tabs.)
  {
    await page.locator(`.ht-switch button[data-head="${branches[0].person.id}"]`).click();
    await page.evaluate((of) => globalThis.__gft.addOps([{ op: 'add-person', ref: 'new1', person: { name: { ar: 'تجربة' }, gender: 'm' }, link: { as: 'child', of, with: null }, unionRef: 'newu2' }]), someTag.id);
    await load(page, '#/');
    const dashed = await page.locator('.ht-tree.is-selected :is(.ht-tag, .ht-leaf)').evaluateAll((gs) => gs.filter((g) => getComputedStyle(g.querySelector('.ht-tag-bg, .ht-leaf-shape')).strokeDasharray !== 'none').map((g) => `${g.querySelector('title').textContent} ${g.classList.contains('is-draft')}`));
    check(dashed.length === 1 && /^تجربة.* true$/.test(dashed[0]), W, `dashed, with «تجربة» not sent yet: ${dashed}`);
    check(await page.locator('.draft-bar:not([hidden])').count() === 1, W, 'no bar of the changes at the foot of the phone');
    await popsInSight('phone');
    await page.evaluate(() => localStorage.removeItem('gft.draft.v1'));
  }
  // «شجرة السادة آل البيت» on the phone: on the family switch (by its short name); a tall card, as wide as the screen;
  // a tap on a name opens its popover right there (no viewer, no zooming in); «تكبير» opens the viewer, at the foot of
  // the tree, where a name opens its popover too.
  if (SP) {
    await load(page, '#/');
    const btn = page.locator(`.ht-switch button[data-head="${SP.root.id}"]`);
    check(await btn.count() === 1 && (await btn.innerText()).includes('آل البيت'), W, 'phone: the special tree is not on the family switch');
    await btn.click();
    check((await visible())[0] === SP.root.id, W, 'phone: the family switch does not show the special tree');
    const size = await page.locator('.ht-tree.is-selected .ht-svg').evaluate((svg) => { const r = svg.getBoundingClientRect(); return [r.width, r.height, svg.closest('.ht-frame').getBoundingClientRect().width]; });
    check(size[1] > 666 && size[0] > size[2] - 24, W, `phone: the special tree is squeezed (${size.map(Math.round).join(' × ')})`);
    await page.locator('.ht-tree.is-selected [data-k][aria-label^="الإمام السادس"]').scrollIntoViewIfNeeded();
    await page.locator('.ht-tree.is-selected [data-k][aria-label^="الإمام السادس"]').click();
    await page.waitForSelector('.ht-tree.is-selected .ht-pop', { timeout: 3000 });
    check(await page.locator('dialog.ht-viewer').count() === 0, W, 'phone: a tap on a name opened the viewer');
    check(/الإمام السادس/.test(await page.locator('.ht-pop .ht-pop-role').innerText().catch(() => '')), W, 'phone: the name\'s popover does not say «الإمام السادس»');
    await page.waitForTimeout(300); // (the popover's fade-in)
    await shot(page, 'home-trees-5-special-phone-tap');
    await page.keyboard.press('Escape');
    const over2 = await overflowAt(page);
    check(!over2, W, `phone: horizontal overflow with the special tree — ${over2}`);
    await page.locator('.ht-tree.is-selected .ht-enlarge').click();
    await page.waitForSelector('dialog.ht-viewer[open]', { timeout: 3000 });
    await page.waitForTimeout(200);
    // (it opens at the foot of the tree: the root's name in view)
    const foot = await page.evaluate(() => { const el = document.querySelector('dialog.ht-viewer .ht-trunk-name.is-root'); const s = document.querySelector('dialog.ht-viewer .ht-viewer-surface').getBoundingClientRect(); const r = el.getBoundingClientRect(); return r.top >= s.top && r.bottom <= s.bottom; });
    check(foot, W, 'phone: the special tree\'s viewer does not open at the foot of the tree');
    await page.locator('dialog.ht-viewer [data-k][aria-label^="الإمام الأول"]').click();
    await page.waitForSelector('dialog.ht-viewer .ht-pop', { timeout: 3000 });
    await page.waitForTimeout(300); // (the popover's fade-in)
    await shot(page, 'home-trees-6-special-phone-viewer');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    check(await page.locator('dialog.ht-viewer').count() === 0, W, 'phone: the special tree\'s viewer does not close');
  }
  problemsOf(W, problems);
  await context.close();
});

flow('owner mode: sign in → a child added on the person page is committed at once; Apply now; sign out → proposals (en, 360px)', async (browser) => {
  const W = 'owner';
  const CONFIG = JSON.parse(fs.readFileSync(path.join(SITE, 'config.json'), 'utf8'));
  const files = Object.fromEntries(['family.json', 'changelog.json', 'applied.json'].map((f) => [`data/${f}`, fs.readFileSync(path.join(FIXTURES, f), 'utf8')]));
  files['config.json'] = JSON.stringify(BASE_CONFIG, null, 2) + '\n';
  const gh = createFakeGitHub({ files, owner: CONFIG.repo.owner, repo: CONFIG.repo.name, branch: CONFIG.repo.branch || 'main', login: CONFIG.approvers[0] });
  const context = await newContext(browser, { lang: 'en', width: 360, height: 740 });
  // Registered after newContext's stub, so it answers first: a fake GitHub with a real in-memory repository.
  await context.route((url) => url.hostname === 'api.github.com', async (route) => {
    const req = route.request();
    const r = gh.handle({ method: req.method(), url: req.url(), headers: await req.allHeaders(), body: req.postData() });
    if (r.network) { await route.abort('failed'); return; }
    await route.fulfill({ status: r.status, headers: r.headers, body: r.body });
  });
  const page = await context.newPage();
  const problems = watch(page);
  const remote = () => normalizeData(JSON.parse(gh.file('data/family.json')));

  // (1) Sign in on #/admin
  await load(page, '#/admin');
  check(await page.locator('.owner-card #owner-token').count() === 1, W, 'no token field in the Owner mode card');
  check(await page.locator('.owner-pill').count() === 0, W, 'owner pill shown before signing in');
  await page.fill('#owner-token', FAKE_TOKEN);
  await shot(page, 'owner-0-sign-in');
  await page.click('.owner-signin');
  await page.waitForSelector('.owner-card.is-on', { timeout: 10000 });
  check(/Signed in as gtsgate on this device/i.test(await page.locator('.owner-card').innerText()), W, 'no "Signed in as …" text');
  check(await page.locator('.owner-pill').count() === 1, W, 'no owner pill in the header');
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('gft.owner.v1') || 'null'));
  check(stored?.login === 'gtsgate' && stored?.token === FAKE_TOKEN, W, 'credentials not stored on the device');
  check(gh.log.every((l) => !l.path.includes(FAKE_TOKEN)), W, 'the token appeared in a URL');
  check(gh.commitsOf().length === 1, W, 'signing in committed something');
  await shot(page, 'owner-1-signed-in');

  // (2) Add a child through the person dialog → one commit, shown at once, no proposal
  const head0 = gh.head();
  const rev0 = await page.evaluate(() => globalThis.__gft.data.meta.revision);
  await load(page, `#/p/${DLG_PERSON}`);
  await page.click('.person-btn-add');
  await modalOpen(page);
  await page.click('dialog.modal[open] .dlg-tile-child');
  await page.waitForSelector('dialog.dlg-add-child[open]');
  check(/Save to the tree/.test(await primaryAction(page).innerText()), W, 'the dialog still says "proposal"');
  await page.locator('dialog.modal[open] input.form-input-ar[id$="-name"]').fill('نوفل');
  await pickRadio(page, 'm');
  await page.locator('dialog.modal[open] input.form-year').first().fill('2021');
  await saveNewPerson(page, 'نوفل', W);
  const toastText = await page.locator('.toast-success').last().innerText().catch(() => '');
  check(/Saved — live on the site in about a minute/.test(toastText), W, `toast says "${toastText}"`);
  await page.waitForFunction((r) => globalThis.__gft.saving.length === 0 && globalThis.__gft.data.meta.revision > r, rev0, { timeout: 15000 });
  await settle(page);
  const commits = gh.commitsOf();
  check(commits.length === 2, W, `${commits.length - 1} commits made`);
  check(commits[0].parents[0] === head0, W, 'the commit is not on top of the branch head');
  check(JSON.stringify(commits[0].files.sort()) === JSON.stringify(['data/changelog.json', 'data/family.json']), W, `commit files ${commits[0].files}`);
  check(/^family-tree: owner edit \(rev \d+, 1 change\)/.test(commits[0].message) && !commits[0].message.includes('نوفل'), W, `commit message ${JSON.stringify(commits[0].message)}`);
  const after = remote();
  const kid = Object.values(after.people).find((p) => p.name?.ar === 'نوفل');
  check(!!kid && /^p[a-z0-9]{7}$/.test(kid.id), W, 'the child is not in the committed family.json');
  const entry = JSON.parse(gh.file('data/changelog.json')).entries[0];
  check(entry.action === 'owner-edit' && entry.approvedBy === 'gtsgate' && entry.people.includes(kid?.id), W, `changelog entry ${JSON.stringify(entry).slice(0, 200)}`);
  const st = await page.evaluate(() => ({ draft: globalThis.__gft.draft.ops.length, sent: globalThis.__gft.sent.length, rev: globalThis.__gft.data.meta.revision }));
  check(st.draft === 0 && st.sent === 0, W, `draft ${st.draft}, sent ${st.sent} — expected no proposal at all`);
  check(st.rev === after.meta.revision, W, 'the site did not adopt the committed data at once');
  check(await page.locator('.draft-bar:not([hidden])').count() === 0, W, 'the "unsent changes" bar is shown in owner mode');
  const text = await page.locator('#app').innerText();
  const kidName = kid ? displayName(kid, 'en', buildGraph(after)) : 'Nawfal';
  check(text.includes(kidName), W, `the new child (${kidName}) is not shown on the person page`);
  check(!/Not sent yet|Not saved yet|awaiting approval/i.test(text), W, 'pending badges shown in owner mode');
  check(await page.locator(`#app a[href="#/p/${kid?.id}"]`).count() >= 1, W, 'the child is not linked with its real id');
  await shot(page, 'owner-2-saved');

  // (3) Apply now: a relative's proposal from a pasted code
  const p = newProposal();
  p.submitter = { name: 'Smoke test', relation: 'cousin', personId: '' };
  p.ops = [{ op: 'add-person', ref: 'new1', person: { name: { ar: 'سديم' }, gender: 'f' }, link: { as: 'child', of: LIVING, with: null }, unionRef: 'newu2' }];
  await load(page, `#/preview?code=${encodeURIComponent(await encodeProposal(p))}`);
  await page.waitForSelector('.owner-apply-now', { timeout: 10000 });
  await page.click('.owner-apply-now');
  await page.waitForSelector('.owner-applied', { timeout: 15000 });
  const hash = await proposalHash(p);
  const ledger = JSON.parse(gh.file('data/applied.json'));
  check(ledger[hash]?.proposalId === p.id && ledger[hash]?.issue === null, W, 'no applied.json entry for "Apply now"');
  check(Object.values(remote().people).some((x) => x.name?.ar === 'سديم'), W, '"Apply now" did not commit the proposal');
  await shot(page, 'owner-3-applied');

  // (4) The family wizard: each committed step is saved straight away; temp refs become real ids mid-flow; "Done".
  const commitsBeforeWizard = gh.commitsOf().length;
  await load(page, '#/add-family');
  await page.locator('.wiz-tile').nth(1).click(); // "I am not listed yet"
  await page.fill('.picker-input', lineageName(G, WIZ_FATHER, 'en'));
  await page.waitForSelector('.picker-option');
  await page.locator('.picker-option').first().click();
  await page.waitForSelector('.wiz-other-parent .chip');
  await page.locator('.wiz-other-parent .chip').first().click();
  const self = page.locator('.wiz-step-who .wiz-row').first();
  await self.locator('.wiz-ar').fill('مهيار');
  await self.locator('.wiz-gender button[data-v="m"]').click();
  await page.locator('.wiz-step-who .wiz-next').click();
  await page.waitForSelector('.wiz-step-spouses');
  await page.waitForFunction(() => globalThis.__gft.saving.length === 0, null, { timeout: 15000 });
  await settle(page);
  check(await page.locator('.wiz-step-spouses').count() === 1, W, 'the wizard left the spouse step once the first save finished');
  const wife = page.locator('.wiz-step-spouses .wiz-row').last();
  await wife.locator('.wiz-ar').fill('شذى');
  if (await wife.locator('.wiz-gender button[data-v="f"]').count()) await wife.locator('.wiz-gender button[data-v="f"]').click();
  await page.locator('.wiz-step-spouses .wiz-next').click();
  await page.waitForSelector('.wiz-step-children');
  const kids = [['لجين', 'f'], ['أوس', 'm'], ['قصي', 'm']];
  for (let i = 0; i < kids.length; i++) {
    if (i > 0) { await page.locator('.wiz-union').first().locator('.wiz-another').click(); await page.waitForTimeout(150); }
    const row = page.locator('.wiz-union').first().locator('.wiz-row').last();
    await row.locator('.wiz-ar').fill(kids[i][0]);
    await row.locator(`.wiz-gender button[data-v="${kids[i][1]}"]`).click();
  }
  await page.locator('.wiz-step-children .wiz-footer .wiz-next').click();
  await page.waitForSelector('.wiz-step-parents'); // optional step: parents & siblings
  await page.locator('.wiz-step-parents .wiz-skip').click();
  await page.waitForSelector('.wiz-review-owner .wiz-done');
  await page.waitForFunction(() => globalThis.__gft.saving.length === 0 && !document.querySelector('.owner-pill.is-saving'), null, { timeout: 15000 });
  await settle(page);
  const wz = remote();
  const wg = buildGraph(wz);
  const mahyar = Object.values(wz.people).find((x) => x.name?.ar === 'مهيار');
  check(!!mahyar && wg.father(mahyar.id)?.id === WIZ_FATHER, W, 'wizard: self not committed as a child of the chosen father');
  check(mahyar && wg.spouses(mahyar.id).some((x) => x.person.name?.ar === 'شذى'), W, 'wizard: spouse not committed');
  check(mahyar && wg.children(mahyar.id).map((x) => x.name?.ar).sort().join(',') === ['أوس', 'قصي', 'لجين'].sort().join(','), W, 'wizard: children not committed under the couple');
  check(gh.commitsOf().length - commitsBeforeWizard === 3, W, `wizard made ${gh.commitsOf().length - commitsBeforeWizard} commits (expected one per step: 3)`);
  check(/3 changes/.test(gh.commitsOf()[0].message), W, 'the three children were not saved in one commit');
  check((await draftOps(page)).length === 0, W, 'wizard left changes in the draft');
  check(await page.locator('.wiz-done').getAttribute('href') === `#/p/${mahyar?.id}`, W, '"Done" does not lead to the saved person');
  await shot(page, 'owner-4-wizard-done');
  await page.locator('.wiz-done').click();
  await page.waitForFunction((id) => location.hash === `#/p/${id}`, mahyar?.id);
  await settle(page);
  check((await page.locator('#app').innerText()).includes(displayName(mahyar, 'en', wg, { kunya: false })), W, 'the saved person page does not open');

  // (5) Sign out → the normal proposal flow returns
  await load(page, '#/admin');
  await page.click('.owner-signout');
  await page.waitForSelector('.owner-card:not(.is-on) #owner-token');
  check(await page.locator('.owner-pill').count() === 0, W, 'owner pill still shown after signing out');
  check(await page.evaluate(() => localStorage.getItem('gft.owner.v1')) === null, W, 'credentials kept after signing out');
  const before = gh.commitsOf().length;
  await load(page, `#/p/${DLG_PERSON}`);
  await page.click('.person-btn-add');
  await modalOpen(page);
  await page.click('dialog.modal[open] .dlg-tile-child');
  await page.waitForSelector('dialog.dlg-add-child[open]');
  check(/proposal/i.test(await primaryAction(page).innerText()), W, 'signed out, the dialog does not add to the proposal');
  await page.locator('dialog.modal[open] input.form-input-ar[id$="-name"]').fill('رتاج');
  await pickRadio(page, 'f');
  await saveNewPerson(page, 'رتاج', W);
  await settle(page);
  const ops = await draftOps(page);
  check(ops.length === 1 && ops[0].op === 'add-person', W, `signed out, the draft has ${ops.length} ops`);
  check(await page.locator('.draft-bar:not([hidden])').count() === 1, W, 'signed out, no "unsent changes" bar');
  check(gh.commitsOf().length === before, W, 'signed out, something was committed');
  await shot(page, 'owner-5-signed-out');
  problemsOf(W, problems);
  await context.close();
});

// A man shown with an automatic kunya (known name, no recorded nickname, a named son) — for «إخفاء الكنية».
const KUNYA_MAN = people.find((p) => p.gender === 'm' && p.nameStatus === 'known' && personName(p, 'ar') && !p.nickname?.ar && !p.nickname?.en
  && !p.hideKunya && autoKunya(p, 'ar', G) && G.father(p.id) && p.id !== DLG_PERSON && p.id !== WIZ_FATHER)?.id;

/** The site's config.json without the keeper's live home settings (hidden trees / «يلتقي» lines): the starting point. */
const BASE_CONFIG = (() => { const { home: _home, ...rest } = JSON.parse(fs.readFileSync(path.join(SITE, 'config.json'), 'utf8')); return rest; })();

/**
 * A fake GitHub (tests/fake-github-api.mjs) holding this site's files, answering api.github.com for `context`.
 * Both copies of config.json start from BASE_CONFIG (nothing hidden): the one the page loads from the site AND the one
 * in the fake repository — in owner mode the page re-reads "home" from the repository head (js/owner.js catchUpHome)
 * and every home commit patches that copy, so seeding it with the live file would bring the keeper's settings back.
 */
/**
 * The page loads BASE_CONFIG instead of the live config.json: the keeper's own home settings (the trees and lines they
 * hid, their order) change whenever they use «تخصيص الصفحة الرئيسية» and must not change what a flow checks.
 */
async function serveBaseConfig(context) {
  const baseText = `${JSON.stringify(BASE_CONFIG, null, 2)}\n`;
  await context.route((url) => url.hostname === 'localhost' && url.pathname.endsWith('/config.json'),
    (route) => route.fulfill({ status: 200, contentType: 'application/json; charset=utf-8', body: baseText }));
}

async function fakeGitHubFor(context) {
  const baseText = `${JSON.stringify(BASE_CONFIG, null, 2)}\n`;
  await context.route((url) => url.hostname === 'localhost' && url.pathname.endsWith('/config.json'),
    (route) => route.fulfill({ status: 200, contentType: 'application/json; charset=utf-8', body: baseText }));
  const files = Object.fromEntries(['family.json', 'changelog.json', 'applied.json'].map((f) => [`data/${f}`, fs.readFileSync(path.join(FIXTURES, f), 'utf8')]));
  files['config.json'] = baseText;
  const gh = createFakeGitHub({ files, owner: BASE_CONFIG.repo.owner, repo: BASE_CONFIG.repo.name, branch: BASE_CONFIG.repo.branch || 'main', login: BASE_CONFIG.approvers[0] });
  await context.route((url) => url.hostname === 'api.github.com', async (route) => {
    const req = route.request();
    const r = gh.handle({ method: req.method(), url: req.url(), headers: await req.allHeaders(), body: req.postData() });
    if (r.network) { await route.abort('failed'); return; }
    await route.fulfill({ status: r.status, headers: r.headers, body: r.body });
  });
  return gh;
}

flow('owner home settings: «تخصيص الصفحة الرئيسية» — آل محمود first, آل عيد hidden → ONE config.json commit; a visitor sees it; cancel; admin card; hide a kunya (ar, 390px)', async (browser) => {
  const W = 'owner-home';
  const owner = JSON.stringify({ v: 1, token: FAKE_TOKEN, login: 'gtsgate', at: new Date().toISOString() });
  const context = await newContext(browser, { lang: 'ar', width: 390, height: 844, storage: { 'gft.owner.v1': owner } });
  const gh = await fakeGitHubFor(context);
  const page = await context.newPage();
  const problems = watch(page);
  const remoteConfig = () => JSON.parse(gh.file('config.json'));
  const mahmoud = G.branches().find((b) => b.family?.ar === 'آل محمود')?.person.id;
  const alam = G.branches().find((b) => b.family?.ar === 'آل عالم')?.person.id;
  if (!check(mahmoud && alam, W, 'the real data has no «آل عالم» / «آل محمود» trees')) { await context.close(); return; }
  // The keeper keeps adding families: what to expect comes from the data (drawn = with a crown; named = without).
  const fams = familyTrees(G, {});
  const bridges = familyBridges(G, fams);
  // («شجرة السادة آل البيت» is a row of the trees, first in the natural order; its root's family is not listed again)
  const specials = homeSpecials(G, BASE_CONFIG);
  absorbInto(fams, specials);
  const spRoot = specials[0]?.head.id;
  const drawn = [...specials, ...fams.filter(hasCrown)];
  const named = fams.filter((f) => !hasCrown(f) && !f.absorbedBy);
  const nRows = drawn.length + named.length;
  const eidFam = fams.find((f) => f.family.ar === 'آل عيد') || named[0] || fams[fams.length - 1];
  const eid = eidFam.head.id;
  const touching = (f) => bridges.filter((b) => b.from === f.index || b.to === f.index).map((b) => `${b.husband.id}|${b.wife.id}`);
  const shownKeys = () => page.locator('.ht-bridge').evaluateAll((els) => els.map((e) => e.dataset.key));
  const treeOrder = () => page.locator('.ht-tree').evaluateAll((els) => els.map((e) => e.dataset.head));
  const panelOrder = () => page.locator('.hc-dialog .hc-list[data-group] .hc-row').evaluateAll((els) => els.map((e) => e.dataset.head));
  const sw = (sel) => page.locator(`.hc-dialog ${sel} .hc-switch`);
  /** Wait until the fake repository has `n` commits after the initial one and the save is over → exactly n? */
  const waitCommits = async (n) => {
    for (let i = 0; i < 150 && gh.commitsOf().length - 1 < n; i++) await page.waitForTimeout(100);
    await page.waitForFunction(() => !document.querySelector('.owner-pill.is-saving'), null, { timeout: 15000 }).catch(() => {});
    await settle(page);
    return gh.commitsOf().length - 1 === n;
  };
  const openPanel = async (sel = '.home-trees .ht-customise') => {
    await page.locator(sel).click();
    await page.waitForSelector('dialog.hc-dialog[open]', { timeout: 5000 });
    await page.waitForTimeout(300); // the sheet animation
  };

  // (1) The keeper sees ONE low-key «تخصيص الصفحة الرئيسية» button in the trees section (no scattered hide buttons).
  await load(page, '#/');
  await page.waitForSelector('.ht-tree');
  check(await page.locator('.owner-pill').count() === 1, W, 'not in owner mode');
  check(await page.locator('.home-trees .section-title .ht-customise').count() === 1, W, 'no «تخصيص الصفحة الرئيسية» button in the section title');
  check(/تخصيص الصفحة الرئيسية/.test(await page.locator('.ht-customise').innerText()), W, 'customise button label');
  check(await page.locator('.ht-own-hide, .ht-own-row, .ht-other-hide, .ht-bridge-hide').count() === 0, W, 'the old hide buttons are still there');
  check(await page.locator('.ht-bridge').count() === bridges.length, W, `not every «يلتقي» line is shown: ${await page.locator('.ht-bridge').count()} of ${bridges.length}`);
  check(JSON.stringify(await treeOrder()) === JSON.stringify(drawn.map((f) => f.head.id)), W, `natural tree order ${await treeOrder()}`);
  // The keeper once looked at آل محمود on the phone switch, then went back to آل عالم: this device remembers آل عالم.
  await page.locator(`.ht-switch button[data-head="${mahmoud}"]`).click();
  await page.locator(`.ht-switch button[data-head="${alam}"]`).click();
  check(await page.evaluate(() => localStorage.getItem('gft.hometree.family')) === alam, W, 'the phone switch does not remember the family picked');
  await page.locator('.home-trees .section-title').scrollIntoViewIfNeeded();
  await shot(page, 'owner-home-0-customise-button');

  // (2) The panel lists every family (trees, then «عائلات أخرى») with a switch and reorder controls, then the lines.
  await openPanel();
  const panelBox = await page.locator('dialog.hc-dialog').boundingBox();
  check(panelBox && panelBox.width <= 390, W, 'the panel is wider than the screen');
  check(JSON.stringify(await panelOrder()) === JSON.stringify([...drawn, ...named].map((f) => f.head.id)), W, `panel order ${await panelOrder()}`);
  check(await sw('.hc-row[data-head]').count() === nRows, W, 'not one switch per family');
  check(await page.locator('.hc-dialog .hc-switch[role="switch"][aria-checked="true"]').count() === nRows + bridges.length, W, 'a switch is off at the start');
  check(await page.locator('.hc-dialog .hc-line').count() === bridges.length, W, 'not one row per «يلتقي» line');
  check(await page.locator('.hc-dialog .hc-row[data-head] .hc-handle').count() === nRows, W, 'no drag handle per family');
  const small = await page.locator('.hc-dialog button').evaluateAll((els) => els.filter((b) => { const r = b.getBoundingClientRect(); return r.width && (r.width < 40 || r.height < 40); }).map((b) => b.className));
  check(!small.length, W, `buttons under 40px: ${small.join(', ')}`);
  check(await page.evaluate(() => { const d = document.querySelector('.hc-dialog'); return [...d.querySelectorAll('*')].every((e) => { const r = e.getBoundingClientRect(); return !r.width || (r.right <= innerWidth + 1 && r.left >= -1); }); }), W, 'something in the panel sticks out sideways');
  await shot(page, 'owner-home-1-panel');

  // (3) Drag آل محمود to the top (above «شجرة السادة آل البيت» and آل عالم) by its handle (pointer events: mouse, finger
  // and pen alike) → the list follows; ▲▼ too.
  const hb = await page.locator(`.hc-row[data-head="${mahmoud}"] .hc-handle`).boundingBox();
  const tb = await page.locator('.hc-list[data-group="drawn"] .hc-row').first().boundingBox();
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) { await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2 + (tb.y + 4 - hb.y - hb.height / 2) * i / 8); await page.waitForTimeout(20); }
  await page.mouse.up();
  const expected = [mahmoud, ...drawn.map((f) => f.head.id).filter((id) => id !== mahmoud), ...named.map((f) => f.head.id)];
  check(JSON.stringify(await panelOrder()) === JSON.stringify(expected), W, `after the drag: ${await panelOrder()}`);
  check(await page.locator('dialog.hc-dialog[open]').count() === 1, W, 'the drag closed the panel');
  // keyboard: ↓ on the handle moves it down, ▲ brings it back up
  await page.locator(`.hc-row[data-head="${mahmoud}"] .hc-handle`).focus();
  await page.keyboard.press('ArrowDown');
  check((await panelOrder())[0] !== mahmoud, W, 'ArrowDown on the handle did not move the family');
  await page.locator(`.hc-row[data-head="${mahmoud}"] .hc-up`).click();
  check(JSON.stringify(await panelOrder()) === JSON.stringify(expected), W, `after ↓ ▲: ${await panelOrder()}`);
  check(await page.locator(`.hc-row[data-head="${mahmoud}"] .hc-up`).isDisabled(), W, '▲ of the first family is not disabled');
  check(await page.locator('.hc-reset:not([hidden])').count() === 1, W, 'no «الترتيب الأصلي» button after a move');

  // (3b) آل عالم off, one of its lines switched on anyway, آل عالم on again: nothing is left behind (no idle shownBridges
  // entry that would keep that line the day آل عالم is hidden) — the commit below holds no shownBridges.
  const alamFam = fams.find((f) => f.head.id === alam);
  const alamLine = touching(alamFam)[0];
  if (alamLine) {
    await sw(`.hc-row[data-head="${alam}"]`).click();
    check(/مخفيّ مع/.test(await page.locator(`.hc-line[data-key="${alamLine}"] .hc-note`).innerText()), W, `line ${alamLine} does not say it is hidden with آل عالم`);
    await sw(`.hc-line[data-key="${alamLine}"]`).click();
    check(/يظهر رغم إخفاء/.test(await page.locator(`.hc-line[data-key="${alamLine}"] .hc-note`).innerText()), W, `line ${alamLine} does not say it is shown although آل عالم is hidden`);
    await sw(`.hc-row[data-head="${alam}"]`).click();
    check(await sw(`.hc-line[data-key="${alamLine}"]`).getAttribute('aria-checked') === 'true', W, `line ${alamLine} off after showing آل عالم again`);
  }

  // (4) Hide آل عيد: its switch goes off and its «يلتقي» lines say they are hidden with it.
  await sw(`.hc-row[data-head="${eid}"]`).click();
  check(await sw(`.hc-row[data-head="${eid}"]`).getAttribute('aria-checked') === 'false', W, 'the switch of آل عيد is still on');
  for (const k of touching(eidFam)) {
    check(await page.locator(`.hc-line[data-key="${k}"] .hc-switch`).getAttribute('aria-checked') === 'false', W, `line ${k} still on`);
    check(/مخفيّ مع/.test(await page.locator(`.hc-line[data-key="${k}"] .hc-note`).innerText()), W, `line ${k} does not say it is hidden with آل عيد`);
  }
  check(gh.commitsOf().length === 1, W, 'something was committed before «حفظ»');
  await shot(page, 'owner-home-2-panel-changed');

  // (5) «حفظ»: the page changes at once (no reload, no jump to the top); ONE commit changing only config.json.
  const y0 = await page.evaluate(() => scrollY);
  await page.locator('.hc-dialog .hc-save').click();
  await page.waitForFunction(() => !document.querySelector('dialog.hc-dialog'), null, { timeout: 3000 });
  await page.waitForFunction((id) => document.querySelector('.ht-tree')?.dataset.head === id, mahmoud, { timeout: 3000 }).catch(() => {});
  check(Math.abs(await page.evaluate(() => scrollY) - y0) <= 2, W, `the page scrolled from ${y0} to ${await page.evaluate(() => scrollY)} after saving`);
  check(await waitCommits(1), W, `${gh.commitsOf().length - 1} commits after saving the panel`);
  const c = gh.commitsOf()[0];
  check(JSON.stringify(c.files) === JSON.stringify(['config.json']), W, `the commit changed ${c.files}`);
  check(c.message === 'family-tree: owner home settings\n', W, `commit message ${JSON.stringify(c.message)}`);
  const expectedOrder = expected.map((id) => (id === spRoot ? 'tree:ahl-al-bayt' : id)); // (the special tree by its own key)
  check(JSON.stringify(remoteConfig().home) === JSON.stringify({ hiddenTrees: [eid], order: expectedOrder }), W, `config.home ${JSON.stringify(remoteConfig().home)}`);
  const { home: _h, ...rest } = remoteConfig();
  check(JSON.stringify(rest) === JSON.stringify(BASE_CONFIG), W, 'other settings of config.json changed');
  const toastText = await page.locator('.toast-success').last().innerText().catch(() => '');
  check(/تم الحفظ — يصل التغيير إلى الجميع خلال دقيقة/.test(toastText), W, `toast says "${toastText}"`);
  check((await treeOrder())[0] === mahmoud, W, `the first tree is ${(await treeOrder())[0]}`);
  check(await page.locator('.ht-switch button').first().getAttribute('data-head') === mahmoud, W, 'the phone family switch does not start with آل محمود');
  // The keeper re-arranged the trees: the family this device remembered gives way to the keeper's first one.
  check(await page.locator('.ht-tree.is-selected').getAttribute('data-head') === mahmoud, W, 'the keeper\'s phone still shows the family it remembered, not آل محمود');
  check(await page.locator(`.ht-switch button[data-head="${mahmoud}"]`).getAttribute('aria-pressed') === 'true', W, 'آل محمود is not the pressed family');
  check(await page.locator(`.ht-other[data-head="${eid}"], .ht-tree[data-head="${eid}"]`).count() === 0, W, 'آل عيد is still on the page');
  check(!(await shownKeys()).some((k) => touching(eidFam).includes(k)), W, 'a «يلتقي» line still names آل عيد');
  check(await page.evaluate(() => document.activeElement?.classList.contains('ht-customise')), W, 'the focus did not come back to the customise button');
  check(/المخفيّ: (1|١)/.test(await page.locator('.ht-customise').innerText()), W, 'the customise button does not say one family is hidden');
  check(!/\bnull\b/.test(await page.locator('.home-trees').innerText()), W, 'a stray "null" in the trees section');
  await shot(page, 'owner-home-3-saved');
  problemsOf(W, problems);

  // (6) A visitor (no owner key) loading the committed config.json sees آل محمود first, no آل عيد, no owner control.
  const visitor = await newContext(browser, { lang: 'ar', width: 390, height: 844 });
  await visitor.route((url) => url.hostname === 'localhost' && url.pathname.endsWith('/config.json'),
    (route) => route.fulfill({ status: 200, contentType: 'application/json; charset=utf-8', body: gh.file('config.json') }));
  const vpage = await visitor.newPage();
  const vproblems = watch(vpage);
  await load(vpage, '#/');
  await vpage.waitForSelector('.ht-tree');
  const vtrees = await vpage.locator('.ht-tree').evaluateAll((els) => els.map((e) => e.dataset.head));
  check(vtrees[0] === mahmoud, W, `visitor: the first tree is ${vtrees[0]}`);
  check(await vpage.locator('.ht-tree.is-selected').getAttribute('data-head') === mahmoud, W, 'visitor (phone): آل محمود is not the tree shown first');
  check(await vpage.locator(`.ht-other[data-head="${eid}"], .ht-tree[data-head="${eid}"]`).count() === 0, W, 'visitor: آل عيد is shown');
  const vothers = await vpage.locator('.ht-others .ht-other').evaluateAll((els) => els.map((e) => e.dataset.head));
  check(JSON.stringify(vothers) === JSON.stringify(named.map((f) => f.head.id).filter((id) => id !== eid)), W, `visitor: other families ${vothers}`);
  const vkeys = await vpage.locator('.ht-bridge').evaluateAll((els) => els.map((e) => e.dataset.key));
  check(!vkeys.some((k) => touching(eidFam).includes(k)), W, 'visitor: a «يلتقي» line names the hidden family');
  check(await vpage.locator('.ht-customise, .hc-dialog').count() === 0, W, 'visitor: owner controls are shown');
  await vpage.locator('.home-trees').scrollIntoViewIfNeeded();
  await shot(vpage, 'owner-home-4-visitor');
  problemsOf(`${W} (visitor)`, vproblems);
  await visitor.close();

  // (7) «إلغاء» discards: nothing changes, nothing is committed.
  await openPanel();
  check(JSON.stringify(await panelOrder()) === JSON.stringify(expected), W, `the panel reopened in another order: ${await panelOrder()}`);
  check(await sw(`.hc-row[data-head="${eid}"]`).getAttribute('aria-checked') === 'false', W, 'the panel reopened with آل عيد shown');
  await sw(`.hc-row[data-head="${alam}"]`).click();
  // Signed out meanwhile in another tab: «حفظ» keeps the panel (and the changes) open and says so; signing in again clears it.
  const otherTab = (v) => page.evaluate((val) => {
    if (val) localStorage.setItem('gft.owner.v1', val); else localStorage.removeItem('gft.owner.v1');
    dispatchEvent(new StorageEvent('storage', { key: 'gft.owner.v1' }));
  }, v);
  await otherTab(null);
  await page.locator('.hc-dialog .hc-save').click();
  await settle(page, 300);
  check(await page.locator('dialog.hc-dialog[open]').count() === 1, W, 'signed out: «حفظ» closed the panel');
  check(await page.locator('.hc-dialog .hc-signed-out:not([hidden])').count() === 1, W, 'signed out: the panel does not say so');
  check(await sw(`.hc-row[data-head="${alam}"]`).getAttribute('aria-checked') === 'false', W, 'signed out: the change was lost');
  check(gh.commitsOf().length - 1 === 1, W, 'signed out: something was committed');
  await shot(page, 'owner-home-4b-signed-out');
  await otherTab(owner);
  await settle(page, 200);
  check(await page.locator('.hc-dialog .hc-signed-out:not([hidden])').count() === 0, W, 'signed in again: the notice stays');
  await page.locator('.hc-dialog .hc-cancel').click();
  await page.waitForFunction(() => !document.querySelector('dialog.hc-dialog'), null, { timeout: 3000 });
  await settle(page, 400);
  check(gh.commitsOf().length - 1 === 1, W, '«إلغاء» committed something');
  check(await page.locator(`.ht-tree[data-head="${alam}"]`).count() === 1, W, '«إلغاء» hid آل عالم');

  // (8) #/admin «الصفحة الرئيسية»: what the page shows, and the same panel; showing all and the original order drops "home".
  await load(page, '#/admin');
  await page.waitForSelector('.admin-home');
  const homeStatus = await page.locator('.admin-home-status').innerText().catch(() => '');
  check(/المخفيّ: (1|١)/.test(homeStatus), W, `admin: home card status «${homeStatus}»`);
  check((await page.locator('.admin-home-summary').innerText()).includes('آل محمود'), W, 'admin: the summary does not list the trees');
  await page.locator('.admin-home').scrollIntoViewIfNeeded();
  await shot(page, 'owner-home-5-admin');
  await openPanel('.admin-home-open');
  await sw(`.hc-row[data-head="${eid}"]`).click();
  await page.locator('.hc-dialog .hc-reset').click();
  check(JSON.stringify(await panelOrder()) === JSON.stringify([...drawn, ...named].map((f) => f.head.id)), W, `admin: after «الترتيب الأصلي» ${await panelOrder()}`);
  await page.locator('.hc-dialog .hc-save').click();
  check(await waitCommits(2), W, `${gh.commitsOf().length - 1} commits after the admin panel`);
  check(!('home' in remoteConfig()), W, `config.home left after showing everything in the original order: ${JSON.stringify(remoteConfig().home)}`);
  check(/كلّ العائلات والسطور ظاهرة/.test(await page.locator('.admin-home-status').innerText()), W, 'admin: the status did not follow');
  check(await page.evaluate(() => document.activeElement?.classList.contains('admin-home-open')), W, 'admin: the focus did not come back to the button');
  let commits = 2;

  // (7) «إخفاء الكنية» from the edit form: no kunya on the person's page nor on their card.
  if (check(!!KUNYA_MAN, W, 'no person with an automatic kunya in the data')) {
    const kid = G.children(KUNYA_MAN).find((x) => x.nameStatus === 'known');
    const kunya = autoKunya(G.person(KUNYA_MAN), 'ar', G);
    await load(page, `#/p/${KUNYA_MAN}`);
    check((await page.locator('.person-nick').innerText().catch(() => '')).includes(kunya), W, `the person page does not show the kunya «${kunya}» first`);
    await page.click('.person-btn-edit');
    await modalOpen(page);
    const box = page.locator('dialog.modal[open] .form-hide-kunya-input');
    check(await box.count() === 1, W, 'no «إخفاء الكنية» checkbox in the edit form');
    check(/إخفاء الكنية/.test(await page.locator('dialog.modal[open] .form-hide-kunya').innerText()), W, 'checkbox label');
    await box.check();
    await page.locator('dialog.modal[open] .form-hide-kunya').scrollIntoViewIfNeeded();
    await shot(page, 'owner-home-6-hide-kunya-form');
    await primaryAction(page).click();
    await modalClosed(page);
    await page.waitForFunction(() => globalThis.__gft.saving.length === 0, null, { timeout: 15000 });
    check(await waitCommits(++commits), W, `${gh.commitsOf().length - 1} commits after hiding the kunya`);
    const committed = normalizeData(JSON.parse(gh.file('data/family.json'))).people[KUNYA_MAN];
    check(committed?.hideKunya === true, W, 'hideKunya not committed');
    const entry = JSON.parse(gh.file('data/changelog.json')).entries[0];
    check(entry.summary.ar.some((x) => x.startsWith('إخفاء كنية')), W, `changelog line ${JSON.stringify(entry.summary.ar)}`);
    await settle(page);
    check(await page.locator('.person-nick').count() === 0, W, 'the person page still shows a kunya');
    check(!(await page.locator('.person-hero').innerText()).includes(kunya), W, 'the kunya is still in the header');
    await shot(page, 'owner-home-7-kunya-hidden');
    if (kid) {
      await load(page, `#/p/${kid.id}`);
      const card = page.locator(`#app a[href="#/p/${KUNYA_MAN}"]`).first();
      check(await card.count() === 1, W, 'the father card is missing on the child page');
      check(await card.locator('.pname-kunya').count() === 0, W, 'the father card still shows a kunya');
      check(!(await card.innerText()).includes(kunya), W, 'the father card text still has the kunya');
    }
  }
  problemsOf(W, problems);
  await context.close();
});

flow('special tree «شجرة السادة آل البيت»: hidden, then shown again one place lower, from «تخصيص الصفحة الرئيسية» → home.hiddenTrees "ahl-al-bayt", home.order "tree:ahl-al-bayt" (owner, ar, 390px)', async (browser) => {
  const W = 'special-tree-panel';
  const sp = homeSpecials(G, BASE_CONFIG)[0];
  if (!check(sp, W, 'config.json "specialTrees": no special tree found in the data')) return;
  const root = sp.head.id;
  const owner = JSON.stringify({ v: 1, token: FAKE_TOKEN, login: 'gtsgate', at: new Date().toISOString() });
  const context = await newContext(browser, { lang: 'ar', width: 390, height: 844, storage: { 'gft.owner.v1': owner } });
  const gh = await fakeGitHubFor(context);
  const page = await context.newPage();
  const problems = watch(page);
  const home = () => JSON.parse(gh.file('config.json')).home;
  const waitCommits = async (n) => {
    for (let i = 0; i < 150 && gh.commitsOf().length - 1 < n; i++) await page.waitForTimeout(100);
    await page.waitForFunction(() => !document.querySelector('.owner-pill.is-saving'), null, { timeout: 15000 }).catch(() => {});
    await settle(page);
    return gh.commitsOf().length - 1 === n;
  };
  const openPanel = async () => {
    await page.locator('.home-trees .ht-customise').click();
    await page.waitForSelector('dialog.hc-dialog[open]', { timeout: 5000 });
    await page.waitForTimeout(300);
  };
  const row = () => page.locator('.hc-dialog .hc-row[data-special="ahl-al-bayt"]');
  const drawnRows = () => page.locator('.hc-dialog .hc-list[data-group="drawn"] .hc-row').evaluateAll((els) => els.map((e) => e.dataset.head));
  await load(page, '#/');
  await page.waitForSelector('.ht-tree.ht-special');
  // (1) A row like the others: first of the trees, by its title; its root's family is not listed a second time.
  await openPanel();
  check(await row().count() === 1 && (await row().locator('.hc-name').innerText()) === 'شجرة السادة آل البيت', W, 'the panel has no row «شجرة السادة آل البيت»');
  check((await drawnRows())[0] === root && await page.locator(`.hc-dialog .hc-row[data-head="${root}"]`).count() === 1, W, `the panel's trees: ${await drawnRows()}`);
  await shot(page, 'special-panel-1');
  // (2) Off → ONE commit: home.hiddenTrees ["ahl-al-bayt"]; gone from the page and the phone switch, not named elsewhere.
  await row().locator('.hc-switch').click();
  check(await row().locator('.hc-switch').getAttribute('aria-checked') === 'false', W, 'its switch is still on');
  await page.locator('.hc-dialog .hc-save').click();
  check(await waitCommits(1), W, `${gh.commitsOf().length - 1} commits after hiding it`);
  check(JSON.stringify(home()) === JSON.stringify({ hiddenTrees: ['ahl-al-bayt'] }), W, `config.home ${JSON.stringify(home())}`);
  check(await page.locator('.ht-tree.ht-special').count() === 0 && await page.locator(`.ht-switch button[data-head="${root}"], .ht-other[data-head="${root}"]`).count() === 0, W, 'the hidden special tree is still on the page');
  check(/المخفيّ: (1|١)/.test(await page.locator('.ht-customise').innerText()), W, 'the customise button does not count it as hidden');
  // (3) On again, one place lower (▼) → ONE commit: nothing hidden, the order names it "tree:ahl-al-bayt".
  await openPanel();
  check(await row().evaluate((li) => li.classList.contains('is-off')), W, 'the panel does not show it as hidden');
  await row().locator('.hc-switch').click();
  await row().locator('.hc-down').click();
  const rows = await drawnRows();
  check(rows[1] === root, W, `after ▼: ${rows}`);
  await page.locator('.hc-dialog .hc-save').click();
  check(await waitCommits(2), W, `${gh.commitsOf().length - 1} commits after showing it`);
  const h2 = home();
  check(h2 && !h2.hiddenTrees && Array.isArray(h2.order) && h2.order[1] === 'tree:ahl-al-bayt' && !h2.order.includes(root), W, `config.home ${JSON.stringify(h2)}`);
  const cards = await page.locator('.ht-tree').evaluateAll((els) => els.map((e) => e.dataset.head));
  check(cards[1] === root && await page.locator('.ht-tree.ht-special').count() === 1, W, `the trees after showing it: ${cards}`);
  await page.locator('.ht-switch').scrollIntoViewIfNeeded();
  await shot(page, 'special-panel-2-shown');
  problemsOf(W, problems);
  await context.close();
});

// ---------------------------------------------------------------------------------------------------------------
// Batch add (several relatives in one save; the lineage «+» for father, grandfather and family name)

const knownName = (p) => p && p.nameStatus === 'known' && !!p.name?.ar;
/** A living person whose father and mother are both recorded: new brothers and sisters join that birth union. */
const BATCH_SIB = people.find((p) => knownName(p) && !p.deceased && G.father(p.id) && G.mother(p.id) && ![WIZ_FATHER, DLG_PERSON].includes(p.id))?.id;
/** A living man: a new wife is added for him with her father, grandfather and family name. */
const BATCH_HUSBAND = people.find((p) => p.gender === 'm' && knownName(p) && !p.deceased && G.father(p.id) && ![WIZ_FATHER, DLG_PERSON, BATCH_SIB].includes(p.id))?.id;
/** Wizard path "I am in the tree": an unmarried man with both parents recorded, findable by his lineage name. */
const WIZ_SELF = people.find((p) => p.gender === 'm' && knownName(p) && !p.deceased && G.father(p.id) && G.mother(p.id) && !G.spouses(p.id).length
  && people.filter((q) => lineageName(G, q.id, 'ar') === lineageName(G, p.id, 'ar')).length === 1)?.id;
if (!BATCH_SIB || !BATCH_HUSBAND || !WIZ_SELF) throw new Error('could not pick batch-add test people');

/**
 * Save the add dialog with several new people and wait until it closes: «Is it one of these?» (one entry at a time) is
 * answered «No, add a new person»; a warning to confirm («Yes, add it anyway») is confirmed. → the warnings seen.
 */
async function saveBatch(page, where) {
  const seen = [];
  await primaryAction(page).click();
  for (let i = 0; i < 8; i++) {
    await page.waitForFunction(() => !document.querySelector('dialog.modal[open]') || !!document.querySelector('dialog.modal[open] .dlg-dupes')
      || !!document.querySelector('dialog.modal[open] .dlg-issues:not([hidden])'), null, { timeout: 5000 });
    if (!(await page.locator('dialog.modal[open]').count())) return seen;
    if (await page.locator('dialog.modal[open] .dlg-dupes').count()) { await page.locator('dialog.modal[open] .dlg-dupes-no button').click(); await page.waitForTimeout(150); continue; }
    const box = page.locator('dialog.modal[open] .dlg-issues:not([hidden])').first();
    const text = await box.innerText();
    if (!check(await box.evaluate((el) => el.classList.contains('notice-warning')), where, `the dialog shows a problem: ${text}`)) return seen;
    seen.push(text);
    await primaryAction(page).click();
    await page.waitForTimeout(150);
  }
  check(false, where, 'the add dialog did not close');
  return seen;
}

flow('batch add on the person page (owner mode): 3 siblings in one commit; a wife with her father, grandfather and family name (ar, 390px)', async (browser) => {
  const W = 'batch-dialog';
  const owner = JSON.stringify({ v: 1, token: FAKE_TOKEN, login: 'gtsgate', at: new Date().toISOString() });
  const context = await newContext(browser, { lang: 'ar', width: 390, height: 844, storage: { 'gft.owner.v1': owner } });
  const gh = await fakeGitHubFor(context);
  const page = await context.newPage();
  const problems = watch(page);
  const remote = () => normalizeData(JSON.parse(gh.file('data/family.json')));
  const entry = (i) => page.locator('dialog.modal[open] .dlg-entry').nth(i);
  const waitSaved = async (n) => {
    for (let i = 0; i < 150 && gh.commitsOf().length - 1 < n; i++) await page.waitForTimeout(100);
    await page.waitForFunction(() => globalThis.__gft.saving.length === 0, null, { timeout: 15000 }).catch(() => {});
    await settle(page);
  };

  // (a) Three brothers and sisters in one save → ONE commit, three people in the same birth union.
  await load(page, `#/p/${BATCH_SIB}`);
  check(await page.locator('.owner-pill').count() === 1, W, 'not in owner mode');
  await page.click('.person-btn-add');
  await modalOpen(page);
  await page.click('dialog.modal[open] .dlg-tile-sibling');
  await page.waitForSelector('dialog.dlg-add-sibling[open]');
  check(await page.locator('dialog.modal[open] .form-lineage-add').count() === 0, W, 'the lineage «+» is offered for a sibling (he shares the parents)');
  const sibs = [['زياد', 'm', '1991'], ['رغد', 'f', '1994'], ['مهنّد', 'm', '1999']];
  for (let i = 0; i < sibs.length; i++) {
    if (i > 0) { await page.locator('dialog.modal[open] .dlg-another').click(); await page.waitForTimeout(200); }
    const e = entry(i);
    await e.locator('input.form-input-ar[id$="-name"]').fill(sibs[i][0]);
    await e.locator(`label:has(input[type="radio"][value="${sibs[i][1]}"])`).first().click();
    await e.locator('input.form-year').first().fill(sibs[i][2]);
  }
  check(await page.locator('dialog.modal[open] .dlg-entry').count() === 3, W, 'three entries are not shown');
  check(await page.locator('dialog.modal[open] .dlg-entry-remove:visible').count() === 2, W, 'the extra entries have no remove (×) button');
  await shot(page, 'batch-1-siblings');
  await saveBatch(page, W);
  await waitSaved(1);
  check(gh.commitsOf().length - 1 === 1, W, `${gh.commitsOf().length - 1} commits for one save of 3 siblings, expected 1`);
  check(/\(rev \d+, 3 changes\)/.test(gh.commitsOf()[0].message), W, `commit message ${JSON.stringify(gh.commitsOf()[0].message)}`);
  let after = remote();
  let ga = buildGraph(after);
  const unionOf = ga.birthUnion(BATCH_SIB)?.id;
  for (const [ar, gender, year] of sibs) {
    const p = Object.values(after.people).find((x) => x.name?.ar === ar);
    check(!!p && p.gender === gender && p.birth?.date === year, W, `${ar} not committed as ${gender} born ${year}: ${JSON.stringify(p)}`);
    check(!!p && ga.birthUnion(p.id)?.id === unionOf, W, `${ar} is not in the birth union of ${BATCH_SIB}`);
  }

  // (b) A wife with father + grandfather + family name → 3 new records: male ancestors, the family name on all three,
  // the birth year on the wife only.
  await load(page, `#/p/${BATCH_HUSBAND}`);
  await page.click('.person-btn-add');
  await modalOpen(page);
  await page.click('dialog.modal[open] .dlg-tile-spouse');
  await page.waitForSelector('dialog.dlg-add-spouse[open]');
  await page.click('dialog.modal[open] .dlg-new-person');
  await page.waitForTimeout(200);
  const wife = entry(0);
  await wife.locator('input.form-input-ar[id$="-name"]').fill('سلافة');
  if (await wife.locator('label:has(input[type="radio"][value="f"])').count()) await wife.locator('label:has(input[type="radio"][value="f"])').first().click();
  check(!(await wife.locator('.field-hint').first().innerText()).includes('من الشجرة'), W, 'the given-name hint still says the father’s name comes from the tree');
  await wife.locator('.form-lineage-add').click();
  await wife.locator('.form-lineage input.form-input-ar[id$="-lfather"]').fill('مبارك');
  await wife.locator('.form-lineage input.form-input-ar[id$="-lgrand"]').fill('سلطان');
  await wife.locator('.form-lineage input.form-input-ar[id$="-surname"]').fill('الدوسري');
  await wife.locator('input.form-year').first().fill('1990');
  await page.waitForTimeout(600);
  await shot(page, 'batch-2-wife-lineage');
  await saveBatch(page, W);
  await waitSaved(2);
  check(gh.commitsOf().length - 1 === 2, W, `${gh.commitsOf().length - 2} commits for the wife and her lineage, expected 1`);
  after = remote();
  ga = buildGraph(after);
  const w = Object.values(after.people).find((x) => x.name?.ar === 'سلافة');
  const f = w ? ga.father(w.id) : null;
  const gf = f ? ga.father(f.id) : null;
  check(!!w && ga.spouses(BATCH_HUSBAND).some((s) => s.person.id === w.id), W, 'the wife is not married to him');
  check(w?.gender === 'f' && w?.birth?.date === '1990' && w?.surname?.ar === 'الدوسري', W, `wife ${JSON.stringify(w)}`);
  check(f?.name?.ar === 'مبارك' && f?.gender === 'm' && f?.surname?.ar === 'الدوسري' && !f?.birth?.date && !f?.birth?.hijri, W, `her father ${JSON.stringify(f)}`);
  check(gf?.name?.ar === 'سلطان' && gf?.gender === 'm' && gf?.surname?.ar === 'الدوسري' && !gf?.birth?.date && !gf?.birth?.hijri, W, `her grandfather ${JSON.stringify(gf)}`);
  check(Object.keys(after.people).length === Object.keys(DATA.people).length + 6, W, `${Object.keys(after.people).length - Object.keys(DATA.people).length} people added, expected 6`);
  problemsOf(W, problems);
  await context.close();
});

flow('wizard batch add: a wife with father, grandfather and family name; parents & siblings step with 2 siblings (path "in", ar, 390px)', async (browser) => {
  const W = 'batch-wizard';
  const context = await newContext(browser, { lang: 'ar', width: 390, height: 844 });
  const page = await context.newPage();
  const problems = watch(page);
  await load(page, '#/add-family');
  await page.locator('.wiz-tile').nth(0).click(); // "I am in the tree"
  await page.fill('.picker-input', lineageName(G, WIZ_SELF, 'ar'));
  await page.waitForSelector('.picker-option');
  await page.locator('.picker-option').first().click();
  // Spouses step: one wife, with the lineage «+»
  await page.waitForSelector('.wiz-step-spouses');
  const wife = page.locator('.wiz-step-spouses .wiz-row').last();
  await wife.locator('.wiz-ar').first().fill('جود');
  await wife.locator('.wiz-year').fill('1996');
  await wife.locator('.wiz-lin-add').click();
  await page.waitForSelector('.wiz-step-spouses .wiz-lin');
  await wife.locator('.wiz-lin-father .wiz-ar').fill('ضاري');
  await wife.locator('.wiz-lin-grandfather .wiz-ar').fill('مشعل');
  await wife.locator('.wiz-lin-family .wiz-ar').fill('العنزي');
  check(/^[A-Z][a-z]+$/.test(await wife.locator('.wiz-lin-father .wiz-en').inputValue()), W, 'the father’s English name is not filled in automatically');
  await shot(page, 'batch-3-wizard-wife');
  await page.locator('.wiz-step-spouses .wiz-footer .wiz-next').click();
  await page.waitForSelector('.wiz-step-children');
  let ops = await draftOps(page);
  check(ops.length === 3 && ops[0].link?.as === 'spouse' && ops[0].link?.of === WIZ_SELF && ops[0].person?.surname?.ar === 'العنزي', W, `spouse step ops ${JSON.stringify(ops).slice(0, 300)}`);
  check(ops[1]?.link?.as === 'parent' && ops[1]?.link?.of === ops[0].ref && ops[1]?.person?.gender === 'm' && ops[2]?.link?.of === ops[1]?.ref,
    W, 'the father and grandfather are not added as the male line of the wife');
  check(ops.slice(1).every((o) => o.person?.surname?.ar === 'العنزي' && !o.person?.birth), W, 'the family name is not on the ancestors, or they got a birth year');
  // Children: none → the parents & siblings step (every path now), both parents recorded → only brothers and sisters.
  await page.locator('.wiz-step-children .wiz-footer .wiz-next').click();
  await page.waitForSelector('.wiz-step-parents');
  check(await page.locator('.wiz-step-parents .wiz-parents .wiz-row').count() === 0, W, 'rows for parents who are already recorded');
  const sibs = [['ثامر', 'm'], ['لُجين', 'f']];
  for (let i = 0; i < sibs.length; i++) {
    if (i > 0 || !(await page.locator('.wiz-siblings .wiz-row').count())) { await page.locator('.wiz-siblings .wiz-another').click(); await page.waitForTimeout(200); }
    const row = page.locator('.wiz-siblings .wiz-row').last();
    await row.locator('.wiz-ar').first().fill(sibs[i][0]);
    await row.locator(`.wiz-gender button[data-v="${sibs[i][1]}"]`).click();
  }
  await shot(page, 'batch-4-wizard-siblings');
  await page.locator('.wiz-step-parents .wiz-footer .wiz-next').click();
  await page.waitForSelector('.wiz-step-review');
  ops = await draftOps(page);
  const sibOps = ops.filter((o) => o.op === 'add-person' && o.link?.as === 'sibling');
  check(sibOps.length === 2 && sibOps.every((o) => o.link.of === WIZ_SELF && o.link.share === 'both'), W, `sibling ops ${JSON.stringify(sibOps)}`);
  check((await page.locator('.wiz-review-list li').count()) === 5, W, 'review does not list the 5 changes');
  const r = applyProposal(DATA, { ...newProposal(), ops }, { mode: 'preview', now: new Date().toISOString() });
  check(r.ok, W, `the wizard's draft does not apply: ${JSON.stringify(r.errors).slice(0, 300)}`);
  if (r.ok) {
    const gg = buildGraph(r.data);
    const B = gg.birthUnion(WIZ_SELF)?.id;
    check(sibOps.every((o) => gg.birthUnion(r.idMap[o.ref])?.id === B), W, 'the new brother and sister are not in his birth union');
    const jud = r.idMap[ops[0].ref];
    check(gg.father(jud)?.name?.ar === 'ضاري' && gg.father(gg.father(jud).id)?.name?.ar === 'مشعل', W, 'the wife’s father / grandfather are not recorded');
  }
  problemsOf(W, problems);
  await context.close();
});

// Batch-add follow-ups: a father picked from the tree places the person with his wife; a new father trims the rest of
// the full name kept in the family-name field; the duplicate check reads the lineage; gendered wording.

const firstWord = (s) => String(s || '').trim().split(/\s+/)[0] || '';
const PARTICLE = /^(آل|ال|أبو|ابو|بن|بنت|عبد)$/;
/** Married in (no parents), «حسن كابلي» in the family-name field: a father named after its first word is added. */
const REST_OF_NAME = [G.person('p4uhuquy'), ...people].find((p) => p && knownName(p) && !G.birthUnion(p.id)
  && String(p.surname?.ar || '').trim().split(/\s+/).length >= 2 && !PARTICLE.test(firstWord(p.surname.ar)) && !p.surname?.en)?.id;
/** A father with exactly one wife (and children), whose own father is recorded: offered by «هل الأب أحد هؤلاء؟». */
const oneWifeFather = (p) => p && p.gender === 'm' && knownName(p) && G.spouses(p.id).length === 1 && G.children(p.id).length && knownName(G.father(p.id)) && !!familyName(G, p.id, 'ar');
const ONE_WIFE = [G.person('pgrp61y2'), ...people].find(oneWifeFather)?.id;
const MANY_WIVES = people.find((p) => p.gender === 'm' && knownName(p) && G.spouses(p.id).filter((s) => s.person.gender === 'f').length >= 2 && knownName(G.father(p.id)) && !!familyName(G, p.id, 'ar') && p.id !== ONE_WIFE)?.id;
/** Unmarried living men outside both fathers' lines (each gets a new wife). */
const outside = (p) => [ONE_WIFE, MANY_WIVES].every((x) => x !== p.id && !G.isAncestor(x, p.id) && !G.isAncestor(p.id, x));
const GROOMS = people.filter((p) => p.gender === 'm' && knownName(p) && !p.deceased && !G.spouses(p.id).length && G.father(p.id) && outside(p)
  && ![WIZ_SELF, BATCH_HUSBAND, BATCH_SIB].includes(p.id)).map((p) => p.id);
/** A parent of one daughter only, in a group with a heading («ابنة واحدة»). */
const ONE_DAUGHTER = people.find((p) => G.unionsOf(p.id).some((u) => {
  const kids = G.childrenOfUnion(u.id);
  return kids.length === 1 && kids[0].gender === 'f' && (u.partners || []).some((x) => x !== p.id && G.person(x));
}))?.id;

flow('batch-add follow-ups: father from the tree + his wife; the family-name trim note; «هل هي إحداهن؟»; tree spelling of a family name (owner, ar, 390px)', async (browser) => {
  const W = 'batch-followups';
  if (!check(REST_OF_NAME && ONE_WIFE && MANY_WIVES && GROOMS.length >= 2 && ONE_DAUGHTER, W, 'could not pick the test people')) return;
  const owner = JSON.stringify({ v: 1, token: FAKE_TOKEN, login: 'gtsgate', at: new Date().toISOString() });
  const context = await newContext(browser, { lang: 'ar', width: 390, height: 844, storage: { 'gft.owner.v1': owner } });
  const gh = await fakeGitHubFor(context);
  const page = await context.newPage();
  const problems = watch(page);
  const remote = () => normalizeData(JSON.parse(gh.file('data/family.json')));
  const entry = (i) => page.locator('dialog.modal[open] .dlg-entry').nth(i);
  const waitSaved = async (n) => {
    for (let i = 0; i < 150 && gh.commitsOf().length - 1 < n; i++) await page.waitForTimeout(100);
    await page.waitForFunction(() => globalThis.__gft.saving.length === 0, null, { timeout: 15000 }).catch(() => {});
    await settle(page);
  };
  /** Save; «Is it one of these?» → its title must agree with the gender, then «No, add a new person». */
  const save = async (gender) => {
    await primaryAction(page).click();
    for (let i = 0; i < 6; i++) {
      await page.waitForFunction(() => !document.querySelector('dialog.modal[open]') || !!document.querySelector('dialog.modal[open] .dlg-dupes')
        || !!document.querySelector('dialog.modal[open] .dlg-issues:not([hidden])'), null, { timeout: 5000 });
      if (!(await page.locator('dialog.modal[open]').count())) return;
      if (await page.locator('dialog.modal[open] .dlg-dupes').count()) {
        const title = await page.locator('dialog.modal[open] .modal-title').innerText();
        check(title === (gender === 'f' ? 'هل هي إحداهن؟' : 'هل هو أحد هؤلاء؟'), W, `«Is it one of these?» title for ${gender}: ${title}`);
        await page.locator('dialog.modal[open] .dlg-dupes-no button').click();
        await page.waitForTimeout(150);
        continue;
      }
      const box = page.locator('dialog.modal[open] .dlg-issues:not([hidden])').first();
      if (!check(await box.evaluate((el) => el.classList.contains('notice-warning')), W, `the dialog shows a problem: ${await box.innerText()}`)) return;
      await primaryAction(page).click();
      await page.waitForTimeout(150);
    }
  };
  const openAdd = async (pid, tile) => {
    await load(page, `#/p/${pid}`);
    await page.click('.person-btn-add');
    await modalOpen(page);
    await page.click(`dialog.modal[open] .dlg-tile-${tile}`);
    await page.waitForSelector(`dialog.dlg-add-${tile}[open]`);
    if (tile === 'spouse') { await page.click('dialog.modal[open] .dlg-new-person'); await page.waitForTimeout(200); }
  };
  let commits = 0;

  // (a) A father for a married-in woman whose family-name field holds «حسن كابلي» → one commit, her surname trimmed.
  const R = G.person(REST_OF_NAME);
  const fatherName = firstWord(R.surname.ar);
  const rest = R.surname.ar.trim().split(/\s+/).slice(1).join(' ');
  await openAdd(REST_OF_NAME, 'parent');
  await entry(0).locator('input.form-input-ar[id$="-name"]').fill(fatherName);
  await entry(0).locator('label:has(input[type="radio"][value="m"])').first().click();
  await page.waitForTimeout(500);
  const note = page.locator('dialog.modal[open] .dlg-name-note');
  check(await note.isVisible(), W, 'no family-name trim note for a father named like the start of her family name');
  check((await note.innerText()).includes(`يُحذف «${fatherName}» من اسم العائلة فيصير «${rest}»، ويبقى الاسم: ${personName(R, 'ar')} ${fatherName} ${rest}`), W, `note: ${await note.innerText()}`);
  await shot(page, 'followup-1-name-note');
  await save('m');
  await waitSaved(++commits);
  check(gh.commitsOf().length - 1 === commits, W, `${gh.commitsOf().length - 1} commits, expected ${commits}`);
  let after = remote();
  let ga = buildGraph(after);
  check(after.people[REST_OF_NAME].surname?.ar === rest, W, `surname after a father was added: ${JSON.stringify(after.people[REST_OF_NAME].surname)}`);
  check(ga.father(REST_OF_NAME)?.name?.ar === fatherName && lineageName(ga, REST_OF_NAME, 'ar') === `${personName(R, 'ar')} ${fatherName} ${rest}`, W, `lineage name ${lineageName(ga, REST_OF_NAME, 'ar')}`);

  // (b) A wife whose father is picked from the tree; he has one wife → she is the mother by default.
  const F1 = G.person(ONE_WIFE);
  const wife1 = G.spouses(ONE_WIFE)[0].person;
  await openAdd(GROOMS[0], 'spouse');
  await entry(0).locator('input.form-input-ar[id$="-name"]').fill('سلمى');
  await entry(0).locator('label:has(input[type="radio"][value="f"])').first().click();
  await entry(0).locator('.form-lineage-add').click();
  await entry(0).locator('.form-lineage input.form-input-ar[id$="-lfather"]').fill(F1.name.ar);
  await entry(0).locator('.form-lineage input.form-input-ar[id$="-lgrand"]').fill(G.father(ONE_WIFE).name.ar);
  await entry(0).locator('.form-lineage input.form-input-ar[id$="-surname"]').fill(familyName(G, ONE_WIFE, 'ar'));
  await page.waitForTimeout(700);
  const offer = entry(0).locator('.form-lineage-match .dlg-dupe', { has: page.locator(`a[href="#/p/${ONE_WIFE}"]`) });
  if (check(await offer.count() === 1, W, 'the father is not offered by «هل الأب أحد هؤلاء؟»')) {
    await offer.locator('.dlg-dupe-yes').click();
    await page.waitForTimeout(200);
    const mother = entry(0).locator('.form-lineage-mother');
    check(await mother.isVisible(), W, 'no mother choice under the chosen father');
    check(await mother.locator(`input[type="radio"][value="${wife1.id}"]`).isChecked(), W, 'his only wife is not chosen as the mother');
    check((await mother.innerText()).includes('أمّ أخرى أو غير مذكورة'), W, 'no way to choose another / unknown mother');
    await shot(page, 'followup-2-one-wife');
    await save('f');
    await waitSaved(++commits);
    after = remote();
    ga = buildGraph(after);
    const salma = Object.values(after.people).find((x) => x.name?.ar === 'سلمى' && ga.spouses(x.id).some((s) => s.person.id === GROOMS[0]));
    check(!!salma && ga.father(salma.id)?.id === ONE_WIFE && ga.mother(salma.id)?.id === wife1.id, W, `the new wife's parents: ${salma ? [ga.father(salma.id)?.id, ga.mother(salma.id)?.id] : 'not saved'}`);
    check(!!salma && ga.birthUnion(salma.id)?.id === G.birthUnion(G.children(ONE_WIFE)[0].id)?.id, W, 'she is not with the couple\'s own children');
  }

  // (c) A father with several wives: «من هي الأم؟» must be answered.
  const F2 = G.person(MANY_WIVES);
  const wives2 = G.spouses(MANY_WIVES).map((s) => s.person).filter((p) => p.gender === 'f');
  await openAdd(GROOMS[1], 'spouse');
  await entry(0).locator('input.form-input-ar[id$="-name"]').fill('دعاء');
  await entry(0).locator('label:has(input[type="radio"][value="f"])').first().click();
  await entry(0).locator('.form-lineage-add').click();
  await entry(0).locator('.form-lineage input.form-input-ar[id$="-lfather"]').fill(F2.name.ar);
  await entry(0).locator('.form-lineage input.form-input-ar[id$="-lgrand"]').fill(G.father(MANY_WIVES).name.ar);
  await page.waitForTimeout(700);
  const offer2 = entry(0).locator('.form-lineage-match .dlg-dupe', { has: page.locator(`a[href="#/p/${MANY_WIVES}"]`) });
  if (check(await offer2.count() === 1, W, 'the father with several wives is not offered')) {
    await offer2.locator('.dlg-dupe-yes').click();
    await page.waitForTimeout(200);
    const mother = entry(0).locator('.form-lineage-mother');
    check((await mother.locator('legend').innerText()) === 'من هي الأم؟', W, 'no «من هي الأم؟» for several wives');
    check(await mother.locator('input[type="radio"]').count() === wives2.length + 1, W, 'his wives + «غير مذكورة» are not all offered');
    check(await mother.locator('input[type="radio"]:checked').count() === 0, W, 'a mother is chosen before asking');
    await primaryAction(page).click();
    await page.waitForTimeout(300);
    check(await page.locator('dialog.modal[open]').count() === 1 && (await mother.locator('.field-error').innerText()).includes('يُرجى اختيار الأم'), W, 'saved without choosing the mother');
    await shot(page, 'followup-3-which-mother');
    await mother.locator(`label:has(input[value="${wives2[1].id}"])`).click();
    await save('f');
    await waitSaved(++commits);
    after = remote();
    ga = buildGraph(after);
    const duaa = Object.values(after.people).find((x) => x.name?.ar === 'دعاء' && ga.spouses(x.id).some((s) => s.person.id === GROOMS[1]));
    check(!!duaa && ga.father(duaa.id)?.id === MANY_WIVES && ga.mother(duaa.id)?.id === wives2[1].id, W, 'the chosen mother was not used');
  }
  check(gh.commitsOf().length - 1 === commits, W, `${gh.commitsOf().length - 1} commits, expected ${commits} (one per save)`);

  // (d) A family name typed for a new person takes the English spelling the tree already uses.
  const spelled = people.find((p) => p.surname?.ar && p.surname?.en && p.surname.en !== transliterate(p.surname.ar, { kind: 'surname' }));
  if (spelled) {
    await openAdd(GROOMS[1], 'spouse');
    await entry(0).locator('input.form-input-ar[id$="-name"]').fill('نوال');
  await entry(0).locator('label:has(input[type="radio"][value="f"])').first().click();
    await entry(0).locator('.form-lineage-add').click();
    await entry(0).locator('.form-lineage input.form-input-ar[id$="-surname"]').fill(spelled.surname.ar);
    check(await entry(0).locator('.form-lineage input.form-input-en[id$="-surname-en"]').inputValue() === spelled.surname.en, W, `«${spelled.surname.ar}» not spelled ${spelled.surname.en}`);
    await page.keyboard.press('Escape');
    await modalClosed(page);
  }

  // (e) «ابنة واحدة» for a group whose only child is a daughter
  await load(page, `#/p/${ONE_DAUGHTER}`);
  check((await page.locator('.person-group-head').allInnerTexts()).some((x) => x.includes('ابنة واحدة')), W, 'no «ابنة واحدة» for a group with one daughter');
  problemsOf(W, problems);
  await context.close();
});

flow('wizard follow-ups: «ريم» of خالد القحطاني is not offered ريما; the family-name trim note on the father row; «إضافة أخ أو أخت آخر» (ar, 390px)', async (browser) => {
  const W = 'wizard-followups';
  if (!check(REST_OF_NAME, W, 'could not pick the test people')) return;
  const context = await newContext(browser, { lang: 'ar', width: 390, height: 844 });
  const page = await context.newPage();
  const problems = watch(page);
  const pickSelf = async (id) => {
    await load(page, '#/add-family');
    await page.locator('.wiz-tiles .wiz-tile').nth(0).click(); // "I am in the tree"
    await page.fill('.picker-input', lineageName(G, id, 'ar'));
    await page.waitForSelector('.picker-option');
    await page.locator('.picker-option').first().click();
    await page.waitForSelector('.wiz-step-spouses');
    check((await page.locator('.wiz-focus-name').innerText()).trim() === lineageName(G, id, 'ar'), W, `the wizard is not about ${lineageName(G, id, 'ar')}`);
  };

  // (a) The duplicate check reads the lineage: a «ريم» (any woman named like a wife already in the tree) of another
  // father and family is not offered that wife.
  const rimaLike = people.find((p) => p.gender === 'f' && knownName(p) && G.father(p.id) && knownName(G.father(p.id)) && G.father(p.id).name.ar !== 'خالد'
    && familyName(G, p.id, 'ar') && familyName(G, p.id, 'ar') !== 'القحطاني');
  await pickSelf(WIZ_SELF);
  const row = page.locator('.wiz-step-spouses .wiz-row').last();
  await row.locator('.wiz-ar').first().fill(rimaLike.name.ar);
  await page.waitForTimeout(500);
  const listed = () => row.locator(`.wiz-dup a[href="#/p/${rimaLike.id}"]`).count();
  if (check(await listed() === 1, W, `${rimaLike.name.ar} is not offered for the typed first name alone`)) {
    check((await row.locator('.wiz-dup-title').innerText()) === 'هل هي إحداهن؟', W, `wizard «Is it one of these?» for a wife: ${await row.locator('.wiz-dup-title').innerText()}`);
    await row.locator('.wiz-dup').scrollIntoViewIfNeeded();
    await shot(page, 'followup-4a-wizard-dup-title');
  }
  await row.locator('.wiz-lin-add').click();
  await row.locator('.wiz-lin-father .wiz-ar').fill('خالد');
  await row.locator('.wiz-lin-family .wiz-ar').fill('القحطاني');
  await page.waitForTimeout(500);
  check(await listed() === 0, W, `${lineageName(G, rimaLike.id, 'ar')} is still offered for a «${rimaLike.name.ar}» of خالد القحطاني`);
  await row.locator('.wiz-lin-family').scrollIntoViewIfNeeded();
  await shot(page, 'followup-4-wizard-dup');
  // the tree's spelling of a family name
  const spelled = people.find((p) => p.surname?.ar && p.surname?.en && p.surname.en !== transliterate(p.surname.ar, { kind: 'surname' }));
  if (spelled) {
    await row.locator('.wiz-lin-family .wiz-ar').fill(spelled.surname.ar);
    check(await row.locator('.wiz-lin-family .wiz-en').inputValue() === spelled.surname.en, W, `wizard: «${spelled.surname.ar}» not spelled ${spelled.surname.en}`);
  }

  // (b) Parents step for a married-in woman: a father named like the start of her family name → the note, then the
  // trimmed surname in the same addOps.
  await page.click('.wiz-restart');
  const R = G.person(REST_OF_NAME);
  const fatherName = firstWord(R.surname.ar);
  const rest = R.surname.ar.trim().split(/\s+/).slice(1).join(' ');
  await pickSelf(REST_OF_NAME);
  await page.locator('.wiz-step-spouses .wiz-footer .wiz-next').click();
  await page.waitForSelector('.wiz-step-children');
  await page.locator('.wiz-step-children .wiz-footer .wiz-next').click();
  await page.waitForSelector('.wiz-step-parents');
  check((await page.locator('.wiz-siblings .wiz-another').innerText()).trim() === 'إضافة أخ أو أخت آخر', W, `siblings button: ${await page.locator('.wiz-siblings .wiz-another').innerText()}`);
  const fatherRow = page.locator('.wiz-parents .wiz-row-parent').first();
  await fatherRow.locator('.wiz-ar').first().fill(fatherName);
  await page.waitForTimeout(400);
  const note = fatherRow.locator('.wiz-row-note');
  check(await note.isVisible() && (await note.innerText()).includes(`يُحذف «${fatherName}» من اسم العائلة فيصير «${rest}»، ويبقى الاسم: ${personName(R, 'ar')} ${fatherName} ${rest}`), W, `wizard note: ${await note.innerText().catch(() => '')}`);
  await note.scrollIntoViewIfNeeded();
  await shot(page, 'followup-5-wizard-note');
  await page.locator('.wiz-step-parents .wiz-footer .wiz-next').click();
  await page.waitForSelector('.wiz-step-review');
  const ops = await draftOps(page);
  const edit = ops.find((o) => o.op === 'edit-person' && o.id === REST_OF_NAME);
  check(!!edit && edit.set['surname.ar'] === rest, W, `no trimmed surname in the wizard's ops: ${JSON.stringify(ops).slice(0, 300)}`);
  const r = applyProposal(DATA, { ...newProposal(), ops }, { mode: 'preview', now: new Date().toISOString() });
  check(r.ok && lineageName(buildGraph(r.data), REST_OF_NAME, 'ar') === `${personName(R, 'ar')} ${fatherName} ${rest}`, W, 'the wizard\'s draft does not give the trimmed name');
  problemsOf(W, problems);
  await context.close();
});

// ---------------------------------------------------------------------------------------------------------------
// Milk kinship (الرضاع): ريما عدنان الفواز nursed خالد العقيل; علي عصام عالم is his milk father (the real data).
const RIMA = 'psy6unmh';
const ALI_ALAM = 'pgrp61y2';
const KHALID = people.find((p) => p.name?.ar === 'خالد' && (p.ties || []).some((t) => t.person === RIMA))?.id;
const RAYYAN = G.children(RIMA).find((c) => c.name?.ar === 'الريان')?.id;
const ALIYA = [...G.siblings(ALI_ALAM).full, ...G.siblings(ALI_ALAM).unspecified].find((x) => x.gender === 'f')?.id;
/** A distant cousin of علي (6+ steps; not ريما's blood relative), findable by a unique lineage name: her new milk child. */
const farFromAli = (p) => { const r = findRelationship(G, p.id, ALI_ALAM); return r.type !== 'blood' || r.up + r.down >= 6; };
const MILK_KID = people.find((p) => knownName(p) && !p.deceased && p.gender === 'm' && G.father(p.id) && G.mother(p.id) && !(p.ties || []).length
  && ![WIZ_FATHER, DLG_PERSON, BATCH_SIB, BATCH_HUSBAND, WIZ_SELF, ONE_WIFE, MANY_WIVES, KHALID, ...GROOMS].includes(p.id)
  && findRelationship(G, p.id, RIMA).type !== 'blood' && farFromAli(p)
  && people.filter((q) => lineageName(G, q.id, 'ar') === lineageName(G, p.id, 'ar')).length === 1)?.id;
if (!KHALID || !RAYYAN || !MILK_KID || !ALIYA) throw new Error('could not pick the milk-kinship test people');

flow('milk ties «الرضاع» (owner, ar, 390px + 1280px): from ريما\'s page an existing child + a new one with علي as milk father → ONE commit; labels; removal → one commit; child mode; link existing; visitor draft', async (browser) => {
  const W = 'milk';
  const owner = JSON.stringify({ v: 1, token: FAKE_TOKEN, login: 'gtsgate', at: new Date().toISOString() });
  const context = await newContext(browser, { lang: 'ar', width: 390, height: 844, storage: { 'gft.owner.v1': owner } });
  const gh = await fakeGitHubFor(context);
  const page = await context.newPage();
  const problems = watch(page);
  const remote = () => normalizeData(JSON.parse(gh.file('data/family.json')));
  const waitSaved = async (n) => {
    for (let i = 0; i < 150 && gh.commitsOf().length - 1 < n; i++) await page.waitForTimeout(100);
    await page.waitForFunction(() => globalThis.__gft.saving.length === 0, null, { timeout: 15000 }).catch(() => {});
    await settle(page);
  };
  const wide = async (name, before = null) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.waitForTimeout(250);
    if (before) { await before(); await page.waitForTimeout(150); }
    await shot(page, `${name}-1280`);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(250);
  };
  const kidName = personName(G.person(MILK_KID), 'ar');
  const milkTies = (d, id) => (d.people[id]?.ties || []).filter((x) => x.type === 'milk-child-of').map((x) => x.person);

  // (a) ريما's page → More options → «الرضاع»: the bond already recorded (خالد) and the choice of what to record
  await load(page, `#/p/${RIMA}`);
  check(await page.locator('.owner-pill').count() === 1, W, 'not in owner mode');
  check((await page.locator('.person-sec-ties').innerText().catch(() => '')).includes('الأبناء من الرضاع'), W, 'ريما\'s page has no «الأبناء من الرضاع» group');
  // milk relatives are named with their father and family («خالد عبدالله العقيل»), not by the first name alone
  const khalidFull = lineageName(G, KHALID, 'ar', { depth: 2 });
  check((await page.locator('.person-sec-ties .chip-person').allInnerTexts()).some((x) => x.includes(khalidFull)), W, `the milk chip does not read «${khalidFull}»`);
  await moreOption(page, 'الرضاع');
  await page.waitForSelector('dialog.dlg-milk[open]');
  const dlg = page.locator('dialog.dlg-milk[open]');
  check((await dlg.locator('.dlg-milk-recorded').innerText()).includes(personName(G.person(KHALID), 'ar')), W, 'the recorded bond with خالد is not listed');
  check((await dlg.innerText()).includes('سجلّ عائلي وليس فتوى'), W, 'no disclaimer');
  await pickRadio(page, 'mother');
  check((await dlg.locator('.dlg-milk-children legend').innerText()).includes('من الذي رضع من'), W, 'no «من الذي رضع من …؟» legend');
  // an existing child from another family
  await dlg.locator('.dlg-milk-add input.picker-input').fill(lineageName(G, MILK_KID, 'ar'));
  await page.waitForSelector('dialog.dlg-milk[open] .picker-option');
  await dlg.locator('.picker-option').first().click();
  await page.waitForTimeout(200);
  check((await dlg.locator('.dlg-milk-row').first().innerText()).includes(kidName), W, `the chosen child is not ${kidName}`);
  check(await page.evaluate(() => !!document.activeElement?.matches?.('select.dlg-milk-father-select')), W, `focus after picking a child: ${await page.evaluate(() => document.activeElement?.tagName)}`);
  check(await dlg.locator('.dlg-milk-row').first().locator('select.dlg-milk-father-select').inputValue() === ALI_ALAM, W, 'her only husband علي is not the milk father by default');
  // + a child not in the tree yet
  await dlg.locator('.dlg-milk-another').click();
  await dlg.locator('.dlg-milk-new').click();
  await page.waitForTimeout(200);
  const fresh = dlg.locator('.dlg-milk-row.is-new');
  await fresh.locator('input.form-input-ar[id$="-name"]').fill('سلمان');
  await fresh.locator('label:has(input[type="radio"][value="m"])').first().click();
  // a nursling from another family keeps his lineage: the «+» father and family name (no «يأتيان من الشجرة» hint)
  check(!(await fresh.innerText()).includes('من الشجرة تلقائياً'), W, 'the new milk child\'s form says the father\'s name comes from the tree');
  await fresh.locator('.form-lineage-add').click();
  await fresh.locator('.form-lineage input.form-input-ar[id$="-lfather"]').fill('مشعل');
  await fresh.locator('.form-lineage input.form-input-ar[id$="-surname"]').fill('العتيبي');
  await dlg.locator('.dlg-milk-note input').fill('أرضعتهما في سنتهما الأولى');
  await page.waitForTimeout(400);
  const prev = await dlg.locator('.dlg-milk-preview').innerText();
  check(prev.includes(`${kidName} ابنٌ لـ`) && prev.includes('من الرضاع') && prev.includes('دان'), W, `preview: ${prev}`);
  const scrollTo = (sel, block = 'start') => dlg.locator(sel).first().evaluate((el, b) => el.scrollIntoView({ block: b }), block);
  await dlg.locator('.modal-body').evaluate((el) => { el.scrollTop = 0; });
  await page.waitForTimeout(150);
  await shot(page, 'milk-1a-mother-top');
  await scrollTo('.dlg-milk-children');
  await page.waitForTimeout(150);
  await shot(page, 'milk-1-mother-2-children');
  await scrollTo('.dlg-milk-preview', 'end');
  await page.waitForTimeout(150);
  await shot(page, 'milk-1c-mother-preview');
  await wide('milk-1-mother-2-children', () => scrollTo('.dlg-milk-mode'));
  await saveBatch(page, W);
  await waitSaved(1);
  check(gh.commitsOf().length - 1 === 1, W, `${gh.commitsOf().length - 1} commits for one save of two milk children, expected 1`);
  check(JSON.stringify([...gh.commitsOf()[0].files].sort()) === JSON.stringify(['data/changelog.json', 'data/family.json']), W, `the commit changed ${gh.commitsOf()[0].files}`);
  let after = remote();
  check(JSON.stringify(milkTies(after, MILK_KID)) === JSON.stringify([RIMA, ALI_ALAM]), W, `ties of ${MILK_KID}: ${JSON.stringify(after.people[MILK_KID].ties)}`);
  check(after.people[MILK_KID].ties[0]?.note?.ar === 'أرضعتهما في سنتهما الأولى', W, 'the note is not on the mother\'s tie');
  const salman = Object.values(after.people).find((x) => x.name?.ar === 'سلمان' && JSON.stringify(milkTies(after, x.id)) === JSON.stringify([RIMA, ALI_ALAM]));
  check(!!salman, W, 'the new milk child سلمان is not committed with ties to ريما and علي');
  let ga = buildGraph(after);
  check(ga.father(salman?.id)?.name?.ar === 'مشعل' && after.people[salman?.id]?.surname?.ar === 'العتيبي' && ga.father(salman?.id)?.surname?.ar === 'العتيبي', W, `the new milk child's lineage: ${salman ? lineageName(ga, salman.id, 'ar') : 'not saved'}`);
  check(ga.birthUnion(MILK_KID)?.id === G.birthUnion(MILK_KID)?.id, W, 'a milk child lost his own parents');
  check(!ga.children(RIMA).some((c) => c.id === MILK_KID || c.id === salman?.id) && !ga.children(ALI_ALAM).some((c) => c.id === salman?.id), W, 'a milk child became ريما\'s (or علي\'s) child');

  // (a2) «هل هو أحد هؤلاء؟» for a new child: a second «خالد» → yes, it is خالد (already her milk son) → nothing to save
  await load(page, `#/p/${RIMA}`);
  await moreOption(page, 'الرضاع');
  await page.waitForSelector('dialog.dlg-milk[open]');
  await pickRadio(page, 'mother');
  await dlg.locator('.dlg-milk-new').click();
  await page.waitForTimeout(200);
  await dlg.locator('.dlg-milk-row.is-new input.form-input-ar[id$="-name"]').fill('خالد');
  await dlg.locator('.dlg-milk-row.is-new label:has(input[type="radio"][value="m"])').first().click();
  await primaryAction(page).click();
  await page.waitForSelector('dialog.dlg-milk[open] .dlg-dupes', { timeout: 4000 }).catch(() => {});
  const khalidDupe = dlg.locator('.dlg-dupe', { has: page.locator(`a[href="#/p/${KHALID}"]`) });
  if (check(await khalidDupe.count() === 1, W, 'a second «خالد» is not checked against خالد, her recorded milk son')) {
    await shot(page, 'milk-1d-dupes');
    await khalidDupe.locator('.dlg-dupe-yes').click();
    await page.waitForTimeout(250);
    const info = await dlg.locator('.dlg-issues:not([hidden])').first().innerText().catch(() => '');
    check(info.includes('الصلة مسجّلة من قبل'), W, `after «نعم، ربطهما» on a recorded bond: ${info}`);
  }
  await page.keyboard.press('Escape');
  await modalClosed(page);
  check(gh.commitsOf().length - 1 === 1, W, 'the duplicate milk child was committed');

  // (a3) the add-child dialog's «ابن أو ابنة من الرضاع» takes what was typed there along
  await page.click('.person-btn-add');
  await modalOpen(page);
  await page.click('dialog.modal[open] .dlg-tile-child');
  await page.waitForSelector('dialog.dlg-add-child[open]');
  await page.locator('dialog.modal[open] .dlg-entry input.form-input-ar[id$="-name"]').first().fill('سلمى');
  await page.locator('dialog.modal[open] .dlg-entry label:has(input[type="radio"][value="f"])').first().click();
  await page.locator('dialog.modal[open] details.dlg-kind-wrap summary').click();
  await page.locator('dialog.modal[open] .dlg-kind-milk').click();
  await page.waitForSelector('dialog.dlg-milk[open]');
  const carried = dlg.locator('.dlg-milk-row.is-new');
  check(await carried.count() === 1 && await carried.locator('input.form-input-ar[id$="-name"]').inputValue() === 'سلمى'
    && await carried.locator('input[type="radio"][value="f"]').first().isChecked(), W, 'the child typed in the add-child dialog is not carried into «الرضاع»');
  await page.keyboard.press('Escape');
  await modalClosed(page);

  // (b) the child's page: «الأم من الرضاع» / «الأب من الرضاع», milk siblings through ريما
  await load(page, `#/p/${MILK_KID}`);
  const ties = page.locator('.person-sec-ties');
  const tiesText = await ties.innerText().catch(() => '');
  check(tiesText.includes('الأم من الرضاع') && tiesText.includes('الأب من الرضاع'), W, `ties section: ${tiesText}`);
  check(tiesText.includes('الإخوة والأخوات من الرضاع') && tiesText.includes('عن طريق') && tiesText.includes('الريان') && tiesText.includes('سلمان'), W, `milk siblings: ${tiesText}`);
  await ties.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(150);
  await shot(page, 'milk-2-person-ties');
  await page.setViewportSize({ width: 1280, height: 900 });
  await ties.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(250);
  await shot(page, 'milk-2-person-ties-1280');
  await page.setViewportSize({ width: 390, height: 844 });

  // (c) the relationship view: علياء (علي's sister) is his milk aunt; الريان → خالد: milk brother
  await go(page, `#/relationship/${MILK_KID}/${RIMA}`);
  const head0 = await page.locator('.rel-headline').innerText().catch(() => '');
  check(/أم .+ من الرضاع/.test(head0), W, `${MILK_KID} → ريما: ${head0}`);
  check(await page.locator('.rel-result-milk .rel-milk-note').count() === 1, W, 'no «صلة من الرضاع، لا تُغيّر النسب.» note');
  // علياء (علي's sister): his milk aunt — the label, or «وهي أيضاً …» under a distant blood relation
  await go(page, `#/relationship/${MILK_KID}/${ALIYA}`);
  const res = await page.locator('.rel-result').innerText().catch(() => '');
  check(/عمّة .+ من الرضاع/.test(res), W, `${MILK_KID} → علياء: ${res}`);
  await go(page, `#/relationship/${RAYYAN}/${KHALID}`);
  const head2 = await page.locator('.rel-headline').innerText().catch(() => '');
  check(head2.includes('أخو الريان من الرضاع'), W, `الريان → خالد: ${head2}`);
  // the chart: a dashed link labelled «من الرضاع»; the step words stay in the screen-reader list
  check((await page.locator('.rel-steps').textContent().catch(() => '')).includes('ابن من الرضاع'), W, 'the step list has no «ابن من الرضاع» step');
  check((await page.locator('.rel-chart-tag.is-milk').innerText().catch(() => '')).includes('من الرضاع') && await page.locator('.rel-chart path.rel-link-tie').count() >= 1, W, 'the chart has no dashed «من الرضاع» link');
  await page.locator('.rel-result').evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await page.waitForTimeout(150);
  await shot(page, 'milk-3-relationship');
  await page.evaluate(() => window.scrollTo(0, 0));
  await wide('milk-3-relationship');

  // (d) the chart: never drawn as parentage; a small heart on ريما's card, a line in her popover
  await go(page, `#/tree/${ALI_ALAM}?view=chart`);
  await page.waitForSelector('.tree-card', { timeout: 8000 }).catch(() => {});
  check(await page.locator(`.tree-card[data-pid="${MILK_KID}"]`).count() === 0 && await page.locator(`.tree-card[data-pid="${salman?.id}"]`).count() === 0, W, 'a milk child is drawn in the chart');
  const rimaCard = page.locator(`.tree-card[data-pid="${RIMA}"]`).first();
  if (await rimaCard.count()) {
    check(await rimaCard.locator('.badge-milk').count() === 1, W, 'no milk badge on ريما\'s card');
    await rimaCard.click();
    await page.waitForSelector('.tree-pop', { timeout: 3000 }).catch(() => {});
    check((await page.locator('.tree-pop-milk').innerText().catch(() => '')).includes('من الرضاع'), W, 'no «من الرضاع:» line in ريما\'s popover');
    await page.waitForTimeout(500); // the popover's fade-in
    await shot(page, 'milk-4-tree-popover');
  } else check(false, W, 'ريما has no card in علي\'s chart');

  // (e) removal: one bond, the pair (ريما and علي) together, a reason → one commit
  await load(page, `#/p/${RIMA}`);
  await moreOption(page, 'الرضاع');
  await page.waitForSelector('dialog.dlg-milk[open]');
  await dlg.locator(`.dlg-milk-rec-remove[data-key^="${MILK_KID}|"]`).click(); // (by id: ريما has another milk son of the same name)
  await page.waitForTimeout(200);
  check((await dlg.locator('.modal-title').innerText()) === 'إزالة رابطة الرضاع', W, 'no «إزالة رابطة الرضاع» panel');
  check((await dlg.locator('.dlg-lead').first().innerText()).includes('وزوجها'), W, 'the removal does not name her husband');
  const reasons = await dlg.locator('select option').allInnerTexts();
  check(reasons.includes('سُجّلت عن طريق الخطأ') && !reasons.some((x) => x.includes('الشخص')), W, `removal reasons: ${reasons}`);
  await dlg.locator('.modal-actions .dlg-back').click();
  await page.waitForTimeout(200);
  check(await page.evaluate(() => !!document.activeElement?.classList?.contains('dlg-milk-rec-remove')), W, 'focus after «رجوع» is not on the bond\'s «إزالة»');
  await dlg.locator(`.dlg-milk-rec-remove[data-key^="${MILK_KID}|"]`).click(); // (by id: ريما has another milk son of the same name)
  await page.waitForTimeout(200);
  await dlg.locator('select').selectOption('entered-by-mistake');
  await shot(page, 'milk-5-remove');
  await dlg.locator('.modal-actions .btn-danger').click();
  await modalClosed(page);
  await waitSaved(2);
  check(gh.commitsOf().length - 1 === 2, W, `${gh.commitsOf().length - 1} commits after the removal, expected 2`);
  after = remote();
  check(milkTies(after, MILK_KID).length === 0 && milkTies(after, KHALID).length === 2, W, `after removal: ${JSON.stringify(after.people[MILK_KID].ties)} / خالد ${JSON.stringify(after.people[KHALID].ties)}`);

  // (f) child mode: «رضع … من امرأة» — ريما from the tree, her husband علي preselected as milk father (nothing saved)
  await load(page, `#/p/${MILK_KID}`);
  await moreOption(page, 'الرضاع');
  await page.waitForSelector('dialog.dlg-milk[open]');
  check(await dlg.locator('input[type="radio"][value="child"]').count() === 1 && await dlg.locator('input[type="radio"][value="mother"]').count() === 0, W, 'a man is offered «أرضعت {name} طفلاً»');
  check(await dlg.locator('input[type="radio"][value="father"]').count() === (G.spouses(MILK_KID).some((x) => x.person.gender === 'f') ? 1 : 0), W, '«أرضعت إحدى زوجاته طفلاً» does not follow his marriages');
  await pickRadio(page, 'child');
  await dlg.locator('.dlg-milk-who input.picker-input').fill('ريما عدنان');
  await page.waitForSelector('dialog.dlg-milk[open] .picker-option');
  await dlg.locator('.picker-option').first().click();
  await page.waitForTimeout(250);
  check(await dlg.locator(`.dlg-milk-father-choice input[value="${ALI_ALAM}"]`).isChecked(), W, 'علي is not preselected as milk father');
  check(await dlg.locator('.dlg-milk-father-choice input[value="none"]').count() === 1, W, 'no «غير مذكور» choice');
  await shot(page, 'milk-6-child-mode');
  await wide('milk-6-child-mode');
  await dlg.locator('.modal-actions .btn-ghost').first().click();
  await modalClosed(page);

  // (g) Link existing → «أمّ من الرضاع» opens the nursing dialog (never move-person)
  await moreOption(page, 'ربط شخص موجود في الشجرة');
  check(await page.locator('dialog.modal[open] input[type="radio"][value="milkMother"], dialog.modal[open] input[type="radio"][value="milkChild"]').count() === 0, W, 'the milk choices are radios (arrowing through them leaves the dialog)');
  await page.locator('dialog.modal[open] input[type="radio"][value="sibling"]').focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowUp');
  await page.waitForTimeout(200);
  check(await page.locator('dialog.dlg-link[open]').count() === 1 && await page.locator('dialog.dlg-milk[open]').count() === 0, W, 'arrowing through «ربط شخص موجود» left the dialog');
  await page.locator('dialog.modal[open] .dlg-link-milk-mother').click();
  await page.waitForSelector('dialog.dlg-milk[open]', { timeout: 4000 }).catch(() => {});
  check(await page.locator('dialog.dlg-milk[open] .dlg-milk-who').count() === 1, W, 'Link existing → «أمّ من الرضاع» did not open the nursing dialog in child mode');
  await page.keyboard.press('Escape');
  await modalClosed(page).catch(() => {});
  check(gh.commitsOf().length - 1 === 2, W, 'cancelled dialogs committed something');
  problemsOf(W, problems);
  await context.close();

  // (h) a visitor: the same save is two add-tie ops in the draft (no move-person); it applies in final mode
  const vctx = await newContext(browser, { lang: 'ar', width: 390, height: 844 });
  const vpage = await vctx.newPage();
  const vproblems = watch(vpage);
  await load(vpage, `#/p/${RIMA}`);
  await moreOption(vpage, 'الرضاع');
  await vpage.waitForSelector('dialog.dlg-milk[open]');
  await pickRadio(vpage, 'mother');
  await vpage.locator('dialog.dlg-milk[open] .dlg-milk-add input.picker-input').fill(lineageName(G, MILK_KID, 'ar'));
  await vpage.waitForSelector('dialog.dlg-milk[open] .picker-option');
  await vpage.locator('dialog.dlg-milk[open] .picker-option').first().click();
  await saveBatch(vpage, W);
  const ops = await draftOps(vpage);
  check(JSON.stringify(ops.map((o) => [o.op, o.id, o.person])) === JSON.stringify([['add-tie', MILK_KID, RIMA], ['add-tie', MILK_KID, ALI_ALAM]]), W, `visitor draft ops: ${JSON.stringify(ops)}`);
  const vres = applyProposal(DATA, { ...newProposal(), ops }, { mode: 'final', now: new Date().toISOString() });
  check(vres.ok, W, `the visitor's milk proposal does not apply: ${JSON.stringify(vres.errors)}`);
  check(describeProposal({ ...newProposal(), ops }, G, 'ar').lines.every((l) => l.includes('من الرضاع')), W, 'describeProposal does not say «من الرضاع»');
  // reopened: the bond is «لم تُنشر بعد», and how to undo it is written in sight (not only in a tooltip)
  await moreOption(vpage, 'الرضاع');
  await vpage.waitForSelector('dialog.dlg-milk[open]');
  const vdlg = vpage.locator('dialog.dlg-milk[open]');
  check(await vdlg.locator('.dlg-milk-rec', { hasText: kidName }).filter({ hasText: 'لم تُنشر بعد' }).count() === 1, W, 'the visitor\'s bond is not marked «لم تُنشر بعد»');
  const pnote = vdlg.locator('.dlg-milk-pending-note');
  check(await pnote.isVisible() && (await pnote.innerText()).includes('ينتظر الموافقة') && await pnote.locator('a[href="#/draft"]').count() === 1, W, 'no visible note on how to undo a bond not published yet');
  await vdlg.locator('.dlg-milk-pending-note').evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await shot(vpage, 'milk-7-visitor-pending');
  await vpage.keyboard.press('Escape');
  await modalClosed(vpage);
  problemsOf(W, vproblems);
  await vctx.close();
});

// ---------------------------------------------------------------------------------------------------------------
// The relationship chart (#/relationship): the path drawn like the tree — rows by generation, the common ancestor on
// top, a marriage as a side step, a milk link dashed and labelled, a long path folded in the middle.
const REL_HAIYAM = 'paullo7y'; // ابنة ابن عمّ والد علي: up 3, down 3
const REL_ABDALLAH = people.find((p) => p.name?.ar === 'عبدالله' && /طلال/.test(G.father(p.id)?.name?.ar || ''))?.id; // ~34 generations each side
const REL_ESSAM = 'pmos5c5h'; // the keeper's father
const REL_NOUF = 'ptiafno2'; // his wife's daughter (the keeper's maternal half-sister)
const REL_UNCLE_WIFE = 'pdchduqz'; // the keeper's paternal uncle's wife
const REL_INLAW = people.find((p) => findRelationship(G, ALI_ALAM, p.id).steps.map((s) => s.kind).join() === 'parent,child,spouse')?.id; // brother's wife

flow('relationship chart: rows by generation, A on the right in Arabic, no overlap; milk dashed; the long path folds and expands (ar + en, 390px + 1280px)', async (browser) => {
  const W = 'relationship';
  if (!G.person(REL_HAIYAM) || !REL_ABDALLAH || !REL_INLAW || ![REL_ESSAM, REL_NOUF, REL_UNCLE_WIFE, RIMA].every((id) => G.person(id))) { fail(W, 'could not pick the relationship test people'); return; }
  const haiyam = findRelationship(G, ALI_ALAM, REL_HAIYAM);
  const long = findRelationship(G, ALI_ALAM, REL_ABDALLAH);
  for (const lang of ['ar', 'en']) {
    for (const [width, height] of [[390, 844], [1280, 900]]) {
      const tag = `${lang}-${width}`;
      const where = `${W} ${tag}`;
      const context = await newContext(browser, { lang, width, height, theme: width === 390 ? 'dark' : 'light', storage: { 'gft.me': JSON.stringify(ALI_ALAM) } });
      const page = await context.newPage();
      const problems = watch(page);
      const cards = () => page.$$eval('.rel-chart .rel-card', (els) => els.map((el) => {
        const r = el.getBoundingClientRect();
        return { id: el.dataset.pid, row: Number(el.dataset.row), x: r.left, y: r.top, w: r.width, h: r.height, href: el.getAttribute('href'), apex: el.classList.contains('is-apex') };
      }));
      const overlaps = (cs) => cs.some((a, i) => cs.some((b, j) => i !== j && a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1));

      // (a) the keeper and هيام: an upside-down V, rows by generation
      await load(page, `#/relationship/${ALI_ALAM}/${REL_HAIYAM}`);
      await page.waitForSelector('.rel-chart .rel-card', { timeout: 8000 }).catch(() => {});
      check(await page.locator('.rel-chain').count() === 0, where, 'the old linear chain is still drawn');
      let cs = await cards();
      check(cs.length === haiyam.path.length, where, `${cs.length} cards for a path of ${haiyam.path.length}`);
      const byRow = new Map();
      for (const c of cs) byRow.set(c.row, [...(byRow.get(c.row) || []), c]);
      check([...byRow.values()].every((r) => new Set(r.map((c) => Math.round(c.y))).size === 1), where, 'people of the same generation are not on the same line');
      const rowsY = [...byRow.keys()].sort((a, b) => a - b).map((r) => byRow.get(r)[0].y);
      check(rowsY.every((y, i) => !i || y > rowsY[i - 1]), where, 'rows do not go down by generation');
      check(byRow.get(0)?.length === 1 && byRow.get(0)[0].id === haiyam.lca && byRow.get(0)[0].apex, where, 'the common ancestor is not alone in the top row');
      check(await page.locator('.rel-card.is-apex .rel-apex-tag').innerText().catch(() => '') === (lang === 'ar' ? 'الجدّ المشترك' : 'Common ancestor'), where, 'no «الجدّ المشترك» caption on the apex');
      const A = cs.find((c) => c.id === ALI_ALAM);
      const B = cs.find((c) => c.id === REL_HAIYAM);
      check(A && B && Math.round(A.y) === Math.round(B.y), where, 'A and B (same generation) not on one line');
      check(A && B && (lang === 'ar' ? A.x > B.x : A.x < B.x), where, `A is not on the ${lang === 'ar' ? 'right' : 'left'}`);
      check(!overlaps(cs), where, 'cards overlap');
      check(cs.every((c) => c.href === `#/p/${encodeURIComponent(c.id)}`), where, 'a card is not a link to the person');
      check(await page.locator('.rel-steps li').count() === haiyam.path.length, where, 'the screen-reader step list is missing steps');
      check((await page.locator('.rel-steps').textContent()).includes(lang === 'ar' ? 'والد' : 'father'), where, 'the step list lost its role words');
      check(await page.locator('.rel-chart .tree-link').count() > 0, where, 'no connectors drawn');
      check(!(await overflowAt(page)), where, `page overflow: ${await overflowAt(page)}`);
      if (width === 390) {
        const fits = await page.$eval('.rel-chart-scroll', (el) => el.scrollWidth <= el.clientWidth + 1);
        check(fits, where, 'two columns do not fit a phone');
      }
      await page.locator('.rel-path').evaluate((el) => el.scrollIntoView({ block: 'start' }));
      await shot(page, `relationship-1-haiyam-${tag}`);

      // (b) an in-law: the brother and his wife side by side, joined by the marriage line with its ring
      await go(page, `#/relationship/${ALI_ALAM}/${REL_INLAW}`);
      await page.waitForSelector('.rel-chart .rel-card', { timeout: 8000 }).catch(() => {});
      cs = await cards();
      const w = cs.find((c) => c.id === REL_INLAW);
      const brother = cs.find((c) => c.id === findRelationship(G, ALI_ALAM, REL_INLAW).path[2]);
      check(w && brother && Math.round(w.y) === Math.round(brother.y), where, 'the brother\'s wife is not on his row');
      check(await page.locator('.rel-chart .tree-couple').count() === 1 && await page.locator('.rel-chart .tree-knot').count() === 1, where, 'no marriage line with a ring');
      check(!overlaps(cs) && !(await overflowAt(page)), where, 'in-law chart overlaps or overflows the page');
      await page.locator('.rel-path').evaluate((el) => el.scrollIntoView({ block: 'start' }));
      await shot(page, `relationship-2-inlaw-${tag}`);

      // (c) milk: الريان → خالد — a dashed link labelled «من الرضاع» / "milk"
      await go(page, `#/relationship/${RAYYAN}/${KHALID}`);
      await page.waitForSelector('.rel-chart .rel-card', { timeout: 8000 }).catch(() => {});
      check((await page.locator('.rel-chart-tag.is-milk').innerText().catch(() => '')).includes(lang === 'ar' ? 'من الرضاع' : 'milk'), where, 'the milk link has no label');
      check(await page.locator('.rel-chart path.rel-link-tie').count() >= 1, where, 'the milk link is not dashed');
      cs = await cards();
      check(cs.length === 3 && Math.round(cs[0].y) === Math.round(cs[2].y), where, 'milk brothers not on one row');
      await page.locator('.rel-path').evaluate((el) => el.scrollIntoView({ block: 'start' }));
      await shot(page, `relationship-3-milk-${tag}`);

      // (d) the long Al-Aqeel path: folded, both sides aligned; «إظهار كل الأجيال» expands in place
      await go(page, `#/relationship/${ALI_ALAM}/${REL_ABDALLAH}`);
      await page.waitForSelector('.rel-chart .rel-card', { timeout: 8000 }).catch(() => {});
      cs = await cards();
      check(await page.locator('.rel-fold').count() === 1, where, 'the long path is not folded');
      check(cs.length < 16, where, `${cs.length} cards drawn for a folded path`);
      const rowsOf = (list) => { const m = new Map(); for (const c of list) m.set(c.row, [...(m.get(c.row) || []), c]); return m; };
      check([...rowsOf(cs).values()].every((r) => new Set(r.map((c) => Math.round(c.y))).size === 1), where, 'the folded path\'s generations are not aligned');
      const foldText = await page.locator('.rel-fold-count').innerText().catch(() => '');
      check(lang === 'ar' ? /جيل/.test(foldText) : /generations/.test(foldText), where, `fold label: ${foldText}`);
      check(!overlaps(cs) && !(await overflowAt(page)), where, 'long chart overlaps or overflows the page');
      await page.locator('.rel-fold').evaluate((el) => el.scrollIntoView({ block: 'center' }));
      await shot(page, `relationship-4-long-folded-${tag}`);
      await page.locator('.rel-fold-btn').click();
      await page.waitForTimeout(150);
      cs = await cards();
      check(await page.locator('.rel-fold').count() === 0 && cs.length === long.path.length, where, `expanded: ${cs.length} of ${long.path.length} cards`);
      check(new Set(cs.map((c) => Math.round(c.y))).size === Math.max(...cs.map((c) => c.row)) + 1, where, 'expanded rows not one per generation');
      check(await page.evaluate(() => !!document.activeElement?.closest('.rel-card')), where, 'focus did not move to the first unfolded card');
      check(!overlaps(cs), where, 'expanded cards overlap');
      await shot(page, `relationship-5-long-expanded-${tag}`);
      // «طيّ الأجيال الوسطى» folds again and keeps the keyboard focus on the fold's button
      await page.locator('.rel-fold-again button').focus();
      await page.keyboard.press('Enter');
      await page.waitForTimeout(150);
      check(await page.locator('.rel-fold').count() === 1, where, 'folding again did not fold');
      check(await page.evaluate(() => document.activeElement?.classList.contains('rel-fold-btn')), where, 'focus was lost after folding again');

      // (e) a child beside a marriage it was not born of: عصام → نوف (his wife's daughter) — «من زواج آخر»
      await go(page, `#/relationship/${REL_ESSAM}/${REL_NOUF}`);
      await page.waitForSelector('.rel-chart .rel-card', { timeout: 8000 }).catch(() => {});
      check((await page.locator('.rel-chart-tag.is-other').innerText().catch(() => '')).includes(lang === 'ar' ? 'من زواج آخر' : 'other marriage'), where, 'the step-child link has no «من زواج آخر» label');
      check(await page.locator('.rel-chart .rel-apex-tag').count() === 0, where, 'a «الجدّ المشترك» caption on a step-relation');
      await page.locator('.rel-path').evaluate((el) => el.scrollIntoView({ block: 'start' }));
      await shot(page, `relationship-6-stepchild-${tag}`);

      // (f) an in-law path (the keeper → his uncle's wife) names no common ancestor: the peak is not hers
      await go(page, `#/relationship/${ALI_ALAM}/${REL_UNCLE_WIFE}`);
      await page.waitForSelector('.rel-chart .rel-card', { timeout: 8000 }).catch(() => {});
      check(await page.locator('.rel-chart .rel-card').count() > 2 && await page.locator('.rel-chart .rel-apex-tag').count() === 0, where, 'an in-law chart shows «الجدّ المشترك»');

      // (g) four columns (ريما → her husband's uncle's wife): the chart scrolls inside its card, says so, and Tab
      // brings B's card fully into view
      await go(page, `#/relationship/${RIMA}/${REL_UNCLE_WIFE}`);
      await page.waitForSelector('.rel-chart .rel-card', { timeout: 8000 }).catch(() => {});
      const scrolls = await page.$eval('.rel-chart-scroll', (el) => el.scrollWidth > el.clientWidth + 1);
      check(await page.locator('.rel-scroll-hint').isVisible() === scrolls, where, `scroll hint shown=${await page.locator('.rel-scroll-hint').isVisible()} while scrolling=${scrolls}`);
      check(!(await overflowAt(page)), where, 'four-column chart overflows the page');
      if (scrolls) {
        await page.locator(`.rel-card[data-pid="${REL_UNCLE_WIFE}"]`).focus();
        await page.waitForTimeout(100);
        const seen = await page.$eval(`.rel-card[data-pid="${REL_UNCLE_WIFE}"]`, (el) => {
          const s = el.closest('.rel-chart-scroll').getBoundingClientRect(); const r = el.getBoundingClientRect();
          return r.left >= s.left - 1 && r.right <= s.right + 1;
        });
        check(seen, where, 'the focused card stays scrolled out of view');
      }
      await page.locator('.rel-path').evaluate((el) => el.scrollIntoView({ block: 'start' }));
      await shot(page, `relationship-7-four-columns-${tag}`);
      for (const p of problems) fail(where, p);
      await context.close();
    }
  }
});

async function main() {
  await new Promise((resolve, reject) => { httpServer.once('error', reject); httpServer.listen(PORT, '127.0.0.1', resolve); });
  const browser = await chromium.launch();
  const started = Date.now();
  try {
    if (!FLOWS_ONLY) {
      await i18nCheck(browser);
      await routeSweep(browser);
    }
    if (!ROUTES_ONLY) {
      for (const [name, fn] of FLOWS) {
        if (ONLY_FLOW && !name.includes(ONLY_FLOW)) continue;
        console.log(`• flow ${name}`);
        try { await fn(browser); } catch (e) { fail(`flow ${name}`, e.stack || e.message); }
      }
    }
  } finally {
    await browser.close();
    httpServer.close();
  }
  const secs = ((Date.now() - started) / 1000).toFixed(0);
  console.log(`\nScreenshots: ${SHOTS}`);
  if (failures.length) {
    console.log(`\nFAILED — ${failures.length} problem(s) in ${checks} checks (${secs}s):`);
    for (const f of failures) console.log(`  - ${f}`);
    process.exit(1);
  }
  console.log(`\nOK — ${checks} checks passed (${secs}s).`);
}

main().catch((e) => { console.error(e); process.exit(1); });
