// «تخصيص الصفحة الرئيسية» / "Customise the home page" (owner mode only; docs/SPEC.md §5.1): one panel listing every
// family the home page knows — the drawn trees, then the families named in «عائلات أخرى» — in the current order, each
// with a show / hide switch and reorder controls (a drag handle that works with a mouse, a finger or a pen, the arrow
// keys on that handle, and ▲ ▼ buttons), then the «يلتقي» lines with a switch each. Nothing is saved while the keeper
// works: «حفظ» / "Save" makes ONE commit of config.json "home" (the difference to what the page showed: homeDiff, so a
// change made meanwhile on another device is kept), «إلغاء» / "Cancel" (or Esc, ×) discards.
//
//   openHomeCustomise({ graph, home, save, opener, focusBack })
//     home      = config.json "home" as the page shows it now
//     save      = (patch) → Promise (owner-ui.js saveHomeSetting: the page changes at once, then one commit + a toast)
//     focusBack = a selector for the element to focus once the page has re-rendered (the button that opened the panel)
//
// The rules (what hides what, the order) are home-tree.js homeView / orderFamilies; this file only edits a copy of
// "home" with the same functions the page uses, so the panel always says what the page will show. Two things the
// keeper cannot see are looked after here: the special entries of home.order ("<kind>:<name>") the panel does not list
// keep their place (homeOrderFor), and a «يلتقي» line switched on only while its family was off leaves no idle shownBridges entry
// behind once the family is on again (idleKeeps) — so a session that changes nothing on the page makes no commit.
// Signed out meanwhile (e.g. in another tab): «حفظ» keeps the panel open and says so, instead of losing the changes.
// A special tree (config.json "specialTrees": «شجرة السادة آل البيت») is a row of the trees like the families: its
// switch writes its id to home.hiddenTrees ("ahl-al-bayt"), its place in the order is "tree:ahl-al-bayt"; the family
// branch it takes the place of is not listed (home-tree.js absorbInto).
import { h, icon, bdi } from '../dom.js';
import { t, register, bi, lang } from '../i18n.js';
import { store } from '../store.js';
import { lineageOf, ownerMode } from '../ui.js';
import { patchHome, homeDiff } from '../owner.js';
import {
  familyTrees, familyBridges, homeView, homeHidden, homeOrder, treeHiddenBy, bridgeKey, bridgeToggle, bridgeShownBy,
  canHideTree, canHideBridge, hasCrown, homeOrderFor, idleKeeps, inSentence, homeSpecials, hideKeyOf,
} from './home-tree.js';

register({
  en: {
    'hc.title': 'Customise the home page',
    'hc.lead': 'Choose which families appear and put them in order: drag them, or use the arrows. Nobody is removed from the tree, and only you see these tools.',
    'hc.trees': 'Family trees',
    'hc.others': 'Other families',
    'hc.othersNote': 'Named in one line under the trees.',
    'hc.lines': '“Meet through marriage” lines',
    'hc.linesNote': 'One line for each marriage that joins two families.',
    'hc.hidden': 'Hidden',
    'hc.lineHidden': 'Hidden',
    'hc.withFamily': 'Hidden with {family}',
    'hc.keptFamily': 'Shown although {family} is hidden',
    'hc.notSaved': 'Not saved in the tree yet',
    'hc.handle': 'Move {name}: drag, or use the arrow keys',
    'hc.up': 'Move {name} up',
    'hc.down': 'Move {name} down',
    'hc.movedTo': '{name}: position {n}',
    'hc.reset': 'Original order',
    'hc.lineName': '{a} and {b}',
    'hc.marriage': 'Marriage of {husband} and {wife}',
    'hc.foot': 'Saved in one go; everyone sees it within about a minute.',
    'hc.save': 'Save',
    'hc.cancel': 'Cancel',
    'hc.signedOut': 'Owner mode was signed out on this device, so nothing can be saved now. Sign in again (in another tab), then press Save — or Cancel.',
  },
  ar: {
    'hc.title': 'تخصيص الصفحة الرئيسية',
    'hc.lead': 'اختيار العائلات التي تظهر وترتيبها بالسحب أو بالسهمين. لا يُحذف أحد من الشجرة، ولا يرى هذه الأدوات غيرك.',
    'hc.trees': 'أشجار العائلات',
    'hc.others': 'عائلات أخرى',
    'hc.othersNote': 'تُذكر بأسمائها في سطر تحت الأشجار.',
    'hc.lines': 'سطور «يلتقي»',
    'hc.linesNote': 'سطر لكل زواج يجمع عائلتين.',
    'hc.hidden': 'مخفيّة',
    'hc.lineHidden': 'مخفيّ',
    'hc.withFamily': 'مخفيّ مع {family}',
    'hc.keptFamily': 'يظهر رغم إخفاء {family}',
    'hc.notSaved': 'لم يُحفظ في الشجرة بعد',
    'hc.handle': 'نقل {name} بالسحب أو بمفاتيح الأسهم',
    'hc.up': 'نقل {name} إلى الأعلى',
    'hc.down': 'نقل {name} إلى الأسفل',
    'hc.movedTo': '{name}: الترتيب {n}',
    'hc.reset': 'الترتيب الأصلي',
    'hc.lineName': '{a} و{b}',
    'hc.marriage': 'زواج {husband} و{wife}',
    'hc.foot': 'يُحفظ دفعة واحدة، ويظهر للجميع خلال دقيقة تقريباً.',
    'hc.save': 'حفظ',
    'hc.cancel': 'إلغاء',
    'hc.signedOut': 'سُجِّل الخروج من وضع المشرف على هذا الجهاز، فلا يمكن الحفظ الآن. سجّل الدخول من جديد (في نافذة أخرى) ثم اضغط «حفظ»، أو اضغط «إلغاء».',
  },
});

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
let seq = 0;

/** Wait (a few frames at most) for the page to re-render, then focus `sel` without scrolling. */
function refocus(sel, old) {
  if (!sel) return;
  let frames = 0;
  const step = () => {
    let el = null;
    try { el = document.querySelector(sel); } catch { el = null; }
    if ((!el || el === old) && ++frames < 30) { requestAnimationFrame(step); return; }
    if (el && el.isConnected) el.focus({ preventScroll: true });
  };
  try { requestAnimationFrame(step); } catch { /* no rAF */ }
}

/** A show / hide switch (role=switch): its accessible name is the row's title. */
function switchButton({ labelledby, describedby, on, disabled, onToggle }) {
  const btn = h('button', {
    type: 'button', class: 'hc-switch', disabled,
    attrs: { role: 'switch', 'aria-checked': String(!!on), 'aria-labelledby': labelledby, 'aria-describedby': describedby },
    on: { click: () => onToggle(btn.getAttribute('aria-checked') !== 'true') },
  }, h('span', { class: 'hc-switch-track', attrs: { 'aria-hidden': 'true' } }, h('span', { class: 'hc-switch-knob' })));
  return btn;
}

/**
 * Open the panel. → Promise<boolean> (true when something was saved).
 */
export function openHomeCustomise({ graph = store.working, home = store.config?.home, config = store.config, save, opener = null, focusBack = '' } = {}) {
  const id = `hc${++seq}`;
  let all = [];
  try { all = familyTrees(graph, {}); } catch { all = []; }
  const bridges = all.length ? familyBridges(graph, all) : [];
  const specials = homeSpecials(graph, config);
  const orig = isObj(home) ? JSON.parse(JSON.stringify(home)) : undefined;
  let draft = orig;
  const start = homeView(all, bridges, orig, specials);
  // Every row of the panel: the special trees (first in the natural order), then the families they do not take the place of.
  const entries = [...specials, ...all.filter((f) => !f.absorbedBy)];
  const byHead = new Map(entries.map((f) => [f.head.id, f]));
  const natural = { drawn: entries.filter(hasCrown).map((f) => f.head.id), others: entries.filter((f) => !hasCrown(f)).map((f) => f.head.id) };
  const name = (f) => bi(f.family);
  const live = h('div', { class: 'sr-only', attrs: { 'aria-live': 'polite' } });
  const origKeeps = homeHidden(orig).shown;
  /** Apply a patch to the draft; a «يلتقي» line kept on during this session while its family was off, and idle now
   *  (both families on again), is dropped at once — it would otherwise keep the line the day the family is hidden. */
  function change(patch) {
    draft = patchHome(draft, patch);
    const idle = idleKeeps(all, bridges, draft, origKeeps);
    if (idle.length) draft = patchHome(draft, { unkeepBridges: idle });
    refresh();
  }
  /** The draft as saved: also without the idle shownBridges entries the panel opened with for the lines of a family
   *  the keeper switched back on (no visible difference: the line shows anyway while both families are shown). */
  function finalDraft() {
    const wasHidden = homeHidden(orig);
    const nowHidden = homeHidden(draft);
    const reopened = new Set(all.filter((f) => treeHiddenBy(f, wasHidden).length && !treeHiddenBy(f, nowHidden).length).map((f) => f.index));
    const keep = new Set(origKeeps);
    for (const b of bridges) if (reopened.has(b.from) || reopened.has(b.to)) for (const k of bridgeShownBy(b, nowHidden)) keep.delete(k);
    const idle = idleKeeps(all, bridges, draft, keep);
    return idle.length ? patchHome(draft, { unkeepBridges: idle }) : draft;
  }

  // ---- Families: two sortable lists (what the page shows is the order inside each) ----
  const lists = {};
  function familyRow(f) {
    const nid = `${id}-n-${f.head.id}`;
    const did = `${id}-d-${f.head.id}`;
    const can = canHideTree(f);
    const handle = h('button', {
      type: 'button', class: 'hc-handle', disabled: !can,
      attrs: { 'aria-label': t('hc.handle', { name: name(f) }), 'aria-roledescription': 'sortable' },
    }, icon('move', { size: 18 }));
    const up = h('button', { type: 'button', class: 'btn btn-icon btn-sm btn-ghost hc-up', disabled: !can, attrs: { 'aria-label': t('hc.up', { name: name(f) }) } }, icon('arrowUp', { size: 18 }));
    const down = h('button', { type: 'button', class: 'btn btn-icon btn-sm btn-ghost hc-down', disabled: !can, attrs: { 'aria-label': t('hc.down', { name: name(f) }) } }, icon('arrowDown', { size: 18 }));
    const sw = switchButton({
      labelledby: nid, describedby: did, on: true, disabled: !can,
      onToggle: (on) => change(on ? { showTrees: treeHiddenBy(f, homeHidden(draft)) } : { hideTrees: [hideKeyOf(f)] }),
    });
    const row = h('li', { class: ['hc-row', f.special ? 'hc-special' : ''], dataset: f.special ? { head: f.head.id, special: f.special.id } : { head: f.head.id } },
      handle,
      h('div', { class: 'hc-main' },
        h('span', { id: nid, class: 'hc-name' }, bdi(name(f))),
        h('span', { id: did, class: 'hc-note small' })),
      sw,
      h('div', { class: 'hc-move' }, up, down));
    up.addEventListener('click', () => move(row, -1, up));
    down.addEventListener('click', () => move(row, 1, down));
    handle.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowUp') { e.preventDefault(); move(row, -1, handle); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); move(row, 1, handle); }
    });
    handle.addEventListener('pointerdown', (e) => startDrag(e, row, handle));
    return row;
  }
  for (const g of ['drawn', 'others']) {
    const fams = start.ordered.filter((f) => hasCrown(f) === (g === 'drawn'));
    lists[g] = fams.length ? h('ol', { class: 'hc-list', dataset: { group: g } }, fams.map(familyRow)) : null;
  }
  const idsOf = (g) => (lists[g] ? [...lists[g].children].map((li) => li.dataset.head) : []);
  function orderChanged() {
    // The special entries of the order the panel opened with ("<kind>:<name>": not listed here) keep their place.
    change({ setOrder: homeOrderFor(entries, [...idsOf('drawn'), ...idsOf('others')], homeOrder(orig)) });
  }
  function announce(row) {
    const list = row.parentElement;
    const f = byHead.get(row.dataset.head);
    live.textContent = t('hc.movedTo', { name: f ? name(f) : '', n: [...list.children].indexOf(row) + 1 });
  }
  function move(row, delta, focusEl) {
    const list = row.parentElement;
    const kids = [...list.children];
    const i = kids.indexOf(row);
    const j = i + delta;
    if (j < 0 || j >= kids.length) return;
    if (delta < 0) list.insertBefore(row, kids[j]);
    else list.insertBefore(row, kids[j].nextSibling);
    orderChanged();
    announce(row);
    if (focusEl) (focusEl.disabled ? row.querySelector('.hc-handle') : focusEl).focus();
  }
  // Pointer drag (mouse, touch, pen): the row follows the finger inside its own list; the panel scrolls near its edges.
  let scroller = null;
  function startDrag(e, row, handle) {
    if (handle.disabled || (e.button !== undefined && e.button !== 0)) return;
    e.preventDefault();
    const list = row.parentElement;
    row.classList.add('is-dragging');
    list.classList.add('is-sorting');
    const before0 = [...list.children].indexOf(row);
    let lastY = e.clientY;
    let raf = 0;
    const place = () => {
      const kids = [...list.children].filter((k) => k !== row);
      let before = null;
      for (const k of kids) {
        const r = k.getBoundingClientRect();
        if (lastY < r.top + r.height / 2) { before = k; break; }
      }
      if (before) { if (row.nextSibling !== before) list.insertBefore(row, before); } else if (list.lastChild !== row) list.appendChild(row);
    };
    const edge = () => {
      raf = 0;
      if (!scroller) return;
      const r = scroller.getBoundingClientRect();
      const d = lastY < r.top + 48 ? -8 : lastY > r.bottom - 48 ? 8 : 0;
      if (d) { scroller.scrollTop += d; place(); raf = requestAnimationFrame(edge); }
    };
    const onMove = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      ev.preventDefault();
      lastY = ev.clientY;
      place();
      if (!raf) raf = requestAnimationFrame(edge);
    };
    const onUp = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
      document.removeEventListener('pointercancel', onUp);
      if (raf) cancelAnimationFrame(raf);
      row.classList.remove('is-dragging');
      list.classList.remove('is-sorting');
      if ([...list.children].indexOf(row) !== before0) { orderChanged(); announce(row); }
      handle.focus({ preventScroll: true });
    };
    document.addEventListener('pointermove', onMove, { passive: false });
    document.addEventListener('pointerup', onUp);
    document.addEventListener('pointercancel', onUp);
  }
  const reset = h('button', {
    type: 'button', class: 'btn btn-sm btn-ghost hc-reset',
    on: {
      click: () => {
        for (const g of ['drawn', 'others']) for (const hid of natural[g]) { const r = lists[g]?.querySelector(`[data-head="${hid}"]`); if (r) lists[g].appendChild(r); }
        orderChanged();
        reset.blur();
        (lists.drawn || lists.others)?.querySelector('.hc-handle')?.focus();
      },
    },
  }, icon('restore', { size: 16 }), h('span', null, t('hc.reset')));

  // ---- «يلتقي» lines ----
  const shortName = (p) => lineageOf(p, { depth: 2 });
  const lineRows = bridges.map((b) => {
    const key = bridgeKey(b);
    const nid = `${id}-l-${key.replace('|', '-')}`;
    const did = `${nid}-d`;
    const sw = switchButton({
      labelledby: nid, describedby: did, on: true, disabled: !canHideBridge(b),
      onToggle: (on) => change(bridgeToggle(b, all, draft, on)),
    });
    return h('li', { class: 'hc-row hc-line', dataset: { key } },
      h('span', { class: 'hc-rings', attrs: { 'aria-hidden': 'true' } }, icon('heart', { size: 14 })),
      h('div', { class: 'hc-main' },
        h('span', { id: nid, class: 'hc-name' }, t('hc.lineName', { a: bi(all[b.from].family), b: inSentence(bi(all[b.to].family), lang()) })),
        h('span', { class: 'hc-sub small' }, bdi(t('hc.marriage', { husband: shortName(b.husband), wife: shortName(b.wife) }))),
        h('span', { id: did, class: 'hc-note small' })),
      sw);
  });

  /** Bring every switch, note and arrow up to date with the draft (the rows stay: the focus is kept). */
  function refresh() {
    const view = homeView(all, bridges, draft, specials);
    const hiddenFam = new Set(view.hiddenTrees.map((f) => f.head.id));
    for (const g of ['drawn', 'others']) {
      const kids = lists[g] ? [...lists[g].children] : [];
      kids.forEach((li, i) => {
        const f = byHead.get(li.dataset.head);
        const off = hiddenFam.has(li.dataset.head);
        li.classList.toggle('is-off', off);
        li.querySelector('.hc-switch').setAttribute('aria-checked', String(!off));
        li.querySelector('.hc-note').textContent = !canHideTree(f) ? t('hc.notSaved') : off ? t('hc.hidden') : '';
        const can = canHideTree(f);
        li.querySelector('.hc-up').disabled = !can || i === 0;
        li.querySelector('.hc-down').disabled = !can || i === kids.length - 1;
      });
    }
    const hidden = homeHidden(draft);
    const shownKeys = new Set(view.bridges.map(bridgeKey));
    bridges.forEach((b, i) => {
      const li = lineRows[i];
      const on = shownKeys.has(bridgeKey(b));
      const famOff = [all[b.from], all[b.to]].find((f) => f && treeHiddenBy(f, hidden).length);
      li.classList.toggle('is-off', !on);
      li.querySelector('.hc-switch').setAttribute('aria-checked', String(on));
      li.querySelector('.hc-note').textContent = famOff
        ? t(on ? 'hc.keptFamily' : 'hc.withFamily', { family: inSentence(bi(famOff.family), lang()) }) : on ? '' : t('hc.lineHidden');
    });
    const atNatural = idsOf('drawn').join(' ') === natural.drawn.join(' ') && idsOf('others').join(' ') === natural.others.join(' ');
    reset.hidden = atNatural;
  }

  // ---- The dialog (the modal look of dom.js; its own so a drag that ends outside never closes it) ----
  const titleId = `${id}-title`;
  const body = h('div', { class: 'modal-body hc-body' },
    h('p', { class: 'small muted hc-lead' }, t('hc.lead')),
    lists.drawn ? h('section', { class: 'hc-group', attrs: { 'aria-labelledby': `${id}-g1` } },
      h('h3', { id: `${id}-g1`, class: 'hc-head' }, icon('tree', { size: 16 }), h('span', null, t('hc.trees'))),
      lists.drawn) : null,
    lists.others ? h('section', { class: 'hc-group', attrs: { 'aria-labelledby': `${id}-g2` } },
      h('h3', { id: `${id}-g2`, class: 'hc-head' }, icon('users', { size: 16 }), h('span', null, t('hc.others'))),
      h('p', { class: 'small muted hc-group-note' }, t('hc.othersNote')),
      lists.others) : null,
    h('div', { class: 'hc-tools' }, reset),
    lineRows.length ? h('section', { class: 'hc-group', attrs: { 'aria-labelledby': `${id}-g3` } },
      h('h3', { id: `${id}-g3`, class: 'hc-head' }, icon('heart', { size: 16 }), h('span', null, t('hc.lines'))),
      h('p', { class: 'small muted hc-group-note' }, t('hc.linesNote')),
      h('ul', { class: 'hc-list hc-lines' }, lineRows)) : null,
    live);
  scroller = body;
  const dlg = h('dialog', { class: 'modal modal-md hc-dialog', attrs: { 'aria-labelledby': titleId } });
  let done = false;
  let resolve;
  const result = new Promise((r) => { resolve = r; });
  // Signed out meanwhile (e.g. in another tab): say so in the panel and keep the changes; signing in again
  // (in another tab) clears the notice and «حفظ» works again.
  const signedOutNote = h('div', { class: 'notice notice-warning small hc-signed-out', hidden: true, attrs: { role: 'alert' } }, icon('warning', { size: 18 }), h('p', null, t('hc.signedOut')));
  const offOwner = store.on('owner', () => { if (ownerMode()) signedOutNote.hidden = true; });
  const close = (saved) => {
    if (done) return;
    done = true;
    try { offOwner(); } catch { /* ignore */ }
    try { dlg.close(); } catch { /* ignore */ }
    dlg.remove();
    document.body.classList.remove('modal-open');
    resolve(saved);
  };
  const cancel = () => {
    close(false);
    if (opener && opener.isConnected) opener.focus({ preventScroll: true });
  };
  const doSave = () => {
    const patch = homeDiff(orig, finalDraft());
    if (!Object.keys(patch).length) { cancel(); return; }
    if (!ownerMode()) {
      signedOutNote.hidden = false;
      signedOutNote.scrollIntoView?.({ block: 'nearest' });
      return;
    }
    const old = opener;
    close(true);
    try { save?.(patch); } catch (e) { console.error(e); }
    refocus(focusBack, old);
  };
  dlg.append(
    h('header', { class: 'modal-header' },
      h('h2', { id: titleId, class: 'modal-title' }, t('hc.title')),
      h('button', { type: 'button', class: 'btn-icon modal-close', attrs: { 'aria-label': t('common.close') }, on: { click: cancel } }, icon('close'))),
    body,
    h('footer', { class: 'modal-actions hc-actions' },
      signedOutNote,
      h('p', { class: 'small muted hc-foot' }, t('hc.foot')),
      h('button', { type: 'button', class: 'btn btn-ghost hc-cancel', on: { click: cancel } }, t('hc.cancel')),
      h('button', { type: 'button', class: 'btn btn-primary hc-save', on: { click: doSave } }, icon('check'), t('hc.save'))));
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); cancel(); });
  // The backdrop closes it only for a tap that starts AND ends there (not a drag released outside the panel).
  let downOnBackdrop = false;
  dlg.addEventListener('pointerdown', (e) => { downOnBackdrop = e.target === dlg; });
  dlg.addEventListener('click', (e) => { if (e.target === dlg && downOnBackdrop) cancel(); downOnBackdrop = false; });
  refresh();
  document.body.appendChild(dlg);
  document.body.classList.add('modal-open');
  dlg.showModal();
  (body.querySelector('.hc-switch:not(:disabled)') || dlg.querySelector('.hc-save'))?.focus({ preventScroll: true });
  return result;
}
