// js/forms/dialogs.js relativeBatchOps + js/forms/person-form.js fatherMatches: several relatives of one person in
// one save (one store.addOps call), each new spouse / parent with their own father, grandfather and family name.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { relativeBatchOps } from '../js/forms/dialogs.js';
import { fatherMatches } from '../js/forms/person-form.js';
import { normalizeData, validateData } from '../js/core/schema.js';
import { applyProposal, newProposal } from '../js/core/ops.js';
import { buildGraph } from '../js/core/graph.js';

const NOW = '2026-11-29T00:00:00Z';
const P = (id, ar, gender, extra = {}) => ({ id, name: { ar }, gender, privacy: 'year', ...extra });

/**
 *   سالم الريس (psalem) ═ آمنة (pamina)                     [ugrand]
 *     └─ محمد (pmuh) ═ مريم (pmaryam)                       [uparents]
 *          ├─ حسن (phasan)
 *          └─ زينب (pzainab)
 *   يوسف (plone): no relatives recorded
 *   سلمى (porph1), رقية (porph2): sisters, parents unknown  [uorph, 0 partners]
 *   محمد (pmuh2): another محمد, son of أحمد (pahmad)         [uahmad]
 */
function data() {
  const people = {};
  for (const p of [
    P('psalem', 'سالم', 'm', { surname: { ar: 'الريس' }, deceased: true }),
    P('pamina', 'آمنة', 'f', { deceased: true }),
    P('pmuh', 'محمد', 'm', { birth: { date: '1950' } }),
    P('pmaryam', 'مريم', 'f'),
    P('phasan', 'حسن', 'm', { birth: { date: '1980' } }),
    P('pzainab', 'زينب', 'f', { birth: { date: '1983' } }),
    P('plone', 'يوسف', 'm', { birth: { date: '1970' } }),
    P('porph1', 'سلمى', 'f', { deceased: true }),
    P('porph2', 'رقية', 'f', { deceased: true }),
    P('pahmad', 'أحمد', 'm', { surname: { ar: 'عالم' }, deceased: true }),
    P('pmuh2', 'محمد', 'm', { birth: { date: '1948' } }),
  ]) people[p.id] = p;
  const unions = {
    ugrand: { id: 'ugrand', partners: ['psalem', 'pamina'], children: ['pmuh'], status: 'married' },
    uparents: { id: 'uparents', partners: ['pmuh', 'pmaryam'], children: ['phasan', 'pzainab'], status: 'married' },
    uorph: { id: 'uorph', partners: [], children: ['porph1', 'porph2'] },
    uahmad: { id: 'uahmad', partners: ['pahmad'], children: ['pmuh2'] },
  };
  const d = normalizeData({ schema: 1, meta: { title: { ar: 'اختبار', en: 'Test' }, rootPersonId: 'psalem', revision: 1, updatedAt: NOW }, people, unions });
  const v = validateData(d);
  if (!v.ok) throw new Error(JSON.stringify(v.errors));
  return d;
}
const D = data();
const G = buildGraph(D);
const factories = () => { let n = 0; return { newRef: () => `new${++n}`, newUnionRef: () => `newu${++n}` }; };
const batch = (as, of, entries, opts = {}) => relativeBatchOps({ as, of, entries, opts, graph: G, ...factories() });
const apply = (ops) => {
  const res = applyProposal(D, { ...newProposal(), ops }, { mode: 'preview', now: NOW });
  assert.ok(res.ok, JSON.stringify(res.errors));
  return { res, g: buildGraph(res.data), id: (ref) => res.idMap[ref] };
};
const person = (ar, gender, extra = {}) => ({ name: { ar }, gender, privacy: 'year', ...extra });
const names = (list) => list.map((p) => p.name.ar).sort();

describe('several relatives in one save', () => {
  test('one person: the same single op the dialog always made', () => {
    assert.deepEqual(batch('child', 'phasan', [{ input: person('يوسف', 'm') }]).ops,
      [{ op: 'add-person', ref: 'new1', person: person('يوسف', 'm'), link: { as: 'child', of: 'phasan', with: null }, unionRef: 'newu2' }]);
    assert.deepEqual(batch('spouse', 'phasan', [{ input: person('سارة', 'f'), status: 'divorced' }]).ops,
      [{ op: 'add-person', ref: 'new1', person: person('سارة', 'f'), link: { as: 'spouse', of: 'phasan', status: 'divorced' }, unionRef: 'newu2' }]);
    assert.deepEqual(batch('parent', 'plone', [{ input: person('عمر', 'm') }], { scope: 'union' }).ops,
      [{ op: 'add-person', ref: 'new1', person: person('عمر', 'm'), link: { as: 'parent', of: 'plone', scope: 'union' }, unionRef: 'newu2' }]);
    assert.deepEqual(batch('sibling', 'phasan', [{ input: person('علي', 'm') }], { share: 'both' }).ops,
      [{ op: 'add-person', ref: 'new1', person: person('علي', 'm'), link: { as: 'sibling', of: 'phasan', share: 'both' }, unionRef: 'newu2' }]);
  });

  test('three brothers and sisters → three people in the same birth union, each op owned by its entry', () => {
    const r = batch('sibling', 'phasan', [{ input: person('علي', 'm') }, { input: person('فاطمة', 'f') }, { input: person('عمر', 'm') }], { share: 'both' });
    assert.deepEqual(r.errors, []);
    assert.deepEqual(r.owner, [0, 1, 2]);
    const { g } = apply(r.ops);
    assert.deepEqual(names(g.childrenOfUnion('uparents')), names([...['حسن', 'زينب', 'علي', 'فاطمة', 'عمر'].map((ar) => ({ name: { ar } }))]));
  });

  test('siblings of someone with no parents recorded: all grouped together; a linked one brings her own sisters', () => {
    // سلمى's sisters have no recorded parents either: يوسف joins them first, the new ones follow him there.
    const r = batch('sibling', 'plone', [{ input: person('علي', 'm') }, { link: 'porph1' }, { input: person('هدى', 'f') }], { share: 'both' });
    assert.deepEqual(r.errors, []);
    assert.deepEqual(r.ops[0], { op: 'move-person', id: 'plone', to: { union: 'uorph' } });
    assert.equal(r.owner[0], 1);
    const { g } = apply(r.ops);
    const B = g.birthUnion('plone');
    assert.equal(B.id, 'uorph');
    assert.deepEqual(names(g.childrenOfUnion(B.id)), ['رقية', 'سلمى', 'علي', 'هدى', 'يوسف']);
    // without new ones too (the single "Yes, link them" does the same)
    assert.deepEqual(batch('sibling', 'plone', [{ link: 'porph2' }], { share: 'both' }).ops, [{ op: 'move-person', id: 'plone', to: { union: 'uorph' } }]);
  });

  test('siblings of someone with no parents recorded: a person without any family joins the new record', () => {
    const r = batch('sibling', 'plone', [{ input: person('علي', 'm') }, { link: 'pmuh2' }], { share: 'both' });
    // pmuh2 has a father: never taken away from him — an error on that entry, nothing moves him
    assert.deepEqual(r.errors.map((e) => e.entry), [1]);
    assert.ok(!r.ops.some((o) => o.op === 'move-person' && o.id === 'pmuh2'));
    const r2 = batch('sibling', 'plone', [{ input: person('علي', 'm') }, { link: 'pahmad' }], { share: 'both' });
    assert.deepEqual(r2.errors, []);
    assert.deepEqual(r2.ops[1], { op: 'move-person', id: 'pahmad', to: { union: r2.ops[0].unionRef } });
    const { g } = apply(r2.ops);
    assert.deepEqual(names(g.childrenOfUnion(g.birthUnion('plone').id)), ['أحمد', 'علي', 'يوسف']);
  });

  test('siblings: someone with parents of his own is never moved away from them (no REPARENT)', () => {
    const r = batch('sibling', 'plone', [{ input: person('علي', 'm') }, { link: 'phasan' }], { share: 'both' });
    assert.deepEqual(r.errors.map((e) => e.entry), [1]);
    assert.deepEqual(r.ops.map((o) => o.op), ['add-person']);
  });

  test('half-siblings through the father: the other parent is used for every one of them', () => {
    const r = batch('sibling', 'phasan', [{ input: person('علي', 'm') }, { input: person('هدى', 'f') }], { share: 'father' });
    const { g, id } = apply(r.ops);
    const u = g.birthUnion(id('new1'));
    assert.equal(u.id, g.birthUnion(id('new3')).id);
    assert.deepEqual(u.partners, ['pmuh']);
  });

  test('several children with a new mother: one mother record for all of them', () => {
    const r = batch('child', 'plone', [{ input: person('خالد', 'm') }, { input: person('نورة', 'f') }],
      { other: 'new', kind: 'bio', otherInput: { name: { ar: 'هند' }, gender: 'f', privacy: 'year' } });
    assert.equal(r.ops.filter((o) => o.person?.name?.ar === 'هند').length, 1);
    assert.equal(r.owner[0], -1);
    const { g } = apply(r.ops);
    const kids = g.children('plone');
    assert.deepEqual(names(kids), ['خالد', 'نورة']);
    assert.equal(new Set(kids.map((k) => g.birthUnion(k.id).id)).size, 1);
    assert.equal(g.mother(kids[0].id).name.ar, 'هند');
  });

  test('several foster children: kafala ties, no parentage', () => {
    const r = batch('child', 'pmuh', [{ input: person('سعيد', 'm') }, { input: person('ريم', 'f') }], { other: 's:pmaryam', kind: 'foster' });
    assert.deepEqual(r.ops.filter((o) => o.op === 'add-tie').map((o) => o.person), ['pmuh', 'pmaryam', 'pmuh', 'pmaryam']);
    const { g, id } = apply(r.ops);
    assert.equal(g.birthUnion(id('new1')), null);
  });

  test('two wives, each with her own father, grandfather and family name (the male line, as records of their own)', () => {
    const r = batch('spouse', 'phasan', [
      { input: person('فاطمة', 'f', { birth: { date: '1985' } }), lineage: { father: { ar: 'عبدالله' }, grandfather: { ar: 'سعد' }, family: { ar: 'الحربي' } }, status: 'married' },
      { input: person('سارة', 'f'), lineage: { father: { ar: 'خالد' }, family: { ar: 'القحطاني' } }, status: 'divorced' },
    ]);
    assert.deepEqual(r.errors, []);
    assert.deepEqual(r.owner, [0, 0, 0, 1, 1]);
    const { g, id } = apply(r.ops);
    const w1 = g.person(id('new1'));
    const f1 = g.father(w1.id);
    const gf1 = g.father(f1.id);
    assert.deepEqual([w1.surname.ar, f1.name.ar, f1.surname.ar, f1.gender, gf1.name.ar, gf1.surname.ar, gf1.gender], ['الحربي', 'عبدالله', 'الحربي', 'm', 'سعد', 'الحربي', 'm']);
    assert.equal(w1.birth.date, '1985');
    assert.ok(!f1.birth?.date && !gf1.birth?.date, 'the birth date is the wife\'s only');
    const w2 = g.person(id(r.ops[3].ref));
    assert.equal(g.father(w2.id).name.ar, 'خالد');
    assert.equal(g.father(g.father(w2.id).id), null);
    const statuses = g.spouses('phasan').map((s) => [s.person.name.ar, s.union.status]).sort();
    assert.deepEqual(statuses, [['سارة', 'divorced'], ['فاطمة', 'married']]);
  });

  test('a wife whose father is already in the tree: placed under him, nothing else created', () => {
    const r = batch('spouse', 'phasan', [{ input: person('ليلى', 'f'), lineage: { fatherId: 'pmuh2', family: { ar: 'عالم' } } }]);
    assert.equal(r.ops.length, 2);
    const { g, id } = apply(r.ops);
    assert.equal(g.father(id('new1')).id, 'pmuh2');
  });

  test('a grandfather without a father: an error on that entry, no ops for it', () => {
    const r = batch('spouse', 'phasan', [{ input: person('هدى', 'f') }, { input: person('منى', 'f'), lineage: { grandfather: { ar: 'سعد' } } }]);
    assert.deepEqual(r.errors.map((e) => e.entry), [1]);
    assert.equal(r.ops.length, 1);
  });

  test('father and mother at once (none recorded); the father brings his own father', () => {
    const r = batch('parent', 'plone', [
      { input: person('عمر', 'm'), lineage: { father: { ar: 'عبدالعزيز' }, family: { ar: 'الشمري' } } },
      { input: person('حصة', 'f') },
    ], { scope: 'union' });
    assert.deepEqual(r.errors, []);
    const { g } = apply(r.ops);
    assert.equal(g.father('plone').name.ar, 'عمر');
    assert.equal(g.mother('plone').name.ar, 'حصة');
    assert.equal(g.father(g.father('plone').id).name.ar, 'عبدالعزيز');
    assert.equal(g.father('plone').surname.ar, 'الشمري');
  });

  test('parents of a group of sisters: "all of them" gives both parents to every sister; "only" moves one', () => {
    const both = apply(batch('parent', 'porph1', [{ input: person('عمر', 'm') }, { input: person('حصة', 'f') }], { scope: 'union' }).ops).g;
    for (const id of ['porph1', 'porph2']) assert.deepEqual([both.father(id)?.name.ar, both.mother(id)?.name.ar], ['عمر', 'حصة']);
    const only = apply(batch('parent', 'porph1', [{ input: person('عمر', 'm') }, { input: person('حصة', 'f') }], { scope: 'only' }).ops).g;
    assert.deepEqual([only.father('porph1')?.name.ar, only.mother('porph1')?.name.ar], ['عمر', 'حصة']);
    assert.equal(only.father('porph2'), null);
  });

  test('parents: one already in the tree and one new, in either order', () => {
    for (const entries of [[{ link: 'pmuh2' }, { input: person('حصة', 'f') }], [{ input: person('حصة', 'f') }, { link: 'pmuh2' }]]) {
      const { g } = apply(batch('parent', 'plone', entries, { scope: 'union' }).ops);
      assert.equal(g.father('plone').id, 'pmuh2');
      assert.equal(g.mother('plone').name.ar, 'حصة');
    }
  });

  test('parents: both already in the tree', () => {
    const r = batch('parent', 'porph1', [{ link: 'pmuh2' }, { link: 'pmaryam' }], { scope: 'union' });
    const { g } = apply(r.ops);
    for (const id of ['porph1', 'porph2']) assert.deepEqual([g.father(id).id, g.mother(id).id], ['pmuh2', 'pmaryam']);
    const same = batch('parent', 'porph1', [{ link: 'pmuh2' }, { link: 'pmuh' }], { scope: 'union' });
    assert.equal(same.errors.length, 1);
  });
});

describe('«هل الأب أحد هؤلاء؟» — the typed father matched with people in the tree', () => {
  test('a father\'s given name alone offers nobody (far too many namesakes); with more, any spelling, men only', () => {
    assert.deepEqual(fatherMatches(G, { father: { ar: 'محمد' } }), []);
    assert.deepEqual(fatherMatches(G, { father: { en: 'Mohamed' }, grandfather: { en: 'Salem' } }).map((p) => p.id), ['pmuh']);
    assert.deepEqual(fatherMatches(G, { father: { ar: 'زينب' }, family: { ar: 'الريس' } }), []);
  });

  test('a part the tree does not know neither rules a man out nor counts as a match', () => {
    // pmuh2's family name is known (عالم, from his father); a typed grandfather is checked against his father
    assert.deepEqual(fatherMatches(G, { father: { ar: 'محمد' }, grandfather: { ar: 'أحمد' }, family: { ar: 'عالم' } }).map((p) => p.id), ['pmuh2']);
    // أحمد has no recorded father and his own family name عالم: only the family name confirms him
    assert.deepEqual(fatherMatches(G, { father: { ar: 'أحمد' }, grandfather: { ar: 'خالد' } }), []);
    assert.deepEqual(fatherMatches(G, { father: { ar: 'أحمد' }, grandfather: { ar: 'خالد' }, family: { ar: 'عالم' } }).map((p) => p.id), ['pahmad']);
  });

  test('the grandfather narrows it down; a different recorded grandfather rules a man out', () => {
    assert.deepEqual(fatherMatches(G, { father: { ar: 'محمد' }, grandfather: { ar: 'أحمد' } }).map((p) => p.id), ['pmuh2']);
    assert.deepEqual(fatherMatches(G, { father: { ar: 'محمد' }, grandfather: { ar: 'سالم' } }).map((p) => p.id), ['pmuh']);
    assert.deepEqual(fatherMatches(G, { father: { ar: 'محمد' }, grandfather: { ar: 'خالد' } }), []);
  });

  test('the family name (inherited along the father\'s line) narrows it down too', () => {
    assert.deepEqual(fatherMatches(G, { father: { ar: 'محمد' }, family: { ar: 'الريس' } }).map((p) => p.id), ['pmuh']);
    assert.deepEqual(fatherMatches(G, { father: { ar: 'محمد' }, family: { en: 'Alam' } }).map((p) => p.id), ['pmuh2']);
  });

  test('excluded people are never offered; a name of one letter offers nobody', () => {
    assert.deepEqual(fatherMatches(G, { father: { ar: 'محمد' }, family: { ar: 'الريس' } }, { exclude: new Set(['pmuh']) }), []);
    assert.deepEqual(fatherMatches(G, { father: { ar: 'م' }, family: { ar: 'الريس' } }), []);
  });
});
