// Home page family trees (docs/SPEC.md §7.2): one illustrated tree per family branch, in the spirit of a traditional
// family-tree poster — a tapered trunk that carries the founder and the single line of ancestors, branches that climb,
// those who have families of their own as name tags on them, everyone else as a leaf with their FIRST name written inside
// it; each generation in its own colour, each set of brothers on a ground of its own, all in one full green crown.
//
// This file builds the families (familyTrees, homeSpecials) and the section of the page (abstractTree: the cards, the
// options, the phone switch, the popover, the viewer). How a tree grows — ONE rule for every family — is tree-layout.js; how
// it is drawn, tree-draw.js and tree-shapes.js; tests/home-tree-rules.mjs holds the rules on the finished trees.
//
// Who is on a tree: the men of the family's line, always. Three options add to them (LEAF_CATS; each device remembers its
// own; a chip shows its new state at once, the trees follow), each in its own colour (and outline or pattern, for
// colour-blind readers):
//   • «الأمهات والزوجات»: each wife a pill stuck to her husband, her children growing from her. A divorced wife with children
//     from that marriage stays, like any other wife — named as his former wife, with no ring where they meet, only when the
//     keeper lets the site show divorces (config "showDivorce") —; without children she is left out.
//   • «البنات»: the daughters of the line.
//   • «أبناء البنات»: each daughter with children is a tag, as her brothers with families are, and her children stand round a
//     stem of her own — ONE generation: they are of their father's line, and go on in his tree —, in a colour of their own;
//     with «الأمهات والزوجات» her husband is joined to her — of several husbands, each with his own children growing from
//     him, those of a father who is not drawn from her. It works without «البنات»: then only these daughters are drawn.
//     The children of a daughter and a man of this line are drawn once, under him; she and her daughters by him come with
//     «البنات», like the line's other daughters.
// Somebody of the tree who is also a wife or a husband on it (cousins who married) has a pill there, too. A child with no
// gender recorded yet (a nameless placeholder) is not drawn.
//
//   abstractTree(graph, { lang, home, owner }) → <section> element (call .dispose() when the view goes away)
//     home  = config.json "home" ({hiddenTrees: [head ids], hiddenBridges: ["<husbandId>|<wifeId>"],
//             shownBridges: ["<husbandId>|<wifeId>"], order: [head ids]}): hidden trees and «يلتقي» captions are shown
//             to nobody; `order` sets the order of the families (SPEC §7.2, §6.1).
//     owner = {save(patch)} in owner mode only: one low-key «تخصيص الصفحة الرئيسية» / "Customise the home page" button
//             in the section title, which opens the panel of home-customise.js (show / hide and re-arrange every
//             family, show / hide the «يلتقي» lines; one save = one commit). Visitors never see it.
//
// Which families get a drawing: only those whose male line has a CROWN (the top of the trunk has sons, so there are
// name tags / leaves even with men only). A family that is a single line of men (every man on the trunk — typically
// the family of someone who married in, added for her lineage) would be a bare trunk: it is named instead in one
// compact line under the trees, «عائلات أخرى: …» / "Other families: …", each name a link to its detailed tree. The
// test is independent of the options, so toggling "daughters" never moves a family between the two. The phone
// family switch lists the drawn families only.
//
// Order: home.order (the keeper's, from the panel) first, then the families it does not name in their natural order
// (graph.branches(): the family of the root person, then by size). The same order is used for the drawn trees, the
// phone family switch (its first family is the one shown — a family a device picked on the switch is shown again only
// until the keeper re-arranges the trees: rememberedFamily) and the names of «عائلات أخرى». Special entries of
// home.order ("<kind>:<name>") name the special trees ("tree:ahl-al-bayt", below); one the panel does not list (a
// special tree not in the data) is kept in its place by every save of the panel (homeOrderFor).
//
// Trunks: the founder and the single line of sons above him carry their names. A man whose other sons have no children
// does not end the trunk — they grow beside his name, and it goes on through the one son whose line does (trunkLine); nor
// does a short side family beside a line that goes on long: a son with a family of two generations at most and SHORT_MAX
// people (shortFamily) grows beside his father's name with his children. Where the man at the top of a trunk has two or
// more sons with children, each carrying a long single line on (FORK_MIN = 4 generations or more before it branches:
// forkOf), the trunk forks: from the top of the base trunk a big trunk rises for each, carrying the names of its line up to
// where it branches into a family, its own crown — or where it forks again the same way (nested forks).
//
// THE CARD: a tree is laid out for the screen that shows it (fitOf) — a phone's (or one of three columns), one of two
// columns, or a wide one's — and again when that changes; its card is as tall as it needs. On a wide screen two or three
// trees stand side by side, but each has a row of its own as soon as one of them has more names than its column would show
// at a good size (columns): with more options on, the names stay readable. A phone scrolls down, not sideways: it fits
// every tree to its width, never more than CARD_MAX = 1.5× its own size (--ht-maxw); a wide screen shows it at 1.25× at
// the most (--ht-vbw). A layout is kept while nothing it depends on changes (layoutCached: it writes its
// places on the family's own people, so a redraw starts from fresh families), and phones lay out the trees they do not show
// yet later. On paper (css) every tree is whole, on a page of its own, as it was laid out for the screen.
//
// Special trees (config.json "specialTrees": js/core/special-trees.js): «شجرة السادة آل البيت» is built and drawn by the
// same rules (homeSpecials), its line passing through the daughter of "through" (on the trunk, she and her husband are
// one couple box in the men's colours, always shown), the Imams' numbers in discs on their names, the root's honorific
// under his name. It is a card like the others — in the order (its "tree:<id>" entry, or its root's id), the phone
// switch (by its short name), the panel (show / hide / reorder: home.hiddenTrees holds its id "ahl-al-bayt") — with a row
// of its own on wide screens. Unlisted, it comes first. Its root's own family branch («السادة آل البيت», a single line of
// men through a daughter) is the special tree on the page: never also named in «عائلات أخرى»; its «يلتقي» lines follow
// the special tree's switch. The popover, the viewer and the keyboard work as on the other trees («الإمام الرابع»).
//
// «يلتقي» captions (marriages joining two families), all of those the keeper did not hide (no cap: the panel's
// switches say exactly what the page shows), in this order: between two drawn families, then a drawn and a listed one,
// then two listed ones, then by the families' order. A caption is shown when
//   • it is not in home.hiddenBridges (an explicit hide always wins), and
//   • both of its families are shown — a caption naming a family the keeper hid is hidden with it (it would name
//     that family on the page), unless the keeper showed that caption explicitly: home.shownBridges (written by
//     «إظهار» on such a caption, e.g. from #/admin). Showing the family again brings its captions back by itself;
//     the owner row lists only what the keeper hid explicitly, so hiding one family does not flood it.
//
// Phones (≤700px): a switch shows one family at a time. Everywhere, tapping a leaf or tag opens a small popover right
// there (profile / show in the detailed tree) — no zooming in —, on the side of the name where it is in sight; «تكبير» opens a
// full-screen viewer (pan, pinch, zoom buttons): the tree whole where that is clearly bigger than on its card, else bigger
// than on the card, at its foot.
import { h, icon, bdi } from '../dom.js';
import { t, register, lang as currentLang, bi, fmtNumber } from '../i18n.js';
import { store } from '../store.js';
import { nameOf, lineageOf, yearsOf, avatar, nameLabel, badges } from '../ui.js';
import { familyName, familyTitleOverride } from '../core/names.js';
import { specialTrees as resolveSpecialTrees, specialHideKeys } from '../core/special-trees.js';
import { openHomeCustomise } from './home-customise.js';
import { layoutFamily, clamp, r1, fontStack, resetFonts, textWidth } from './tree-layout.js';
import { treeSvg, genKey, genName, imamRole, relationOf, swatch } from './tree-draw.js';

register({
  en: {
    'ht.sectionTitle': 'The family trees',
    'ht.lead': 'Each family grows from its founding grandfather: his sons and grandsons are the branches and leaves. Mothers and wives, daughters, and the daughters’ husbands and children can be added, each in their own colour.',
    'ht.hintTap': 'Tap a name for details; “Enlarge” makes the tree bigger.',
    'ht.hintClick': 'Select a name for details.',
    'ht.treeOf': '{family} tree',
    'ht.show': 'Show on the trees',
    'ht.cat.men': 'Sons',
    'ht.cat.wives': 'Mothers & wives',
    'ht.cat.daughters': 'Daughters',
    'ht.cat.grand': 'Daughters’ children',
    'ht.tip.men': 'Sons and grandsons — the branches and leaves of the tree (always shown)',
    'ht.tip.wives': 'The wives of the men in the line, mothers included (a divorced wife with no children is not shown)',
    'ht.tip.daughters': 'Daughters, on their father’s branch',
    'ht.tip.grand': 'The sons and daughters of the family’s daughters, on their mother’s own branch; with “Mothers & wives”, the daughters’ husbands too',
    'ht.families': 'Family',
    'ht.enlarge': 'Enlarge',
    'ht.enlargeTree': 'Enlarge {tree}',
    'ht.detailed': 'Open the detailed tree',
    'ht.openProfile': 'Open profile',
    'ht.showInTree': 'Show in the detailed tree',
    'ht.zoomIn': 'Zoom in',
    'ht.zoomOut': 'Zoom out',
    'ht.fit': 'Fit to screen',
    'ht.viewerHint': 'Drag to move · pinch or use the buttons to zoom · tap a name for details',
    'ht.role.wife': 'Wife of {name}',
    'ht.role.exWife': 'Former wife of {name}',
    'ht.role.husband': 'Husband of {name}',
    'ht.role.exHusband': 'Former husband of {name}',
    'ht.role.son': 'Son of {name}',
    'ht.role.daughter': 'Daughter of {name}',
    'ht.bridge': '{a} and {b} meet through the marriage of {husband} and {wife}.',
    'ht.summary': '{tree}: {generations}, {men} and {women}. Founding grandfather: {founder}.',
    'ht.counts': '{men} · {women}',
    'ht.summaryGrand': 'Also shown: {grand}.',
    'ht.empty': 'The family trees will appear here once the first family is added.',
    'ht.own.customise': 'Customise the home page',
    'ht.own.hiddenCount': 'hidden: {n}',
    'ht.own.allHidden': 'Every family is hidden from the home page, so visitors do not see this section.',
    'ht.others': 'Other families:',
    'ht.othersOnly': 'Families:',
  },
  ar: {
    'ht.sectionTitle': 'أشجار العائلة',
    'ht.lead': 'تنمو كل عائلة من جدّها المؤسّس، فأبناؤه وأحفاده هم أغصانها وأوراقها. ويمكن إضافة الأمهات والزوجات، والبنات، وأبناء البنات وأزواجهنّ، لكلٍّ منهم لونه.',
    'ht.hintTap': 'النقر على أي اسم يعرض التفاصيل، وزرّ «تكبير» يكبّر الشجرة.',
    'ht.hintClick': 'النقر على أي اسم يعرض التفاصيل.',
    'ht.treeOf': 'شجرة {family}',
    'ht.show': 'الإظهار في الشجرة',
    'ht.cat.men': 'الأبناء',
    'ht.cat.wives': 'الأمهات والزوجات',
    'ht.cat.daughters': 'البنات',
    'ht.cat.grand': 'أبناء البنات',
    'ht.tip.men': 'الأبناء والأحفاد: أغصان الشجرة وأوراقها (يظهرون دائماً)',
    'ht.tip.wives': 'زوجات رجال العائلة، ومنهنّ الأمهات (ولا تظهر المطلّقة التي لم تُنجب)',
    'ht.tip.daughters': 'البنات على غصن الأب',
    'ht.tip.grand': 'أبناء بنات العائلة وبناتهنّ، على غصن الأم، ومع «الأمهات والزوجات» يظهر أزواج البنات أيضاً',
    'ht.families': 'العائلة',
    'ht.enlarge': 'تكبير',
    'ht.enlargeTree': 'تكبير {tree}',
    'ht.detailed': 'فتح الشجرة المفصّلة',
    'ht.openProfile': 'فتح الصفحة الشخصية',
    'ht.showInTree': 'عرض في الشجرة المفصّلة',
    'ht.zoomIn': 'تكبير',
    'ht.zoomOut': 'تصغير',
    'ht.fit': 'ملاءمة الشاشة',
    'ht.viewerHint': 'السحب للتحريك · القرص بإصبعين أو الأزرار للتكبير · النقر على اسم لعرض التفاصيل',
    'ht.role.wife': 'زوجة {name}',
    'ht.role.exWife': 'طليقة {name}',
    'ht.role.husband': 'زوج {name}',
    'ht.role.exHusband': 'طليق {name}',
    'ht.role.son': 'ابن {name}',
    'ht.role.daughter': 'ابنة {name}',
    'ht.bridge': 'يلتقي {a} و{b} بزواج {husband} و{wife}.',
    'ht.summary': '{tree}: {generations}، تضمّ {men} و{women}. الجدّ المؤسّس: {founder}.',
    'ht.counts': '{men} · {women}',
    'ht.summaryGrand': 'ويظهر أيضاً {grand}.',
    'ht.empty': 'ستظهر أشجار العائلة هنا عند إضافة أول عائلة.',
    'ht.own.customise': 'تخصيص الصفحة الرئيسية',
    'ht.own.hiddenCount': 'المخفيّ: {n}',
    'ht.own.allHidden': 'كلّ العائلات مخفيّة من الصفحة الرئيسية، فلا يرى الزوّار هذا القسم.',
    'ht.others': 'عائلات أخرى:',
    'ht.othersOnly': 'العائلات:',
  },
});

// Plural-aware strings (keys `<base>.<Intl.PluralRules category>`), both languages.
const PLURAL_CATS = ['zero', 'one', 'two', 'few', 'many', 'other'];
function registerPlural(base, en, ar) {
  const out = { en: {}, ar: {} };
  for (const c of PLURAL_CATS) {
    out.en[`${base}.${c}`] = c === 'one' ? en[0] : en[1];
    out.ar[`${base}.${c}`] = ar[c] ?? ar.other;
  }
  register(out);
}
registerPlural('ht.men', ['{n} man', '{n} men'],
  { zero: 'لا رجال', one: 'رجل واحد', two: 'رجلان', few: '{n} رجال', many: '{n} رجلاً', other: '{n} رجل' });
registerPlural('ht.women', ['{n} woman', '{n} women'],
  { zero: 'لا نساء', one: 'امرأة واحدة', two: 'امرأتان', few: '{n} نساء', many: '{n} امرأة', other: '{n} امرأة' });
registerPlural('ht.grand', ['{n} daughter’s child', '{n} daughters’ children'],
  { zero: 'لا أحد من أبناء البنات', one: 'واحد من أبناء البنات', two: 'اثنان من أبناء البنات', other: '{n} من أبناء البنات' });
registerPlural('ht.gens', ['{n} generation', '{n} generations'],
  { zero: 'لا أجيال', one: 'جيل واحد', two: 'جيلان', few: '{n} أجيال', many: '{n} جيلاً', other: '{n} جيل' });
const pluralRules = {};
function plural(base, n) {
  const l = currentLang();
  let cat = 'other';
  try { cat = (pluralRules[l] ||= new Intl.PluralRules(l === 'ar' ? 'ar' : 'en')).select(n); } catch { cat = 'other'; }
  return t(`${base}.${cat}`, { n });
}

// The line of a special tree's fork in the summary.
register({
  en: {
    'hs.summary': '{tree}: from {founder}, {men} and {women}.',
    'ht.forkLine': '{from} … {to} ({gens})',
    'ht.forkSummary': 'From {at} the trunk forks into {trunks}: {lines}.',
  },
  ar: {
    'hs.summary': '{tree}: تبدأ من {founder}، وتضمّ {men} و{women}.',
    'ht.forkLine': '{from} … {to} ({gens})',
    'ht.forkSummary': 'ومن {at} يتفرّع الجذع إلى {trunks}: {lines}.',
  },
});
registerPlural('ht.trunks', ['{n} trunk', '{n} trunks'],
  { zero: 'لا جذوع', one: 'جذع واحد', two: 'جذعين', few: '{n} جذوع', many: '{n} جذعاً', other: '{n} جذع' });

/** The sentences of the screen-reader summary for a forked tree: «ومن جعفر الصادق يتفرّع الجذع إلى جذعين: …». */
function forkSummary(fam) {
  const out = [];
  const walk = (f) => {
    if (!f.forks?.length) return;
    const sep = currentLang() === 'ar' ? '؛ ' : '; ';
    const lines = f.forks.map((k) => t('ht.forkLine', { from: nameOf(k.chain[0]), to: nameOf(k.top), gens: plural('ht.gens', k.chain.length) }));
    out.push(t('ht.forkSummary', { at: nameOf(f.top), trunks: plural('ht.trunks', f.forks.length), lines: lines.join(sep) }));
    for (const k of f.forks) walk(k);
  };
  walk(fam);
  return out;
}

// ---------------------------------------------------------------------------------------------------------
// Preferences (per device)

const PREF = 'gft.hometree.';
export const LEAF_CATS = ['wives', 'daughters', 'grand'];
function readPref(k) { try { return localStorage.getItem(PREF + k); } catch { return null; } }
function writePref(k, v) { try { localStorage.setItem(PREF + k, v); } catch { /* storage unavailable */ } }
function readShow() {
  const show = {};
  for (const c of LEAF_CATS) show[c] = readPref(c) === '1';
  if (readPref('wives') === null && readPref('mothers') === '1') show.wives = true; // the former separate «الأمهات» option
  return show;
}

// ---------------------------------------------------------------------------------------------------------
// Model: families → trunk chain + crown items

function fallbackFamily(graph, head, label) {
  const fixed = familyTitleOverride(head.id);
  if (fixed) return fixed;
  const ar = familyName(graph, head.id, 'ar');
  const en = familyName(graph, head.id, 'en');
  if (ar || en) return { ar: `آل ${ar || en}`, en: `The ${en || ar} family` };
  return { ar: `عائلة ${label?.ar || ''}`.trim(), en: `Family of ${label?.en || ''}`.trim() };
}

const sonsOf = (graph, id) => (graph.children(id) || []).filter((c) => c && c.gender === 'm');

/**
 * Families with their trees for the current options.
 *   show: {wives (mothers included), daughters, grand (the daughters' children)}
 * → [{ index, head, family:{ar,en}, chain:[persons bottom→top], top, items:[crown roots], side:[{person, items}],
 *      crown, stats:{men, women, gens, grand: the daughters' children who are not of the family's own line} }]
 *   crown = the male line goes on above the trunk (the top of the trunk has sons): false for a family that is a single
 *   line of men, whatever the options (then `items` holds only the options' leaves) — see hasCrown.
 * Crown item: { kind:'tag'|'leaf', p, cat:'man'|'wife'|'daughter'|'grandson'|'granddaughter'|'husband', rel (related
 *   person), children (drawn children, in birth order), wives (his wives — of a daughter with children: her husbands —,
 *   with the option), mother (the drawn wife a child was born to — of a daughter's children: the husband who is its father,
 *   unless they are all her one husband's), divorced (a wife or husband: shown as a former one), line (a man with sons: a
 *   branch whatever the options) }
 *   side = the trunk men's own leaves: an ancestor's wives and other children, the top man's wives.
 */
export function familyTrees(graph, show = {}) {
  let branches = [];
  try { branches = graph.branches() || []; } catch { branches = []; }
  const maleLine = new Map(); // id → family index
  const fams = [];
  for (const b of branches) {
    if (!b || !b.person || maleLine.has(b.person.id)) continue;
    const index = fams.length;
    const stack = [b.person.id];
    let men = 0;
    while (stack.length) {
      const id = stack.pop();
      if (maleLine.has(id)) continue;
      maleLine.set(id, index);
      men++;
      for (const c of sonsOf(graph, id)) stack.push(c.id);
    }
    fams.push({ index, head: b.person, family: b.family || fallbackFamily(graph, b.person, b.label), stats: { men } });
  }
  for (const fam of fams) buildFamily(graph, fam, show);
  return fams;
}

/** A divorce with no children: the wife is not drawn or counted in her former husband's family. */
const leftTheFamily = (graph, u) => !!u && u.status === 'divorced' && !(graph.childrenOfUnion(u.id) || []).length;
/** A divorce is shown only when the keeper's setting says so (config "showDivorce"), as everywhere on the site: else it looks like any marriage. */
const shownDivorced = (u) => u.status === 'divorced' && !!store.config?.showDivorce;

/**
 * Everyone in a family's circle, whatever the options: the men of its line, their wives and their daughters. A special
 * tree's line passes through the daughters of `through` (فاطمة): her children are the line's. Nobody below a man of
 * `shut`: his family is not drawn (sideShoot). → {line: ids, women: ids, daughters, gens}
 */
function circleOf(graph, head, { through = null, shut = null } = {}) {
  const line = new Set();
  const women = new Set();
  const daughters = new Set();
  let gens = 0;
  const walk = [[head, 1]];
  while (walk.length) {
    const [p, depth] = walk.pop();
    if (line.has(p.id)) continue;
    line.add(p.id);
    gens = Math.max(gens, depth);
    if (p.gender !== 'f') {
      for (const s of graph.spouses(p.id) || []) {
        if (s.person && s.person.gender !== 'm' && !leftTheFamily(graph, s.union)) women.add(s.person.id);
      }
    }
    if (shut?.has(p.id)) continue;
    for (const c of graph.children(p.id) || []) {
      if (c.gender === 'm') walk.push([c, depth + 1]);
      else if (c.gender === 'f') {
        women.add(c.id);
        if (through?.has(c.id)) walk.push([c, depth + 1]); else daughters.add(c);
      }
    }
  }
  return { line, women, daughters, gens };
}

function buildFamily(graph, fam, show, { through = null } = {}) {
  const visited = new Set();
  const circle = circleOf(graph, fam.head, { through });
  const shut = new Set(); // the men beside a trunk whose families are not drawn (sideShoot)
  const memo = new Map(); // (longLine)
  /** A daughter's children, by the order of her marriages — but those of a man of this family's own line: they stand on the tree under him. */
  const kinOf = (d) => [...new Set([...(graph.unionsOf(d.id) || []).flatMap((u) => graph.childrenOfUnion(u.id) || []), ...(graph.children(d.id) || [])])]
    .filter((c) => c && (c.gender === 'm' || c.gender === 'f') && !circle.line.has(graph.father(c.id)?.id));

  /**
   * A man's family: his drawn children (`kids`: sons — a tag when something hangs from him, else a leaf — and, with
   * the option, daughters) and his wives (`wives`, with the option), skipping `skip` (a Set of ids: the trunk son, or
   * the sons whose own trunks fork from his). Wives are the same generation as their husband, so they are not among
   * his children: the layout puts each one beside him. With «أبناء البنات», a daughter with children is a tag like her
   * brothers, her children — one generation: theirs are on their own fathers' trees — leaves on her own branch, and with
   * «الأمهات والزوجات» too her husband is joined to her — of several husbands, each one's children grow from him, and
   * those of a father who is not drawn from her.
   */
  const motherTag = (d, J, mother, kin) => {
    const husbands = !show.wives ? [] : (graph.unionsOf(d.id) || []).filter((u) => !leftTheFamily(graph, u))
      .map((u) => ({ p: (u.partners || []).map((id) => graph.person(id)).find((q) => q && q.id !== d.id), divorced: shownDivorced(u) }))
      .filter(({ p }) => p && p.gender !== 'f' && !circle.line.has(p.id))
      .map((x) => ({ kind: 'leaf', p: x.p, cat: 'husband', rel: d, divorced: x.divorced }));
    // (one husband, the father of them all: they grow from her; else each one's grow from him, as a man's do from their
    // mothers, and those of a father who is not drawn from her)
    const apart = husbands.length > 1 || kin.some((c) => graph.father(c.id)?.id !== husbands[0]?.p.id);
    const fatherOf = (c) => (apart && husbands.find((w) => w.p.id === graph.father(c.id)?.id)) || null;
    const it = { kind: 'tag', p: d, cat: 'daughter', rel: J, mother, children: kin.map((c) => ({ kind: 'leaf', p: c, cat: c.gender === 'm' ? 'grandson' : 'granddaughter', rel: d, mother: fatherOf(c) })) };
    if (husbands.length) it.wives = husbands;
    return it;
  };
  const familyOf = (J, skip = null) => {
    if (visited.has(J.id)) return { kids: [], wives: [] };
    visited.add(J.id);
    const kids = [];
    const wives = [];
    const used = new Set();
    // (mother: the drawn wife the child was born to — with «الأمهات والزوجات» on; else null)
    const childItems = (c, mother = null) => {
      if (!c || used.has(c.id) || skip?.has(c.id)) return;
      used.add(c.id);
      if (c.gender === 'm') {
        const sub = familyOf(c);
        // a name tag when children hang from him — or, with «الأمهات والزوجات», when he is married: every couple is one
        // fused unit, with or without children (the keeper: «they should follow the same pattern») — or numbered (an Imam
        // of a special tree is a name tag wherever he stands)
        const it = sub.kids.length || sub.wives.length || fam.numbers?.has(c.id) ? { kind: 'tag', p: c, cat: 'man', rel: J, children: sub.kids } : { kind: 'leaf', p: c, cat: 'man', rel: J };
        if (sub.wives.length) it.wives = sub.wives;
        it.mother = mother;
        it.line = sonsOf(graph, c.id).length > 0;
        kids.push(it);
      } else if (c.gender === 'f') {
        const kin = show.grand ? kinOf(c) : [];
        if (kin.length) kids.push(motherTag(c, J, mother, kin));
        else if (show.daughters) kids.push({ kind: 'leaf', p: c, cat: 'daughter', rel: J, mother });
      } // a child with no gender recorded yet (a nameless placeholder) is not drawn
    };
    const isMan = J.gender !== 'f';
    for (const u of graph.unionsOf(J.id) || []) {
      const partner = (u.partners || []).map((id) => graph.person(id)).find((q) => q && q.id !== J.id) || null;
      // Mothers and wives are one option and one colour; a divorced wife with no children from that marriage is
      // left out (she is no longer part of this family's tree).
      let wife = null;
      if (isMan && partner && partner.gender !== 'm' && show.wives && !leftTheFamily(graph, u)) {
        // (a divorced mother stays on the tree: her children's branch grows from her)
        wife = { kind: 'leaf', p: partner, cat: 'wife', rel: J, divorced: shownDivorced(u) };
        wives.push(wife);
      }
      for (const c of graph.childrenOfUnion(u.id) || []) childItems(c, wife);
    }
    // (children whose mother is not recorded, or not drawn)
    for (const c of graph.children(J.id) || []) childItems(c);
    return { kids, wives };
  };

  // Trunks (see trunkLine, forkOf): the founder and the single line of sons above him; where the line forks into long
  // single lines, a trunk of its own for each (fam.forks), each with its own crown.
  const grow = (start, opts) => {
    const chain = trunkLine(graph, start, { through, memo, ...opts });
    const top = chain[chain.length - 1];
    const node = { head: start, chain, top, side: [], items: [], crown: false };
    // (a daughter the line passes through: drawn with her husband, the father of the next man, as one couple)
    for (let i = 0; i < chain.length - 1; i++) {
      if (chain[i].gender === 'f') (node.husbands ||= new Map()).set(chain[i].id, graph.father(chain[i + 1].id) || null);
    }
    // Every man of the trunk is a unit like any man of the crown (TrunkMan: his band of the trunk is his shape): his
    // wives' pills on the bark beside his name, his children grouped by their mothers (fuseUnit). An ancestor's other
    // children are his side shoots beside his name (his other sons have no children, or a short family — a side
    // branch: the trunk goes on through the one whose line does); the children of the man at the top of the trunk are
    // the crown. node.side — the trunk men's own shapes beside their names (their wives, their side shoots): an index
    // of the same objects, built here once.
    const unit = (i, { kids, wives }, crown = null) => {
      const t = { kind: 'trunk', cat: 'man', p: chain[i], index: i, top: i === chain.length - 1, wives, children: crown || kids.map((k) => sideShoot(graph, k, shut, fam.numbers)) };
      fuseUnit(t);
      node.trunk[i] = t;
      const items = [...t.wives, ...(crown ? [] : t.children)];
      if (items.length) node.side.push({ person: chain[i], index: i, items });
      return t;
    };
    node.trunk = [];
    for (let i = 0; i < chain.length - 1; i++) unit(i, familyOf(chain[i], new Set([chain[i + 1].id])));
    const forks = forkOf(graph, top, { through, memo });
    if (forks) {
      // (the man at the fork: his wives and his other children beside his name; each forking son a trunk of its own)
      unit(chain.length - 1, familyOf(top, new Set(forks.map((s) => s.id))));
      // (a daughter the line passes through, at the fork — her sons each a trunk: still one couple with their father)
      if (top.gender === 'f') (node.husbands ||= new Map()).set(top.id, graph.father(forks[0].id) || null);
      node.forks = forks.map((s) => grow(s, { crowned: true }));
      node.crown = true;
      return node;
    }
    const t0 = familyOf(top);
    node.items = t0.kids;
    unit(chain.length - 1, t0, node.items);
    node.crown = sonsOf(graph, top.id).some((s) => !chain.some((x) => x.id === s.id));
    return node;
  };
  const tree = grow(fam.head);
  fam.chain = tree.chain;
  fam.top = tree.top;
  fam.crown = tree.crown;
  fam.side = tree.side;
  fam.trunk = tree.trunk;
  fam.items = tree.items;
  if (tree.husbands) fam.husbands = tree.husbands;
  if (tree.forks) fam.forks = tree.forks;
  // The counts, the same whatever the options (a family's men: familyTrees). A special tree's: the people it draws.
  const { women, daughters, gens } = shut.size ? circleOf(graph, fam.head, { through, shut }) : circle;
  Object.assign(fam.stats, { women: women.size, gens, grand: new Set([...daughters].flatMap(kinOf).map((c) => c.id)).size });
  if (through) fam.stats.men = drawnMen(fam);
}

/**
 * The men of its line a tree draws — its trunks' men and the husbands of their couple boxes, its side shoots, its crowns,
 * its forks' — whatever the options (they add no man of the line): a special tree's count of men.
 */
function drawnMen(fam) {
  const men = new Set();
  const add = (p) => { if (p && p.gender === 'm') men.add(p.id); };
  const crown = (items) => { for (const it of items || []) if (it.cat === 'man') { add(it.p); crown(it.children); } };
  const walk = (f) => {
    for (const p of f.chain || []) { add(p); add(f.husbands?.get(p.id)); }
    for (const s of f.side || []) crown(s.items);
    crown(f.items);
    for (const k of f.forks || []) walk(k);
  };
  walk(fam);
  return men.size;
}

const hasChildren = (graph, p) => (graph.children(p.id) || []).length > 0;

/**
 * A short family does not end a trunk that goes on long: a son with children, but few — two generations at most
 * (he and his children: none of them has a child) and at most SHORT_MAX people, he included (whatever the options:
 * daughters count). Beside his father's name on the trunk he is a side branch: his name tag, his children on a stem of
 * their own out of it.
 */
export const SHORT_MAX = 4;
export function shortFamily(graph, s) {
  const kids = graph.children(s.id) || [];
  return kids.length > 0 && kids.length + 1 <= SHORT_MAX && kids.every((c) => !hasChildren(graph, c));
}

/**
 * Does the line of `s` go on long: FORK_MIN generations or more, he included, before it branches? Each answer is kept in
 * `memo` (id → yes or no): every man below him on the trunk asks again.
 */
function longLine(graph, s, { through, memo }) {
  if (!memo.has(s.id)) memo.set(s.id, trunkLine(graph, s, { through, memo }).length >= FORK_MIN);
  return memo.get(s.id);
}

/**
 * A long single line of sons is ONE trunk carrying their names. From `start` up: a man's only son; else the one son
 * whose line goes on (has children of his own) — his brothers have none, and hang beside him as side shoots — or the
 * one whose line goes on long (FORK_MIN generations or more), his brothers' lines short families (shortFamily: side
 * branches beside him); else (a special tree) a daughter the line passes through (config "through"). The
 * trunk ends at the first man who has no son, or two or more sons whose lines go on (or only sons without children,
 * or only short families) — the crown. A line that runs out in a single man (no crown) ends instead at the last man
 * passed who had other sons, his sons the crown, as before; `crowned` (a trunk of a fork): one with no such man ends
 * one man early, the last man its crown.
 */
export function trunkLine(graph, start, { through = null, crowned = false, memo = new Map() } = {}) {
  const chain = [start];
  let split = -1;
  for (let guard = 0; guard < 400; guard++) {
    const m = chain[chain.length - 1];
    const sons = sonsOf(graph, m.id);
    let next = through ? (graph.children(m.id) || []).find((c) => c && through.has(c.id)) || null : null;
    if (!next) {
      const going = sons.length > 1 ? sons.filter((s) => hasChildren(graph, s)) : sons;
      // (… or the one whose line goes on long, as for a fork, his brothers' families all short: they hang beside him as
      // side branches)
      const long = going.length > 1 ? going.filter((s) => !shortFamily(graph, s)) : going;
      next = long.length === 1 && (going.length === 1 || longLine(graph, long[0], { through, memo })) ? long[0] : null;
    }
    if (!next || chain.some((x) => x.id === next.id)) break;
    if (sons.length > 1) split = chain.length - 1;
    chain.push(next);
  }
  if (!sonsOf(graph, chain[chain.length - 1].id).length) {
    if (split >= 0) chain.length = split + 1;
    else if (crowned && chain.length > 1) chain.length -= 1;
  }
  return chain;
}

/**
 * Where a trunk forks: the man at its top has two or more sons whose lines go on (short families aside: they hang
 * beside him), and each is a long single line — at least FORK_MIN generations (the son included) before it branches
 * (trunkLine). → those sons, or null (a crown).
 */
export const FORK_MIN = 4;
export function forkOf(graph, top, { through = null, memo = new Map() } = {}) {
  const going = sonsOf(graph, top.id).filter((s) => hasChildren(graph, s) && !shortFamily(graph, s));
  if (going.length < 2) return null;
  return going.every((s) => longLine(graph, s, { through, memo })) ? going : null;
}

/**
 * Every drawn couple is ONE unit: each wife is a pill (kind 'pill') fused to her husband's tag — on the trunk, stuck to the
 * bark beside his name — and marked `fused`. A man's children stand grouped by their mother, by the order of the
 * marriages (the children of no drawn mother first), in birth order within a group: each group grows from its mother.
 */
function fuseUnit(host) {
  const ws = host.wives || [];
  for (const w of ws) {
    w.fused = host;
    w.kind = 'pill';
  }
  if (!host.children) return;
  const sorted = host.children.map((ch, i) => ({ ch, i, k: ws.indexOf(ch.mother) })).sort((a, b) => a.k - b.k || a.i - b.i).map((x) => x.ch);
  // (the same array: the crown of the man at the top of the trunk is fam.items)
  host.children.splice(0, host.children.length, ...sorted);
  for (const c of host.children) if (c.kind === 'tag') fuseUnit(c);
}

/**
 * Is this family drawn as an illustrated tree on the home page? Only when its male line has a crown: a single line of
 * men would be a bare trunk, so such a family is named in the «عائلات أخرى» line instead (independent of the options).
 */
export const hasCrown = (fam) => !!fam?.crown;

/**
 * A trunk man's other child beside his name on the trunk: a leaf (a side shoot) — with a short family (shortFamily), a side
 * branch: a family like any other —, or a daughter with her children. (Through a daughter, a longer family is not drawn there:
 * he is one of `shut`, and nobody below him is counted.)
 */
function sideShoot(graph, item, shut, numbers = null) {
  if (item.cat === 'daughter' || !hasChildren(graph, item.p) || shortFamily(graph, item.p)) return item;
  shut.add(item.p.id);
  const { children, ...rest } = item;
  return item.wives || numbers?.has(item.p.id) ? rest : { ...rest, kind: 'leaf' };
}

/** Marriages between two families: a man of one family's line married to a daughter of another's. */
export function familyBridges(graph, fams) {
  const famOf = new Map();
  for (const f of fams) {
    const stack = [f.head.id];
    while (stack.length) {
      const id = stack.pop();
      if (famOf.has(id)) continue;
      famOf.set(id, f.index);
      for (const c of sonsOf(graph, id)) stack.push(c.id);
    }
  }
  const out = [];
  for (const [id, fi] of famOf) {
    const man = graph.person(id);
    if (!man || man.gender === 'f') continue;
    for (const s of graph.spouses(id) || []) {
      const wife = s.person;
      const father = wife && graph.father(wife.id);
      if (!father || !famOf.has(father.id) || famOf.get(father.id) === fi) continue;
      out.push({ husband: man, wife, from: fi, to: famOf.get(father.id) });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------
// Home-page settings (config.json "home"): hidden trees and «يلتقي» captions

/** The key of a «يلتقي» caption in config.home.hiddenBridges / shownBridges: "<husbandId>|<wifeId>". */
export const bridgeKey = (b) => `${b.husband.id}|${b.wife.id}`;
const bridgeKeys = (b) => [bridgeKey(b), `${b.wife.id}|${b.husband.id}`];

/**
 * The keys of config.home.hiddenBridges that hide this caption: "<husbandId>|<wifeId>", or the same couple written
 * the other way round (config.json edited by hand). [] = not hidden explicitly.
 */
export function bridgeHiddenBy(b, hidden) {
  return bridgeKeys(b).filter((k) => hidden.bridges.has(k));
}

/** The keys of config.home.shownBridges that show this caption although one of its families is hidden (either spelling). */
export function bridgeShownBy(b, hidden) {
  return bridgeKeys(b).filter((k) => hidden.shown.has(k));
}

/**
 * Only people already saved in the tree (ids "p…") can be named in config.home: someone added a moment ago still
 * has a temporary id until the save lands, and a setting naming that id would hide nothing.
 */
const savedId = (id) => /^p[a-z0-9]{3,24}$/.test(String(id || ''));
export const canHideTree = (fam) => !!fam?.special || savedId(fam?.head?.id);
export const canHideBridge = (b) => savedId(b?.husband?.id) && savedId(b?.wife?.id);

/**
 * config.home → {trees: Set(person ids), bridges: Set(keys), shown: Set(keys)} (absent / malformed = nothing hidden).
 * shown = home.shownBridges: captions the keeper showed explicitly although one of their families is hidden.
 */
export function homeHidden(home) {
  const list = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x) : []);
  const h0 = home && typeof home === 'object' && !Array.isArray(home) ? home : {};
  return { trees: new Set(list(h0.hiddenTrees)), bridges: new Set(list(h0.hiddenBridges)), shown: new Set(list(h0.shownBridges)) };
}

/**
 * The ids of config.home.hiddenTrees that hide this tree: its head — or a man of its trunk, so a tree stays hidden
 * when an older ancestor is added above the founder later. [] = shown.
 */
export function treeHiddenBy(fam, hidden) {
  if (fam.absorbedBy) return treeHiddenBy(fam.absorbedBy, hidden);
  // (a special tree: its own id — "ahl-al-bayt", or "tree:ahl-al-bayt" — never its root's)
  const ids = fam.special ? specialHideKeys(fam.special) : [fam.head, ...(fam.chain || [])].map((p) => p && p.id).filter(Boolean);
  return [...new Set(ids)].filter((id) => hidden.trees.has(id));
}

/** What config.home names a tree by: hiddenTrees (hideKeyOf), order (orderKeyOf; orderKeysOf = every key that places it). */
export const hideKeyOf = (fam) => (fam.special ? fam.special.id : fam.head.id);
export const orderKeyOf = (fam) => (fam.special ? fam.special.key : fam.head.id);
const orderKeysOf = (fam) => (fam.special ? [fam.special.key, fam.head.id] : [fam.head, ...(fam.chain || [])].map((p) => p && p.id).filter(Boolean));

/** config.home.order → the keys it lists (absent / malformed = []). */
export function homeOrder(home) {
  const h0 = home && typeof home === 'object' && !Array.isArray(home) ? home : {};
  return Array.isArray(h0.order) ? h0.order.filter((x) => typeof x === 'string' && x) : [];
}

/**
 * The families in home-page order: those named in config.home.order first, in that order — by their head, or a man
 * of their trunk (an older ancestor added above the founder later keeps the place) — then the others in their natural
 * order. Unknown or stale ids are ignored. Does not change `fams`.
 */
export function orderFamilies(fams, home) {
  const pos = new Map();
  homeOrder(home).forEach((id, i) => { if (!pos.has(id)) pos.set(id, i); });
  if (!pos.size) return fams.slice();
  const rank = (f) => {
    let best = Infinity;
    for (const id of orderKeysOf(f)) { const i = pos.get(id); if (i !== undefined && i < best) best = i; }
    return best;
  };
  return fams.map((f, i) => ({ f, r: rank(f), i })).sort((a, b) => (a.r === b.r ? a.i - b.i : a.r - b.r)).map((x) => x.f);
}

/**
 * The order of the drawn trees as one string (`ordered` = every family in home-page order, hidden ones included, so
 * hiding or showing a tree does not change it; re-arranging the trees does).
 */
export const treeOrderSig = (ordered) => ordered.filter(hasCrown).map((f) => f.head.id).join(' ');

/**
 * Phones show one tree at a time: the family a device picked on the family switch (`id`, remembered with the tree
 * order it was picked under, `sig`) is shown again — unless the keeper has re-arranged the trees since (`current` ≠
 * `sig`): then the keeper's first tree wins, on every device. → the remembered head id, or null.
 */
export function rememberedFamily(id, sig, current) {
  return id && sig === current ? id : null;
}

/** An entry of config.home.order that names a special home-page item, not a family: "<kind>:<name>" (owner.js homeOrderItem). */
export const isSpecialOrderItem = (x) => typeof x === 'string' && /^[a-z]{2,16}:[a-z0-9-]{1,40}$/.test(x);

/**
 * The config.home.order for a list of families as the keeper arranged them (`ids` = head ids, in the panel's order):
 * [] when it is the natural order anyway (nothing to store). Families not saved yet (temporary ids) are left out:
 * they follow the listed ones. `fams` = every family, the special trees (homeSpecials) first — written "tree:<id>".
 * `prev` = the order saved so far (homeOrder(home)): its special items ("<kind>:<name>") the panel does not list (a
 * special tree not in the data) are carried over at the same place — after as many families as stood before them —
 * whatever the keeper does with the families (a move, «الترتيب الأصلي»).
 */
export function homeOrderFor(fams, ids, prev = []) {
  const byId = new Map(fams.map((f) => [f.head.id, f]));
  const listed = ids.map((id) => byId.get(id)).filter(Boolean);
  const out = listed.filter(canHideTree).map(orderKeyOf);
  // Where each special item of `prev` the panel does not list stands: the number of (current, saved) families named
  // before it. (A special tree the panel lists — "tree:ahl-al-bayt" — is placed by the panel like the families.)
  const famOf = new Map();
  for (const f of listed) if (canHideTree(f)) for (const k of orderKeysOf(f)) if (!famOf.has(k)) famOf.set(k, f);
  const seen = new Set();
  const specials = [];
  for (const x of Array.isArray(prev) ? prev : []) {
    if (famOf.has(x)) seen.add(famOf.get(x));
    else if (isSpecialOrderItem(x)) { if (!specials.some((s) => s.x === x)) specials.push({ x, at: seen.size }); }
  }
  const group = (list, crown) => list.filter((f) => hasCrown(f) === crown).map(orderKeyOf).join(' ');
  // What the page shows is the order inside each group (drawn trees; «عائلات أخرى»): natural in both → no family needs
  // naming — only as many as place the special items (the first families of the natural order: still the natural order).
  const natural = fams.filter((f) => listed.includes(f));
  const isNatural = group(listed, true) === group(natural, true) && group(listed, false) === group(natural, false);
  const fam = isNatural ? out.slice(0, Math.max(0, ...specials.map((s) => s.at))) : out;
  if (!specials.length) return isNatural ? [] : out;
  const res = fam.slice();
  // From the last to the first, so the earlier insertions do not shift the later places.
  for (const s of specials.slice().reverse()) res.splice(Math.min(s.at, fam.length), 0, s.x);
  return res;
}

/**
 * Families and captions as the home page shows them (`fams` = every family, the indexes of `bridges`), in home-page
 * order (orderFamilies):
 * → { ordered:      every family, in home-page order
 *     trees:        the families the keeper did not hide (drawn or listed)
 *     illustrated:  …of those, the ones with a crown: drawn as trees (and listed in the phone family switch)
 *     others:       …the ones without: named in the «عائلات أخرى» line
 *     hiddenTrees:  the families the keeper hid
 *     bridges:      the captions shown, preferred first (between two drawn families, then one, then none; then by the
 *                   families' order) — all of them, the page shows every one
 *     hiddenBridges: the captions not shown: hidden explicitly, or naming a hidden family (and not shown explicitly)
 *     withFamily:   Set of the hiddenBridges hidden only because one of their families is hidden }
 * See the header comment for the rule.
 */
export function homeView(fams, bridges, home, specials = []) {
  const hidden = homeHidden(home);
  absorbInto(fams, specials);
  const ordered = orderFamilies([...specials, ...fams.filter((f) => !f.absorbedBy)], home);
  const isHidden = (f) => treeHiddenBy(f, hidden).length > 0;
  // (a family a special tree absorbs is hidden — for its «يلتقي» lines — exactly when that tree is)
  const famHidden = new Set([...specials, ...fams].filter(isHidden).map((f) => f.index));
  const trees = ordered.filter((f) => !famHidden.has(f.index));
  const drawn = new Set(trees.filter(hasCrown).map((f) => f.index));
  for (const f of fams) if (f.absorbedBy && drawn.has(f.absorbedBy.index)) drawn.add(f.index);
  const withFamily = new Set();
  const shown = [];
  const hiddenBridges = [];
  for (const b of bridges) {
    const byFamily = famHidden.has(b.from) || famHidden.has(b.to);
    if (bridgeHiddenBy(b, hidden).length) hiddenBridges.push(b);
    else if (byFamily && !bridgeShownBy(b, hidden).length) { hiddenBridges.push(b); withFamily.add(b); } else shown.push(b);
  }
  const rank = (b) => 2 - drawn.has(b.from) - drawn.has(b.to);
  const order = new Map(shown.map((b, i) => [b, i]));
  const at = new Map(ordered.map((f, i) => [f.index, i]));
  for (const f of fams) if (f.absorbedBy) at.set(f.index, at.get(f.absorbedBy.index));
  const lo = (b) => Math.min(at.get(b.from) ?? b.from, at.get(b.to) ?? b.to);
  const hi = (b) => Math.max(at.get(b.from) ?? b.from, at.get(b.to) ?? b.to);
  shown.sort((a, b) => rank(a) - rank(b) || lo(a) - lo(b) || hi(a) - hi(b) || order.get(a) - order.get(b));
  return {
    ordered,
    trees,
    illustrated: trees.filter(hasCrown),
    others: trees.filter((f) => !hasCrown(f)),
    hiddenTrees: ordered.filter((f) => famHidden.has(f.index)),
    bridges: shown,
    hiddenBridges,
    withFamily,
  };
}

/**
 * The special trees of config.json ("specialTrees", js/core/special-trees.js) found in the data, as home-page families
 * built by the same rules as the others (buildFamily; `show` = the leaf options) from their root — the line passing
 * through the daughters of "through" — with { index: "s-<id>", head: its root, family: its title, short: its short
 * name, special: the resolved tree, numbers: the Imams' numbers, honor: the root's honorific under his name, crown:
 * true, stats: like a family's, of the people it draws (nobody of a family left out beside a trunk) }, in config order
 * (homeView places them: home.order, else first).
 */
export function homeSpecials(graph, config = store.config, show = {}) {
  let list = [];
  try { list = resolveSpecialTrees(graph, config); } catch { list = []; }
  const out = [];
  for (const sp of list) {
    const fam = { index: `s-${sp.id}`, head: sp.root, family: sp.title, short: sp.short, special: sp, numbers: sp.numbers, honor: true, stats: { men: 0 } };
    try { buildFamily(graph, fam, show, { through: new Set(sp.through.map((p) => p.id)) }); } catch { fam.chain = [sp.root]; fam.items = []; fam.side = []; fam.stats = { men: 1, women: 0, gens: 1 }; }
    fam.crown = true;
    out.push(fam);
  }
  return out;
}

/**
 * Mark the families a special tree takes the place of (`f.absorbedBy` = that tree): its root heads them, or is a man of
 * their trunk («السادة آل البيت»: the root's own branch, a single line of men through a daughter). treeHiddenBy follows
 * the special tree for them, so their «يلتقي» lines go with its switch (homeView, bridgeToggle, idleKeeps alike).
 */
export function absorbInto(fams, specials = []) {
  for (const f of fams) {
    const ids = new Set([f.head, ...(f.chain || [])].map((p) => p && p.id));
    f.absorbedBy = specials.find((sp) => ids.has(sp.head.id)) || null;
  }
  return fams;
}

/**
 * The owner's patch that shows (`on`) or hides a «يلتقي» caption, for the home page and #/admin alike:
 *   show: drop the explicit hides (showBridges) and, when one of its families is hidden, show it anyway (keepBridges →
 *         home.shownBridges);
 *   hide: when it is shown only thanks to home.shownBridges (a family hidden), drop that (unkeepBridges) — it then
 *         follows its family again; otherwise hide it explicitly (hideBridges), clearing any stale shownBridges entry.
 * `fams` = every family (the indexes of b.from / b.to).
 */
export function bridgeToggle(b, fams, home, on) {
  const hidden = homeHidden(home);
  const byFamily = [fams[b.from], fams[b.to]].some((f) => f && treeHiddenBy(f, hidden).length > 0);
  const kept = bridgeShownBy(b, hidden);
  if (on) {
    const patch = {};
    const explicit = bridgeHiddenBy(b, hidden);
    if (explicit.length) patch.showBridges = explicit;
    if (byFamily && !kept.length) patch.keepBridges = [bridgeKey(b)];
    return patch;
  }
  if (byFamily && kept.length && !bridgeHiddenBy(b, hidden).length) return { unkeepBridges: kept };
  return kept.length ? { hideBridges: [bridgeKey(b)], unkeepBridges: kept } : { hideBridges: [bridgeKey(b)] };
}

/**
 * The home.shownBridges keys that do nothing now: the caption's families are both shown, so it shows anyway — but the
 * key would quietly keep it on the page the day one of them is hidden. The customise panel drops them (unkeepBridges)
 * as soon as they go idle, except those in `keep` (a Set of keys: what the panel opened with, for families the keeper
 * did not touch), so turning a family off, its line on, and the family on again leaves nothing behind.
 */
export function idleKeeps(fams, bridges, home, keep = new Set()) {
  const hidden = homeHidden(home);
  const out = [];
  for (const b of bridges) {
    const kept = bridgeShownBy(b, hidden).filter((k) => !keep.has(k));
    if (!kept.length) continue;
    if (![fams[b.from], fams[b.to]].some((f) => f && treeHiddenBy(f, hidden).length > 0)) out.push(...kept);
  }
  return [...new Set(out)];
}

/** A family title inside an English sentence or list: "The Eid family" → "the Eid family", "Family of X" → "the family of X". */
export const inSentence = (title, l) => (l === 'en' ? title.replace(/^The /, 'the ').replace(/^Family of /, 'the family of ') : title);

/**
 * Parts of a «يلتقي» caption: strings and the two people rendered by `person(p)` (links on the home page, plain
 * text elsewhere). `fams` = every family tree (the indexes of familyBridges).
 */
function bridgeParts(b, fams, l, person) {
  const a = bi(fams[b.from].family);
  const c = inSentence(bi(fams[b.to].family), l);
  const tpl = t('ht.bridge', { a, b: c, husband: '\u0001', wife: '\u0002' });
  return tpl.split(/([\u0001\u0002])/).filter((x) => x !== '').map((x) => (x === '\u0001' ? person(b.husband) : x === '\u0002' ? person(b.wife) : x));
}

// ---------------------------------------------------------------------------------------------------------
// Popover (one at a time)

let pop = null;
function closePop({ restore = false } = {}) {
  if (!pop) return;
  const { el, anchor, off } = pop;
  pop = null;
  off();
  el.remove();
  if (anchor && anchor.isConnected) {
    anchor.setAttribute('aria-expanded', 'false');
    if (restore && anchor.hasAttribute('tabindex')) anchor.focus({ preventScroll: true });
  }
}

/** Where the page is seen, from the window's top: under the header, over the bars at the foot (a phone's tabs, the draft's). */
function seenOfPage() {
  const box = (sel) => document.querySelector(sel)?.getBoundingClientRect();
  const feet = ['.main-nav', '.draft-bar'].map(box).filter((b) => b?.height && b.top > innerHeight / 2);
  return [Math.max(0, box('.app-header')?.bottom || 0), Math.min(innerHeight, ...feet.map((b) => b.top))];
}

/** tap: the press that opens it (a pointer's; none from the keyboard). */
function openPop(host, anchor, item, fam, { focus = false, tap = null } = {}) {
  const same = pop && pop.anchor === anchor;
  closePop();
  if (same || !item) return;
  const p = item.p;
  const lin = lineageOf(p);
  const y = yearsOf(p);
  const relation = relationOf(item);
  let role = '';
  if (item.role) role = item.role; // (a special tree's: «الإمام الرابع», «ابن علي الهادي» …)
  else if (item.founder) role = t('ht.role.founder');
  else if (relation) role = t(`ht.role.${relation}`, { name: lineageOf(item.rel, { depth: 2 }) });
  if (item.depth >= 1) role = [role, genName(item.depth, currentLang())].filter(Boolean).join(' · ');
  const bs = badges(p);
  const el = h('div', { class: 'ht-pop', dir: currentLang() === 'ar' ? 'rtl' : 'ltr', attrs: { role: 'dialog', 'aria-label': nameOf(p) } },
    h('div', { class: 'ht-pop-head' },
      avatar(p),
      h('div', { class: 'ht-pop-id' },
        nameLabel(p),
        role ? h('span', { class: 'ht-pop-role small' }, bdi(role)) : null,
        lin && lin !== nameOf(p) ? bdi(lin, { class: 'ht-pop-lineage muted small' }) : null,
        y ? h('span', { class: 'muted small' }, y) : null,
        bs.length ? h('span', { class: 'ht-pop-badges' }, bs) : null),
      h('button', { type: 'button', class: 'btn-icon ht-pop-close', attrs: { 'aria-label': t('common.close') }, on: { click: () => closePop({ restore: true }) } }, icon('close'))),
    h('div', { class: 'sheet-list ht-pop-list' },
      h('a', { class: 'sheet-item', href: `#/p/${encodeURIComponent(p.id)}` }, icon('user'), h('span', null, t('ht.openProfile'))),
      h('a', { class: 'sheet-item', href: `#/tree/${encodeURIComponent(fam.head.id)}?focus=${encodeURIComponent(p.id)}` }, icon('tree'), h('span', null, t('ht.showInTree')))));
  // (the second press of a double tap is not for the link that has come under the finger: the page may have moved)
  const opened = performance.now();
  const again = (e) => tap && performance.now() - opened < 500 && Math.hypot(e.clientX - tap.clientX, e.clientY - tap.clientY) < 24;
  el.addEventListener('click', (e) => { if (again(e)) { e.preventDefault(); e.stopPropagation(); } }, true);
  el.addEventListener('click', (e) => { if (e.target.closest('a')) closePop(); });
  host.appendChild(el);
  // Under the name, or above it: where all of it is in sight, else where the host has room for it; always inside the host.
  const hr = host.getBoundingClientRect();
  const ar = anchor.getBoundingClientRect();
  const pw = el.offsetWidth;
  const ph = el.offsetHeight;
  const hostH = host.clientHeight;
  const inPage = !host.closest('dialog');
  const [seenTop, seenEnd] = (inPage ? seenOfPage() : [0, innerHeight]).map((y) => y - hr.top);
  const sides = [ar.bottom - hr.top + 6, ar.top - hr.top - ph - 6];
  const room = (from, to) => sides.find((y) => y >= from + 6 && y + ph <= to - 6);
  const top = room(Math.max(0, seenTop), Math.min(hostH, seenEnd)) ?? room(0, hostH) ?? clamp(sides[0], 6, Math.max(6, hostH - ph - 6));
  let left = ar.left - hr.left + ar.width / 2 - pw / 2;
  left = Math.max(6, Math.min(left, hr.width - pw - 6));
  const start = currentLang() === 'ar' ? hr.width - left - pw : left; // (measured from ITS OWN reading side)
  el.style.setProperty('--pop-x', `${Math.round(start)}px`);
  el.style.setProperty('--pop-y', `${Math.round(top)}px`);
  // (the page moves by what is still out of sight, no more)
  const move = inPage ? clamp(0, top + ph + 6 - seenEnd, top - 6 - seenTop) : 0;
  if (move) scrollBy(0, move);
  anchor.setAttribute('aria-expanded', 'true');
  const onDown = (e) => { if (!el.contains(e.target) && !anchor.contains(e.target)) closePop(); };
  const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closePop({ restore: true }); } };
  document.addEventListener('pointerdown', onDown, true);
  document.addEventListener('keydown', onKey, true);
  pop = { el, anchor, off: () => { document.removeEventListener('pointerdown', onDown, true); document.removeEventListener('keydown', onKey, true); } };
  if (focus) el.querySelector('.sheet-item')?.focus({ preventScroll: true });
}

/** The layout item behind an SVG element ([data-k]). */
function itemOf(lay, el) {
  const k = el?.getAttribute('data-k');
  if (k === null || k === undefined) return null;
  const nums = lay.fam?.numbers;
  if (k.startsWith('t')) {
    // a trunk name «t<i>» — or, on a couple box, the husband's half «t<i>h»
    const i = parseInt(k.slice(1), 10);
    const n = lay.names[i];
    if (!n) return null;
    const p = k.endsWith('h') && n.husband ? n.husband : n.p;
    const founder = lay.parts ? lay.parts[0].n0 + lay.parts[0].lay.names.length - 1 === i : i === lay.names.length - 1;
    const num = nums?.get(p.id);
    if (num) return { p, cat: 'man', role: imamRole(num) };
    if (n.husband && p === n.p) return { p, cat: 'wife', role: t('ht.role.wife', { name: nameOf(n.husband) }) };
    return { p, cat: 'man', founder: founder && !lay.fam?.special };
  }
  const it = lay.items[Number(k)] || null;
  const num = it && nums?.get(it.p.id);
  return num ? { ...it, role: imamRole(num) } : it;
}

// ---------------------------------------------------------------------------------------------------------
// Full-screen viewer (pan / pinch / zoom)

/** card: how big the tree is drawn on its card (the width of one of its units, in px). */
function openViewer(lay, title, card) {
  closePop();
  const svg = treeSvg(lay, { focusAll: true, label: title });
  const { bbox } = lay;
  const canvas = h('div', { class: 'ht-viewer-canvas' }, svg);
  const surface = h('div', { class: 'ht-viewer-surface ht-sky', attrs: { tabindex: '-1' } }, canvas);
  const zoomBtn = (ic, label, fn) => h('button', { type: 'button', class: 'btn btn-icon btn-sm', attrs: { 'aria-label': label, title: label }, on: { click: fn } }, icon(ic));
  const dlg = h('dialog', { class: ['ht-viewer', lay.fam?.special ? 'ht-special' : ''], attrs: { 'aria-label': title } },
    h('header', { class: 'ht-viewer-bar' },
      h('h2', { class: 'ht-viewer-title' }, title),
      genKey(lay, currentLang()),
      h('div', { class: 'ht-viewer-tools' },
        zoomBtn('zoomOut', t('ht.zoomOut'), () => zoomBy(1 / 1.35)),
        zoomBtn('zoomIn', t('ht.zoomIn'), () => zoomBy(1.35)),
        zoomBtn('fit', t('ht.fit'), () => { placed = fit; fit(); apply(); }),
        h('a', { class: 'btn btn-sm ht-viewer-detailed', href: `#/tree/${encodeURIComponent(lay.fam.head.id)}` }, icon('tree', { size: 16 }), h('span', null, t('ht.detailed'))),
        h('button', { type: 'button', class: 'btn btn-icon btn-sm ht-viewer-close', attrs: { 'aria-label': t('common.close') }, on: { click: () => close() } }, icon('close')))),
    surface,
    h('p', { class: 'ht-viewer-hint' }, t('ht.viewerHint')));

  let s = 1; let x = 0; let y = 0; const maxS = 4;
  let sw = 0; let sh = 0; // the screen
  let whole = 1; let minS = 0.2; // the scale that shows the whole tree on it; the smallest one
  const measure = () => {
    sw = surface.clientWidth || innerWidth;
    sh = surface.clientHeight || innerHeight;
    whole = Math.min(sw / bbox.w * 0.96, sh / bbox.h * 0.96, 2.2);
    minS = Math.min(whole, 1) * 0.7;
  };
  const apply = () => { canvas.style.transform = `translate(${r1(x)}px, ${r1(y)}px) scale(${s})`; };
  /** «ملاءمة الشاشة»: the whole tree, in the middle. */
  const fit = () => {
    s = whole;
    x = (sw - bbox.w * s) / 2;
    y = (sh - bbox.h * s) / 2;
  };
  /**
   * As it opens: whole, when that is clearly bigger than on its card; else bigger than there, at its foot — the ground at the
   * bottom of the screen, the trunk (x = 0) in the middle, unless that leaves a side of the screen empty.
   */
  const open = () => {
    if (whole >= card * 1.15) { fit(); return; }
    s = Math.max(card * 1.15, Math.min(card * 1.6, 1.6));
    const w = bbox.w * s;
    x = w > sw ? clamp(sw / 2 + bbox.x * s, sw - w, 0) : (sw - w) / 2;
    y = sh - bbox.h * s;
  };
  let placed = open; // what put the tree where it is: that, «ملاءمة الشاشة», or the reader (null)
  const zoomAt = (px, py, f) => {
    placed = null;
    const ns = clamp(s * f, minS, maxS);
    x = px - (px - x) * (ns / s);
    y = py - (py - y) * (ns / s);
    s = ns;
    apply();
  };
  const zoomBy = (f) => { closePop(); zoomAt(sw / 2, sh / 2, f); };
  const moveBy = (dx, dy) => { placed = null; x += dx; y += dy; apply(); };

  // Pointers: one = pan, two = pinch; a short still press = tap (opens the popover).
  const pts = new Map();
  let moved = 0;
  let pinch = null;
  surface.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.ht-pop')) return;
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    try { surface.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    if (pts.size === 1) moved = 0;
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1 };
      closePop();
    }
  });
  surface.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) return;
    const prev = pts.get(e.pointerId);
    const cur = [e.clientX, e.clientY];
    pts.set(e.pointerId, cur);
    if (pts.size === 1) {
      const dx = cur[0] - prev[0];
      const dy = cur[1] - prev[1];
      moved += Math.abs(dx) + Math.abs(dy);
      if (moved > 6) { if (pop) closePop(); moveBy(dx, dy); }
    } else if (pts.size === 2 && pinch) {
      const [a, b] = [...pts.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1;
      const r = surface.getBoundingClientRect();
      zoomAt((a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top, d / pinch.d);
      pinch.d = d;
      moved = 99;
    }
  });
  const up = (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    if (pts.size < 2) pinch = null;
    if (pts.size === 0 && moved <= 6 && e.type === 'pointerup') {
      const el = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-k]');
      const item = el && itemOf(lay, el);
      if (item) openPop(surface, el, item, lay.fam, { tap: e });
      else closePop();
    }
  };
  surface.addEventListener('pointerup', up);
  surface.addEventListener('pointercancel', up);
  surface.addEventListener('wheel', (e) => {
    e.preventDefault();
    closePop();
    const r = surface.getBoundingClientRect();
    zoomAt(e.clientX - r.left, e.clientY - r.top, e.deltaY < 0 ? 1.15 : 1 / 1.15);
  }, { passive: false });
  surface.addEventListener('keydown', (e) => {
    const el = e.target.closest?.('[data-k]');
    if (el && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      openPop(surface, el, itemOf(lay, el), lay.fam, { focus: true });
      return;
    }
    const step = 60;
    const map = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    if (map[e.key] && !el) { e.preventDefault(); moveBy(...map[e.key]); }
    else if (e.key === '+' || e.key === '=') { e.preventDefault(); zoomBy(1.25); }
    else if (e.key === '-') { e.preventDefault(); zoomBy(1 / 1.25); }
  });
  // Keep the item the keyboard has reached in view. (A tap gives its name the focus too, and must move nothing: the tree
  // would slide from under the finger, and the name next to it would open.)
  surface.addEventListener('focusin', (e) => {
    const el = e.target.closest?.('[data-k]');
    if (!el || !el.matches(':focus-visible')) return;
    const r = el.getBoundingClientRect();
    const sr = surface.getBoundingClientRect();
    let dx = 0; let dy = 0;
    if (r.left < sr.left + 20) dx += sr.left + 40 - r.left;
    if (r.right > sr.right - 20) dx -= r.right - sr.right + 40;
    if (r.top < sr.top + 20) dy += sr.top + 40 - r.top;
    if (r.bottom > sr.bottom - 20) dy -= r.bottom - sr.bottom + 40;
    if (dx || dy) moveBy(dx, dy);
  });

  let closed = false;
  const close = ({ leaving = false } = {}) => {
    if (closed) return;
    closed = true;
    closePop();
    try { dlg.close(); } catch { /* ignore */ }
    dlg.remove();
    document.body.classList.remove('modal-open');
    removeEventListener('resize', onResize);
    removeEventListener('hashchange', onRoute);
    // (leaving the home page: the focus belongs to the page now shown, not to the «تكبير» button left behind)
    if (leaving) return;
    // The «تكبير» button of this tree as the page has it now: the trees may have been drawn again since (the screen turned),
    // and a phone shows one of them — this one.
    const head = `[data-head="${lay.fam.head.id}"]`;
    if (narrow() && !document.querySelector(`.ht-tree.is-selected${head}`)) document.querySelector(`.ht-switch ${head}`)?.click();
    document.querySelector(`.ht-tree${head} .ht-enlarge`)?.focus({ preventScroll: true });
  };
  // The screen turned, or its window has another size: the tree is placed again — once the reader has moved or zoomed it, what
  // is in the middle stays in the middle, as big as it is (within the new screen's limits).
  const onResize = () => {
    closePop();
    const [w, h0] = [sw, sh];
    measure();
    if (placed) { placed(); apply(); } else { moveBy((sw - w) / 2, (sh - h0) / 2); zoomAt(sw / 2, sh / 2, 1); }
  };
  // Following a link from the viewer — «فتح الصفحة الشخصية», «عرض في الشجرة المفصّلة», «فتح الشجرة المفصّلة» — or the
  // browser's back button changes the page: the viewer closes with it, so the page opened is in front at once.
  const onRoute = () => close({ leaving: true });
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  document.body.appendChild(dlg);
  document.body.classList.add('modal-open');
  dlg.showModal();
  addEventListener('resize', onResize);
  addEventListener('hashchange', onRoute);
  measure();
  open();
  apply();
  surface.focus({ preventScroll: true });
}

// ---------------------------------------------------------------------------------------------------------
// The section

let grownOnce = false;

/**
 * Layouts kept while nothing they depend on changes: the same family (its people, by identity — a new graph after an
 * edit starts afresh), the same items (the options, a divorce that is shown), the language and the fonts (the width of a
 * sample text).
 */
const layouts = new WeakMap(); // head person → Map(key → layout)
function layoutCached(fam, opts) {
  const sig = (items) => items.map((it) => `${it.p.id}:${it.kind}:${it.cat}:${it.text ?? ''}${it.wives ? `[${it.wives.map((w) => w.p.id + (w.divorced ? '-' : '')).join(',')}]` : ''}${it.children ? `(${sig(it.children)})` : ''}`).join(';');
  // (a forked tree: each of its trunks, the same way)
  const trunkSig = (f) => [f.chain.map((p) => p.id).join(','), sig(f.items), f.side.map((sh) => sig(sh.items)).join('|'), ...(f.forks || []).map((k) => `{${trunkSig(k)}}`)].join('\u0002');
  const key = [opts.lang, opts.rtl, opts.fit, fontStack(), textWidth('محمد Ali 0', 13).toFixed(2), trunkSig(fam)].join('\u0001');
  let m = layouts.get(fam.head);
  if (!m) layouts.set(fam.head, (m = new Map()));
  let lay = m.get(key);
  if (!lay) {
    lay = Object.assign(layoutFamily(fam, opts), { fit: opts.fit });
    if (m.size > 12) m.clear();
    m.set(key, lay);
  }
  return lay;
}
const narrow = () => { try { return matchMedia('(max-width: 700px)').matches; } catch { return false; } };
const broad = () => { try { return matchMedia('(min-width: 980px)').matches; } catch { return true; } }; // (css: .ht-n2, .ht-n3)
/** How much of its card's width each name of a tree needs to be read well: some 60 names fit in one of two columns. */
const NAME_ROOM = 8.8;
/** How many names a tree shows round its trunk. */
const namesOf = (fam) => {
  const count = (list) => list.reduce((n, it) => n + 1 + (it.wives?.length || 0) + count(it.children || []), 0);
  return count(fam.items || []) + (fam.trunk?.[fam.trunk.length - 1]?.wives?.length || 0) + (fam.forks || []).reduce((n, f) => n + namesOf(f), 0);
};

/**
 * «عائلات أخرى: آل عيد، آل الفواز» / "Other families: …" — the shown families without a crown, in home-page order, each
 * name a link to its detailed tree (null when there are none).
 */
function othersRow(others, { lead, l }) {
  if (!others.length) return null;
  // «، » between the names (the line's gap does the spacing).
  const sep = l === 'ar' ? '،' : ',';
  return h('div', { class: 'ht-others small', attrs: { role: 'group', 'aria-label': lead.replace(/[:：]\s*$/, '') } },
    h('span', { class: 'ht-others-lead' }, lead),
    h('ul', { class: 'ht-others-list', attrs: { role: 'list' } }, // display: contents (the names flow after the lead)
      others.map((f, i) => h('li', { class: 'ht-other', dataset: { head: f.head.id }, attrs: { role: 'listitem' } },
        h('a', { href: `#/tree/${encodeURIComponent(f.head.id)}` }, bdi(inSentence(bi(f.family), l))),
        i < others.length - 1 ? h('span', { class: 'ht-other-sep', attrs: { 'aria-hidden': 'true' } }, sep) : null))));
}

/**
 * Owner mode: the low-key «تخصيص الصفحة الرئيسية» / "Customise the home page" button of the section title (with how
 * many families / lines are hidden). It opens the panel (home-customise.js); after a save the page re-renders, and the
 * focus comes back to the new button (without scrolling).
 */
function customiseButton(graph, view, home, owner, config) {
  const n = view.hiddenTrees.length + view.hiddenBridges.filter((b) => !view.withFamily.has(b)).length;
  const label = n ? `${t('ht.own.customise')} (${t('ht.own.hiddenCount', { n: fmtNumber(n) })})` : t('ht.own.customise');
  return h('button', {
    type: 'button', class: 'btn btn-sm ht-customise',
    attrs: { 'aria-label': label, 'aria-haspopup': 'dialog' },
    on: { click: (e) => openHomeCustomise({ graph, home, config, save: owner.save, opener: e.currentTarget, focusBack: '.home-trees .ht-customise' }) },
  }, icon('sliders', { size: 16 }), h('span', { class: 'ht-customise-text' }, t('ht.own.customise')),
  n ? h('span', { class: 'ht-customise-count', attrs: { 'aria-hidden': 'true' } }, t('ht.own.hiddenCount', { n: fmtNumber(n) })) : null);
}

/**
 * The family-trees section of the home page (one illustrated tree per family branch).
 */
export function abstractTree(graph, { lang: l = currentLang(), home = store.config?.home, owner = null, config = store.config } = {}) {
  const rtl = l === 'ar';
  const section = h('section', { class: 'home-trees', attrs: { 'aria-labelledby': 'ht-title' } });
  const disposers = [];
  section.dispose = () => { closePop(); for (const fn of disposers.splice(0)) { try { fn(); } catch { /* ignore */ } } };

  const show = readShow();
  let all = familyTrees(graph, show);
  let specials = homeSpecials(graph, config, show); // («شجرة السادة آل البيت»: drawn by the same rules, see homeSpecials)
  if (!all.length && !specials.length) {
    section.append(
      h('div', { class: 'section-title' }, h('h2', { id: 'ht-title' }, t('ht.sectionTitle'))),
      h('p', { class: 'muted' }, t('ht.empty')));
    return section;
  }
  // (a special tree is called by its own title — «شجرة السادة آل البيت», never «شجرة عائلة محمد …»)
  const famTitle = (f) => (f.special ? bi(f.special.title) : t('ht.treeOf', { family: bi(f.family) }));
  // Trees and «يلتقي» captions the keeper hid from the home page (config.home) are shown to nobody, and the families
  // follow the keeper's order. Only families with a crown are drawn; the others are named in one line under the trees
  // (see the header comment). The special trees are drawn among them, in their place in the order.
  const view = homeView(all, familyBridges(graph, all), home, specials);
  // The same families, in the same order, from a fresh familyTrees() / homeSpecials() (the leaf options change the
  // items only).
  const visible = (list, sps) => view.illustrated.map((f) => (f.special ? sps.find((x) => x.special.id === f.special.id) : list.find((x) => x.head.id === f.head.id))).filter(Boolean);
  let fams = view.illustrated;
  const nOrdinary = () => fams.filter((f) => !f.special).length;
  const customise = owner ? customiseButton(graph, view, home, owner, config) : null;
  const title = h('div', { class: 'section-title' }, h('h2', { id: 'ht-title' }, t('ht.sectionTitle')), customise);
  if (!view.trees.length) {
    // Every family is hidden: nothing of this section — except, for the keeper, the way to show them again.
    section.classList.add('is-all-hidden');
    if (customise) section.append(title, h('p', { class: 'ht-own-note muted small' }, icon('eyeOff', { size: 16 }), h('span', null, t('ht.own.allHidden'))));
    else section.hidden = true;
    return section;
  }
  const othersLine = othersRow(view.others, { lead: fams.length ? t('ht.others') : t('ht.othersOnly'), l });

  // Marriages that join two families (captions the keeper hid, or naming a hidden family, are left out; those
  // between two drawn families come first).
  const person = (p) => h('a', { href: `#/p/${encodeURIComponent(p.id)}` }, bdi(lineageOf(p, { depth: 2 })));
  const bridgesLine = view.bridges.length ? h('div', { class: 'ht-bridges' }, view.bridges.map((b) => h('p', { class: 'ht-bridge small', dataset: { key: bridgeKey(b) } },
    h('span', { class: 'ht-rings', attrs: { 'aria-hidden': 'true' } }, icon('heart', { size: 14 })),
    h('span', null, ...bridgeParts(b, all, l, person))))) : null;

  if (!fams.length) {
    // No shown family has a crown (each is a single line of men): no drawing, just the names — never bare trunks.
    section.classList.add('is-names-only');
    section.append(...[title, othersLine, bridgesLine].filter(Boolean));
    return section;
  }

  // Selected family on phones: the first of the keeper's order — or the one this device picked on the switch, as long
  // as the keeper has not re-arranged the trees since (rememberedFamily).
  const orderSig = treeOrderSig(view.ordered);
  let selected = rememberedFamily(readPref('family'), readPref('familyOrder') ?? treeOrderSig(all), orderSig);
  if (!fams.some((f) => f.head.id === selected)) selected = fams[0].head.id;

  // (a special tree has a row of its own on wide screens: the columns are for the family trees)
  const grid = h('div', { class: ['ht-grid', `ht-n${Math.max(1, Math.min(nOrdinary(), 3))}`] });
  const switcher = fams.length > 1
    ? h('div', { class: 'segmented segmented-block ht-switch', attrs: { role: 'group', 'aria-label': t('ht.families') } },
      fams.map((f) => h('button', {
        type: 'button',
        dataset: { head: f.head.id },
        attrs: { 'aria-pressed': String(f.head.id === selected) },
        on: { click: () => select(f.head.id) },
      }, icon('tree', { size: 16 }), h('span', null, bi(f.short || f.family)))))
    : null;

  const chips = h('div', { class: 'ht-legend', attrs: { role: 'group', 'aria-label': t('ht.show') } },
    h('span', { class: 'chip ht-chip ht-chip-static', title: t('ht.tip.men') }, swatch('man'), h('span', null, t('ht.cat.men'))),
    LEAF_CATS.map((c) => h('button', {
      type: 'button',
      class: ['chip', 'ht-chip', `ht-chip-${c}`],
      title: t(`ht.tip.${c}`),
      dataset: { cat: c },
      attrs: { 'aria-pressed': String(!!show[c]) },
      on: {
        click: (e) => {
          show[c] = !show[c];
          writePref(c, show[c] ? '1' : '0');
          e.currentTarget.setAttribute('aria-pressed', String(show[c]));
          redrawSoon();
        },
      },
    }, swatch({ wives: 'wife', daughters: 'daughter', grand: 'grandson' }[c]), h('span', null, t(`ht.cat.${c}`)))));

  const hint = h('p', { class: 'ht-hint muted small' });
  const summary = h('div', { class: 'sr-only' });

  function select(id) {
    selected = id;
    if (coming) redraw(); else fillOne(id);
    writePref('family', id);
    writePref('familyOrder', orderSig);
    closePop();
    for (const b of switcher?.querySelectorAll('button') || []) b.setAttribute('aria-pressed', String(b.dataset.head === id));
    for (const fr of grid.querySelectorAll('.ht-tree')) fr.classList.toggle('is-selected', fr.dataset.head === id);
  }

  /** «٣٨ من أبناء البنات», while they are shown. */
  const grandOf = (fam) => (show.grand && fam.stats.grand ? [plural('ht.grand', fam.stats.grand)] : []);
  /** The width the trees have on the page. */
  const room = () => {
    // (not in the page yet — the first draw —: told from the window. Reading a layout size here would force a layout of
    // the half-built page, and the browser would clamp the scroll position to it: the keeper thrown to the top)
    try { return (grid.isConnected && grid.clientWidth) || Math.min(innerWidth || 1280, 1120) - 48; } catch { return 1072; }
  };
  /** The width of each card, when so many trees stand side by side. */
  const cardOf = (n) => (room() - (n - 1) * 16) / n;
  /** How many stand side by side: two or three on a wide screen — but every tree in a row of its own as soon as one of them has more names than its column would show at a good size. */
  const columns = () => {
    const n = Math.min(nOrdinary(), 3);
    return n > 1 && broad() && fams.every((f) => f.special || namesOf(f) * NAME_ROOM <= cardOf(n)) ? n : 1;
  };
  /** The screen a tree is laid out for (tree-layout.js FITS): the card it stands in. */
  const fitOf = (fam) => {
    const w = narrow() ? 0 : cardOf(fam.special ? 1 : columns());
    return w < 440 ? 'phone' : w < 800 ? 'half' : 'wide';
  };
  let lays = [];

  // One tree's card (its layout done): the banner, the drawing, «تكبير» and the link to the detailed tree.
  function frameOf(fam, lay, { animate, leavesOnly }) {
    const title = famTitle(fam);
    const svg = treeSvg(lay, { animate, label: title });
    if (leavesOnly) svg.classList.add('ht-fade');
    const stage = h('div', { class: 'ht-stage' }, svg);
    const enlarge = h('button', {
      type: 'button', class: 'btn btn-sm ht-enlarge',
      attrs: { 'aria-label': t('ht.enlargeTree', { tree: title }) },
      on: { click: () => openViewer(lay, title, svg.getBoundingClientRect().width / lay.bbox.w) },
    }, icon('zoomIn', { size: 16 }), h('span', null, t('ht.enlarge')));
    const frame = h('article', {
      class: ['ht-tree', fam.special ? 'ht-special' : '', fam.head.id === selected ? 'is-selected' : ''],
      dataset: { head: fam.head.id, fit: lay.fit, ...(fam.special ? { special: fam.special.id } : {}) },
      attrs: { 'aria-labelledby': `ht-t-${fam.index}` },
    },
    h('div', { class: 'ht-frame ht-sky' },
      h('header', { class: 'ht-banner' },
        h('h3', { id: `ht-t-${fam.index}`, class: 'ht-name' }, title),
        h('p', { class: 'ht-count' }, [t('ht.counts', { men: plural('ht.men', fam.stats.men), women: plural('ht.women', fam.stats.women) }), ...grandOf(fam)].join(' · ')),
        genKey(lay, l)),
      stage),
    h('div', { class: 'ht-tree-foot' },
      enlarge,
      h('a', { class: 'btn btn-sm btn-ghost', href: `#/tree/${encodeURIComponent(fam.head.id)}` }, icon('tree', { size: 16 }), h('span', null, t('ht.detailed')))));
    // Interaction, on phones as on wider screens: a tap on a name opens its popover right there (no zooming in);
    // «تكبير» opens the full-screen viewer.
    svg.addEventListener('click', (e) => {
      const el = e.target.closest('[data-k]');
      if (!el) { closePop(); return; }
      openPop(stage, el, itemOf(lay, el), fam, { tap: e });
    });
    svg.addEventListener('keydown', (e) => {
      const el = e.target.closest?.('[data-k]');
      if (!el || (e.key !== 'Enter' && e.key !== ' ')) return;
      e.preventDefault();
      openPop(stage, el, itemOf(lay, el), fam, { focus: true });
    });
    return frame;
  }

  // Phones show one tree at a time: the others are laid out when first shown, or when the browser is idle.
  let pending = new Map(); // head id → () => fills its card
  let idle = null;
  const fillOne = (id) => { const fill = pending.get(id); if (fill) { pending.delete(id); fill(); } };
  const fillIdle = () => {
    idle = null;
    const [id] = pending.keys();
    if (id === undefined) return;
    fillOne(id);
    if (pending.size) idle = later(fillIdle);
  };
  const later = (fn) => { try { return typeof requestIdleCallback === 'function' ? { i: requestIdleCallback(fn, { timeout: 2500 }) } : { t: setTimeout(fn, 400) }; } catch { return null; } };
  const cancelIdle = () => { try { if (idle?.i) cancelIdleCallback(idle.i); if (idle?.t) clearTimeout(idle.t); } catch { /* ignore */ } idle = null; };
  disposers.push(cancelIdle);

  let drawnFor = ''; // (the screens the trees on the page were laid out for)
  const fitsNow = () => [narrow(), columns(), ...fams.map(fitOf)].join();
  /** Do the trees stand in other cards than they were laid out for? (Never while a print is made: paper shows them as the screen did.) */
  const moved = () => section.isConnected && !matchMedia('print').matches && fitsNow() !== drawnFor;
  const refit = () => { if (moved()) redraw({ fade: false }); };
  function draw({ leavesOnly = false } = {}) {
    drawnFor = fitsNow();
    closePop();
    cancelIdle();
    const animate = !grownOnce;
    grownOnce = true;
    grid.replaceChildren();
    pending = new Map();
    const lines = [];
    const lazy = narrow() && fams.length > 1;
    lays = fams.map((fam) => (lazy && fam.head.id !== selected ? null : layoutCached(fam, { rtl, lang: l, fit: fitOf(fam) })));
    grid.classList.toggle('ht-stack', columns() < 2);
    for (const [fi, fam] of fams.entries()) {
      if (lays[fi]) grid.appendChild(frameOf(fam, lays[fi], { animate, leavesOnly }));
      else {
        // (a card to come: the same article, empty until its family is shown)
        const hold = h('article', { class: ['ht-tree', 'is-pending', fam.special ? 'ht-special' : ''], dataset: { head: fam.head.id }, attrs: { 'aria-busy': 'true' } });
        grid.appendChild(hold);
        pending.set(fam.head.id, () => {
          lays[fi] = layoutCached(fam, { rtl, lang: l, fit: fitOf(fam) });
          const frame = frameOf(fam, lays[fi], { animate: false, leavesOnly: false });
          frame.classList.toggle('is-selected', fam.head.id === selected);
          if (hold.isConnected) hold.replaceWith(frame);
        });
      }
      lines.push(t(fam.special ? 'hs.summary' : 'ht.summary', {
        tree: famTitle(fam),
        generations: plural('ht.gens', fam.stats.gens),
        men: plural('ht.men', fam.stats.men),
        women: plural('ht.women', fam.stats.women),
        founder: nameOf(fam.head),
      }), ...forkSummary(fam), ...grandOf(fam).map((grand) => t('ht.summaryGrand', { grand })));
    }
    summary.replaceChildren(...lines.map((x) => h('p', null, x)));
    hint.textContent = narrow() ? t('ht.hintTap') : t('ht.hintClick');
    if (pending.size) idle = later(fillIdle);
  }

  /** The same trees drawn afresh — the options, the screen or the fonts changed —, on fresh families: a layout keeps its places on their people. */
  function redraw({ fade = true } = {}) {
    dropRedraw();
    all = familyTrees(graph, show);
    specials = homeSpecials(graph, config, show);
    fams = visible(all, specials);
    draw({ leavesOnly: fade });
  }
  // A chip answers at once: its new state is painted first, and the trees — all of them laid out again, which may take a second —
  // follow, the old ones in place till then (the grid is busy). Another tap before that starts over with both.
  let coming = null;
  const dropRedraw = () => {
    if (!coming) return;
    cancelAnimationFrame(coming.frame);
    clearTimeout(coming.timer);
    coming = null;
    grid.removeAttribute('aria-busy');
  };
  const redrawSoon = () => {
    dropRedraw();
    cancelIdle();
    grid.setAttribute('aria-busy', 'true');
    const mine = coming = {};
    mine.frame = requestAnimationFrame(() => { mine.timer = setTimeout(redraw); });
  };
  disposers.push(dropRedraw);

  draw();
  // (once in the page its real width is known: draw() could only tell it from the window)
  try { requestAnimationFrame(refit); } catch { /* no rAF (tests) */ }
  section.append(...[
    title,
    h('p', { class: 'ht-lead muted' }, t('ht.lead')),
    h('div', { class: 'ht-controls' }, switcher, chips),
    grid,
    hint,
    othersLine,
    bridgesLine,
    summary,
  ].filter(Boolean)); // (Element.append would turn a null into the text "null")

  // Fonts arriving after the first layout change the name widths: lay out again once.
  try {
    if (document.fonts && document.fonts.status !== 'loaded') {
      let alive = true;
      disposers.push(() => { alive = false; });
      document.fonts.ready.then(() => { resetFonts(); if (alive && section.isConnected) redraw({ fade: false }); });
    }
  } catch { /* ignore */ }
  let resizeTimer = null;
  const onResize = () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(refit, 150); };
  addEventListener('resize', onResize);
  disposers.push(() => { removeEventListener('resize', onResize); clearTimeout(resizeTimer); });
  // Phone ↔ wide: each tree is laid out for its card, and the hint follows.
  try {
    const mq = matchMedia('(max-width: 700px)');
    const onMq = () => { if (moved()) redraw(); };
    mq.addEventListener('change', onMq);
    disposers.push(() => mq.removeEventListener('change', onMq));
  } catch { /* ignore */ }
  // A print shows every family (css), as it is laid out on the screen: those a phone holds back are drawn first.
  const onPrint = () => { if (coming) redraw({ fade: false }); for (const id of [...pending.keys()]) fillOne(id); };
  addEventListener('beforeprint', onPrint);
  disposers.push(() => removeEventListener('beforeprint', onPrint));
  return section;
}
