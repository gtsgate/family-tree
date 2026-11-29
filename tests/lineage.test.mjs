// js/core/lineage.js: father / grandfather / family name typed with a new person become their own records.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { lineageOps, lineageIsEmpty } from '../js/core/lineage.js';
import { normalizeData } from '../js/core/schema.js';
import { applyProposal, newProposal } from '../js/core/ops.js';
import { buildGraph } from '../js/core/graph.js';

const real = normalizeData(JSON.parse(readFileSync(fileURLToPath(new URL('../data/family.json', import.meta.url)), 'utf8')));
const factories = () => { let n = 0; return { newRef: () => `new${++n + 100}`, newUnionRef: () => `newu${++n + 100}` }; };
const apply = (ops) => applyProposal(real, { ...newProposal(), ops }, { mode: 'preview', now: '2026-11-29T00:00:00Z' });

describe('lineage typed with a new person', () => {
  test('nothing typed → no ops, no surname', () => {
    assert.ok(lineageIsEmpty(undefined) && lineageIsEmpty({ father: { ar: ' ' } }));
    const r = lineageOps({ ref: 'new1', lineage: { father: { ar: '' } }, ...factories() });
    assert.deepEqual([r.ok, r.ops, r.surname], [true, [], null]);
  });

  test('father + grandfather + family: two male ancestors with the family name; the person keeps her own details', () => {
    const someone = Object.keys(real.people).find((id) => real.people[id].gender === 'm' && !real.people[id].deceased);
    const r = lineageOps({ ref: 'new1', lineage: { father: { ar: 'محمد' }, grandfather: { ar: 'أحمد' }, family: { ar: 'الريس' } }, ...factories() });
    assert.equal(r.ok, true);
    assert.deepEqual(r.surname, { ar: 'الريس' });
    assert.equal(r.ops.length, 2);
    const wife = { op: 'add-person', ref: 'new1', person: { name: { ar: 'فاطمة' }, gender: 'f', surname: r.surname, birth: { date: '1980' } }, link: { as: 'spouse', of: someone }, unionRef: 'newu1' };
    const res = apply([wife, ...r.ops]);
    assert.ok(res.ok, JSON.stringify(res.errors));
    const g = buildGraph(res.data);
    const id = res.idMap.new1;
    const father = g.father(id);
    const grand = g.father(father.id);
    assert.equal(father.name.ar, 'محمد');
    assert.equal(grand.name.ar, 'أحمد');
    for (const p of [g.person(id), father, grand]) assert.equal(p.surname.ar, 'الريس');
    assert.equal(father.gender, 'm');
    assert.equal(grand.gender, 'm');
    assert.ok(!father.birth?.date && !grand.birth?.date, 'the birth date is the person\'s only');
    assert.equal(g.person(id).birth.date, '1980');
  });

  test('family name alone: only the surname', () => {
    const r = lineageOps({ ref: 'new1', lineage: { family: { ar: 'عيد', en: 'Eid' } }, ...factories() });
    assert.deepEqual([r.ops.length, r.surname], [0, { ar: 'عيد', en: 'Eid' }]);
  });

  test('a grandfather without a father is refused', () => {
    const r = lineageOps({ ref: 'new1', lineage: { grandfather: { ar: 'أحمد' } }, ...factories() });
    assert.deepEqual([r.ok, r.errors.map((e) => e.code)], [false, ['LINEAGE_GAP']]);
  });

  test('an existing father: the new person is placed under him, nothing else is created', () => {
    const fatherId = Object.keys(real.people).find((id) => real.people[id].gender === 'm');
    const someone = Object.keys(real.people).find((id) => id !== fatherId && real.people[id].gender === 'm');
    const r = lineageOps({ ref: 'new1', lineage: { fatherId, grandfather: { ar: 'ignored' }, family: { ar: 'عالم' } }, ...factories() });
    assert.equal(r.ops.length, 1);
    assert.equal(r.ops[0].op, 'move-person');
    const res = apply([{ op: 'add-person', ref: 'new1', person: { name: { ar: 'سارة' }, gender: 'f', surname: r.surname }, link: { as: 'spouse', of: someone }, unionRef: 'newu1' }, ...r.ops]);
    assert.ok(res.ok, JSON.stringify(res.errors));
    assert.equal(buildGraph(res.data).father(res.idMap.new1).id, fatherId);
  });
});
