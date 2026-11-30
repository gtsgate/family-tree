// "How are we related?" (#/relationship/:a?/:b?): two person pickers (the first defaults to "me"), the relation
// named in a full sentence in the current language, the reverse relation, the path drawn like the family tree (one
// row per generation: up to the common ancestor and down again, a marriage as a side step — js/core/rel-chart.js
// lays it out), a swap button and a shareable link. See docs/SPEC.md §4 (kinship) and §7.2.
// Also exports relationSentence() used by the home and "my page" views.
import { h, icon, bdi, toast, copyText } from '../dom.js';
import { t, register, lang, dir as textDir } from '../i18n.js';
import { store } from '../store.js';
import { nameOf, lineageOf, avatar, nameLabel, yearsOf, badges, whatsappUrl } from '../ui.js';
import { personPicker } from '../forms/picker.js';
import { findRelationship, relationLabel, relationLabelWithMilk, pathSteps } from '../core/kinship.js';
import { chartSteps, layoutPath, chartGeometry, fitCardWidth } from '../core/rel-chart.js';

/** Element.append without the "null" text nodes it would create for skipped (null/false) children. */
const add = (el, ...kids) => el.append(...kids.flat().filter((k) => k !== null && k !== undefined && k !== false));

register({
  en: {
    'rel.title': 'How are we related?',
    'rel.lead': 'Choose two people to see how they are related, drawn like the family tree.',
    'rel.you': 'You',
    'rel.first': 'First person',
    'rel.second': 'Second person',
    'rel.pickPlaceholder': 'Type a name…',
    'rel.change': 'Change',
    'rel.cancel': 'Cancel',
    'rel.swap': 'Swap the two people',
    'rel.profile': 'Open profile',
    'rel.isRel': '{name} is {rel}',
    'rel.youAre': 'and you are {rel}',
    'rel.theyAre': 'and {name} is {rel}',
    'rel.selfYou': 'This is you.',
    'rel.self': 'Both are the same person.',
    'rel.noneYou': 'No family link between you and {name} is recorded yet.',
    'rel.none': 'No family link between {a} and {b} is recorded yet.',
    'rel.noneHint': 'If they are related, adding the missing parents or spouses will reveal the link.',
    'rel.pathTitle': 'How they are related, in the tree',
    'rel.pathTitleYou': 'How you are related, in the tree',
    'rel.hint.apex': 'The common ancestor is at the top; each row is one generation.',
    'rel.hint.apexF': 'The common ancestor is at the top; each row is one generation.',
    'rel.hint.other': 'Each row is one generation; a horizontal line is a marriage, and “other marriage” marks a child of only one of the couple.',
    'rel.hint.rows': 'Each row is one generation: parents above their children.',
    'rel.hint.marriage': 'Each row is one generation; a horizontal line is a marriage.',
    'rel.hint.milk': 'Each row is one generation; the dashed line is a milk (nursing) bond.',
    'rel.hint.kafala': 'Each row is one generation; the dashed line is kafala (fostering).',
    'rel.chartLabel': 'The family link drawn as a tree',
    'rel.stepsLabel': 'The family link, step by step',
    'rel.stepOf': '{role} of the person above',
    'rel.tag.milk': 'milk',
    'rel.tag.kafala': 'kafala',
    'rel.tag.other': 'other marriage',
    'rel.tag.half-father': 'paternal half-siblings',
    'rel.tag.half-mother': 'maternal half-siblings',
    'rel.scrollHint': 'Swipe sideways to see the rest of the link.',
    'rel.fold': '… {gens} …',
    'rel.showAll': 'Show all',
    'rel.foldAgain': 'Fold the middle generations',
    'rel.commonAncestor': 'Common ancestor',
    'rel.commonAncestorM': 'Common ancestor',
    'rel.commonAncestorF': 'Common ancestor',
    'rel.copyLink': 'Copy link',
    'rel.linkCopied': 'Link copied — it opens this comparison directly.',
    'rel.shareWhatsApp': 'Share on WhatsApp',
    'rel.shareText': '{sentence}\nSee how on our family tree: {link}',
    'rel.viewTree': 'View in the tree',
    'rel.addFamily': 'Add missing relatives',
    'rel.notFound': 'This person is no longer in the tree.',
    'rel.pickBoth': 'Choose a second person to compare.',
    'rel.meHint': 'Tip: once your own name is chosen on the home page, it is filled in here automatically.',
    'rel.milkNote': 'A nursing (rada’a) bond — lineage is unchanged.',
    'rel.alsoMilk.m': 'He is also {rel}',
    'rel.alsoMilk.f': 'She is also {rel}',
    'rel.alsoMilk.u': 'Also {rel}',
  },
  ar: {
    'rel.title': 'ما صلة القرابة؟',
    'rel.lead': 'اختيار شخصين لمعرفة صلة القرابة بينهما مرسومةً كما في الشجرة.',
    'rel.you': 'أنت',
    'rel.first': 'الشخص الأول',
    'rel.second': 'الشخص الثاني',
    'rel.pickPlaceholder': 'كتابة الاسم…',
    'rel.change': 'تغيير',
    'rel.cancel': 'إلغاء',
    'rel.swap': 'تبديل الشخصين',
    'rel.profile': 'فتح الصفحة',
    'rel.isRel': '{name} {pronoun} {rel}',
    'rel.youAre': 'وأنت: {rel}',
    'rel.theyAre': 'و{name}: {rel}',
    'rel.selfYou': 'هذا الاسم هو اسمك.',
    'rel.self': 'الاسمان لشخص واحد.',
    'rel.noneYou': 'لا توجد بعدُ صلة قرابة مسجّلة بينك وبين {name}.',
    'rel.none': 'لا توجد بعدُ صلة قرابة مسجّلة بين {a} و{b}.',
    'rel.noneHint': 'إن كانت بينهما قرابة، فإضافة الوالدين أو الأزواج الناقصين تكشف الصلة.',
    'rel.pathTitle': 'صلة القرابة في الشجرة',
    'rel.pathTitleYou': 'صلة القرابة في الشجرة',
    'rel.hint.apex': 'في الأعلى الجدّ المشترك، وكل صفٍّ جيلٌ واحد.',
    'rel.hint.apexF': 'في الأعلى الجدّة المشتركة، وكل صفٍّ جيلٌ واحد.',
    'rel.hint.other': 'كل صفٍّ جيلٌ واحد، والخط الأفقي زواج، و«من زواج آخر» ابنٌ لأحد الزوجين وحده.',
    'rel.hint.rows': 'كل صفٍّ جيلٌ واحد: الآباء فوق الأبناء.',
    'rel.hint.marriage': 'كل صفٍّ جيلٌ واحد، والخط الأفقي زواج.',
    'rel.hint.milk': 'كل صفٍّ جيلٌ واحد، والخط المتقطّع صلةٌ من الرضاع.',
    'rel.hint.kafala': 'كل صفٍّ جيلٌ واحد، والخط المتقطّع كفالة.',
    'rel.chartLabel': 'صلة القرابة مرسومةً في شجرة',
    'rel.stepsLabel': 'صلة القرابة خطوةً بخطوة',
    'rel.stepOf': '{role} الشخص السابق',
    'rel.tag.milk': 'من الرضاع',
    'rel.tag.kafala': 'كفالة',
    'rel.tag.other': 'من زواج آخر',
    'rel.tag.half-father': 'إخوة لأب',
    'rel.tag.half-mother': 'إخوة لأم',
    'rel.scrollHint': 'السحب جانباً يُظهر بقية الصلة.',
    'rel.fold': '… {gens} …',
    'rel.showAll': 'إظهار كل الأجيال',
    'rel.foldAgain': 'طيّ الأجيال الوسطى',
    'rel.commonAncestor': 'الأصل المشترك',
    'rel.commonAncestorM': 'الجدّ المشترك',
    'rel.commonAncestorF': 'الجدّة المشتركة',
    'rel.copyLink': 'نسخ الرابط',
    'rel.linkCopied': 'نُسخ الرابط — يفتح هذه المقارنة مباشرة.',
    'rel.shareWhatsApp': 'مشاركة عبر واتساب',
    'rel.shareText': '{sentence}\nالتفاصيل في شجرة العائلة: {link}',
    'rel.viewTree': 'العرض في الشجرة',
    'rel.addFamily': 'إضافة الأقارب الناقصين',
    'rel.notFound': 'هذا الشخص لم يعد موجوداً في الشجرة.',
    'rel.pickBoth': 'اختيار شخص ثانٍ للمقارنة.',
    'rel.meHint': 'بعد اختيار اسمك في الصفحة الرئيسية، يظهر هنا تلقائياً.',
    'rel.milkNote': 'صلة من الرضاع، لا تُغيّر النسب.',
    'rel.alsoMilk.m': 'وهو أيضاً {rel}',
    'rel.alsoMilk.f': 'وهي أيضاً {rel}',
    'rel.alsoMilk.u': 'وأيضاً {rel}',
  },
});

/** هو / هي for a person (Arabic sentences); '' when the gender is unknown. */
function pronoun(person) {
  return person?.gender === 'm' ? 'هو' : person?.gender === 'f' ? 'هي' : '';
}

/** "Ahmad is your paternal uncle" / "أحمد هو عمّك" from a relation label. */
function isSentence(bPerson, label) {
  const name = nameOf(bPerson);
  if (lang() === 'ar') {
    const pr = pronoun(bPerson);
    return pr ? t('rel.isRel', { name, pronoun: pr, rel: label }) : `${name}: ${label}`;
  }
  return t('rel.isRel', { name, rel: label, pronoun: '' });
}

/**
 * Describe what b is to a in one sentence.
 *   you: true → "Ahmad is your paternal uncle"; false → "Ahmad is Khalid's paternal uncle".
 * Returns {rel, label, milk, text, plain, type}: `milk` = the milk relation the two also have (rel.alsoMilk) or '';
 * `text` says both («هو ابن عمّتك، وأخوك من الرضاع»), `plain` the main relation only.
 */
export function relationSentence(graph, aId, bId, { you = aId === store.me } = {}) {
  const a = graph.person(aId);
  const b = graph.person(bId);
  if (!a || !b) return { rel: null, label: '', text: '', type: 'none' };
  let rel = null;
  try { rel = findRelationship(graph, aId, bId); } catch { rel = null; }
  if (!rel || rel.type === 'self') {
    return { rel, label: '', type: rel ? 'self' : 'none', text: rel ? t(you ? 'rel.selfYou' : 'rel.self') : '' };
  }
  if (rel.type === 'none') {
    return { rel, label: '', type: 'none', text: you ? t('rel.noneYou', { name: nameOf(b) }) : t('rel.none', { a: nameOf(a), b: nameOf(b) }) };
  }
  const opts = { you, name: nameOf(a), showDivorce: !!store.config?.showDivorce };
  const label = relationLabel(rel, graph, lang(), opts);
  const milk = rel.alsoMilk ? relationLabel(rel.alsoMilk, graph, lang(), opts) : '';
  const both = milk ? relationLabelWithMilk(rel, graph, lang(), opts) : label;
  return { rel, label, milk, type: rel.type, text: isSentence(b, both), plain: isSentence(b, label) };
}

// ---------------------------------------------------------------------------------------------------------
// View

let editing = null; // 'a' | 'b' | null — which slot shows its picker although a person is chosen

const clean = (v) => (v && v !== '_' && v !== '-' ? v : null);

function hashFor(a, b) {
  const enc = encodeURIComponent;
  if (a && b) return `#/relationship/${enc(a)}/${enc(b)}`;
  if (a) return `#/relationship/${enc(a)}`;
  if (b) return `#/relationship/_/${enc(b)}`;
  return '#/relationship';
}

let current = null; // {root, params} of the mounted view, for local re-renders

/** Re-render in place (UI state such as `editing` changed, the route did not). */
function rerender() {
  if (!current || !current.root.isConnected) return;
  current.root.replaceChildren();
  render(current.root, current.params);
}

function go(a, b) {
  editing = null;
  const next = hashFor(a, b);
  if (location.hash === next) rerender();
  else location.hash = next;
}

function slot({ which, person, missing, label, other, onPick }) {
  const showPicker = !person || editing === which;
  const head = h('div', { class: 'rel-slot-label' },
    h('span', { class: 'rel-slot-letter', attrs: { 'aria-hidden': 'true' } }, which === 'a' ? '1' : '2'),
    h('span', null, label));
  let body;
  if (showPicker) {
    const picker = personPicker({
      label: '',
      placeholder: t('rel.pickPlaceholder'),
      near: other || store.me || null,
      autofocus: editing === which,
      onPick: (p) => onPick(p.id),
    });
    picker.querySelector('input')?.setAttribute('aria-label', label);
    if (editing === which) requestAnimationFrame(() => picker.focus());
    body = h('div', { class: 'rel-slot-picker' },
      missing ? h('p', { class: 'notice notice-warning small' }, icon('warning'), h('span', null, t('rel.notFound'))) : null,
      picker,
      person ? h('button', { type: 'button', class: 'btn btn-ghost btn-sm', on: { click: () => { editing = null; rerender(); } } }, t('rel.cancel')) : null);
  } else {
    body = h('div', { class: 'rel-person' },
      avatar(person, { size: 'lg' }),
      h('div', { class: 'rel-person-text' },
        h('a', { class: 'rel-person-name', href: `#/p/${encodeURIComponent(person.id)}` }, nameLabel(person, { other: true })),
        lineageOf(person) !== nameOf(person) ? bdi(lineageOf(person), { class: 'rel-person-lineage muted small' }) : null,
        yearsOf(person) ? h('span', { class: 'muted small' }, yearsOf(person)) : null,
        h('span', { class: 'rel-person-badges' }, ...badges(person))),
      h('button', { type: 'button', class: 'btn btn-sm rel-change', on: { click: () => { editing = which; rerender(); } } }, icon('edit', { size: 16 }), t('rel.change')));
  }
  return h('section', { class: ['rel-slot', `rel-slot-${which}`, person ? 'is-set' : ''], attrs: { 'aria-label': label } }, head, body);
}

// ---------------------------------------------------------------------------------------------------------
// The path drawn like the family tree

// «٢٩ جيلاً» / "29 generations" (Arabic plural categories, as on the home trees).
const PLURAL_CATS = ['zero', 'one', 'two', 'few', 'many', 'other'];
{
  const ar = { zero: 'لا أجيال', one: 'جيل واحد', two: 'جيلان', few: '{n} أجيال', many: '{n} جيلاً', other: '{n} جيل' };
  const out = { en: {}, ar: {} };
  for (const c of PLURAL_CATS) {
    out.en[`rel.gens.${c}`] = c === 'one' ? '{n} generation' : '{n} generations';
    out.ar[`rel.gens.${c}`] = ar[c];
  }
  register(out);
}
const pluralRules = {};
function gens(n) {
  const l = lang();
  let cat = 'other';
  try { cat = (pluralRules[l] ||= new Intl.PluralRules(l === 'ar' ? 'ar' : 'en')).select(n); } catch { cat = 'other'; }
  return t(`rel.gens.${cat}`, { n });
}

const SVG_NS = 'http://www.w3.org/2000/svg';
function svgEl(tag, attrs) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

/**
 * Is the common ancestor worth naming on the chart: «الجدّ المشترك»? Only when he is at least a grandparent of the first
 * person (the one the page speaks to): for a nephew he is that person's own father, and «الجدّ المشترك» would read
 * oddly. Blood paths only: the peak of an in-law path is an ancestor of one side, not of both people.
 */
function apexOf(rel) {
  if (!rel || rel.type !== 'blood' || !rel.lca) return null;
  if (!(rel.up >= 2 && rel.down >= 1)) return null;
  if (rel.lca === rel.a || rel.lca === rel.b) return null;
  return rel.lca;
}

function apexCaption(p) {
  return t(p?.gender === 'm' ? 'rel.commonAncestorM' : p?.gender === 'f' ? 'rel.commonAncestorF' : 'rel.commonAncestor');
}

/** «Musa Al-Kazim» never breaks after «Al-»: the hyphens of the name's text become non-breaking ones (U+2011). */
function nbHyphens(el) {
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) if (n.nodeValue.includes('-')) n.nodeValue = n.nodeValue.replace(/-/g, '\u2011');
  return el;
}

/** One card, like the detailed tree's: avatar initial, name with the kunya small, years; a link to the person. */
function chartCard(p, box, { end, apex, spouse, pageDir }) {
  const kind = store.pendingKind(p.id);
  const y = yearsOf(p);
  const name = nameOf(p); // already «علي (أبو دان)» when the kunya is shown
  const full = [name, y].filter(Boolean).join(' — ');
  const aria = [name, y, apex ? apexCaption(p) : '', store.me === p.id ? t('ui.me') : ''].filter(Boolean).join(lang() === 'ar' ? '، ' : ', ');
  const bs = apex ? [] : badges(p, { compact: true });
  return h('a', {
    class: ['tree-card', 'rel-card', end && 'is-end', apex && 'is-apex', spouse && 'tree-card-spouse', kind && `is-${kind}`, p.deceased && 'is-deceased', store.me === p.id && 'is-me'],
    href: `#/p/${encodeURIComponent(p.id)}`,
    style: { transform: `translate(${box.x}px, ${box.y}px)`, '--cw': `${box.w}px`, '--ch': `${box.h}px` },
    dataset: { pid: p.id, row: String(box.cell.row) },
    attrs: { 'aria-label': aria, title: full },
  },
  h('span', { class: 'tree-in', dir: pageDir },
    avatar(p, { size: 'sm' }),
    h('span', { class: 'tree-card-text' }, nbHyphens(nameLabel(p, { other: false })), y ? h('span', { class: 'tree-card-years' }, y) : null),
    bs.length ? h('span', { class: 'tree-card-badges', attrs: { 'aria-hidden': 'true' } }, bs) : null),
  apex ? h('span', { class: 'rel-apex-tag', dir: pageDir, attrs: { 'aria-hidden': 'true' } }, apexCaption(p)) : null);
}

/**
 * Which cards get the tree's married-in style (no gold rule): every person outside the path's "family" — the run of
 * blood relatives the path is about. That run is A's own, unless the path opens with A's marriage and then goes on
 * through the spouse's family (ريما → علي → his father → …: علي's side is the family, ريما married in).
 */
function marriedInIds(steps) {
  const segs = [[]];
  steps.forEach((s, i) => { if (i && s.kind === 'spouse') segs.push([]); segs[segs.length - 1].push(s.id); });
  const family = segs.length > 1 && segs[0].length === 1 && segs[1].length > 1 ? 1 : 0;
  return new Set(segs.flatMap((ids, k) => (k === family ? [] : ids)));
}

/**
 * The chart: cards in rows by generation, the tree's connectors, a long path folded in the middle. It lays itself
 * out again whenever its box changes width (phone ↔ desktop, rotation) or the reader's text size changes, so it
 * always fits or scrolls inside itself; cards grow when a name needs its second line.
 */
function pathChart(rel, graph) {
  let steps = [];
  try { steps = chartSteps(rel, graph); } catch { steps = []; }
  if (steps.length < 2) return null;
  const apexId = apexOf(rel);
  const spouseIds = marriedInIds(steps);
  let expanded = false;
  let drawnFor = -1;
  let extraH = 0; // px added to every card when a two-line name, the kunya and the years do not fit
  let seen = false; // was the chart ever in the page (the observers stop once it has left)
  const scroll = h('div', { class: 'rel-chart-scroll', attrs: { role: 'group', 'aria-label': t('rel.chartLabel') } });
  const hint = h('p', { class: 'muted small rel-scroll-hint', hidden: true }, icon('move', { size: 14 }), h('span', null, t('rel.scrollHint')));
  const wrap = h('div', { class: 'rel-chart-wrap' }, scroll, hint);
  wrap.dataset.cols = String(layoutPath(steps).cols); // ≥ 3 (in-law paths): the chart takes the page's full width

  // A chart wider than its card scrolls: fade the side that has more, and say so once under the chart.
  const edges = () => {
    const max = scroll.scrollWidth - scroll.clientWidth;
    const can = max > 1;
    const pos = Math.abs(scroll.scrollLeft); // RTL scrollLeft runs 0 → negative
    scroll.classList.toggle('is-scrollable', can);
    scroll.classList.toggle('at-start', !can || pos <= 1);
    scroll.classList.toggle('at-end', !can || pos >= max - 1);
    hint.hidden = !can;
  };
  scroll.addEventListener('scroll', edges, { passive: true });
  // a card reached with Tab is brought fully into view (the browser counts a 2px sliver as visible)
  scroll.addEventListener('focusin', (e) => {
    const card = e.target?.closest?.('.rel-card');
    if (!card) return;
    const s = scroll.getBoundingClientRect();
    const c = card.getBoundingClientRect();
    const m = 8; // the focus ring
    if (c.left < s.left + m) scroll.scrollLeft -= s.left + m - c.left;
    else if (c.right > s.right - m) scroll.scrollLeft += c.right - (s.right - m);
  });

  const draw = ({ focusId = null, focusFold = false } = {}) => {
    let pad = 0;
    try { const cs = getComputedStyle(scroll); pad = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0); } catch { pad = 0; }
    const avail = scroll.clientWidth ? scroll.clientWidth - pad : Math.min((globalThis.innerWidth || 390) - 72, 560);
    drawnFor = scroll.clientWidth;
    const phone = avail < 520;
    const layout = layoutPath(steps, { expanded });
    // phones: three columns still fit down to about 340px (compact cards); a fourth scrolls sideways inside the card
    const gapX = phone ? 16 : 22;
    const cardW = fitCardWidth(layout.cols, avail, { min: phone ? (layout.cols <= 3 ? 84 : 96) : 136, max: 184, gap: gapX });
    // the card grows with the reader's text size (A / A+ / A++), and again when a name needs its second line
    let k = 1;
    try { k = Math.max(1, (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16) / 16); } catch { k = 1; }
    const dims = { cardW, cardH: Math.round((phone ? 66 : 72) * k) + extraH, gapX, gapY: phone ? 40 : 48, labelGapY: phone ? 66 : 74, foldH: 92, padTop: 16, padBottom: 6 };
    const rtl = textDir() === 'rtl';
    const geo = chartGeometry(layout, dims, { rtl });
    const pageDir = textDir();

    const canvas = h('div', { class: ['rel-chart', cardW < 124 && 'is-compact'], dir: 'ltr', style: { width: `${geo.width}px`, height: `${geo.height}px` } });
    const svg = svgEl('svg', { class: 'tree-lines rel-chart-lines', width: geo.width, height: geo.height, viewBox: `0 0 ${geo.width} ${geo.height}`, 'aria-hidden': 'true', focusable: 'false' });
    for (const ln of geo.lines) {
      const cls = ln.kind === 'couple' ? 'tree-couple' : ln.kind === 'fold' ? 'rel-fold-line' : ['tree-link', ln.dashed ? 'rel-link-tie' : ''].filter(Boolean).join(' ');
      svg.appendChild(svgEl('path', { class: cls, d: ln.d }));
    }
    for (const kn of geo.knots) svg.appendChild(svgEl('circle', { class: 'tree-knot', cx: kn.x, cy: kn.y, r: phone ? 3 : 4 }));
    canvas.append(svg);

    // Fold bands go into the DOM where A's side of the path enters them, so Tab meets them in reading order.
    const bandAt = geo.foldBands.map((band) => {
      const firstHidden = layout.cells.find((c) => c.row >= band.from && c.row <= band.to);
      const el = h('div', { class: 'rel-fold', dir: pageDir, style: { top: `${band.y}px`, height: `${band.h}px`, left: `${band.x}px`, width: `${band.w}px` } },
        h('span', { class: 'rel-fold-count' }, t('rel.fold', { gens: gens(band.count) })),
        h('button', {
          type: 'button', class: 'btn btn-sm rel-fold-btn', attrs: { 'aria-expanded': 'false' },
          on: {
            click: () => {
              expanded = true;
              // focus the first card that was folded, in path order
              const first = layout.cells.find((c) => layout.hidden.has(c.id));
              draw({ focusId: first?.id || null });
            },
          },
        }, icon('chevronDown', { size: 16 }), t('rel.showAll')));
      return { index: firstHidden ? firstHidden.index : Infinity, el };
    }).sort((a, b) => a.index - b.index);
    let nextBand = 0;
    for (const box of geo.cards) {
      while (nextBand < bandAt.length && bandAt[nextBand].index < box.cell.index) canvas.append(bandAt[nextBand++].el);
      const p = graph.person(box.id);
      if (!p) continue;
      canvas.append(chartCard(p, box, { end: box.cell.first || box.cell.last, apex: box.id === apexId, spouse: spouseIds.has(box.id), pageDir }));
    }
    while (nextBand < bandAt.length) canvas.append(bandAt[nextBand++].el);
    for (const lb of geo.labels) {
      canvas.append(h('span', { class: ['rel-chart-tag', `is-${lb.label}`], dir: pageDir, style: { left: `${lb.x}px`, top: `${lb.y}px` }, attrs: { 'aria-hidden': 'true' } },
        lb.label === 'milk' ? icon('heart', { size: 12 }) : null, t(`rel.tag.${lb.label}`)));
    }
    const nodes = [canvas];
    if (expanded && layout.foldable) {
      nodes.push(h('div', { class: 'rel-fold-again' }, h('button', {
        type: 'button', class: 'btn btn-sm btn-ghost', attrs: { 'aria-expanded': 'true' },
        on: { click: () => { expanded = false; draw({ focusFold: true }); scroll.scrollIntoView?.({ block: 'nearest' }); } },
      }, icon('chevronUp', { size: 16 }), t('rel.foldAgain'))));
    }
    scroll.replaceChildren(...nodes);
    if (scroll.isConnected) fit();
    edges();
    if (focusId) scroll.querySelector(`.rel-card[data-pid="${CSS.escape(focusId)}"]`)?.focus();
    else if (focusFold) scroll.querySelector('.rel-fold-btn')?.focus();
  };

  // Grow the cards (once per layout) when any card's text — a two-line name, the kunya, the years — is taller
  // than the card, e.g. long names at the largest text size.
  const fit = () => {
    let need = 0;
    for (const card of scroll.querySelectorAll('.rel-card')) {
      const tin = card.querySelector('.tree-in');
      const txt = card.querySelector('.tree-card-text');
      if (!tin || !txt) continue;
      let padB = 16;
      try { const cs = getComputedStyle(tin); padB = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0); } catch { padB = 16; }
      need = Math.max(need, Math.ceil(txt.offsetHeight + padB - tin.clientHeight));
    }
    if (need > 0 && extraH < 160) {
      extraH += need + 2;
      const focused = document.activeElement && scroll.contains(document.activeElement) ? document.activeElement : null;
      const fid = focused?.dataset?.pid || null;
      const fold = !!focused?.classList?.contains('rel-fold-btn');
      draw({ focusId: fid, focusFold: fold });
    }
  };

  // A fresh layout (new width or text size): start from the base card height and grow again only if needed.
  const relayout = () => { extraH = 0; draw(); };
  draw();
  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(() => {
      if (!scroll.isConnected) { if (seen) ro.disconnect(); return; }
      seen = true;
      if (Math.abs(scroll.clientWidth - drawnFor) >= 1) relayout();
      else edges();
    });
    ro.observe(scroll);
  }
  if (typeof MutationObserver === 'function') {
    const mo = new MutationObserver(() => {
      if (!scroll.isConnected) { if (seen) mo.disconnect(); return; }
      relayout();
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-text-size'] });
  }
  document.fonts?.ready?.then(() => { if (scroll.isConnected) relayout(); }).catch?.(() => {});
  return wrap;
}

/** The steps with their role words, for screen readers (the chart is visual; its cards are the links). */
function stepList(rel, graph) {
  let steps = [];
  try { steps = pathSteps(rel, graph, lang()); } catch { steps = []; }
  if (!steps.length) return null;
  return h('ol', { class: 'rel-steps sr-only', attrs: { 'aria-label': t('rel.stepsLabel') } }, steps.map((s, i) => {
    const p = s.person || graph.person(s.id);
    return h('li', { class: 'rel-step' },
      i > 0 ? `${t('rel.stepOf', { role: s.role })}: ` : '',
      p ? bdi(nameOf(p)) : null);
  }));
}

/** Hint under the chart title, by what the path contains. */
function chartHint(rel, graph) {
  const kinds = new Set((rel.steps || []).map((s) => (s.kind === 'tie' ? (s.tieType === 'foster-child-of' ? 'kafala' : 'milk') : s.kind)));
  if (kinds.has('milk')) return t('rel.hint.milk');
  if (kinds.has('kafala')) return t('rel.hint.kafala');
  if (kinds.has('spouse')) {
    let other = false;
    try { other = chartSteps(rel, graph).some((s) => s.other); } catch { other = false; }
    return t(other ? 'rel.hint.other' : 'rel.hint.marriage');
  }
  const apex = apexOf(rel);
  if (!apex) return t('rel.hint.rows');
  return t(graph.person(apex)?.gender === 'f' ? 'rel.hint.apexF' : 'rel.hint.apex');
}

function result(graph, aP, bP) {
  const you = aP.id === store.me;
  const main = relationSentence(graph, aP.id, bP.id, { you });
  const back = main.type !== 'none' && main.type !== 'self' ? relationSentence(graph, bP.id, aP.id, { you: false }) : null;
  const link = store.siteLink(hashFor(aP.id, bP.id));

  let reverse = null;
  if (back && back.label) {
    reverse = you ? t('rel.youAre', { rel: back.label }) : t('rel.theyAre', { name: nameOf(aP), rel: back.label });
  }

  // The common ancestor is marked on the chart («الجدّ المشترك» on his card); «العرض في الشجرة» opens the tree there.
  const lca = main.rel && main.type === 'blood' && main.rel.lca && main.rel.up >= 1 && main.rel.down > 0 && main.rel.lca !== aP.id && main.rel.lca !== bP.id
    ? graph.person(main.rel.lca) : null;

  const headline = h('div', { class: ['card', 'rel-result', `rel-result-${main.type}`], attrs: { 'aria-live': 'polite' } },
    h('div', { class: 'rel-result-avatars', attrs: { 'aria-hidden': 'true' } }, avatar(bP, { size: 'lg' }), avatar(aP, { size: 'lg' })),
    h('p', { class: 'rel-headline' }, bdi(main.milk ? main.plain : main.text)),
    // a cousin who is also a milk brother: «وهو أيضاً أخوك من الرضاع»
    main.milk ? h('p', { class: 'rel-also-milk' }, icon('heart', { size: 16 }), bdi(t(`rel.alsoMilk.${bP.gender === 'm' || bP.gender === 'f' ? bP.gender : 'u'}`, { rel: main.milk }))) : null,
    reverse ? h('p', { class: 'rel-reverse muted' }, bdi(reverse)) : null,
    main.type === 'milk' || main.milk ? h('p', { class: 'muted small rel-milk-note' }, t('rel.milkNote')) : null,
    main.type === 'none' ? h('p', { class: 'muted small rel-none-hint' }, t('rel.noneHint')) : null,
    h('div', { class: 'rel-actions row' },
      h('button', {
        type: 'button', class: 'btn btn-sm',
        on: { click: async () => { const ok = await copyText(link); toast(ok ? t('rel.linkCopied') : link, { type: ok ? 'success' : 'info' }); } },
      }, icon('link', { size: 16 }), t('rel.copyLink')),
      main.text && main.type !== 'self'
        ? h('a', { class: 'btn btn-sm', href: whatsappUrl(t('rel.shareText', { sentence: main.text, link })), target: '_blank', rel: 'noopener' }, icon('whatsapp', { size: 16 }), t('rel.shareWhatsApp'))
        : null,
      main.type === 'none'
        ? h('a', { class: 'btn btn-sm btn-ghost', href: `#/add-family?near=${encodeURIComponent(bP.id)}` }, icon('plus', { size: 16 }), t('rel.addFamily'))
        : h('a', { class: 'btn btn-sm btn-ghost', href: `#/tree/${encodeURIComponent((lca || aP).id)}` }, icon('tree', { size: 16 }), t('rel.viewTree'))));

  const hasPath = main.rel && main.type !== 'none' && main.type !== 'self';
  const chart = hasPath ? pathChart(main.rel, graph) : null;
  const pathCard = chart ? h('section', { class: 'card rel-path', attrs: { 'aria-labelledby': 'rel-path-title' } },
    h('h2', { id: 'rel-path-title', class: 'rel-path-title' }, t(you ? 'rel.pathTitleYou' : 'rel.pathTitle')),
    h('p', { class: 'muted small rel-path-hint' }, chartHint(main.rel, graph)),
    chart,
    stepList(main.rel, graph)) : null;

  const wide = chart && Number(chart.dataset.cols) >= 3;
  return h('div', { class: ['rel-results', pathCard ? 'has-path' : '', wide ? 'has-wide-path' : ''] }, headline, pathCard);
}

function render(root, params) {
  current = { root, params };
  const graph = store.working;
  const rawA = clean(params.a);
  const rawB = clean(params.b);
  const aId = rawA || (store.me && graph.person(store.me) ? store.me : null);
  const resolveP = (id) => {
    if (!id) return null;
    let p = graph.person(id);
    if (!p && graph.resolve) { try { p = graph.resolve(id); } catch { p = null; } if (p && p.removed) p = null; }
    return p;
  };
  const aP = resolveP(aId);
  const bP = resolveP(rawB);
  if (editing === 'a' && !aP) editing = null;
  if (editing === 'b' && !bP) editing = null;

  const aLabel = aP && aP.id === store.me ? t('rel.you') : t('rel.first');

  const pickers = h('div', { class: 'rel-pickers' },
    slot({ which: 'a', person: aP, missing: !!aId && !aP, label: aLabel, other: bP?.id, onPick: (id) => go(id, bP?.id || null) }),
    h('div', { class: 'rel-swap-wrap' },
      h('button', {
        type: 'button', class: 'btn btn-icon rel-swap', disabled: !(aP || bP),
        attrs: { 'aria-label': t('rel.swap'), title: t('rel.swap') },
        on: { click: () => go(bP?.id || null, aP?.id || null) },
      }, icon('move', { size: 20 }))),
    slot({ which: 'b', person: bP, missing: !!rawB && !bP, label: t('rel.second'), other: aP?.id, onPick: (id) => go(aP?.id || null, id) }));

  add(root, 
    h('header', { class: 'page-head rel-head' },
      h('h1', null, t('rel.title')),
      h('p', { class: 'lead' }, t('rel.lead'))),
    pickers);

  if (aP && bP) add(root, result(graph, aP, bP));
  else {
    add(root, h('p', { class: 'rel-waiting muted' },
      icon('info', { size: 18 }), h('span', null, aP ? t('rel.pickBoth') : (store.me ? t('rel.lead') : t('rel.meHint')))));
  }
}

export default {
  title: () => t('rel.title'),
  render(root, params = {}) {
    render(root, params);
  },
};
