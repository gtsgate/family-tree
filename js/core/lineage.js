// Lineage typed together with a new person — «فاطمة» + father «محمد» + grandfather «أحمد» + family «الريس».
//
// The ancestors become records of their own (the male line: the father, then the father's father), each carrying
// the family name; the birth date, gender and life status typed in the form stay on the person alone. The person
// gets the family name too. With an existing father (picked from the tree instead of typed), the person is placed
// under him and nothing is created for the father or grandfather.
//
//   lineageOps({ ref, lineage, newRef, newUnionRef }) → { ok, ops, surname, errors }
//     ref          the new person's ref (declared by an earlier add-person op of the same batch)
//     lineage      { father: {ar, en}, grandfather: {ar, en}, family: {ar, en}, fatherId? }
//     newRef / newUnionRef  ref factories (store.newRef / store.newUnionRef)
//   → ops to append after the person's own add-person op, and `surname` ({ar?, en?} or null) to put on the person.
//   errors: [{ code: 'LINEAGE_GAP' }] when a grandfather is typed without a father.
//
//   lineageIsEmpty(lineage) → true when nothing was typed (no father, grandfather, family name or fatherId).
//
// Pure: no DOM, no store.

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
    // An existing father: the person becomes his child (his own parents are already in the tree).
    out.ops.push({ op: 'move-person', id: ref, to: { of: fatherId, with: null }, unionRef: newUnionRef() });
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
