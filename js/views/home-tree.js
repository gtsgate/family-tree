// Home page family trees (docs/SPEC.md §7.2): one illustrated tree per family branch, in the spirit of a
// traditional family-tree poster — a tapered trunk that carries the founder and the single line of ancestors,
// curved branches, sons who have families of their own as name tags on their branch, and everyone else as a
// leaf with their FIRST name written inside it; each generation in its own colour, each set of brothers one bunch.
// The skeleton is the male line; mothers and wives can be added (each a pill stuck to her husband), and daughters (as
// leaves), in their own colours (and outline/pattern, for colour-blind readers).
//
// What joins what — ONE model for every case (no case has geometry, or a check, of its own):
//   1. Every drawn man is a unit: his shape (his tag in the crown, his band of the trunk, his half of a couple box) has
//      the pills of his drawn wives stuck to its rim, in read order — the man first, then his wives by the order of
//      the marriages (in a row: after his half; on the trunk, where he is the column itself: the first wife on the side
//      read first, the second on the other, then on down its sides). A pill touches its host — no stalk, no gap — with
//      a joint ring (none for a former wife).
//   2. Every piece of wood joins two shapes at ports: a point a little inside the drawn outline, on the side the wood
//      leaves or arrives (portOf, from one table: ATTACH; trunkEdge for the trunk's drawn outline — the feet of a fork's
//      trunks too: rising). Every piece is built by one function, woodBetween, given its two SHAPES and the aim of the
//      wood at each ([shape, aim]: outEnd, inEnd, knotAt, trunkAt, a way in from aimOf) — never a point —: it finds the
//      two ports itself (its ways, WAYS, only bend the curve between them). The rooms kept free in front of a man or a
//      mother (keepWayOut) start at the same port (startOf); a wood's end in a member is his port (endOf).
//   3. A child's wood leaves his mother when she is drawn — from her pill —, else his father's shape: ONE bunch per
//      union (a father and one mother), wherever her pill is, in the crown or on the trunk: her branch out of her pill to
//      ONE knot, then a limb (a son with a family of his own) or a twig (a leaf) from that knot to each child. In the
//      crown, the bunch is placed and tested together, in one search (settle); on the trunk, her branch and knot are
//      made first, beside the trunk under its top (pillKnot), and each of her sons — her leaves a run at a time — is
//      placed by the same search with his wood from that knot, keeping the crown's rules for a bunch and its knot
//      (knotRoom: beyond it, within its fan, nearer it than her pill). Her only child's limb straight out of her pill,
//      her only leaf's twig from a knot KNOT_AIR short of him on her branch (see knotted): a twig is only the last
//      stretch. A limb leaves its knot thinner than the branch that ends there; a limb from the trunk bends into its
//      son as the crown's do (longIn). The exceptions are the trunk itself: the son it goes on through,
//      the trunks of a fork, the «through» couple box (its joint ring drawn as every other: jointRing).
//   4. A man's children are grouped by mother, in the order their sources sit round his rim (from the side read
//      first); within a mother, in birth order.
//   5. One check (r13, tests/home-tree-wood.mjs) holds 1–4 on every layout, with the other wood rules (r1–r12).
// The cases follow from it: a man of the crown and his wives (unite: a capsule, or a bigger tag with the pills round
// it); a man of the trunk and his wives — their pills on the bark beside his name (his name at its own size, as in the
// view without them: their first row beside it where it clears their joints by NAME_AIR, else all of them below it),
// his band of the trunk as tall as they need, the next man's name below it (MAN_GAP), and the sons of the man at the
// top of the trunk growing from their own mother's pill, ONE bunch (her children round the crown on HER side of the
// trunk, in the order of her place on it: those of a higher pill nearer the middle of the crown, of a lower one further
// down its side; the children of no drawn mother, from the cap of the trunk, in the middle — when he has sons by wives
// on both sides, each side of the crown takes its own wives' sons, the fuller side setting the scale, each side shared
// by need as the whole crown is; her leaves sit nearest where their wood starts: her knot's opening, or her only
// leaf her pill); a man whose trunk forks
// (his pills under the crotch, where the feet of the fork's trunks fade into his: FADE); the «through» couple box of
// «شجرة السادة آل البيت» (the trunk goes on through it); a son on a side shoot of the trunk, out of his mother's pill
// on the bark. The wood out of a pill on the bark leaves it level, straight out of its outer end, then rises to the
// crown in a lane of its own: the wood out of a higher pill on the inside, each lower pill's outside it (laneOf) — the
// lane as near the trunk as clears the pills above it on her side, worked out from the curve itself (laneX), so the
// wood out of a lower pill finds its way round theirs.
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
// home.order ("<kind>:<name>") name the special trees ("tree:ahl-al-bayt", below); one the panel does not list (a
// special tree not in the data) is kept in its place by every save of the panel (homeOrderFor).
//
// Trunks: the founder and the single line of sons above him carry their names. A man whose other sons have no children
// does not end the trunk — they hang beside his name as side shoots, and it goes on through the one son whose line does
// (trunkLine); nor do short side families beside a line that goes on long: a son with a family of two generations at
// most and SHORT_MAX people (shortFamily) hangs beside his father's name as a side branch, his children's leaves beyond
// his own on short twigs. Where the man at the top of a trunk has two or more sons with children, each carrying a long
// single line on (FORK_MIN = 4 generations or more before it branches: forkOf), the trunk forks (layoutForked): from the
// top of the base trunk a big trunk rises for each, carrying the names of its line up to where it branches into a
// family, where it grows its own crown by the rules below — or where it forks again the same way (nested forks: a trunk
// carrying trunks, each with its own names, side shoots and crown).
// THE LEADER: where the man at the top of a trunk that does not fork has two or more drawn wives with children on the
// tree («الأمهات والزوجات»), his band of the trunk grows on UP — a leader, a column as wide as the trunk's top, tapering (LEAD_TAPER) — and
// his families grow up it instead of out round one crown: each wife's pill sits ON the leader at the foot of her own
// family's part, her children growing out of it on her side only (a one-sided crown, its fan from just off the
// vertical out to level: LEAD_FAN, the first of LEAD_WAYS that keeps every rule); the wives keep the sides of the rule
// (the first on the side read first, the second on the other, by the order of the marriages) and on each side their
// families stack upward in that order without touching; the two sides interleave; the children of no drawn mother grow
// at the top of the leader as an ordinary crown (layoutLeader: a composition, as a fork's, its parts each laid out as
// a tree of its own, then moved up into place; ONE drawn trunk). Men only, «البنات» only, or one wife with children:
// no leader, the crown round the trunk exactly as before.
// THE CARD: a phone scrolls down, not sideways — EVERY tree's card is fitted to its width (as tall as that needs; the
// drawing never more than CARD_MAX = 1.5× its own size: --ht-maxw), so how big a phone shows it is its width alone
// (phoneScale: 394 px ÷ its width). On a wide screen (css .ht-svg) at most 1.25× its size, a little in from the card's
// edges, and a tree not much taller than wide no taller than the screen; a tree much taller than wide (a long trunk, a
// fork: isTall) scrolls, and opens in the viewer at its foot.
// OPEN (docs/SPEC.md §7.2): the crown below still grows round its centre a little above the fork, so a big family's
// crown is wide and comes down the sides beside the trunk; a crown that sits on the trunk and fills upward in tiers
// («تنمو الشجرة إلى الأعلى») is not built yet — tests/home-tree-wood.mjs crownReport measures it (r14: low, flat) — but
// for a top man with several wives (THE LEADER above), whose families grow up the leader, none below the foot of its
// part. Its parts are still wider than a phone wants (آل محمود: 740–1010 units, its crown round the trunk 640–1240),
// and on the test data slower than that crown (the narrower way given up after its whole search).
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
// Layout (per family, in tree units — the SVG scales to its column): an elliptical fan (a little narrower than tall)
// centred a little above the fork. Generations: 1 = the sons (and daughters) of the man at the top of the trunk, each
// child one more than his father, a wife her husband's; each has its own colour (6 hues, cycled, ordered so that two
// neighbouring generations stay apart for colour-blind readers too: a tag's border and tint, the band behind a bunch,
// a leaf's stem pip, the dot of the header's key «الجيل: ● الأول ● الثاني …») and, not by colour alone, the tags step
// down in size and border weight with the generation, so a father and his son never look alike (leaves keep their
// category colours); screen readers hear the generation in each name («عصام، الجيل الثاني»).
//   The trunk's side shoots (an ancestor's other children — his daughters, a short family beside a long line) and the
// pills of the trunk men's wives on its bark are placed first, beside their names. Every crown item gets an angular sector in proportion to the room it and its descendants need (only
// the room its family may use). The sons of the man at the top of the trunk (the fork groups them: no band) settle,
// with their wives, at the free spot nearest to the fork inside their own sectors: each son of no drawn mother alone;
// of each mother on the trunk, each son with a family of his own alone and her other children a run at a time, all
// from her ONE knot (never past a brother by the same mother already placed). Then, generation by
// generation, all the children one father has on the tree are placed as ONE bunch: side by side in birth order on one
// arc around the crown centre (two staggered rows for a large family, when clearly more compact), as close together as
// their sizes allow, centred as near the father's direction as his sector allows, further out than him. With
// «الأمهات والزوجات», each man and his wives are ONE fused unit (see unite), always read in order: one wife — a capsule in
// two halves, his ALWAYS on the side read first, hers in the wives' gold after it (upright, his half on top, low on the
// side of the crown where hers would face the trunk); several — his tag bigger, each wife a pill stuck to its edge by the
// order of the marriages (the first on the side read first, the second on the other, then above and below; upright low
// on a side: the first above him, the second on his outer side, then below — never first where his own wood comes in,
// from the trunk's side, below him and on his inner side); a married man without children — his leaf and hers a short Y.
// His children are grouped by their mother: one bunch per union, its branch starting in her pill and never passing
// under him or a co-wife (the children of no drawn mother: from his tag). Each bunch settles at the cheapest free
// spot (oriented-box collision tests on spatial grids): the cost is how far it moved out and sideways, plus each son
// who would sit nearer an uncle than his father, plus how much it widens or heightens the tree (phones fit a tree to
// their width: in a tree of up to 110 leaves and tags widening costs far more than growing taller) or hangs it under
// the hill; a soft band behind it is reserved too, with 8 units of clear sky between the bands of two fathers — so
// leaves and tags never overlap each other or the trunk, no one else sits inside or between a set of brothers, and
// cousins never read as brothers. Every layout starts afresh (a second one, once the fonts arrive, is the same).
// The search visits the candidate spots best first: by their least possible cost, each packed only once a cheap estimate
// of how much it grows the tree says it can still win, its wood tested only when no other can beat it. A layout is
// kept while nothing it depends on changes (layoutCached), and phones lay out the trees they do not show yet later.
// Wood: ONE tapered branch from each father (or mother) to a knot at the near side of his bunch (a round joint as wide as the
// branch), then a limb (a son with a family of his own) or a twig (a leaf) to each child, fanning out from the knot —
// each within 70° of the way the branch arrives there (two twigs leaving a knot back to back would read as one line
// through it) — to a point just inside its child and then into him; the sons of the top man grow from the fork up the
// middle and then straight out, each in his own direction — a twig keeping clear of his brothers' limbs where it can (a
// leaf low beside the trunk or beside the crotch: from the trunk's side at its own height, or its top corner, never up
// through the crotch); thickness follows the subtree's weight. A piece into a man ends under the unit he and his wives make;
// the way out of each mother's pill is kept free; no bunch hangs under the hill (a tree wide for its height is laid out
// again on a taller trunk, whose crown has room down the sides: the one a phone shows bigger is kept).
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
// tree of more than 110 leaves and tags searches more coarsely and briefly, a very big one very briefly): a bunch that finds no such spot (a few on the real trees with the options) takes one where its twigs may pass by its own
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
import { specialTrees as resolveSpecialTrees, specialHideKeys, numberText } from '../core/special-trees.js';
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
    'ht.role.wifeOf': 'wife of {name}',
    'ht.role.exWife': 'Former wife of {name}',
    'ht.role.exWifeOf': 'former wife of {name}',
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
    'ht.role.wifeOf': 'زوجة {name}',
    'ht.role.exWife': 'طليقة {name}',
    'ht.role.exWifeOf': 'طليقة {name}',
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

// A special tree's Imams (config.json "specialTrees": the number disc on each one's name, his place in the popover and
// for screen readers) and the line of the fork in the summary.
const AR_IMAMS = ['الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع', 'الثامن', 'التاسع', 'العاشر', 'الحادي عشر', 'الثاني عشر'];
const EN_IMAMS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];
register({
  en: {
    ...Object.fromEntries(EN_IMAMS.map((x, i) => [`hs.imam.${i + 1}`, `The ${x} Imam`])),
    'hs.imamN': 'Imam no. {n}',
    'hs.summary': '{tree}: from {founder}, {men} and {women}.',
    'ht.forkLine': '{from} … {to} ({gens})',
    'ht.forkSummary': 'From {at} the trunk forks into {trunks}: {lines}.',
  },
  ar: {
    ...Object.fromEntries(AR_IMAMS.map((x, i) => [`hs.imam.${i + 1}`, `الإمام ${x}`])),
    'hs.imamN': 'الإمام رقم {n}',
    'hs.summary': '{tree}: تبدأ من {founder}، وتضمّ {men} و{women}.',
    'ht.forkLine': '{from} … {to} ({gens})',
    'ht.forkSummary': 'ومن {at} يتفرّع الجذع إلى {trunks}: {lines}.',
  },
});
registerPlural('ht.trunks', ['{n} trunk', '{n} trunks'],
  { zero: 'لا جذوع', one: 'جذع واحد', two: 'جذعين', few: '{n} جذوع', many: '{n} جذعاً', other: '{n} جذع' });

/** «الإمام الرابع» / "The fourth Imam" (the screen-reader label and the popover's role line). */
export function imamRole(n) {
  return n >= 1 && n <= AR_IMAMS.length ? t(`hs.imam.${n}`) : t('hs.imamN', { n });
}
/** An Imam's number on his disc: Arabic-Indic digits in Arabic (١ … ١١), Western digits in English. */
export const imamNumber = (n, l = currentLang()) => numberText(n, l);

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
  for (const fam of fams) buildFamily(graph, fam, show);
  return fams;
}

/** A divorce with no children: the wife is not drawn or counted in her former husband's family. */
const leftTheFamily = (graph, u) => !!u && u.status === 'divorced' && !(graph.childrenOfUnion(u.id) || []).length;

function buildFamily(graph, fam, show, { through = null } = {}) {
  const visited = new Set();
  const women = new Set();
  let gens = 0;

  // Everyone in the family's circle, for the counts (independent of the options). A special tree's line passes
  // through the daughters of `through` (فاطمة): her children are the line's (its men: the ones it draws, counted once
  // the tree is grown — a family's in familyTrees).
  const walk = [[fam.head, 1]];
  const seen = new Set();
  while (walk.length) {
    const [p, depth] = walk.pop();
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    gens = Math.max(gens, depth);
    for (const c of graph.children(p.id) || []) {
      if (c.gender === 'm') walk.push([c, depth + 1]);
      else if (c.gender === 'f') {
        women.add(c.id);
        if (through?.has(c.id)) walk.push([c, depth + 1]);
      }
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
   * the option, daughters) and his wives (`wives`, with the option), skipping `skip` (a Set of ids: the trunk son, or
   * the sons whose own trunks fork from his). Wives are the same generation as their husband, so they are not among
   * his children: the layout puts each one beside him.
   */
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
        // fused unit, with or without children (the keeper: «they should follow the same pattern»)
        const it = sub.kids.length || sub.wives.length ? { kind: 'tag', p: c, cat: 'man', rel: J, children: sub.kids } : { kind: 'leaf', p: c, cat: 'man', rel: J };
        if (sub.wives.length) it.wives = sub.wives;
        it.mother = mother;
        kids.push(it);
      } else if (c.gender === 'f' && show.daughters) {
        kids.push({ kind: 'leaf', p: c, cat: 'daughter', rel: J, mother });
      } // a child with no gender recorded yet (a nameless placeholder) is not drawn
    };
    const isMan = J.gender !== 'f';
    for (const u of graph.unionsOf(J.id) || []) {
      const partner = (u.partners || []).map((id) => graph.person(id)).find((q) => q && q.id !== J.id) || null;
      // Mothers and wives are one option and one colour; a divorced wife with no children from that marriage is
      // left out (she is no longer part of this family's tree).
      let wife = null;
      if (isMan && partner && partner.gender !== 'm' && show.wives && !leftTheFamily(graph, u)) {
        // (a divorced mother stays on the tree — her children's branch grows from her — named as his former wife)
        wife = { kind: 'leaf', p: partner, cat: 'wife', rel: J, divorced: u.status === 'divorced' };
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
    const chain = trunkLine(graph, start, { through, ...opts });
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
      const t = { kind: 'trunk', cat: 'man', p: chain[i], index: i, top: i === chain.length - 1, wives, children: crown || kids.map((k) => sideShoot(graph, k)) };
      fuseUnit(t);
      node.trunk[i] = t;
      const items = [...t.wives, ...(crown ? [] : t.children)];
      if (items.length) node.side.push({ person: chain[i], index: i, items });
      return t;
    };
    node.trunk = [];
    for (let i = 0; i < chain.length - 1; i++) unit(i, familyOf(chain[i], new Set([chain[i + 1].id])));
    const forks = forkOf(graph, top, { through });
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
  if (through) fam.stats.men = drawnMen(fam);
}

/**
 * The men a tree draws — its trunks' men and the husbands of their couple boxes, its side shoots, its crowns, its
 * forks' — whatever the options (they add only women): a special tree's count of men.
 */
function drawnMen(fam) {
  const men = new Set();
  const add = (p) => { if (p && p.gender === 'm') men.add(p.id); };
  const crown = (items) => { for (const it of items || []) { add(it.p); crown(it.children); } };
  const walk = (f) => {
    for (const p of f.chain || []) { add(p); add(f.husbands?.get(p.id)); }
    for (const s of f.side || []) for (const it of s.items || []) { add(it.p); for (const x of it.shoots || []) add(x.p); }
    crown(f.items);
    for (const k of f.forks || []) walk(k);
  };
  walk(fam);
  return men.size;
}

/**
 * A short family does not end a trunk that goes on long: a son with children, but few — two generations at most
 * (he and his children: none of them has a child) and at most SHORT_MAX people, he included (whatever the options:
 * daughters count). Beside his father's name on the trunk he is a side branch: his leaf, his children beyond him on a
 * short twig.
 */
export const SHORT_MAX = 4;
export function shortFamily(graph, s) {
  const kids = graph.children(s.id) || [];
  return kids.length > 0 && kids.length + 1 <= SHORT_MAX && kids.every((c) => !hasChildren(graph, c));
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
const hasChildren = (graph, p) => (graph.children(p.id) || []).length > 0;
export function trunkLine(graph, start, { through = null, crowned = false } = {}) {
  const chain = [start];
  let split = -1;
  for (let guard = 0; guard < 400; guard++) {
    const m = chain[chain.length - 1];
    const sons = sonsOf(graph, m.id);
    let next = through ? (graph.children(m.id) || []).find((c) => c && through.has(c.id)) || null : null;
    if (!next) {
      const going = sons.length > 1 ? sons.filter((s) => hasChildren(graph, s)) : sons;
      // (… or the one whose line goes on LONG — FORK_MIN generations or more, as for a fork — his brothers' families
      // all short: they hang beside him as side branches)
      const long = going.length > 1 ? going.filter((s) => !shortFamily(graph, s)) : going;
      next = long.length === 1 && (going.length === 1 || trunkLine(graph, long[0], { through }).length >= FORK_MIN) ? long[0] : null;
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
export function forkOf(graph, top, { through = null } = {}) {
  const going = sonsOf(graph, top.id).filter((s) => hasChildren(graph, s) && !shortFamily(graph, s));
  if (going.length < 2) return null;
  return going.every((s) => trunkLine(graph, s, { through }).length >= FORK_MIN) ? going : null;
}

/**
 * Every drawn man and his wives are ONE unit (see the header): a married man in the crown is a name tag — with or
 * without children of his own on the tree — carrying each wife as a pill fused to his tag (kind 'pill'), marked
 * `fused` (her husband); a man of the trunk (a TrunkMan: his band of the trunk is his shape) carries his wives' pills
 * on the bark beside his name. His children are grouped by their mother, in the order of the places of the mothers'
 * pills round his rim, read from the side read first (aroundKey: in the crown the first wife on the side read first,
 * the children of no drawn mother at his own tag, the second wife on the other side, any further one above or below
 * him; on the trunk, the first wife's row on the side read first from the lowest up, his own line, then the other
 * side's from the top down): each group is one bunch. Within a group, birth order.
 */
export const wifeSlot = (i) => aroundKey('tag', wifeSlots('tag', Math.max(2, i + 1))[i]); // (0: the side read first, 2: the other side, 1: his middle)
function fuseUnit(host) {
  const hostKind = host.kind === 'trunk' ? 'seg' : 'tag';
  const ws = host.wives || [];
  const slots = wifeSlots(hostKind, Math.max(hostKind === 'tag' ? 2 : 1, ws.length));
  for (const w of ws) {
    w.fused = host;
    w.kind = 'pill';
  }
  if (host.children) {
    const pos = (c) => { const i = ws.indexOf(c.mother); return aroundKey(hostKind, i < 0 ? null : slots[i]); };
    const sorted = host.children.map((ch, i) => ({ ch, i, k: pos(ch) })).sort((a, b) => a.k - b.k || a.i - b.i).map((x) => x.ch);
    // (the same array: the crown of the man at the top of the trunk is fam.items)
    host.children.splice(0, host.children.length, ...sorted);
    for (const c of host.children) if (c.kind === 'tag') fuseUnit(c);
  }
}

/** A man's children grouped by their mother (see fuseUnit): [{mother: wife item | null, kids}], in order. */
export function motherGroups(it) {
  const out = [];
  for (const c of it.lorder || it.children || []) {
    const m = c.mother && (it.wives || []).includes(c.mother) ? c.mother : null;
    const last = out[out.length - 1];
    if (last && last.mother === m) last.kids.push(c); else out.push({ mother: m, kids: [c] });
  }
  return out;
}

/**
 * Is this family drawn as an illustrated tree on the home page? Only when its male line has a crown: a single line of
 * men would be a bare trunk, so such a family is named in the «عائلات أخرى» line instead (independent of the options).
 */
export const hasCrown = (fam) => !!fam?.crown;

/**
 * A trunk man's other son beside his name is a leaf (a side shoot); with a short family (shortFamily), a side branch:
 * his children (`shoots`, leaves) beyond him on a short twig. (Through a daughter, a longer family is not drawn there.)
 */
function sideShoot(graph, item) {
  const it = { kind: 'leaf', p: item.p, cat: item.cat, rel: item.rel, mother: item.mother };
  if (item.children?.length && shortFamily(graph, item.p)) it.shoots = item.children.map((c) => ({ kind: 'leaf', p: c.p, cat: c.cat, rel: c.rel }));
  return it;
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
 * true, stats: {men, women, gens} — its line's: the men it draws, the women counted like a family's through the
 * daughters of "through" }, in config
 * order (homeView places them: home.order, else first).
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
// A part of a leader (layoutLeader): its crown on its wife's side only, from a little off the vertical to level with its
// centre (LEAD_FAN); the leader kept LEAD_AIR clear of everything of the part but its pill. Its crown is laid out the
// first of LEAD_WAYS that places every bunch with every rule kept (else the one that waives fewest): kx, its ellipse
// (narrower: the crown grows up the leader rather than out — the narrowest first, a round one last, for a crowded
// family only); rise, her pill at least this far below the crown's centre
// (the wood out of it rises into the crown); off, the crown centred at the leader's edge rather than on its axis (more
// room beside the leader); once, only the first way of drawing the sectors (see layoutFamily: the next way is the retry);
// quit, it gives up at the first bunch that finds no spot keeping every rule (LEAD_QUIT: the next way follows at once).
// A mother's knot (her branch's end, her children's twigs fanning out of it) LEAD_KNOT × the rise up the leader (a small
// crown's: no more than half its radius).
const LEAD_FAN = [8 * DEG, 92 * DEG];
const LEAD_WAYS = [{ kx: 0.75, rise: 80, once: true, quit: true }, { kx: 0.85, rise: 30, off: true }, { kx: 1, rise: 30, off: true }];
const LEAD_QUIT = { quit: true };
const LEAD_AIR = 3;
const LEAD_KNOT = 1.7;
const RING_STEP = 44; // spacing between generations (tree units) when sizing the sectors
const LEAF_FS = 11;
const TAG_FS = 12.5;
const TRUNK_FS = 16;
const TRUNK_FS2 = 12.5;
const GAP = 5;
// The viewBox: the drawing's own bounds (leaves, tags, bands, wood, the trunk's roots) and PAD around them (a focus or
// «is-me» ring), the ground GROUND units below the foot of the trunk.
const PAD = 8;
// Special trees: an Imam's number disc (the room it takes beside a name, at 12.5px), a couple box on the trunk (its
// height), the root's honorific under his name (its type size).
const NUM_W = 17;
const NUM_R = 7;
const COUPLE_H = 24;
const LONG_TRUNK = 8; // (a trunk of this many names or more is a long one: see layoutOnce's names)
const SUB_FS = 9.5;
const GROUND = 22;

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

/** Oriented box (centre, size, angle) with its bbox for SAT tests (its corners and axes on demand). */
class Box {
  constructor(cx, cy, w, hh, ang) {
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    const hx = w / 2;
    const hy = hh / 2;
    const ex = Math.abs(hx * c) + Math.abs(hy * s);
    const ey = Math.abs(hx * s) + Math.abs(hy * c);
    this.cx = cx; this.cy = cy; this.hx = hx; this.hy = hy; this.c = c; this.s = s;
    this.minX = cx - ex; this.maxX = cx + ex; this.minY = cy - ey; this.maxY = cy + ey;
    this.p = null;
  }
  get pts() {
    const { cx, cy, hx, hy, c, s } = this;
    return (this.p ||= [[cx - hx * c + hy * s, cy - hx * s - hy * c], [cx + hx * c + hy * s, cy + hx * s - hy * c], [cx + hx * c - hy * s, cy + hx * s + hy * c], [cx - hx * c - hy * s, cy - hx * s + hy * c]]);
  }
  get axes() { return [[this.c, this.s], [-this.s, this.c]]; }
}
const obb = (cx, cy, w, hh, ang = 0) => new Box(cx, cy, w, hh, ang);
/** The distance from a point to an oriented box (0 inside). */
function pointGap(p, b) {
  const dx = p[0] - b.cx;
  const dy = p[1] - b.cy;
  const u = Math.abs(dx * b.c + dy * b.s) - b.hx;
  const v = Math.abs(-dx * b.s + dy * b.c) - b.hy;
  return Math.hypot(Math.max(0, u), Math.max(0, v));
}
/** Do two oriented boxes overlap (touching does not count)? Separating axes: the four edge normals. */
function collide(a, b) {
  if (a.maxX <= b.minX || b.maxX <= a.minX || a.maxY <= b.minY || b.maxY <= a.minY) return false;
  const tx = b.cx - a.cx;
  const ty = b.cy - a.cy;
  // (a's axes: (c, s), (−s, c); b's likewise)
  const ac = a.c; const as = a.s; const bc = b.c; const bs = b.s;
  const cc = Math.abs(ac * bc + as * bs); // |a.u · b.u| = |a.v · b.v|
  const cs = Math.abs(ac * bs - as * bc); // |a.u · b.v| = |a.v · b.u|
  if (Math.abs(tx * ac + ty * as) >= a.hx + b.hx * cc + b.hy * cs) return false;
  if (Math.abs(-tx * as + ty * ac) >= a.hy + b.hx * cs + b.hy * cc) return false;
  if (Math.abs(tx * bc + ty * bs) >= b.hx + a.hx * cc + a.hy * cs) return false;
  if (Math.abs(-tx * bs + ty * bc) >= b.hy + a.hx * cs + a.hy * cc) return false;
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

/** A binary min-heap of values by numeric keys (ties: first in, first out). */
class Heap {
  constructor() { this.k = []; this.v = []; this.s = []; this.n = 0; }
  get size() { return this.k.length; }
  peekKey() { return this.k[0]; }
  clear() { this.k.length = 0; this.v.length = 0; this.s.length = 0; }
  less(i, j) { return this.k[i] < this.k[j] || (this.k[i] === this.k[j] && this.s[i] < this.s[j]); }
  swap(i, j) { for (const a of [this.k, this.v, this.s]) { const t = a[i]; a[i] = a[j]; a[j] = t; } }
  push(key, val) {
    let i = this.k.length;
    this.k.push(key); this.v.push(val); this.s.push(this.n++);
    while (i > 0) { const p = (i - 1) >> 1; if (!this.less(i, p)) break; this.swap(i, p); i = p; }
  }
  pop() {
    const top = this.v[0];
    const last = this.k.length - 1;
    this.swap(0, last);
    this.k.pop(); this.v.pop(); this.s.pop();
    for (let i = 0; ;) {
      const a = 2 * i + 1;
      const b = a + 1;
      let m = i;
      if (a < this.k.length && this.less(a, m)) m = a;
      if (b < this.k.length && this.less(b, m)) m = b;
      if (m === i) break;
      this.swap(i, m); i = m;
    }
    return top;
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
/** The distance from a point to a polyline. */
function lineGap(p, pts) {
  if (pts.length === 1) return Math.hypot(p[0] - pts[0][0], p[1] - pts[0][1]);
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const t = clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    best = Math.min(best, Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy));
  }
  return best;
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

// ---------------------------------------------------------------------------------------------------------------------
// ONE RULE FOR EVERY CONNECTION (see the header): every drawn man is a unit — his shape with his wives' pills stuck to
// its rim — and every piece of wood joins two shapes at their ports. The numbers of every attachment live here, once.
/**
 * The attachment constants (and nowhere else):
 *   BOX_DEPTH — a piece leaving a pill (or a couple's half) starts this far inside its edge (the core: w/2 − h/2 across,
 *     h/2 − BOX_DEPTH up and down); TAG_IN — a limb ends this far inside its son's tag;
 *   SEG_DEPTH — a piece leaving the trunk starts at least this far inside its drawn outline; BITE — a wife's pill on the
 *     trunk lies this far over the bark (touching it, no seam); ROW_GAP — between pills side by side or one above the
 *     other; SIDE_LINE — how far out (× the trunk's width) a side shoot leaves the trunk, at most; CORNER.y — the height
 *     of the trunk's top corner socket; CAP — the socket of the top man's sons in the cap of the trunk (line × width
 *     out, at y); TIP — a side branch's twigs leave its tag / leaf this far along it, KNOT_PAST — its knot just past its
 *     tip; BARK_DIR — the way out of the bark (σ, BARK_DIR): out first, then up; NAME_AIR — the bark left
 *     clear between a trunk man's name and the rings of his wives' pills beside it (a name that, at its own size, would
 *     not keep it has his pills below it instead: see layNames); JOINT_R — that ring, where a wife is joined to her
 *     husband (none for a former wife);
 *     MAN_GAP — between the pills of two men of the trunk (their units: as far apart as any two tags); KNOT_AIR — a knot
 *     lies this far (and its branch's half-width) short of the children its twigs reach (see knotOf, knotted);
 *     STALK — the widths (where it leaves → where it arrives) of a stalk from the bark (a side shoot's, a low leaf's of
 *     the first generation); SHOOT — of a side branch's twigs.
 */
export const ATTACH = {
  BOX_DEPTH: 4, TAG_IN: 3, SEG_DEPTH: 0.5, BITE: 1.5, ROW_GAP: 2, SIDE_LINE: 0.42, CORNER: { y: 5 },
  CAP: { line: 0.18, y: 24 }, TIP: { tag: 0.92, leaf: 0.8 }, KNOT_PAST: 3, BARK_DIR: -0.3, NAME_AIR: 6,
  MAN_GAP: 6, JOINT_R: 3.3, KNOT_AIR: 8, STALK: [3.2, 1.1], SHOOT: [1.9, 1.0],
};

/**
 * The drawn outline of a trunk, of one of four kinds: 'plain' (a tree with no fork: narrow at its rounded top, flared at
 * its foot), 'base' (the base of a fork: its top a collar under the fork's feet), 'fork' (a trunk of a fork: a column,
 * rounded at its top) and 'carrier' (a trunk of a fork that forks again: a column with a collar at its top).
 * → { kind, W, H, d(), column(x, y, G), rising(from, x, y, G, s0, s1), half(y) }: d — the outline ('plain', 'base'), at
 * the trunk's own place; column — the column of a trunk of a fork whose top is at (x, y), its foot at −G; rising — that
 * trunk whole, its feet standing in the trunk it rises from;
 * half(y) — the outline's half-width at height y (its own coordinates: axis x = 0, top y = 0), from a table.
 * up (a 'plain' trunk only): a LEADER — the trunk goes on up, a column as wide as its top, `up` units higher, where
 * its rounded top is (see layoutLeader); upTop, its half-width there (it tapers straight up to it — to neckY, if given,
 * and straight up from there: the leader's neck), else none.
 */
export function trunkEdge(kind, W, H, up = 0, upTop = null, neckY = null) {
  const P = (x, y) => `${r1(x)} ${r1(y)}`;
  const d = () => {
    if (kind === 'column') {
      // (the trunk of the crown of the children of no drawn mother on top of a leader: the leader itself, as wide as
      // the trunk's top all the way down — see layoutLeader)
      const top = W / 2 * 0.7;
      return `M${r1(-top)} 4L${r1(-top)} ${r1(H + 2)}L${r1(top)} ${r1(H + 2)}L${r1(top)} 4Q0 ${r1(-top * 0.35)} ${r1(-top)} 4Z`;
    }
    if (kind === 'plain') {
      const tw2 = W / 2;
      const top = tw2 * 0.7;
      // (a leader: the column rises straight from the top of the trunk, its rounded top `up` higher — upTop, its
      // half-width there: it tapers)
      const y0 = 4 - up;
      if (up && upTop !== null) {
        const tt = upTop;
        const neck = neckY !== null && neckY > y0 && neckY < 4;
        return [
          `M${r1(-tt)} ${r1(y0)}`,
          ...(neck ? [`L${r1(-tt)} ${r1(neckY)}`] : []),
          `L${r1(-top)} 4`,
          `C${r1(-tw2 * 0.86)} ${r1(H * 0.3)} ${r1(-tw2 * 0.92)} ${r1(H * 0.62)} ${r1(-tw2 * 1.06)} ${r1(H * 0.84)}`,
          `C${r1(-tw2 * 1.3)} ${r1(H * 0.96)} ${r1(-tw2 * 1.75)} ${r1(H)} ${r1(-tw2 * 1.9)} ${r1(H + 2)}`,
          `L${r1(tw2 * 1.9)} ${r1(H + 2)}`,
          `C${r1(tw2 * 1.75)} ${r1(H)} ${r1(tw2 * 1.3)} ${r1(H * 0.96)} ${r1(tw2 * 1.06)} ${r1(H * 0.84)}`,
          `C${r1(tw2 * 0.92)} ${r1(H * 0.62)} ${r1(tw2 * 0.86)} ${r1(H * 0.3)} ${r1(top)} 4`,
          ...(neck ? [`L${r1(tt)} ${r1(neckY)}`] : []),
          `L${r1(tt)} ${r1(y0)}`,
          `Q0 ${r1(y0 - tt * 0.6)} ${r1(-tt)} ${r1(y0)}Z`,
        ].join('');
      }
      return [
        `M${r1(-top)} ${r1(y0)}`,
        ...(up ? [`L${r1(-top)} 4`] : []),
        `C${r1(-tw2 * 0.86)} ${r1(H * 0.3)} ${r1(-tw2 * 0.92)} ${r1(H * 0.62)} ${r1(-tw2 * 1.06)} ${r1(H * 0.84)}`,
        `C${r1(-tw2 * 1.3)} ${r1(H * 0.96)} ${r1(-tw2 * 1.75)} ${r1(H)} ${r1(-tw2 * 1.9)} ${r1(H + 2)}`,
        `L${r1(tw2 * 1.9)} ${r1(H + 2)}`,
        `C${r1(tw2 * 1.75)} ${r1(H)} ${r1(tw2 * 1.3)} ${r1(H * 0.96)} ${r1(tw2 * 1.06)} ${r1(H * 0.84)}`,
        `C${r1(tw2 * 0.92)} ${r1(H * 0.62)} ${r1(tw2 * 0.86)} ${r1(H * 0.3)} ${r1(top)} 4`,
        ...(up ? [`L${r1(top)} ${r1(y0)}`] : []),
        `Q0 ${r1(-top * 0.35 - up)} ${r1(-top)} ${r1(y0)}Z`,
      ].join('');
    }
    if (kind === 'base') {
      const hb = W / 2;
      const top = hb * 1.12;
      return [
        `M${P(-top, -3)}`,
        `C${P(-top, H * 0.3)} ${P(-hb * 0.98, H * 0.5)} ${P(-hb * 1.08, H * 0.84)}`,
        `C${P(-hb * 1.14, H * 0.95)} ${P(-hb * 1.25, H)} ${P(-hb * 1.36, H + 2)}`,
        `L${P(hb * 1.36, H + 2)}`,
        `C${P(hb * 1.25, H)} ${P(hb * 1.14, H * 0.95)} ${P(hb * 1.08, H * 0.84)}`,
        `C${P(hb * 0.98, H * 0.5)} ${P(top, H * 0.3)} ${P(top, -3)}Z`,
      ].join('');
    }
    return `M${P(-W * FOOT / 2, H)}${column(0, 0, -H).join('')}Z`;
  };
  const h = H;
  const column = (x, y, G) => {
    const c = W / 2 * 1.12;
    return kind === 'carrier' ? [
      `C${P(x - W * 0.49, y + h * 0.5)} ${P(x - c, y + h * 0.3)} ${P(x - c, y - 3)}`,
      `L${P(x + c, y - 3)}`,
      `C${P(x + c, y + h * 0.3)} ${P(x + W * 0.49, y + h * 0.5)} ${P(x + W * FOOT / 2, -G)}`,
    ] : [
      `C${P(x - W * 0.47, y + h * 0.6)} ${P(x - W * 0.4, y + h * 0.22)} ${P(x - W * 0.32, y + 8)}`,
      `C${P(x - W * 0.26, y - W * 0.1)} ${P(x + W * 0.26, y - W * 0.1)} ${P(x + W * 0.32, y + 8)}`,
      `C${P(x + W * 0.4, y + h * 0.22)} ${P(x + W * 0.47, y + h * 0.6)} ${P(x + W * FOOT / 2, -G)}`,
    ];
  };
  // (the half-width table: the outline as a polygon, its width at every unit of height)
  const poly = outlinePoly(d());
  let y0 = Infinity; let y1 = -Infinity;
  for (const [, y] of poly) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const lo = Math.ceil(y0);
  const tab = [];
  for (let y = lo; y <= Math.floor(y1); y++) {
    let a = Infinity; let b = -Infinity;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [p, q] = [poly[j], poly[i]];
      if ((p[1] - y) * (q[1] - y) > 0 || p[1] === q[1]) continue;
      const x = p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]);
      a = Math.min(a, x); b = Math.max(b, x);
    }
    tab.push(b > a ? (b - a) / 2 : 0);
  }
  const half = (y) => {
    if (!tab.length || y < lo) return 0;
    const k = y - lo;
    if (k >= tab.length - 1) return tab[tab.length - 1];
    const i = Math.floor(k);
    return tab[i] + (tab[i + 1] - tab[i]) * (k - i);
  };
  /**
   * A trunk of a fork ('fork', 'carrier') whole, its top at (x, y): its feet stand in the trunk it rises from (`from`: that
   * trunk's outline) at s0 … s1, FADE deep — never beyond its drawn edge there, less SEG_DEPTH, as any other piece that
   * leaves a trunk —, curve up to its column at −G (the crotch), then the column.
   */
  /** Where its feet stand in the trunk below (from) at s0 … s1: never beyond that trunk's drawn edge, less SEG_DEPTH. */
  const feet = (from, s0, s1) => {
    const m = from.half(FADE) - ATTACH.SEG_DEPTH;
    return [clamp(s0, -m, m), clamp(s1, -m, m)];
  };
  const rising = (from, x, y, G, s0, s1) => {
    const [f0, f1] = feet(from, s0, s1);
    return [
      `M${P(f0, FADE)}`,
      `C${P(f0, -G * 0.3)} ${P(x - W * FOOT / 2, -G * 0.55)} ${P(x - W * FOOT / 2, -G)}`,
      ...column(x, y, G),
      `C${P(x + W * FOOT / 2, -G * 0.55)} ${P(f1, -G * 0.3)} ${P(f1, FADE)}Z`,
    ].join('');
  };
  return { kind, W, H, up, d, column, rising, feet, half, y0, y1 };
}
/** An outline of absolute M / L / C / Q commands as a polygon (each curve in 24 steps). */
function outlinePoly(d) {
  const toks = d.match(/[MLCQZ]|-?\d*\.?\d+(?:e-?\d+)?/g);
  const P = [];
  let cmd = '';
  let cur = [0, 0];
  for (let i = 0; i < toks.length;) {
    if (/[MLCQZ]/.test(toks[i])) { cmd = toks[i++]; if (cmd === 'Z') continue; }
    const num = () => Number(toks[i++]);
    if (cmd === 'M' || cmd === 'L') { cur = [num(), num()]; P.push(cur); } else if (cmd === 'C') {
      const c = [cur, [num(), num()], [num(), num()], [num(), num()]];
      for (let k = 1; k <= 24; k++) P.push(bezAt(c, k / 24));
      cur = c[3];
    } else if (cmd === 'Q') {
      const q = [num(), num()]; const e = [num(), num()];
      for (let k = 1; k <= 24; k++) { const t = k / 24; const m = 1 - t; P.push([m * m * cur[0] + 2 * m * t * q[0] + t * t * e[0], m * m * cur[1] + 2 * m * t * q[1] + t * t * e[1]]); }
      cur = e;
    } else i++;
  }
  return P;
}

/** The widest wood a box (a pill, a couple's half) lets out: its height less BOX_DEPTH above and below (at least 4). */
export function apertureOf(S) {
  return Math.max(4, S.h - 2 * ATTACH.BOX_DEPTH);
}
/**
 * The port of a shape — where a piece of wood leaves it (role 'out') or reaches it ('in'): a point a little inside its
 * drawn outline, on the side the wood leaves from or arrives at. ONE function for every joint of the tree, from ONE
 * table (ATTACH). S, the shape:
 *   {k: 'box', x, y, w, h} — a tag, a pill, a couple's half. out: on the ray from its centre along aim.dir, clipped to
 *     its core (w/2 − h/2 across, h/2 − BOX_DEPTH up and down) — a man's own tag (S.centre): its centre; in: given
 *     aim.from (where the wood comes from), the point of the box BOX_DEPTH inside its edge nearest it, else TAG_IN
 *     inside its edge against aim.dir (the way in) — no way in (a twig from the trunk): its centre.
 *   {k: 'leaf', base} — in: its stem.
 *   {k: 'knot', at} — a knot (the round joint where a branch ends and its twigs begin; or the far end of a short stub
 *     tried out of a father): its centre, either way.
 *   {k: 'tip', base, axis, L, tag} — out (a side branch's twigs): TIP of the way along it.
 *   {k: 'seg', edge, W, half} — the trunk (a trunk man's band of it). out: aim.side (σ) at aim.y — SIDE_LINE × W out,
 *     never closer than SEG_DEPTH to its drawn edge; aim.cap (the top man's sons: x along the cap, at CAP.y).
 * → [x, y]
 */
export function portOf(S, aim, role) {
  const A = ATTACH;
  if (S.k === 'box') {
    if (role === 'out') {
      if (S.centre || !aim?.dir) return [S.x, S.y];
      const d = aim.dir;
      const kx = Math.max(0, S.w / 2 - S.h / 2);
      const ky = Math.max(0, S.h / 2 - A.BOX_DEPTH);
      const k = Math.min(Math.abs(d[0]) > 1e-6 ? kx / Math.abs(d[0]) : Infinity, Math.abs(d[1]) > 1e-6 ? ky / Math.abs(d[1]) : Infinity);
      return [S.x + d[0] * k, S.y + d[1] * k];
    }
    if (aim?.from) {
      const hx = Math.max(0, S.w / 2 - A.BOX_DEPTH);
      const hy = Math.max(0, S.h / 2 - A.BOX_DEPTH);
      return [clamp(aim.from[0], S.x - hx, S.x + hx), clamp(aim.from[1], S.y - hy, S.y + hy)];
    }
    if (!aim?.dir) return [S.x, S.y];
    return [S.x + aim.dir[0] * -(S.h / 2 - A.TAG_IN), S.y + aim.dir[1] * -(S.h / 2 - A.TAG_IN)];
  }
  if (S.k === 'leaf') return S.base;
  if (S.k === 'knot') return S.at;
  if (S.k === 'tip') return [S.base[0] + S.axis[0] * (S.L * (S.tag ? A.TIP.tag : A.TIP.leaf)), S.base[1] + S.axis[1] * (S.L * (S.tag ? A.TIP.tag : A.TIP.leaf))];
  // the trunk
  const inside = (y) => Math.max(0, S.edge.half(y) - A.SEG_DEPTH);
  if (aim.cap !== undefined) {
    const x = aim.cap * S.W * A.CAP.line;
    const m = inside(A.CAP.y);
    return [x > m ? m : x < -m ? -m : x, A.CAP.y];
  }
  return [aim.side * Math.min(S.W * A.SIDE_LINE, inside(aim.y)), aim.y];
}

/**
 * The places of a man's wives round his shape, in the order of the marriages (see unite and placeAround):
 *   'tag' (a name tag, as read): one wife — the other side (his half is read first); several — the first on the side read
 *     first, the second on the other side, then above him, below him, above, …;
 *   'tag' upright: one — below him; several — above, his outer side, below, his inner side, above, below, … (his own
 *     wood comes in from the trunk's side, below him and on his inner side: those places are the last taken);
 *   'seg' (the trunk: he is the column itself) — wife i on the side read first if i is even, else the other side, in
 *     row ⌊i/2⌋ from his name down. → [{side: 'first' | 'other' | 'T' | 'B' | 'out' | 'in', row}]
 */
export function wifeSlots(hostKind, n, { upright = false } = {}) {
  const out = [];
  for (let i = 0; i < n; i++) {
    if (hostKind === 'seg') out.push({ side: i % 2 ? 'other' : 'first', row: Math.floor(i / 2) });
    else if (!upright) out.push({ side: n === 1 ? 'other' : i === 0 ? 'first' : i === 1 ? 'other' : i % 2 === 0 ? 'T' : 'B', row: 0 });
    else out.push({ side: n === 1 ? 'B' : i < 4 ? ['T', 'out', 'B', 'in'][i] : i % 2 === 0 ? 'T' : 'B', row: 0 });
  }
  return out;
}
/**
 * Where a wife's place lies round the rim of her husband's shape, from the far end of the side read first: the order of
 * his children's groups (by their mothers) round him. 'tag' — 0 the side read first, 1 his middle (no drawn mother,
 * above, below), 2 the other side; 'seg' — the side read first row r: −(1 + r), his own line (no drawn mother) 0, the
 * other side row r: 1 + r. (slot: one of wifeSlots', or null — no drawn mother.)
 */
export function aroundKey(hostKind, slot) {
  if (!slot) return hostKind === 'seg' ? 0 : 1;
  if (hostKind === 'seg') return slot.side === 'first' ? -(1 + slot.row) : 1 + slot.row;
  return slot.side === 'first' ? 0 : slot.side === 'other' ? 2 : 1;
}

/**
 * The sizes of a unit's parts — ONE rule per kind of host (see placeAround). host: {text, fs, w, h, depth} — his tag (its
 * size as a lone man's, changed here); ws: his wives' pills ({text}: sized here).
 *   'tag', one wife: a capsule — his half 5 narrower, hers as tall, its type 1.5 smaller;
 *   'tag', several: his tag bigger (type +1, 8 taller, wider padding), each wife a smaller pill (type 3 smaller, at least
 *     10; 0.8 of his generation's height);
 *   'seg' (the trunk): the pills of the crown's several wives at the first generation — the trunk men are drawn above
 *     it —, each side's pills one width (its widest: see placeAround).
 */
export function sizeAround(hostKind, host, ws) {
  if (hostKind === 'seg') {
    const { fs, h } = tagSize(1);
    for (const w of ws) {
      w.fs = Math.max(10, fs + 1 - 3);
      w.h = Math.round(h * 0.8);
      w.w = textWidth(w.text, w.fs) + 16;
    }
    return;
  }
  if (ws.length === 1) {
    // (the halves of a capsule: a little less padding on the edge they share)
    host.w -= 5;
    ws[0].fs = host.fs - 1.5;
    ws[0].w = textWidth(ws[0].text, ws[0].fs) + 14;
    ws[0].h = host.h;
    return;
  }
  host.fs += 1;
  host.h += 8;
  host.w = textWidth(host.text, host.fs) + 30;
  for (const w of ws) {
    w.fs = Math.max(10, host.fs - 3);
    w.h = Math.round(tagSize(host.depth).h * 0.8);
    w.w = textWidth(w.text, w.fs) + 16;
  }
}
/**
 * The rows of a trunk man's pills (see placeAround 'seg'): each as tall as its tallest pill, ROW_GAP apart → {rows,
 * pitch: each row's height and gap, band: [top, foot] of his band from his name's line (his first row centred on it)}.
 */
export function segRows(ws, slots) {
  const rows = [];
  ws.forEach((w, i) => { rows[slots[i].row] = Math.max(rows[slots[i].row] || 0, w.h); });
  const pitch = rows.map((h) => h + ATTACH.ROW_GAP);
  const sum = pitch.reduce((t, x) => t + x, 0);
  return { rows, pitch, band: [-pitch[0] / 2, -pitch[0] / 2 + sum] };
}
/**
 * ONE function puts a man's wives round his shape, wherever he is drawn — the places of the rule (wifeSlots) made
 * geometry: each pill touches him (no stalk, no gap), its corners square where it meets him, round outside, the joint
 * (its ring) on the edge they share.
 *   'tag' — his name tag in the crown, or his half of a couple box (host: {w, h}; ws: [{w, h}]; X: {first — the side
 *     read first (1: the right), out — his outer side when upright ('R' | 'L'), upright}): side by side as read — the
 *     sides R / L, then rows above (T) and below (B) him, side by side from the side read first, ATTACH.ROW_GAP apart,
 *     his tag at least as wide as each row —, or upright (one wife: one capsule, his half on top). → {mw: his width,
 *     corners: his, wives: [{dx, dy, w, corners, joint, slot}] (from his centre), upright, uw × uh: the unit's box,
 *     centred at ucx, ucy from his centre}.
 *   'seg' — his band of the trunk (host: {edge: trunkEdge, y: his name's line}; ws: [{w, h}]): the first wife on the side
 *     read first, the second on the other, then row by row down the trunk (row r: rowY[r]), each side's pills one width;
 *     each pill on the bark, biting ATTACH.BITE into it at its narrowest along her height. → {rows: [height of row r],
 *     rowY, wives: [{dx, dy, w, corners, joint, sd, row}]} (dx, dy: from the trunk's axis at his name).
 */
export function placeAround(hostKind, host, ws, slots, X = {}) {
  const A = ATTACH;
  const first = X.first ?? 1;
  if (hostKind === 'seg') {
    const sdOf = (sl) => (sl.side === 'first' ? first : -first);
    // (each side's pills one width: its widest)
    const wide = new Map();
    ws.forEach((w, i) => { const sd = sdOf(slots[i]); wide.set(sd, Math.max(wide.get(sd) || 0, w.w)); });
    const { rows, pitch, band } = segRows(ws, slots);
    const rowY = pitch.map((_, r) => host.y + pitch.slice(0, r).reduce((t, x) => t + x, 0));
    const wives = ws.map((w, i) => {
      const sd = sdOf(slots[i]);
      const row = slots[i].row;
      const W = wide.get(sd);
      const y = rowY[row];
      // (on the bark: touching it all along her height — at its narrowest, biting BITE into it)
      let inner = Infinity;
      for (let yy = y - w.h / 2; yy <= y + w.h / 2 + 1e-9; yy += w.h / 8) inner = Math.min(inner, host.edge.half(yy));
      inner -= A.BITE;
      const r = w.h / 2;
      const dx = sd * (inner + W / 2);
      return { dx, dy: y - host.y, w: W, corners: sd > 0 ? [0, r, r, 0] : [r, 0, 0, r], joint: [sd * inner, y - host.y], sd, row, slot: slots[i] };
    });
    return { rows, pitch, rowY, band: [host.y + band[0], host.y + band[1]], wives };
  }
  const n = ws.length;
  const H = host.h;
  const side = (s0) => (s0 > 0 ? 'R' : 'L');
  const out = X.out || 'R';
  const at = (sl) => ({ first: side(first), other: side(-first), out, in: out === 'R' ? 'L' : 'R' }[sl] || sl);
  const rr = n === 1 ? H / 2 : Math.min(11, H / 2);
  /** Its box (from his centre). */
  const box = (a) => {
    let x0 = -a.mw / 2; let x1 = a.mw / 2; let y0 = -H / 2; let y1 = H / 2;
    a.wives.forEach((p, i) => { const w = ws[i]; x0 = Math.min(x0, p.dx - p.w / 2); x1 = Math.max(x1, p.dx + p.w / 2); y0 = Math.min(y0, p.dy - w.h / 2); y1 = Math.max(y1, p.dy + w.h / 2); });
    return { ...a, uw: x1 - x0, uh: y1 - y0, ucx: (x0 + x1) / 2, ucy: (y0 + y1) / 2 };
  };
  if (n === 1 && X.upright) {
    // upright: his half on top, hers below, one width
    const W = Math.max(host.w + 5, ws[0].w + 6);
    const r = H / 2;
    return box({ mw: W, corners: [r, r, 0, 0], wives: [{ dx: 0, dy: H, w: W, corners: [0, 0, r, r], joint: [0, H / 2], slot: 'B' }], upright: true });
  }
  const sl = slots.map((x) => at(typeof x === 'string' ? x : x.side));
  // (the pills above / below him lie side by side along his edge, ROW_GAP apart: his tag at least as wide as each row)
  const rowW = (t) => ws.reduce((s, w, i) => s + (sl[i] === t ? w.w + A.ROW_GAP : 0), 0) - A.ROW_GAP;
  const W = n > 1 ? Math.max(host.w, rowW('T'), rowW('B')) : host.w;
  const cursor = { T: first * rowW('T') / 2, B: first * rowW('B') / 2 };
  const wives = ws.map((w, i) => {
    const t = sl[i];
    const r = w.h / 2;
    if (t === 'R' || t === 'L') {
      const sd = t === 'R' ? 1 : -1;
      return { dx: sd * (W + w.w) / 2, dy: 0, w: w.w, corners: sd > 0 ? [0, r, r, 0] : [r, 0, 0, r], joint: [sd * W / 2, 0], slot: t };
    }
    const up = t === 'T' ? -1 : 1;
    // (from the side read first: the earlier marriage first)
    const off = cursor[t] - first * w.w / 2;
    cursor[t] -= first * (w.w + A.ROW_GAP);
    return { dx: off, dy: up * (H + w.h) / 2, w: w.w, corners: up < 0 ? [r, r, 0, 0] : [0, 0, r, r], joint: [off, up * H / 2], slot: t };
  });
  const corners = n === 1 ? (sl[0] === 'R' ? [rr, 0, 0, rr] : [0, rr, rr, 0]) : [rr, rr, rr, rr];
  return box({ mw: W, corners, wives, upright: !!X.upright });
}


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
 * `text` in as few lines as fit `room` (a single word may exceed it), balanced: of the ways to break it into that
 * many lines, the one whose widest line is narrowest («صلى الله عليه / وآله وسلم»).
 */
function wrapTo(text, size, room, weight = 700) {
  const words = String(text).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const width = (ws) => textWidth(ws.join(' '), size, weight);
  const most = Math.min(words.length, 5);
  for (let k = 1; k <= most; k++) {
    let best = null;
    const split = (from, left, acc) => { // every way to cut words[from…] into `left` lines
      if (left === 1) {
        const lines = [...acc, words.slice(from)];
        const w = Math.max(...lines.map(width));
        if (!best || w < best.w) best = { w, lines };
        return;
      }
      for (let i = from + 1; i <= words.length - left + 1; i++) split(i, left - 1, [...acc, words.slice(from, i)]);
    };
    split(0, k, []);
    if (best.w <= room || k === most) return best.lines.map((ws) => ws.join(' '));
  }
  return [words.join(' ')];
}

/**
 * Lay out one family tree. Coordinates: trunk top at (0,0), y down; ground at y = trunkH.
 * → { items: [placed items], bunches: [{depth, father, members, pts, bandR, knot}], wood: [paths], twigs: [paths],
 *     trunk, names, bbox }
 */
export function layoutFamily(fam, opts) {
  if (fam.forks?.length) return layoutForked(fam, opts);
  if (leaderOf(fam)) return layoutLeader(fam, opts);
  // The sectors of a man's sons can be drawn in three ways (see reSector below); the first is tried first, the others
  // only if some bunch found no spot where its wood keeps every rule — the first layout with no such bunch wins (the
  // fewest, else). A big tree (more than RETRY_MAX leaves and tags), or one whose search was long, keeps the first; so
  // does a part of a leader laid out a way that says so (once: see LEAD_WAYS — its retry is the next way).
  let best = null;
  let spent = 0; // (the pieces of wood tested by all the layouts so far: a long search is not repeated)
  for (let v = 0; v < (opts.way?.once ? 1 : 3); v++) {
    const lay = layoutOnce(fam, opts, v);
    spent += lay.tests;
    if (!best || lay.waived < best.lay.waived) {
      // (the items carry their places: those of the best layout are kept, to be put back if a later one is worse)
      best = { lay, v, places: lay.items.map((it) => ({ ...it })) };
    }
    if (!best.lay.waived || lay.items.length > RETRY_MAX || spent > RETRY_WORK) break;
  }
  // A phone fits a tree to its width (THE CARD, above): a tree that is wide for its height is laid out once more on a
  // taller trunk — its crown then has room to grow down the sides (never under the hill), so it needs less width — and
  // the narrower is kept (the one a phone shows bigger: a tree of up to 110 leaves and tags).
  const slack = (lay) => lay.bbox.w * PHONE[1] / PHONE[0] - lay.bbox.h;
  if (best.lay.hillBlocks && slack(best.lay) > 40 && spent <= RETRY_WORK * 1.5 && best.lay.items.length <= 110) {
    const lay = layoutOnce(fam, opts, best.v, Math.min(80, Math.round(slack(best.lay) * 0.6)));
    if (lay.waived <= best.lay.waived && phoneScale(lay.bbox) > phoneScale(best.lay.bbox) * 1.005) best = { lay, v: best.v, places: lay.items.map((it) => ({ ...it })) };
  }
  for (const [i, it] of best.lay.items.entries()) {
    for (const k of Object.keys(it)) if (!(k in best.places[i])) delete it[k];
    Object.assign(it, best.places[i]);
  }
  return best.lay;
}
const PHONE = [394, 666];
/** The scale a phone shows a tree of these bounds at: a 412-px screen fits its 394-px card to the tree's width (THE
 *  CARD, above: never more than 1.5×; PHONE[1]: the height of a phone's screen, for isTall). */
export const phoneScale = (b) => Math.min(PHONE[0] / b.w, CARD_MAX);
/** THE CARD: a tree is never drawn bigger than this, its own size times CARD_MAX (css .ht-svg: --ht-maxw). */
const CARD_MAX = 1.5;
const RETRY_MAX = 40;
const RETRY_WORK = 60000; // (a layout that has tested this many pieces of wood is not tried again: a retry would be slow)

/** A point of a cubic Bézier (c: its four control points). */
const bezAt = (c, t) => {
  const m = 1 - t;
  return [0, 1].map((i) => m * m * m * c[0][i] + 3 * m * m * t * c[1][i] + 3 * m * t * t * c[2][i] + t * t * t * c[3][i]);
};

/**
 * What a laid-out tree covers, as boxes [x0, x1, y0, y1] in its own coordinates: each tag and leaf as drawn, each
 * band, each piece of wood, its trunk's column (not its foot) and a couple box on it; a forked one, its parts' and the
 * outline of its trunks (their columns, and their feet leaning out of the crotch). (Where two trunks of a fork may
 * stand: side by side, no box of one beside a box of the other — a trunk that forks again with all of its own fork.)
 */
function coverOf(lay, { trunk = true } = {}) {
  const out = [];
  if (lay.parts) {
    for (const pt of lay.parts) for (const [x0, x1, y0, y1] of coverOf(pt.lay)) out.push([x0 + pt.dx, x1 + pt.dx, y0 + pt.dy, y1 + pt.dy]);
    out.push(...(lay.crotch || []), ...(lay.leaderBox ? [lay.leaderBox] : []));
    return out;
  }
  // (its trunk too, wherever wives' pills stand out beside it: the pills of a neighbour keep off it — FORK_GAP)
  // (… not a part of a leader's, trunk false: the leader is the whole tree's — see layoutLeader)
  if (trunk && lay.items.some((it) => it.onTrunk)) out.push([-lay.trunkW / 2, lay.trunkW / 2, 0, lay.trunkH]);
  for (const it of lay.items) {
    if (it.x === undefined) continue;
    if (it.kind !== 'leaf') {
      // (a side branch's name tag leans with its twig: its rotated box's extent)
      const a = it.side && it.kind === 'tag' && it.ang !== undefined ? Math.abs(Math.sin(it.ang)) : 0;
      const hw = it.w / 2 * Math.sqrt(1 - a * a) + it.h / 2 * a; const hh = it.h / 2 * Math.sqrt(1 - a * a) + it.w / 2 * a;
      out.push([it.x - hw - 1, it.x + hw + 1, it.y - hh - 1, it.y + hh + 1]);
      continue;
    }
    const [ax, ay] = it.axis;
    const b = [Infinity, -Infinity, Infinity, -Infinity];
    for (const [u, v] of leafOutline(it.L, it.H)) {
      const x = it.base[0] + u * ax - v * ay; const y = it.base[1] + u * ay + v * ax;
      b[0] = Math.min(b[0], x - 1); b[1] = Math.max(b[1], x + 1); b[2] = Math.min(b[2], y - 1); b[3] = Math.max(b[3], y + 1);
    }
    out.push(b);
  }
  for (const b of lay.bunches || []) { const e = b.bandR + 1.6; for (const [x, y] of b.pts) out.push([x - e, x + e, y - e, y + e]); }
  for (const pc of [...lay.wood, ...lay.twigs]) {
    // (a box round each eighth of it, end to end — not round 8 points of it: a lone pill fits between those on a long
    // twig, over the wood)
    const e = Math.max(pc.w0, pc.w1) / 2;
    let [px, py] = bezAt(pc.c, 0);
    for (let i = 1; i <= 8; i++) {
      const [x, y] = bezAt(pc.c, i / 8);
      out.push([Math.min(x, px) - e, Math.max(x, px) + e, Math.min(y, py) - e, Math.max(y, py) + e]);
      [px, py] = [x, y];
    }
  }
  if (trunk) out.push([-lay.trunkW * 0.56, lay.trunkW * 0.56, 0, lay.trunkH]);
  for (const n of lay.names) if (n.couple && trunk) out.push([-n.w / 2 - 1, n.w / 2 + 1, n.y - n.h / 2 - 1, n.y + n.h / 2 + 2]);
  return out;
}

/**
 * A tree whose trunk forks (fam.forks, see forkOf): the base trunk — the founder and the single line above him up to
 * the man at the fork, with their side shoots — and, rising from its top, a big trunk for each forking son, carrying
 * the names of his line up to where it branches into a family, where it grows its crown. Each of those is laid out as
 * a tree of its own (layoutFamily: every rule of the crowns and the wood), then they are put together: the trunks of
 * the fork side by side in birth order (the first on the side read first), as close as their shoots and crowns allow
 * (FORK_GAP apart, by the boxes each covers at the same height), their feet joined in a crotch on the top of the base
 * trunk, which is wide enough to carry them. A trunk of the fork that forks again (its line has two long lines of its
 * own: forkOf) is laid out the same way first, as a whole — its own fork with every shoot and crown — and stands among
 * its brothers by all it covers; its column then widens at its top into a collar carrying its own fork, like the base.
 * → a layout like layoutFamily's, drawn by treeSvg, with
 *   parts:  [{lay, dx, dy, from, carrier, k0, n0, b0}] — the base first (dx = dy = 0), then each trunk of the fork, a
 *           trunk that forks again followed by the trunks of its own fork (nested forks flattened: every part an
 *           ordinary layout): every part in its own coordinates (its trunk's axis at x = 0, its top at y = 0), moved
 *           by (dx, dy) when drawn; from = the part it rises from; carrier = it forks again (no crown: its own fork
 *           carries on); k0, n0, b0 = where its items, names and bunches start in the lists below;
 *   items, names, bunches: every part's, in that order; trunks: the outline of each part's trunk (trunks[i] is part
 *   i's); fadeY: where the base fades out over the feet of its fork, fades[i]: the same for a trunk that forks again.
 */
const FORK_GAP = 18;
const FOOT = 1.04; // (a trunk of the fork at its foot, for its width: a little wider than its column)
const FADE = 34; // (the top of the base trunk fades over the feet of the fork down to this depth)
function layoutForked(fam, opts) {
  const sub = (f, extra = {}) => ({ index: fam.index, head: f.head, chain: f.chain, top: f.top, side: f.side, trunk: f.trunk, items: f.items, crown: f.crown, forks: f.forks, husbands: f.husbands, numbers: fam.numbers, ...extra });
  // (each trunk of the fork a column; the base under them a collar — or, a trunk that forks again, a column with one)
  const baseKind = fam.trunkKind ? 'carrier' : 'base';
  const forks = fam.forks.map((f) => layoutFamily(sub(f, { trunkKind: 'fork' }), opts));
  // (the base trunk: no crown of its own; as wide as the feet of the trunks it carries)
  const feet = forks.map((x) => x.trunkW * FOOT);
  const sumW = feet.reduce((t, w) => t + w, 0);
  const base = layoutFamily(sub(fam, { items: [], forks: null, honor: fam.honor, minTrunkW: Math.round(Math.min(340, sumW * 0.86)), trunkKind: baseKind }), opts);
  // Left to right: in Arabic the first-born on the right.
  const order = opts.rtl ? forks.slice().reverse() : forks.slice();
  const foot = opts.rtl ? feet.slice().reverse() : feet.slice();
  const cover = order.map(coverOf);
  // Each trunk's foot stands on the same line: part i's top at -H_i (then all raised by the crotch's height).
  const X = [];
  order.forEach((lay, i) => {
    let x = 0;
    for (let j = 0; j < i; j++) {
      const dyA = -order[j].trunkH;
      const dyB = -lay.trunkH;
      let need = (order[j].trunkW + lay.trunkW) / 2 + FORK_GAP;
      for (const a of cover[j]) {
        for (const b of cover[i]) {
          if (a[2] + dyA - FORK_GAP > b[3] + dyB || b[2] + dyB - FORK_GAP > a[3] + dyA) continue;
          need = Math.max(need, a[1] - b[0] + FORK_GAP);
        }
      }
      x = Math.max(x, X[j] + need);
    }
    X.push(x);
  });
  const mid = (X[0] + X[X.length - 1]) / 2;
  for (let i = 0; i < X.length; i++) X[i] = Math.round((X[i] - mid) * 10) / 10;
  // The base widens a little at its top (a collar), which carries the feet side by side; each trunk leans out from its
  // foot to its place, then rises straight (the crotch: G high).
  const hb = base.trunkW / 2;
  const top = hb * 1.12;
  const H = base.trunkH;
  const s = [-top];
  for (const w of foot) s.push(s[s.length - 1] + 2 * top * w / sumW);
  const lean = Math.max(...X.map((x, i) => Math.abs(x - (s[i] + s[i + 1]) / 2)));
  const G = Math.round(clamp(lean * 3, 60, 240));
  const P = (x, y) => `${r1(x)} ${r1(y)}`;
  // (the outlines of a trunk that forks again, laid out at its own origin: moved to its place — absolute M / L / C)
  const moved = (d, dx, dy) => { let k = 0; return d.replace(/-?\d*\.?\d+(?:e-?\d+)?/g, (v) => String(r1(Number(v) + (k++ % 2 ? dy : dx)))); };
  // The outlines: the base trunk (its top under the feet), then each trunk of the fork, from its foot.
  const trunks = [trunkEdge('base', base.trunkW, H).d()];
  const roots = [
    taper([-hb * 1.05, H - 2], [-hb * 1.3, H + 2], [-hb * 1.5, H + 4], [-hb * 1.75, H + 7], 7, 1.2),
    taper([hb * 1.05, H - 2], [hb * 1.3, H + 2], [hb * 1.5, H + 4], [hb * 1.75, H + 7], 7, 1.2),
    taper([-hb * 0.4, H], [-hb * 0.55, H + 4], [-hb * 0.75, H + 8], [-hb * 1.0, H + 10], 5, 1),
    taper([hb * 0.5, H], [hb * 0.62, H + 4], [hb * 0.82, H + 8], [hb * 1.06, H + 10], 5, 1),
  ];
  const bark = base.bark.slice();
  const parts = [{ lay: base, dx: 0, dy: 0 }];
  const fades = [null];
  const crotch = [];
  order.forEach((lay, i) => {
    const W = lay.trunkW;
    const h = lay.trunkH;
    const x = X[i];
    const y = -G - h; // (its top)
    const [s0, s1] = [s[i], s[i + 1]];
    // (the top: rounded — or, a trunk that forks again, a collar as wide as its own base's top, under its fork's feet)
    // (the feet of the fork stand in the trunk they rise from: never beyond its drawn edge where they meet it)
    const edge = trunkEdge(lay.parts ? 'carrier' : 'fork', W, h);
    trunks.push(edge.rising(base.edge, x, y, G, s0, s1));
    bark.push(
      `M${P(x - W * 0.24, y + h * 0.06)}C${P(x - W * 0.2, y + h * 0.4)} ${P(x - W * 0.3, y + h * 0.75)} ${P(x - W * 0.36, -G + 6)}`,
      `M${P(x + W * 0.27, y + h * 0.1)}C${P(x + W * 0.23, y + h * 0.45)} ${P(x + W * 0.31, y + h * 0.78)} ${P(x + W * 0.38, -G + 4)}`);
    // (what its foot covers, leaning out of the crotch: both sides of its outline as drawn, at the same heights — its
    // feet where they stand, inside the trunk below: trunkEdge's feet)
    const [f0, f1] = edge.feet(base.edge, s0, s1);
    const L = [[f0, FADE], [f0, -G * 0.3], [x - W * FOOT / 2, -G * 0.55], [x - W * FOOT / 2, -G]];
    const R = [[f1, FADE], [f1, -G * 0.3], [x + W * FOOT / 2, -G * 0.55], [x + W * FOOT / 2, -G]];
    for (let k = 0; k < 8; k++) {
      const [a, b, c2, d] = [bezAt(L, k / 8), bezAt(R, k / 8), bezAt(L, (k + 1) / 8), bezAt(R, (k + 1) / 8)];
      crotch.push([Math.min(a[0], c2[0]) - 1, Math.max(b[0], d[0]) + 1, c2[1] - 1, a[1] + 1]);
    }
    if (!lay.parts) {
      parts.push({ lay, dx: x, dy: y, from: 0 });
      fades.push(null);
      return;
    }
    // A trunk that forks again: its own base (the names of its line up to its fork) is this trunk's part; the trunks
    // of its fork follow, moved with it — their outlines, their bark, where each fades out over its own fork.
    const k0 = parts.length;
    parts.push({ lay: lay.parts[0].lay, dx: x, dy: y, from: 0, carrier: true });
    fades.push([y - 3, y + FADE - 4]);
    lay.parts.slice(1).forEach((pt, j) => {
      parts.push({ lay: pt.lay, dx: x + pt.dx, dy: y + pt.dy, from: k0 + pt.from, ...(pt.carrier ? { carrier: true } : {}) });
      trunks.push(moved(lay.trunks[j + 1], x, y));
      fades.push(lay.fades[j + 1] ? [y + lay.fades[j + 1][0], y + lay.fades[j + 1][1]] : null);
    });
    bark.push(...lay.bark.slice(lay.parts[0].lay.bark.length).map((d) => moved(d, x, y)));
    for (const [x0, x1, y0, y1] of lay.crotch) crotch.push([x0 + x, x1 + x, y0 + y, y1 + y]);
  });
  // The lists of the whole tree (each part's in order) and where each part's start.
  const items = [];
  const names = [];
  const bunches = [];
  for (const pt of parts) {
    pt.k0 = items.length; pt.n0 = names.length; pt.b0 = bunches.length;
    items.push(...pt.lay.items);
    names.push(...pt.lay.names);
    bunches.push(...(pt.lay.bunches || []));
  }
  // Bounds: every part's drawing where it stands, the base trunk with its roots, the ground.
  let minX = -hb * 1.8; let maxX = hb * 1.8; let minY = Infinity; const maxY = H + GROUND;
  for (const pt of parts) {
    for (const [x0, x1, y0] of coverOf(pt.lay)) { minX = Math.min(minX, x0 + pt.dx); maxX = Math.max(maxX, x1 + pt.dx); minY = Math.min(minY, y0 + pt.dy); }
    minY = Math.min(minY, pt.dy - 4);
  }
  const bbox = { x: minX - PAD, y: minY - PAD, w: maxX - minX + PAD * 2, h: maxY - minY + PAD };
  return {
    fam, parts, forked: true, items, names, bunches, wood: [], twigs: [], trunk: trunks[0], trunks, fadeY: [-3, FADE - 4], fades, crotch, roots, bark,
    trunkW: base.trunkW, trunkH: base.trunkH, crownR: 0, bbox, crown: base.crown,
    waived: parts.reduce((t, pt) => t + (pt.lay.waived || 0), 0), bare: parts.reduce((t, pt) => t + (pt.lay.bare || 0), 0), tests: parts.reduce((t, pt) => t + (pt.lay.tests || 0), 0), hillBlocks: 0,
  };
}
/**
 * THE LEADER (one rule, for every tree whose trunk does not fork): when the man at the top of the trunk has two or more
 * drawn wives with children on the tree (with «الأمهات والزوجات»), his band of the trunk grows on UP — a leader, a
 * column as wide as the trunk's top, tapering as it rises (LEAD_TAPER), continuing it — and his families grow up it instead of out: each wife's pill sits
 * ON the leader, at the foot of her own family's part of the crown, her children growing out of her pill on her side
 * only. The wives keep the sides of the rule (wifeSlots 'seg': the first on the side read first, the second on the other,
 * by the order of the marriages); on each side their families stack upward in that order, each starting just above the
 * one below it on that side (nothing of one — an item, a band, a piece of wood — within LEAD_GAP of another's); the
 * families of the two sides interleave freely, apart and off the leader. The children of no drawn mother grow at the
 * top of the leader as an ordinary crown.
 * Built as a composition, as layoutForked builds a fork: the base (the trunk with its names and side shoots, the top
 * man's band without his wives) and, for each wife, a part — the same man with that wife only and her children only,
 * laid out as a tree of its own (layoutFamily: every rule of the crowns and the wood) with its crown on her side only
 * (fanSide: one-sided, LEAD_FAN) and her pill on a leader of its own (fam.lead: its trunk a column LEAD_UP high, kept
 * clear) — then each part moved up (dy) to its place. The drawn trunk is ONE outline: the base's with its top raised
 * into the leader, up to above the highest pill (or to the crown of the children of no drawn mother).
 * → a layout like layoutForked's (parts: the base first, then each wife's part in the order of the marriages, then that
 * crown's; a part of the leader: lead, foot — the lowest its crown may reach, in its own frame —; no trunk of its own,
 * none of its names drawn: its pill is drawn with the top man's name), with leader: true, unit: the top man, trunk.
 */
const LEAD_GAP = 10;
const LEAD_UP = 4000; // (a part's leader, in its own frame: this far above its pill — higher than any tree)
const LEAD_TOP = 6; // (the leader's top: this far above the highest pill)
// (the leader tapers as it rises, as a trunk does: its half-width LEAD_TAPER less for every unit of height above the
// top of the trunk, never under LEAD_NECK × the trunk's top — but for a crown on top of it, which stands on a leader as
// wide as the trunk's top)
const LEAD_TAPER = 0.012;
const LEAD_NECK = 0.5;
/** The man at the top of a tree's trunk when it grows a leader (see layoutLeader), else null. */
function leaderOf(fam) {
  if (fam.lead || fam.trunkKind || !fam.items?.length) return null;
  const T = fam.trunk?.[fam.chain.length - 1];
  if (!T?.wives?.length) return null;
  return T.wives.filter((w) => T.children.some((c) => c.mother === w)).length >= 2 ? T : null;
}
function layoutLeader(fam, opts) {
  const T = leaderOf(fam);
  const top = fam.chain.length - 1;
  const first = opts.rtl ? 1 : -1;
  const slots = wifeSlots('seg', T.wives.length);
  // (the weight of the whole crown, as layoutOnce's: each part's wood as thick as in the whole tree)
  const weightOf = (it) => 1 + (it.wives || []).length + (it.children || []).reduce((t, c) => t + weightOf(c), 0);
  const total = fam.items.reduce((t, c) => t + weightOf(c), 0) || 1;
  // (the top man as a unit with only some of his wives and children; leadSlots: the side of the bark each wife stands on)
  const unitOf = (wives, children, leadSlots = null, man = T) => {
    const u = { ...man, wives, children, leadSlots };
    for (const k of ['slots', 'rowsOf', 'below', 'rowY', 'lorder']) delete u[k];
    return u;
  };
  // (the trunk with u for the top man — a part's, its other men without their wives: their pills are the base's alone)
  const trunkWith = (u, part = true) => fam.trunk.map((m, i) => (i === top ? u : part && m?.wives?.length ? unitOf([], m.children, null, m) : m));
  const sub = (x) => ({ index: fam.index, head: fam.head, chain: fam.chain, top: fam.top, numbers: fam.numbers, husbands: fam.husbands, crown: true, ...x });
  // The base: the trunk, its names and side shoots — as wide as the whole tree's trunk.
  const base = layoutFamily(sub({ side: fam.side.filter((sh) => sh.index !== top), trunk: trunkWith(unitOf([], []), false), items: [], honor: fam.honor, minTrunkW: Math.round(30 + Math.sqrt(total) * 4.6) }), opts);
  const W = base.trunkW;
  // Each wife's part, in the order of the marriages; the crown of the children of no drawn mother last. Its side: the
  // one whose families so far stand less high (the heights of their parts, as laid out), so the two sides climb about
  // as high; on a tie, the side of the rule (the first wife on the side read first, the second on the other).
  const load = { first: 0, other: 0 };
  const parts = T.wives.map((w, i) => {
    const kids = T.children.filter((c) => c.mother === w);
    const side = load.first === load.other ? slots[i].side : load.first < load.other ? 'first' : 'other';
    const sd = side === 'first' ? first : -first;
    const f = sub({ side: [], trunk: trunkWith(unitOf([w], kids, [{ side, row: 0 }])), items: kids, minTrunkW: W, lead: { up: LEAD_UP, total } });
    // (the first of LEAD_WAYS whose every bunch kept every rule — a way that quits gives up at its first bunch that
    // found no spot keeping them —, else the one that waived fewest; the items carry their places: the kept layout's
    // are put back)
    let best = null;
    for (const way of LEAD_WAYS) {
      let lay;
      try { lay = layoutFamily(f, { ...opts, fanSide: sd, way }); } catch (e) { if (e === LEAD_QUIT) continue; throw e; }
      if (!best || lay.waived < best.lay.waived) best = { lay, places: lay.items.map((it) => ({ ...it })) };
      if (!lay.waived) break;
    }
    for (const [k, it] of best.lay.items.entries()) {
      for (const key of Object.keys(it)) if (!(key in best.places[k])) delete it[key];
      Object.assign(it, best.places[k]);
    }
    load[side] += best.lay.bbox.h;
    return { lay: best.lay, wife: w, sd, foot: w.y + w.h / 2 };
  });
  const orphans = T.children.filter((c) => !T.wives.includes(c.mother));
  if (orphans.length) parts.push({ lay: layoutFamily(sub({ side: [], trunk: trunkWith(unitOf([], orphans)), items: orphans, minTrunkW: W, trunkKind: 'column', lead: { up: 0, total } }), opts), wife: null, sd: 0, foot: 0 });
  // Their places: each as low as it can be — its pill (its crown) above the top of the trunk; its pill above the one
  // before it on its side; nothing of it within LEAD_GAP of anything of a part placed before it (the boxes each covers,
  // its trunk aside: coverOf). The crown of the children of no drawn mother: its trunk's top above every pill.
  const G = LEAD_GAP;
  const placed = [];
  const lastOn = new Map();
  // (the leader's half-width at height y: tapering — see LEAD_TAPER; each wife's part stands in to where the leader is
  // at the top of her pill)
  const lt = W / 2 * 0.7;
  const taper = parts.some((p) => !p.wife) ? 0 : LEAD_TAPER;
  const lhw = (y) => Math.max(lt * LEAD_NECK, lt - taper * Math.max(0, 4 - y));
  for (const p of parts) {
    const cov = coverOf(p.lay, { trunk: false });
    let dy = -2 - Math.max(...cov.map((b) => b[3]));
    if (p.wife) {
      const w = p.wife;
      dy = Math.min(dy, -2 - (w.y + w.h / 2));
      const prev = lastOn.get(p.sd);
      if (prev) dy = Math.min(dy, prev.wife.y + prev.dy - (prev.wife.h + w.h) / 2 - ATTACH.ROW_GAP - w.y);
      lastOn.set(p.sd, p);
    } else {
      for (const q of placed) if (q.wife) dy = Math.min(dy, q.wife.y + q.dy - q.wife.h / 2 - LEAD_TOP - 4);
    }
    // (each box of a part placed before it rules out a stretch of dy: the largest dy outside all of them — where the
    // part stands in as far as the leader at that height: the higher, the further in, so again till it stays)
    const dxAt = (y) => (p.wife ? Math.round(-p.sd * (lt - lhw(p.wife.y - p.wife.h / 2 + y)) * 10) / 10 : 0);
    let dx = dxAt(dy);
    for (let again = true; again;) {
      const out = [];
      for (const q of placed) {
        for (const a of q.cov) {
          const [ax0, ax1, ay0, ay1] = [a[0] + q.dx, a[1] + q.dx, a[2] + q.dy, a[3] + q.dy];
          for (const b of cov) if (b[0] + dx < ax1 + G && ax0 < b[1] + dx + G) out.push([ay0 - G - b[3], ay1 + G - b[2]]);
        }
      }
      out.sort((a, b) => b[1] - a[1]);
      for (let moved = true; moved;) {
        moved = false;
        for (const [lo, hi] of out) if (dy > lo && dy < hi) { dy = lo; moved = true; }
      }
      again = dxAt(dy) !== dx;
      dx = dxAt(dy);
    }
    p.dy = Math.floor(dy * 10) / 10;
    p.dx = dxAt(p.dy);
    p.cov = cov;
    placed.push(p);
  }
  // The trunk: the base's outline, its top raised into the leader — to the trunk of the crown on top, if there is one,
  // else LEAD_TOP above the highest pill.
  const capPart = parts.find((p) => !p.wife);
  const yc = capPart ? capPart.dy + 4 : Math.min(...parts.map((p) => p.wife.y + p.dy - p.wife.h / 2)) - LEAD_TOP;
  // (… drawn as lhw is: narrowing straight up to its neck, if it rises that far, then straight up — so every pill
  // stands in exactly as far as the bark it is drawn on)
  const yNeck = taper ? Math.round((4 - lt * (1 - LEAD_NECK) / taper) * 10) / 10 : null;
  const edge = trunkEdge('plain', W, base.trunkH, Math.round((4 - yc) * 10) / 10, taper ? lhw(yc) : null, taper && yNeck > yc ? yNeck : null);
  const outline = edge.d();
  const hw = lt;
  // (the bark's lines up the leader, tapering with it)
  const P = (x, y) => `${r1(x * lhw(y) / lt)} ${r1(y)}`;
  const bark = [...base.bark,
    `M${P(-hw * 0.5, yc + 14)}C${P(-hw * 0.42, yc * 0.66)} ${P(-hw * 0.6, yc * 0.33)} ${P(-hw * 0.52, 6)}`,
    `M${P(hw * 0.46, yc + 30)}C${P(hw * 0.56, yc * 0.6)} ${P(hw * 0.4, yc * 0.3)} ${P(hw * 0.55, 10)}`];
  // The lists of the whole tree and where each part's start (no part of the leader draws a name: n0 0).
  const all = [{ lay: base, dx: 0, dy: 0 }, ...parts.map((p) => ({ lay: p.lay, dx: p.dx, dy: p.dy, from: 0, lead: true, foot: p.foot }))];
  const items = [];
  const bunches = [];
  for (const pt of all) {
    pt.k0 = items.length; pt.n0 = 0; pt.b0 = bunches.length;
    items.push(...pt.lay.items);
    bunches.push(...(pt.lay.bunches || []));
  }
  // Bounds: the base's (its trunk, roots, ground), every part's drawing where it stands, the leader's top.
  let minX = base.bbox.x + PAD; let maxX = base.bbox.x + base.bbox.w - PAD; let minY = Math.min(base.bbox.y + PAD, yc - hw * 0.4);
  for (const p of parts) for (const [x0, x1, y0] of p.cov) { minX = Math.min(minX, x0 + p.dx); maxX = Math.max(maxX, x1 + p.dx); minY = Math.min(minY, y0 + p.dy); }
  const maxY = base.bbox.y + base.bbox.h;
  const bbox = { x: minX - PAD, y: minY - PAD, w: maxX - minX + PAD * 2, h: maxY - minY + PAD };
  return {
    fam, parts: all, leader: true, unit: T, items, names: base.names, bunches, wood: [], twigs: [], trunk: outline, edge, outline, roots: base.roots, bark,
    leaderBox: [-hw, hw, yc, 4], trunkW: W, trunkH: base.trunkH, crownR: 0, bbox, crown: base.crown,
    waived: all.reduce((t, pt) => t + (pt.lay.waived || 0), 0), bare: all.reduce((t, pt) => t + (pt.lay.bare || 0), 0), tests: all.reduce((t, pt) => t + (pt.lay.tests || 0), 0), hillBlocks: 0,
  };
}
function layoutOnce(fam, { rtl, lang: l, fanSide = 0, way = null }, variant, extra = 0) {
  const all = [];
  // The crown's fan: round its centre from −FAN to FAN — or, one-sided (fanSide: a part of a leader, see layoutLeader,
  // laid out one of LEAD_WAYS: way), on that side only, from a little off the vertical out to LEAD_FAN[1]. wider(e): a
  // little more room, outwards.
  const fan = fanSide ? (fanSide > 0 ? [LEAD_FAN[0], LEAD_FAN[1]] : [-LEAD_FAN[1], -LEAD_FAN[0]]) : [-FAN, FAN];
  const wider = (e) => [fan[0] - (fanSide > 0 ? 0 : e), fan[1] + (fanSide < 0 ? 0 : e)];
  // (the crown's ellipse: x = kx · r · sin θ — a part of a leader's, its way's)
  const kx = fanSide ? way.kx : KX;
  /** Arc length per unit of angle on the crown's ellipse, per unit of radius. */
  const arcScale = (th) => Math.hypot(kx * Math.cos(th), Math.sin(th));
  /** Distance moved per unit of r on the crown's ellipse, at angle th. */
  const radScale = (th) => Math.hypot(kx * Math.sin(th), Math.cos(th));
  const sizeOne = (it) => {
    it.text = leafName(it.p, l);
    if (it.kind === 'tag') {
      const { fs, h } = tagSize(it.depth);
      // (a married man with no children on the tree: his couple's tag is leaf-sized — nothing grows out of it)
      const bare = !it.children?.length;
      it.fs = bare ? Math.min(fs, LEAF_FS + 0.5) : fs;
      it.w = textWidth(it.text, it.fs) + (bare ? 16 : 22);
      it.h = bare ? Math.min(h, 19) : h;
      it.corners = null;
    } else {
      // (a numbered leaf — an Imam of a special tree — longer: its number's disc at one end, and his whole name)
      const num = fam.numbers?.has(it.p.id) ? NUM_W : 0;
      it.L = clamp(textWidth(it.text, LEAF_FS) + 26 + num, 40, num ? 160 : 104);
      it.H = clamp(9 + it.L * 0.17, 17, 25);
    }
  };
  /**
   * A man and his wives as one unit (see fuseCouples). A name tag with one wife: one capsule in two halves sharing a
   * straight edge — his ALWAYS on the side read first (the right in Arabic), hers (in the wives' gold, a little smaller
   * type) after it: a wife's name read before her husband's would read as her own name and her father's («خديجة أحمد»).
   * Low on the side of the crown where her half would face the trunk (and she has children, whose branch must grow
   * outwards), the capsule stands upright instead: his half on top, hers below — read first in either language.
   * With several wives: his tag taller and rounder (flat sides), each wife a smaller pill stuck to its edge, by the order
   * of the marriages alone (the same whatever the options): the first on the side read first, the second on the other
   * side, the third above him, the fourth below, the next ones beside those (side by side, the earlier marriage on the
   * side read first). A married man with no children on the tree is a tag too, the size of a leaf (see sizeOne).
   * → on the man: arrs, his unit's arrangements [side by side, upright (one wife only)] — each {uw × uh: its box,
   * centred at ucx, ucy from his own centre; mw: his half's width; corners: his tag's; wives: [{dx, dy, w, corners, joint}]}.
   */
  const first = rtl ? 1 : -1; // (the side read first: the right in Arabic)
  // (the places of a trunk man's wives on the bark: the rule's — wifeSlots — or, a part of a leader, its wife's own side)
  const segSlots = (T) => T.leadSlots || wifeSlots('seg', T.wives.length);
  const unite = (it) => {
    const ws = it.wives || [];
    it.arrs = null;
    it.arr = null;
    if (!ws.length) return;
    // (the sizes, and the places of the rule — wifeSlots — round his tag: sizeAround, placeAround)
    sizeAround('tag', it, ws);
    const n = ws.length;
    // As read: the first wife on the side read first, the second on the other side, then above and below him.
    it.arrs = { read: placeAround('tag', it, ws, wifeSlots('tag', n), { first }) };
    // Upright (low on a side of the crown), on his right or his left: one wife — his half on top, hers below; several —
    // the first wife above him, the second on his outer side, the next below, then on his inner side, then above and
    // below — read from the top down, the first marriage still first; the places his own wood comes in by (from the
    // trunk's side: below him, his inner side) are the last taken, so that a wife's children's wood need not cross his.
    const up = (out) => placeAround('tag', it, ws, wifeSlots('tag', n, { upright: true }), { first, out, upright: true });
    if (n === 1) { const u = up('R'); it.arrs.R = u; it.arrs.L = u; } else for (const out of ['R', 'L']) it.arrs[out] = up(out);
  };
  /**
   * The arrangement of a man's unit at angle th of the crown (see unite): as read, unless low on a side of the crown,
   * where a wife on his inner side (towards the trunk) has children — her branch would have to pass him: upright. A
   * couple with no children on the tree (nothing grows from it) lies along the arc of its bunch: side by side as read
   * near the top of the crown, upright low on its sides — or, if the bunch's search picks it (arrPick, set while a
   * candidate is packed: see pack), upright wherever it is: so that the limbs into the brothers further along the bunch
   * pass none of the wives.
   */
  const SIDE_ARR = 50 * DEG;
  const BARE_ARR = 45 * DEG;
  let arrPick = 0;
  const arrOf = (m, th) => {
    if (!m.arrs) return null;
    const a = m.arrs.read;
    const up = m.arrs[th > 0 ? 'R' : 'L'];
    if (!m.children?.length) return arrPick || Math.abs(th) > BARE_ARR ? up : a;
    if (Math.abs(th) <= SIDE_ARR) return a;
    const inner = th > 0 ? 'L' : 'R';
    const blocked = a.wives.some((p, i) => p.slot === inner && m.children.some((c) => c.mother === m.wives[i]));
    return blocked ? up : a;
  };
  // Generations: depth 1 = the sons (and daughters) of the man at the top of the trunk; a wife is her husband's.
  // (a family laid out again — the fonts arrived — starts afresh: nothing of the previous layout is read back)
  const STATE = ['th', 'slot', 'need', 'x', 'y', 'box', 'bunch', 'nearHusband', 'axis', 'ang', 'base', 'side', 'stemFrom', 'inDir', 'done', 'iv', 'placedAt', 'seat', 'pip', 'parent', 'lorder', 'arr', 'arrs', 'dx', 'dy', 'joint', 'corners', 'ubox', 'onTrunk', 'sd', 'row', 'sideOf'];
  const fresh = (it) => { for (const k of STATE) delete it[k]; };
  const prep = (it, d, parent) => {
    fresh(it);
    it.depth = d;
    it.parent = parent;
    sizeOne(it);
    all.push(it);
    for (const w of it.wives || []) { fresh(w); w.depth = d; sizeOne(w); all.push(w); }
    unite(it);
    for (const c of it.children || []) prep(c, d + 1, it);
  };
  for (const it of fam.items) prep(it, 1, null);

  // Weights (for branch thickness): items in the subtree (wives included); a wife's: her own children's.
  const weigh = (it) => {
    it.weight = 1 + (it.wives || []).length + (it.children || []).reduce((s, c) => s + weigh(c), 0);
    for (const w of it.wives || []) w.weight = 1 + (it.children || []).filter((c) => c.mother === w).reduce((s, c) => s + c.weight, 0);
    return it.weight;
  };
  // (a part of a leader: the weight of the whole tree — its wood as thick as in the tree it belongs to)
  const weighed = fam.items.reduce((s, c) => s + weigh(c), 0) || 1;
  const total = fam.lead?.total || weighed;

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
  // (special trees: a numbered name carries its disc — NUM_W more; a daughter the line passes through is drawn with her
  // husband as one couple box across the trunk — not a line of the trunk's width; the root's honorific under his name)
  const chainTop = fam.chain.slice().reverse();
  // (a long trunk — more names than a trunk usually carries — never wraps a name: among so many lines, two would read
  // as two men; a long name shrinks a little more instead)
  const long = chainTop.length >= LONG_TRUNK;
  const MAX_TRUNK = 150;
  const maxRoom = MAX_TRUNK * 0.8 - 6;
  const numW = (p, fs) => (fam.numbers?.has(p.id) ? NUM_W * fs / TRUNK_FS2 : 0);
  const coupleOf = (p) => (fam.husbands?.has(p.id) ? fam.husbands.get(p.id) : undefined);
  const minLine = Math.max(0, ...chainTop.map((p, i) => {
    if (coupleOf(p) !== undefined) return 0;
    const text = leafName(p, l);
    const one = textWidth(text, i === 0 ? 14.5 : 11) + numW(p, i === 0 ? 14.5 : 11);
    if (long) return Math.min(one, maxRoom);
    return one <= maxRoom ? one : Math.max(...wrap(text, 12.5).map((x) => textWidth(x, 12.5)));
  }));
  const trunkW = Math.round(clamp(Math.max(30 + Math.sqrt(total) * 4.6, (minLine + 6) / 0.8, fam.minTrunkW || 0), 56, Math.max(MAX_TRUNK, fam.minTrunkW || 0)));
  const room = trunkW * 0.8 - 6;
  const names = chainTop.map((p, i) => {
    const husband = coupleOf(p);
    if (husband !== undefined) return coupleName(p, husband, i === 0 ? TRUNK_FS2 + 1 : TRUNK_FS2);
    const root = fam.honor && i === chainTop.length - 1;
    const base = i === 0 || root ? TRUNK_FS : TRUNK_FS2;
    const text = leafName(p, l);
    const num = numW(p, base);
    const one = textWidth(text, base) + num;
    const lines = !long && one * 10 / base > room ? wrap(text, base) : [text]; // wrap only when even 10px would not fit
    const widest = Math.max(...lines.map((x) => textWidth(x, base))) + num;
    const fs = widest > room ? Math.max(long ? 8.5 : 10, base * room / widest) : base;
    const n = { p, lines, fs };
    if (num) n.num = fam.numbers.get(p.id);
    if (root) {
      // the root's honorific (his nickname) in small text under his name: «صلى الله عليه / وآله وسلم»
      const honor = (p.nameStatus || 'known') === 'known' && !p.hideKunya ? bi(p.nickname, l) : '';
      if (honor) {
        n.sub = wrapTo(honor, SUB_FS, room, 600);
        const wide = Math.max(...n.sub.map((x) => textWidth(x, SUB_FS, 600)));
        n.subFs = wide > room ? Math.max(7.5, SUB_FS * room / wide) : SUB_FS;
      }
    }
    return n;
  });
  /**
   * A daughter the line passes through and her husband (the father of the next man): ONE couple box on the trunk, in
   * the shape of the crown's couples — his half on the side read first, a dot where they meet — both halves in the
   * men's colours (both of the line; always shown). `num` on a half: its disc.
   */
  function coupleName(wife, husband, fs) {
    const halves = [husband, wife].filter(Boolean).map((q) => {
      const text = leafName(q, l);
      const num = fam.numbers?.has(q.id) ? fam.numbers.get(q.id) : 0;
      return { p: q, text, num, w: textWidth(text, fs) + (num ? NUM_W : 0) + 18, h: COUPLE_H };
    });
    // (his half and hers placed as every unit's parts are — placeAround: hers after his, as read —, centred as one box)
    const [him, ...her] = halves;
    const u = placeAround('tag', him, her, wifeSlots('tag', her.length), { first });
    him.cx = -u.ucx;
    if (her.length) her[0].cx = u.wives[0].dx - u.ucx;
    return { p: wife, husband, couple: halves, lines: [], fs, w: u.uw, h: COUPLE_H, joint: her.length ? u.wives[0].joint[0] - u.ucx : null };
  }

  // Angular sectors: every item gets a slice of the fan in proportion to the room it and its descendants need
  // (footprint ÷ radius, on rings one generation apart; the first ring's radius is the smallest that fits). A man's
  // own footprint includes his wives (they sit beside him). The sectors are only the room each family may use:
  // its bunches are placed inside them, so neighbouring families never mix.
  const minR1 = trunkW * 0.5 + 46;
  let R1 = minR1;
  const ring = (k) => R1 + (k - 1) * RING_STEP;
  // (a man's own footprint is his unit's: his wives are fused to him)
  const unitFoot = (a, it, th) => (a?.uw ?? it.w) * Math.abs(Math.cos(th)) + (a?.uh ?? it.h) * Math.abs(Math.sin(th));
  // (a couple with no children: room for either way it may stand — the bunch's search chooses, see arrOf — and nearly
  // half as much again for the wood into it and past it, which runs along its wife's half)
  const BARE_ROOM = 1.45;
  const footAt = (it, th) => {
    if (it.kind !== 'tag') return leafFoot(it.L, it.H, th);
    if (!it.arrs || it.children?.length) return unitFoot(arrOf(it, th), it, th);
    return Math.max(unitFoot(it.arrs.read, it, th), unitFoot(it.arrs[th > 0 ? 'R' : 'L'], it, th)) * BARE_ROOM;
  };
  const needOf = (it, k) => {
    const r = ring(k);
    const th = it.th ?? 0;
    let own = footAt(it, th) + GAP;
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
      if (c.children) assign(c.lorder || c.children, lo, hi);
    }
  };
  if (fam.items.length) {
    const target = (fan[1] - fan[0]) * 0.92;
    // The sons of the top man by a wife on the trunk grow on her side of the crown, his sons by no drawn mother (from
    // the cap) in its middle: the crown is shared out on each side as on the whole, by need — the fuller side sets the
    // scale, so the cap's sons sit astride the top and the wood out of each pill stays on its own side of the trunk.
    const Tt = fam.trunk?.[fam.chain.length - 1];
    const sideOf = (it) => {
      const i = Tt ? Tt.wives.indexOf(it.mother) : -1;
      return i < 0 ? 0 : segSlots(Tt)[i].side === 'first' ? first : -first;
    };
    const sides = fam.items.map(sideOf);
    // (fuseUnit put them in the order of their mothers round his rim: one side, the middle, the other side)
    // (… when he has sons on both sides: by one side's wives only, they share the whole crown)
    const split = !fanSide && sides.includes(-1) && sides.includes(1) && sides.every((sd, i) => !i || (sd - sides[i - 1]) * (sides.at(-1) - sides[0]) >= 0);
    const sideNeeds = () => [-1, 0, 1].map((sd) => fam.items.reduce((t, c, i) => t + (sides[i] === sd ? c.need : 0), 0));
    const totalNeed = () => {
      const all = fam.items.reduce((s, c) => s + needOf(c, 1), 0);
      if (!split) return all;
      const [nL, nC, nR] = sideNeeds();
      return 2 * Math.max(nL, nR) + nC;
    };
    const assignFirst = () => {
      if (!split) return assign(fam.items, fan[0], fan[1]);
      const [nL, nC, nR] = sideNeeds();
      const c = fan[1] * nC / (2 * Math.max(nL, nR) + nC || 1);
      // (on each side, the angle to spare shared by need too — the room a son's family will need, his descendants' with
      // his own: the sons of every wife get room in proportion to the wood they will carry, near their mother's side)
      assign(fam.items.filter((_, i) => sides[i] === -1), fan[0], -c);
      assign(fam.items.filter((_, i) => sides[i] === 0), -c, c);
      assign(fam.items.filter((_, i) => sides[i] === 1), c, fan[1]);
    };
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
      assignFirst();
    }
  }

  // The crown is sized by the area of its foliage and centred a little above the fork, so it sits on the
  // trunk like a ball.
  const area = all.reduce((s, it) => s + (it.kind !== 'leaf' ? (it.w + 8) * (it.h + 8) : (it.L + 4) * (it.H + 6)), 0);
  const crownR = Math.sqrt(area / 0.62 / ((fan[1] - fan[0]) / 2)) + minR1 * 0.5;
  // (a part of a leader: its centre at least its way's rise above her pill — on the leader's axis, or at its edge)
  const lift = fam.items.length ? Math.max(clamp(crownR * 0.22, 20, 700), fanSide ? 12 + way.rise : 0) : 0;
  const O = [fanSide && way.off ? fanSide * (trunkW * 0.35 + LEAD_AIR) : 0, -lift];
  const at = (r, th) => [O[0] + kx * r * Math.sin(th), -lift - r * Math.cos(th)];
  const polar = (x, y) => [Math.hypot((x - O[0]) / kx, y - O[1]), Math.atan2((x - O[0]) / kx, -(y - O[1]))];
  const nameRows = names.reduce((s, n) => s + n.lines.length, 0);
  // The names down the trunk, the top one first (n.y: the centre of its first line): the lines of one (wrapped) name
  // sit closer together than two names; a couple box takes the height of its box, an honorific its small lines.
  // The trunk's units (see fuseUnit): each trunk man's wives as pills on the bark beside his name — ONE rule for every
  // man of the trunk, the top man and his ancestors alike (wifeSlots 'seg'): the first wife on the side read first, the
  // second on the other side, then on down the trunk, row by row from his name; the pills of a side one width (its
  // widest), sized as the crown's several wives; ROW_GAP between the rows. His band of the trunk grows to hold them: the
  // next man's name starts below it.
  const trunkPills = [];
  const unitAt = new Map(); // names row → its trunk man, when he has wives
  for (const T of fam.trunk || []) {
    if (!T?.wives.length) continue;
    unitAt.set(names.length - 1 - T.index, T);
    T.slots = segSlots(T);
    T.wives.forEach((w, i) => {
      fresh(w);
      Object.assign(w, { text: leafName(w.p, l), depth: 0, side: true, sideOf: T.index, onTrunk: true, sd: T.slots[i].side === 'first' ? first : -first, row: T.slots[i].row });
      const kids = T.children.filter((c) => c.mother === w);
      w.weight = 1 + kids.reduce((t, c) => t + (c.weight || 1), 0);
      trunkPills.push(w);
    });
    // (sized as one rule has every unit's parts: sizeAround; his band of the trunk as tall as their rows: segRows)
    sizeAround('seg', T, T.wives);
    T.rowsOf = segRows(T.wives, T.slots);
  }
  // His name keeps its size (the size it has with no wives): the first row of his wives' pills lies level with his name
  // when his name fits between their rings with NAME_AIR of bark on each side — else just below his name (ROW_GAP under
  // it). One rule for every man of the trunk; which of the two, the trunk's drawn outline at his name decides (a second
  // pass, once it is known).
  const nameFoot = (n) => (n.lines.length - 1) * (n.fs + 2) + n.fs * 0.6 + (n.sub ? n.sub.length * (n.subFs + 4) + 2 : 0);
  const dropOf = (n, T) => (T.below ? nameFoot(n) + ATTACH.ROW_GAP + T.rowsOf.pitch[0] / 2 : 0);
  let yAcc;
  let banded;
  const layNames = () => {
    // (a part of a leader: its wife's pill its way's rise below the crown's centre, on the leader's column — above the top
    // of its own trunk)
    yAcc = fam.lead?.up ? Math.min(way.rise - lift, -12) : 40;
    banded = false;
    let bandEnd = -Infinity; // (the foot of the last band of pills: the next man's pills keep MAN_GAP below it)
    // (a trunk that carries a fork has the feet of its trunks fading into its top down to FADE: its pills keep below them)
    const bandTop = fam.trunkKind === 'base' || fam.trunkKind === 'carrier' ? FADE : -Infinity;
    names.forEach((n, row) => {
      if (n.couple) { n.y = Math.max(yAcc + 4, bandEnd + ATTACH.MAN_GAP + n.h / 2); yAcc = n.y + n.h / 2 + 14; return; }
      const T = unitAt.get(row);
      // (his band: from the top of his first row — or of his name, his rows below it — to the foot of his last row)
      const drop = T ? dropOf(n, T) : 0;
      const top = T ? (T.below ? -n.fs * 0.6 : T.rowsOf.band[0]) : 0;
      n.y = T ? Math.max(yAcc, Math.max(bandEnd, bandTop) + ATTACH.MAN_GAP - top) : yAcc;
      yAcc = n.y + n.lines.length * (n.fs + 2) + 8;
      if (n.sub) {
        n.subY = n.sub.map((_, j) => n.y + n.fs * 0.5 + 6 + n.subFs * 0.5 + j * (n.subFs + 4));
        yAcc += n.sub.length * (n.subFs + 4) + 2;
      }
      if (T) {
        n.band = [n.y + top, n.y + drop + T.rowsOf.band[1]];
        bandEnd = n.band[1];
        if (n.band[1] + 8 > yAcc) { yAcc = n.band[1] + 8; banded = true; }
      }
    });
  };
  // (a long trunk — more names than the usual trunk holds — is as tall as its names need, and a little more; a trunk
  // whose men's wives lengthened their bands, too)
  const trunkHOf = () => Math.max(Math.round(clamp(Math.max(38 + nameRows * 20 + 34, crownR * 0.4), 90, 220)) + extra, yAcc + 30 > 220 || banded ? Math.round(yAcc + 30) : 0);
  // (… and its drawn outline: where the wood leaving it starts — see portOf — and where its wives' pills lie)
  const unitsOn = (edge) => {
    for (const [row, T] of unitAt) {
      const n = names[row];
      const u = placeAround('seg', { edge, y: n.y + dropOf(n, T) }, T.wives, T.slots, { first });
      T.rowY = u.rowY;
      T.wives.forEach((w, i) => { const a = u.wives[i]; Object.assign(w, { x: a.dx, y: u.rowY[0] + a.dy, w: a.w, dx: a.dx, dy: a.dy, corners: a.corners, joint: a.joint }); });
    }
  };
  /** Does his name, at its own size, lie between the rings of his first row's pills with NAME_AIR to spare? */
  const nameFits = (n, T) => {
    if (n.couple) return true;
    const room = Math.min(...T.wives.filter((w) => w.row === 0).map((w) => Math.abs(w.joint[0]))) - ATTACH.JOINT_R - ATTACH.NAME_AIR;
    const wide = Math.max(...n.lines.map((x) => textWidth(x, n.fs))) + (n.num ? NUM_W * n.fs / TRUNK_FS2 : 0);
    return wide / 2 <= room;
  };
  let trunkH;
  let edge;
  for (const T of unitAt.values()) T.below = false;
  for (let pass = 0; pass <= unitAt.size; pass++) {
    layNames();
    trunkH = trunkHOf();
    edge = trunkEdge(fam.trunkKind || 'plain', trunkW, trunkH, fam.lead?.up || 0);
    unitsOn(edge);
    // (a man whose name does not fit beside his pills has them below it — the trunk then grows: laid out again)
    // (a part of a leader draws no names: its pill level with the top man's)
    const misfits = fam.lead ? [] : [...unitAt].filter(([row, T]) => !T.below && !nameFits(names[row], T));
    if (!misfits.length) break;
    for (const [, T] of misfits) T.below = true;
  }
  const seg = { k: 'seg', edge, W: trunkW };

  // Bunches, generation by generation: all the children a father has on the tree (and the wives of each, right
  // beside him) are placed side by side in birth order on an arc around the crown centre — one row, or two
  // staggered rows for a large family — centred as near his direction as his sector allows, further out than
  // him. The whole bunch settles at the nearest free spot (oriented boxes on a spatial grid), and a soft band
  // behind it is reserved too, so no other family's leaf or tag ever sits inside or between a set of brothers.
  const grid = new Grid(48);
  grid.add(Object.assign(obb(0, trunkH / 2 - 6, trunkW + 8, trunkH + 12), { trunk: true }));
  // (a couple box across the trunk: nothing else sits on it)
  for (const n of names) if (n.couple) grid.add(Object.assign(obb(0, n.y, n.w + 10, n.h + 10), { trunk: true }));
  // (the trunk men's wives: fixed on the bark, like the names — nothing else sits on them)
  // (reserved as every tag and pill is: 3 units of air round it)
  for (const w of trunkPills) { w.box = obb(w.x, w.y, w.w + 6, w.h + 6); w.box.who = w; grid.add(w.box); }
  // (a part of a leader: the leader rises above its pill, on up past the parts above — nothing of it, wood included,
  // comes near it: LEAD_AIR)
  if (fam.lead?.up) { const hw = edge.half(-1) + LEAD_AIR; grid.add(Object.assign(obb(0, -12 - fam.lead.up / 2, hw * 2, fam.lead.up), { lead: true })); }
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
    const t = [kx * Math.cos(th) / sc, Math.sin(th) / sc]; // along the arc (θ increasing)
    const u = [Math.sin(th) / sc, -kx * Math.cos(th) / sc]; // outwards
    if (m.kind !== 'leaf') {
      const a = arrOf(m, th);
      const bw = (a?.uw ?? m.w) + 6;
      const bh = (a?.uh ?? m.h) + 6;
      return { axis: null, ang: 0, tang: bw * Math.abs(t[0]) + bh * Math.abs(t[1]), rad: bw * Math.abs(u[0]) + bh * Math.abs(u[1]) };
    }
    // A leaf points away from the crown (left / right, tilted up ≤30°, down ≤14°); near the top of the crown, away
    // from the middle of its bunch, so a bunch opens like a fan.
    const side = Math.abs(th) > 0.7 ? Math.sign(th) : (Math.sign(th - thc) || Math.sign(th) || (rtl ? 1 : -1));
    const elev = clamp(Math.PI / 2 - Math.abs(th), -14 * DEG, 30 * DEG);
    const axis = [side * Math.cos(elev), -Math.sin(elev)];
    const nrm = [-axis[1], axis[0]];
    const [bw, bh] = leafBox(m);
    const dot = (a, b) => Math.abs(a[0] * b[0] + a[1] * b[1]);
    return { axis, ang: Math.atan2(axis[1], axis[0]), tang: bw * dot(axis, t) + bh * dot(nrm, t), rad: bw * dot(axis, u) + bh * dot(nrm, u) };
  };
  /** The reserved box of a leaf along and across its axis. */
  const leafBox = (m) => [m.L * 0.94 + 3, m.H * 0.86 + 3];
  /**
   * The member m placed with its unit's centre at (x, y) (orientation q from orient): its own centre, its stem (a
   * leaf), the unit's box, and its parts — himself and each wife fused to him — each with its own centre, box, axis.
   */
  const placeUnit = (m, x, y, q, th) => {
    if (m.kind === 'tag') {
      const a = arrOf(m, th);
      if (!a) { const box = obb(x, y, m.w + 6, m.h + 6); return { x, y, box, base: null, arr: null, parts: [{ it: m, x, y, box, pip: null }] }; }
      const mx = x - a.ucx;
      const my = y - a.ucy;
      const box = obb(x, y, a.uw + 6, a.uh + 6);
      const parts = [{ it: m, x: mx, y: my, box: obb(mx, my, a.mw + 6, m.h + 6), pip: null }];
      m.wives.forEach((w, i) => { const p = a.wives[i]; parts.push({ it: w, x: mx + p.dx, y: my + p.dy, box: obb(mx + p.dx, my + p.dy, p.w + 6, w.h + 6), pip: null, at: p }); });
      return { x: mx, y: my, box, base: null, arr: a, parts };
    }
    const [bw, bh] = leafBox(m);
    const ax = q.axis;
    const box = obb(x, y, bw, bh, q.ang);
    const base = [x - ax[0] * m.L / 2, y - ax[1] * m.L / 2];
    const pip = pipBox(x, y, ax, m.L);
    return { x, y, box, base, parts: [{ it: m, x, y, box, axis: ax, ang: q.ang, base, pip }] };
  };
  /** The pip of a leaf (the dot in its generation's colour where its twig meets it; see treeSvg) as a box, its margin included. */
  const pipBox = (x, y, axis, L) => obb(x - axis[0] * (L / 2 - 1.2), y - axis[1] * (L / 2 - 1.2), PIP * 2, PIP * 2);
  /**
   * The members of a bunch on the arc of radius r centred at thc (rows: 1 or 2; pick: how its couples with no children
   * stand, see arrOf) → {ok (no two overlap), spots, span…}.
   */
  const pack = (members, r, thc, rows, gap, warm = null, pick = 0) => {
    arrPick = pick;
    try { return packAt(members, r, thc, rows, gap, warm, pick); } finally { arrPick = 0; }
  };
  const packAt = (members, r, thc, rows, gap, warm, pick) => {
    const n = members.length;
    const wived = rows === 2 && members.some((m) => m.spouseOf);
    // Two rows: the men who have children of their own (name tags) in the outer row — their branches then grow out
    // freely, over none of their brothers — the leaves in turn in the inner and the outer row (a man and his wives
    // stay in one row); in each row the leaves keep room between them for the twigs of the other row.
    const row = [];
    let alt = 0;
    for (const m of members) {
      if (rows === 1 || m.spouseOf) row.push(0);
      else if (m.kind === 'tag' && m.children?.length) row.push(1); // (a father: the outer row, his bunch grows beyond)
      else { row.push(alt); alt = 1 - alt; }
    }
    members.forEach((m, i) => { if (m.spouseOf) row[i] = row[members.indexOf(m.spouseOf)]; });
    // warm = a nearby packing of the same bunch (the previous candidate of the scan): one pass is then enough
    const warmOk = warm && warm.rows === rows && warm.gap === gap && warm.pick === pick && Math.abs(warm.r - r) < 10 && Math.abs(warm.thc - thc) < 0.08;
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
      const u = placeUnit(m, x, y, q, ths[i]);
      return { m, x: u.x, y: u.y, r: rr, th: ths[i], box: u.box, base: u.base, arr: u.arr, parts: u.parts, pip: u.parts[0].pip, axis: q.axis, ang: q.ang, tang: q.tang, rad: q.rad };
    });
    ok = true;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j <= Math.min(n - 1, i + 4); j++) if (collide(spots[i].box, spots[j].box)) { ok = false; extra[j] += 3; break; }
    }
    if (ok) break;
    }
    const radIn = Math.max(...spots.filter((q, i) => !row[i] || !row.includes(0)).map((q) => q.rad / 2));
    const radAll = Math.max(...spots.map((q) => q.rad / 2));
    return { ok, spots, span, rows, rowGap, rowLen: rowGap * radScale(thc), radIn, radAll, r, thc, gap, pick, extra, offs: ths.map((a) => a - thc) };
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
    pk.spots.forEach((q, i) => { th = Math.max(th, members[i].kind === 'tag' ? (q.arr?.uh ?? members[i].h) : members[i].H); });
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
  // knot — from the fork, for the sons of the man at the top of the trunk — to each child; a mother's children's branch
  // starts in her pill. Thickness follows the weight of the subtree.
  const wMax = trunkW * 0.46;
  const wMin = 2.2;
  const widthOf = (weight) => wMin + (wMax - wMin) * Math.sqrt((weight || 1) / total);
  const unit = (a, b) => { const dx = b[0] - a[0]; const dy = b[1] - a[1]; const d = Math.hypot(dx, dy) || 1; return [dx / d, dy / d]; };
  const along = (p, d, k) => [p[0] + d[0] * k, p[1] + d[1] * k];
  /** The shape of an item placed at q (its own place, or a candidate's): see portOf. */
  const boxOf = (o, q = o) => ({ k: 'box', x: q.x, y: q.y, w: o.w, h: o.h, centre: !o.fused });
  // The ends of a piece of wood, each a shape and the aim of the wood there ([S, aim]: see portOf) — woodBetween takes
  // these, never points, and finds the two ports itself.
  /** A source: a man's tag (its centre), a wife's pill (towards the edge her wood leaves by: growthDir). */
  const outEnd = (o) => [boxOf(o), { dir: o.fused ? growthDir(o) : null }];
  /** A member placed at q, as the wood reaches him with no way in of its own: a tag's centre, a leaf's stem (and the
   * stem of anything placed by its stem, q.base: a side shoot's leaf or leaning tag). */
  const inEnd = (m, q) => (m.kind !== 'leaf' && !q.base ? [boxOf(m, q), null] : [{ k: 'leaf', base: q.base || [q.x - q.axis[0] * m.L / 2, q.y - q.axis[1] * m.L / 2] }, null]);
  /** A man's own half of the unit he and his wives make, at q (a couple with no children: the half the twig ends in). */
  const halfOf = (m, q) => ({ ...boxOf(m, q), w: q.arr?.mw ?? m.w });
  /** The end of a side branch's leaf or tag (it), where his children's twigs leave it (tag: he is a man with a family). */
  const tipEnd = (it, tag) => [{ k: 'tip', base: it.base, axis: it.axis, L: it.L, tag }, null];
  /** A knot at K: where a branch ends and the twigs and limbs leave it. */
  const knotAt = (K) => [{ k: 'knot', at: K }, null];
  /** The far end of a short stub tried out of a source o along d, e past its port (exitOf: is that way out free?). */
  const stubEnd = (o, d, e) => [{ k: 'knot', at: along(startOf(o), d, e) }, null];
  /** The trunk, at a socket (aim: {cap} or {side, y}: see portOf). */
  const trunkAt = (aim) => [seg, aim];
  /** Where a member's wood ends: a tag's centre, a leaf's stem. */
  const endOf = (m, q) => portOf(...inEnd(m, q), 'in');
  /** Straight out from the crown centre, at a point (the direction in which r grows on the crown's ellipse). */
  const outOf = (p) => { const th = polar(p[0], p[1])[1]; return unit([0, 0], [kx * Math.sin(th), -Math.cos(th)]); };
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
  /**
   * Where the branch to a bunch starts: at its father's tag — or, for a mother's children, in her own pill (her half of
   * a capsule, or her pill beside her husband's tag).
   */
  // (in her pill, towards its edge where her wood leaves it — growthDir: a wife's pill on the trunk as any other)
  const startOf = (o) => portOf(...outEnd(o), 'out');
  /** The widest wood a wife's pill lets out (its aperture): her pill's height less 8 — on the trunk as in the crown. */
  const apOf = (o) => apertureOf(o);
  /**
   * Her lane: how far out her wood must be before it rises past the pills above hers on her side of the trunk — past
   * their column, and past the lanes of the wood out of those of them with children (each as wide as its aperture):
   * the wood out of the pills on a side nests, the higher pill's inside, so none crosses another.
   */
  const laneOf = (o) => {
    const ws = fam.trunk[o.sideOf].wives.filter((w) => w.sd === o.sd);
    const above = ws.filter((w) => w.row < o.row && fam.trunk[o.sideOf].children.some((c) => c.mother === w));
    return Math.max(...ws.map((w) => Math.abs(w.x) + w.w / 2)) + above.reduce((t, w) => t + apOf(w) + 2 * (1.5 + CORRIDOR), 0);
  };
  /** How high the pills above hers on her side reach, from the top of the highest to the foot of the lowest (null: none). */
  const aboveOf = (o) => {
    const ws = fam.trunk[o.sideOf].wives.filter((w) => w.sd === o.sd && w.row < o.row);
    return ws.length ? [Math.min(...ws.map((w) => w.y - w.h / 2)), Math.max(...ws.map((w) => w.y + w.h / 2))] : null;
  };
  /**
   * The first way out of a source: a wife's pill on the trunk — level, out through her outer end, away from her husband
   * (never up across the co-wives' pills above hers); a wife's pill in the crown — outerOf; a man — out of the crown.
   */
  const growthDir = (o) => (o.onTrunk ? [o.sd, 0] : o.fused ? outerOf([o.x, o.y], o.dx, o.dy) : o.inDir || outOf([o.x, o.y]));
  /**
   * The first way out of a mother's pill (dx, dy: where she sits from her husband): between straight out of the crown
   * and away from him — or, where away from him is towards the trunk (her pill on his inner side), out of her pill's
   * edge that faces outwards (its top, when level), never back past him.
   */
  const outerOf = (S, dx, dy) => {
    const out = outOf(S);
    const away = unit([0, 0], [dx, dy]);
    if (out[0] * away[0] + out[1] * away[1] > -0.25) return unit([0, 0], [out[0] + away[0] * 0.6, out[1] + away[1] * 0.6]);
    let p = [-away[1], away[0]];
    const pd = p[0] * out[0] + p[1] * out[1];
    if (pd < -0.05 || (Math.abs(pd) <= 0.05 && p[1] > 0)) p = [-p[0], -p[1]];
    return p;
  };
  const BENDS = 5;
  /**
   * How many ways a branch may leave its father: BENDS out of a tag; out of a mother's pill also straight up and
   * straight down; out of her pill on the trunk, level out of its outer end, by each of her lanes (WAYS.pill).
   */
  const PILL_LANES = [0, 10, 20];
  const bendsOf = (father) => (father.onTrunk ? PILL_LANES.length : father.fused ? BENDS + 2 : BENDS);
  /** The way a branch leaves its father (see branchOf); from a mother's pill also straight up and straight down. */
  const branchStart = (father, K, bend) => {
    if (father.onTrunk) return growthDir(father);
    const S = startOf(father);
    const ch = unit(S, K);
    const d0 = father.fused ? outerOf([father.x, father.y], father.dx, father.dy) : father.inDir || outOf(S);
    let dS = bend >= BENDS ? [0, bend === BENDS ? -1 : 1] : bend < 3 ? [d0, outOf(S), ch][bend] : turnTo(ch, [-ch[1] * (bend === 3 ? 1 : -1), ch[0] * (bend === 3 ? 1 : -1)], 75 * DEG);
    // (never leaving him away from the knot: the tapered outline would fold back on itself)
    const lean = dS[0] * ch[0] + dS[1] * ch[1];
    if (lean < 0.4) dS = unit([0, 0], [dS[0] + ch[0] * (0.4 - lean) * 2.5, dS[1] + ch[1] * (0.4 - lean) * 2.5]);
    return dS;
  };
  /** How thick a branch leaves its father: by his weight — out of a wife's pill never thicker than her pill (else its
   * edge runs over her husband's half beside it, or over the pills above and below hers on the trunk). */
  const branchW0 = (father) => Math.min(widthOf(father.weight) * 0.9, father.fused ? apertureOf(father) : Infinity);
  const branchOf = (father, K, weight, bend, dK) => {
    const S = startOf(father);
    const dS = branchStart(father, K, bend);
    const dist = Math.hypot(K[0] - S[0], K[1] - S[1]);
    const w0 = branchW0(father);
    const w1 = father.fused ? Math.min(w0, endWidth(father, weight)) : endWidth(father, weight);
    // (out of her pill on the trunk: level out of it, past the pills on her side, then into the knot along the fan)
    if (father.onTrunk) return woodBetween(outEnd(father), knotAt(K), 'pill', bend, { ...pillLane(father), more: PILL_LANES[bend], P2: along(K, dK, -dist * 0.35), w0, w1, kind: 'branch', from: father, to: null, depth: father.depth + 0.5, keep: { fan: dK, knotR: w1 / 2 } });
    // (out of a couple's joint or a wife's pill: first well clear of the capsule, then on to the knot)
    const lead = father.fused ? Math.max(dist * 0.4, Math.min(dist * 0.55, 20)) : dist * 0.4;
    return woodBetween(outEnd(father), knotAt(K), 'branch', bend, { dS, lead, dK, dist, w0, w1, kind: 'branch', from: father, to: null, depth: father.depth + 0.5, keep: { fan: dK } });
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
   * the brothers. → [E (its end), P2 (that point), d (the way in), N (the 'near' way only: where it ends instead), to
   * (the end the wood reaches: his shape and its way in, for woodBetween)]
   */
  // (straight in first; then slanting, if a brother is in the way; into a man with wives fused to him, also straight up
  // or down into his own half — so as to pass under no wife's pill)
  const AIMS = [0, 35 * DEG, -35 * DEG, 65 * DEG, -65 * DEG];
  const AIMS_FUSED = ['up', 0, 35 * DEG, -35 * DEG, 65 * DEG, -65 * DEG, 'down']; // (up into his own half first)
  // (into a couple with no children — nothing grows from it: first straight to the edge of his half nearest the knot,
  // where it ends, like a twig at a leaf's stem)
  const AIMS_BARE = ['near', ...AIMS_FUSED];
  const aimList = (m) => (!m.arrs ? AIMS : m.children?.length ? AIMS_FUSED : AIMS_BARE);
  const aimsOf = (m) => aimList(m).length;
  const aimOf = (m, q, S, v = 0, reach = 10) => {
    const E = endOf(m, q);
    const dist = Math.hypot(E[0] - S[0], E[1] - S[1]);
    const o = outOf(E);
    const a = aimList(m)[v];
    if (a === 'near') {
      const to = [halfOf(m, q), { from: S }];
      const N = portOf(...to, 'in');
      const d = unit(S, N);
      return [E, along(N, d, -Math.min(Math.hypot(N[0] - S[0], N[1] - S[1]) * 0.4, reach)), d, N, to];
    }
    const d = typeof a === 'string' ? [0, a === 'up' ? -1 : 1] : [o[0] * Math.cos(a) - o[1] * Math.sin(a), o[0] * Math.sin(a) + o[1] * Math.cos(a)];
    // (a limb ends just inside its son's tag, where it enters it — against the way in; a twig, at a leaf's stem)
    return [E, along(E, d, -Math.min(dist * 0.4, m.kind === 'tag' ? m.h / 2 + 8 : reach)), d, null, m.kind === 'tag' ? [boxOf(m, q), { dir: d }] : inEnd(m, q)];
  };
  /**
   * The wood of a bunch (spots[i] = {x, y, axis} of members[i]; K = its knot) as Bézier pieces:
   * {c: [p0, p1, p2, p3], w0, w1, kind: branch | limb | twig | stalk, from, to, depth}.
   * fit (a test of one piece): each twig, limb and stalk takes the first way in (AIMS) that passes it → null if one
   * finds none.
   */
  /**
   * ONE producer of wood (see the header): every piece joins two shapes — from, the source it leaves, and to, the target
   * it reaches, each [shape, aim] (outEnd, inEnd, knotAt, trunkAt; aimOf's way in) — at their ports, which it finds
   * itself (portOf: S, where it leaves, E, where it arrives); its inner control points by its way (WAYS, below).
   * o: its widths (w0 → w1), kind, ends (from: the item it leaves — null, the trunk; to: the item it reaches — null, a
   * knot), depth, and what the layout keeps with it (keep: root — the trunk man it leaves —, fan, dE).
   */
  const woodBetween = (from, to, way, v, o) => {
    if (!from?.[0]?.k || !to?.[0]?.k) throw new TypeError('woodBetween joins two shapes, never two points');
    const S = portOf(from[0], from[1], 'out');
    const E = portOf(to[0], to[1], 'in');
    const [p1, p2] = WAYS[way](S, E, v, o);
    const pc = { c: [S, p1, p2, E], w0: o.w0, w1: o.w1, kind: o.kind, from: o.from ?? null, to: o.to ?? null, depth: o.depth, ...o.keep };
    // (its two ends, kept with it — not drawn: a piece split at a knot is two pieces between the same ends and the knot)
    return Object.defineProperty(pc, 'ends', { value: [from, to] });
  };
  /** The cap's way into a child of the top man (see WAYS.cap): just under him, from the crown centre's side. */
  const capInto = (m, E, v) => {
    const [rE, thE] = polar(E[0], E[1]);
    return v < 4 ? at(Math.min(rE * [0.5, 0.3, 0.7, 0.5][v], minR1 * [0.6, 0.4, 0.9, 0.6][v]), thE) : [E[0], E[1] + m.h / 2 + [24, 12][v - 4]];
  };
  /** Her pill on the trunk, for her branch's lane (see laneX). */
  const pillLane = (o) => ({ sd: o.sd, out: Math.abs(o.x) + o.w / 2, colX: laneOf(o), above: aboveOf(o), y: o.y, h: o.h });
  /**
   * How far out (X, from the trunk's axis on her side) a piece out of a wife's pill on the trunk must turn up to keep
   * clear of the pills above hers on her side (level with y0…y1, as far out as x0): its first control point at
   * (X, her height), its second at (X, y2) — or, given P2, there whatever X —, its widths w0…w1; wherever it is not still
   * level with her own pill. The piece is linear in X, so each of its points asks for an X of its own: the most of them.
   */
  const laneX = (S, E, y2, P2, [y0, y1], x0, o) => {
    const air = 1.5 + CORRIDOR;
    let X = o.out + 2;
    for (let i = 1; i < 32; i++) {
      const t = i / 32;
      const [c0, c1, c2, c3] = [(1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t * t, t ** 3];
      const y = (c0 + c1) * S[1] + c2 * (P2 ? P2[1] : y2) + c3 * E[1];
      const hw = (o.w0 + (o.w1 - o.w0) * t) / 2;
      if (y - hw >= o.y - o.h / 2 - 0.5) continue; // (level with her own pill)
      if (y - hw > y1 + air || y + hw < y0 - air) continue;
      const a = o.sd * (c0 * S[0] + c3 * E[0] + (P2 ? c2 * P2[0] : 0));
      const b = c1 + (P2 ? 0 : c2);
      X = Math.max(X, Math.min(o.out + 160, (x0 + air + hw - a) / b));
    }
    return X;
  };
  const WAYS = {
    // a father's branch to his knot: out of him by its bend (branchStart), into the knot along the fan of its twigs
    branch: (S, K, v, o) => [along(S, o.dS, o.lead), along(K, o.dK, -o.dist * 0.35)],
    // a short straight stub out of him (a way out tested: exitOf)
    stub: (S, E, v, o) => [along(S, o.dS, o.e / 3), along(S, o.dS, o.e * 2 / 3)],
    // from a knot within the fan, towards a point just inside the child (aimOf: o.P2), then up into him
    // (o.reach: how far its first handle may reach — a crown knot's, 16; a knot of a mother's on the trunk's, unbounded)
    aim: (K, E, v, o) => [along(K, turnTo(o.dK, unit(K, o.P2), TWIG_FAN), Math.min(Math.hypot(o.P2[0] - K[0], o.P2[1] - K[1]) * 0.35, o.reach ?? 16)), o.P2],
    // from the cap of the trunk: up the middle, then out along the child's own direction from the crown centre — so the
    // sons of the top man grow apart like the ribs of a fan, each in his own sector (or, if a brother or a sister is in
    // the way, turning out sooner or later; or up into him from right below his own half: past the wives fused to him)
    cap: (S, E, v, o) => [[S[0] * 0.3, -lift * [0.85, 0.85, 0.85, 0.5, 0.85, 0.5][v]], capInto(o.to, E, v)],
    // a leaf of the first generation low beside the trunk: from the trunk's side at its own height (or its top corner)
    low: (S, E, v, o) => { const d = Math.hypot(E[0] - S[0], E[1] - S[1]); return [along(S, unit([0, 0], [o.sd, [-0.25, -0.6, -0.35][v]]), d * 0.4), along(E, outOf(E), -Math.min(d * 0.3, 10))]; },
    // out of a wife's pill on the trunk: level out of her pill and on, out past the pills on her side of the trunk
    // (never under a co-wife's: o.more further out than it must), then into its knot along the fan (o.P2)
    pill: (S, E, v, o) => {
      const X = (o.above ? laneX(S, E, null, o.P2, o.above, o.colX, o) : o.out + 2) + o.more;
      return [[o.sd * X, S[1]], o.P2];
    },
    // a stretch of another way's curve, split at a knot (see knotted): its own inner points
    part: (S, E, v, o) => [o.p1, o.p2],
    // a side shoot from the trunk (or from his mother's pill on it): out of the bark, then into its stem
    side: (S, E, v, o) => { const dist = Math.hypot(E[0] - S[0], E[1] - S[1]); return [along(S, [Math.sign(E[0] - S[0]), ATTACH.BARK_DIR], dist * 0.4), along(E, o.axis, -dist * 0.3)]; },
    // a side branch's twigs: stacked — curling up and back from the tip of his leaf — or spread from its knot
    stack: (S, E, v, o) => [along(o.K, o.axis, 9), along(E, o.axis, 9)],
    spread: (S, E, v, o) => [o.K, along(E, o.axis, -o.r * 0.45)],
  };
  /**
   * A mother's wood into a leaf (or a couple with no children) is her BRANCH as far as a knot, then a twig — wherever she
   * is drawn: in the crown, the knot of her bunch (knotOf); on the trunk, where her sons fan out round the fork each by
   * his own way out of her pill, the knot of that way: on it, KNOT_AIR (and the branch's half-width) short of the child —
   * so a twig is only ever the last short stretch into a leaf, never a long thin line across the crown. pc: the way from
   * her pill into the child (its widths: her branch's), split there (the same curve: the branch, then the twig as thin as
   * a crown twig into a bunch of his weight) → [branch, twig] — or [pc] as a twig from her pill, where the knot would not
   * lie KNOT_AIR clear of her pill too; null: the knot does not fit (on an item, a band, a pip: see knotFits).
   */
  const knotted = (pc, src, m, q, spots, fit) => {
    const c = pc.c;
    const twig = () => Object.assign(pc, { w0: Math.min(clamp(wMax * 0.3, 2.4, 6), apOf(src)), w1: 1.1 });
    // (walking back from the child: the first point of the way clear of him by the knot's air — the knot a round joint
    // as wide as the branch that ends there)
    const knotR = pc.w1 / 2;
    const air = Math.max(ATTACH.KNOT_AIR + knotR, (knotR + 2) * 1.5);
    const own = obb(src.x, src.y, src.w, src.h);
    let t = 1;
    for (; t > 0; t -= 1 / 48) if (pointGap(bez(c, t), q.box) >= air) break;
    if (t <= 0 || pointGap(bez(c, t), own) < air) return [twig()];
    const K = bez(c, t);
    if (fit && !knotFits(K, knotR, spots)) return null;
    // (the curve split at t — de Casteljau: the two pieces draw the very same line)
    const lerp = (a, b) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const a = lerp(c[0], c[1]); const b = lerp(c[1], c[2]); const e = lerp(c[2], c[3]);
    const d = lerp(a, b); const f = lerp(b, e);
    return [
      woodBetween(pc.ends[0], knotAt(K), 'part', 0, { p1: a, p2: d, w0: pc.w0, w1: pc.w1, kind: 'branch', from: src, to: null, depth: src.depth + 0.5, keep: { knotR } }),
      woodBetween(knotAt(K), pc.ends[1], 'part', 0, { p1: f, p2: e, w0: clamp(widthOf(m.weight) * 0.45, 1.8, 4.5), w1: 1.1, kind: 'twig', from: src, to: m, depth: m.depth }),
    ];
  };
  /**
   * A mother on the trunk with several children: her ONE knot — {K, dK: the way it opens, w1: her branch's width there,
   * weight} —, made with her branch before any of them is placed (see placeFirst); each child's limb or twig leaves it.
   */
  const pillKnot = new Map();
  /** (… and the way kept from her knot to each child's room until he is placed: his token, see placeFirst) */
  const corrOf = new Map();
  /**
   * A way in from the trunk — from a mother's knot there, or from her pill — runs far: its last handle as long as a
   * crown limb's (CURVE_IN of the way's length), so it bends into the child as the crown's wood does, not a straight pole:
   * P2 (aimOf's point just inside him) moved out from his port along the same line — the same way in.
   */
  const CURVE_IN = 0.3;
  const longIn = (P2, to, from) => {
    const E = portOf(...to, 'in');
    const l = Math.hypot(P2[0] - E[0], P2[1] - E[1]);
    const want = Math.hypot(E[0] - from[0], E[1] - from[1]) * CURVE_IN;
    return l >= want || l < 1e-6 ? P2 : along(E, unit(E, P2), want);
  };
  /**
   * The wood of a bunch (spots[i] = {x, y, axis} of members[i]; K = its knot) as Bézier pieces:
   * {c: [p0, p1, p2, p3], w0, w1, kind: branch | limb | twig | stalk, from, to, depth}.
   * fit (a test of one piece): each twig, limb and stalk takes the first way in (AIMS) that passes it → null if one
   * finds none. src: the pill on the trunk of the mother of an only child (his wood straight from her pill).
   */
  const woodOf = (father, K, members, spots, weight, bend = 0, fit = null, src = null) => {
    const out = [];
    const at2 = new Map(members.map((m, i) => [m, spots[i]]));
    const dK = father ? fanOf(K, spots.filter((q) => members.includes(q.m))) : null;
    if (father) out.push(branchOf(father, K, weight, bend, dK));
    // (a limb leaves the knot thinner than the branch that ends there — out of a pill, as thin as her pill lets it be)
    const limbMax = father ? out[0].w1 * 0.85 : Infinity;
    /** The first of the ways in (v) whose piece passes the test. */
    // (a way in may be two pieces: a mother's branch to its knot, and the twig from there — see knotted)
    const fits = (pc) => (Array.isArray(pc) ? pc.every(fit) : fit(pc));
    const pick = (make, n) => {
      for (let v = 0; v < (fit ? n : 1); v++) { const pc = make(v); if (pc && (!fit || fits(pc))) return pc; }
      // (a son of the top man whose twig finds no way keeping clear of his brothers' limbs: one crossing them)
      if (fit && !father && apartOn) {
        apartOn = false;
        try { for (let v = 0; v < n; v++) { const pc = make(v); if (pc && fits(pc)) return pc; } } finally { apartOn = true; }
      }
      return null;
    };
    const root = { root: fam.chain.length - 1 };
    for (const m of members) {
      if (m.spouseOf) continue;
      const q = at2.get(m);
      const E0 = endOf(m, q);
      // (a leaf of the first generation low beside the trunk — level with the fork or below it: its twig leaves the trunk
      // on its own side, at its own height, like a side shoot — its own way in, along no brother's limb)
      // (… or a little higher, beside the crotch: from the trunk's side or its top corner, never up through the crotch)
      // (so does a couple with no children: nothing grows from it, it ends there like a leaf)
      const lowLeaf = !father && !src && (m.kind === 'leaf' || !m.children?.length) && E0[1] > -lift * 0.6;
      // (into a couple with no children — nothing grows from it — a twig, as into a leaf)
      const limb = m.kind === 'tag' && m.children?.length;
      const w = limb ? widthOf(m.weight) : 0;
      const piece = (v0) => {
        let v = v0;
        const pk = src && pillKnot.get(src);
        if (pk) {
          // (a child of a mother on the trunk with several: from her knot, within its fan, into him by one of his ways in —
          // a limb as thick as her branch lets out, bending in as the crown's limbs do (see longIn); or a twig, as a crown
          // knot's)
          const { K, dK, w1: bw1, weight: gw } = pk;
          const [, P2, , , to] = aimOf(m, q, K, v);
          const lw = Math.min(limbWidth(gw, m), bw1 * 0.85);
          if (limb) {
            const P2L = longIn(P2, to, K);
            return woodBetween(knotAt(K), to, 'aim', v, { dK, P2: P2L, reach: Infinity, w0: lw, w1: Math.min(w * 0.7, lw), kind: 'limb', from: src, to: m, depth: m.depth, keep: { dE: unit(P2L, portOf(...to, 'in')) } });
          }
          return woodBetween(knotAt(K), to, 'aim', v, { dK, P2, w0: clamp(widthOf(gw) * 0.45, 1.8, 4.5), w1: 1.1, kind: 'twig', from: src, to: m, depth: m.depth });
        }
        if (src) {
          // (from his mother's pill on the trunk, her only child: level out of her pill past the pills on her side, in
          // one of her lanes, then into him by one of his ways in (aimOf), as a limb from a knot — a limb as thick as
          // her pill lets out, into a son with a family of his own; into a leaf (or a couple with no children) her
          // branch, as a mother's in the crown, to a knot just short of him, and the twig from there: see knotted)
          const S = startOf(src);
          const [, P20, , , to] = aimOf(m, q, S, Math.floor(v / PILL_LANES.length));
          const P2 = longIn(P20, to, S);
          const bw0 = Math.min(widthOf(m.weight), apOf(src));
          const w0 = limb ? Math.min(Math.max(w * 1.15, trunkW * 0.3), apOf(src)) : bw0;
          const o = { ...pillLane(src), more: PILL_LANES[v % PILL_LANES.length], P2, w0, w1: limb ? Math.min(w * 0.8, w0) : Math.min(bw0, endWidth(src, m.weight)), kind: limb ? 'limb' : 'twig', from: src, to: m, depth: m.depth };
          if (limb) return woodBetween(outEnd(src), to, 'pill', 0, { ...o, keep: { dE: unit(P2, portOf(...to, 'in')) } });
          return knotted(woodBetween(outEnd(src), to, 'pill', 0, o), src, m, q, spots, fit);
        }
        if (lowLeaf && v < 3) {
          const sd = Math.sign(E0[0]) || 1;
          // (from the trunk's side at the leaf's own height — or from its top corner, above the trunk men's own shoots)
          const from = trunkAt({ side: sd, y: v === 2 ? ATTACH.CORNER.y : clamp(E0[1] + 8, 10, trunkH * 0.45) });
          return woodBetween(from, inEnd(m, q), 'low', v, { sd, w0: ATTACH.STALK[0], w1: ATTACH.STALK[1], kind: 'twig', from: null, to: m, depth: m.depth, keep: root });
        }
        if (lowLeaf) v -= 3;
        if (father) {
          // (from the knot, within the fan, towards a point just inside the child; then up into him — so a twig runs
          // along the near side of the bunch, under none of the brothers, and every twig reads as leaving the knot)
          // (a limb ends just inside its son's pill, where it enters it)
          const [, P2, , , to] = aimOf(m, q, K, v);
          const lw = Math.min(limbWidth(weight, m), limbMax);
          if (limb) return woodBetween(knotAt(K), to, 'aim', v, { dK, P2, w0: lw, w1: Math.min(w * 0.7, lw), kind: 'limb', from: father, to: m, depth: m.depth, keep: { dE: unit(P2, portOf(...to, 'in')) } });
          return woodBetween(knotAt(K), to, 'aim', v, { dK, P2, w0: clamp(widthOf(weight) * 0.45, 1.8, 4.5), w1: 1.1, kind: 'twig', from: father, to: m, depth: m.depth });
        }
        const from = trunkAt({ cap: clamp(q.x / Math.max(crownR, 1), -1, 1) });
        if (m.arrs) v = [4, 5, 0, 1, 2, 3][v]; // (into a man with wives: up into his own half first)
        if (limb) {
          const pc = woodBetween(from, inEnd(m, q), 'cap', v, { w0: Math.max(w * 1.15, trunkW * 0.3), w1: w * 0.8, kind: 'limb', from: null, to: m, depth: m.depth, keep: root });
          pc.dE = unit(pc.c[2], E0);
          return pc;
        }
        return woodBetween(from, inEnd(m, q), 'cap', v, { w0: clamp(wMax * 0.3, 2.4, 6), w1: 1.1, kind: 'twig', from: null, to: m, depth: m.depth, keep: root });
      };
      const pc = pick(piece, father || pillKnot.has(src) ? aimsOf(m) : src ? aimsOf(m) * PILL_LANES.length : (m.arrs ? 6 : 4) + (lowLeaf ? 3 : 0));
      if (!pc) return null;
      if (Array.isArray(pc)) out.push(...pc); else out.push(pc);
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
  // (the wood of the fork grows out of the trunk — hidden by it, but not where a wife's pill lies on the bark: nothing
  // hides wood there)
  const inTrunk = (b) => b.cy > 2 && Math.abs(b.cx) < trunkW * 0.55 && !(trunkPills.length && trunkPills.some((w) => pointGap([b.cx, b.cy], w.box) === 0));
  /** The core of the fork: the middle above the trunk where the sons of the top man all rise together. */
  const inCore = (b) => b.cy > -lift * 0.95 && Math.abs(b.cx) < trunkW * 0.42;
  /** Is the point p (with a half-width hw) right at the item it shares with another piece (where both are joined)? */
  const atItem = (p, hw, it) => !!it?.box && pointGap(p, it.box) < hw + (it.kind === 'tag' ? 2 : 4);
  /**
   * The knot of a packed bunch: in the middle, inside its inner row by 8 units and the half-width of its thickest limb
   * (the limbs run along there, under the brothers) — pk.radIn is a distance, not a step in r.
   */
  const knotOf = (pk, r, th, members, weight, father, fits = null) => {
    let limb = 0;
    for (const m of members) if (m.kind === 'tag' && m.children?.length) limb = Math.max(limb, limbWidth(weight, m) / 2);
    // (the branch ends there in a round knot as wide as itself: the leaves' pips keep clear of it)
    let D = pk.radIn + ATTACH.KNOT_AIR + Math.max(limb, father ? endWidth(father, weight) / 2 : 0);
    let K = at(r - D / radScale(th), th);
    if (!father) return K;
    // Deeper, while some child lies too far to the side to be reached within the fan of twigs (a wide bunch) or the
    // knot and its wood do not fit (fits(K) → the wood, or null), as long as it stays well beyond the father — beyond
    // where his wood enters the crown: his tag, or for a mother on the trunk the cap, where the crown begins:
    // → {K, wood} (wood: null without fits), or null (none such).
    const rF = polar(...(father.onTrunk ? portOf(seg, { cap: 0 }, 'out') : startOf(father)))[0];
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
  let apartOn = true; // (see woodFits: the twigs of the top man's sons keep clear of each other's limbs, if they can)
  const woodGrid = new Grid(48); // the wood placed so far (corridors), each box knowing its bunch and its end items
  const coneGrid = new Grid(48); // the rooms kept in front of the first generation's units for their bunches
  /** The room kept in front of a mother of the first generation (at S, her branch's way out d, her pill's edge at t0). */
  const coneOf = (S, d, t0) => {
    const out = [];
    for (let t = t0 + 10; t < t0 + 60; t += 15) { const c = along(S, d, t + 7); out.push(obb(c[0], c[1], 16, 24 + (t - t0) * 0.7, Math.atan2(d[1], d[0]))); }
    return out;
  };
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
      all = spots.flatMap((q) => q.parts.map((pt) => [pt.it, pt.box, pt.pip]));
      // (the way out of a mother's pill — where her children's branch will start: from her middle out through her
      // edge — is kept free of other wood, the wood into her husband's unit included: see the port rule, below)
      for (const q of spots) {
        if (!q.arr) continue;
        for (const pt of q.parts) {
          if (!pt.at || !q.m.children?.some((c) => c.mother === pt.it)) continue;
          const w = pt.it;
          const d = outerOf([pt.x, pt.y], pt.at.dx, pt.at.dy);
          const len = Math.abs(d[0]) * pt.at.w / 2 + Math.abs(d[1]) * w.h / 2 + 12;
          const c = along([pt.x, pt.y], d, len / 2);
          all.push([w, obb(c[0], c[1], len, 14, Math.atan2(d[1], d[0])), null, true]);
        }
      }
      for (const m of seated[own] || []) all.push([m, m.box, m.pip]);
      spots.mates = all;
    }
    for (const pc of pieces) {
      if (pc.kind !== 'twig' && folds(pc)) return false;
      // (only the members near the piece can meet it: those near the hull of its control points)
      let x0 = Infinity; let x1 = -Infinity; let y0 = Infinity; let y1 = -Infinity;
      for (const c of pc.c) { x0 = Math.min(x0, c[0]); x1 = Math.max(x1, c[0]); y0 = Math.min(y0, c[1]); y1 = Math.max(y1, c[1]); }
      const reach = Math.max(pc.w0, pc.w1) / 2 + CORRIDOR + 8;
      const sibs = all.filter(([m, box]) => m !== pc.from && m !== pc.to && box.maxX + reach > x0 && box.minX - reach < x1 && box.maxY + reach > y0 && box.minY - reach < y1);
      const F = pc.kind === 'branch' ? pc.from : null;
      const fB = F && F.bunch !== undefined ? bunches[F.bunch] : null;
      // (beside him: beside his whole unit, for a mother's branch — her pill is one end of it)
      const fBox = fB ? (F.fused?.ubox || obb(F.x, F.y, F.w, F.h)) : null;
      const pFrom = pc.from;
      const to = pc.to;
      // (a piece into a man ends under the unit he and his wives make: it may pass under their pills there)
      const end = (o) => !!o.who && (o.who === pFrom || o.who === to || (!!to && o.who.fused === to));
      const skipGrid = (o) => o.trunk || o.band !== undefined || end(o) || (own >= 0 && o.who?.seat === own);
      let p = null;
      let hw = 0;
      const skipBand = (o) => o.band === own || (fB && o.band === F.bunch && pointGap(p, fBox) < (F.fused ? fB.bandR * 2 + 6 : fB.bandR + 6 + hw));
      // (the sons of the top man: one owner — they all grow from the fork, up its middle — but outside that core, a twig
      // to one of them never runs along or across another's limb or twig: it would seem to grow from him)
      const son = !pFrom && pc.kind !== 'side' ? to : null;
      const apart = (o) => apartOn && son && o.son && o.son !== son && (pc.kind === 'twig' || o.twig) && !inCore(o) && !inCore({ cx: p[0], cy: p[1] });
      // (the way out of a mother not yet followed by her children is kept — but the wood out of a wife's pill on the trunk
      // passes beside the others' on her side in its own lane: see laneOf)
      // (… and the ways kept from a mother's knot to her children's rooms are hers to grow along: see placeFirst)
      const skipWood = (o) => (o.own === wOwn && !apart(o)) || (o.stubOf && (o.stubOf.done || o.stubOf === pFrom || (o.stubOf.onTrunk && pFrom?.onTrunk) || (!!o.stubOf.mum && o.stubOf.mum === pFrom)))
        || (pFrom && o.ends.includes(pFrom) && (atItem(p, hw, pFrom) || atItem([o.cx, o.cy], o.hw, pFrom)))
        || (to && o.ends.includes(to) && (atItem(p, hw, to) || atItem([o.cx, o.cy], o.hw, to)));
      // (under the tag or pill it starts from: hidden)
      const pill = pFrom && pFrom.kind !== 'leaf' ? obb(pFrom.x, pFrom.y, pFrom.w - 2, pFrom.h - 2) : null;
      const inPill = pFrom?.kind === 'pill' ? obb(pFrom.x, pFrom.y, pFrom.w - 1, pFrom.h - 1) : null;
      // (… but never under her husband: a mother's branch leaves her pill, not his tag)
      const hisBox = inPill && pFrom.fused?.x !== undefined ? obb(pFrom.fused.x, pFrom.fused.y, pFrom.fused.w, pFrom.fused.h) : null;
      // (the corridor box by box, each tested as it is made: most pieces that fail, fail early)
      const n = corridorN(pc);
      let q0 = pc.c[0];
      for (let i = 1; i <= n; i++) {
        const s = corridorBox(pc, q0, i, n);
        q0 = s.q;
        if (inTrunk(s)) continue;
        p = [s.cx, s.cy];
        if (pill && s.pts.every((c) => pointGap(c, pill) === 0)) continue; // (under his own pill: hidden)
        // (from a wife's pill: its middle under her pill — hidden, as long as it keeps off her husband's tag)
        if (inPill && pointGap(p, inPill) === 0 && !(hisBox && collide(s, hisBox))) continue;
        hw = s.hw - s.hx;
        if (grid.hits(s, skipGrid)) return false;
        if (bandWide.hits(s, skipBand)) return false;
        if (pipGrid.hits(s, end)) return false;
        hw = s.hw;
        if (woodGrid.hits(s, skipWood)) return false;
        for (const [m, box, pip, way] of sibs) {
          if (looseSibs && m.kind === 'leaf' && !m.spouseOf) continue;
          // (a piece into a man may pass under his wives' pills — never across the way out of one of them: it comes
          // into his unit on the side away from where her children's wood will leave her)
          if (to && m.fused === to && !way) continue;
          if (collide(s, box) || (pip && collide(s, pip))) return false;
        }
      }
    }
    return true;
  };
  /** Does a mother's branch pass under her husband or a co-wife (outside her own pill)? */
  const underUnit = (pc) => {
    const F = pc.from;
    const H = F?.fused;
    if (!H || H.x === undefined) return false;
    const others = [H, ...H.wives.filter((w) => w !== F && w.fused === H && w.kind === 'pill')].map((X) => obb(X.x, X.y, X.w, X.h));
    const own = obb(F.x, F.y, F.w, F.h);
    return corridorOf(pc).some((s) => !(pointGap([s.cx, s.cy], own) === 0) && others.some((b) => collide(s, b)));
  };
  /** Is a knot (its radius e) clear of every item and pip (its own bunch's included)? Its round end stays off them. */
  const knotFits = (K, e, spots) => {
    const near = obb(K[0], K[1], (e + 2) * 2, (e + 2) * 2);
    const pipNear = obb(K[0], K[1], (e + 4) * 2, (e + 4) * 2);
    if (grid.hits(near, (o) => !o.who) || bandWide.hits(near) || pipGrid.hits(pipNear)) return false;
    return spots.every((q) => !collide(near, q.box) && !(q.pip && collide(pipNear, q.pip)));
  };
  /** Reserve the wood of a placed bunch. */
  const keepWood = (pieces, own, wOwn = own) => {
    for (const pc of pieces) {
      pc.bunch = own;
      // (a piece into a man ends under the unit he and his wives make: their pills are its ends too)
      const ends = [pc.from, pc.to, ...(pc.to?.wives || []).filter((w) => w.fused === pc.to)].filter(Boolean);
      const son = !pc.from && pc.kind !== 'side' ? pc.to : null;
      for (const s of corridorOf(pc)) { s.own = wOwn; s.ends = ends; s.son = son; s.twig = pc.kind === 'twig'; woodGrid.add(s); }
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
  /**
   * A spot for a child of a mother's knot on the trunk (see pillKnot) keeps the crown's rules for a bunch and its knot:
   * nearer her knot than her pill (her wood rises out of it, never back past her); within the knot's fan (no limb or
   * twig leaves it more than TWIG_FAN off the way it opens — r7); and beyond it as seen from the crown centre, as a
   * bunch lies beyond its knot (KNOT_BEYOND) — no brother's unit stands between her knot and the others' rooms.
   */
  const KNOT_BEYOND = 8;
  const knotRoom = (q, src) => {
    const { K, dK } = pillKnot.get(src);
    if (Math.hypot(q.x - K[0], q.y - K[1]) >= Math.hypot(q.x - src.x, q.y - src.y) - 2) return false;
    const d = unit(K, [q.x, q.y]);
    if (Math.acos(clamp(d[0] * dK[0] + d[1] * dK[1], -1, 1)) > TWIG_FAN) return false;
    const rK = polar(K[0], K[1])[0] + KNOT_BEYOND;
    return q.box.pts.every(([x, y]) => polar(x, y)[0] >= rK);
  };
  const membersFit = (pk, strict = true, father = null, src = null) => {
    for (const q of pk.spots) {
      if (q.y > -8 && Math.abs(q.x) < trunkW) return false; // keep clear of the trunk top
      if (pillKnot.has(src) && !q.m.spouseOf && !knotRoom(q, src)) return false;
      const m = q.m;
      const b = q.box;
      const far = obb(b.cx, b.cy, b.hx * 2 + BUNCH_AIR, b.hy * 2 + BUNCH_AIR, Math.atan2(b.s, b.c));
      if (grid.hits(far)) return false;
      // (… a mother's own children may sit in front of her: src, a wife's pill on the trunk they grow from)
      // (… and the way kept from a mother's knot to a brother's room is free of him — not of those it leads to)
      if (woodGrid.hits(q.box, (o) => o.stubOf && (o.stubOf.done || o.stubOf === father || o.stubOf === src || (!!o.stubOf.corr && pk.spots.some((s) => s.m === o.stubOf.corr))))) return false;
      if (strict && coneGrid.hits(q.box, (o) => o.stubOf.done || o.stubOf === father || o.stubOf === src)) return false;
      // (… and the room in front of a mother of the first generation is free of everyone else, from the start)
      if (strict && q.arr) {
        for (const pt of q.parts) {
          if (!pt.at || !q.m.children?.some((c) => c.mother === pt.it)) continue;
          const S = startOf({ x: pt.x, y: pt.y, w: pt.at.w, h: pt.it.h, dx: pt.at.dx, dy: pt.at.dy, fused: q.m });
          const d = outerOf([pt.x, pt.y], pt.at.dx, pt.at.dy);
          const t0 = Math.abs(d[0]) * pt.at.w / 2 + Math.abs(d[1]) * pt.it.h / 2;
          if (coneOf(S, d, t0).some((b) => grid.hits(b) || coneGrid.hits(b, (o) => o.stubOf.done) || pk.spots.some((q2) => q2 !== q && collide(b, q2.box)))) return false;
        }
      } // (no wood of another father passes under it, nor in front of a father still to be followed by his children)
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
  let bare = 0; // (… of those, the bunches whose wood was not tested at all: the last resort)
  let tests = 0; // (how many pieces of wood were tested, in all)
  let hillBlocks = 0; // (how many candidate spots were turned down for hanging under the hill)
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
  // (what growing the tree costs, per tree unit it grows wider / taller — or hangs lower: phones fit a tree to its width)
  const GROW_X = MID ? 1.2 : 10;
  const GROW_Y = MID ? 0.6 : 0.3;
  const TWO_ROWS = 24; // (two rows read less easily than one: they must save at least this much)
  const ARR_PICK = 30; // (a couple with no children standing otherwise than the rule has it: see arrOf)
  const R_STEP = MID ? 10 : 7; // the scan: outwards by R_STEP, sideways by A_STEP (tree units), sideways costs A_COST per unit
  const A_STEP = MID ? 9 : 6;
  const SIDEWAYS = 300; // (never further sideways than this from where a bunch should sit)
  // (how far out a bunch looks for a spot that keeps every rule: in a very big tree less far)
  const REACH_S = BIG ? 120 : 400;
  const A_COST = 0.55;
  // (the wood is tested piece by piece: a bunch stops looking for a spot that keeps every rule after WOOD_WORK tests or
  // PACKS candidates — and, once the whole tree has used LAYOUT_WORK, after a tenth of that — and takes the best one
  // found so far, if any)
  const WOOD_WORK = BIG ? 150 : MID ? 6000 : 10000;
  const LAYOUT_WORK = MID ? 20000 : 25000;
  const PACKS = BIG ? 300 : MID ? 2500 : 6000;
  const ext = { minX: -trunkW * 1.6, maxX: trunkW * 1.6, minY: 0, maxY: trunkH + GROUND }; // the tree drawn so far (its bounds, as the viewBox)
  /** What it costs to grow the tree drawn so far to these bounds. */
  const growBox = (x0, x1, y0, y1) => {
    const nx0 = Math.min(ext.minX, x0);
    const nx1 = Math.max(ext.maxX, x1);
    const ny0 = Math.min(ext.minY, y0);
    const ny1 = Math.max(ext.maxY, y1);
    const dx = ext.minX - nx0 + nx1 - ext.maxX;
    const dy = ext.minY - ny0 + ny1 - ext.maxY;
    if (!dx && !dy) return 0;
    return dx * GROW_X + dy * GROW_Y;
  };
  const grow = (b) => { ext.minX = Math.min(ext.minX, b.minX); ext.maxX = Math.max(ext.maxX, b.maxX); ext.minY = Math.min(ext.minY, b.minY); ext.maxY = Math.max(ext.maxY, b.maxY); };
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
  /**
   * Is this way out of a father (dS) free just past his pill (by what is placed already)? A short straight stub, tested
   * like his branch — once per direction while his bunch is placed (exitsOf: reset when he is placed).
   */
  let exits = { of: null, map: null };
  const exitOf = (father, own, dS, reach = 10) => {
    if (exits.of !== father) exits = { of: father, map: new Map() };
    const key = Math.round(Math.atan2(dS[1], dS[0]) / (3 * DEG)) * 100 + reach;
    let v = exits.map.get(key);
    if (v === undefined) {
      const [hw2, hh2] = [father.w / 2, father.h / 2];
      const e = Math.min(hw2 / (Math.abs(dS[0]) || 1e-9), hh2 / (Math.abs(dS[1]) || 1e-9)) + reach;
      const w0 = branchW0(father);
      v = woodFits([woodBetween(outEnd(father), stubEnd(father, dS, e), 'stub', 0, { dS, e, w0, w1: w0, kind: 'branch', from: father, to: null })], own, [], []);
      exits.map.set(key, v);
    }
    return v;
  };
  const settle = (members, { father, src = null, man = father, lo: lo0, hi: hi0, wide = null, rMin, thT, banded, own, weight, between = null }) => {
    let lo = lo0;
    let hi = hi0;
    let far = false;
    /** The angles the candidate covers (its members' boxes, its band) lie inside lo…hi. */
    const inRoom = (pk, band, banded) => {
      for (const q of pk.spots) for (const c of q.box.pts) { const a = polar(c[0], c[1])[1]; if (a < lo || a > hi) return false; }
      if (banded) for (const c of band.pts) { const a = polar(c[0], c[1])[1]; if (a < lo || a > hi) return false; }
      return true;
    };
    // A large family (6 or more) may also grow in two staggered rows: both are tried, and the more compact wins —
    // two rows only when clearly so (one row reads more easily).
    const rowsToTry = members.length >= 6 ? [1, 2] : [1];
    // (the ways its couples with no children may stand: see arrOf)
    const picks = members.some((m) => m.arrs && !m.children?.length) ? [0, 1] : [0];
    const rFather = father ? polar(father.x, father.y)[0] : 0;
    // A bunch never wraps round the crown: further out until it is no wider than ~125° (it may overflow its sector).
    const maxSpan = banded ? 2.2 : hi - lo + 0.3;
    /** How much a candidate widens or heightens the tree drawn so far (phones fit the tree to their width). */
    const growth = (pk, band, strict = true) => {
      let x0 = Infinity; let x1 = -Infinity; let y0 = Infinity; let y1 = -Infinity;
      for (const q of pk.spots) { x0 = Math.min(x0, q.box.minX); x1 = Math.max(x1, q.box.maxX); y0 = Math.min(y0, q.box.minY); y1 = Math.max(y1, q.box.maxY); }
      const e = banded ? band.bandR + 1.6 : 0;
      // (… never under the hill: a bunch there reads as roots, and hides in the grass — but as a last resort; nor a man
      // with children of his own so low that their bunch, further out, would be)
      let low = 0;
      if (y1 + e > trunkH - 2) { if (strict) { hillBlocks++; return Infinity; } low += (y1 + e - trunkH + 2) * 40; }
      for (const q of pk.spots) {
        // (a child of a wife's pill on the trunk below her pill: her wood would hang, not rise; and one with a family of
        // his own below the top of the trunk: theirs would)
        if (src?.onTrunk) low += Math.max(0, q.box.maxY - (src.y + src.h / 2)) * 10 + (q.m.children?.length ? Math.max(0, q.y) * 10 : 0);
        if (!q.m.children?.length) continue;
        const p = along([q.x, q.y], outOf([q.x, q.y]), RING_STEP * 1.5);
        low += Math.max(0, p[1] - (trunkH - 30)) * 10;
      }
      return growBox(x0 - e, x1 + e, y0 - e, y1 + e) + low;
    };
    // The cost of a candidate: how far it moved out and sideways from where it would best sit, plus the sons who would
    // read as an uncle's (strayCost), plus how much it grows the tree (a crown that grows round, not sideways).
    let work = 0;
    let packs = 0; // (the candidates packed by the wood's search: it gives up after PACKS)
    const budget = () => (tests > LAYOUT_WORK ? WOOD_WORK / (looseSibs ? 10 : 20) : WOOD_WORK / (looseSibs ? 2 : 1));
    const search = (rows, bound = Infinity, strict = true, wooded = true) => { // (bound: a cost to beat — another packing's best)
      // Best first: the candidate spots are visited in the order of their least possible cost (how far out and sideways
      // they are), each packed and tested for its members and band (cheap) as it comes; the wood — the costly test — is
      // tested only for the cheapest candidate that no later one can beat, so the first whose wood fits is the best.
      let best = null;
      const warm = [null, null]; // (the previous candidate packed, for each pick)
      const limit = () => (best ? best.cost : bound);
      // (… wider, as far as a wife's room in front of her pill needs, for brothers who have children by their wives:
      // packed side by side in one bunch, each keeps that room clear of the others — see membersFit)
      const coned = members.some((m) => m.arrs && m.children?.some((c) => c.mother && c.mother !== m));
      const gaps = bound === Infinity ? [GAP_B, GAP_B + 4, GAP_B + 8, GAP_B + 12, ...(coned ? [GAP_B + 24, GAP_B + 40, GAP_B + 60] : [])] : [GAP_B];
      for (const gap of gaps) {
        if (best) break;
        // (the scan starts where the bunch is narrow enough for its room: nearer in, it cannot fit between its
        // neighbours — the rooms were sized for rings one generation apart, further out than the nearest spots)
        const pk0 = pack(members, rMin, clamp(thT, lo, hi), rows, gap);
        const spanR = pk0.span * rMin; // span × r (≈ constant along the scan)
        // (the least a candidate can grow the tree: its arc of centres, a little slimmer than the bunch will be)
        const rIn = pk0.radIn * 0.8;
        const rOut = pk0.rowGap * radScale(thT) + pk0.radAll * 0.8;
        const home = father && father.bunch !== undefined && !bunches[father.bunch].bare ? bunches[father.bunch] : null;
        const crossesHome = (r, th) => {
          if (!home) return false;
          const K = at(r - (rIn + 8) / radScale(th), th);
          const S = startOf(father);
          const d = Math.hypot(K[0] - S[0], K[1] - S[1]);
          for (let t = 0.2; t < 0.95; t += 0.15) {
            if (d * t < Math.max(father.w, father.h) / 2 + home.bandR + 6) continue;
            if (lineGap([S[0] + (K[0] - S[0]) * t, S[1] + (K[1] - S[1]) * t], home.pts) < home.bandR) return true;
          }
          return false;
        };
        const estimate = (r, th) => {
          const h = spanR / r / 2 * 0.95;
          let x0 = Infinity; let x1 = -Infinity; let y0 = Infinity; let y1 = -Infinity;
          for (const a of (th - h < 0 && th + h > 0 ? [th - h, th, th + h, 0] : [th - h, th, th + h])) {
            const [x, y] = at(r, a);
            const o = outOf([x, y]);
            for (const d of [-rIn, rOut]) { const px = x + o[0] * d; const py = y + o[1] * d; x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py); }
          }
          return growBox(x0, x1, y0, y1);
        };
        const r0 = wooded && strict && !looseRoom ? Math.max(rMin, Math.min(rMin + 2000, spanR / Math.max(0.02, hi - lo) * 0.98)) : rMin;
        // (the reach and the room's bound are those of the wood's search only: a spot that keeps the other rules may be
        // looked for further out, and may overflow its room)
        const reach = strict ? (wooded ? (far ? 1200 : REACH_S) : 400) : 900;
        const rings = [];
        // (further out, where a spot is rarely the best, the scan grows coarser)
        for (let r = r0; r < r0 + reach; r += R_STEP * (1 + (r - r0) / 120)) {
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
          const n = Math.min(Math.ceil(Math.max(t0 - cLo, cHi - t0) / step), Math.floor(SIDEWAYS / (step * r)));
          rings.push({ r, cLo, cHi, t0, step, n, base: (r - rMin) + Math.abs(t0 - thT) * r * A_COST + (rows === 2 ? TWO_ROWS : 0) });
        }
        const todo = new Heap(); // (candidates still to pack, by their least possible cost)
        rings.forEach((g, k) => todo.push(g.base, { k, j: 0 }));
        const ready = new Heap(); // (packed candidates whose members and band fit, by their cost)
        const out = () => wooded && (work > budget() || packs > PACKS);
        for (;;) {
          const next = todo.size ? todo.peekKey() : Infinity;
          while (ready.size && ready.peekKey() <= next && !best) {
            const total = ready.peekKey();
            const c = ready.pop();
            if (total >= limit() || out()) { ready.clear(); break; }
            best = woodFor(c, total, wooded);
          }
          if (best || !todo.size || next >= limit() || out()) break;
          const key = todo.peekKey();
          const { k, j, sg: sg1, cost: c1 } = todo.pop();
          const g = rings[k];
          const cost = c1 ?? key;
          if (sg1 === undefined && j < g.n) todo.push(g.base + (j + 1) * g.step * g.r * A_COST, { k, j: j + 1 });
          for (const sg of sg1 !== undefined ? [sg1] : j ? [1, -1] : [1]) {
            const th = g.t0 + sg * j * g.step;
            if (th < g.cLo - 1e-9 || th > g.cHi + 1e-9) continue;
            if (sg1 === undefined) {
              // (a spot whose branch would have to cross the father's own brothers' band, away from him, is hopeless)
              if (crossesHome(g.r, th)) continue;
              // (packed only once no candidate can cost less than the least this one can: its estimate)
              const lb = cost + estimate(g.r, th);
              if (lb > cost + 0.5) { if (lb < limit()) todo.push(lb, { k, j, sg, cost }); continue; }
            }
            if (wooded && ++packs > PACKS) break;
            // (its couples with no children as the rule has them; then, if that differs, every one of them upright, at a
            // little more cost: see arrOf)
            let pk0 = null;
            for (const pick of picks) {
              if (pick && pk0.spots.every((q) => !q.m.arrs || q.m.children?.length || q.arr === q.m.arrs[q.th > 0 ? 'R' : 'L'])) continue;
              const pk = pack(members, g.r, th, rows, gap, warm[pick], pick);
              warm[pick] = pk;
              pk0 ||= pk;
              if (!pk.ok) continue;
              if (!membersFit(pk, strict, father, src)) continue;
              const band = bandOf(pk, members);
              if (!bandFits(band, !banded || !strict, banded, father)) continue;
              // the bunch stays in its room, between its father's brothers' bunches (rule: no nesting)
              if (wooded && !looseRoom && !inRoom(pk, band, banded)) continue;
              // (… and, given `between`, each man's own tag strictly between those angles, whatever else gives way:
              // the brothers of one union keep their birth order round the crown)
              if (between && !pk.spots.every((q) => { const t = q.parts.find((pt) => pt.it === q.m) || q; const a = polar(t.x, t.y)[1]; return a > between[0] && a < between[1]; })) continue;
              const total = cost + (pick ? ARR_PICK : 0) + strayCost(pk, man) + growth(pk, band, strict);
              if (total < limit()) ready.push(total, { pk, band, th, r: g.r });
            }
          }
        }
      }
      return best;
    };
    /**
     * The wood of a candidate (the branch, the knot, the twigs — over nobody else, crossing no other father's wood; the
     * knot between the father and his children — further out than him — under nobody, beyond his brothers' band) →
     * the candidate as chosen, or null if its wood does not fit. Not wooded: the wood is not tested.
     */
    const exitFree = (dS) => exitOf(father, own, dS);
    const woodFor = ({ pk, band, th, r }, total, wooded) => {
      // (the twigs, each the first way in that keeps clear, then the branch — or another way out of the father's tag;
      // a knot further in, if they do not fit)
      const fit = (pc) => { work++; tests++; return woodFits([pc], own, members, pk.spots); };
      const woodAt = (K) => {
        // (each knot tried counts as a test: a candidate whose every way out of the father is taken is not free to try)
        work++; tests++;
        if (!knotFits(K, endWidth(father, weight) / 2, pk.spots)) return null;
        // (the branch first — one piece, and the one most often in the way — then the twigs)
        const dK = fanOf(K, pk.spots);
        let b = null;
        for (let k = 0; k < bendsOf(father) && !b; k++) {
          if (!exitFree(branchStart(father, K, k))) continue; // (that way out of him is taken, wherever the knot)
          const c = branchOf(father, K, weight, k, dK);
          if (fit(c)) b = c;
        }
        if (!b) return null;
        const w = woodOf(father, K, members, pk.spots, weight, 0, fit);
        return w ? [b, ...w.slice(1)] : null;
      };
      let knot = null;
      let wd;
      if (father) {
        const kn = knotOf(pk, r, th, members, weight, father, wooded ? woodAt : null);
        if (!kn) return null;
        knot = kn.K;
        // (the wood not tested — a last resort: still, a mother's twigs and limbs pass under neither her husband nor a
        // co-wife, the first way in of each that does, if there is one)
        wd = kn.wood || (father.fused && woodOf(father, knot, members, pk.spots, weight, 0, (pc) => pc.kind === 'branch' || !underUnit(pc))) || woodOf(father, knot, members, pk.spots, weight);
        // (the wood not tested — a last resort: still, a mother's branch must be able to leave her own pill, passing
        // under neither her husband nor a co-wife — drawn whole, not folding back at its knot, if it can be)
        if (!kn.wood && father.fused) {
          let b = null;
          for (const ok of [(c) => !underUnit(c) && !folds(c), (c) => !underUnit(c)]) {
            for (let k = 0; k < bendsOf(father) && !b; k++) { const c = branchOf(father, knot, weight, k, fanOf(knot, pk.spots)); if (ok(c)) b = c; }
          }
          if (!b) return null;
          wd[0] = b;
        }
      } else {
        wd = woodOf(null, null, members, pk.spots, weight, 0, wooded ? fit : null, src);
        if (!wd) return null;
      }
      return { cost: total, pk, band, thc: th, r, knot, wood: wd };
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
      // (a part of a leader laid out a way that gives up at once — the next way follows: see layoutLeader)
      if (fanSide && way.quit) throw LEAD_QUIT;
      waived++;
      // (a crowded crown where many bunches found none: only the briefest fallbacks, the layout must stay quick)
      const brief = BIG || waived > 6 || tests > LAYOUT_WORK;
      if (!BIG) {
        // (first: the strict rules anywhere round the crown — out of its room, the bunches of brothers keeping their order)
        if (banded && wide) {
          work = 0; packs = 0;
          [lo, hi] = wide;
          best = search(1, Infinity);
          lo = lo0; hi = hi0;
        }
        work = 0; packs = 0;
        looseSibs = true;
        if (!best && !brief) for (const rows of rowsToTry) best = search(rows, best ? best.cost : Infinity) || best;
        // (… then out of its room too, keeping clear of every other family; then anywhere round the crown)
        work = 0; packs = 0;
        looseRoom = true;
        if (!best && !brief) best = search(1, Infinity);
        if (!best && banded && !brief) {
          work = 0; packs = 0;
          [lo, hi] = wider(0.2);
          looseSibs = false;
          best = search(1, Infinity);
          lo = lo0; hi = hi0;
        }
        looseSibs = false;
        looseRoom = false;
      }
      // (still none: every rule kept, anywhere round the crown however far out — the tree grows, but no wood passes over
      // anyone; only if even that fails, the cheapest spot that keeps the other rules)
      if (!best && !brief) {
        work = 0; packs = 0;
        far = true;
        if (banded || !man) [lo, hi] = wider(0.3);
        best = search(1, Infinity);
        far = false;
        lo = lo0; hi = hi0;
      }
      if (!best) bare++;
      if (!best) for (const rows of rowsToTry) best = search(rows, best ? best.cost : Infinity, true, false) || best;
      if (!best) best = search(1, Infinity, false, false);
    }
    if (!best) {
      // Nowhere free within reach (never seen on the real trees): far out, in the father's direction — as near as it
      // keeps clear of everyone placed (a brother placed so before him included).
      for (let gap = GAP_B; !best; gap += 6) {
        for (let r = rMin + 900; r < rMin + 3000 && !best; r += 60) {
          const pk = pack(members, r, thT, 1, gap);
          if (pk.ok && !pk.spots.some((q) => grid.hits(q.box))) best = { pk, r, thc: thT };
        }
        if (!best && gap > 200) best = { pk: pack(members, rMin + 900, thT, 1, gap), r: rMin + 900, thc: thT };
      }
      best.band = bandOf(best.pk, members);
    }
    const { pk, band } = best;
    if (!best.wood) {
      best.knot = father ? knotOf(pk, best.r, best.thc, members, weight, father).K : null;
      // (even here, a mother's branch leaves her own pill: the first way out of it that passes under neither her husband
      // nor a co-wife, if there is one)
      const unitFree = (pc) => pc.kind !== 'branch' || !underUnit(pc);
      best.wood = (father?.fused && woodOf(father, best.knot, members, pk.spots, weight, 0, unitFree)) || woodOf(father, best.knot, members, pk.spots, weight, 0, null, father ? null : src);
      // (… and, his or hers, a branch drawn whole: one that does not fold back on itself at its knot, if there is one)
      const bad = (c) => (father?.fused && underUnit(c)) || folds(c);
      if (father && best.wood[0]?.kind === 'branch' && bad(best.wood[0])) {
        for (let k = 1; k < bendsOf(father); k++) { const c = branchOf(father, best.knot, weight, k, best.wood[0].fan); if (!bad(c)) { best.wood[0] = c; break; } }
      }
    }
    members.forEach((m, i) => {
      const q = pk.spots[i];
      // (each part of the unit: himself and every wife fused to him — her own box, so that her children's branch may
      // leave her pill and no one else's)
      m.arr = q.arr || null;
      if (q.arr) Object.assign(m, { corners: q.arr.corners, w: q.arr.mw });
      for (const pt of q.parts) {
        const it = pt.it;
        Object.assign(it, { x: pt.x, y: pt.y, axis: pt.axis || null, ang: pt.ang || 0, box: pt.box, seat: own, pip: pt.pip });
        if (pt.at) Object.assign(it, { dx: pt.at.dx, dy: pt.at.dy, w: pt.at.w, corners: pt.at.corners, joint: pt.at.joint });
        it.base = it.kind === 'leaf' ? pt.base : null;
        pt.box.who = it;
        if (pt.pip) { pt.pip.who = it; pipGrid.add(pt.pip); }
        (seated[own] ||= []).push(it);
        grid.add(pt.box);
      }
      m.ubox = q.box;
      // (his children, group by group, in the order of where their mothers sit round him — see unite: the sectors of
      // his children are drawn in that order)
      if (m.arr && m.children?.length) {
        const gs = motherGroups(m);
        const ang = (g) => polar(...startOf(g.mother || m))[1];
        gs.sort((a, b) => (rtl ? ang(b) - ang(a) : ang(a) - ang(b)));
        m.lorder = gs.flatMap((g) => g.kids);
      }
    });
    keepWood(best.wood, own);
    if (father) father.done = true; // (his stub, below, is no longer needed)
    // In front of each man (or mother) who will have a bunch of his own, a stub of the branch-to-be is kept free: no one
    // placed in the meantime sits (or grows wood) right where the children's branch must go.
    for (const m of members) {
      if (m.kind !== 'tag' || !m.children?.length) continue;
      // (round the fork, where the first generation's units crowd: a wider room in front of each — no brother of his
      // sits there, so that his children's bunch can grow from it)
      for (const g of motherGroups(m)) keepWayOut(g.mother || m, m.arrs && g.mother);
    }
    // How close each wife is to her husband: every other man keeps clearly further from her than that.
    for (const m of members) {
      if (m.spouseOf) { m.nearHusband = boxGap(m.box, m.spouseOf.box); wivesPlaced.add({ x: m.x, y: m.y, box: m.box, depth: m.depth, spouseOf: m.spouseOf, near: nearOf(m, m.spouseOf) }); } else kinPlaced.add({ x: m.x, y: m.y, box: m.box, m });
    }
    for (const q of pk.spots) grow(q.box);
    if (banded) {
      for (const b of band.boxes) { b.band = own; grid.add(b); }
      for (const b of band.clear) bandGrid.add(b);
      for (const b of band.wide) { b.band = own; bandWide.add(b); }
      const e = band.bandR + 1.6;
      for (const [x, y] of band.pts) grow({ minX: x - e, maxX: x + e, minY: y - e, maxY: y + e });
    }
    return best;
  };
  /**
   * In front of a man (or a mother) who will have a bunch of his own, a stub of the branch-to-be is kept free (and, with
   * `cone`, a wider room): no one placed in the meantime sits (or grows wood) right where his children's wood must go —
   * out of his tag, her pill, or her pill on the trunk (growthDir).
   */
  const keepWayOut = (o, cone) => {
    // (from his port, where his wood will leave him — startOf — along its way out: as far on as his shape is wide that way)
    const S = startOf(o);
    const d = o.fused ? growthDir(o) : outOf(S);
    const t0 = Math.abs(d[0]) * o.w / 2 + Math.abs(d[1]) * o.h / 2;
    const hw = widthOf(o.weight) / 2 + CORRIDOR;
    for (let t = t0; t < t0 + 30; t += 10) {
      const c = along(S, d, t + 5);
      woodGrid.add(Object.assign(obb(c[0], c[1], 12, hw * 2, Math.atan2(d[1], d[0])), { stubOf: o, own: -3, ends: [], hw }));
    }
    if (cone) for (const b of coneOf(S, d, t0)) coneGrid.add(Object.assign(b, { stubOf: o }));
  };
  const placeBunch = (father, kids, mother = null) => {
    // (each man with his wives fused to him: one member)
    const members = kids;
    const depth = kids[0].depth;
    const weight = kids.reduce((s, k) => s + k.weight, 0);
    if (!father) {
      // The children of the man at the top of the trunk, in ONE pass (placeFirst): grouped by their mothers in the order
      // of the mothers' places round his rim (fuseUnit put fam.items in that order) — one bunch per union, its wood from
      // her pill on the trunk (the children of no drawn mother: from the cap of the trunk); the fork already groups
      // them (no band). Each, with his wives fused to him, settles at the free spot nearest to the fork inside his own
      // sector (in their order round the crown; each side of the crown its own wives' sons: see assignFirst): the inner
      // lanes first — the cap's, then the wood out of the highest pills on the trunk (see laneOf), so the wood out of a
      // lower pill, which rises outside theirs, finds its way round them —, then the names with families of their own
      // first, the middle of the crown first.
      const T = fam.trunk?.[fam.chain.length - 1];
      const groups = T ? motherGroups(T) : [{ mother: null, kids }];
      const b0 = bunches.length;
      const gOf = new Map();
      groups.forEach((g, i) => { for (const k of g.kids) gOf.set(k, i); });
      const srcOf = (g) => (g.mother?.onTrunk ? g.mother : null);
      const notFather = (k) => (k.kind === 'tag' && k.children?.length ? 0 : 1);
      const lane = (k) => { const s = srcOf(groups[gOf.get(k)]); return s ? 1 + s.row : 0; };
      // (what is placed at once: each child of the cap alone; of a mother's children on the trunk, each son with a
      // family of his own alone, the others — leaves, couples with no children — side by side, a run of them at a time)
      const units = [];
      groups.forEach((g) => {
        if (!srcOf(g)) { for (const k of g.kids) units.push([k]); return; }
        let run = [];
        for (const k of g.kids) {
          if (notFather(k)) { run.push(k); continue; }
          if (run.length) units.push(run);
          run = [];
          units.push([k]);
        }
        if (run.length) units.push(run);
      });
      const keyOf = (u) => [lane(u[0]), Math.min(...u.map(notFather)), Math.min(...u.map((k) => Math.abs(k.th)))];
      const order = units.map((u) => [keyOf(u), u]).sort(([a], [b]) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]).map(([, u]) => u);
      // A mother on the trunk with several children: ONE bunch, as a mother's in the crown — her branch out of her pill
      // to ONE knot, their limbs and twigs fanning out of it. Her branch and knot are made first, before any of them is
      // placed: the knot beside the trunk, just under its top (KNOT_Y; KNOT_RISE above her pill at least), as near the
      // trunk as her lane lets it, opening towards the middle of her children's rooms; then each of them is placed by the
      // bunch search, his wood from that knot tested with him (see woodOf, knotRoom) — so her sons sit next to their
      // own rooms, not packed on one far arc. The way from her knot to each child's room is kept free of his brothers
      // placed before him (a token per child, done once he is placed).
      const KNOT_Y = 10;
      const KNOT_RISE = 12;
      groups.forEach((g, i) => {
        const src = srcOf(g);
        if (!src || g.kids.length < 2) return;
        const gw = g.kids.reduce((t, k) => t + k.weight, 0);
        const mid = (Math.min(...g.kids.map((k) => k.slot[0])) + Math.max(...g.kids.map((k) => k.slot[1]))) / 2;
        const xMin = laneOf(src) + apOf(src) / 2 + 6;
        // (… a part of a leader: up the leader, LEAD_KNOT × its way's rise above her pill — her crown stands that high above
        // it: her children's twigs stay as short as the crown's —, a small crown's no higher than half its radius)
        const yK = Math.min(KNOT_Y, src.y - src.h / 2 - KNOT_RISE - (fam.lead?.up ? Math.min(way.rise * LEAD_KNOT, crownR * 0.5) : 0));
        let best = null;
        for (let dx = 0; dx <= 24 && !best; dx += 8) {
          const K = [src.sd * (xMin + dx), yK];
          const dK = unit(K, at(ring(1), mid));
          for (let k = 0; k < bendsOf(src) && !best; k++) {
            const b = branchOf(src, K, gw, k, dK);
            if (!folds(b) && woodFits([b], b0 + i, [], []) && knotFits(K, b.w1 / 2, [])) best = { b, K, dK };
          }
        }
        if (!best) return; // (none: her children one bunch out of her pill, as a run is — see settle's father)
        best.b.knotR = best.b.w1 / 2;
        keepWood([best.b], b0 + i);
        pillKnot.set(src, { K: best.K, dK: best.dK, w1: best.b.w1, weight: gw });
        for (const c of g.kids) {
          const tok = { corr: c, mum: src, done: false };
          corrOf.set(c, tok);
          const T = at(ring(1), c.th);
          const d = unit(best.K, T);
          const len = Math.hypot(T[0] - best.K[0], T[1] - best.K[1]);
          const hw = (c.children?.length ? limbWidth(gw, c) : 4) / 2 + CORRIDOR;
          for (let t = 10; t < len; t += 10) {
            const p = along(best.K, d, t);
            woodGrid.add(Object.assign(obb(p[0], p[1], 12, hw * 2, Math.atan2(d[1], d[0])), { stubOf: tok, own: -4, ends: [], hw }));
          }
        }
      });
      for (const u of order) {
        // (its room: its sectors, and more if the children next to it leave some — up to one placed there, or the
        // middle of the sector of one still to come)
        // (… but a brother by another mother: up to his bunch if he is placed — never into it, however far it reaches —
        // and never into his sector if he is still to come: the children of each union keep to their own part of the
        // crown)
        const g = gOf.get(u[0]);
        const i0 = kids.indexOf(u[0]);
        const i1 = kids.indexOf(u[u.length - 1]);
        const room = [Math.min(...u.map((k) => k.slot[0])), Math.max(...u.map((k) => k.slot[1]))];
        const th0 = Math.min(...u.map((k) => k.th));
        const th1 = Math.max(...u.map((k) => k.th));
        for (const j of [Math.min(i0, i1) - 1, Math.max(i0, i1) + 1]) {
          const B = kids[j];
          if (!B) continue;
          const below = B.th < th0;
          if (gOf.get(B) === g) {
            if (below) room[0] = Math.min(room[0], B.iv ? B.iv[1] + 0.012 : B.th); else room[1] = Math.max(room[1], B.iv ? B.iv[0] - 0.012 : B.th);
          } else if (B.iv) {
            if (below) room[0] = B.iv[1] + 0.012; else room[1] = B.iv[0] - 0.012;
          }
        }
        // (each in his own sector — at the radius where he fits in it — so no one sits behind a brother, whose limb
        // would then pass under him)
        // (… and never past a brother by the same mother already placed: their birth order round the crown holds even
        // where one of them overflows his room)
        const between = [-Infinity, Infinity];
        for (const B of groups[g].kids) {
          if (u.includes(B) || B.placedAt === undefined) continue;
          if (B.th < th0) between[0] = Math.max(between[0], B.placedAt); else if (B.th > th1) between[1] = Math.min(between[1], B.placedAt);
        }
        // A mother's child on the trunk (or a run of them): from her knot, if she has one (above); her only child, from
        // her pill; a run of hers with no knot found, a bunch out of her pill. Where it best sits: a son with a family of
        // his own, the middle of his sector; the others (their wood a twig), nearest where it starts — a generation's
        // step out of her knot the way it opens, or her pill (the wood the shortest it can be). A child of the cap: the
        // middle of his sector.
        const src = srcOf(groups[g]);
        const kn = src && pillKnot.get(src);
        const thT = src && u.every((k) => !k.children?.length) ? polar(...(kn ? along(kn.K, kn.dK, RING_STEP) : startOf(src)))[1] : u.reduce((t, k) => t + k.th, 0) / u.length;
        const gw = src ? u.reduce((t, k) => t + k.weight, 0) : weight;
        const best = settle(u, { father: u.length > 1 && !pillKnot.has(src) ? src : null, src, man: null, lo: room[0], hi: room[1], rMin: minR1, thT, banded: false, own: b0 + g, weight: gw, between });
        for (const k of u) { const tok = corrOf.get(k); if (tok) tok.done = true; }
        for (const k of u) {
          const q = best.pk.spots[u.indexOf(k)];
          const angs = q.box.pts.map(([x, y]) => polar(x, y)[1]);
          k.iv = [Math.min(...angs), Math.max(...angs)];
          k.placedAt = polar(k.x, k.y)[1];
        }
        if (src) src.done = true;
      }
      groups.forEach((g, i) => {
        for (const m of g.kids) { m.bunch = b0 + i; for (const w of m.wives || []) w.bunch = b0 + i; }
        const src = srcOf(g);
        // (a mother's on the trunk: the knot where her branch ends and her children's limbs and twigs leave it)
        const knots = woodPieces.filter((pc) => pc.bunch === b0 + i && pc.kind === 'branch' && pc.knotR !== undefined).map((pc) => ({ at: pc.c[3], r: pc.knotR }));
        bunches.push({ depth, father, unit: T || null, mother: src, origin: src, kids: g.kids, members: g.kids, pts: [], rows: 1, bandR: 0, bare: true, knot: src ? startOf(src) : portOf(seg, { cap: 0 }, 'out'), knotR: 0, ...(knots.length ? { knots } : {}), weight: groups.length > 1 ? g.kids.reduce((t, c) => t + c.weight, 0) : weight });
      });
      for (const w of T?.wives || []) w.done = true; // (their stubs, below, are no longer needed)
      reSector(kids, fan);
      return;
    }
    // (the branch starts at the mother's pill — or at the father's own tag, for the children of no drawn mother)
    const o = mother || father;
    const [rO, thF] = polar(...startOf(o));
    // (a one-sided crown — a part of a leader —: further out than the father himself too, his wife's pill may face the
    // centre)
    const rF = fanSide && mother ? Math.max(rO, polar(father.x, father.y)[0]) : rO;
    // The room: his sector (a little more), never reaching into the bunch of a brother placed before him nor into the
    // sector of one still to come — so the bunches of brothers keep their fathers' order round the crown, side by
    // side, and none is ever nested behind another (its branch would have to pass over it). The bunches of his own
    // children by different mothers are kept apart the same way, each in the sectors of its own children.
    // (a side with no such brother: up to the edge of his own father's sector)
    const up = father.parent;
    const span = (list) => [Math.min(...list.map((k) => k.slot[0])), Math.max(...list.map((k) => k.slot[1]))];
    const mine = span(kids);
    let lo = Math.min(father.slot[0], up ? up.slot[0] : fan[0]) - 0.06;
    let hi = Math.max(father.slot[1], up ? up.slot[1] : fan[1]) + 0.06;
    // (and, if no spot keeps every rule in it, a wider room: up to the bunches already placed — round a brother still to
    // come, in his order; see settle)
    const wide = wider(0.2);
    for (const B of up ? up.children : fam.items) {
      if (B === father || !B.children?.length) continue;
      const done = bunchOf.get(B) || [];
      const left = B.slot[1] <= father.slot[0] + 1e-9;
      if (left) lo = Math.max(lo, done.length ? Math.max(...done.map((d) => d.iv[1])) + 0.012 : B.slot[1]);
      else hi = Math.min(hi, done.length ? Math.min(...done.map((d) => d.iv[0])) - 0.012 : B.slot[0]);
      const a = done.length ? (left ? Math.max(...done.map((d) => d.iv[1])) + 0.012 : Math.min(...done.map((d) => d.iv[0])) - 0.012) : polar(B.x, B.y)[1];
      if (left) wide[0] = Math.max(wide[0], a); else wide[1] = Math.min(wide[1], a);
    }
    for (const G of motherGroups(father)) {
      if (G.kids[0] === kids[0]) continue;
      const gs = span(G.kids);
      const d = (bunchOf.get(father) || []).find((x) => x.kids[0] === G.kids[0]);
      if (gs[1] <= mine[0] + 1e-9) lo = Math.max(lo, d ? d.iv[1] + 0.012 : gs[1]);
      else hi = Math.min(hi, d ? d.iv[0] - 0.012 : gs[0]);
      if (d) { if (gs[1] <= mine[0] + 1e-9) wide[0] = Math.max(wide[0], d.iv[1] + 0.012); else wide[1] = Math.min(wide[1], d.iv[0] - 0.012); }
    }
    const memRad = Math.max(...members.map((m) => orient(m, thF, thF).rad / 2));
    const fRad = orient(o, thF, thF).rad / 2;
    // (… and far enough for the knot to lie between him and the inner side of the bunch: a wide unit — a man and his
    // wives — low on the crown reaches far in and out)
    const rMin = rF + Math.max(RING_STEP * 0.6, (fRad + memRad) * 0.65, memRad + 8 + 14 + endWidth(o, weight) / 2) / radScale(thF);
    // As near the direction of where the branch starts as his room allows (from a mother's pill: the way out of it).
    const thT = o.fused ? clamp(polar(...along(startOf(o), outerOf([o.x, o.y], o.dx, o.dy), RING_STEP * 1.5))[1], lo, hi) : thF;
    const best = settle(members, { father: o, man: father, lo, hi, wide: wide[1] - wide[0] > hi - lo + 0.02 ? wide : null, rMin, thT, banded: true, own: bunches.length, weight });
    const { pk, band, knot } = best;
    for (const m of members) { m.bunch = bunches.length; for (const w of m.wives || []) w.bunch = bunches.length; }
    // (the angles it covers, from the crown centre)
    const angs = [...pk.spots.flatMap((q) => q.box.pts), ...band.pts].map(([x, y]) => polar(x, y)[1]);
    const b = { depth, father, mother, origin: o, kids, members, pts: band.pts, rows: pk.rows, bandR: band.bandR, knot, knotR: endWidth(o, weight) / 2, weight, iv: [Math.min(...angs), Math.max(...angs)] };
    bunches.push(b);
    if (!bunchOf.has(father)) bunchOf.set(father, []);
    bunchOf.get(father).push(b);
    // His sons' sectors are drawn again where his bunch actually grew: within its own sectors and the angles his bunch
    // took (first way), or within all the room his bunch had (second), or right around his bunch (third).
    const near = [Math.max(lo, Math.min(mine[0], b.iv[0])), Math.min(hi, Math.max(mine[1], b.iv[1]))];
    reSector(kids, [near, [Math.max(lo, fan[0]), Math.min(hi, fan[1])], [Math.max(lo, fan[0], b.iv[0] - 0.15), Math.min(hi, fan[1], b.iv[1] + 0.15)]][variant]);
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
      if (p.k.children) assign(p.k.lorder || p.k.children, lo, hi);
    });
  };
  // Side shoots on the trunk for the trunk men's own leaves (an ancestor's daughters and wives, the top man's wives),
  // placed first: they belong beside their names on the trunk, and the crown keeps clear of them. Never above the top
  // name: the limbs of the crown leave the trunk there.
  // (a couple box's shoots start under it: they must not pass under the box)
  const lineY = (i) => (names[i]?.couple ? names[i].y + names[i].h / 2 + 5 : names[i]?.y ?? 40); // i = 0 for the top name
  const sideLeaves = [];
  // (beside its name or below it, before further out: a shoot further out would pass under the one inside; never
  // above its name — that is the place of the man above him — nor into the ground. The man at the top of the trunk
  // first, then each ancestor down the trunk, so every man's shoots keep the places beside his own name.)
  const DY0 = [0, 10, 20, 30, 40, 50, 60];
  const DY1 = Array.from({ length: 40 }, (_, i) => i * 8);
  const SHOOT_DEG = [-24, -12, 0, 12, 24, 36, 48, 60, 72, 84]; // (a side branch's leaves: how far each rises, outwards)
  // A trunk man's own children beside his name (his side shoots) are a unit's children like any man's: a child of a
  // drawn mother on her side of the trunk, his stalk from her pill (out of her outer end, see startOf) and his leaf beside her
  // pill or below it, outside the pills on that side; the others alternately on the side read first and the other,
  // from the bark below his wives' pills on that side.
  const placeSide = () => fam.side.slice().sort((a, b) => b.index - a.index).forEach((sh) => {
    const row = names.length - 1 - sh.index;
    const T = fam.trunk?.[sh.index];
    let j = 0;
    sh.items.forEach((it) => {
      if (it.fused?.kind === 'trunk') return; // (his wives: their pills lie on the bark already — see trunkPills)
      const mother = it.mother?.onTrunk && it.mother.fused === T ? it.mother : null;
      // (a son with children of his own — a side branch — is a small name tag, as in the crown: a leaf has no children)
      const father = !!it.shoots?.length;
      if (father) {
        it.kind = 'tag';
        it.text = leafName(it.p, l);
        it.fs = 12;
        it.h = 21;
        it.w = textWidth(it.text, it.fs) + 22 + (fam.numbers?.get(it.p.id) ? NUM_W : 0);
        it.L = it.w; // (the reserved length along its way out, as a leaf's)
        it.H = it.h;
      } else sizeOne(it);
      it.sideOf = sh.index;
      const side = mother ? mother.sd : (j++ % 2 ? -1 : 1) * (rtl ? 1 : -1);
      const pills = T?.wives.filter((w) => w.sd === side) || [];
      const y0 = mother ? mother.y : pills.length ? names[row].band[1] : lineY(row);
      // (where it leaves the trunk: her collar — or the bark at y0)
      const from0 = mother ? outEnd(mother) : trunkAt({ side, y: y0 });
      const S = portOf(...from0, 'out');
      const out0 = pills.length ? Math.max(...pills.map((w) => Math.abs(w.x) + w.w / 2)) : trunkW / 2;
      let spot = null;
      // (its box: the leaf as drawn — its outline is a little taller than a crown leaf's reserved box — so two shoots
      // never touch; if no spot keeps the wood's rules within reach, one that keeps every leaf apart: nobody is left out)
      // (first beside its name or a little below; then anywhere further down the trunk, above the hill; only then a spot
      // whose stalk may cross another's)
      for (let pass = 0; pass < 3 && !spot; pass++) for (let dx = 0; dx <= 1200 && !spot; dx += 6) {
        for (const dy of pass ? DY1 : DY0) {
          const x = side * (out0 + it.L / 2 + 10 + dx);
          const y = y0 + dy;
          if (dy && y > trunkH - 12) break;
          const axis = [side * Math.cos(12 * DEG), -Math.sin(12 * DEG)];
          const box = father ? obb(x, y, it.w + 6, it.h + 6, Math.atan2(axis[1], axis[0])) : obb(x, y, it.L * 0.96 + 3, it.H * 1.06 + 2, Math.atan2(axis[1], axis[0]));
          if (grid.hits(box) || woodGrid.hits(box, (o) => o.stubOf)) continue;
          const base = [x - axis[0] * it.L / 2, y - axis[1] * it.L / 2];
          const stalk = woodBetween(from0, inEnd(it, { base }), 'side', 0, { axis, w0: ATTACH.STALK[0], w1: ATTACH.STALK[1], kind: 'side', from: mother, to: it, depth: 1, keep: { root: sh.index } });
          if (pass < 2 && !woodFits([stalk], -1, [], [], -10 - sh.index)) continue;
          spot = { x, y, axis, box, stalk };
          break;
        }
      }
      if (!spot) return; // (never: there is always room further out)
      spot.box.who = it;
      it.box = spot.box;
      grid.add(spot.box);
      grow(spot.box);
      Object.assign(it, { x: spot.x, y: spot.y, axis: spot.axis, ang: Math.atan2(spot.axis[1], spot.axis[0]), depth: 0, side: true, sideOf: sh.index });
      it.base = [it.x - it.axis[0] * it.L / 2, it.y - it.axis[1] * it.L / 2];
      it.stemFrom = S;
      sideLeaves.push(it);
      keepWood([spot.stalk], -1, -10 - sh.index);
      // A side branch (a short family: shortFamily): his children beyond him, each a leaf of the same look on a short
      // twig from the end of his leaf — a little crown of his own: from a knot just past his leaf, each twig and its
      // leaf straight out in its own direction (none back over him, none across a brother's way). Of the free spots,
      // the one that widens the tree least (then the nearest).
      const tip = tipEnd(it, father);
      const stem = portOf(...tip, 'out');
      const K = along(it.base, it.axis, it.L + ATTACH.KNOT_PAST);
      // (several: each leaf a little away from the knot, so that their ways out of it stay apart)
      const r0 = (it.shoots || []).length > 1 ? 27 : 6;
      // Stacked first (the keeper's sketch): each child's leaf right above his own, parallel to it, its stem at the tip
      // of his leaf — a short twig curling up and back from there — so the side branch is no wider than his own leaf.
      const nUp = (() => { const a = [-it.axis[1], it.axis[0]]; return a[1] < 0 ? a : [-a[0], -a[1]]; })();
      let stackOff = it.H * 0.53 + 3;
      (it.shoots || []).forEach((c) => {
        sizeOne(c);
        let at = null;
        {
          const off = stackOff + c.H * 0.53 + 2;
          const ax = [-it.axis[0], -it.axis[1]]; // (pointing back along his leaf, towards the trunk)
          const base = [K[0] + nUp[0] * off, K[1] + nUp[1] * off];
          const x = base[0] + ax[0] * c.L / 2;
          const y = base[1] + ax[1] * c.L / 2;
          const box = obb(x, y, c.L * 0.96 + 3, c.H * 1.06 + 2, Math.atan2(ax[1], ax[0]));
          if (base[1] <= trunkH - 24 && !grid.hits(box) && !woodGrid.hits(box, (o) => o.stubOf)) {
            const twig = woodBetween(tip, inEnd(c, { base }), 'stack', 0, { K, axis: it.axis, w0: ATTACH.SHOOT[0], w1: ATTACH.SHOOT[1], kind: 'side', from: it, to: c, depth: 1 });
            if (woodFits([twig], -1, [], [], -10 - sh.index)) { at = { x, y, axis: ax, box, base, r: 0, twig }; stackOff = off + c.H * 0.53 + 2; }
          }
        }
        // (else: near him first, then further out; only then a spot whose twig may cross other wood: nobody is left out)
        for (let pass = 0; pass < 3 && !at; pass++) {
          const cands = [];
          for (const deg of SHOOT_DEG) {
            const ax = [side * Math.cos(deg * DEG), -Math.sin(deg * DEG)];
            for (let r = r0; r <= (pass ? 240 : 72); r += 3) {
              const base = along(K, ax, r);
              if (base[1] > trunkH - 24) continue;
              const x = base[0] + ax[0] * c.L / 2;
              const y = base[1] + ax[1] * c.L / 2;
              const box = obb(x, y, c.L * 0.96 + 3, c.H * 1.06 + 2, Math.atan2(ax[1], ax[0]));
              if (grid.hits(box) || woodGrid.hits(box, (o) => o.stubOf)) continue;
              const wide = side > 0 ? Math.max(0, box.maxX - ext.maxX) : Math.max(0, ext.minX - box.minX);
              cands.push({ x, y, axis: ax, box, base, r, cost: wide + r * 0.5 + Math.abs(deg) * 0.05 });
            }
          }
          cands.sort((a, b) => a.cost - b.cost);
          for (const q of cands) {
            const twig = woodBetween(tip, inEnd(c, q), 'spread', 0, { K, axis: q.axis, r: q.r, w0: ATTACH.SHOOT[0], w1: ATTACH.SHOOT[1], kind: 'side', from: it, to: c, depth: 1 });
            if (pass < 2 && !woodFits([twig], -1, [], [], -10 - sh.index)) continue;
            at = { ...q, twig };
            break;
          }
        }
        if (!at) return; // (never: there is always room further out)
        at.box.who = c;
        c.box = at.box;
        grid.add(at.box);
        grow(at.box);
        Object.assign(c, { x: at.x, y: at.y, axis: at.axis, ang: Math.atan2(at.axis[1], at.axis[0]), depth: 0, side: true, sideOf: sh.index, base: at.base, stemFrom: stem });
        sideLeaves.push(c);
        keepWood([at.twig], -1, -10 - sh.index);
      });
    });
  });

  // (the way out of each wife's pill on the trunk is kept free from the start — her children's wood leaves there)
  for (const w of trunkPills) if (fam.trunk[w.sideOf].children.some((c) => c.mother === w)) keepWayOut(w, true);
  let level = fam.items.length ? [[null, fam.items]] : [];
  placeSide();
  for (const w of trunkPills) if (!fam.trunk[w.sideOf].top) w.done = true;
  while (level.length) {
    const next = [];
    for (const [father, kids, mother] of level) {
      placeBunch(father, kids, mother);
      // (a man's children by the wives above and below him first: their bunches must grow between those of the wives
      // beside him — placed first, they take the middle, and the others grow beside them in order)
      const mid = (g) => (g.mother && Math.abs(g.mother.dy) > Math.abs(g.mother.dx) ? 0 : 1);
      for (const k of kids) if (k.children && k.children.length) for (const g of motherGroups(k).sort((a, b) => mid(a) - mid(b))) next.push([k, g.kids, g.mother]);
    }
    level = next;
  }

  // The wood, as it was tested (see woodOf): branches and limbs, then the twigs and stalks of the leaves. Each piece
  // keeps its centre line (c: the Bézier's control points, w0 → w1: its width), its kind, its bunch and its ends.
  const wood = [];
  const twigs = [];
  for (const pc of woodPieces) {
    const { dE: _dE, ...piece } = pc;
    // (its two ends — the shapes woodBetween joined — kept with it, not drawn: see the one-producer test)
    Object.defineProperty(piece, 'ends', { value: pc.ends });
    piece.d = taper(...pc.c, pc.w0, pc.w1);
    (pc.kind === 'branch' || pc.kind === 'limb' ? wood : twigs).push(piece);
  }

  // Trunk outline, roots, bark lines.
  const tw2 = trunkW / 2;
  const H = trunkH;
  // Trunk: narrower at the fork (rounded, hidden under the limbs), widening to a flared base (a part of a fork keeps
  // this outline as its own: layoutForked draws its trunk — see trunkEdge).
  const trunk = (edge.kind === 'plain' ? edge : trunkEdge('plain', trunkW, trunkH)).d();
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


  // Bounds: the drawing's own (each tag's pill, each leaf's box, each band with its rim, the wood, the roots), PAD around it.
  let minX = -tw2 * 3.2; let maxX = tw2 * 3.2; let minY = 0; let maxY = H + GROUND;
  const take = (x0, x1, y0, y1) => { minX = Math.min(minX, x0); maxX = Math.max(maxX, x1); minY = Math.min(minY, y0); maxY = Math.max(maxY, y1); };
  // (a leaf by its drawn outline, whatever its kind — a crown leaf, a side shoot — and its stroke)
  for (const it of [...all, ...sideLeaves, ...trunkPills]) {
    if (it.x === undefined) continue;
    if (it.kind !== 'leaf') { take(it.x - it.w / 2 - 1, it.x + it.w / 2 + 1, it.y - it.h / 2 - 1, it.y + it.h / 2 + 1); continue; }
    const [ax, ay] = it.axis;
    for (const [u, v] of leafOutline(it.L, it.H)) { const x = it.base[0] + u * ax - v * ay; const y = it.base[1] + u * ay + v * ax; take(x - 1, x + 1, y - 1, y + 1); }
  }
  for (const b of bunches) {
    const e = b.bandR + 1.6;
    for (const [x, y] of b.pts) take(x - e, x + e, y - e, y + e);
  }
  for (const n of names) if (n.couple) take(-n.w / 2 - 1, n.w / 2 + 1, n.y - n.h / 2 - 1, n.y + n.h / 2 + 2);
  for (const pc of woodPieces) {
    for (let i = 0; i <= 8; i++) { const [x, y] = bez(pc.c, i / 8); const e = Math.max(pc.w0, pc.w1) / 2; take(x - e, x + e, y - e, y + e); }
  }
  const bbox = { x: minX - PAD, y: minY - PAD, w: maxX - minX + PAD * 2, h: maxY - minY + PAD };
  return { fam, items: [...all, ...sideLeaves, ...trunkPills], bunches, wood, twigs, trunk, edge, outline: edge.d(), roots, bark, names, trunkW, trunkH, crownR, bbox, crown: { center: O, kx }, waived, bare, tests, hillBlocks };
}

/**
 * Does a tapered piece's outline double back on itself (its curve turning more sharply than its half-width — a notch
 * or a spike where the drawn wood folds)? The outline of taper(), each side's steps against the centre line's.
 */
function folds(pc, min = 2.5) {
  const [p0, p1, p2, p3] = pc.c;
  let prev = null;
  for (let i = 0; i <= 12; i++) {
    const tt = i / 12;
    const mt = 1 - tt;
    const x = mt * mt * mt * p0[0] + 3 * mt * mt * tt * p1[0] + 3 * mt * tt * tt * p2[0] + tt * tt * tt * p3[0];
    const y = mt * mt * mt * p0[1] + 3 * mt * mt * tt * p1[1] + 3 * mt * tt * tt * p2[1] + tt * tt * tt * p3[1];
    let dx = 3 * mt * mt * (p1[0] - p0[0]) + 6 * mt * tt * (p2[0] - p1[0]) + 3 * tt * tt * (p3[0] - p2[0]);
    let dy = 3 * mt * mt * (p1[1] - p0[1]) + 6 * mt * tt * (p2[1] - p1[1]) + 3 * tt * tt * (p3[1] - p2[1]);
    const len = Math.hypot(dx, dy) || 1;
    dx /= len; dy /= len;
    const hw = (pc.w0 + (pc.w1 - pc.w0) * tt) / 2;
    const cur = { x, y, l: [x - dy * hw, y + dx * hw], r: [x + dy * hw, y - dx * hw] };
    if (prev) {
      const c = [x - prev.x, y - prev.y];
      for (const k of ['l', 'r']) {
        const e = [cur[k][0] - prev[k][0], cur[k][1] - prev[k][1]];
        if (c[0] * e[0] + c[1] * e[1] < 0 && Math.hypot(e[0], e[1]) >= min) return true;
      }
    }
    prev = cur;
  }
  return false;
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

/** A leaf's outline as points (stem at 0,0, tip at L,0): the curve of leafPath. */
function leafOutline(L, H) {
  const w = H * 0.68;
  const c = [[0, 0], [L * 0.1, -w], [L * 0.58, -w * 1.02], [L, 0]];
  const out = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12; const m = 1 - t;
    const u = m * m * m * c[0][0] + 3 * m * m * t * c[1][0] + 3 * m * t * t * c[2][0] + t * t * t * c[3][0];
    const v = m * m * m * c[0][1] + 3 * m * m * t * c[1][1] + 3 * m * t * t * c[2][1] + t * t * t * c[3][1];
    out.push([u, v], [u, -v]);
  }
  return out;
}
/** A rounded rectangle centred at (0, dy), each corner with its own radius (tl, tr, br, bl; 0: square). */
const EX_GAP = 6; // the gap between a man's tag and the pill of his former wife (tree units)
function roundRect(w, h, [tl, tr, br, bl], dy = 0) {
  const x0 = -w / 2; const x1 = w / 2; const y0 = -h / 2 + dy; const y1 = h / 2 + dy;
  return [`M${r1(x0 + tl)} ${r1(y0)}H${r1(x1 - tr)}`, tr ? `A${r1(tr)} ${r1(tr)} 0 0 1 ${r1(x1)} ${r1(y0 + tr)}` : '',
    `V${r1(y1 - br)}`, br ? `A${r1(br)} ${r1(br)} 0 0 1 ${r1(x1 - br)} ${r1(y1)}` : '',
    `H${r1(x0 + bl)}`, bl ? `A${r1(bl)} ${r1(bl)} 0 0 1 ${r1(x0)} ${r1(y1 - bl)}` : '',
    `V${r1(y0 + tl)}`, tl ? `A${r1(tl)} ${r1(tl)} 0 0 1 ${r1(x0 + tl)} ${r1(y0)}` : '', 'Z'].join('');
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

/**
 * Build the SVG of a laid-out family. focusAll: every leaf is a tab stop (viewer); else tags + trunk names only.
 * A forked tree (layoutForked) is drawn part by part, each moved to its place, in the same layers: bands, wood,
 * leaves, tags, names (data-k, data-b and the names' t<i> count through all the parts).
 */
function treeSvg(lay, { focusAll = false, animate = false, label = '' } = {}) {
  const id = `ht${++svgSeq}`;
  const { bbox } = lay;
  const svg = sv('svg', {
    class: ['ht-svg', animate ? 'ht-grow' : ''].join(' ').trim(),
    viewBox: `${r1(bbox.x)} ${r1(bbox.y)} ${r1(bbox.w)} ${r1(bbox.h)}`,
    width: r1(bbox.w), height: r1(bbox.h),
    preserveAspectRatio: 'xMidYMax meet',
    role: 'group', 'aria-label': label || null, focusable: 'false',
    // (how many bunches found no spot keeping every wood rule within their search — a few on the real trees with the
    // options, whose wood is still checked whole: tests read it)
    'data-waived': lay.waived ?? 0,
  });
  // (every tree is scaled by its width, in a card as tall as it needs: THE CARD — --ht-vbw bounds how big; is-tall
  // marks one much taller than wide, a long trunk or a fork)
  svg.style.setProperty('--ht-vbw', r1(bbox.w));
  svg.style.setProperty('--ht-maxw', `${r1(bbox.w * CARD_MAX)}px`);
  if (isTall(lay)) svg.classList.add('is-tall');
  // (data-forks: how many trunks of the tree's forks grow a crown — a trunk that forks again carries trunks instead;
  // data-leader: how many families grow up the leader — see layoutLeader)
  if (lay.forked) svg.setAttribute('data-forks', lay.parts.filter((pt, i) => i && !pt.carrier).length);
  if (lay.leader) svg.setAttribute('data-leader', lay.parts.filter((pt) => pt.lead).length);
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

  // The parts drawn (an ordinary tree: itself, in place) and, in each layer, the group a part draws into.
  const flat = !lay.parts;
  const parts = lay.parts || [{ lay, dx: 0, dy: 0, k0: 0, n0: 0, b0: 0 }];
  const into = (layer, pt) => (flat ? layer : layer.appendChild(sv('g', { transform: `translate(${r1(pt.dx)} ${r1(pt.dy)})` })));
  const kOf = new Map(lay.items.map((it, k) => [it, k]));
  // (a man of the trunk is a unit too: his key is his trunk name's — his wives' pills carry it as their data-unit)
  for (const pt of parts) for (const T of pt.lay.fam?.trunk || []) if (T) kOf.set(T, `t${pt.n0 + pt.lay.names.length - 1 - T.index}`);
  // (a leader: the top man himself — his wives' pills on the leader are his unit's)
  if (lay.unit) kOf.set(lay.unit, `t${lay.names.length - 1 - lay.unit.index}`);

  // A soft canopy behind the foliage gives the crown its volume.
  if (lay.items.length) {
    const canopy = sv('g', { class: 'ht-canopy', 'aria-hidden': 'true', filter: `url(#${id}-soft)` });
    for (const pt of parts) {
      const g = into(canopy, pt);
      // (the top of a trunk of a fork: some foliage round it, whatever its crown — a crown of one leaf is still a crown)
      if (pt !== parts[0] && !flat && !pt.carrier && !pt.lead) {
        const w = pt.lay.trunkW;
        g.appendChild(sv('circle', { cx: 0, cy: r1(-w * 0.12), r: r1(w * 0.5) }));
      }
      for (const it of pt.lay.items) {
        if (it.side) continue;
        if (it.kind === 'pill') continue;
        const rr = it.kind === 'tag' ? 34 + (it.arr ? it.arr.uw / 4 : 0) : 26 + it.L * 0.34;
        g.appendChild(sv('circle', { cx: r1(it.x), cy: r1(it.y), r: r1(rr) }));
      }
    }
    svg.appendChild(canopy);
  }
  // Behind each bunch of brothers: a soft band in their generation's colour (solid shapes in a group with opacity,
  // so overlapping parts do not darken) with a crisp rim of the same colour (a ring: the band's outline, masked),
  // so it reads as "these are brothers" — and never as a bough of the tree.
  const bands = lay.bunches?.length ? sv('g', { class: 'ht-bands', 'aria-hidden': 'true' }) : null;
  for (const pt of bands ? parts : []) {
    const g = into(bands, pt);
    pt.lay.bunches?.forEach((b, j) => {
      const i = pt.b0 + j;
      if (b.bare) return;
      const d = b.pts.length === 1
        ? `M${r1(b.pts[0][0])} ${r1(b.pts[0][1])}h0.01`
        : b.pts.map((q, jj) => `${jj ? 'L' : 'M'}${r1(q[0])} ${r1(q[1])}`).join('');
      const w = b.bandR * 2;
      const xs = b.pts.map((q) => q[0]);
      const ys = b.pts.map((q) => q[1]);
      const ext = b.bandR + 4;
      const mid = `${id}-band${i}`;
      defs.appendChild(sv('mask', {
        id: mid, maskUnits: 'userSpaceOnUse',
        x: r1(Math.min(...xs) - ext), y: r1(Math.min(...ys) - ext), width: r1(Math.max(...xs) - Math.min(...xs) + ext * 2), height: r1(Math.max(...ys) - Math.min(...ys) + ext * 2),
      }, sv('path', { d, class: 'ht-mask-on', 'stroke-width': r1(w + 3.2) }), sv('path', { d, class: 'ht-mask-off', 'stroke-width': r1(w) })));
      g.appendChild(sv('g', { class: `ht-band ${genClass(b.depth)}${b.rows === 2 ? ' is-wide' : ''}`, style: `--d:${b.depth}`, 'data-b': i },
        sv('path', { class: 'ht-band-fill', d, 'stroke-width': r1(w) }),
        sv('path', { class: 'ht-band-rim', d, 'stroke-width': r1(w + 3.2), mask: `url(#${mid})` })));
    });
  }
  if (bands) svg.appendChild(bands);
  const wood = sv('g', { class: 'ht-wood', 'aria-hidden': 'true', style: `transform-origin: 0px ${H}px` });
  // The branches, knots and twigs first, then the trunk over them: every branch grows from BEHIND the trunk (its
  // base hidden by the bark), never across its face.
  for (const pt of parts) {
    const g = into(wood, pt);
    // (each piece names its bunch and the items it starts / ends at: the e2e test checks the drawn wood with them)
    // (a trunk man's side shoot names him: data-side = his trunk name's data-k)
    const woodAttrs = (b, cls) => ({ d: b.d, class: cls, 'data-b': b.bunch === undefined || b.bunch === null || b.bunch < 0 ? b.bunch : pt.b0 + b.bunch, 'data-from': kOf.get(b.from) ?? null, 'data-to': kOf.get(b.to) ?? null, 'data-side': b.kind === 'side' ? `t${pt.n0 + pt.lay.names.length - 1 - b.to.sideOf}` : null });
    for (const b of pt.lay.wood.slice().sort((a, c) => a.depth - c.depth)) g.appendChild(sv('path', woodAttrs(b, 'ht-branch')));
    // Each knot is a round joint as wide as the branch that ends there: the twigs visibly fork from it.
    // (a mother's on the trunk: one on each of her ways into her leaves — see knotted)
    pt.lay.bunches?.forEach((b, j) => {
      if (b.father && b.knot) g.appendChild(sv('circle', { class: 'ht-knot', cx: r1(b.knot[0]), cy: r1(b.knot[1]), r: r1(b.knotR * 1.08), 'data-b': pt.b0 + j }));
      for (const k of b.knots || []) g.appendChild(sv('circle', { class: 'ht-knot', cx: r1(k.at[0]), cy: r1(k.at[1]), r: r1(k.r * 1.08), 'data-b': pt.b0 + j }));
    });
    // (the twigs of the top man's sons leave the trunk: a light casing keeps them readable on the bark)
    for (const b of pt.lay.twigs) g.appendChild(sv('path', woodAttrs(b, b.kind === 'twig' && !b.from ? 'ht-twig is-fork' : 'ht-twig')));
  }
  for (const d of lay.roots) wood.appendChild(sv('path', { d, class: 'ht-branch ht-root' }));
  if (lay.trunks) {
    // A forked tree: each trunk its own piece, shaded across itself — the trunks of the fork first, then the base over
    // their feet, fading out at its top (the bark flows from one into the other, no seam).
    const fade = lay.fadeY;
    defs.appendChild(sv('linearGradient', { id: `${id}-fade`, gradientUnits: 'userSpaceOnUse', x1: 0, y1: r1(fade[0]), x2: 0, y2: r1(fade[1]) },
      sv('stop', { offset: '0%', 'stop-color': '#000' }), sv('stop', { offset: '100%', 'stop-color': '#fff' })));
    defs.appendChild(sv('mask', { id: `${id}-base`, maskUnits: 'userSpaceOnUse', x: r1(bbox.x), y: r1(bbox.y), width: r1(bbox.w), height: r1(bbox.h + 40) },
      sv('rect', { x: r1(bbox.x), y: r1(bbox.y), width: r1(bbox.w), height: r1(bbox.h + 40), fill: `url(#${id}-fade)` })));
    const fades = lay.fades || [];
    lay.trunks.forEach((d, i) => { if (i && !fades[i]) wood.appendChild(sv('path', { d, fill: `url(#${id}-trunk)`, class: 'ht-trunk' })); });
    // (a trunk that forks again: over the feet of its own fork, fading out at its top like the base — the deepest first)
    for (let i = lay.trunks.length - 1; i > 0; i--) {
      if (!fades[i]) continue;
      defs.appendChild(sv('linearGradient', { id: `${id}-fade${i}`, gradientUnits: 'userSpaceOnUse', x1: 0, y1: r1(fades[i][0]), x2: 0, y2: r1(fades[i][1]) },
        sv('stop', { offset: '0%', 'stop-color': '#000' }), sv('stop', { offset: '100%', 'stop-color': '#fff' })));
      defs.appendChild(sv('mask', { id: `${id}-base${i}`, maskUnits: 'userSpaceOnUse', x: r1(bbox.x), y: r1(bbox.y), width: r1(bbox.w), height: r1(bbox.h + 40) },
        sv('rect', { x: r1(bbox.x), y: r1(bbox.y), width: r1(bbox.w), height: r1(bbox.h + 40), fill: `url(#${id}-fade${i})` })));
      wood.appendChild(sv('path', { d: lay.trunks[i], fill: `url(#${id}-trunk)`, class: 'ht-trunk', mask: `url(#${id}-base${i})` }));
    }
    wood.appendChild(sv('path', { d: lay.trunks[0], fill: `url(#${id}-trunk)`, class: 'ht-trunk', mask: `url(#${id}-base)` }));
  } else wood.appendChild(sv('path', { d: lay.trunk, fill: `url(#${id}-trunk)`, class: 'ht-trunk' }));
  for (const d of lay.bark) wood.appendChild(sv('path', { d, class: 'ht-barkline' }));
  svg.appendChild(wood);

  const leaves = sv('g', { class: 'ht-leaves' });
  const tags = sv('g', { class: 'ht-tags' });
  const nums = lay.fam?.numbers;
  /**
   * ONE renderer for every item: a name tag or a wife's pill (its corners, the ring where she is joined to her husband —
   * none for a former wife, whose pill draws back from the edge they share), or a leaf. k: its data-k.
   */
  const itemSvg = (it, k, pt) => {
    const kind = store.isCreated(it.p.id) ? (store.pendingKind(it.p.id) || 'draft') : null;
    const me = store.me === it.p.id;
    const gen = genClass(it.depth);
    // (a wife fused to her husband's tag is a target of her own: a pill, focusable like his tag)
    const pill = it.kind === 'pill';
    const cls = ['ht-item', it.kind === 'tag' ? 'ht-tag' : pill ? 'ht-pill' : 'ht-leaf', CAT_CLASS[it.cat], gen, it.fused ? 'is-fused' : '', it.onTrunk ? 'is-trunk' : '', kind ? `is-${kind}` : '', me ? 'is-me' : ''].filter(Boolean).join(' ');
    const focusable = it.kind !== 'leaf' || focusAll;
    const num = nums?.get(it.p.id);
    const common = {
      class: cls,
      'data-k': k,
      'data-b': it.side ? -1 : it.bunch === undefined ? undefined : pt.b0 + it.bunch,
      // (the unit a man and his wives make: the man's data-k, on him and on each wife fused to him)
      'data-unit': it.fused ? kOf.get(it.fused) : it.wives?.some((w) => w.fused === it) ? k : null,
      'data-num': num || null,
      tabindex: focusable ? 0 : null,
      role: focusable ? 'button' : null,
      'aria-label': focusable ? ariaOf(it, num) : null,
      'aria-haspopup': focusable ? 'dialog' : null,
      'aria-hidden': focusable ? null : 'true',
    };
    if (it.kind === 'tag' || pill) {
      const cr = it.corners;
      // A former wife (divorced): a small gap where her pill meets his tag, instead of the ring of a marriage that goes
      // on — her pill draws back from the edge they share (the unit keeps its size: nothing else moves).
      let W = it.w; let Hh = it.h; let ox = 0; let oy = 0;
      if (pill && it.joint && it.divorced) {
        const jx = it.joint[0] - it.dx;
        const jy = it.joint[1] - it.dy;
        if (Math.abs(jx) >= Math.abs(jy)) { W -= EX_GAP; ox = -Math.sign(jx) * EX_GAP / 2; } else { Hh -= EX_GAP; oy = -Math.sign(jy) * EX_GAP / 2; }
      }
      const at0 = ox || oy ? { transform: `translate(${r1(ox)} ${r1(oy)})` } : {};
      // (where she is joined to him: a small ring on the edge they share — none for a former wife)
      const ring = pill && it.joint && !it.divorced ? jointRing(it.joint[0] - it.dx, it.joint[1] - it.dy) : null;
      // (a name tag on a side branch leans with its twig, like the leaves beside it; text kept upright)
      let rot = it.side && it.kind === 'tag' && it.ang !== undefined ? it.ang / DEG : 0;
      if (rot > 90) rot -= 180; else if (rot < -90) rot += 180;
      const g = sv('g', { ...common, transform: `translate(${r1(it.x)} ${r1(it.y)})${rot ? ` rotate(${r1(rot)})` : ''}` },
        sv('title', null, nameOf(it.p)),
        ...tagBody({
          w: W, h: Hh, corners: cr, at: at0, me, text: it.text, fs: it.fs || TAG_FS,
          tx: ox + (num && !pill ? -(currentLang() === 'ar' ? 1 : -1) * NUM_W / 2 : 0), ty: oy,
          // (a numbered tag — an Imam on a side branch: his disc at the end read first)
          disc: num && !pill ? numDisc(num, (currentLang() === 'ar' ? 1 : -1) * (it.w / 2 - NUM_W / 2 - 3), 0) : null,
        }),
        ring);
      return g;
    }
    const deg = Math.atan2(it.axis[1], it.axis[0]) / DEG;
    const flip = Math.abs(deg) > 90;
    const L = it.L;
    // (a numbered leaf: its disc at the end read first — the right in Arabic — and its name beside it)
    const dEnd = num ? ((it.axis[0] > 0) === (currentLang() === 'ar') ? L - NUM_W / 2 - 1 : NUM_W / 2 + 3) : 0;
    const tx = num ? (dEnd > L / 2 ? (L - NUM_W) * 0.5 : (L + NUM_W) * 0.5) : L * 0.5;
    const tw = textWidth(it.text, LEAF_FS);
    const shape = leafPath(L, it.H);
    const inner = sv('g', { class: 'ht-leaf-in', style: `--d:${it.depth || 1}` },
      sv('title', null, nameOf(it.p)),
      me ? sv('path', { class: 'ht-me-ring', d: shape, transform: `translate(${r1(-L * 0.06)} 0) scale(1.12 1.45)` }) : null,
      sv('path', { class: 'ht-leaf-shape', d: shape, fill: `url(#${id}-g-${it.cat})` }),
      it.cat === 'daughter' ? sv('path', { class: 'ht-leaf-inline', d: shape, transform: `translate(${r1(L * 0.09)} 0) scale(0.84 0.74)` }) : null,
      sv('path', { class: 'ht-leaf-rib', d: num ? `M2 0H${r1(Math.max(3, Math.min(tx - tw / 2, dEnd - NUM_R) - 2))}M${r1(Math.max(tx + tw / 2, dEnd + NUM_R) + 2)} 0H${r1(L - 4)}` : `M2 0H${r1(Math.max(3, tx - tw / 2 - 2))}M${r1(Math.min(L - 5, tx + tw / 2 + 2))} 0H${r1(L - 4)}` }),
      sv('text', {
        class: 'ht-leaf-text', x: r1(tx), y: 0, dy: '0.35em', 'text-anchor': 'middle', 'font-size': LEAF_FS,
        transform: flip ? `rotate(180 ${r1(tx)} 0)` : null,
      }, it.text),
      num ? numDisc(num, dEnd, 0, flip ? 180 : 0) : null,
      // the leaf's generation: a pip in its colour where it meets its twig (the trunk's own leaves have none)
      it.depth >= 1 ? sv('circle', { class: 'ht-pip', cx: 1.2, cy: 0, r: 2.7 }) : null);
    return sv('g', { ...common, transform: `translate(${r1(it.base[0])} ${r1(it.base[1])}) rotate(${r1(deg)})` }, inner);
  };
  for (const pt of parts) {
    const gl = into(leaves, pt);
    const gt = into(tags, pt);
    pt.lay.items.forEach((it, j) => {
      if (it.onTrunk) return; // (a wife on the trunk: drawn with her husband's name — see the names below)
      (it.kind === 'leaf' ? gl : gt).appendChild(itemSvg(it, pt.k0 + j, pt));
    });
  }
  svg.appendChild(leaves);
  svg.appendChild(tags);

  // Names on the trunk: the top of the trunk (where it branches) first, then the earlier ancestors below (a forked
  // tree: the base trunk's, then each trunk of the fork's).
  const names = sv('g', { class: 'ht-trunk-names' });
  for (const pt of parts) {
    if (pt.lead) continue; // (a part of a leader draws no names: its pill is drawn with the top man's, below)
    const g = into(names, pt);
    const tw = pt.lay.trunkW;
    pt.lay.names.forEach((n, j) => {
      const i = pt.n0 + j;
      if (n.couple) { g.appendChild(coupleSvg(n, i, j === 0)); return; }
      const founder = flat ? i === lay.names.length - 1 : pt === parts[0] && j === pt.lay.names.length - 1;
      // (a numbered name: its disc on the side read first, the name beside it)
      const sd = currentLang() === 'ar' ? 1 : -1;
      const nw = n.num ? NUM_W * n.fs / TRUNK_FS2 : 0;
      const textW = n.num ? textWidth(n.lines[0], n.fs) : 0;
      g.appendChild(sv('g', {
        class: ['ht-item', 'ht-trunk-name', j === 0 ? 'is-top' : '', n.sub ? 'is-root' : ''].join(' ').trim().replace(/ +/g, ' '),
        'data-k': `t${i}`, tabindex: 0, role: 'button', 'aria-haspopup': 'dialog',
        'data-num': n.num || null,
        'aria-label': nameAria(n, founder),
      },
      sv('title', null, nameOf(n.p)),
      sv('rect', { class: 'ht-hit', x: r1(-tw * 0.4), y: r1(n.y - n.fs * 0.85), width: r1(tw * 0.8), height: r1(n.lines.length * (n.fs + 2) + 6 + (n.sub ? n.sub.length * (n.subFs + 4) : 0)) }),
      n.lines.map((line, jj) => sv('text', { x: r1(-sd * nw / 2), y: r1(n.y + jj * (n.fs + 2)), dy: '0.3em', 'text-anchor': 'middle', 'font-size': r1(n.fs) }, line)),
      n.num ? numDisc(n.num, sd * (textW / 2 + 2 - nw / 2 + NUM_W * n.fs / TRUNK_FS2 / 2), n.y, 0, n.fs / TRUNK_FS2) : null,
      (n.sub || []).map((line, jj) => sv('text', { class: 'ht-honor', x: 0, y: r1(n.subY[jj]), dy: '0.3em', 'text-anchor': 'middle', 'font-size': r1(n.subFs) }, line))));
      // (his wives' pills on the bark beside his name: after him, in the order of the marriages — so are they read)
      for (const w of pt.lay.fam?.trunk?.[pt.lay.names.length - 1 - j]?.wives || []) if (w.onTrunk && w.x !== undefined) g.appendChild(itemSvg(w, kOf.get(w), pt));
      // (a leader: the top man's wives' pills on it, each where its part stands — in the order of the marriages)
      if (j === 0 && pt === parts[0] && lay.leader) {
        for (const q of parts) {
          if (!q.lead) continue;
          for (const w of q.lay.items) if (w.onTrunk && w.x !== undefined) g.appendChild(sv('g', { transform: `translate(${r1(q.dx)} ${r1(q.dy)})` }, itemSvg(w, kOf.get(w), q)));
        }
      }
    });
  }
  svg.appendChild(names);
  return svg;
}

/** An Imam's number in a dark disc (a special tree), centred at (x, y) — `rot` keeps it upright in a turned leaf. */
function numDisc(n, x, y, rot = 0, k = 1) {
  return sv('g', { class: 'ht-num', 'aria-hidden': 'true', transform: rot ? `rotate(${rot} ${r1(x)} ${r1(y)})` : null },
    sv('circle', { cx: r1(x), cy: r1(y), r: r1(NUM_R * k) }),
    sv('text', { x: r1(x), y: r1(y), dy: '0.36em', 'text-anchor': 'middle', 'font-size': r1((n >= 10 ? 8.5 : 9.5) * k) }, numberText(n, currentLang())));
}

/**
 * A couple box on the trunk (a daughter the line passes through and her husband): the crown couples' capsule — his
 * half on the side read first, a ring where they meet — both halves in the men's colours; each half a button.
 */
/**
 * The body of a name tag — its focus ring (and «is-me» ring), shadow, fill and name — ONE drawer for a man's tag, a wife's
 * pill and each half of a couple box: corners null for a full capsule, else [tl, tr, br, bl]; at: the shapes' offset.
 */
function tagBody({ w, h, corners, at = {}, me = false, text, fs, tx, ty = 0, disc = null }) {
  const shape = (g, cls, dy = 0) => (corners
    ? sv('path', { class: cls, ...at, d: roundRect(w + 2 * g, h + 2 * g, corners.map((r) => (r ? r + g : 0)), dy) })
    : sv('rect', { class: cls, ...at, x: r1(-w / 2 - g), y: r1(-h / 2 - g + dy), width: r1(w + 2 * g), height: r1(h + 2 * g), rx: r1(h / 2 + g) }));
  return [
    // «is-me»: a bright double ring around the tag (never one of the generation colours)
    me ? shape(3, 'ht-me-ring') : null,
    // keyboard focus: a dashed ring outside it (its border keeps the generation's colour)
    shape(me ? 6.5 : 4, 'ht-focus-ring'),
    shape(0, 'ht-tag-shadow', 1.6),
    shape(0, 'ht-tag-bg'),
    sv('text', { class: 'ht-tag-text', x: r1(tx), y: r1(ty), dy: '0.34em', 'text-anchor': 'middle', 'font-size': r1(fs) }, text),
    disc,
  ];
}

function coupleSvg(n, i, top) {
  const [a, b] = n.couple;
  const r = n.h / 2;
  const half = (x, k) => {
    const sd = Math.sign(x.cx) || 1;
    // (its outer end rounded, its edge on the other half straight)
    const corners = n.couple.length < 2 ? [r, r, r, r] : sd > 0 ? [0, r, r, 0] : [r, 0, 0, r];
    const tx = x.num ? x.cx - (currentLang() === 'ar' ? 1 : -1) * NUM_W / 2 : x.cx;
    const textW = textWidth(x.text, n.fs);
    const dx = x.num ? tx + (currentLang() === 'ar' ? 1 : -1) * (textW / 2 + NUM_W / 2) : 0;
    return sv('g', {
      class: 'ht-item ht-couple-half', 'data-k': k, tabindex: 0, role: 'button', 'aria-haspopup': 'dialog', 'data-num': x.num || null,
      'aria-label': [x.num ? imamRole(x.num) : '', nameOf(x.p), x === b ? t('ht.role.wifeOf', { name: nameOf(a.p) }) : '', yearsOf(x.p)].filter(Boolean).join(currentLang() === 'ar' ? '، ' : ', '),
    },
    sv('title', null, nameOf(x.p)),
    // (drawn as every tag and pill is: tagBody)
    ...tagBody({ w: x.w, h: n.h, corners, at: { transform: `translate(${r1(x.cx)} 0)` }, text: x.text, fs: n.fs, tx, disc: x.num ? numDisc(x.num, dx, 0) : null }));
  };
  return sv('g', { class: ['ht-couple', top ? 'is-top' : ''].join(' ').trim(), transform: `translate(0 ${r1(n.y)})` },
    half(a, b ? `t${i}h` : `t${i}`), // (her husband: «t<i>h»; she is the trunk's name «t<i>»)
    b ? half(b, `t${i}`) : null,
    n.joint !== null && n.joint !== undefined ? jointRing(n.joint, 0) : null);
}

/** The ring where a wife is joined to her husband (ATTACH.JOINT_R), at (x, y) in her pill's (or the couple box's) own
 * coordinates: drawn the same for a pill on his tag, on the trunk and in a couple box. */
function jointRing(x, y) {
  return sv('circle', { class: 'ht-joint', cx: r1(x), cy: r1(y), r: ATTACH.JOINT_R, 'aria-hidden': 'true' });
}

/** A trunk name's label: «الإمام السابع، موسى الكاظم» (a numbered name: its place first); the founder's role. */
function nameAria(n, founder) {
  const sep = currentLang() === 'ar' ? '، ' : ', ';
  if (n.num) return [imamRole(n.num), nameOf(n.p)].join(sep);
  return founder ? `${nameOf(n.p)} — ${t('ht.role.founder')}` : nameOf(n.p);
}

/**
 * A tree much taller than wide (a long trunk, a fork): the viewer opens it at its foot, as wide as the screen (every
 * card is fitted to its tree's width: THE CARD). A forked tree — trunks of names side by side, wider with every trunk —
 * already when a phone's screen (PHONE) would show it only by its height; a tree that grows a leader (layoutLeader),
 * tall by design, as soon as it is taller than wide — on a wide screen drawn by its width too, and scrolled.
 */
export const TALL = 2.1;
export const isTall = (lay) => lay.bbox.h > lay.bbox.w * (lay.leader ? 1 : lay.forked ? Math.min(TALL, PHONE[1] / PHONE[0]) : TALL);

/** «عصام، الجيل الثاني، ١٩٧٠–» / "Essam, 2nd generation, 1970–": the generation is heard, not only seen. */
function ariaOf(it, num = 0) {
  const sep = currentLang() === 'ar' ? '، ' : ', ';
  // (a wife fused to her husband: «زوجة …» / "wife of …")
  const wife = it.fused ? t(it.divorced ? 'ht.role.exWifeOf' : 'ht.role.wifeOf', { name: nameOf(it.fused.p) }) : '';
  // (an Imam of a special tree: his place first — «الإمام الحادي عشر، الحسن العسكري»)
  return [num ? imamRole(num) : '', nameOf(it.p), it.depth >= 1 ? genName(it.depth, currentLang()) : '', wife, yearsOf(it.p)].filter(Boolean).join(sep);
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
  if (item.role) role = item.role; // (a special tree's: «الإمام الرابع», «ابن علي الهادي» …)
  else if (item.founder) role = t('ht.role.founder');
  else if (item.cat === 'wife' && personName(p, currentLang())) role = t(item.divorced ? 'ht.role.exWife' : 'ht.role.wife', { name: lineageOf(item.rel, { depth: 2 }) });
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

function openViewer(lay, title, { at = null, opener = null } = {}) {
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
  if (isTall(lay) && !at) {
    // A tall tree (a long trunk, a fork) opens as wide as the screen, at its foot — the root first; «ملاءمة الشاشة»
    // shows it whole.
    const sw = surface.clientWidth || innerWidth;
    const sh = surface.clientHeight || innerHeight;
    s = Math.min(sw / bbox.w * 0.96, maxS);
    x = (sw - bbox.w * s) / 2;
    y = Math.min(0, sh - bbox.h * s);
  }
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

/**
 * Layouts kept while nothing they depend on changes: the same family (its people, by identity — a new graph after an
 * edit starts afresh), the same items (the options), the language and the fonts (the width of a sample text).
 */
const layouts = new WeakMap(); // head person → Map(key → layout)
function layoutCached(fam, opts) {
  const sig = (items) => items.map((it) => `${it.p.id}:${it.kind}:${it.cat}:${it.text ?? ''}${it.wives ? `[${it.wives.map((w) => w.p.id).join(',')}]` : ''}${it.children ? `(${sig(it.children)})` : ''}`).join(';');
  // (a forked tree: each of its trunks, the same way)
  const trunkSig = (f) => [f.chain.map((p) => p.id).join(','), sig(f.items), f.side.map((sh) => sh.items.map((it) => `${it.p.id}${it.shoots ? `(${it.shoots.map((c) => c.p.id).join(',')})` : ''}`).join(',')).join('|'), ...(f.forks || []).map((k) => `{${trunkSig(k)}}`)].join('\u0002');
  const key = [opts.lang, opts.rtl, fontStack(), textWidth('محمد Ali 0', 13).toFixed(2), trunkSig(fam)].join('\u0001');
  let m = layouts.get(fam.head);
  if (!m) layouts.set(fam.head, (m = new Map()));
  let lay = m.get(key);
  if (!lay) {
    lay = layoutFamily(fam, opts);
    if (m.size > 12) m.clear();
    m.set(key, lay);
  }
  return lay;
}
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
          all = familyTrees(graph, show);
          specials = homeSpecials(graph, config, show);
          fams = visible(all, specials);
          draw({ leavesOnly: true });
        },
      },
    }, swatch(c === 'wives' ? 'wife' : 'daughter'), h('span', null, t(`ht.cat.${c}`)))));

  const hint = h('p', { class: 'ht-hint muted small' });
  const summary = h('div', { class: 'sr-only' });

  function select(id) {
    selected = id;
    fillOne(id);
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
    const n = nOrdinary();
    const cols = n > 1 && vw >= 940 ? Math.min(n, 3) : 1;
    const col = (vw - (cols - 1) * 16) / cols;
    // (a tree that grows a leader, tall by design, is drawn at least its own size: a row of its own, if a column would
    // shrink it)
    const cramped = cols > 1 && lays.some((x) => x && !x.fam?.special && col / x.bbox.w < (x.leader ? 1 : 0.62));
    grid.classList.toggle('ht-stack', cramped);
  }

  // One tree's card (its layout done): the banner, the drawing, «تكبير» and the link to the detailed tree.
  function frameOf(fam, lay, { animate, leavesOnly }) {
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
      class: ['ht-tree', fam.special ? 'ht-special' : '', fam.head.id === selected ? 'is-selected' : ''],
      dataset: fam.special ? { head: fam.head.id, special: fam.special.id } : { head: fam.head.id },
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

  function draw({ leavesOnly = false } = {}) {
    closePop();
    cancelIdle();
    const animate = !grownOnce;
    grownOnce = true;
    grid.replaceChildren();
    pending = new Map();
    const lines = [];
    const lazy = narrow() && fams.length > 1;
    lays = fams.map((fam) => (lazy && fam.head.id !== selected ? null : layoutCached(fam, { rtl, lang: l })));
    arrange();
    for (const [fi, fam] of fams.entries()) {
      if (lays[fi]) grid.appendChild(frameOf(fam, lays[fi], { animate, leavesOnly }));
      else {
        // (a card to come: the same article, empty until its family is shown)
        const hold = h('article', { class: ['ht-tree', 'is-pending', fam.special ? 'ht-special' : ''], dataset: { head: fam.head.id }, attrs: { 'aria-busy': 'true' } });
        grid.appendChild(hold);
        pending.set(fam.head.id, () => {
          lays[fi] = layoutCached(fam, { rtl, lang: l });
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
      }), ...forkSummary(fam));
    }
    summary.replaceChildren(...lines.map((x) => h('p', null, x)));
    hint.textContent = narrow() ? t('ht.hintTap') : t('ht.hintClick');
    if (pending.size) idle = later(fillIdle);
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
    const onMq = () => { closePop(); hint.textContent = mq.matches ? t('ht.hintTap') : t('ht.hintClick'); if (!mq.matches) for (const id of [...pending.keys()]) fillOne(id); };
    mq.addEventListener('change', onMq);
    disposers.push(() => mq.removeEventListener('change', onMq));
  } catch { /* ignore */ }
  return section;
}
