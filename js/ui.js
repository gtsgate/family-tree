// Shared UI building blocks used by many views (avatars, name labels, chips, badges, rows, WhatsApp links), and the
// one toast every dialog, the wizard and the owner tools show after store.addOps (draft vs owner mode).
import { h, icon, bdi, toast } from './dom.js';
import { t, register, lang, otherLang } from './i18n.js';
import { store } from './store.js';
import { displayName, lineageName, initials, nickOf } from './core/names.js';
import { yearsLabel, isMinor } from './core/dates.js';

register({
  en: {
    'ui.pendingDraft': 'Not sent yet',
    'ui.pendingSent': 'Sent — awaiting approval',
    'ui.needsInfo': 'Needs info',
    'ui.verified': 'Verified',
    'ui.verifiedWith': 'Verified with the tree of {name}',
    'ui.deceased': 'Deceased',
    'ui.me': 'You',
    'ui.photoOf': 'Photo of {name}',
    'ui.pendingUnsaved': 'Not saved yet',
    'ui.savedToTree': 'Saved — live on the site in about a minute',
  },
  ar: {
    'ui.pendingDraft': 'لم يُرسل بعد',
    'ui.pendingSent': 'أُرسل — بانتظار الموافقة',
    'ui.needsInfo': 'تنقصه معلومات',
    'ui.verified': 'موثّق',
    'ui.verifiedWith': 'موثّق ضمن شجرة {name}',
    'ui.deceased': 'متوفّى',
    'ui.me': 'أنت',
    'ui.photoOf': 'صورة {name}',
    'ui.pendingUnsaved': 'لم يُحفظ بعد',
    'ui.savedToTree': 'تم الحفظ — يظهر في الموقع خلال دقيقة',
  },
});

/** Owner mode is on for this device (js/owner.js): changes go straight into the tree. */
export function ownerMode() { return !!store.direct?.active?.(); }

let dismissAdded = null;
/**
 * The toast after a successful store.addOps(): owner mode ({saving:true}) → "Saved — live on the site in about a
 * minute"; otherwise → "Added to your proposal" with a link to the draft. One helper, so every dialog, the wizard and
 * the owner tools say the same thing.
 */
export function notifyAdded(res = {}) {
  if (dismissAdded) dismissAdded();
  dismissAdded = res && res.saving
    ? toast(t('ui.savedToTree'), { type: 'success', timeout: 7000 })
    : toast(t('common.addedToDraft'), { type: 'success', timeout: 7000, action: { label: t('common.viewDraft'), href: '#/draft' } });
  return dismissAdded;
}

/** The graph views should read (data + sent + draft). */
export function g() { return store.working; }

/** Display name in the current language (handles withheld/unknown names). */
export function nameOf(person, l = lang()) {
  if (!person) return '';
  return displayName(person, l, store.working) || t('common.unknown');
}

/** Name in the other language, only when it differs and exists. */
export function otherNameOf(person) {
  if (!person) return '';
  const a = displayName(person, lang(), store.working, { nick: false });
  const b = displayName(person, otherLang(), store.working, { nick: false });
  return b && b !== a ? b : '';
}

/** The kunya / nickname to show beside the name (recorded, else automatic), '' when none. */
export function kunyaOf(person, l = lang()) {
  if (!person) return '';
  return nickOf(person, l, store.working);
}

export function lineageOf(person, opts = {}) {
  if (!person) return '';
  try { return lineageName(store.working, person.id, lang(), opts) || nameOf(person); } catch { return nameOf(person); }
}

export function yearsOf(person) {
  try { return yearsLabel(person, lang()) || ''; } catch { return ''; }
}

/** URL for a stored photo value: repo photos live in data/photos/ ("photos/<pid>.jpg" → "data/photos/<pid>.jpg"). */
export function photoUrl(photo) {
  const v = String(photo || '');
  if (/^photos\//.test(v)) return `data/${v}`;
  return /^https:\/\//.test(v) ? v : '';
}

/** May this person's photo be shown under the owner's privacy defaults? */
export function photoAllowed(person) {
  if (!person || !photoUrl(person.photo)) return false;
  const policy = store.config?.privacyDefaults?.photos || 'all';
  if (policy === 'none') return false;
  if (policy === 'men-only' && person.gender !== 'm') return false;
  try { if (isMinor(person, new Date())) return false; } catch { /* ignore */ }
  if (person.nameStatus === 'withheld') return false;
  return true;
}

/** Circular avatar: photo when allowed, else initials with a subtle gender tint. size: 'sm' | 'md' | 'lg' */
export function avatar(person, { size = 'md' } = {}) {
  const genderClass = person?.gender === 'm' ? 'avatar-m' : person?.gender === 'f' ? 'avatar-f' : 'avatar-u';
  const cls = ['avatar', size !== 'md' ? `avatar-${size}` : '', genderClass, person?.deceased ? 'avatar-deceased' : ''];
  if (photoAllowed(person)) {
    return h('span', { class: [...cls, 'avatar-photo'] },
      h('img', { src: photoUrl(person.photo), alt: t('ui.photoOf', { name: nameOf(person) }), loading: 'lazy', referrerPolicy: 'no-referrer' }));
  }
  let txt = '';
  try { txt = initials(person, lang()) || ''; } catch { txt = ''; }
  if (!txt) txt = person?.nameStatus === 'known' || !person?.nameStatus ? '؟' : '·';
  return h('span', { class: cls, attrs: { 'aria-hidden': 'true' } }, txt);
}

/** Status badges for a person: pending (draft/sent), needs-info, verified. */
export function badges(person, { compact = false } = {}) {
  if (!person) return [];
  const out = [];
  const kind = store.pendingKind(person.id);
  const draftLabel = ownerMode() ? t('ui.pendingUnsaved') : t('ui.pendingDraft');
  if (kind === 'draft') out.push(h('span', { class: 'badge badge-pending', title: draftLabel }, compact ? '•' : draftLabel));
  if (kind === 'sent') out.push(h('span', { class: 'badge badge-sent', title: t('ui.pendingSent') }, compact ? '•' : t('ui.pendingSent')));
  if (store.me && store.me === person.id) out.push(h('span', { class: 'badge badge-me' }, t('ui.me')));
  if ((person.tags || []).includes('needs-info')) out.push(h('span', { class: 'badge badge-needs-info', title: person.needsInfo || t('ui.needsInfo') }, compact ? '?' : t('ui.needsInfo')));
  const by = verifiedBy(person);
  if (by) {
    const title = by.id === person.id ? t('ui.verified') : t('ui.verifiedWith', { name: nameOf(by) });
    out.push(h('span', { class: 'badge badge-verified', title }, compact ? '✓' : t('ui.verified')));
  }
  return out;
}

// «موثّق» passes down: the keeper's mark on a man covers all his descendants (children of sons and of daughters alike).
// verifiedBy(p) → the marked person whose tree p is in (p himself first, else his nearest marked ancestor), or null.
// One walk per data version (the map is rebuilt when store.working changes).
let verifiedCache = { graph: null, map: null };
export function verifiedBy(person) {
  const g = store.working;
  if (!person || !g) return null;
  if (verifiedCache.graph !== g) {
    const map = new Map();
    const marked = g.people().filter((p) => (p.tags || []).includes('verified'));
    // nearest mark wins: walk down from each marked person, never past another marked one
    for (const m of marked) {
      const stack = [m];
      while (stack.length) {
        const p = stack.pop();
        if (map.has(p.id)) continue;
        map.set(p.id, m);
        for (const c of g.children(p.id) || []) if (!(c.tags || []).includes('verified') && !map.has(c.id)) stack.push(c);
      }
    }
    verifiedCache = { graph: g, map };
  }
  return verifiedCache.map.get(person.id) || null;
}

/** Name label: primary-language name with optional other-language name in small text. */
export function nameLabel(person, { other = true, tag = 'span', lineage = 0 } = {}) {
  const o = other ? otherNameOf(person) : '';
  const k = kunyaOf(person);
  // lineage = n: the name with n generations of the male line and the family name («نزار جميل محمود»), where the first
  // name alone could be someone else (milk relatives, who often come from another family).
  const lin = lineage ? lineageOf(person, { depth: lineage }) : '';
  // The kunya is low-key: regular weight, smaller and muted, never part of the bold name.
  return h(tag, { class: 'pname' },
    bdi(lin || (k ? displayName(person, lang(), store.working, { nick: false }) : nameOf(person)), { class: 'pname-main' }),
    k ? h('small', { class: 'pname-kunya' }, bdi(k)) : null,
    o ? h('small', { class: 'pname-other', lang: otherLang(), dir: otherLang() === 'ar' ? 'rtl' : 'ltr' }, o) : null);
}

/** Compact clickable chip: avatar + name (+ years). */
export function personChip(person, { href = null, years = true, other = false, onClick = null, lineage = 0 } = {}) {
  if (!person) return null;
  const link = href === null ? `#/p/${encodeURIComponent(person.id)}` : href;
  const y = years ? yearsOf(person) : '';
  const kind = store.pendingKind(person.id);
  return h(link ? 'a' : 'button', {
    class: ['chip', 'chip-person', link ? 'chip-link' : '', kind ? `is-${kind}` : ''],
    href: link || undefined,
    type: link ? undefined : 'button',
    on: onClick ? { click: onClick } : undefined,
  },
  avatar(person, { size: 'sm' }),
  nameLabel(person, { other, lineage }),
  y ? h('span', { class: 'chip-years muted small' }, y) : null);
}

/** List row: avatar, name, lineage, years, badges. */
export function personRow(person, { href = null, meta = null, trailing = null } = {}) {
  if (!person) return null;
  const link = href === null ? `#/p/${encodeURIComponent(person.id)}` : href;
  const lin = lineageOf(person);
  const y = yearsOf(person);
  return h(link ? 'a' : 'div', { class: 'list-item person-row', href: link || undefined },
    avatar(person),
    h('span', { class: 'person-row-main' },
      h('span', { class: 'person-row-title' }, nameLabel(person, { other: true }), ...badges(person, { compact: true })),
      lin && lin !== nameOf(person) ? bdi(lin, { class: 'person-row-lineage muted small' }) : null,
      (y || meta) ? h('span', { class: 'person-row-meta muted small' }, y, y && meta ? ' · ' : '', meta) : null),
    trailing);
}

/** wa.me link. `number` digits only (may be empty → WhatsApp asks for the recipient). */
export function whatsappUrl(text, number = '') {
  const n = String(number || '').replace(/[^0-9]/g, '');
  return `https://wa.me/${n}?text=${encodeURIComponent(text)}`;
}

/** Owner's display name for the current language. */
export function ownerName() {
  const n = store.config?.owner?.name;
  return (n && (n[lang()] || n.en || n.ar)) || t('app.title');
}

/** Section header with optional trailing actions. */
export function sectionTitle(text, ...actions) {
  return h('div', { class: 'section-title' }, h('h2', null, text), actions.length ? h('div', { class: 'section-actions' }, actions) : null);
}

export function emptyState(title, text = '', action = null) {
  return h('div', { class: 'empty-state' }, h('h2', null, title), text ? h('p', { class: 'muted' }, text) : null, action);
}

export function spinner(label = t('common.loading')) {
  return h('div', { class: 'loading-row', attrs: { role: 'status' } }, h('span', { class: 'spinner', attrs: { 'aria-hidden': 'true' } }), h('span', null, label));
}

export { icon };
