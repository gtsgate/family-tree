// Lineage typed together with a new person — «فاطمة» + father «محمد» + grandfather «أحمد» + family «الريس».
//
// The ancestors become records of their own (the male line: the father, then the father's father), each carrying
// the family name; the birth date, gender and life status typed in the form stay on the person alone. The person
// gets the family name too. With an existing father (picked from the tree instead of typed), the person is placed
// under him — in his marriage to `motherId` when the mother was chosen too (one wife: by default), else in a
// "father + mother not recorded" group — and nothing is created for the father or grandfather.
//
//   lineageOps({ ref, lineage, newRef, newUnionRef }) → { ok, ops, surname, errors }
//     ref          the new person's ref (declared by an earlier add-person op of the same batch)
//     lineage      { father: {ar, en}, grandfather: {ar, en}, family: {ar, en}, fatherId?, motherId? }
//     newRef / newUnionRef  ref factories (store.newRef / store.newUnionRef)
//   → ops to append after the person's own add-person op, and `surname` ({ar?, en?} or null) to put on the person.
//   errors: [{ code: 'LINEAGE_GAP' }] when a grandfather is typed without a father.
//
//   lineageIsEmpty(lineage) → true when nothing was typed (no father, grandfather, family name or fatherId).
//
// A father added for someone already in the tree whose family-name field holds "the rest of the full name"
// (إلهام + «حسن كابلي», زكية + «إسماعيل قربان» — common for people who married into the family) would show his
// name twice («إلهام حسن حسن كابلي»): the person's surname then loses those leading words in the same save.
//
//   surnameTrim(surname, names) → { surname, set, before, count } | null
//     surname  the person's own family-name field {ar?, en?}
//     names    [father, grandfather?] given names ({ar?, en?}), in that order
//   Only when the surname STARTS with the father's given name (then the grandfather's, right after it), compared
//   after Arabic normalisation (أ/ا، ة/ه، «عبد الله» = «عبدالله») — never a loose match. One matched name never
//   empties the surname (a one-word surname may be a real family name); father + grandfather may («حسن إسماعيل»).
//   The Arabic decides; a stored English spelling follows when its words line up (else it is left as it is).
//   surname = the new {ar?, en?}; set / before = edit-person paths; count = names removed.
//   fatherChain(name, lineage, graph) → [the new father's given name, his father's (typed in his «+», or picked
//   there from the tree)] — the `names` above.
//   surnameTrimOp(person, names) → the edit-person op, or null.
//   trimmedSurname(person, names) → the family name left after the trim ({ar?, en?}), given to the new father (and the
//     grandfather typed with him) when no family name was typed for him; null when nothing is trimmed or left.
//   namePreview(person, names, surname, lang) → «إلهام حسن كابلي»: the lineage name the person will show.
//   trimSummary(person, names, lang) → { removed: «حسن», rest: «كابلي», name: «إلهام حسن كابلي», same } | null — what the
//   note before saving says: the words leaving the family-name field, what stays in it, the name she will show, and
//   whether that name is the one she shows now (the usual case: the father's name only moves out of the field).
//
// Pure: no DOM, no store.
import { searchKey, skeletonKey, personName } from './names.js';
import { transliterate } from './translit.js';

const s = (x) => (typeof x === 'string' ? x.trim() : '');

/** {ar, en} → a name object with only the non-empty sides, or null. */
function bi(x) {
  if (!x || typeof x !== 'object') return null;
  const out = {};
  if (s(x.ar)) out.ar = s(x.ar);
  if (s(x.en)) out.en = s(x.en);
  return Object.keys(out).length ? out : null;
}

export function lineageIsEmpty(lineage) {
  if (!lineage || typeof lineage !== 'object') return true;
  return !bi(lineage.father) && !bi(lineage.grandfather) && !bi(lineage.family) && !s(lineage.fatherId);
}

export function lineageOps({ ref, lineage, newRef, newUnionRef }) {
  const out = { ok: true, ops: [], surname: null, errors: [] };
  if (lineageIsEmpty(lineage)) return out;
  const father = bi(lineage.father);
  const grandfather = bi(lineage.grandfather);
  const surname = bi(lineage.family);
  out.surname = surname;
  const fatherId = s(lineage.fatherId);

  if (fatherId) {
    // An existing father: the person becomes his child (his own parents are already in the tree) — with the mother
    // chosen with him, in their marriage.
    out.ops.push({ op: 'move-person', id: ref, to: { of: fatherId, with: s(lineage.motherId) || null }, unionRef: newUnionRef() });
    return out;
  }
  if (grandfather && !father) {
    out.ok = false;
    out.errors.push({ code: 'LINEAGE_GAP' });
    return out;
  }
  const ancestor = (name) => {
    const p = { name, gender: 'm' };
    if (surname) p.surname = { ...surname };
    return p;
  };
  if (father) {
    const f = newRef();
    out.ops.push({ op: 'add-person', ref: f, person: ancestor(father), link: { as: 'parent', of: ref }, unionRef: newUnionRef() });
    if (grandfather) {
      out.ops.push({ op: 'add-person', ref: newRef(), person: ancestor(grandfather), link: { as: 'parent', of: f }, unionRef: newUnionRef() });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// The person's surname without the father's (and grandfather's) given names at its start

const words = (x) => s(x).split(/\s+/).filter(Boolean);
/** Strict comparison key: normalized, compounds glued, no spaces («عبد الله» = «عبدالله», Hassan = hassan). */
const strict = (x) => searchKey(x).replace(/\s+/g, '');
/** Loose key, for an English spelling that follows an Arabic match (Hasan = Hassan). */
const loose = (x) => skeletonKey(x).replace(/\s+/g, '');
const ARABIC = /[؀-ۿ]/;

/** Keys of a given name for one side of the surname: Arabic → the Arabic; English → the English and the auto English. */
function nameKeys(name, side, key) {
  const out = new Set();
  const add = (x) => { const k = s(x) ? key(x) : ''; if (k) out.add(k); };
  if (side === 'ar') {
    if (ARABIC.test(name.ar || '')) add(name.ar);
    return out;
  }
  add(name.en);
  if (name.ar) add(ARABIC.test(name.ar) ? transliterate(name.ar, { kind: 'given' }) : name.ar);
  return out;
}

/** How many leading tokens spell one of `keys` (a name may be written in one or several words), 0 when none. */
function leading(tokens, keys, key) {
  if (!keys.size) return 0;
  for (let k = 1; k <= Math.min(tokens.length, 4); k++) {
    if (keys.has(key(tokens.slice(0, k).join(' ')))) return k;
  }
  return 0;
}

/** Leading words of `tokens` that spell the names in order: [{names, words}] after each matched name. */
function matchChain(tokens, chain, side, key) {
  const steps = [];
  let n = 0;
  for (const name of chain) {
    if (!name) break;
    const k = leading(tokens.slice(n), nameKeys(name, side, key), key);
    if (!k) break;
    n += k;
    steps.push(n);
  }
  return steps; // steps[i] = words covered by the first i + 1 names
}

export function surnameTrim(surname, names) {
  const sur = bi(surname);
  const chain = (Array.isArray(names) ? names : []).map(bi);
  if (!sur || !chain[0]) return null;
  const decide = sur.ar && ARABIC.test(sur.ar) ? 'ar' : (sur.en ? 'en' : null);
  if (!decide) return null;
  const tokens = words(sur[decide]);
  const steps = matchChain(tokens, chain.slice(0, 2), decide, strict);
  // one name never takes the whole surname (it may be the real family name); father + grandfather may
  let count = steps.length;
  while (count === 1 && steps[0] >= tokens.length) count--;
  if (!count) return null;
  const cut = steps[count - 1];
  const next = { [decide]: tokens.slice(cut).join(' ') };
  const other = decide === 'ar' ? 'en' : null;
  if (other && sur.en) {
    // The English spelling follows when it lines up: the same names at its start, or the same number of words.
    const en = words(sur.en);
    const enSteps = matchChain(en, chain.slice(0, count), 'en', loose);
    let enCut = enSteps.length === count ? enSteps[count - 1] : (en.length === tokens.length ? cut : 0);
    if (enCut >= en.length && next.ar) enCut = 0;
    if (enCut) next.en = en.slice(enCut).join(' ');
  }
  const set = {};
  const before = {};
  for (const side of ['ar', 'en']) {
    if (next[side] === undefined || next[side] === sur[side]) continue;
    set[`surname.${side}`] = next[side];
    before[`surname.${side}`] = sur[side];
  }
  if (!Object.keys(set).length) return null;
  const result = {};
  for (const side of ['ar', 'en']) {
    const v = next[side] !== undefined ? next[side] : sur[side];
    if (v) result[side] = v;
  }
  return { surname: result, set, before, count };
}

/**
 * [father, grandfather?] for surnameTrim: the new father's own given name, then his father's — typed in the father's
 * «+» (lineage.father), or the man picked there from the tree (lineage.fatherId, read from `graph`). [] without a name.
 */
export function fatherChain(name, lineage = null, graph = null) {
  const father = bi(name);
  if (!father) return [];
  const out = [father];
  let gf = null;
  if (lineage && s(lineage.fatherId)) {
    let p = null;
    try { p = graph?.person?.(s(lineage.fatherId)) || null; } catch { p = null; }
    if (p && (!p.nameStatus || p.nameStatus === 'known')) gf = bi(p.name);
  } else if (lineage) gf = bi(lineage.father);
  if (gf) out.push(gf);
  return out;
}

/**
 * The family name left once the new father's names are trimmed from the person's family-name field («كابلي» of
 * «حسن كابلي»), {ar?, en?} — the new father's own family name, when none was typed for him; null when nothing is trimmed
 * or nothing is left.
 */
export function trimmedSurname(person, names) {
  const r = person ? surnameTrim(person.surname, names) : null;
  return r && Object.keys(r.surname).length ? { ...r.surname } : null;
}

export function surnameTrimOp(person, names) {
  if (!person || !person.id) return null;
  const r = surnameTrim(person.surname, names);
  return r ? { op: 'edit-person', id: person.id, set: r.set, before: r.before } : null;
}

/** «إلهام حسن كابلي» / "Ilham Hassan Kabli": the person's given name, the new names, then the trimmed surname. */
export function namePreview(person, names, surname, lang = 'ar') {
  const L = lang === 'en' ? 'en' : 'ar';
  const side = (x, kind) => {
    const v = bi(x);
    if (!v) return '';
    if (L === 'ar') return v.ar || (kind === 'surname' ? '' : v.en || '');
    return v.en || (v.ar ? transliterate(v.ar, { kind }) : '');
  };
  const parts = [personName(person, L), ...(names || []).map((n) => side(n, 'given')), side(surname, 'surname')];
  return parts.filter(Boolean).join(' ');
}

/**
 * The note shown before saving a trim: «يُحذف «حسن» من اسم العائلة فيصير «كابلي»، ويبقى الاسم: إلهام حسن كابلي».
 * Words of the side the page shows (English: the stored English when it was trimmed too, else the transliteration).
 */
export function trimSummary(person, names, lang = 'ar') {
  if (!person) return null;
  const r = surnameTrim(person.surname, names);
  if (!r) return null;
  const L = lang === 'en' ? 'en' : 'ar';
  const before = bi(person.surname) || {};
  const side = L === 'en' && r.set['surname.en'] !== undefined ? 'en' : r.set['surname.ar'] !== undefined ? 'ar' : 'en';
  const b = words(before[side]);
  const a = words(r.surname[side] || '');
  let removed = b.slice(0, b.length - a.length).join(' ');
  let rest = a.join(' ');
  if (L === 'en' && side === 'ar') {
    removed = transliterate(removed, { kind: 'given' });
    rest = transliterate(rest, { kind: 'surname' });
  }
  const name = namePreview(person, names, r.surname, L);
  return { removed, rest, name, same: name === namePreview(person, [], person.surname, L) };
}
