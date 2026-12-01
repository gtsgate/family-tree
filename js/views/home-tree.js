// Home page family trees (docs/SPEC.md §7.2): one illustrated tree per family branch, in the spirit of a
// traditional family-tree poster — a tapered trunk that carries the founder and the single line of ancestors,
// curved branches, sons who have families of their own as name tags on their branch, and everyone else as a
// leaf with their FIRST name written inside it; each generation in its own colour, each set of brothers one bunch.
// The skeleton is the male line; mothers, wives and daughters can be added as leaves in their own colour (and
// outline/pattern, for colour-blind readers).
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
// test is independent of the leaf options, so toggling "daughters" never moves a family between the two. The phone
// family switch lists the drawn families only.
//
// Order: home.order (the keeper's, from the panel) first, then the families it does not name in their natural order
// (graph.branches(): the family of the root person, then by size). The same order is used for the drawn trees, the
// phone family switch (its first family is the one shown — a family a device picked on the switch is shown again only
// until the keeper re-arranges the trees: rememberedFamily) and the names of «عائلات أخرى». Special entries of
// home.order ("<kind>:<name>", room for the planned illustrated «شجرة السادة آل البيت») are kept in their place by
// every save of the panel (homeOrderFor).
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
// Layout (per family, in tree units — the SVG scales to its column): an elliptical fan (a little narrower than tall)
// centred a little above the fork. Generations: 1 = the sons (and daughters) of the man at the top of the trunk, each
// child one more than his father, a wife her husband's; each has its own colour (6 hues, cycled, ordered so that two
// neighbouring generations stay apart for colour-blind readers too: a tag's border and tint, the band behind a bunch,
// a leaf's stem pip, the dot of the header's key «الجيل: ● الأول ● الثاني …») and, not by colour alone, the tags step
// down in size and border weight with the generation, so a father and his son never look alike (leaves keep their
// category colours); screen readers hear the generation in each name («عصام، الجيل الثاني»).
//   The trunk's side shoots (an ancestor's wives and other children, the top man's wives) are placed first, beside
// their names. Every crown item gets an angular sector in proportion to the room it and its descendants need (only
// the room its family may use). The sons of the man at the top of the trunk (the fork groups them: no band) each
// settle, with their wives, at the free spot nearest to the fork inside their own sector. Then, generation by
// generation, all the children one father has on the tree are placed as ONE bunch: side by side in birth order on one
// arc around the crown centre (two staggered rows for a large family, when clearly more compact), as close together as
// their sizes allow, centred as near the father's direction as his sector allows, further out than him. Each man and
// his wives are one unit: she sits close beside him and every other man keeps clearly further from her than he is (by
// the gap between their shapes; a man of his generation by their centres too). Each bunch settles at the cheapest free
// spot (oriented-box collision tests on spatial grids): the cost is how far it moved out and sideways, plus each son
// who would sit nearer an uncle than his father, plus how much it widens or heightens the tree (phones fit a tree to
// their width: in a tree of up to 110 leaves and tags widening costs far more than growing taller) or hangs it under
// the hill; a soft band behind it is reserved too, with 8 units of clear sky between the bands of two fathers — so
// leaves and tags never overlap each other or the trunk, no one else sits inside or between a set of brothers, and
// cousins never read as brothers. Every layout starts afresh (a second one, once the fonts arrive, is the same).
// Wood: ONE tapered branch from each father to a knot at the near side of his bunch (a round joint as wide as the
// branch), then a limb (a son with a family of his own) or a twig (a leaf) to each child, fanning out from the knot —
// each within 70° of the way the branch arrives there (two twigs leaving a knot back to back would read as one line
// through it) — to a point just inside its child and then into him; the sons of the top man grow from the fork up the
// middle and then straight out, each in his own direction; a wife's short stalk comes from her husband (a son with a
// family of his own has his wives on his side away from the knot); thickness follows the subtree's weight.
//   Whatever a twig passes under, a reader takes it to hang from («هيام» must never seem to hang from «ابراهيم», nor
// «ثامر» from his brother «حازم»): the very curves that will be drawn are tested while a bunch looks for its spot (as
// chains of thin oriented boxes, their width and a margin; each twig, limb and stalk tries a few ways in, and the knot
// moves further in if none fits): no branch, limb, twig or stalk passes over (or under) any leaf, leaf pip or name tag
// but the two it joins — another father's, a brother's, a sister's, a co-wife's, a wife's beside the man it leaves —
// nor over another father's band, nor crosses the wood of another father (a branch may leave its father's tag across
// his own brothers' band right beside him); the knot lies between the father and his children, clear of every leaf, pip
// and tag, beyond his brothers' band; the space right in front of a man who will have a bunch of his own is kept for
// his branch until it is placed; each trunk man's side shoots keep clear of the others'. The bunches of brothers keep
// their fathers' order round the crown, side by side, each in its own room (never nested behind a brother's); the sons
// of the top man each in their own sector, at the radius where they fit in it. The sectors of a man's sons are drawn
// again where his bunch grew, fanning out from the brothers only as much as their families need. The search is
// bounded (a number of tested pieces and of candidate spots per bunch, fewer once the whole tree has used its share; a
// tree of more than 110 leaves and tags searches more coarsely and briefly, a very big one very briefly): a bunch that finds no such spot (never on the real trees) takes one where its twigs may pass by its own
// brothers' and sisters' leaves but every other rule holds, else one outside its room, else the cheapest spot that keeps
// the other rules; a small tree in that case is laid out again with two other ways of drawing the sectors. The layout
// returns each piece's centre line (c: the Bézier's control points, w0 → w1: its width), its kind, its bunch and its
// ends, each knot and its radius, so tests can check the wood (tests/home-tree.test.mjs, tests/e2e/smoke.mjs).
// Phones (≤700px): a switch shows one family at a time. Everywhere, tapping a leaf or tag opens a small popover right
// there (profile / show in the detailed tree) — no zooming in; «تكبير» opens a full-screen viewer (pan, pinch, zoom buttons).
import { h, icon, bdi } from '../dom.js';
import { t, register, lang as currentLang, bi, fmtNumber } from '../i18n.js';
import { store } from '../store.js';
import { nameOf, lineageOf, yearsOf, avatar, nameLabel, badges } from '../ui.js';
import { personName, familyName, familyTitleOverride } from '../core/names.js';
import { openHomeCustomise } from './home-customise.js';

register({
  en: {
    'ht.sectionTitle': 'The family trees',
    'ht.lead': 'Each family grows from its founding grandfather: his sons and grandsons are the branches and leaves. Mothers, wives and daughters can be added as coloured leaves.',
    'ht.hintTap': 'Tap a name for details; “Enlarge” makes the tree bigger.',
    'ht.hintClick': 'Select a name for details.',
    'ht.treeOf': '{family} tree',
    'ht.show': 'Show on the trees',
    'ht.cat.men': 'Sons',
    'ht.cat.wives': 'Mothers & wives',
    'ht.cat.daughters': 'Daughters',
    'ht.tip.men': 'Sons and grandsons — the branches and leaves of the tree (always shown)',
    'ht.tip.wives': 'The wives of the men in the line, mothers included (a divorced wife with no children is not shown)',
    'ht.tip.daughters': 'Daughters, on their father’s branch',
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
    'ht.role.husband': 'Husband of {name}',
    'ht.role.founder': 'Founding grandfather',
    'ht.bridge': '{a} and {b} meet through the marriage of {husband} and {wife}.',
    'ht.summary': '{tree}: {generations}, {men} and {women}. Founding grandfather: {founder}.',
    'ht.counts': '{men} · {women}',
    'ht.empty': 'The family trees will appear here once the first family is added.',
    'ht.own.customise': 'Customise the home page',
    'ht.own.hiddenCount': 'hidden: {n}',
    'ht.own.allHidden': 'Every family is hidden from the home page, so visitors do not see this section.',
    'ht.others': 'Other families:',
    'ht.othersOnly': 'Families:',
    'ht.gensLead': 'Generations:',
    'ht.gensLabel': 'Generation colours',
  },
  ar: {
    'ht.sectionTitle': 'أشجار العائلة',
    'ht.lead': 'تنمو كل عائلة من جدّها المؤسّس، فأبناؤه وأحفاده هم أغصانها وأوراقها. ويمكن إضافة الأمهات والزوجات والبنات أوراقاً ملوّنة.',
    'ht.hintTap': 'النقر على أي اسم يعرض التفاصيل، وزرّ «تكبير» يكبّر الشجرة.',
    'ht.hintClick': 'النقر على أي اسم يعرض التفاصيل.',
    'ht.treeOf': 'شجرة {family}',
    'ht.show': 'الإظهار في الشجرة',
    'ht.cat.men': 'الأبناء',
    'ht.cat.wives': 'الأمهات والزوجات',
    'ht.cat.daughters': 'البنات',
    'ht.tip.men': 'الأبناء والأحفاد: أغصان الشجرة وأوراقها (يظهرون دائماً)',
    'ht.tip.wives': 'زوجات رجال العائلة، ومنهنّ الأمهات (ولا تظهر المطلّقة التي لم تُنجب)',
    'ht.tip.daughters': 'البنات على غصن الأب',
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
    'ht.role.husband': 'زوج {name}',
    'ht.role.founder': 'الجدّ المؤسّس',
    'ht.bridge': 'يلتقي {a} و{b} بزواج {husband} و{wife}.',
    'ht.summary': '{tree}: {generations}، تضمّ {men} و{women}. الجدّ المؤسّس: {founder}.',
    'ht.counts': '{men} · {women}',
    'ht.empty': 'ستظهر أشجار العائلة هنا عند إضافة أول عائلة.',
    'ht.own.customise': 'تخصيص الصفحة الرئيسية',
    'ht.own.hiddenCount': 'المخفيّ: {n}',
    'ht.own.allHidden': 'كلّ العائلات مخفيّة من الصفحة الرئيسية، فلا يرى الزوّار هذا القسم.',
    'ht.others': 'عائلات أخرى:',
    'ht.othersOnly': 'العائلات:',
    'ht.gensLead': 'الجيل:',
    'ht.gensLabel': 'ألوان الأجيال',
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
registerPlural('ht.gens', ['{n} generation', '{n} generations'],
  { zero: 'لا أجيال', one: 'جيل واحد', two: 'جيلان', few: '{n} أجيال', many: '{n} جيلاً', other: '{n} جيل' });
const pluralRules = {};
function plural(base, n) {
  const l = currentLang();
  let cat = 'other';
  try { cat = (pluralRules[l] ||= new Intl.PluralRules(l === 'ar' ? 'ar' : 'en')).select(n); } catch { cat = 'other'; }
  return t(`${base}.${cat}`, { n });
}

// ---------------------------------------------------------------------------------------------------------
// Preferences (per device)

const PREF = 'gft.hometree.';
export const LEAF_CATS = ['wives', 'daughters'];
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

/** First name for a leaf: given name, else a kunya, else «؟». */
function leafName(p, l) {
  const given = personName(p, l);
  if (given) return given;
  if ((p.nameStatus || 'known') === 'known' && !p.hideKunya) {
    const nick = bi(p.nickname, l);
    if (nick) return nick;
  }
  return l === 'ar' ? '؟' : '?';
}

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
 *   show: {wives (mothers included), daughters}
 * → [{ index, head, family:{ar,en}, chain:[persons bottom→top], top, items:[crown roots], side:[{person, items}],
 *      crown, stats:{men, women, gens} }]
 *   crown = the male line goes on above the trunk (the top of the trunk has sons): false for a family that is a single
 *   line of men, whatever the options (then `items` holds only the options' leaves) — see hasCrown.
 * Crown item: { kind:'tag'|'leaf', p, cat:'man'|'wife'|'daughter', rel (related person), children (drawn children,
 *   in birth order; a man is a tag iff he has some), wives (his wives, with the option) }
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
  for (const fam of fams) buildFamily(graph, fam, show, maleLine);
  return fams;
}

/** A divorce with no children: the wife is not drawn or counted in her former husband's family. */
const leftTheFamily = (graph, u) => !!u && u.status === 'divorced' && !(graph.childrenOfUnion(u.id) || []).length;

function buildFamily(graph, fam, show, maleLine) {
  const visited = new Set();
  const women = new Set();
  let gens = 0;

  // Everyone in the family's circle, for the counts (independent of the options).
  const walk = [[fam.head, 1]];
  const seen = new Set();
  while (walk.length) {
    const [p, depth] = walk.pop();
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    gens = Math.max(gens, depth);
    for (const c of graph.children(p.id) || []) {
      if (c.gender === 'm') walk.push([c, depth + 1]);
      else if (c.gender === 'f') women.add(c.id);
    }
    if (p.gender !== 'f') {
      for (const s of graph.spouses(p.id) || []) {
        if (s.person && s.person.gender !== 'm' && !leftTheFamily(graph, s.union)) women.add(s.person.id);
      }
    }
  }
  fam.stats.women = women.size;
  fam.stats.gens = gens;

  /**
   * A man's family: his drawn children (`kids`: sons — a tag when something hangs from him, else a leaf — and, with
   * the option, daughters) and his wives (`wives`, with the option), skipping `skip` (the trunk son). Wives are the
   * same generation as their husband, so they are not among his children: the layout puts each one beside him.
   */
  const familyOf = (J, skip = null) => {
    if (visited.has(J.id)) return { kids: [], wives: [] };
    visited.add(J.id);
    const kids = [];
    const wives = [];
    const used = new Set();
    const childItems = (c) => {
      if (!c || used.has(c.id) || c.id === skip) return;
      used.add(c.id);
      if (c.gender === 'm') {
        const sub = familyOf(c);
        const it = sub.kids.length ? { kind: 'tag', p: c, cat: 'man', rel: J, children: sub.kids } : { kind: 'leaf', p: c, cat: 'man', rel: J };
        if (sub.wives.length) it.wives = sub.wives;
        kids.push(it);
      } else if (c.gender === 'f' && show.daughters) {
        kids.push({ kind: 'leaf', p: c, cat: 'daughter', rel: J });
      } // a child with no gender recorded yet (a nameless placeholder) is not drawn
    };
    const isMan = J.gender !== 'f';
    for (const u of graph.unionsOf(J.id) || []) {
      const partner = (u.partners || []).map((id) => graph.person(id)).find((q) => q && q.id !== J.id) || null;
      // Mothers and wives are one option and one colour; a divorced wife with no children from that marriage is
      // left out (she is no longer part of this family's tree).
      if (isMan && partner && partner.gender !== 'm' && show.wives && !leftTheFamily(graph, u)) {
        wives.push({ kind: 'leaf', p: partner, cat: 'wife', rel: J });
      }
      for (const c of graph.childrenOfUnion(u.id) || []) childItems(c);
    }
    for (const c of graph.children(J.id) || []) childItems(c);
    return { kids, wives };
  };

  // Trunk: the founder and the single line of sons above him, up to the first man with 0 or ≥2 sons.
  const chain = [fam.head];
  let cur = fam.head;
  for (let guard = 0; guard < 200; guard++) {
    const sons = sonsOf(graph, cur.id);
    if (sons.length !== 1 || chain.some((x) => x.id === sons[0].id)) break;
    cur = sons[0];
    chain.push(cur);
  }
  fam.chain = chain;
  fam.top = cur;
  fam.crown = sonsOf(graph, cur.id).some((s) => !chain.some((x) => x.id === s.id));
  // Side shoots: the trunk men's own leaves beside their name on the trunk — an ancestor's wives and his other
  // children (his only son is the trunk), and the wives of the man at the top of the trunk (his children are the crown).
  fam.side = [];
  for (let i = 0; i < chain.length - 1; i++) {
    const { kids, wives } = familyOf(chain[i], chain[i + 1].id);
    const items = [...wives, ...kids.map(flattenTag)];
    if (items.length) fam.side.push({ person: chain[i], index: i, items });
  }
  const top = familyOf(fam.top);
  if (top.wives.length) fam.side.push({ person: fam.top, index: chain.length - 1, items: top.wives });
  fam.items = top.kids;
}

/**
 * Is this family drawn as an illustrated tree on the home page? Only when its male line has a crown: a single line of
 * men would be a bare trunk, so such a family is named in the «عائلات أخرى» line instead (independent of the options).
 */
export const hasCrown = (fam) => !!fam?.crown;

/** A trunk ancestor's son can only be the trunk itself, so side shoots carry leaves only (not his family). */
function flattenTag(item) { return { kind: 'leaf', p: item.p, cat: item.cat, rel: item.rel }; }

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
export const canHideTree = (fam) => savedId(fam?.head?.id);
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
  const ids = [fam.head, ...(fam.chain || [])].map((p) => p && p.id).filter(Boolean);
  return [...new Set(ids)].filter((id) => hidden.trees.has(id));
}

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
    for (const p of [f.head, ...(f.chain || [])]) { const i = p && pos.get(p.id); if (i !== undefined && i < best) best = i; }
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
 * they follow the listed ones. `fams` = every family.
 * `prev` = the order saved so far (homeOrder(home)): its special items ("<kind>:<name>", e.g. the planned illustrated
 * «شجرة السادة آل البيت») are not in the panel, so they are carried over at the same place — after as many families as
 * stood before them — whatever the keeper does with the families (a move, «الترتيب الأصلي»).
 */
export function homeOrderFor(fams, ids, prev = []) {
  const byId = new Map(fams.map((f) => [f.head.id, f]));
  const listed = ids.map((id) => byId.get(id)).filter(Boolean);
  const out = listed.filter(canHideTree).map((f) => f.head.id);
  // Where each special item of `prev` stands: the number of (current, saved) families named before it.
  const famOf = new Map();
  for (const f of listed) if (canHideTree(f)) for (const p of [f.head, ...(f.chain || [])]) if (p && !famOf.has(p.id)) famOf.set(p.id, f);
  const seen = new Set();
  const specials = [];
  for (const x of Array.isArray(prev) ? prev : []) {
    if (isSpecialOrderItem(x)) { if (!specials.some((s) => s.x === x)) specials.push({ x, at: seen.size }); } else if (famOf.has(x)) seen.add(famOf.get(x));
  }
  const group = (list, crown) => list.filter((f) => hasCrown(f) === crown).map((f) => f.head.id).join(' ');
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
export function homeView(fams, bridges, home) {
  const hidden = homeHidden(home);
  const ordered = orderFamilies(fams, home);
  const isHidden = (f) => treeHiddenBy(f, hidden).length > 0;
  const famHidden = new Set(fams.filter(isHidden).map((f) => f.index));
  const trees = ordered.filter((f) => !famHidden.has(f.index));
  const drawn = new Set(trees.filter(hasCrown).map((f) => f.index));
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
export function bridgeParts(b, fams, l, person) {
  const a = bi(fams[b.from].family);
  const c = inSentence(bi(fams[b.to].family), l);
  const tpl = t('ht.bridge', { a, b: c, husband: '\u0001', wife: '\u0002' });
  return tpl.split(/([\u0001\u0002])/).filter((x) => x !== '').map((x) => (x === '\u0001' ? person(b.husband) : x === '\u0002' ? person(b.wife) : x));
}

// ---------------------------------------------------------------------------------------------------------
// Geometry

const DEG = Math.PI / 180;
const FAN = 118 * DEG; // half-angle of the crown fan around its centre (0 = straight up; >90° wraps down the sides)
const KX = 0.65; // the crown is a little narrower than it is tall (an ellipse): x = KX · r · sin θ
const RING_STEP = 44; // spacing between generations (tree units) when sizing the sectors
const LEAF_FS = 11;
const TAG_FS = 12.5;
const TRUNK_FS = 16;
const TRUNK_FS2 = 12.5;
const GAP = 5;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const r1 = (n) => Math.round(n * 10) / 10;

let measureCtx = null;
let fontFamily = '';
function fontStack() {
  if (!fontFamily) {
    try { fontFamily = getComputedStyle(document.documentElement).getPropertyValue('--font-names').trim(); } catch { fontFamily = ''; }
    fontFamily ||= 'serif';
  }
  return fontFamily;
}
function textWidth(text, size, weight = 700) {
  const font = `${weight} ${size}px ${fontStack()}`;
  try {
    measureCtx ||= document.createElement('canvas').getContext('2d');
    measureCtx.font = font;
    const w = measureCtx.measureText(text).width;
    if (w > 0) return w;
  } catch { /* no canvas */ }
  return String(text).length * size * 0.58;
}

/** Oriented box (centre, size, angle) with its corners/axes/bbox for SAT tests. */
function obb(cx, cy, w, hh, ang = 0) {
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  const hx = w / 2;
  const hy = hh / 2;
  const ex = Math.abs(hx * c) + Math.abs(hy * s);
  const ey = Math.abs(hx * s) + Math.abs(hy * c);
  const pts = [[cx - hx * c + hy * s, cy - hx * s - hy * c], [cx + hx * c + hy * s, cy + hx * s - hy * c], [cx + hx * c - hy * s, cy + hx * s + hy * c], [cx - hx * c - hy * s, cy - hx * s + hy * c]];
  return { pts, axes: [[c, s], [-s, c]], minX: cx - ex, maxX: cx + ex, minY: cy - ey, maxY: cy + ey, cx, cy, hx, hy };
}
/** The distance from a point to an oriented box (0 inside). */
function pointGap(p, b) {
  const dx = p[0] - b.cx;
  const dy = p[1] - b.cy;
  const u = Math.abs(dx * b.axes[0][0] + dy * b.axes[0][1]) - b.hx;
  const v = Math.abs(dx * b.axes[1][0] + dy * b.axes[1][1]) - b.hy;
  return Math.hypot(Math.max(0, u), Math.max(0, v));
}
function collide(a, b) {
  if (a.maxX <= b.minX || b.maxX <= a.minX || a.maxY <= b.minY || b.maxY <= a.minY) return false;
  for (let k = 0; k < 4; k++) {
    const ax = k < 2 ? a.axes[k] : b.axes[k - 2];
    let amin = Infinity; let amax = -Infinity; let bmin = Infinity; let bmax = -Infinity;
    for (const p of a.pts) { const d = p[0] * ax[0] + p[1] * ax[1]; if (d < amin) amin = d; if (d > amax) amax = d; }
    for (const p of b.pts) { const d = p[0] * ax[0] + p[1] * ax[1]; if (d < bmin) bmin = d; if (d > bmax) bmax = d; }
    if (amax <= bmin || bmax <= amin) return false;
  }
  return true;
}
class Grid {
  constructor(size = 48) { this.size = size; this.cells = new Map(); }
  add(b) {
    const s = this.size;
    for (let i = Math.floor(b.minX / s), i1 = Math.floor(b.maxX / s); i <= i1; i++) {
      for (let j = Math.floor(b.minY / s), j1 = Math.floor(b.maxY / s); j <= j1; j++) {
        const k = i * 65536 + j;
        let c = this.cells.get(k);
        if (!c) this.cells.set(k, (c = []));
        c.push(b);
      }
    }
  }
  /** Does the box meet one on the grid (skip(o): those that do not count)? */
  hits(b, skip = null) {
    const s = this.size;
    for (let i = Math.floor(b.minX / s), i1 = Math.floor(b.maxX / s); i <= i1; i++) {
      for (let j = Math.floor(b.minY / s), j1 = Math.floor(b.maxY / s); j <= j1; j++) {
        const c = this.cells.get(i * 65536 + j);
        if (c) for (const o of c) if ((!skip || !skip(o)) && collide(b, o)) return true;
      }
    }
    return false;
  }
}

/** Points (objects with x, y) on a spatial hash, to find the ones near a spot quickly. */
class PointGrid {
  constructor(size = 64) { this.size = size; this.cells = new Map(); }
  add(o) { const k = Math.floor(o.x / this.size) * 65536 + Math.floor(o.y / this.size); let c = this.cells.get(k); if (!c) this.cells.set(k, (c = [])); c.push(o); }
  /** Some point within R of (x, y) for which bad(point) is true? */
  any(x, y, R, bad) {
    const s = this.size;
    for (let i = Math.floor((x - R) / s); i <= Math.floor((x + R) / s); i++) {
      for (let j = Math.floor((y - R) / s); j <= Math.floor((y + R) / s); j++) {
        const c = this.cells.get(i * 65536 + j);
        if (c) for (const o of c) if (bad(o)) return true;
      }
    }
    return false;
  }
}
/** A lower bound of the distance between two boxes: how far apart their bounding boxes are. */
const boxSep = (a, b) => Math.max(0, a.minX - b.maxX, b.minX - a.maxX, a.minY - b.maxY, b.minY - a.maxY);
/** The distance between two oriented boxes (0 when they meet). */
function boxGap(a, b) {
  if (collide(a, b)) return 0;
  const toSeg = (p, q, r) => {
    const dx = r[0] - q[0];
    const dy = r[1] - q[1];
    const t = clamp(((p[0] - q[0]) * dx + (p[1] - q[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    return Math.hypot(p[0] - q[0] - t * dx, p[1] - q[1] - t * dy);
  };
  let best = Infinity;
  for (const [P, Q] of [[a.pts, b.pts], [b.pts, a.pts]]) {
    for (const p of P) for (let i = 0; i < 4; i++) best = Math.min(best, toSeg(p, Q[i], Q[(i + 1) % 4]));
  }
  return best;
}

/** Arc length per unit of angle on the crown's ellipse, per unit of radius. */
const arcScale = (th) => Math.hypot(KX * Math.cos(th), Math.sin(th));
/** Distance moved per unit of r on the crown's ellipse, at angle th. */
const radScale = (th) => Math.hypot(KX * Math.sin(th), Math.cos(th));

/** Along-arc / radial footprints of a leaf (axis tilted with the fan) at angle th. */
function leafFoot(L, H, th) {
  const a = Math.abs(th);
  const up = clamp(Math.PI / 2 - a, -14 * DEG, 30 * DEG); // axis elevation
  const tang = Math.abs(Math.cos(up) * Math.cos(a) - Math.sin(up) * Math.sin(a));
  return L * tang + H * Math.sqrt(1 - tang * tang);
}

/** Name-tag size by generation (gen 1 = the sons of the man at the top of the trunk): the elder generation is bigger. */
const TAG_GEN = [[14, 26], [13, 24], [12.5, 22], [12, 21]];
export function tagSize(d) {
  const [fs, h] = TAG_GEN[clamp((d || 1) - 1, 0, TAG_GEN.length - 1)];
  return { fs, h };
}
/** The colour of a generation (1…): a ramp of 6 hues — gold, teal, copper, periwinkle, lime, rose — cycled. */
export const genHue = (d) => ((Math.max(1, Math.floor(d) || 1) - 1) % 6) + 1;
/** The classes of a generation's tags, leaves and bands: "ht-gen-<d> ht-hue-<1…6>" (the trunk's side shoots: "ht-gen-0"). */
export const genClass = (d) => (d >= 1 ? `ht-gen-${d} ht-hue-${genHue(d)}` : 'ht-gen-0');

/**
 * Lay out one family tree. Coordinates: trunk top at (0,0), y down; ground at y = trunkH.
 * → { items: [placed items], bunches: [{depth, father, members, pts, bandR, knot}], wood: [paths], twigs: [paths],
 *     trunk, names, bbox }
 */
export function layoutFamily(fam, opts) {
  // The sectors of a man's sons can be drawn in three ways (see reSector below); the first is tried first, the others
  // only if some bunch found no spot where its wood keeps every rule — the first layout with no such bunch wins (the
  // fewest, else). A big tree (more than RETRY_MAX leaves and tags), or one whose search was long, keeps the first.
  let best = null;
  for (let v = 0; v < 3; v++) {
    const lay = layoutOnce(fam, opts, v);
    if (!best || lay.waived < best.lay.waived) {
      // (the items carry their places: those of the best layout are kept, to be put back if a later one is worse)
      best = { lay, v, places: lay.items.map((it) => ({ ...it })) };
    }
    if (!best.lay.waived || lay.items.length > RETRY_MAX || lay.tests > RETRY_WORK) break;
  }
  for (const [i, it] of best.lay.items.entries()) {
    for (const k of Object.keys(it)) if (!(k in best.places[i])) delete it[k];
    Object.assign(it, best.places[i]);
  }
  return best.lay;
}
const RETRY_MAX = 40;
const RETRY_WORK = 60000; // (a layout that has tested this many pieces of wood is not tried again: a retry would be slow)
function layoutOnce(fam, { rtl, lang: l }, variant) {
  const all = [];
  const sizeOne = (it) => {
    it.text = leafName(it.p, l);
    if (it.kind === 'tag') {
      const { fs, h } = tagSize(it.depth);
      it.fs = fs;
      it.w = textWidth(it.text, fs) + 22;
      it.h = h;
    } else {
      it.L = clamp(textWidth(it.text, LEAF_FS) + 26, 40, 104);
      it.H = clamp(9 + it.L * 0.17, 17, 25);
    }
  };
  // Generations: depth 1 = the sons (and daughters) of the man at the top of the trunk; a wife is her husband's.
  // (a family laid out again — the fonts arrived — starts afresh: nothing of the previous layout is read back)
  const STATE = ['th', 'slot', 'need', 'x', 'y', 'box', 'bunch', 'nearHusband', 'axis', 'ang', 'base', 'side', 'stemFrom', 'inDir', 'done', 'iv', 'seat', 'pip'];
  const fresh = (it) => { for (const k of STATE) delete it[k]; };
  const prep = (it, d) => {
    fresh(it);
    it.depth = d;
    sizeOne(it);
    all.push(it);
    for (const w of it.wives || []) { fresh(w); w.depth = d; w.weight = 1; w.spouseOf = it; sizeOne(w); all.push(w); }
    for (const c of it.children || []) prep(c, d + 1);
  };
  for (const it of fam.items) prep(it, 1);

  // Weights (for branch thickness): items in the subtree (wives included).
  const weigh = (it) => { it.weight = 1 + (it.wives || []).length + (it.children || []).reduce((s, c) => s + weigh(c), 0); return it.weight; };
  const total = fam.items.reduce((s, c) => s + weigh(c), 0) || 1;

  // Trunk names (the top of the trunk first): long ones wrap at a space. The trunk is sized by the tree and
  // widened, if needed, so the longest line stays readable; lines then shrink to fit.
  const wrap = (text, size) => {
    if (!text.includes(' ')) return [text];
    const words = text.split(' ');
    let best = null;
    for (let k = 1; k < words.length; k++) {
      const pair = [words.slice(0, k).join(' '), words.slice(k).join(' ')];
      const w = Math.max(...pair.map((x) => textWidth(x, size)));
      if (!best || w < best.w) best = { pair, w };
    }
    return best.pair;
  };
  // A compound name («محمد علي», «عبدالله العيدروس») stays on ONE line — two lines on the trunk would read as a son
  // and his father: the trunk widens for it (up to its limit) and the line shrinks before it ever wraps.
  const chainTop = fam.chain.slice().reverse();
  const MAX_TRUNK = 150;
  const maxRoom = MAX_TRUNK * 0.8 - 6;
  const minLine = Math.max(0, ...chainTop.map((p, i) => {
    const text = leafName(p, l);
    const one = textWidth(text, i === 0 ? 14.5 : 11);
    return one <= maxRoom ? one : Math.max(...wrap(text, 12.5).map((x) => textWidth(x, 12.5)));
  }));
  const trunkW = Math.round(clamp(Math.max(30 + Math.sqrt(total) * 4.6, (minLine + 6) / 0.8), 56, MAX_TRUNK));
  const room = trunkW * 0.8 - 6;
  const names = chainTop.map((p, i) => {
    const base = i === 0 ? TRUNK_FS : TRUNK_FS2;
    const text = leafName(p, l);
    const one = textWidth(text, base);
    const lines = one * 10 / base > room ? wrap(text, base) : [text]; // wrap only when even 10px would not fit
    const widest = Math.max(...lines.map((x) => textWidth(x, base)));
    const fs = widest > room ? Math.max(10, base * room / widest) : base;
    return { p, lines, fs };
  });

  // Angular sectors: every item gets a slice of the fan in proportion to the room it and its descendants need
  // (footprint ÷ radius, on rings one generation apart; the first ring's radius is the smallest that fits). A man's
  // own footprint includes his wives (they sit beside him). The sectors are only the room each family may use:
  // its bunches are placed inside them, so neighbouring families never mix.
  const minR1 = trunkW * 0.5 + 46;
  let R1 = minR1;
  const ring = (k) => R1 + (k - 1) * RING_STEP;
  const footAt = (it, th) => (it.kind === 'tag'
    ? it.w * Math.abs(Math.cos(th)) + it.h * Math.abs(Math.sin(th))
    : leafFoot(it.L, it.H, th));
  const needOf = (it, k) => {
    const r = ring(k);
    const th = it.th ?? 0;
    let own = footAt(it, th) + GAP;
    for (const w of it.wives || []) own += footAt(w, th) + GAP;
    own /= r * arcScale(th);
    let sum = 0;
    for (const c of it.children || []) sum += needOf(c, k + 1);
    it.need = Math.max(own, sum);
    return it.need;
  };
  const assign = (items, a0, a1) => {
    const need = items.reduce((s, c) => s + c.need, 0) || 1;
    const extra = Math.max(0, (a1 - a0) - need);
    let pos = rtl ? a1 : a0; // the first-born is on the right in Arabic
    for (const c of items) {
      const span = c.need + extra * (c.need / need);
      const lo = rtl ? pos - span : pos;
      const hi = rtl ? pos : pos + span;
      c.slot = [lo, hi];
      c.th = (lo + hi) / 2;
      pos = rtl ? lo : hi;
      if (c.children) assign(c.children, lo, hi);
    }
  };
  if (fam.items.length) {
    const target = 2 * FAN * 0.92;
    const totalNeed = () => fam.items.reduce((s, c) => s + needOf(c, 1), 0);
    for (let pass = 0; pass < 3; pass++) {
      R1 = minR1;
      if (totalNeed() > target) {
        let lo = minR1;
        let hi = minR1 * 2;
        while (hi < 20000) { R1 = hi; if (totalNeed() <= target) break; lo = hi; hi *= 2; }
        for (let i = 0; i < 22; i++) { R1 = (lo + hi) / 2; if (totalNeed() <= target) hi = R1; else lo = R1; }
        R1 = hi;
      }
      totalNeed();
      assign(fam.items, -FAN, FAN);
    }
  }

  // The crown is sized by the area of its foliage and centred a little above the fork, so it sits on the
  // trunk like a ball.
  const area = all.reduce((s, it) => s + (it.kind === 'tag' ? (it.w + 8) * (it.h + 8) : (it.L + 4) * (it.H + 6)), 0);
  const crownR = Math.sqrt(area / 0.62 / FAN) + minR1 * 0.5;
  const lift = fam.items.length ? clamp(crownR * 0.22, 20, 700) : 0;
  const O = [0, -lift];
  const at = (r, th) => [KX * r * Math.sin(th), -lift - r * Math.cos(th)];
  const polar = (x, y) => [Math.hypot((x - O[0]) / KX, y - O[1]), Math.atan2((x - O[0]) / KX, -(y - O[1]))];
  const nameRows = names.reduce((s, n) => s + n.lines.length, 0);
  const trunkH = Math.round(clamp(Math.max(38 + nameRows * 20 + 34, crownR * 0.4), 90, 220));

  // Bunches, generation by generation: all the children a father has on the tree (and the wives of each, right
  // beside him) are placed side by side in birth order on an arc around the crown centre — one row, or two
  // staggered rows for a large family — centred as near his direction as his sector allows, further out than
  // him. The whole bunch settles at the nearest free spot (oriented boxes on a spatial grid), and a soft band
  // behind it is reserved too, so no other family's leaf or tag ever sits inside or between a set of brothers.
  const grid = new Grid(48);
  grid.add(Object.assign(obb(0, trunkH / 2 - 6, trunkW + 8, trunkH + 12), { trunk: true }));
  const sgn = rtl ? -1 : 1; // along the arc in birth order: θ decreasing in Arabic (the first-born on the right)
  const GAP_B = 2.5;
  const GAP_W = 1.5; // between a man and his wife (their boxes include a margin: the shapes stay apart)
  const BUNCH_AIR = 4;
  const BAND_CLEAR = 8; // rim to rim, between the bands of two different fathers
  const PIP = 2.7 + 0.6; // a leaf's pip (radius 2.7, see treeSvg) and a little air
  const ROW_PASS = 8; // (two rows: the room left between two leaves of a row for a twig of the other row)
  const isWifeOf = (m, man) => !!m.spouseOf && m.spouseOf === man;
  /** Orientation and footprints (along the arc / radial) of a member at angle th of a bunch centred at thc. */
  const orient = (m, th, thc) => {
    const sc = arcScale(th);
    const t = [KX * Math.cos(th) / sc, Math.sin(th) / sc]; // along the arc (θ increasing)
    const u = [Math.sin(th) / sc, -KX * Math.cos(th) / sc]; // outwards
    if (m.kind === 'tag') {
      const bw = m.w + 6;
      const bh = m.h + 6;
      return { axis: null, ang: 0, tang: bw * Math.abs(t[0]) + bh * Math.abs(t[1]), rad: bw * Math.abs(u[0]) + bh * Math.abs(u[1]) };
    }
    // A leaf points away from the crown (left / right, tilted up ≤30°, down ≤14°); near the top of the crown, away
    // from the middle of its bunch, so a bunch opens like a fan.
    const side = Math.abs(th) > 0.7 ? Math.sign(th) : (Math.sign(th - thc) || Math.sign(th) || (rtl ? 1 : -1));
    const elev = clamp(Math.PI / 2 - Math.abs(th), -14 * DEG, 30 * DEG);
    const axis = [side * Math.cos(elev), -Math.sin(elev)];
    const nrm = [-axis[1], axis[0]];
    const bw = m.L * 0.94 + 3;
    const bh = m.H * 0.86 + 3;
    const dot = (a, b) => Math.abs(a[0] * b[0] + a[1] * b[1]);
    return { axis, ang: Math.atan2(axis[1], axis[0]), tang: bw * dot(axis, t) + bh * dot(nrm, t), rad: bw * dot(axis, u) + bh * dot(nrm, u) };
  };
  /** The pip of a leaf (the dot in its generation's colour where its twig meets it; see treeSvg) as a box, its margin included. */
  const pipBox = (x, y, axis, L) => obb(x - axis[0] * (L / 2 - 1.2), y - axis[1] * (L / 2 - 1.2), PIP * 2, PIP * 2);
  /** The members of a bunch on the arc of radius r centred at thc (rows: 1 or 2) → {ok (no two overlap), spots, span…}. */
  const pack = (members, r, thc, rows, gap, warm = null) => {
    const n = members.length;
    const wived = rows === 2 && members.some((m) => m.spouseOf);
    // Two rows: the men who have children of their own (name tags) in the outer row — their branches then grow out
    // freely, over none of their brothers — the leaves in turn in the inner and the outer row (a man and his wives
    // stay in one row); in each row the leaves keep room between them for the twigs of the other row.
    const row = [];
    let alt = 0;
    for (const m of members) {
      if (rows === 1 || m.spouseOf) row.push(0);
      else if (m.kind === 'tag') row.push(1);
      else { row.push(alt); alt = 1 - alt; }
    }
    members.forEach((m, i) => { if (m.spouseOf) row[i] = row[members.indexOf(m.spouseOf)]; });
    // warm = a nearby packing of the same bunch (the previous candidate of the scan): one pass is then enough
    const warmOk = warm && warm.rows === rows && warm.gap === gap && Math.abs(warm.r - r) < 10 && Math.abs(warm.thc - thc) < 0.08;
    let ths = warmOk ? warm.offs.map((d) => thc + d * warm.r / r) : members.map(() => thc);
    let o = null;
    let pos = null;
    let rowGap = 0;
    let span = 0;
    // extra room before a member whose box still met its neighbour's (the ellipse is not a straight line): added and
    // the bunch packed again, at most twice
    const extra = new Array(n).fill(0);
    let spots;
    let ok = true;
    for (let fix = 0, first = warmOk ? 2 : 0; fix < 3; fix++, first = 2) {
    for (let pass = first; pass < 3; pass++) {
      o = members.map((m, i) => orient(m, ths[i], thc));
      rowGap = 0;
      // (in units of r: a step in r moves a point by radScale(θ) on the ellipse)
      // (with wives in the bunch, the rows keep further apart: a wife stays clearly nearer her husband than the
      // man of the next family in the other row)
      if (rows === 2) for (let i = 1; i < n; i++) if (row[i] !== row[i - 1]) rowGap = Math.max(rowGap, ((o[i].rad + o[i - 1].rad) / 2 + (wived ? 12 : 2)) / radScale(ths[i]));
      pos = [0];
      const last = [-1, -1]; // the last member placed in each row
      last[row[0]] = 0;
      // A man and his wives are one unit (his wives on one side of him): she sits close beside him, and the man of the
      // next unit keeps clearly further from her than her husband is — by the gap between their shapes and by their
      // centres.
      const gW = GAP_W + (gap - GAP_B) / 2;
      const unitOf = (k) => members[k].spouseOf || members[k];
      /** How far a member is from the man of its unit along the arc (centre to centre, and between their shapes). */
      const toHead = (k) => {
        const hd = members.indexOf(unitOf(k));
        let d = 0;
        for (let x = Math.min(k, hd); x < Math.max(k, hd); x++) d += (o[x].tang + o[x + 1].tang) / 2 + gW;
        return { dH: d, gH: d - (o[k].tang + o[hd].tang) / 2, wife: hd !== k };
      };
      const unitGap = (k, i) => { // k: the last member of a unit, i: the first of the next
        let g = gap;
        for (const x of [k, i]) {
          const t = toHead(x);
          if (t.wife) g = Math.max(g, t.gH * 2 + 8, t.dH - (o[k].tang + o[i].tang) / 2 + 10);
        }
        return g;
      };
      for (let i = 1; i < n; i++) {
        const inUnit = unitOf(i) === unitOf(i - 1);
        const g = inUnit ? gW : unitGap(i - 1, i);
        const one = (o[i - 1].tang + o[i].tang) / 2 + g + extra[i];
        // the next family in the other row is staggered
        let p = pos[i - 1] + (row[i] === row[i - 1] ? one : one * 0.45);
        const j = last[row[i]];
        if (j >= 0 && j !== i - 1) p = Math.max(p, pos[j] + (o[j].tang + o[i].tang) / 2 + unitGap(j, i) + ROW_PASS);
        pos.push(p);
        last[row[i]] = i;
      }
      // arc length → angle on the ellipse, outwards from the middle of the bunch (at thc), the ellipse's scale taken
      // at the previous pass's angles (three passes converge)
      const start = -o[0].tang / 2;
      const end = pos[n - 1] + o[n - 1].tang / 2;
      const mid = (start + end) / 2;
      const sc = ths.map(arcScale);
      const next = new Array(n);
      let k = 0;
      while (k < n - 1 && pos[k + 1] <= mid) k++; // members k, k+1 straddle the middle
      const scMid = arcScale(thc);
      const toMid = (i) => (pos[i] - mid) / (r * (sc[i] + scMid) / 2);
      next[k] = thc + sgn * toMid(k);
      if (k + 1 < n) next[k + 1] = thc + sgn * toMid(k + 1);
      for (let i = k - 1; i >= 0; i--) next[i] = next[i + 1] - sgn * (pos[i + 1] - pos[i]) / (r * (sc[i] + sc[i + 1]) / 2);
      for (let i = k + 2; i < n; i++) next[i] = next[i - 1] + sgn * (pos[i] - pos[i - 1]) / (r * (sc[i] + sc[i - 1]) / 2);
      span = (end - start) / (r * (sc[0] + sc[n - 1] + 2 * scMid) / 4);
      ths = next;
    }
    o = members.map((m, i) => orient(m, ths[i], thc));
    spots = members.map((m, i) => {
      const rr = r + (row[i] ? rowGap : 0);
      const [x, y] = at(rr, ths[i]);
      const q = o[i];
      const box = m.kind === 'tag' ? obb(x, y, m.w + 6, m.h + 6) : obb(x, y, m.L * 0.94 + 3, m.H * 0.86 + 3, q.ang);
      return { m, x, y, r: rr, th: ths[i], box, pip: m.kind === 'tag' ? null : pipBox(x, y, q.axis, m.L), axis: q.axis, ang: q.ang, tang: q.tang, rad: q.rad };
    });
    ok = true;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j <= Math.min(n - 1, i + 4); j++) if (collide(spots[i].box, spots[j].box)) { ok = false; extra[j] += 3; break; }
    }
    if (ok) break;
    }
    const radIn = Math.max(...spots.filter((q, i) => !row[i] || !row.includes(0)).map((q) => q.rad / 2));
    const radAll = Math.max(...spots.map((q) => q.rad / 2));
    return { ok, spots, span, rows, rowGap, rowLen: rowGap * radScale(thc), radIn, radAll, r, thc, gap, extra, offs: ths.map((a) => a - thc) };
  };
  /**
   * The band behind a packed bunch: a soft curved band along the arc of the bunch, from its first member to its
   * last (round ends: one member → a round patch).
   * → { pts: the band's centre line, bandR: its half-width, boxes: the band as oriented boxes, reserved on the grid }
   */
  const bandOf = (pk, members) => {
    // Half-width: a little more than the thickest member's own thickness (a pill's height, a leaf's breadth), plus
    // half the distance between the rows; the band runs across the members' middles like the tie of a bouquet.
    let th = 0;
    pk.spots.forEach((q, i) => { th = Math.max(th, members[i].kind === 'tag' ? members[i].h : members[i].H); });
    const bandR = th / 2 + 5 + (pk.rows === 2 ? pk.rowLen / 2 : 0);
    const rc = pk.r + (pk.rows === 2 ? pk.rowGap / 2 : 0);
    const q0 = pk.spots[0];
    const qn = pk.spots[pk.spots.length - 1];
    const a0 = q0.th - sgn * Math.max(0, q0.tang / 2 - bandR * 0.8) / (rc * arcScale(q0.th));
    const a1 = qn.th + sgn * Math.max(0, qn.tang / 2 - bandR * 0.8) / (rc * arcScale(qn.th));
    const steps = Math.max(1, Math.ceil(Math.abs(a1 - a0) / 0.1));
    const pts = [];
    for (let i = 0; i <= steps; i++) pts.push(at(rc, a0 + (a1 - a0) * i / steps));
    const boxes = [];
    const clear = [];
    const wide = []; // the band as drawn (its rim included): no other father's wood may pass over it
    const k = 0.84; // the reserved band is a little slimmer than the drawn one (its soft edge may touch a neighbour)
    const R2 = bandR + 1.6 + BAND_CLEAR / 2; // against the other bands: the rims keep BAND_CLEAR apart
    const seg = pts.length > 1 ? pts.slice(1).map((b, i) => [pts[i], b]) : [[pts[0], pts[0]]];
    for (const [a, b] of seg) {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      if (pts.length > 1) boxes.push(obb((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, len + bandR * 2 * k, bandR * 2 * k, ang));
      clear.push(obb((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, len + R2 * 2, R2 * 2, ang));
      wide.push(obb((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, len + (bandR + 1) * 2, (bandR + 1) * 2, ang));
    }
    return { pts, bandR, boxes, clear, wide };
  };
  // Wood, tested while the bunches are placed and drawn afterwards (the very same curves): from each father ONE branch
  // to a knot at the near side of his bunch, then a limb (a son with a family of his own) or a twig (a leaf) from the
  // knot — from the fork, for the sons of the man at the top of the trunk — to each child; a wife's short stalk comes
  // from her husband. Thickness follows the weight of the subtree.
  const wMax = trunkW * 0.46;
  const wMin = 2.2;
  const widthOf = (weight) => wMin + (wMax - wMin) * Math.sqrt((weight || 1) / total);
  const unit = (a, b) => { const dx = b[0] - a[0]; const dy = b[1] - a[1]; const d = Math.hypot(dx, dy) || 1; return [dx / d, dy / d]; };
  const along = (p, d, k) => [p[0] + d[0] * k, p[1] + d[1] * k];
  /** Where a member's wood ends: a tag's centre, a leaf's stem. */
  const endOf = (m, q) => (m.kind === 'tag' ? [q.x, q.y] : [q.x - q.axis[0] * m.L / 2, q.y - q.axis[1] * m.L / 2]);
  /** Straight out from the crown centre, at a point (the direction in which r grows on the crown's ellipse). */
  const outOf = (p) => { const th = polar(p[0], p[1])[1]; return unit([0, 0], [KX * Math.sin(th), -Math.cos(th)]); };
  /** The branch from a father to the knot of his bunch: it leaves him in the direction his own limb arrived in (bend
   * 0) or, if that way is taken, straight out from the crown centre (1), straight towards the knot (2), or turned well
   * to one side or the other of it (3, 4: round his own wives beside him). */
  /**
   * The direction in which a bunch opens from its knot K: the middle of the fan of its twigs (towards where each aims,
   * see aimOf). The father's branch arrives at the knot in that direction, and every twig leaves it within TWIG_FAN of it.
   */
  const fanOf = (K, spots) => {
    const dirs = spots.filter((q) => !q.m.spouseOf).map((q) => unit(K, aimOf(q.m, q, K)[1]));
    const mean = unit([0, 0], dirs.reduce((a, d) => [a[0] + d[0], a[1] + d[1]], [0, 0]));
    if (!Number.isFinite(mean[0]) || (!mean[0] && !mean[1])) return outOf(K);
    let lo = 0;
    let hi = 0;
    for (const d of dirs) { const a = Math.atan2(mean[0] * d[1] - mean[1] * d[0], mean[0] * d[0] + mean[1] * d[1]); lo = Math.min(lo, a); hi = Math.max(hi, a); }
    const a = (lo + hi) / 2;
    return [mean[0] * Math.cos(a) - mean[1] * Math.sin(a), mean[0] * Math.sin(a) + mean[1] * Math.cos(a)];
  };
  /** The width of a limb from a knot to a son with a family of his own (slimmer than the branch it leaves). */
  const limbWidth = (weight, m) => Math.min(widthOf(weight) * 0.85, widthOf(m.weight) * 0.9);
  /** The width of a father's branch where it reaches his knot. */
  const endWidth = (father, weight) => Math.min(widthOf(father.weight), widthOf(weight) * 1.05);
  const branchOf = (father, K, weight, bend, dK) => {
    const S = [father.x, father.y];
    const ch = unit(S, K);
    let dS = bend < 3 ? [father.inDir || outOf(S), outOf(S), ch][bend] : turnTo(ch, [-ch[1] * (bend === 3 ? 1 : -1), ch[0] * (bend === 3 ? 1 : -1)], 75 * DEG);
    // (never leaving him away from the knot: the tapered outline would fold back on itself)
    const lean = dS[0] * ch[0] + dS[1] * ch[1];
    if (lean < 0.4) dS = unit([0, 0], [dS[0] + ch[0] * (0.4 - lean) * 2.5, dS[1] + ch[1] * (0.4 - lean) * 2.5]);
    const dist = Math.hypot(K[0] - S[0], K[1] - S[1]);
    return { c: [S, along(S, dS, dist * 0.4), along(K, dK, -dist * 0.35), K], w0: widthOf(father.weight) * 0.9, w1: endWidth(father, weight), kind: 'branch', from: father, to: null, depth: father.depth + 0.5, fan: dK };
  };
  /** Turn the unit direction d towards t by at most maxA (radians). */
  const turnTo = (d, t, maxA) => {
    const a = clamp(Math.atan2(d[0] * t[1] - d[1] * t[0], d[0] * t[0] + d[1] * t[1]), -maxA, maxA);
    return [d[0] * Math.cos(a) - d[1] * Math.sin(a), d[0] * Math.sin(a) + d[1] * Math.cos(a)];
  };
  const angleOf = (a, b) => Math.acos(clamp(a[0] * b[0] + a[1] * b[1], -1, 1));
  // Twigs leave a knot within FAN of the way the branch arrives there — two twigs leaving it in opposite directions
  // would read as one line passing through it.
  const TWIG_FAN = 70 * DEG;
  /**
   * Where a twig from a knot aims: a point just inside the member (straight in from it, towards the crown centre), from
   * which it rises into him — a tag's centre, a leaf's stem: so it runs along the near side of the bunch, under none of
   * the brothers. → [E (its end), P2 (that point)]
   */
  const AIMS = [0, 35 * DEG, -35 * DEG, 65 * DEG, -65 * DEG]; // (straight in first; then slanting, if a brother is in the way)
  const aimOf = (m, q, S, v = 0, reach = 10) => {
    const E = endOf(m, q);
    const dist = Math.hypot(E[0] - S[0], E[1] - S[1]);
    const o = outOf(E);
    const a = AIMS[v];
    const d = [o[0] * Math.cos(a) - o[1] * Math.sin(a), o[0] * Math.sin(a) + o[1] * Math.cos(a)];
    return [E, along(E, d, -Math.min(dist * 0.4, m.kind === 'tag' ? m.h / 2 + 8 : reach)), d];
  };
  /**
   * The wood of a bunch (spots[i] = {x, y, axis} of members[i]; K = its knot) as Bézier pieces:
   * {c: [p0, p1, p2, p3], w0, w1, kind: branch | limb | twig | stalk, from, to, depth}.
   * fit (a test of one piece): each twig, limb and stalk takes the first way in (AIMS) that passes it → null if one
   * finds none.
   */
  const woodOf = (father, K, members, spots, weight, bend = 0, fit = null) => {
    const out = [];
    const at2 = new Map(members.map((m, i) => [m, spots[i]]));
    const dK = father ? fanOf(K, spots.filter((q) => members.includes(q.m))) : null;
    if (father) out.push(branchOf(father, K, weight, bend, dK));
    /** The first of the ways in (v) whose piece passes the test. */
    const pick = (make, n) => {
      for (let v = 0; v < (fit ? n : 1); v++) { const pc = make(v); if (!fit || fit(pc)) return pc; }
      return null;
    };
    for (const m of members) {
      if (m.spouseOf) continue;
      const q = at2.get(m);
      let E = endOf(m, q);
      const S = father ? K : [clamp(q.x / Math.max(crownR, 1), -1, 1) * trunkW * 0.18, 24];
      const dist = Math.hypot(E[0] - S[0], E[1] - S[1]);
      const piece = (v) => {
        let P1;
        let P2;
        if (father) {
          // (from the knot, within the fan, towards a point just inside the child; then up into him — so a twig runs
          // along the near side of the bunch, under none of the brothers, and every twig reads as leaving the knot)
          let d;
          [, P2, d] = aimOf(m, q, K, v);
          // (a limb ends just inside its son's pill, where it enters it)
          if (m.kind === 'tag') E = along(endOf(m, q), d, -(m.h / 2 - 3));
          const toP2 = Math.hypot(P2[0] - K[0], P2[1] - K[1]);
          P1 = along(K, turnTo(dK, unit(K, P2), TWIG_FAN), Math.min(toP2 * 0.35, 16));
        } else {
          // (up the middle, then out along the child's own direction from the crown centre — so the sons of the top
          // man grow apart like the ribs of a fan, each in his own sector, and none crosses another)
          // (or, if a brother or a sister is in the way, turning out sooner or later)
          const [rE, thE] = polar(E[0], E[1]);
          P1 = [S[0] * 0.3, -lift * [0.85, 0.85, 0.85, 0.5][v]];
          P2 = at(Math.min(rE * [0.5, 0.3, 0.7, 0.5][v], minR1 * [0.6, 0.4, 0.9, 0.6][v]), thE);
        }
        if (m.kind === 'tag') {
          const w = widthOf(m.weight);
          return { c: [S, P1, P2, E], w0: father ? limbWidth(weight, m) : Math.max(w * 1.15, trunkW * 0.3), w1: w * (father ? 0.7 : 0.8), kind: 'limb', from: father, to: m, depth: m.depth, dE: unit(P2, E) };
        }
        return { c: [S, P1, P2, E], w0: father ? clamp(widthOf(weight) * 0.45, 1.8, 4.5) : clamp(wMax * 0.3, 2.4, 6), w1: 1.1, kind: 'twig', from: father, to: m, depth: m.depth };
      };
      const pc = pick(piece, father ? AIMS.length : 4);
      if (!pc) return null;
      out.push(pc);
      for (const w of m.wives || []) {
        // (from her husband — out of his pill on her side, or from his stem — to just inside her stem, then into it)
        const S2 = endOf(m, q);
        const qw = at2.get(w);
        const E2 = endOf(w, qw);
        const d2 = Math.hypot(E2[0] - S2[0], E2[1] - S2[1]);
        // (out of his pill towards her, or — past another wife beside him — out of the end of his pill on her side)
        const stalk = (v) => {
          const P2 = aimOf(w, qw, S2, v % AIMS.length, v < AIMS.length ? 10 : 16)[1];
          const to = unit(S2, P2);
          let P1;
          if (m.kind !== 'tag') {
            // (from his stem: towards her, or first further in — inside the stems of his other wives)
            P1 = v < AIMS.length ? along(S2, unit([0, 0], [to[0] - q.axis[0], to[1] - q.axis[1]]), Math.min(d2 * 0.35, 8))
              : along(S2, outOf(S2), v < AIMS.length * 2 ? -12 : -20);
          } else if (v < AIMS.length) P1 = along(S2, to, Math.min(d2 * 0.4, m.w / 2));
          else if (v < AIMS.length * 2) P1 = along(S2, outOf(S2), -Math.max(m.h / 2 + 8, ...m.wives.map((x) => x.L / 2 + 18))); // (out of his inner side, inside his wives' stems)
          else P1 = [S2[0] + Math.sign(E2[0] - S2[0]) * (m.w / 2 - m.h / 4), S2[1]];
          return { c: [S2, P1, P2, E2], w0: 2.4, w1: 1.1, kind: 'stalk', from: m, to: w, depth: w.depth };
        };
        const st = pick(stalk, AIMS.length * 3);
        if (!st) return null;
        out.push(st);
      }
    }
    return out;
  };
  const bez = (c, t) => {
    const u = 1 - t;
    return [0, 1].map((k) => u * u * u * c[0][k] + 3 * u * u * t * c[1][k] + 3 * u * t * t * c[2][k] + t * t * t * c[3][k]);
  };
  const CORRIDOR = 1.2; // the clear margin kept on each side of a piece of wood
  /** A piece of wood as a chain of thin oriented boxes along its centre line (its width plus a margin). */
  const corridorN = (pc) => {
    const [a, b, c, d] = pc.c;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) + Math.hypot(c[0] - b[0], c[1] - b[1]) + Math.hypot(d[0] - c[0], d[1] - c[1]);
    return clamp(Math.ceil(len / 9), 3, 20);
  };
  /** The i-th of the n boxes of a piece's corridor (p: where the previous one ended). */
  const corridorBox = (pc, p, i, n) => {
    const q = bez(pc.c, i / n);
    const hw = (pc.w0 + (pc.w1 - pc.w0) * (i - 0.5) / n) / 2;
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const box = obb((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, l + 2 * hw, 2 * (hw + CORRIDOR), Math.atan2(q[1] - p[1], q[0] - p[0]));
    box.hw = hw;
    box.q = q;
    return box;
  };
  /** A piece of wood as a chain of thin oriented boxes along its centre line (its width plus a margin). */
  const corridorOf = (pc) => {
    const n = corridorN(pc);
    const out = [];
    let p = pc.c[0];
    for (let i = 1; i <= n; i++) { const box = corridorBox(pc, p, i, n); out.push(box); p = box.q; }
    return out;
  };
  const inTrunk = (b) => b.cy > 2 && Math.abs(b.cx) < trunkW * 0.55; // (the wood of the fork grows out of the trunk)
  /** Is the point p (with a half-width hw) right at the item it shares with another piece (where both are joined)? */
  const atItem = (p, hw, it) => !!it?.box && pointGap(p, it.box) < hw + (it.kind === 'tag' ? 2 : 4);
  /**
   * The knot of a packed bunch: in the middle, inside its inner row by 8 units and the half-width of its thickest limb
   * (the limbs run along there, under the brothers) — pk.radIn is a distance, not a step in r.
   */
  const knotOf = (pk, r, th, members, weight, father, fits = null) => {
    let limb = 0;
    for (const m of members) if (m.kind === 'tag') limb = Math.max(limb, limbWidth(weight, m) / 2);
    // (the branch ends there in a round knot as wide as itself: the leaves' pips keep clear of it)
    let D = pk.radIn + 8 + Math.max(limb, father ? endWidth(father, weight) / 2 : 0);
    let K = at(r - D / radScale(th), th);
    if (!father) return K;
    // Deeper, while some child lies too far to the side to be reached within the fan of twigs (a wide bunch) or the
    // knot and its wood do not fit (fits(K) → the wood, or null), as long as it stays well beyond the father:
    // → {K, wood} (wood: null without fits), or null (none such).
    const rF = polar(father.x, father.y)[0];
    let fanned = null;
    let tries = 0;
    for (let i = 0; i < 24 && tries < (BIG ? 2 : 10); i++, D += 5, K = at(r - D / radScale(th), th)) {
      if (polar(K[0], K[1])[0] < rF + 12) break;
      const dK = fanOf(K, pk.spots);
      let worst = 0;
      pk.spots.forEach((q) => { if (!q.m.spouseOf) worst = Math.max(worst, angleOf(dK, unit(K, aimOf(q.m, q, K)[1]))); });
      if (worst > TWIG_FAN + 5 * DEG) continue;
      if (!fits) return { K, wood: null };
      fanned ||= K;
      tries++;
      const wood = fits(K);
      if (wood) return { K, wood };
    }
    return fits ? null : { K: fanned || at(r - (pk.radIn + 8) / radScale(th), th), wood: null };
  };
  const woodGrid = new Grid(48); // the wood placed so far (corridors), each box knowing its bunch and its end items
  const bandWide = new Grid(48); // the bands as drawn
  const pipGrid = new Grid(48); // the leaves' pips placed so far
  let looseSibs = false; // (a bunch that found no spot keeping every rule: the leaves of its own brothers and sisters are not tested)
  let looseRoom = false; // (… and it may leave its room)
  /**
   * Is the wood of a candidate free? No piece passes over (or under) any item but the two it joins — another
   * father's, a brother's or a sister's, a co-wife, a wife beside the man it leaves — nor over a leaf's pip, nor over
   * another father's band, nor crosses the wood of another father; a branch may leave its father's tag across his own
   * bunch's band right beside him. `own` is the bunch's index (`wOwn`: whose wood it is on the wood grid — each trunk
   * man's shoots are his own); members/spots: the candidate's own items.
   */
  const woodFits = (pieces, own, members, spots, wOwn = own) => {
    // (the candidate's own members, and the brothers placed before — the sons of the top man are placed one by one)
    // (once per candidate: its pieces are tested one by one)
    let all = spots.mates;
    if (!all) {
      all = members.map((m, i) => [m, spots[i].box, spots[i].pip]);
      for (const m of seated[own] || []) all.push([m, m.box, m.pip]);
      spots.mates = all;
    }
    for (const pc of pieces) {
      // (only the members near the piece can meet it: those near the hull of its control points)
      let x0 = Infinity; let x1 = -Infinity; let y0 = Infinity; let y1 = -Infinity;
      for (const c of pc.c) { x0 = Math.min(x0, c[0]); x1 = Math.max(x1, c[0]); y0 = Math.min(y0, c[1]); y1 = Math.max(y1, c[1]); }
      const reach = Math.max(pc.w0, pc.w1) / 2 + CORRIDOR + 8;
      const sibs = all.filter(([m, box]) => m !== pc.from && m !== pc.to && box.maxX + reach > x0 && box.minX - reach < x1 && box.maxY + reach > y0 && box.minY - reach < y1);
      const F = pc.kind === 'branch' ? pc.from : null;
      const fB = F && F.bunch !== undefined ? bunches[F.bunch] : null;
      const fBox = fB ? obb(F.x, F.y, F.w, F.h) : null;
      const from = pc.from;
      const to = pc.to;
      const end = (o) => !!o.who && (o.who === from || o.who === to);
      const skipGrid = (o) => o.trunk || o.band !== undefined || end(o) || (own >= 0 && o.who?.seat === own);
      let p = null;
      let hw = 0;
      const skipBand = (o) => o.band === own || (fB && o.band === F.bunch && pointGap(p, fBox) < fB.bandR + 6 + hw);
      const skipWood = (o) => o.own === wOwn || (o.stubOf && (o.stubOf.done || o.stubOf === from))
        || (from && o.ends.includes(from) && (atItem(p, hw, from) || atItem([o.cx, o.cy], o.hw, from)))
        || (to && o.ends.includes(to) && (atItem(p, hw, to) || atItem([o.cx, o.cy], o.hw, to)));
      const pill = from?.kind === 'tag' ? obb(from.x, from.y, from.w - 2, from.h - 2) : null;
      // (the corridor box by box, each tested as it is made: most pieces that fail, fail early)
      const n = corridorN(pc);
      let q0 = pc.c[0];
      for (let i = 1; i <= n; i++) {
        const s = corridorBox(pc, q0, i, n);
        q0 = s.q;
        if (inTrunk(s)) continue;
        p = [s.cx, s.cy];
        if (pill && s.pts.every((c) => pointGap(c, pill) === 0)) continue; // (under his own pill: hidden)
        hw = s.hw - s.hx;
        if (grid.hits(s, skipGrid) || bandWide.hits(s, skipBand) || pipGrid.hits(s, end)) return false;
        hw = s.hw;
        if (woodGrid.hits(s, skipWood)) return false;
        for (const [m, box, pip] of sibs) {
          if (looseSibs && m.kind === 'leaf' && !m.spouseOf) continue;
          if (collide(s, box) || (pip && collide(s, pip))) return false;
        }
      }
    }
    return true;
  };
  /** Is a knot clear of every item and pip (its own bunch's included)? Its round end stays off them. */
  const knotFits = (K, father, weight, spots) => {
    const e = endWidth(father, weight) / 2;
    const near = obb(K[0], K[1], (e + 2) * 2, (e + 2) * 2);
    const pipNear = obb(K[0], K[1], (e + 4) * 2, (e + 4) * 2);
    if (grid.hits(near, (o) => !o.who) || bandWide.hits(near) || pipGrid.hits(pipNear)) return false;
    return spots.every((q) => !collide(near, q.box) && !(q.pip && collide(pipNear, q.pip)));
  };
  /** Reserve the wood of a placed bunch. */
  const keepWood = (pieces, own, wOwn = own) => {
    for (const pc of pieces) {
      pc.bunch = own;
      const ends = [pc.from, pc.to].filter(Boolean);
      for (const s of corridorOf(pc)) { s.own = wOwn; s.ends = ends; woodGrid.add(s); }
      if (pc.kind === 'limb') pc.to.inDir = pc.dE;
      woodPieces.push(pc);
    }
  };
  const woodPieces = [];
  const seated = {}; // own → the members placed so far
  /**
   * Do the packed members fit among what is already placed? They are tested with a margin — a bunch keeps a little
   * air around it — and the father's children keep further from his wives than the wives are from him.
   */
  const membersFit = (pk, strict = true, father = null) => {
    for (const q of pk.spots) {
      if (q.y > -8 && Math.abs(q.x) < trunkW) return false; // keep clear of the trunk top
      const m = q.m;
      const far = m.kind === 'tag' ? obb(q.x, q.y, m.w + 6 + BUNCH_AIR, m.h + 6 + BUNCH_AIR) : obb(q.x, q.y, m.L * 0.94 + 3 + BUNCH_AIR, m.H * 0.86 + 3 + BUNCH_AIR, q.ang);
      if (grid.hits(far)) return false;
      if (woodGrid.hits(q.box, (o) => o.stubOf && (o.stubOf.done || o.stubOf === father))) return false; // (no wood of another father passes under it, nor in front of a father still to be followed by his children)
    }
    // A wife's nearest man is her husband — by the gap between their shapes and by their centres — so that nobody
    // reads her as the wife of a brother-in-law, of a son or of a neighbour (and no child is nearer to her than he is).
    if (!strict) return true;
    for (const q of pk.spots) {
      if (q.m.spouseOf) {
        const h = pk.spots.find((x) => x.m === q.m.spouseOf);
        const near = nearOf(q, h);
        const w = { x: q.x, y: q.y, box: q.box, depth: q.m.depth };
        if (kinPlaced.any(q.x, q.y, near.dist + 4 + REACH, (M) => !apartFrom(w, near, M))) return false;
        if (pk.spots.some((x) => x !== h && !x.m.spouseOf && !apartFrom({ ...q, depth: q.m.depth }, near, x))) return false;
      } else {
        if (wivesPlaced.any(q.x, q.y, REACH * 2, (W) => !apartFrom(W, W.near, q))) return false;
      }
    }
    return true;
  };
  const kinPlaced = new PointGrid(); // the men and daughters placed so far
  const wivesPlaced = new PointGrid();
  const REACH = 80; // (the centres of two items whose shapes are close are never further apart than this, plus their distance)
  /** How near a wife is to her husband: {gap, dist}. */
  const nearOf = (w, h) => ({ gap: boxGap(w.box, h.box), dist: Math.hypot(w.x - h.x, w.y - h.y) });
  /**
   * Is M (a man or a daughter) clearly further from the wife w than her husband (near)? By the gap between their
   * shapes; and for a man of her husband's generation (a brother-in-law, a cousin) by their centres too.
   */
  const apartFrom = (w, near, M) => {
    if (M.m.depth === w.depth && M.m.cat === 'man' && Math.hypot(w.x - M.x, w.y - M.y) < near.dist + 4) return false;
    const need = near.gap + Math.max(6, Math.min(near.gap, 12));
    return boxSep(w.box, M.box) >= need || boxGap(w.box, M.box) >= need;
  };
  const bandGrid = new Grid(48); // the bands' clearance zones (each band keeps BAND_CLEAR from the others)
  const bandFits = (band, bare, banded, father) => band.boxes.every((b) => !grid.hits(b)) && (bare || band.clear.every((b) => !bandGrid.hits(b))) && (!banded || band.wide.every((b) => !woodGrid.hits(b, (o) => o.stubOf && (o.stubOf.done || o.stubOf === father))));
  const bunches = [];
  let waived = 0; // (bunches placed with the wood's rules waived: none on the real trees)
  let tests = 0; // (how many pieces of wood were tested, in all)
  const bunchOf = new Map(); // father → his children's bunch
  /**
   * A bunch should read as its father's: a son who would sit nearer to one of his uncles (his father's brothers, the
   * other men of the father's own bunch) than to his father costs as much as moving the bunch STRAY tree units further.
   */
  const STRAY = 36;
  // The search's reach and grain follow the size of the tree: a family of up to SMALL leaves and tags (the trees of the
  // site today) is searched finely, and weighs widening the tree heavily (phones fit a tree to their width: a wider tree
  // is a smaller one) — growing taller costs little; a bigger one (up to BIG) more coarsely and briefly; a very big one
  // very briefly (it is slow there, and seldom finds a spot that keeps every rule).
  const SMALL = 110;
  const MID = all.length > SMALL;
  const BIG = all.length > 250;
  const GROW_X = MID ? 1.2 : 10; // (cost per tree unit the tree grows wider / taller)
  const GROW_Y = MID ? 0.6 : 0.3;
  const TWO_ROWS = 24; // (two rows read less easily than one: they must save at least this much)
  const R_STEP = MID ? 10 : 7; // the scan: outwards by R_STEP, sideways by A_STEP (tree units), sideways costs A_COST per unit
  const A_STEP = MID ? 9 : 6;
  const SIDEWAYS = 300; // (never further sideways than this from where a bunch should sit)
  // (how far out a bunch looks for a spot that keeps every rule: in a very big tree less far)
  const REACH_S = BIG ? 120 : 400;
  const A_COST = 0.55;
  // (the wood is tested piece by piece: a bunch stops looking for a spot that keeps every rule after WOOD_WORK tests or
  // PACKS candidates — and, once the whole tree has used LAYOUT_WORK, after a tenth of that — and takes the best one
  // found so far, if any)
  const WOOD_WORK = BIG ? 150 : MID ? 6000 : 25000;
  const LAYOUT_WORK = MID ? 20000 : 40000;
  const PACKS = BIG ? 300 : MID ? 2500 : 6000;
  const LOOK = 0; // (how far out a son's own bunch will grow, when weighing how much a bunch widens the tree)
  const ext = { minX: -trunkW, maxX: trunkW, minY: 0 }; // the tree drawn so far
  const strayCost = (pk, father) => {
    if (!father || father.bunch === undefined) return 0;
    const uncles = bunches[father.bunch].members.filter((u) => u !== father && u.cat === 'man');
    if (!uncles.length) return 0;
    let n = 0;
    for (const q of pk.spots) {
      if (q.m.spouseOf) continue;
      const near = uncles.filter((u) => boxSep(q.box, u.box) < Math.hypot(q.x - father.x, q.y - father.y)); // (else: farther than the father for sure)
      if (!near.length) continue;
      const gF = boxGap(q.box, father.box);
      if (near.some((u) => boxSep(q.box, u.box) < gF && boxGap(q.box, u.box) < gF)) n++;
    }
    return n * STRAY;
  };
  /**
   * Find the best free spot for a group of members packed side by side on an arc (a father's whole bunch, or one man
   * of the first generation with his wives), place them there and reserve their boxes (and the band behind a bunch).
   *   lo…hi: the angular room; rMin: the nearest radius; thT: the preferred angle; father: null for the first generation.
   */
  const settle = (members, { father, lo, hi, rMin, thT, banded, own, weight }) => {
    /** The angles the candidate covers (its members' boxes, its band) lie inside lo…hi. */
    const inRoom = (pk, band, banded) => {
      for (const q of pk.spots) for (const c of q.box.pts) { const a = polar(c[0], c[1])[1]; if (a < lo || a > hi) return false; }
      if (banded) for (const c of band.pts) { const a = polar(c[0], c[1])[1]; if (a < lo || a > hi) return false; }
      return true;
    };
    // A large family (6 or more) may also grow in two staggered rows: both are tried, and the more compact wins —
    // two rows only when clearly so (one row reads more easily).
    const rowsToTry = members.length >= 6 ? [1, 2] : [1];
    const rFather = father ? polar(father.x, father.y)[0] : 0;
    // A bunch never wraps round the crown: further out until it is no wider than ~125° (it may overflow its sector).
    const maxSpan = banded ? 2.2 : hi - lo + 0.3;
    /** How much a candidate widens or heightens the tree drawn so far (phones fit the tree to their width). */
    const growth = (pk, band) => {
      let x0 = Infinity; let x1 = -Infinity; let y0 = Infinity; let y1 = -Infinity;
      for (const q of pk.spots) {
        x0 = Math.min(x0, q.box.minX); x1 = Math.max(x1, q.box.maxX); y0 = Math.min(y0, q.box.minY); y1 = Math.max(y1, q.box.maxY);
        // (a son with a family of his own: his children's bunch will grow further out, in his direction)
        if (q.m.children?.length) {
          const p = along([q.x, q.y], outOf([q.x, q.y]), LOOK);
          x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]);
        }
      }
      const e = banded ? band.bandR : 0;
      // (… and a bunch under the hill reads as roots: it costs as much as growing the tree that much wider)
      return (Math.max(0, x1 + e - ext.maxX) + Math.max(0, ext.minX - x0 + e)) * GROW_X + Math.max(0, ext.minY - y0 + e) * GROW_Y
        + Math.max(0, y1 + e - (trunkH - 6)) * GROW_X;
    };
    // The cost of a candidate: how far it moved out and sideways from where it would best sit, plus the sons who would
    // read as an uncle's (strayCost), plus how much it grows the tree (a crown that grows round, not sideways).
    let work = 0;
    let packs = 0; // (the candidates packed by the wood's search: it gives up after PACKS)
    const budget = () => (tests > LAYOUT_WORK ? WOOD_WORK / (looseSibs ? 10 : 20) : WOOD_WORK / (looseSibs ? 2 : 1));
    const search = (rows, bound = Infinity, strict = true, wooded = true) => { // (bound: a cost to beat — another packing's best)
      let best = null;
      let warm = null;
      const limit = () => (best ? best.cost : bound);
      const gaps = bound === Infinity ? [GAP_B, GAP_B + 4, GAP_B + 8, GAP_B + 12] : [GAP_B];
      for (const gap of gaps) {
        if (best) break;
        let spanR = null; // span × r (≈ constant along the scan)
        // (further out, where a spot is rarely the best, the scan grows coarser)
        // (the scan starts where the bunch is narrow enough for its room: nearer in, it cannot fit between its
        // neighbours — the rooms were sized for rings one generation apart, further out than the nearest spots)
        spanR = pack(members, rMin, clamp(thT, lo, hi), rows, gap).span * rMin;
        const r0 = wooded && strict && !looseRoom ? Math.max(rMin, Math.min(rMin + 2000, spanR / Math.max(0.02, hi - lo) * 0.98)) : rMin;
        // (the reach and the room's bound are those of the wood's search only: a spot that keeps the other rules may be
        // looked for further out, and may overflow its room)
        const reach = strict ? (wooded ? REACH_S : 400) : 900;
        for (let r = r0; r < r0 + reach && r - rMin < limit() && !(wooded && (work > budget() || packs > PACKS)); r += R_STEP * (1 + (r - r0) / 120)) {
          if (spanR / r > maxSpan && r < r0 + reach - 20) continue;
          const half = spanR / r / 2;
          let cLo = lo + half;
          let cHi = hi - half;
          if (cLo > cHi) {
            if (strict && wooded && !looseRoom) continue; // (too wide for its room here: further out)
            cLo = (lo + hi) / 2 - 0.04; cHi = cLo + 0.08;
          }
          const t0 = clamp(thT, cLo, cHi);
          const step = A_STEP * (1 + (r - rMin) / 120) / r;
          const n = Math.ceil(Math.max(t0 - cLo, cHi - t0) / step);
          for (let j = 0; j <= n; j++) {
            const cost = (r - rMin) + (Math.abs(t0 - thT) + j * step) * r * A_COST + (rows === 2 ? TWO_ROWS : 0);
            if (cost >= limit()) break;
            if (j * step * r > SIDEWAYS) break;
            let clean = false;
            for (const sg of j ? [1, -1] : [1]) {
              const th = t0 + sg * j * step;
              if (th < cLo - 1e-9 || th > cHi + 1e-9) continue;
              if (wooded && ++packs > PACKS) break;
              const pk = pack(members, r, th, rows, gap, warm);
              warm = pk;
              if (!pk.ok) continue;
              if (!membersFit(pk, strict, father)) continue;
              const band = bandOf(pk, members);
              if (!bandFits(band, !banded || !strict, banded, father)) continue;
              // the bunch stays in its room, between its father's brothers' bunches (rule: no nesting)
              if (wooded && !looseRoom && !inRoom(pk, band, banded)) continue;
              // (a spot that would cost more than the best one found so far is not worth testing the wood of)
              const total = cost + strayCost(pk, father) + growth(pk, band);
              if (total >= limit()) continue;
              // the wood: the branch, the knot, the twigs — over nobody else, crossing no other father's wood
              // (the knot: between the father and his children — further out than him — under nobody, beyond his brothers' band)
              // (the twigs, each the first way in that keeps clear, then the branch — or another way out of the father's
              // tag; a knot further in, if they do not fit)
              const fit = (pc) => { work++; tests++; return woodFits([pc], own, members, pk.spots); };
              const woodAt = (K) => {
                if (!knotFits(K, father, weight, pk.spots)) return null;
                // (the branch first — one piece, and the one most often in the way — then the twigs)
                const dK = fanOf(K, pk.spots);
                let b = null;
                for (let k = 0; k < 5 && !b; k++) { const c = branchOf(father, K, weight, k, dK); if (fit(c)) b = c; }
                if (!b) return null;
                const w = woodOf(father, K, members, pk.spots, weight, 0, fit);
                return w ? [b, ...w.slice(1)] : null;
              };
              let knot = null;
              let wd;
              if (banded) {
                const kn = knotOf(pk, r, th, members, weight, father, wooded ? woodAt : null);
                if (!kn) continue;
                knot = kn.K;
                wd = kn.wood || woodOf(father, knot, members, pk.spots, weight);
              } else {
                wd = woodOf(father, null, members, pk.spots, weight, 0, wooded ? fit : null);
                if (!wd) continue;
              }
              best = { cost: total, pk, band, thc: th, r, knot, wood: wd };
              if (total === cost) { clean = true; break; }
            }
            if (clean) break;
          }
        }
      }
      return best;
    };
    let best = null;
    for (const rows of rowsToTry) best = search(rows, best ? best.cost : Infinity) || best;
    // (no spot within reach keeps every rule — rare, in a crowded crown: the cheapest spot free of overlaps, the
    // wife and band-clearance rules waived)
    // (none: a little more room — a son of the top man may reach into his neighbours' sectors, up to the brothers
    // placed there — then the wife and band-clearance rules waived, then, as a last resort, the wood's rules)
    if (!best) {
      // (none — rare, in a crowded crown: first a spot where the wood keeps clear of every other family and the knot
      // keeps its place, a twig of his passing by a brother or a sister; then the wood's rules waived: the cheapest spot
      // that keeps the others)
      waived++;
      if (!BIG) {
        work = 0; packs = 0;
        looseSibs = true;
        for (const rows of rowsToTry) best = search(rows, best ? best.cost : Infinity) || best;
        // (… then out of its room too, keeping clear of every other family)
        work = 0; packs = 0;
        looseRoom = true;
        if (!best) best = search(1, Infinity);
        looseSibs = false;
        looseRoom = false;
      }
      if (!best) for (const rows of rowsToTry) best = search(rows, best ? best.cost : Infinity, true, false) || best;
      if (!best) best = search(1, Infinity, false, false);
    }
    if (!best) {
      // Nowhere free within reach (never seen in practice): far out, in the father's direction.
      for (let gap = GAP_B; !best; gap += 6) {
        const pk = pack(members, rMin + 900, thT, 1, gap);
        if (pk.ok || gap > 200) best = { pk, r: rMin + 900, thc: thT };
      }
      best.band = bandOf(best.pk, members);
    }
    const { pk, band } = best;
    if (!best.wood) {
      best.knot = banded ? knotOf(pk, best.r, best.thc, members, weight, father).K : null;
      best.wood = woodOf(father, best.knot, members, pk.spots, weight);
    }
    members.forEach((m, i) => {
      const q = pk.spots[i];
      Object.assign(m, { x: q.x, y: q.y, axis: q.axis, ang: q.ang });
      m.box = q.box;
      if (m.kind === 'leaf') m.base = [m.x - m.axis[0] * m.L / 2, m.y - m.axis[1] * m.L / 2];
      q.box.who = m;
      m.seat = own;
      m.pip = q.pip;
      if (q.pip) { q.pip.who = m; pipGrid.add(q.pip); }
      (seated[own] ||= []).push(m);
      grid.add(q.box);
    });
    keepWood(best.wood, own);
    if (father) father.done = true; // (his stub, below, is no longer needed)
    // In front of each man who will have a bunch of his own, a stub of his branch-to-be is kept free: no one placed
    // in the meantime sits (or grows wood) right where his children's branch must go.
    for (const m of members) {
      if (m.kind !== 'tag' || !m.children?.length) continue;
      const d = outOf([m.x, m.y]);
      const t0 = Math.abs(d[0]) * m.w / 2 + Math.abs(d[1]) * m.h / 2;
      const hw = widthOf(m.weight) / 2 + CORRIDOR;
      for (let t = t0; t < t0 + 30; t += 10) {
        const c = along([m.x, m.y], d, t + 5);
        woodGrid.add(Object.assign(obb(c[0], c[1], 12, hw * 2, Math.atan2(d[1], d[0])), { stubOf: m, own: -3, ends: [], hw }));
      }
    }
    // How close each wife is to her husband: every other man keeps clearly further from her than that.
    for (const m of members) {
      if (m.spouseOf) { m.nearHusband = boxGap(m.box, m.spouseOf.box); wivesPlaced.add({ x: m.x, y: m.y, box: m.box, depth: m.depth, spouseOf: m.spouseOf, near: nearOf(m, m.spouseOf) }); } else kinPlaced.add({ x: m.x, y: m.y, box: m.box, m });
    }
    for (const q of pk.spots) { ext.minX = Math.min(ext.minX, q.box.minX); ext.maxX = Math.max(ext.maxX, q.box.maxX); ext.minY = Math.min(ext.minY, q.box.minY); }
    if (banded) {
      for (const b of band.boxes) { b.band = own; grid.add(b); }
      for (const b of band.clear) bandGrid.add(b);
      for (const b of band.wide) { b.band = own; bandWide.add(b); }
      for (const [x, y] of band.pts) { ext.minX = Math.min(ext.minX, x - band.bandR); ext.maxX = Math.max(ext.maxX, x + band.bandR); ext.minY = Math.min(ext.minY, y - band.bandR); }
    }
    return best;
  };
  const placeBunch = (father, kids) => {
    // (each man with his wives beside him; in a bunch with a knot, a son with a family of his own has them on his side
    // away from its middle — the limb from the knot then never passes his wives)
    const members = kids.flatMap((k, i) => (father && k.kind === 'tag' && i < (kids.length - 1) / 2 ? [...(k.wives || []).slice().reverse(), k] : [k, ...(k.wives || [])]));
    const depth = kids[0].depth;
    const weight = kids.reduce((s, k) => s + k.weight, 0);
    if (!father) {
      // The sons of the man at the top of the trunk: the fork already groups them (no band). Each, with his wives
      // beside him, settles at the free spot nearest to the fork inside his own sector (in birth order around the
      // crown); the names with families of their own first, the middle of the crown first.
      const order = kids.slice().sort((a, b) => (a.kind === 'tag' ? 0 : 1) - (b.kind === 'tag' ? 0 : 1) || Math.abs(a.th) - Math.abs(b.th));
      for (const k of order) {
        // (his room: his sector, and more if his brothers next to him leave some — up to the one placed there, or the
        // middle of the sector of one still to come)
        const i = kids.indexOf(k);
        const room = [k.slot[0], k.slot[1]];
        for (const j of [i - 1, i + 1]) {
          const B = kids[j];
          if (!B) continue;
          if (B.th < k.th) room[0] = Math.min(room[0], B.iv ? B.iv[1] + 0.012 : B.th); else room[1] = Math.max(room[1], B.iv ? B.iv[0] - 0.012 : B.th);
        }
        // (each in his own sector — at the radius where he fits in it — so no one sits behind a brother, whose limb
        // would then pass under him)
        const best = settle([k, ...(k.wives || [])], { father: null, lo: room[0], hi: room[1], rMin: minR1, thT: k.th, banded: false, own: bunches.length, weight });
        const angs = best.pk.spots.flatMap((q) => q.box.pts).map(([x, y]) => polar(x, y)[1]);
        k.iv = [Math.min(...angs), Math.max(...angs)];
      }
      for (const m of members) m.bunch = bunches.length;
      bunches.push({ depth, father, kids, members, pts: [], rows: 1, bandR: 0, bare: true, knot: [0, 8], weight });
      reSector(kids, [-FAN, FAN]);
      return;
    }
    const [rF, thF] = polar(father.x, father.y);
    // The room: his sector (a little more), never reaching into the bunch of a brother placed before him nor into the
    // sector of one still to come — so the bunches of brothers keep their fathers' order round the crown, side by
    // side, and none is ever nested behind another (its branch would have to pass over it).
    // (a side with no such brother: up to the edge of his own father's sector)
    const up = bunches[father.bunch].father;
    let lo = Math.min(father.slot[0], up ? up.slot[0] : -FAN) - 0.06;
    let hi = Math.max(father.slot[1], up ? up.slot[1] : FAN) + 0.06;
    for (const B of bunches[father.bunch].kids) {
      if (B === father || !B.children?.length) continue;
      const done = bunchOf.get(B);
      if (B.slot[1] <= father.slot[0] + 1e-9) lo = Math.max(lo, done ? done.iv[1] + 0.012 : B.slot[1]);
      else hi = Math.min(hi, done ? done.iv[0] - 0.012 : B.slot[0]);
    }
    const memRad = Math.max(...members.map((m) => orient(m, thF, thF).rad / 2));
    const fRad = orient(father, thF, thF).rad / 2;
    const rMin = rF + Math.max(RING_STEP * 0.6, (fRad + memRad) * 0.65) / radScale(thF);
    // As near his direction as his room allows.
    const best = settle(members, { father, lo, hi, rMin, thT: thF, banded: true, own: bunches.length, weight });
    const { pk, band, knot } = best;
    for (const m of members) m.bunch = bunches.length;
    // (the angles it covers, from the crown centre)
    const angs = [...pk.spots.flatMap((q) => q.box.pts), ...band.pts].map(([x, y]) => polar(x, y)[1]);
    const b = { depth, father, kids, members, pts: band.pts, rows: pk.rows, bandR: band.bandR, knot, knotR: endWidth(father, weight) / 2, weight, iv: [Math.min(...angs), Math.max(...angs)] };
    bunches.push(b);
    bunchOf.set(father, b);
    // His sons' sectors are drawn again where his bunch actually grew: within his own sector and the angles his bunch
    // took (first way), or within all the room his bunch had (second), or right around his bunch (third).
    const near = [Math.max(lo, Math.min(father.slot[0], b.iv[0])), Math.min(hi, Math.max(father.slot[1], b.iv[1]))];
    reSector(kids, [near, [Math.max(lo, -FAN), Math.min(hi, FAN)], [Math.max(lo, -FAN, b.iv[0] - 0.15), Math.min(hi, FAN, b.iv[1] + 0.15)]][variant]);
  };
  /**
   * Once a bunch is placed, its brothers' sectors are drawn again within their father's: each as wide as the room his
   * family needs (as before), side by side in their order round the crown, but each as near his own direction as the
   * others allow (they fan out from the brothers only as much as they need) — so a man's children grow in front of him
   * where there is room, and the brothers' families never nest. The sectors then share out the rest of the room.
   */
  const reSector = (kids, [a0, a1]) => {
    const n = kids.length;
    const ks = kids.map((k) => ({ k, a: k.x === undefined ? k.th : polar(k.x, k.y)[1] })).sort((p, q) => p.a - q.a);
    const tot = ks.reduce((t, p) => t + p.k.need, 0) || 1;
    const f = Math.min(1.15, (a1 - a0) / tot);
    const w = ks.map((p) => p.k.need * f);
    const x = ks.map((p) => p.a);
    // (ordered, apart, inside a0…a1, each as near its man as can be: pushed apart pairwise until they fit)
    for (let it = 0; it < 60; it++) {
      let moved = false;
      for (let i = 0; i < n; i++) {
        const lo = i ? x[i - 1] + (w[i - 1] + w[i]) / 2 : a0 + w[0] / 2;
        if (x[i] < lo - 1e-9) {
          const d = lo - x[i];
          if (i) { x[i - 1] -= d / 2; x[i] += d / 2; } else x[i] += d;
          moved = true;
        }
      }
      if (x[n - 1] > a1 - w[n - 1] / 2) { x[n - 1] = a1 - w[n - 1] / 2; moved = true; }
      if (!moved) break;
    }
    // (a final sweep keeps them strictly in order, within the room)
    for (let i = 0; i < n; i++) x[i] = Math.max(x[i], i ? x[i - 1] + (w[i - 1] + w[i]) / 2 : a0 + w[0] / 2);
    for (let i = n - 1; i >= 0; i--) x[i] = Math.min(x[i], i < n - 1 ? x[i + 1] - (w[i + 1] + w[i]) / 2 : a1 - w[i] / 2);
    ks.forEach((p, i) => {
      const lo = i ? (x[i - 1] + w[i - 1] / 2 + x[i] - w[i] / 2) / 2 : a0;
      const hi = i < n - 1 ? (x[i] + w[i] / 2 + x[i + 1] - w[i + 1] / 2) / 2 : a1;
      p.k.slot = [lo, hi];
      p.k.th = clamp(p.a, lo, hi);
      if (p.k.children) assign(p.k.children, lo, hi);
    });
  };
  // Side shoots on the trunk for the trunk men's own leaves (an ancestor's daughters and wives, the top man's wives),
  // placed first: they belong beside their names on the trunk, and the crown keeps clear of them. Never above the top
  // name: the limbs of the crown leave the trunk there.
  let yAcc = 40;
  // the lines of one (wrapped) name sit closer together than two names
  for (const n of names) { n.y = yAcc; yAcc += n.lines.length * (n.fs + 2) + 8; }
  const lineY = (i) => names[i]?.y ?? 40; // i = 0 for the top name
  const sideLeaves = [];
  // (beside its name or below it, before further out: a shoot further out would pass under the one inside; never
  // above its name — that is the place of the man above him — nor into the ground. The man at the top of the trunk
  // first, then each ancestor down the trunk, so every man's shoots keep the places beside his own name.)
  const DY0 = [0, 10, 20, 30, 40, 50, 60];
  const placeSide = () => fam.side.slice().sort((a, b) => b.index - a.index).forEach((sh) => {
    const row = names.length - 1 - sh.index;
    sh.items.forEach((it, j) => {
      sizeOne(it);
      it.sideOf = sh.index;
      const side = (j % 2 ? -1 : 1) * (rtl ? 1 : -1);
      const y0 = lineY(row);
      let spot = null;
      for (let dx = 0; dx <= 1200 && !spot; dx += 6) {
        for (const dy of DY0) {
          const x = side * (trunkW / 2 + it.L / 2 + 10 + dx);
          const y = y0 + dy;
          if (dy && y > trunkH - 12) break;
          const axis = [side * Math.cos(12 * DEG), -Math.sin(12 * DEG)];
          const box = obb(x, y, it.L * 0.94 + 3, it.H * 0.86 + 3, Math.atan2(axis[1], axis[0]));
          if (grid.hits(box) || woodGrid.hits(box, (o) => o.stubOf)) continue;
          const base = [x - axis[0] * it.L / 2, y - axis[1] * it.L / 2];
          const S = [side * trunkW * 0.42, y0];
          const dS = [Math.sign(base[0] - S[0]), -0.3];
          const dist = Math.hypot(base[0] - S[0], base[1] - S[1]);
          const stalk = { c: [S, along(S, dS, dist * 0.4), along(base, axis, -dist * 0.3), base], w0: 3.2, w1: 1.1, kind: 'side', from: null, to: it, depth: 1 };
          if (!woodFits([stalk], -1, [], [], -10 - sh.index)) continue;
          spot = { x, y, axis, box, stalk };
          break;
        }
      }
      if (!spot) return; // (never: there is always room further out)
      spot.box.who = it;
      grid.add(spot.box);
      ext.minX = Math.min(ext.minX, spot.box.minX); ext.maxX = Math.max(ext.maxX, spot.box.maxX);
      Object.assign(it, { x: spot.x, y: spot.y, axis: spot.axis, ang: Math.atan2(spot.axis[1], spot.axis[0]), depth: 0, side: true, sideOf: sh.index });
      it.base = [it.x - it.axis[0] * it.L / 2, it.y - it.axis[1] * it.L / 2];
      it.stemFrom = [side * trunkW * 0.42, y0];
      sideLeaves.push(it);
      keepWood([spot.stalk], -1, -10 - sh.index);
    });
  });

  let level = fam.items.length ? [[null, fam.items]] : [];
  placeSide();
  while (level.length) {
    const next = [];
    for (const [father, kids] of level) {
      placeBunch(father, kids);
      for (const k of kids) if (k.children && k.children.length) next.push([k, k.children]);
    }
    level = next;
  }

  // The wood, as it was tested (see woodOf): branches and limbs, then the twigs and stalks of the leaves. Each piece
  // keeps its centre line (c: the Bézier's control points, w0 → w1: its width), its kind, its bunch and its ends.
  const wood = [];
  const twigs = [];
  for (const pc of woodPieces) {
    const { dE: _dE, ...piece } = pc;
    piece.d = taper(...pc.c, pc.w0, pc.w1);
    (pc.kind === 'branch' || pc.kind === 'limb' ? wood : twigs).push(piece);
  }

  // Trunk outline, roots, bark lines.
  const tw2 = trunkW / 2;
  const H = trunkH;
  // Trunk: narrower at the fork (rounded, hidden under the limbs), widening to a flared base.
  const top = tw2 * 0.7;
  const trunk = [
    `M${r1(-top)} 4`,
    `C${r1(-tw2 * 0.86)} ${r1(H * 0.3)} ${r1(-tw2 * 0.92)} ${r1(H * 0.62)} ${r1(-tw2 * 1.06)} ${r1(H * 0.84)}`,
    `C${r1(-tw2 * 1.3)} ${r1(H * 0.96)} ${r1(-tw2 * 1.75)} ${r1(H)} ${r1(-tw2 * 1.9)} ${r1(H + 2)}`,
    `L${r1(tw2 * 1.9)} ${r1(H + 2)}`,
    `C${r1(tw2 * 1.75)} ${r1(H)} ${r1(tw2 * 1.3)} ${r1(H * 0.96)} ${r1(tw2 * 1.06)} ${r1(H * 0.84)}`,
    `C${r1(tw2 * 0.92)} ${r1(H * 0.62)} ${r1(tw2 * 0.86)} ${r1(H * 0.3)} ${r1(top)} 4`,
    `Q0 ${r1(-top * 0.35)} ${r1(-top)} 4Z`,
  ].join('');
  const roots = [
    taper([-tw2 * 1.2, H - 2], [-tw2 * 1.8, H + 2], [-tw2 * 2.4, H + 4], [-tw2 * 3.1, H + 7], 7, 1.2),
    taper([tw2 * 1.2, H - 2], [tw2 * 1.8, H + 2], [tw2 * 2.4, H + 4], [tw2 * 3.1, H + 7], 7, 1.2),
    taper([-tw2 * 0.4, H], [-tw2 * 0.6, H + 4], [-tw2 * 0.9, H + 8], [-tw2 * 1.3, H + 10], 5, 1),
    taper([tw2 * 0.5, H], [tw2 * 0.7, H + 4], [tw2 * 1.0, H + 8], [tw2 * 1.4, H + 10], 5, 1),
  ];
  const bark = [
    `M${r1(-tw2 * 0.55)} ${r1(H * 0.08)}C${r1(-tw2 * 0.45)} ${r1(H * 0.4)} ${r1(-tw2 * 0.7)} ${r1(H * 0.7)} ${r1(-tw2 * 0.95)} ${r1(H * 0.95)}`,
    `M${r1(tw2 * 0.6)} ${r1(H * 0.12)}C${r1(tw2 * 0.5)} ${r1(H * 0.45)} ${r1(tw2 * 0.72)} ${r1(H * 0.72)} ${r1(tw2)} ${r1(H * 0.96)}`,
  ];


  // Bounds.
  let minX = -tw2 * 3.2; let maxX = tw2 * 3.2; let minY = 0; let maxY = H + 34;
  for (const it of [...all, ...sideLeaves]) {
    const ext = it.kind === 'tag' ? Math.max(it.w, it.h) / 2 + 4 : it.L / 2 + 6;
    minX = Math.min(minX, it.x - ext); maxX = Math.max(maxX, it.x + ext); minY = Math.min(minY, it.y - ext); maxY = Math.max(maxY, it.y + ext + 8);
  }
  for (const b of bunches) {
    for (const [x, y] of b.pts) { minX = Math.min(minX, x - b.bandR); maxX = Math.max(maxX, x + b.bandR); minY = Math.min(minY, y - b.bandR); }
  }
  const pad = 14;
  const bbox = { x: minX - pad, y: minY - pad, w: maxX - minX + pad * 2, h: maxY - minY + pad };
  return { fam, items: [...all, ...sideLeaves], bunches, wood, twigs, trunk, roots, bark, names, trunkW, trunkH, crownR, bbox, crown: { center: O, kx: KX }, waived, tests };
}

/** Tapered stroke along a cubic Bézier, as a filled outline. */
function taper(p0, p1, p2, p3, w0, w1, steps = 12) {
  const left = [];
  const right = [];
  for (let i = 0; i <= steps; i++) {
    const tt = i / steps;
    const mt = 1 - tt;
    const x = mt * mt * mt * p0[0] + 3 * mt * mt * tt * p1[0] + 3 * mt * tt * tt * p2[0] + tt * tt * tt * p3[0];
    const y = mt * mt * mt * p0[1] + 3 * mt * mt * tt * p1[1] + 3 * mt * tt * tt * p2[1] + tt * tt * tt * p3[1];
    let dx = 3 * mt * mt * (p1[0] - p0[0]) + 6 * mt * tt * (p2[0] - p1[0]) + 3 * tt * tt * (p3[0] - p2[0]);
    let dy = 3 * mt * mt * (p1[1] - p0[1]) + 6 * mt * tt * (p2[1] - p1[1]) + 3 * tt * tt * (p3[1] - p2[1]);
    let len = Math.hypot(dx, dy);
    if (len < 1e-6) { dx = p3[0] - p0[0]; dy = p3[1] - p0[1]; len = Math.hypot(dx, dy) || 1; }
    const nx = -dy / len;
    const ny = dx / len;
    const hw = (w0 + (w1 - w0) * tt) / 2;
    left.push(`${r1(x + nx * hw)} ${r1(y + ny * hw)}`);
    right.push(`${r1(x - nx * hw)} ${r1(y - ny * hw)}`);
  }
  return `M${left.join('L')}L${right.reverse().join('L')}Z`;
}

/** Leaf outline from its stem (0,0) to its tip (L,0); ovate, widest a little before the middle. */
function leafPath(L, H) {
  const w = H * 0.68;
  return `M0 0C${r1(L * 0.1)} ${r1(-w)} ${r1(L * 0.58)} ${r1(-w * 1.02)} ${r1(L)} 0C${r1(L * 0.58)} ${r1(w * 1.02)} ${r1(L * 0.1)} ${r1(w)} 0 0Z`;
}

// ---------------------------------------------------------------------------------------------------------
// SVG

const SVG_NS = 'http://www.w3.org/2000/svg';
function sv(tag, attrs, ...kids) {
  const el = document.createElementNS(SVG_NS, tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined && v !== false) el.setAttribute(k, String(v));
  for (const c of kids.flat()) if (c) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  return el;
}

let svgSeq = 0;
const CAT_CLASS = { man: 'ht-c-man', wife: 'ht-c-mother', daughter: 'ht-c-daughter' }; // wives & mothers: the golden leaf

/** Build the SVG of a laid-out family. focusAll: every leaf is a tab stop (viewer); else tags + trunk names only. */
function treeSvg(lay, { focusAll = false, animate = false, label = '' } = {}) {
  const id = `ht${++svgSeq}`;
  const { bbox } = lay;
  const svg = sv('svg', {
    class: ['ht-svg', animate ? 'ht-grow' : ''].join(' ').trim(),
    viewBox: `${r1(bbox.x)} ${r1(bbox.y)} ${r1(bbox.w)} ${r1(bbox.h)}`,
    width: r1(bbox.w), height: r1(bbox.h),
    preserveAspectRatio: 'xMidYMax meet',
    role: 'group', 'aria-label': label || null, focusable: 'false',
    // (how many bunches found no spot keeping every wood rule within their search — 0 on the real trees: tests read it)
    'data-waived': lay.waived ?? 0,
  });
  const grads = ['man', 'wife', 'daughter'].map((c) => sv('linearGradient', { id: `${id}-g-${c}`, x1: 0, y1: 0, x2: 0, y2: 1 },
    sv('stop', { offset: '0%', class: `ht-s1 ${CAT_CLASS[c]}` }), sv('stop', { offset: '100%', class: `ht-s2 ${CAT_CLASS[c]}` })));
  const defs = sv('defs', null,
    sv('linearGradient', { id: `${id}-trunk`, x1: 0, y1: 0, x2: 1, y2: 0 },
      sv('stop', { offset: '0%', class: 'ht-bark-a' }), sv('stop', { offset: '45%', class: 'ht-bark-b' }), sv('stop', { offset: '100%', class: 'ht-bark-a' })),
    sv('linearGradient', { id: `${id}-hill`, x1: 0, y1: 0, x2: 0, y2: 1 },
      sv('stop', { offset: '0%', class: 'ht-hill-a' }), sv('stop', { offset: '100%', class: 'ht-hill-b' })),
    sv('filter', { id: `${id}-soft`, x: '-20%', y: '-20%', width: '140%', height: '140%' }, sv('feGaussianBlur', { stdDeviation: 9 })),
    ...grads);
  svg.appendChild(defs);

  // Ground: a wide gentle hill (the SVG overflows its viewBox sideways, the frame clips).
  const H = lay.trunkH;
  const span = Math.max(bbox.w, 400) * 1.6;
  svg.appendChild(sv('g', { class: 'ht-ground', 'aria-hidden': 'true' },
    sv('path', { d: `M${r1(-span)} ${H + 600}L${r1(-span)} ${H + 52}Q0 ${H - 48} ${r1(span)} ${H + 52}L${r1(span)} ${H + 600}Z`, fill: `url(#${id}-hill)` }),
    sv('ellipse', { cx: 0, cy: H + 4, rx: lay.trunkW * 2.6, ry: 6, class: 'ht-shadow' })));

  // A soft canopy behind the foliage gives the crown its volume.
  if (lay.items.length) {
    const canopy = sv('g', { class: 'ht-canopy', 'aria-hidden': 'true', filter: `url(#${id}-soft)` });
    for (const it of lay.items) {
      if (it.side) continue;
      const rr = it.kind === 'tag' ? 34 : 26 + it.L * 0.34;
      canopy.appendChild(sv('circle', { cx: r1(it.x), cy: r1(it.y), r: r1(rr) }));
    }
    svg.appendChild(canopy);
  }
  // Behind each bunch of brothers: a soft band in their generation's colour (solid shapes in a group with opacity,
  // so overlapping parts do not darken) with a crisp rim of the same colour (a ring: the band's outline, masked),
  // so it reads as "these are brothers" — and never as a bough of the tree.
  const bands = lay.bunches?.length ? sv('g', { class: 'ht-bands', 'aria-hidden': 'true' }) : null;
  lay.bunches?.forEach((b, i) => {
    if (b.bare) return;
    const d = b.pts.length === 1
      ? `M${r1(b.pts[0][0])} ${r1(b.pts[0][1])}h0.01`
      : b.pts.map((q, j) => `${j ? 'L' : 'M'}${r1(q[0])} ${r1(q[1])}`).join('');
    const w = b.bandR * 2;
    const xs = b.pts.map((q) => q[0]);
    const ys = b.pts.map((q) => q[1]);
    const ext = b.bandR + 4;
    const mid = `${id}-band${i}`;
    defs.appendChild(sv('mask', {
      id: mid, maskUnits: 'userSpaceOnUse',
      x: r1(Math.min(...xs) - ext), y: r1(Math.min(...ys) - ext), width: r1(Math.max(...xs) - Math.min(...xs) + ext * 2), height: r1(Math.max(...ys) - Math.min(...ys) + ext * 2),
    }, sv('path', { d, class: 'ht-mask-on', 'stroke-width': r1(w + 3.2) }), sv('path', { d, class: 'ht-mask-off', 'stroke-width': r1(w) })));
    bands.appendChild(sv('g', { class: `ht-band ${genClass(b.depth)}${b.rows === 2 ? ' is-wide' : ''}`, style: `--d:${b.depth}`, 'data-b': i },
      sv('path', { class: 'ht-band-fill', d, 'stroke-width': r1(w) }),
      sv('path', { class: 'ht-band-rim', d, 'stroke-width': r1(w + 3.2), mask: `url(#${mid})` })));
  });
  if (bands) svg.appendChild(bands);
  const wood = sv('g', { class: 'ht-wood', 'aria-hidden': 'true', style: `transform-origin: 0px ${H}px` });
  for (const d of lay.roots) wood.appendChild(sv('path', { d, class: 'ht-branch ht-root' }));
  wood.appendChild(sv('path', { d: lay.trunk, fill: `url(#${id}-trunk)`, class: 'ht-trunk' }));
  for (const d of lay.bark) wood.appendChild(sv('path', { d, class: 'ht-barkline' }));
  // (each piece names its bunch and the items it starts / ends at: the e2e test checks the drawn wood with them)
  const kOf = new Map(lay.items.map((it, k) => [it, k]));
  // (a trunk man's side shoot names him: data-side = his trunk name's data-k)
  const woodAttrs = (b, cls) => ({ d: b.d, class: cls, 'data-b': b.bunch, 'data-from': kOf.get(b.from) ?? null, 'data-to': kOf.get(b.to) ?? null, 'data-side': b.kind === 'side' ? `t${lay.names.length - 1 - b.to.sideOf}` : null });
  for (const b of lay.wood.slice().sort((a, c) => a.depth - c.depth)) wood.appendChild(sv('path', woodAttrs(b, 'ht-branch')));
  // Each knot is a round joint as wide as the branch that ends there: the twigs visibly fork from it.
  lay.bunches?.forEach((b, i) => { if (b.father && b.knot) wood.appendChild(sv('circle', { class: 'ht-knot', cx: r1(b.knot[0]), cy: r1(b.knot[1]), r: r1(b.knotR * 1.08), 'data-b': i })); });
  for (const b of lay.twigs) wood.appendChild(sv('path', woodAttrs(b, 'ht-twig')));
  svg.appendChild(wood);

  const leaves = sv('g', { class: 'ht-leaves' });
  const tags = sv('g', { class: 'ht-tags' });
  lay.items.forEach((it, k) => {
    const kind = store.isCreated(it.p.id) ? (store.pendingKind(it.p.id) || 'draft') : null;
    const me = store.me === it.p.id;
    const gen = genClass(it.depth);
    const cls = ['ht-item', it.kind === 'tag' ? 'ht-tag' : 'ht-leaf', CAT_CLASS[it.cat], gen, kind ? `is-${kind}` : '', me ? 'is-me' : ''].filter(Boolean).join(' ');
    const focusable = it.kind === 'tag' || focusAll;
    const common = {
      class: cls,
      'data-k': k,
      'data-b': it.side ? -1 : it.bunch,
      tabindex: focusable ? 0 : null,
      role: focusable ? 'button' : null,
      'aria-label': focusable ? ariaOf(it) : null,
      'aria-haspopup': focusable ? 'dialog' : null,
      'aria-hidden': focusable ? null : 'true',
    };
    if (it.kind === 'tag') {
      const g = sv('g', { ...common, transform: `translate(${r1(it.x)} ${r1(it.y)})` },
        sv('title', null, nameOf(it.p)),
        // «is-me»: a bright double ring around the pill (never one of the generation colours)
        me ? sv('rect', { class: 'ht-me-ring', x: r1(-it.w / 2 - 3), y: r1(-it.h / 2 - 3), width: r1(it.w + 6), height: r1(it.h + 6), rx: r1(it.h / 2 + 3) }) : null,
        // keyboard focus: a dashed ring outside the pill (its border keeps the generation's colour)
        sv('rect', { class: 'ht-focus-ring', x: r1(-it.w / 2 - (me ? 6.5 : 4)), y: r1(-it.h / 2 - (me ? 6.5 : 4)), width: r1(it.w + (me ? 13 : 8)), height: r1(it.h + (me ? 13 : 8)), rx: r1(it.h / 2 + (me ? 6.5 : 4)) }),
        sv('rect', { class: 'ht-tag-shadow', x: r1(-it.w / 2), y: r1(-it.h / 2 + 1.6), width: r1(it.w), height: r1(it.h), rx: r1(it.h / 2) }),
        sv('rect', { class: 'ht-tag-bg', x: r1(-it.w / 2), y: r1(-it.h / 2), width: r1(it.w), height: r1(it.h), rx: r1(it.h / 2) }),
        sv('text', { class: 'ht-tag-text', x: 0, y: 0, dy: '0.34em', 'text-anchor': 'middle', 'font-size': it.fs || TAG_FS }, it.text));
      tags.appendChild(g);
      return;
    }
    const deg = Math.atan2(it.axis[1], it.axis[0]) / DEG;
    const flip = Math.abs(deg) > 90;
    const L = it.L;
    const tx = L * 0.5;
    const tw = textWidth(it.text, LEAF_FS);
    const shape = leafPath(L, it.H);
    const inner = sv('g', { class: 'ht-leaf-in', style: `--d:${it.depth || 1}` },
      sv('title', null, nameOf(it.p)),
      me ? sv('path', { class: 'ht-me-ring', d: shape, transform: `translate(${r1(-L * 0.06)} 0) scale(1.12 1.45)` }) : null,
      sv('path', { class: 'ht-leaf-shape', d: shape, fill: `url(#${id}-g-${it.cat})` }),
      it.cat === 'daughter' ? sv('path', { class: 'ht-leaf-inline', d: shape, transform: `translate(${r1(L * 0.09)} 0) scale(0.84 0.74)` }) : null,
      sv('path', { class: 'ht-leaf-rib', d: `M2 0H${r1(Math.max(3, tx - tw / 2 - 2))}M${r1(Math.min(L - 5, tx + tw / 2 + 2))} 0H${r1(L - 4)}` }),
      sv('text', {
        class: 'ht-leaf-text', x: r1(tx), y: 0, dy: '0.35em', 'text-anchor': 'middle', 'font-size': LEAF_FS,
        transform: flip ? `rotate(180 ${r1(tx)} 0)` : null,
      }, it.text),
      // the leaf's generation: a pip in its colour where it meets its twig (the trunk's own leaves have none)
      it.depth >= 1 ? sv('circle', { class: 'ht-pip', cx: 1.2, cy: 0, r: 2.7 }) : null);
    leaves.appendChild(sv('g', { ...common, transform: `translate(${r1(it.base[0])} ${r1(it.base[1])}) rotate(${r1(deg)})` }, inner));
  });
  svg.appendChild(leaves);
  svg.appendChild(tags);

  // Names on the trunk: the top of the trunk (where it branches) first, then the earlier ancestors below.
  const names = sv('g', { class: 'ht-trunk-names' });
  lay.names.forEach((n, i) => {
    names.appendChild(sv('g', {
      class: ['ht-item', 'ht-trunk-name', i === 0 ? 'is-top' : ''].join(' ').trim(),
      'data-k': `t${i}`, tabindex: 0, role: 'button', 'aria-haspopup': 'dialog',
      'aria-label': i === lay.names.length - 1 ? `${nameOf(n.p)} — ${t('ht.role.founder')}` : nameOf(n.p),
    },
    sv('title', null, nameOf(n.p)),
    sv('rect', { class: 'ht-hit', x: r1(-lay.trunkW * 0.4), y: r1(n.y - n.fs * 0.85), width: r1(lay.trunkW * 0.8), height: r1(n.lines.length * (n.fs + 2) + 6) }),
    n.lines.map((line, j) => sv('text', { x: 0, y: r1(n.y + j * (n.fs + 2)), dy: '0.3em', 'text-anchor': 'middle', 'font-size': r1(n.fs) }, line))));
  });
  svg.appendChild(names);
  return svg;
}

/** «عصام، الجيل الثاني، ١٩٧٠–» / "Essam, 2nd generation, 1970–": the generation is heard, not only seen. */
function ariaOf(it) {
  const sep = currentLang() === 'ar' ? '، ' : ', ';
  return [nameOf(it.p), it.depth >= 1 ? genName(it.depth, currentLang()) : '', yearsOf(it.p)].filter(Boolean).join(sep);
}

const AR_ORDINALS = ['الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع', 'الثامن', 'التاسع', 'العاشر'];
/** «الأول» … «العاشر», then «الجيل ١١»; "1st", "2nd", "3rd", "4th" … */
export function genOrdinal(n, l) {
  if (l === 'ar') return AR_ORDINALS[n - 1] || `الجيل ${fmtNumber(n)}`;
  const k = n % 100;
  const suf = k >= 11 && k <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th');
  return `${n}${suf}`;
}

/** «الجيل الثاني» / "2nd generation". */
export function genName(n, l) {
  if (l === 'ar') return n <= AR_ORDINALS.length ? `الجيل ${AR_ORDINALS[n - 1]}` : genOrdinal(n, l);
  return `${genOrdinal(n, l)} generation`;
}

/** The generations a laid-out tree has (1, 2, …; the trunk and its side shoots are not counted). */
export const treeGenerations = (lay) => [...new Set(lay.items.map((it) => it.depth).filter((d) => d >= 1))].sort((a, b) => a - b);

/** The key of the generation colours: «الجيل: ● الأول ● الثاني …» / "Generations: ● 1st ● 2nd …" (null: none). */
function genKey(lay, l) {
  const gens = treeGenerations(lay);
  if (!gens.length) return null;
  const sep = l === 'ar' ? '، ' : ', '; // read between the ordinals (hidden: the gap and the dots separate them)
  return h('p', { class: 'ht-gens', attrs: { role: 'group', 'aria-label': t('ht.gensLabel') } },
    h('span', { class: 'ht-gens-lead' }, t('ht.gensLead'), h('span', { class: 'sr-only' }, ' ')),
    gens.map((d, i) => h('span', { class: `ht-gens-item ${genClass(d)}`, dataset: { gen: String(d) } },
      h('span', { class: 'ht-gen-dot', attrs: { 'aria-hidden': 'true' } }),
      h('span', null, genOrdinal(d, l)),
      i < gens.length - 1 ? h('span', { class: 'sr-only' }, sep) : null)));
}

/** Small leaf swatch for the legend chips. */
function swatch(cat) {
  const d = leafPath(22, 12);
  return sv('svg', { class: `ht-swatch ${CAT_CLASS[cat]}`, viewBox: '-1 -7 24 14', width: 24, height: 14, 'aria-hidden': 'true', focusable: 'false' },
    sv('path', { class: 'ht-sw-shape', d }),
    cat === 'daughter' ? sv('path', { class: 'ht-sw-inline', d, transform: 'translate(2 0) scale(0.84 0.7)' }) : null);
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

function openPop(host, anchor, item, fam, { focus = false } = {}) {
  const same = pop && pop.anchor === anchor;
  closePop();
  if (same || !item) return;
  const p = item.p;
  const lin = lineageOf(p);
  const y = yearsOf(p);
  let role = '';
  if (item.founder) role = t('ht.role.founder');
  else if (item.cat === 'wife' && personName(p, currentLang())) role = t('ht.role.wife', { name: lineageOf(item.rel, { depth: 2 }) });
  else if (item.husband) role = t('ht.role.husband', { name: lineageOf(item.rel, { depth: 2 }) });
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
  el.addEventListener('click', (e) => { if (e.target.closest('a')) closePop(); });
  host.appendChild(el);
  // Position under the anchor (above when there is no room), clamped inside the host (an LTR box).
  const hr = host.getBoundingClientRect();
  const ar = anchor.getBoundingClientRect();
  const pw = el.offsetWidth;
  const ph = el.offsetHeight;
  const hostH = host.clientHeight;
  let top = ar.bottom - hr.top + 6;
  if (top + ph > hostH - 6 && ar.top - hr.top - ph - 6 >= 6) top = ar.top - hr.top - ph - 6;
  top = Math.max(6, Math.min(top, Math.max(6, hostH - ph - 6)));
  let left = ar.left - hr.left + ar.width / 2 - pw / 2;
  left = Math.max(6, Math.min(left, hr.width - pw - 6));
  el.style.setProperty('--pop-x', `${Math.round(left)}px`);
  el.style.setProperty('--pop-y', `${Math.round(top)}px`);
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
  if (k.startsWith('t')) {
    const i = Number(k.slice(1));
    const n = lay.names[i];
    return n ? { p: n.p, cat: 'man', founder: i === lay.names.length - 1 } : null;
  }
  return lay.items[Number(k)] || null;
}

// ---------------------------------------------------------------------------------------------------------
// Full-screen viewer (pan / pinch / zoom)

function openViewer(lay, title, { at = null, opener = null } = {}) {
  closePop();
  const svg = treeSvg(lay, { focusAll: true, label: title });
  const { bbox } = lay;
  const canvas = h('div', { class: 'ht-viewer-canvas' }, svg);
  const surface = h('div', { class: 'ht-viewer-surface ht-sky', attrs: { tabindex: '-1' } }, canvas);
  const zoomBtn = (ic, label, fn) => h('button', { type: 'button', class: 'btn btn-icon btn-sm', attrs: { 'aria-label': label, title: label }, on: { click: fn } }, icon(ic));
  const dlg = h('dialog', { class: 'ht-viewer', attrs: { 'aria-label': title } },
    h('header', { class: 'ht-viewer-bar' },
      h('h2', { class: 'ht-viewer-title' }, title),
      genKey(lay, currentLang()),
      h('div', { class: 'ht-viewer-tools' },
        zoomBtn('zoomOut', t('ht.zoomOut'), () => zoomBy(1 / 1.35)),
        zoomBtn('zoomIn', t('ht.zoomIn'), () => zoomBy(1.35)),
        zoomBtn('fit', t('ht.fit'), () => { fit(); apply(); }),
        h('a', { class: 'btn btn-sm ht-viewer-detailed', href: `#/tree/${encodeURIComponent(lay.fam.head.id)}` }, icon('tree', { size: 16 }), h('span', null, t('ht.detailed'))),
        h('button', { type: 'button', class: 'btn btn-icon btn-sm ht-viewer-close', attrs: { 'aria-label': t('common.close') }, on: { click: () => close() } }, icon('close')))),
    surface,
    h('p', { class: 'ht-viewer-hint' }, t('ht.viewerHint')));

  let s = 1; let x = 0; let y = 0; let minS = 0.2; const maxS = 4;
  const apply = () => { canvas.style.transform = `translate(${r1(x)}px, ${r1(y)}px) scale(${s})`; };
  const fit = () => {
    const sw = surface.clientWidth || innerWidth;
    const sh = surface.clientHeight || innerHeight;
    s = Math.min(sw / bbox.w, sh / bbox.h) * 0.96;
    minS = Math.min(s, 1) * 0.7;
    x = (sw - bbox.w * s) / 2;
    y = (sh - bbox.h * s) / 2;
  };
  const zoomAt = (px, py, f) => {
    const ns = clamp(s * f, minS, maxS);
    x = px - (px - x) * (ns / s);
    y = py - (py - y) * (ns / s);
    s = ns;
    apply();
  };
  const zoomBy = (f) => { closePop(); zoomAt(surface.clientWidth / 2, surface.clientHeight / 2, f); };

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
      if (moved > 6) { if (pop) closePop(); x += dx; y += dy; apply(); }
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
      if (item) openPop(surface, el, item, lay.fam);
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
    if (map[e.key] && !el) { e.preventDefault(); x += map[e.key][0]; y += map[e.key][1]; apply(); }
    else if (e.key === '+' || e.key === '=') { e.preventDefault(); zoomBy(1.25); }
    else if (e.key === '-') { e.preventDefault(); zoomBy(1 / 1.25); }
  });
  // Keep the focused item in view.
  surface.addEventListener('focusin', (e) => {
    const el = e.target.closest?.('[data-k]');
    if (!el) return;
    const r = el.getBoundingClientRect();
    const sr = surface.getBoundingClientRect();
    if (r.left < sr.left + 20) x += sr.left + 40 - r.left;
    if (r.right > sr.right - 20) x -= r.right - sr.right + 40;
    if (r.top < sr.top + 20) y += sr.top + 40 - r.top;
    if (r.bottom > sr.bottom - 20) y -= r.bottom - sr.bottom + 40;
    apply();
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
    if (!leaving && opener && opener.isConnected) opener.focus({ preventScroll: true });
  };
  const onResize = () => { fit(); apply(); };
  // Following a link from the viewer — «فتح الصفحة الشخصية», «عرض في الشجرة المفصّلة», «فتح الشجرة المفصّلة» — or the
  // browser's back button changes the page: the viewer closes with it, so the page opened is in front at once.
  const onRoute = () => close({ leaving: true });
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  document.body.appendChild(dlg);
  document.body.classList.add('modal-open');
  dlg.showModal();
  addEventListener('resize', onResize);
  addEventListener('hashchange', onRoute);
  fit();
  if (at) {
    // Opened by tapping a spot: zoom so names are comfortably readable, centred on that spot.
    const sw = surface.clientWidth;
    const sh = surface.clientHeight;
    const ns = clamp(15 / LEAF_FS, s, maxS);
    s = ns;
    x = sw / 2 - (at[0] - bbox.x) * s;
    y = sh / 2 - (at[1] - bbox.y) * s;
  }
  apply();
  surface.focus({ preventScroll: true });
  return close;
}

// ---------------------------------------------------------------------------------------------------------
// The section

let grownOnce = false;
const narrow = () => { try { return matchMedia('(max-width: 700px)').matches; } catch { return false; } };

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
function customiseButton(graph, view, home, owner) {
  const n = view.hiddenTrees.length + view.hiddenBridges.filter((b) => !view.withFamily.has(b)).length;
  const label = n ? `${t('ht.own.customise')} (${t('ht.own.hiddenCount', { n: fmtNumber(n) })})` : t('ht.own.customise');
  return h('button', {
    type: 'button', class: 'btn btn-sm ht-customise',
    attrs: { 'aria-label': label, 'aria-haspopup': 'dialog' },
    on: { click: (e) => openHomeCustomise({ graph, home, save: owner.save, opener: e.currentTarget, focusBack: '.home-trees .ht-customise' }) },
  }, icon('sliders', { size: 16 }), h('span', { class: 'ht-customise-text' }, t('ht.own.customise')),
  n ? h('span', { class: 'ht-customise-count', attrs: { 'aria-hidden': 'true' } }, t('ht.own.hiddenCount', { n: fmtNumber(n) })) : null);
}

/**
 * The family-trees section of the home page (one illustrated tree per family branch).
 */
export function abstractTree(graph, { lang: l = currentLang(), home = store.config?.home, owner = null } = {}) {
  const rtl = l === 'ar';
  const section = h('section', { class: 'home-trees', attrs: { 'aria-labelledby': 'ht-title' } });
  const disposers = [];
  section.dispose = () => { closePop(); for (const fn of disposers.splice(0)) { try { fn(); } catch { /* ignore */ } } };

  const show = readShow();
  let all = familyTrees(graph, show);
  if (!all.length) {
    section.append(
      h('div', { class: 'section-title' }, h('h2', { id: 'ht-title' }, t('ht.sectionTitle'))),
      h('p', { class: 'muted' }, t('ht.empty')));
    return section;
  }
  const famTitle = (f) => t('ht.treeOf', { family: bi(f.family) });
  // Trees and «يلتقي» captions the keeper hid from the home page (config.home) are shown to nobody, and the families
  // follow the keeper's order. Only families with a crown are drawn; the others are named in one line under the trees
  // (see the header comment).
  const view = homeView(all, familyBridges(graph, all), home);
  const drawnOrder = view.illustrated.map((f) => f.head.id);
  // The same families, in the same order, from a fresh familyTrees() (the leaf options change the items only).
  const visible = (list) => drawnOrder.map((id) => list.find((f) => f.head.id === id)).filter(Boolean);
  let fams = view.illustrated;
  const customise = owner ? customiseButton(graph, view, home, owner) : null;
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

  const grid = h('div', { class: ['ht-grid', `ht-n${Math.min(fams.length, 3)}`] });
  const switcher = fams.length > 1
    ? h('div', { class: 'segmented segmented-block ht-switch', attrs: { role: 'group', 'aria-label': t('ht.families') } },
      fams.map((f) => h('button', {
        type: 'button',
        dataset: { head: f.head.id },
        attrs: { 'aria-pressed': String(f.head.id === selected) },
        on: { click: () => select(f.head.id) },
      }, icon('tree', { size: 16 }), h('span', null, bi(f.family)))))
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
          all = familyTrees(graph, show);
          fams = visible(all);
          draw({ leavesOnly: true });
        },
      },
    }, swatch(c === 'wives' ? 'wife' : 'daughter'), h('span', null, t(`ht.cat.${c}`)))));

  const hint = h('p', { class: 'ht-hint muted small' });
  const summary = h('div', { class: 'sr-only' });

  function select(id) {
    selected = id;
    writePref('family', id);
    writePref('familyOrder', orderSig);
    closePop();
    for (const b of switcher?.querySelectorAll('button') || []) b.setAttribute('aria-pressed', String(b.dataset.head === id));
    for (const fr of grid.querySelectorAll('.ht-tree')) fr.classList.toggle('is-selected', fr.dataset.head === id);
  }

  // Side by side on wide screens — unless that would shrink a tree too much: then one tree per row.
  let lays = [];
  function arrange() {
    let vw = 1280;
    // Not in the page yet (the first draw): estimate from the window. Reading a layout size here would force a layout
    // of the half-built page, and the browser would clamp the scroll position to it (the keeper thrown to the top).
    try { vw = grid.isConnected ? grid.clientWidth : Math.min(innerWidth || 1280, 1120) - 64; } catch { /* keep */ }
    const cols = fams.length > 1 && vw >= 940 ? Math.min(fams.length, 3) : 1;
    const col = (vw - (cols - 1) * 16) / cols;
    const cramped = cols > 1 && lays.some((x) => col / x.bbox.w < 0.62);
    grid.classList.toggle('ht-stack', cramped);
  }

  function draw({ leavesOnly = false } = {}) {
    closePop();
    const animate = !grownOnce;
    grownOnce = true;
    grid.replaceChildren();
    const lines = [];
    lays = fams.map((fam) => layoutFamily(fam, { rtl, lang: l }));
    arrange();
    for (const [fi, fam] of fams.entries()) {
      const lay = lays[fi];
      const title = famTitle(fam);
      const svg = treeSvg(lay, { animate, label: title });
      if (leavesOnly) svg.classList.add('ht-fade');
      const stage = h('div', { class: 'ht-stage' }, svg);
      const enlarge = h('button', {
        type: 'button', class: 'btn btn-sm ht-enlarge',
        attrs: { 'aria-label': t('ht.enlargeTree', { tree: title }) },
        on: { click: (e) => openViewer(lay, title, { opener: e.currentTarget }) },
      }, icon('zoomIn', { size: 16 }), h('span', null, t('ht.enlarge')));
      const frame = h('article', {
        class: ['ht-tree', fam.head.id === selected ? 'is-selected' : ''],
        dataset: { head: fam.head.id },
        attrs: { 'aria-labelledby': `ht-t-${fam.index}` },
      },
      h('div', { class: 'ht-frame ht-sky' },
        h('header', { class: 'ht-banner' },
          h('h3', { id: `ht-t-${fam.index}`, class: 'ht-name' }, title),
          h('p', { class: 'ht-count' }, t('ht.counts', { men: plural('ht.men', fam.stats.men), women: plural('ht.women', fam.stats.women) })),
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
        openPop(stage, el, itemOf(lay, el), fam);
      });
      svg.addEventListener('keydown', (e) => {
        const el = e.target.closest?.('[data-k]');
        if (!el || (e.key !== 'Enter' && e.key !== ' ')) return;
        e.preventDefault();
        openPop(stage, el, itemOf(lay, el), fam, { focus: true });
      });
      grid.appendChild(frame);
      lines.push(t('ht.summary', {
        tree: title,
        generations: plural('ht.gens', fam.stats.gens),
        men: plural('ht.men', fam.stats.men),
        women: plural('ht.women', fam.stats.women),
        founder: nameOf(fam.head),
      }));
    }
    summary.replaceChildren(...lines.map((x) => h('p', null, x)));
    hint.textContent = narrow() ? t('ht.hintTap') : t('ht.hintClick');
  }

  draw();
  // Once in the page: the real column width decides side by side vs one per row (draw() could only estimate it).
  try { requestAnimationFrame(() => { if (grid.isConnected) arrange(); }); } catch { /* no rAF (tests) */ }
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
      document.fonts.ready.then(() => { fontFamily = ''; if (alive && section.isConnected) draw(); });
    }
  } catch { /* ignore */ }
  let resizeTimer = null;
  const onResize = () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { if (section.isConnected) arrange(); }, 150); };
  addEventListener('resize', onResize);
  disposers.push(() => { removeEventListener('resize', onResize); clearTimeout(resizeTimer); });
  // Phone ↔ wide: the hint and the click behaviour follow the width.
  try {
    const mq = matchMedia('(max-width: 700px)');
    const onMq = () => { closePop(); hint.textContent = mq.matches ? t('ht.hintTap') : t('ht.hintClick'); };
    mq.addEventListener('change', onMq);
    disposers.push(() => mq.removeEventListener('change', onMq));
  } catch { /* ignore */ }
  return section;
}
