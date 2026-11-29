// Milk kinship (الرضاع) — the ops of one save of the «الرضاع» dialog and the questions it asks, pure (no DOM, no i18n).
// Pure ES module — runs unchanged in modern browsers and Node ≥ 20. See docs/SPEC.md §2.1 (ties) and §7.4.
//
// Data model (no schema change): a milk bond is `person.ties[] {type:'milk-child-of', person, note}` stored on the
// nursling — one tie to the woman who nursed, and, when the family names him, a second tie to her husband «صاحب
// اللبن» (the milk father). Which husband is chosen explicitly (she may have married more than once); the pairing
// is read back from their marriage (graph.milkFatherOf). Ties are never parentage.
//
//   husbandsOf(graph, womanId)                    → [{person, union, former}] the men she is (or was) married to
//   wivesOf(graph, manId)                         → [{person, union, former}] his wives
//   canBeMilkChild(graph, motherId, person)       → may `person` be recorded as her milk child? (descendants: yes)
//   canBeMilkMother(graph, childId, person)       → may `person` be recorded as the woman who nursed childId?
//   milkTieOps({mother, children, note, graph, newRef, newUnionRef}) → {ops, refs, errors} for ONE store.addOps call
//   milkRows(graph, personId)                     → the recorded bonds of a person: [{child, mother, father}]
//   milkRemovalOps(graph, row, reasonCode)        → the remove-tie ops of one recorded bond (the pair together)
//   milkSiblingsAfter(graph, {mother, father, child}) → who the child's milk brothers and sisters will be

import { lineageOps, lineageIsEmpty } from './lineage.js';

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const idOf = (x) => (typeof x === 'string' ? x : x?.id || null);

/** Marriages of a person as [{person (the other partner), union, former}], in the graph's order. */
function partnersOf(graph, id, gender) {
  const out = [];
  for (const s of graph?.spouses?.(id) || []) {
    if (gender && s.person.gender !== gender) continue;
    if (out.some((x) => x.person.id === s.person.id)) continue;
    out.push({ person: s.person, union: s.union, former: s.union?.status === 'divorced' });
  }
  return out;
}

/** The men a woman is or was married to (her possible milk fathers «صاحب اللبن»). */
export function husbandsOf(graph, womanId) {
  return partnersOf(graph, womanId, 'm');
}

/** A man's wives (the one who nursed is chosen among them). */
export function wivesOf(graph, manId) {
  return partnersOf(graph, manId, 'f');
}

const milkParentIds = (graph, id) => (graph.person(id)?.ties || []).filter((t) => t?.type === 'milk-child-of').map((t) => graph.resolve?.(t.person)?.id || t.person);

/**
 * Who can be recorded as nursed by `motherId`: anyone in the tree but herself, her own children, her ancestors and
 * the ones already recorded. Her grandchildren and other descendants CAN be (a grandmother often nursed a grandchild).
 */
export function canBeMilkChild(graph, motherId, person) {
  const id = idOf(person);
  if (!id || id === motherId || !graph.person(id)) return false;
  if (graph.parents(id).some((p) => p.id === motherId)) return false;
  if (graph.isAncestor(id, motherId)) return false;
  return !milkParentIds(graph, id).includes(motherId);
}

/** Who can be recorded as the woman who nursed `childId`: a woman, not his own mother, not his descendant, not already recorded. */
export function canBeMilkMother(graph, childId, person) {
  const p = typeof person === 'string' ? graph.person(person) : person;
  if (!p || p.id === childId || p.gender !== 'f') return false;
  if (graph.parents(childId).some((x) => x.id === p.id)) return false;
  if (graph.isAncestor(childId, p.id)) return false;
  return !milkParentIds(graph, childId).includes(p.id);
}

/**
 * Is `fatherId` the blood father of the child — an existing child's recorded father, or the man a new child's «+»
 * places him under? (A milk tie to him would add nothing: his other wife nursed his child.)
 */
function isOwnFather(graph, child, fatherId) {
  if (!fatherId) return false;
  if (child?.id) return !!graph && graph.parents(child.id).some((p) => p.id === fatherId);
  return String(child?.lineage?.fatherId || '') === fatherId;
}

/**
 * Ops for one save: the woman who nursed and one or several children.
 *   mother   {id} (in the tree) | {input: PersonInput, lineage?} (a new woman: gender f)
 *   children [{id} | {input, lineage?}, father?: id | null]  father = her husband chosen as milk father (none: not named)
 *            lineage = the new person's «+» ({father, grandfather, family, fatherId?, motherId?}, core/lineage.js):
 *            the father and grandfather become records of their own, the family name goes on all three (a nursling
 *            from another family keeps his own lineage). Without it a new person is a record of his own (no parents).
 *   note     {ar, en} | null — the family's note, on the mother's tie of each child
 *   graph    optional: a milk father who is already the child's own father is not tied again (his other wife nursed)
 *   newRef / newUnionRef  ref factories for the new people / their parents' records
 * → {ops, refs: {mother, children: [ref|id]}, errors: [{child: index | 'mother', code: 'LINEAGE_GAP'}]}.
 */
export function milkTieOps({ mother, children = [], note = null, graph = null, newRef, newUnionRef = () => null }) {
  const ops = [];
  const errors = [];
  /** add-person, then its lineage ops (the surname from the «+» on the person) */
  const addNew = (ref, person, lineage, who) => {
    const lin = lineage && !lineageIsEmpty(lineage) ? lineageOps({ ref, lineage, newRef, newUnionRef }) : null;
    if (lin && !lin.ok) { errors.push({ child: who, code: 'LINEAGE_GAP' }); ops.push({ op: 'add-person', ref, person }); return; }
    ops.push({ op: 'add-person', ref, person: lin?.surname ? { ...person, surname: { ...lin.surname } } : person }, ...(lin ? lin.ops : []));
  };
  let motherId = mother?.id || null;
  if (!motherId && mother?.input) {
    motherId = newRef();
    addNew(motherId, { privacy: 'year', ...mother.input, gender: 'f' }, mother.lineage, 'mother');
  }
  const refs = { mother: motherId, children: [] };
  if (!motherId) return { ops: [], refs, errors };
  const n = isObj(note) ? { ar: String(note.ar || '').trim(), en: String(note.en || '').trim() } : null;
  children.forEach((c, i) => {
    let cid = c?.id || null;
    if (!cid && c?.input) {
      cid = newRef();
      addNew(cid, { privacy: 'year', ...c.input }, c.lineage, i);
    }
    if (!cid || cid === motherId) return;
    refs.children.push(cid);
    const tie = { op: 'add-tie', id: cid, type: 'milk-child-of', person: motherId };
    if (n && (n.ar || n.en)) tie.note = n;
    ops.push(tie);
    const f = c.father || null;
    if (f && f !== cid && !isOwnFather(graph, c, f)) ops.push({ op: 'add-tie', id: cid, type: 'milk-child-of', person: f });
  });
  return { ops, refs, errors };
}

/**
 * The recorded milk bonds of a person, one row per bond: {child, mother, father} (people; mother or father may be
 * null). As the nursling: one row per woman who nursed him (with her husband when he is recorded as milk father),
 * plus a row for a milk father with no milk mother. As the woman who nursed / the milk father: one row per child.
 */
export function milkRows(graph, personId) {
  const P = graph?.person(personId);
  if (!P) return [];
  const rows = [];
  const add = (child, mother, father) => {
    if (rows.some((r) => r.child.id === child.id && r.mother?.id === mother?.id && r.father?.id === father?.id)) return;
    rows.push({ child, mother, father });
  };
  const mp = graph.milkParents(personId);
  for (const m of [...mp.mothers, ...mp.others]) add(P, m, graph.milkFatherOf(personId, m.id));
  for (const f of mp.fathers) if (!rows.some((r) => r.father?.id === f.id)) add(P, null, f);
  for (const c of graph.milkChildren(personId)) {
    if (P.gender === 'm') {
      const cm = graph.milkParents(c.id);
      const paired = [...cm.mothers, ...cm.others].filter((m) => graph.milkFatherOf(c.id, m.id)?.id === P.id);
      if (paired.length) paired.forEach((m) => add(c, m, P));
      else add(c, null, P);
    } else add(c, P, graph.milkFatherOf(c.id, P.id));
  }
  return rows;
}

/**
 * remove-tie ops of one recorded bond (destructive, with the reason code): the woman who nursed and her husband
 * together — the milk father only when no other woman who nursed the child is his wife too. A tie to her husband who
 * is the child's own father (it adds nothing, so the bond does not show it) goes with hers.
 */
export function milkRemovalOps(graph, { child, mother = null, father = null }, reasonCode) {
  const cid = idOf(child);
  const mid = idOf(mother);
  const fid = idOf(father);
  const ops = [];
  if (!cid) return ops;
  const rm = (person) => ({ op: 'remove-tie', id: cid, type: 'milk-child-of', person, reasonCode });
  const mp = graph.milkParents(cid);
  const otherMothers = [...mp.mothers, ...mp.others].filter((m) => m.id !== mid);
  if (mid) ops.push(rm(mid));
  if (fid) {
    const elsewhere = otherMothers.some((m) => graph.milkFatherOf(cid, m.id)?.id === fid);
    if (!mid || !elsewhere) ops.push(rm(fid));
  }
  if (mid) {
    const married = (a, b) => husbandsOf(graph, a).some((x) => x.person.id === b);
    for (const p of graph.parents(cid)) {
      if (p.id === fid || p.gender !== 'm' || !milkParentIds(graph, cid).includes(p.id) || !married(mid, p.id)) continue;
      if (!otherMothers.some((m) => married(m.id, p.id))) ops.push(rm(p.id));
    }
  }
  return ops;
}

/**
 * The child's milk brothers and sisters through this bond (for the dialog's "after saving" line): the children of
 * the woman who nursed (by any husband) and of the milk father (by any wife), and their other nurslings — as
 * graph.milkSiblings will list them once saved. A milk father who is the child's own father (his other wife nursed
 * him) is no milk father (milkTieOps writes no tie to him), so his children are not counted through him.
 *   child  an id in the tree | {lineage} of a new child (lineage.fatherId) | null
 */
export function milkSiblingsAfter(graph, { mother = null, father = null, child = null }) {
  const out = [];
  const fid = idOf(father) && !isOwnFather(graph, typeof child === 'string' ? { id: child } : child, idOf(father)) ? idOf(father) : null;
  const skip = new Set([idOf(child), idOf(mother), idOf(father)].filter(Boolean));
  const add = (p) => { if (p && !skip.has(p.id) && !out.some((x) => x.id === p.id)) out.push(p); };
  for (const pid of [idOf(mother), fid].filter(Boolean)) {
    if (!graph.person(pid)) continue;
    graph.children(pid).forEach(add);
    graph.milkChildren(pid).forEach(add);
  }
  return out;
}
