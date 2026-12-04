// js/core/milk.js — the ops of one save of the «الرضاع» dialog (one store.addOps call: one commit in owner mode),
// its questions (who may be her milk child / the woman who nursed, her husbands), the recorded bonds and their
// removal; and dialogs.js relativeBatchOps with kind "milk" (the add-child path routes to the same ops).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { normalizeData, validateData } from '../js/core/schema.js';
import { buildGraph } from '../js/core/graph.js';
import { applyProposal, newProposal } from '../js/core/ops.js';
import { findRelationship, relationLabel } from '../js/core/kinship.js';
import {
  husbandsOf, wivesOf, canBeMilkChild, canBeMilkMother, milkTieOps, milkRows, milkRemovalOps, milkSiblingsAfter,
} from '../js/core/milk.js';
import { relativeBatchOps } from '../js/forms/dialogs.js';

const NOW = '2026-11-29T00:00:00Z';
const P = (id, ar, gender, extra = {}) => ({ id, name: { ar }, gender, privacy: 'year', ...extra });

/**
 *   سالم (psalem) ═ آمنة (pamna)                → حسن (phasn), هند (phind)
 *   حسن ═ مريم (pmrym)                          → زينب (pzanb)          (آمنة's grandchild)
 *   عمر (pomar) ═ مريم, divorced               → (none)                (مريم married twice)
 *   يوسف (pysuf) ═ سارة (psara) ; يوسف ═ ليلى (playl) → فهد (pfahd, by ليلى)
 *   كريم (pkrim): another family, no parents recorded
 */
function data() {
  const people = {};
  for (const p of [
    P('psalem', 'سالم', 'm'), P('pamna', 'آمنة', 'f'), P('phasn', 'حسن', 'm'), P('phind', 'هند', 'f'),
    P('pmrym', 'مريم', 'f'), P('pzanb', 'زينب', 'f'), P('pomar', 'عمر', 'm'),
    P('pysuf', 'يوسف', 'm'), P('psara', 'سارة', 'f'), P('playl', 'ليلى', 'f'), P('pfahd', 'فهد', 'm'),
    P('pkrim', 'كريم', 'm'),
  ]) people[p.id] = p;
  const unions = {
    usal: { id: 'usal', partners: ['psalem', 'pamna'], children: ['phasn', 'phind'], status: 'married' },
    uhas: { id: 'uhas', partners: ['phasn', 'pmrym'], children: ['pzanb'], status: 'married' },
    uomr: { id: 'uomr', partners: ['pomar', 'pmrym'], status: 'divorced' },
    uys1: { id: 'uys1', partners: ['pysuf', 'psara'], status: 'married' },
    uys2: { id: 'uys2', partners: ['pysuf', 'playl'], children: ['pfahd'], status: 'married' },
  };
  const d = normalizeData({ schema: 1, meta: { rootPersonId: 'psalem', revision: 1, updatedAt: NOW }, people, unions });
  const v = validateData(d);
  if (!v.ok) throw new Error(JSON.stringify(v.errors));
  return d;
}
const D = data();
const G = buildGraph(D);
const refs = () => { let n = 0; return () => `new${++n}`; };
const apply = (ops, base = D) => {
  const res = applyProposal(base, { ...newProposal(), ops }, { mode: 'preview', now: NOW });
  assert.ok(res.ok, JSON.stringify(res.errors));
  return { res, g: buildGraph(res.data), id: (ref) => res.idMap[ref] || ref };
};
const ids = (list) => list.map((p) => p.id);

describe('the questions of the dialog', () => {
  test('her husbands (an earlier marriage marked), his wives', () => {
    assert.deepEqual(husbandsOf(G, 'pmrym').map((x) => [x.person.id, x.former]), [['phasn', false], ['pomar', true]]);
    assert.deepEqual(wivesOf(G, 'pysuf').map((x) => x.person.id), ['psara', 'playl']);
    assert.deepEqual(husbandsOf(G, 'pkrim'), []);
  });

  test('who may be her milk child: not herself, her own child or her ancestor — her grandchild may', () => {
    assert.equal(canBeMilkChild(G, 'pamna', 'pzanb'), true); // grandchild
    assert.equal(canBeMilkChild(G, 'pamna', 'pkrim'), true); // another family
    assert.equal(canBeMilkChild(G, 'pamna', 'phasn'), false); // her own son
    assert.equal(canBeMilkChild(G, 'pmrym', 'pmrym'), false);
    assert.equal(canBeMilkChild(G, 'pzanb', 'pamna'), false); // her grandmother
    const { g } = apply([{ op: 'add-tie', id: 'pkrim', type: 'milk-child-of', person: 'pamna' }]);
    assert.equal(canBeMilkChild(g, 'pamna', 'pkrim'), false, 'already her milk child');
  });

  test('who may be the woman who nursed: a woman, not his mother, not his descendant', () => {
    assert.equal(canBeMilkMother(G, 'pzanb', 'psara'), true);
    assert.equal(canBeMilkMother(G, 'pzanb', 'pamna'), true); // grandmother
    assert.equal(canBeMilkMother(G, 'pzanb', 'pmrym'), false); // her mother
    assert.equal(canBeMilkMother(G, 'pzanb', 'pkrim'), false); // a man
    assert.equal(canBeMilkMother(G, 'pamna', 'phind'), false); // her daughter
  });
});

describe('milkTieOps: one save', () => {
  test('two children already in the tree, a per-child milk father among her husbands, the note on her tie', () => {
    const note = { ar: 'أرضعتهما في سنتهما الأولى', en: '' };
    const r = milkTieOps({ mother: { id: 'pmrym' }, children: [{ id: 'pkrim', father: 'phasn' }, { id: 'pfahd', father: 'pomar' }], note, graph: G, newRef: refs() });
    assert.deepEqual(r.ops, [
      { op: 'add-tie', id: 'pkrim', type: 'milk-child-of', person: 'pmrym', note },
      { op: 'add-tie', id: 'pkrim', type: 'milk-child-of', person: 'phasn' },
      { op: 'add-tie', id: 'pfahd', type: 'milk-child-of', person: 'pmrym', note },
      { op: 'add-tie', id: 'pfahd', type: 'milk-child-of', person: 'pomar' },
    ]);
    const { g, res } = apply(r.ops);
    assert.deepEqual(res.warnings.filter((w) => w.code.startsWith('MILK_')), []);
    assert.equal(relationLabel(findRelationship(g, 'pkrim', 'pzanb'), g, 'ar'), 'أختك من الرضاع');
    assert.equal(relationLabel(findRelationship(g, 'pfahd', 'pomar'), g, 'ar'), 'أبوك من الرضاع');
    // never parentage
    assert.equal(g.parents('pkrim').length, 0);
    assert.deepEqual(ids(g.parents('pfahd')), ['pysuf', 'playl']);
  });

  test('a new child (a record of its own, no parents) and «غير مذكور» (no milk father)', () => {
    const r = milkTieOps({ mother: { id: 'pmrym' }, children: [{ input: { name: { ar: 'سلمان' }, gender: 'm' }, father: null }], newRef: refs() });
    assert.deepEqual(r.ops, [
      { op: 'add-person', ref: 'new1', person: { privacy: 'year', name: { ar: 'سلمان' }, gender: 'm' } },
      { op: 'add-tie', id: 'new1', type: 'milk-child-of', person: 'pmrym' },
    ]);
    const { g, id } = apply(r.ops);
    assert.equal(g.birthUnion(id('new1')), null);
    assert.deepEqual(ids(g.milkChildren('pmrym')), [id('new1')]);
  });

  test('a woman from outside the tree (gender f; her name may be withheld) who nursed someone in it', () => {
    const r = milkTieOps({ mother: { input: { nameStatus: 'withheld', nickname: { ar: 'أم خالد' } } }, children: [{ id: 'pzanb' }], newRef: refs() });
    assert.equal(r.ops[0].op, 'add-person');
    assert.equal(r.ops[0].person.gender, 'f');
    assert.deepEqual(r.ops[1], { op: 'add-tie', id: 'pzanb', type: 'milk-child-of', person: 'new1' });
    const { g, id } = apply(r.ops);
    assert.deepEqual(ids(g.milkParents('pzanb').mothers), [id('new1')]);
  });

  test('his other wife nursed his son: the father is not tied again as milk father', () => {
    const r = milkTieOps({ mother: { id: 'psara' }, children: [{ id: 'pfahd', father: 'pysuf' }], graph: G, newRef: refs() });
    assert.deepEqual(r.ops, [{ op: 'add-tie', id: 'pfahd', type: 'milk-child-of', person: 'psara' }]);
    const { g } = apply(r.ops);
    assert.equal(relationLabel(findRelationship(g, 'pfahd', 'psara'), g, 'ar'), 'أمك من الرضاع');
  });

  test('a new child from another family keeps his lineage: the «+» father and grandfather, the family name on all three', () => {
    let n = 0;
    const r = milkTieOps({
      mother: { id: 'pmrym' },
      children: [{ input: { name: { ar: 'خالد' }, gender: 'm' }, lineage: { father: { ar: 'عبدالله' }, grandfather: { ar: 'صالح' }, family: { ar: 'العقيل' } }, father: 'phasn' }],
      graph: G, newRef: () => `new${++n}`, newUnionRef: () => `newu${++n}`,
    });
    assert.deepEqual(r.errors, []);
    assert.deepEqual(r.ops.map((o) => [o.op, o.ref || o.id, o.person?.name?.ar || o.person]), [
      ['add-person', 'new1', 'خالد'], ['add-person', 'new2', 'عبدالله'], ['add-person', 'new4', 'صالح'],
      ['add-tie', 'new1', 'pmrym'], ['add-tie', 'new1', 'phasn'],
    ]);
    assert.deepEqual(r.ops[0].person.surname, { ar: 'العقيل' });
    const { g, id } = apply(r.ops);
    const k = id('new1');
    assert.equal(g.father(k).name.ar, 'عبدالله');
    assert.equal(g.father(g.father(k).id).name.ar, 'صالح');
    assert.equal(g.father(k).surname.ar, 'العقيل');
    assert.deepEqual(ids(g.milkParents(k).mothers), ['pmrym']);
    assert.equal(relationLabel(findRelationship(g, k, 'pzanb'), g, 'ar'), 'أختك من الرضاع');
    // a grandfather without a father: an error, never a half lineage
    const gap = milkTieOps({ mother: { id: 'pmrym' }, children: [{ input: { name: { ar: 'خالد' }, gender: 'm' }, lineage: { grandfather: { ar: 'صالح' } } }], newRef: refs() });
    assert.deepEqual(gap.errors, [{ child: 0, code: 'LINEAGE_GAP' }]);
  });

  test('a new woman who nursed, with her «+» lineage; a new child whose «+» father is the chosen milk father gets no second tie', () => {
    let n = 0;
    const r = milkTieOps({
      mother: { input: { name: { ar: 'حليمة' } }, lineage: { father: { ar: 'سعد' }, family: { ar: 'الدوسري' } } },
      children: [{ id: 'pzanb' }], graph: G, newRef: () => `new${++n}`, newUnionRef: () => `newu${++n}`,
    });
    assert.deepEqual(r.ops.map((o) => [o.op, o.person?.name?.ar || o.person]), [['add-person', 'حليمة'], ['add-person', 'سعد'], ['add-tie', 'new1']]);
    assert.deepEqual(r.ops[0].person.surname, { ar: 'الدوسري' });
    const { g, id } = apply(r.ops);
    assert.equal(g.father(id('new1')).name.ar, 'سعد');
    // his other wife ليلى nursed a new son of يوسف (placed under him by the «+»): no milk tie to his own father
    const own = milkTieOps({
      mother: { id: 'playl' }, children: [{ input: { name: { ar: 'ماجد' }, gender: 'm' }, lineage: { fatherId: 'pysuf', motherId: 'psara' }, father: 'pysuf' }],
      graph: G, newRef: refs(), newUnionRef: () => 'newu9',
    });
    assert.deepEqual(own.ops.map((o) => [o.op, o.person?.name?.ar || o.person || o.to?.of]), [['add-person', 'ماجد'], ['move-person', 'pysuf'], ['add-tie', 'playl']]);
    assert.deepEqual(ids(milkSiblingsAfter(G, { mother: 'playl', father: 'pysuf', child: { lineage: { fatherId: 'pysuf' } } })), ['pfahd']);
  });
});

describe('a milk tie to the child\'s own father adds nothing, whichever save came first', () => {
  // ليلى (يوسف's second wife) nursed زينب; later the owner places زينب under يوسف and سارة (Link existing → son)
  const { g } = apply([
    { op: 'add-tie', id: 'pkrim', type: 'milk-child-of', person: 'playl' },
    { op: 'add-tie', id: 'pkrim', type: 'milk-child-of', person: 'pysuf' }, // written while يوسف was not his father yet
    { op: 'move-person', id: 'pkrim', to: { of: 'pysuf', with: 'psara' }, unionRef: 'newu1' },
  ]);
  test('he is the father only: no «الأب من الرضاع», his blood children are no milk siblings', () => {
    assert.deepEqual(ids(g.parents('pkrim')), ['pysuf', 'psara']);
    assert.deepEqual(g.milkParents('pkrim').fathers, []);
    assert.deepEqual(ids(g.milkParents('pkrim').mothers), ['playl']);
    assert.ok(!g.milkChildren('pysuf').some((p) => p.id === 'pkrim'));
    assert.deepEqual(milkRows(g, 'pkrim').map((r) => [r.mother?.id, r.father?.id || null]), [['playl', null]]);
    assert.deepEqual(milkRows(g, 'pysuf'), []);
    const rel = findRelationship(g, 'pkrim', 'pysuf');
    assert.equal(relationLabel(rel, g, 'ar'), 'والدك');
    assert.equal(rel.alsoMilk, undefined);
    // فهد: his half-brother through يوسف, and his milk brother through ليلى
    assert.deepEqual(ids(g.milkSiblings('pkrim')), ['pfahd']);
  });
  test('removing the bond takes the tie to her husband (his father) with hers', () => {
    const ops = milkRemovalOps(g, milkRows(g, 'pkrim')[0], 'entered-by-mistake');
    assert.deepEqual(ops.map((o) => o.person), ['playl', 'pysuf']);
  });
  test('the "after saving" line agrees: his own father\'s children are not counted through him', () => {
    // سارة nurses فهد (يوسف's son by ليلى); her only husband يوسف is his own father
    assert.deepEqual(ids(milkSiblingsAfter(G, { mother: 'psara', father: 'pysuf', child: 'pfahd' })), []);
    const r = milkTieOps({ mother: { id: 'psara' }, children: [{ id: 'pfahd', father: 'pysuf' }], graph: G, newRef: refs() });
    const { g: g2 } = apply(r.ops);
    assert.deepEqual(ids(g2.milkSiblings('pfahd')), []);
  });
});

describe('recorded bonds and their removal', () => {
  const { res, g } = apply([
    { op: 'add-tie', id: 'pkrim', type: 'milk-child-of', person: 'pmrym' },
    { op: 'add-tie', id: 'pkrim', type: 'milk-child-of', person: 'phasn' },
    { op: 'add-tie', id: 'pfahd', type: 'milk-child-of', person: 'pamna' },
    { op: 'add-tie', id: 'pzanb', type: 'milk-child-of', person: 'pysuf' }, // a milk father alone (unpaired)
  ]);
  const row = (r) => [r.child.id, r.mother?.id || null, r.father?.id || null];

  test('milkRows: as the nursling, as the woman who nursed, as the milk father', () => {
    assert.deepEqual(milkRows(g, 'pkrim').map(row), [['pkrim', 'pmrym', 'phasn']]);
    assert.deepEqual(milkRows(g, 'pmrym').map(row), [['pkrim', 'pmrym', 'phasn']]);
    assert.deepEqual(milkRows(g, 'phasn').map(row), [['pkrim', 'pmrym', 'phasn']]);
    assert.deepEqual(milkRows(g, 'pamna').map(row), [['pfahd', 'pamna', null]]);
    assert.deepEqual(milkRows(g, 'pzanb').map(row), [['pzanb', null, 'pysuf']]);
    assert.deepEqual(milkRows(g, 'pysuf').map(row), [['pzanb', null, 'pysuf']]);
    assert.deepEqual(milkRows(g, 'psara'), []);
  });

  test('milkRemovalOps: the pair together, with the reason; the milk father stays when paired with another woman who nursed', () => {
    const ops = milkRemovalOps(g, milkRows(g, 'pkrim')[0], 'entered-by-mistake');
    assert.deepEqual(ops, [
      { op: 'remove-tie', id: 'pkrim', type: 'milk-child-of', person: 'pmrym', reasonCode: 'entered-by-mistake' },
      { op: 'remove-tie', id: 'pkrim', type: 'milk-child-of', person: 'phasn', reasonCode: 'entered-by-mistake' },
    ]);
    const done = applyProposal(res.data, { ...newProposal(), ops }, { mode: 'final', now: NOW, allowDestructive: true });
    assert.ok(done.ok, JSON.stringify(done.errors));
    assert.deepEqual(done.data.people.pkrim.ties, []);
    // a second woman who nursed كريم, an earlier wife of حسن: removing مريم's bond keeps him (he is سارة's husband too)
    const { g: g3 } = apply([
      { op: 'add-tie', id: 'pkrim', type: 'milk-child-of', person: 'psara' },
      { op: 'link-spouse', a: 'phasn', b: 'psara', status: 'divorced', unionRef: 'newu1' },
    ], res.data);
    const rows = milkRows(g3, 'pkrim');
    assert.deepEqual(rows.map(row), [['pkrim', 'pmrym', 'phasn'], ['pkrim', 'psara', 'phasn']]);
    assert.deepEqual(milkRemovalOps(g3, rows[0], 'other').map((o) => o.person), ['pmrym']);
    // an unpaired milk father alone
    assert.deepEqual(milkRemovalOps(g, milkRows(g, 'pzanb')[0], 'other').map((o) => o.person), ['pysuf']);
  });

  test('milkSiblingsAfter: her children by any husband, his children by any wife, their other nurslings', () => {
    assert.deepEqual(ids(milkSiblingsAfter(G, { mother: 'pmrym', father: 'phasn', child: 'pkrim' })), ['pzanb']);
    assert.deepEqual(ids(milkSiblingsAfter(g, { mother: 'psara', father: 'pysuf', child: 'pkrim' })), ['pfahd', 'pzanb']);
    assert.deepEqual(ids(milkSiblingsAfter(g, { mother: 'pmrym', child: 'pfahd' })), ['pzanb', 'pkrim']);
  });
});

describe('relativeBatchOps kind "milk" (the add-child path) builds the same ties', () => {
  const batch = (of, entries, opts) => {
    let n = 0;
    return relativeBatchOps({ as: 'child', of, entries, opts, graph: G, newRef: () => `new${++n}`, newUnionRef: () => `newu${++n}` });
  };
  test('on a woman\'s page: her tie first, her husband as milk father; a linked child is never moved', () => {
    const r = batch('pmrym', [{ input: { name: { ar: 'رنا' }, gender: 'f' } }, { link: 'pkrim' }], { other: 's:phasn', kind: 'milk' });
    assert.deepEqual(r.errors, []);
    assert.deepEqual(r.ops.map((o) => [o.op, o.id || o.ref, o.person?.name?.ar || o.person]), [
      ['add-person', 'new1', 'رنا'], ['add-tie', 'new1', 'pmrym'], ['add-tie', 'new1', 'phasn'],
      ['add-tie', 'pkrim', 'pmrym'], ['add-tie', 'pkrim', 'phasn'],
    ]);
    assert.ok(!r.ops.some((o) => o.op === 'move-person'));
    assert.deepEqual(r.owner, [0, 0, 0, 1, 1]);
    apply(r.ops);
  });
  test('on a man\'s page: the wife who nursed is the milk mother, he is the milk father; no wife chosen → an error', () => {
    const r = batch('pysuf', [{ link: 'pkrim' }], { other: 's:psara', kind: 'milk' });
    assert.deepEqual(r.ops.map((o) => o.person), ['psara', 'pysuf']);
    const bad = batch('pysuf', [{ link: 'pkrim' }], { other: 'unknown', kind: 'milk' });
    assert.equal(bad.ops.length, 0);
    assert.equal(bad.errors.length, 1);
  });
});

describe('the real data: خالد العقيل, milk son of علي عصام عالم and ريما عدنان الفواز', () => {
  const real = buildGraph(normalizeData(JSON.parse(readFileSync(fileURLToPath(new URL('./fixtures/family.json', import.meta.url)), 'utf8'))));
  test('his bond with the pair; her children and her other milk children are his milk brothers and sisters', () => {
    // (data-driven: the keeper may record more nursings by ريما — e.g. ركان — and more children)
    const rows = milkRows(real, 'psy6unmh');
    const row = rows.find((r) => r.child.id === 'pwz3ejta');
    assert.ok(row, 'خالد is among ريما\'s milk children');
    assert.equal(row.child.name.ar, 'خالد');
    assert.equal(row.father?.id, 'pgrp61y2');
    assert.deepEqual(milkRemovalOps(real, row, 'other').map((o) => o.person), ['psy6unmh', 'pgrp61y2']);
    const expected = [...(real.children('psy6unmh') || []), ...rows.filter((r) => r !== row).map((r) => r.child)].map((p) => p.name.ar);
    assert.ok(['ألين', 'الريان', 'جمان', 'دان'].every((n) => expected.includes(n)));
    assert.deepEqual(milkSiblingsAfter(real, { mother: 'psy6unmh', father: 'pgrp61y2', child: row.child.id }).map((p) => p.name.ar).sort(), expected.sort());
    assert.deepEqual(husbandsOf(real, 'psy6unmh').map((x) => x.person.id), ['pgrp61y2']);
  });
});
