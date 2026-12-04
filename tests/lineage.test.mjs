// js/core/lineage.js: father / grandfather / family name typed with a new person become their own records.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { lineageOps, lineageIsEmpty, surnameTrim, surnameTrimOp, fatherChain, namePreview, trimSummary, trimmedSurname } from '../js/core/lineage.js';
import { lineageName } from '../js/core/names.js';
import { normalizeData } from '../js/core/schema.js';
import { applyProposal, newProposal } from '../js/core/ops.js';
import { buildGraph } from '../js/core/graph.js';

const real = normalizeData(JSON.parse(readFileSync(fileURLToPath(new URL('./fixtures/family.json', import.meta.url)), 'utf8')));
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

describe('an existing father with the mother chosen among his wives', () => {
  // علي عصام عالم (pgrp61y2) and ريما عدنان الفواز (psy6unmh): their children دان، ألين، الريان، جمان
  const someone = Object.keys(real.people).find((id) => real.people[id].gender === 'm' && id !== 'pgrp61y2' && !real.people[id].deceased);
  const wife = (r) => [{ op: 'add-person', ref: 'new1', person: { name: { ar: 'سارة' }, gender: 'f' }, link: { as: 'spouse', of: someone }, unionRef: 'newu1' }, ...r.ops];

  test('with motherId: the person joins that couple\'s own children (no "father + unknown mother" group)', () => {
    const r = lineageOps({ ref: 'new1', lineage: { fatherId: 'pgrp61y2', motherId: 'psy6unmh' }, ...factories() });
    assert.deepEqual(r.ops.map((o) => [o.op, o.to]), [['move-person', { of: 'pgrp61y2', with: 'psy6unmh' }]]);
    const res = apply(wife(r));
    assert.ok(res.ok, JSON.stringify(res.errors));
    const g = buildGraph(res.data);
    const id = res.idMap.new1;
    assert.equal(g.father(id).id, 'pgrp61y2');
    assert.equal(g.mother(id).id, 'psy6unmh');
    const before = buildGraph(real);
    assert.equal(g.birthUnion(id).id, before.birthUnion(before.children('pgrp61y2')[0].id).id, 'not in the couple\'s union');
  });

  test('without motherId ("another / not listed"): father + mother not recorded, as before', () => {
    const r = lineageOps({ ref: 'new1', lineage: { fatherId: 'pgrp61y2', motherId: '' }, ...factories() });
    assert.deepEqual(r.ops[0].to, { of: 'pgrp61y2', with: null });
    const res = apply(wife(r));
    assert.ok(res.ok, JSON.stringify(res.errors));
    const g = buildGraph(res.data);
    assert.equal(g.father(res.idMap.new1).id, 'pgrp61y2');
    assert.equal(g.mother(res.idMap.new1), null);
  });
});

describe('a father added for someone whose family-name field holds the rest of the full name', () => {
  const T = (sur, names) => surnameTrim(sur, names)?.surname ?? null;

  test('the father\'s name (then the grandfather\'s) at the start of the surname is trimmed', () => {
    assert.deepEqual(T({ ar: 'حسن كابلي' }, [{ ar: 'حسن' }]), { ar: 'كابلي' });
    assert.deepEqual(T({ ar: 'إسماعيل قربان' }, [{ ar: 'اسماعيل' }]), { ar: 'قربان' }, 'hamza / alef spelled differently');
    assert.deepEqual(T({ ar: 'حسن إسماعيل كابلي' }, [{ ar: 'حسن' }, { ar: 'إسماعيل' }]), { ar: 'كابلي' });
    assert.deepEqual(T({ ar: 'عبد الله كابلي' }, [{ ar: 'عبدالله' }]), { ar: 'كابلي' }, 'a compound name written in one or two words');
    assert.deepEqual(T({ ar: 'حسن محمد كابلي' }, [{ ar: 'حسن' }, { ar: 'إسماعيل' }]), { ar: 'محمد كابلي' }, 'a different grandfather stays');
    assert.deepEqual(T({ ar: 'حسن إسماعيل' }, [{ ar: 'حسن' }]), { ar: 'إسماعيل' });
    assert.deepEqual(surnameTrim({ ar: 'حسن إسماعيل كابلي' }, [{ ar: 'حسن' }, { ar: 'إسماعيل' }]).set, { 'surname.ar': 'كابلي' });
    assert.deepEqual(surnameTrim({ ar: 'حسن إسماعيل كابلي' }, [{ ar: 'حسن' }, { ar: 'إسماعيل' }]).before, { 'surname.ar': 'حسن إسماعيل كابلي' });
  });

  test('never otherwise: another name, another place, a loose match, a lone family name', () => {
    assert.equal(T({ ar: 'حسين كابلي' }, [{ ar: 'حسن' }]), null, 'حسين is not حسن');
    assert.equal(T({ ar: 'كابلي حسن' }, [{ ar: 'حسن' }]), null, 'only at the start');
    assert.equal(T({ ar: 'محمد حسن كابلي' }, [{ ar: 'حسن' }]), null);
    assert.equal(T({ ar: 'حسن' }, [{ ar: 'حسن' }]), null, 'one word may be the real family name');
    assert.equal(T({ ar: 'عبد الله' }, [{ ar: 'عبد الله' }]), null);
    assert.equal(T({ ar: 'حسن كابلي' }, []), null);
    assert.equal(T(null, [{ ar: 'حسن' }]), null);
    assert.equal(T({ ar: 'حسن كابلي' }, [{ en: 'Hassan' }]), null, 'an English-only father name does not decide an Arabic surname');
  });

  test('father + grandfather may take the whole surname (it was only their names)', () => {
    assert.deepEqual(surnameTrim({ ar: 'حسن إسماعيل' }, [{ ar: 'حسن' }, { ar: 'إسماعيل' }]).set, { 'surname.ar': '' });
  });

  test('a stored English spelling follows when it lines up; English-only surnames decide on their own', () => {
    assert.deepEqual(T({ ar: 'حسن كابلي', en: 'Hasan Kabli' }, [{ ar: 'حسن' }]), { ar: 'كابلي', en: 'Kabli' });
    assert.deepEqual(T({ ar: 'حسن كابلي', en: 'H. Kabli' }, [{ ar: 'حسن' }]), { ar: 'كابلي', en: 'Kabli' }, 'same number of words');
    assert.deepEqual(surnameTrim({ ar: 'حسن كابلي', en: 'Kabli' }, [{ ar: 'حسن' }]).set, { 'surname.ar': 'كابلي' }, 'already without it');
    assert.deepEqual(T({ en: 'Hassan Kabli' }, [{ ar: 'حسن' }]), { en: 'Kabli' });
    assert.equal(T({ en: 'Hasan Kabli' }, [{ ar: 'حسن' }]), null, 'English decides strictly too');
  });

  test('fatherChain: the father, then his father typed in his «+» or picked from the tree', () => {
    const g = buildGraph(real);
    assert.deepEqual(fatherChain({ ar: 'حسن' }, null), [{ ar: 'حسن' }]);
    assert.deepEqual(fatherChain({ ar: 'حسن' }, { father: { ar: 'إسماعيل' }, grandfather: { ar: 'x' } }), [{ ar: 'حسن' }, { ar: 'إسماعيل' }]);
    assert.deepEqual(fatherChain({ ar: 'حسن' }, { fatherId: 'pgrp61y2' }, g), [{ ar: 'حسن' }, { ar: real.people.pgrp61y2.name.ar }]);
    assert.deepEqual(fatherChain({ ar: ' ' }, { father: { ar: 'إسماعيل' } }), []);
  });

  test('real data: إلهام «حسن كابلي» + father حسن → «إلهام حسن كابلي», one save; زكية «إسماعيل قربان» + إسماعيل → «زكية إسماعيل قربان»', () => {
    for (const [id, father, shown] of [['p4uhuquy', 'حسن', 'إلهام حسن كابلي'], ['pciev8ne', 'إسماعيل', 'زكية إسماعيل قربان']]) {
      const g0 = buildGraph(real);
      const P = g0.person(id);
      const chain = fatherChain({ ar: father }, null);
      const trim = surnameTrimOp(P, chain);
      assert.equal(trim.op, 'edit-person');
      assert.equal(namePreview(P, chain, surnameTrim(P.surname, chain).surname, 'ar'), shown);
      const res = apply([{ op: 'add-person', ref: 'new1', person: { name: { ar: father }, gender: 'm' }, link: { as: 'parent', of: id }, unionRef: 'newu1' }, trim]);
      assert.ok(res.ok, JSON.stringify(res.errors));
      assert.equal(lineageName(buildGraph(res.data), id, 'ar'), shown);
      // without the trim the father's name shows twice
      const plain = apply([{ op: 'add-person', ref: 'new1', person: { name: { ar: father }, gender: 'm' }, link: { as: 'parent', of: id }, unionRef: 'newu1' }]);
      assert.equal(lineageName(buildGraph(plain.data), id, 'ar'), shown.replace(` ${father} `, ` ${father} ${father} `));
    }
    assert.equal(namePreview({ name: { ar: 'إلهام' } }, [{ ar: 'حسن' }], { ar: 'كابلي' }, 'en'), 'Ilham Hassan Kabli');
  });

  test('trimmedSurname: what is left of the field (the new father\'s family name), or null', () => {
    assert.deepEqual(trimmedSurname({ id: 'pa', surname: { ar: 'حسن كابلي', en: 'Hassan Kabli' } }, [{ ar: 'حسن' }]), { ar: 'كابلي', en: 'Kabli' });
    assert.equal(trimmedSurname({ id: 'pa', surname: { ar: 'حسن كابلي' } }, [{ ar: 'حسين' }]), null);
    assert.equal(trimmedSurname({ id: 'pa', surname: { ar: 'حسن' } }, [{ ar: 'حسن' }]), null);
    assert.equal(trimmedSurname(null, [{ ar: 'حسن' }]), null);
  });

  test('trimSummary: what the note says — the words that leave the field, what stays, and whether the name stays the same', () => {
    const P = { id: 'p1', name: { ar: 'إلهام' }, surname: { ar: 'حسن كابلي' }, gender: 'f' };
    assert.deepEqual(trimSummary(P, [{ ar: 'حسن' }], 'ar'), { removed: 'حسن', rest: 'كابلي', name: 'إلهام حسن كابلي', same: true });
    assert.deepEqual(trimSummary(P, [{ ar: 'حسن' }], 'en'), { removed: 'Hassan', rest: 'Kabli', name: 'Ilham Hassan Kabli', same: true });
    // a grandfather typed in his «+» who is not in her field: the name she shows changes
    assert.deepEqual(trimSummary(P, [{ ar: 'حسن' }, { ar: 'محمد' }], 'ar'), { removed: 'حسن', rest: 'كابلي', name: 'إلهام حسن محمد كابلي', same: false });
    // the stored English spelling is the one shown when it was trimmed too
    const Z = { id: 'p2', name: { ar: 'زكية' }, surname: { ar: 'إسماعيل قربان', en: 'Esmail Qurban' }, gender: 'f' };
    assert.deepEqual(trimSummary(Z, [{ ar: 'إسماعيل' }], 'en'), { removed: 'Esmail', rest: 'Qurban', name: 'Zakiya Ismail Qurban', same: false });
    assert.equal(trimSummary(P, [{ ar: 'حسين' }], 'ar'), null);
    assert.equal(trimSummary(null, [{ ar: 'حسن' }], 'ar'), null);
  });
});
