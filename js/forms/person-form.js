// Person form (docs/SPEC.md §7.4): add a new person or correct an existing one.
//
//   const form = personForm({ mode: 'add' | 'edit', person, context });
//   form.el          the form element (mount it inside a dialog body)
//   form.validate({ focus = true })
//                    → add:  { ok, value: PersonInput, lineage, warnings }   (lineage: see below, or null)
//                      edit: { ok, set, before, warnings }       (set = only the changed paths)
//                      not ok: { ok: false, errors: [message] }  (errors are also shown inline; the first error
//                      field is focused unless focus is false)
//   form.focus()     focus the first useful field
//   form.peek()      current name-ish values without validating ({ ar, en, nickname, gender }) for duplicate checks
//   form.setGender(g) set 'm' | 'f' from outside (e.g. the other parent of a father + mother pair); no onGenderChange
//   form.isBlank()   add mode: nothing typed yet (no name, kunya, family name, lineage, year; living) — the gender
//                    alone does not count (it may be preset)
//
// context = {
//   relation: 'child' | 'spouse' | 'parent' | 'sibling' | '' — words the gender choice (son/daughter, husband/wife…)
//   gender: 'm' | 'f'          fixed gender (the choice is hidden), e.g. "add a mother"
//   defaultGender: 'm' | 'f'   pre-selected but changeable
//   onGenderChange(g)          called when the visitor picks the gender
//   lineage: boolean           add mode: «+ إضافة اسم الأب والجد والعائلة» under the given name — only where the new
//                              person's father is not implied by the relation (a spouse, a parent; never a child or
//                              a sibling). Opens father, grandfather and family name (the family-name field moves
//                              into it); validate() then returns lineage = { father, grandfather, family, fatherId? }
//                              for core/lineage.js lineageOps. A typed father who matches someone in the tree is
//                              offered as «هل الأب أحد هؤلاء؟» → fatherId (never linked silently) — see
//                              fatherMatches below: only once a grandfather or a family name is typed too. The
//                              given-name hint then no longer says the father's name comes from the tree.
//   lineageExclude: Set<id>    people who can never be that father (the person the dialog is about, their
//                              ancestors and descendants…)
//   admin: boolean             show the photo URL field (default: ?admin=1 in the URL or the #/admin route)
//   compact: boolean           hide the "more details" disclosure (quick add)
//   brief: boolean             add mode, one of several people added at once: only the name (+ lineage «+»), gender,
//                              living / passed away, the birth date (year, or the full date through the publishing
//                              choice) and the death date — no family name / kunya section or "more details"
//                              (privacy stays the default). The family name is then typed in the lineage «+» only,
//                              and removing the «+» empties it as well.
// }
//
//   fatherMatches(graph, lineage, {exclude, limit}) → men in the tree who may be the typed father (pure; also used
//                              by the wizard's «+»).
//   fatherWives(graph, fatherId, exclude) → the wives of a father picked from the tree: the mother to choose with
//                              him (one wife: chosen by default, «أمّ أخرى أو غير مذكورة» to change; several: «من هي
//                              الأم؟» with «غير مذكورة»; validate() then requires an answer) → lineage.motherId.
//   lineageContradicts(graph, person, lineage) → does the tree say this person has another father / grandfather /
//                              family name than the typed lineage? ("Is it one of these?" leaves such people out.)
//   treeSurnameEnglish(ar)    the English the tree already uses for this Arabic family name ('' if none) — the family
//                              name's automatic English prefers it (core/translit.js surnameSpellings).
//
// Auto English: the English name/surname/nickname fills itself from the Arabic (translit.js) until someone edits
// it; on save the English is included only when it differs from the automatic spelling.
// Privacy: living people default to "year only"; minors cannot publish the full date and their personal details
// (place of birth, occupation, bio, photo) are hidden.  Never inserts user data as HTML.
import { h, icon } from '../dom.js';
import { t, register, lang, intlLocale } from '../i18n.js';
import { store } from '../store.js';
import { whatsappUrl, ownerName, lineageOf, avatar, nameLabel, yearsOf, nameOf } from '../ui.js';
import { transliterate, surnameSpellings, knownSurnameEnglish } from '../core/translit.js';
import { looksLikeFullName, splitFullName, autoKunya, skeletonKey, familyName } from '../core/names.js';
import {
  toAsciiDigits, isValidDate, isValidHijri, hijriToGregorian, gregorianToHijri, isMinor,
  HIJRI_MONTHS, LEVANTINE_MONTHS, getMonthNames, yearOf,
} from '../core/dates.js';
import { normalizePerson, LIMITS } from '../core/schema.js';

register({
  en: {
    'pf.givenName': 'First name only',
    'pf.givenNameHint': 'For example: Muhammad, Abdullah, Nour Al-Din. The father’s and family names come from the tree.',
    'pf.arabic': 'Arabic',
    'pf.english': 'English',
    'pf.autoHint': 'Automatic spelling — correct it if needed',
    'pf.fullNameDetected': 'This looks like a full name. Only the first name is needed here: “{given}”.',
    'pf.fullNameFather': 'The father’s name ({father}) comes from the person this entry is linked to.',
    'pf.fullNameFamily': 'The family name ({family}) belongs in the “Family name” field.',
    'pf.useGiven': 'Keep only “{given}”',
    'pf.useGivenFamily': 'Keep “{given}” and move “{family}” to the family name',
    'pf.fullNameLin': 'The father’s, grandfather’s and family names go under the button below.',
    'pf.ns.unknown': 'The name is not known',
    'pf.ns.withheld': 'Prefer not to publish the name',
    'pf.nsHint': 'The tree will show a polite description instead, such as “Wife of Muhammad Hassan”, or the nickname if one is given.',
    'pf.nameRequired': 'Please write the first name, or tick “The name is not known”.',
    'pf.g.child': 'Son or daughter?',
    'pf.g.spouse': 'Husband or wife?',
    'pf.g.parent': 'Father or mother?',
    'pf.g.sibling': 'Brother or sister?',
    'pf.g.self': 'Male or female?',
    'pf.g.child.m': 'Son', 'pf.g.child.f': 'Daughter',
    'pf.g.spouse.m': 'Husband', 'pf.g.spouse.f': 'Wife',
    'pf.g.parent.m': 'Father', 'pf.g.parent.f': 'Mother',
    'pf.g.sibling.m': 'Brother', 'pf.g.sibling.f': 'Sister',
    'pf.g.self.m': 'Male', 'pf.g.self.f': 'Female',
    'pf.genderRequired': 'Please choose one.',
    'pf.surname': 'Family name',
    'pf.surnameHint': 'As the family writes it, e.g. Alam, Al-Harbi. For someone who married into the family: the rest of their full name.',
    'pf.nickname': 'Nickname or kunya',
    'pf.nicknamePh': 'Abu Khalid',
    'pf.nicknameHint': 'Optional — how the family knows them.',
    'pf.nicknameAuto': 'Shown automatically as “{k}” (from the eldest son, or daughter) unless something else is written here.',
    'pf.hideKunya': 'Don’t show a kunya',
    'pf.hideKunyaHint': 'No kunya appears beside the name — neither the one written here nor the automatic one. Search still finds a kunya written here.',
    'pf.life': 'Living or passed away?',
    'pf.living': 'Living',
    'pf.deceased': 'Passed away',
    'pf.birth': 'Year of birth',
    'pf.death': 'Year of death',
    'pf.dateHint': 'An approximate year is fine.',
    'pf.month': 'Month (optional)',
    'pf.day': 'Day (optional)',
    'pf.monthNone': 'Month —',
    'pf.dayNone': 'Day —',
    'pf.approx': 'Approximate',
    'pf.calendar': 'Calendar',
    'pf.cal.g': 'AD',
    'pf.cal.h': 'AH',
    'pf.cal.gLong': 'Gregorian calendar',
    'pf.cal.hLong': 'Hijri calendar',
    'pf.yearPh': 'e.g. {y}',
    'pf.err.year': 'Please write the year in 4 digits, e.g. {y}.',
    'pf.err.future': 'This year has not come yet.',
    'pf.err.day': 'This day does not exist in that month.',
    'pf.err.deathBeforeBirth': 'The year of death is before the year of birth.',
    'pf.birthPlace': 'Place of birth',
    'pf.deathPlace': 'Place of death',
    'pf.placePh': 'e.g. Makkah',
    'pf.privacy': 'What to publish of the birth date',
    'pf.priv.full': 'Full date',
    'pf.priv.year': 'Year only',
    'pf.priv.hidden': 'Nothing',
    'pf.privHint': 'For living relatives only the year is published by default — everything on this site can be seen by anyone on the internet.',
    'pf.privMinor': 'Under 18: the full birth date and personal details (place, work, bio, photo) are not published.',
    'pf.more': 'More details (optional)',
    'pf.occupation': 'Work or profession',
    'pf.occupationPh': 'e.g. teaching, medicine, trade',
    'pf.bio': 'A few words',
    'pf.bioHint': 'Memories, achievements, what the family remembers. Please keep private matters out.',
    'pf.photo': 'Photo',
    'pf.photoSend': 'Send the photo to {owner} on WhatsApp',
    'pf.photoHint': 'Photos are added by {owner} after review.',
    'pf.photoText': 'A photo for {name} on the family tree: {link}',
    'pf.photoUrl': 'Photo address (owner only)',
    'pf.err.photo': 'Use an https:// link or photos/<id>.jpg',
    'pf.tooLong': 'This is too long (at most {n} characters).',
    'pf.minorNote': 'Personal details are not published for people under 18.',
    'pf.writtenIn': 'Written in {lang}',
    'pf.langAr': 'Arabic',
    'pf.langEn': 'English',
    // Lineage «+» (father, grandfather and family name typed with the new person)
    'pf.lineageAdd': 'Add father, grandfather and family name',
    'pf.lineageFather': 'Father’s name',
    'pf.lineageGrandfather': 'Grandfather’s name',
    'pf.lineageHint': 'The father and the grandfather (the father’s line) are added as people of their own. Gender, birth date and living or passed away below are for this person only.',
    'pf.lineageLinkedHint': 'This person is added as his son or daughter; the rest of the lineage comes from the tree.',
    'pf.lineageFamilyHint': 'Recorded for this person, the father and the grandfather.',
    'pf.lineageRemove': 'Remove father and grandfather',
    'pf.lineageRemoveAll': 'Remove father, grandfather and family name',
    'pf.givenNameHintLin': 'For example: Muhammad, Abdullah, Nour Al-Din.',
    'pf.lineageGap': 'Please write the father’s name first, or remove the grandfather’s.',
    'pf.lineageMatchTitle': 'Is the father one of these?',
    'pf.lineageMatchLead': 'If he is already in the tree, linking to him avoids a second record.',
    'pf.lineageMatchYes': 'Yes, it is him',
    'pf.lineageMatchNo': 'No, none of them',
    'pf.lineageChosen': 'Father (already in the tree)',
    'pf.lineageChange': 'Change',
    'pf.lineageMother': 'Mother',
    'pf.lineageMotherAsk': 'Who is the mother?',
    'pf.lineageMotherOther': 'Another mother, or not listed',
    'pf.lineageMotherNone': 'Not listed',
    'pf.lineageMotherRequired': 'Please choose the mother, or “Not listed”.',
    'pf.useLineage': 'Split it into father, grandfather and family name',
  },
  ar: {
    'pf.givenName': 'الاسم الأول فقط',
    'pf.givenNameHint': 'مثال: محمد، عبد الله، نور الدين. اسم الأب واسم العائلة يأتيان من الشجرة تلقائياً.',
    'pf.arabic': 'بالعربية',
    'pf.english': 'بالإنجليزية',
    'pf.autoHint': 'كتابة تلقائية — يمكن تصحيحها',
    'pf.fullNameDetected': 'يبدو أن هذا اسم كامل، والمطلوب هنا الاسم الأول فقط: «{given}».',
    'pf.fullNameFather': 'اسم الأب ({father}) يُؤخذ من الشخص المرتبط به في الشجرة.',
    'pf.fullNameFamily': 'واسم العائلة ({family}) مكانه حقل «اسم العائلة».',
    'pf.useGiven': 'الاكتفاء بـ«{given}»',
    'pf.useGivenFamily': 'الاكتفاء بـ«{given}» ونقل «{family}» إلى اسم العائلة',
    'pf.fullNameLin': 'ويُكتب اسم الأب والجد والعائلة بالزر أدناه.',
    'pf.ns.unknown': 'الاسم غير معروف',
    'pf.ns.withheld': 'تفضيل عدم نشر الاسم',
    'pf.nsHint': 'ستعرض الشجرة بدلاً منه وصفاً لائقاً مثل «زوجة محمد حسن»، أو الكنية إن وُجدت.',
    'pf.nameRequired': 'يُرجى كتابة الاسم الأول، أو تحديد خيار «الاسم غير معروف».',
    'pf.g.child': 'ابن أم ابنة؟',
    'pf.g.spouse': 'زوج أم زوجة؟',
    'pf.g.parent': 'والد أم والدة؟',
    'pf.g.sibling': 'أخ أم أخت؟',
    'pf.g.self': 'ذكر أم أنثى؟',
    'pf.g.child.m': 'ابن', 'pf.g.child.f': 'ابنة',
    'pf.g.spouse.m': 'زوج', 'pf.g.spouse.f': 'زوجة',
    'pf.g.parent.m': 'الأب', 'pf.g.parent.f': 'الأم',
    'pf.g.sibling.m': 'أخ', 'pf.g.sibling.f': 'أخت',
    'pf.g.self.m': 'ذكر', 'pf.g.self.f': 'أنثى',
    'pf.genderRequired': 'يُرجى الاختيار.',
    'pf.surname': 'اسم العائلة',
    'pf.surnameHint': 'كما تكتبه العائلة، مثل: عالم، الحربي. ولمن دخل العائلة بالزواج: بقية اسمه الكامل.',
    'pf.nickname': 'الكنية أو اللقب',
    'pf.nicknamePh': 'أبو خالد، أم خالد، الحاج',
    'pf.nicknameHint': 'اختياري — الاسم الذي تعرفه به العائلة.',
    'pf.nicknameAuto': 'تظهر تلقائياً «{k}» (من الابن الأكبر، أو البنت) ما لم يُكتب هنا غيرها.',
    'pf.hideKunya': 'إخفاء الكنية',
    'pf.hideKunyaHint': 'لا تظهر بجانب الاسم أيّ كنية، لا المكتوبة هنا ولا التلقائية. ويبقى البحث بالكنية المكتوبة هنا ممكناً.',
    'pf.life': 'على قيد الحياة أم في ذمّة الله؟',
    'pf.living': 'على قيد الحياة',
    'pf.deceased': 'في ذمّة الله',
    'pf.birth': 'سنة الميلاد',
    'pf.death': 'سنة الوفاة',
    'pf.dateHint': 'تكفي سنة تقريبية.',
    'pf.month': 'الشهر (اختياري)',
    'pf.day': 'اليوم (اختياري)',
    'pf.monthNone': 'الشهر —',
    'pf.dayNone': 'اليوم —',
    'pf.approx': 'تقريبي',
    'pf.calendar': 'التقويم',
    'pf.cal.g': 'م',
    'pf.cal.h': 'هـ',
    'pf.cal.gLong': 'التقويم الميلادي',
    'pf.cal.hLong': 'التقويم الهجري',
    'pf.yearPh': 'مثال: {y}',
    'pf.err.year': 'يُرجى كتابة السنة بأربعة أرقام، مثل {y}.',
    'pf.err.future': 'هذه السنة لم تأتِ بعد.',
    'pf.err.day': 'هذا اليوم غير موجود في ذلك الشهر.',
    'pf.err.deathBeforeBirth': 'سنة الوفاة قبل سنة الميلاد.',
    'pf.birthPlace': 'مكان الميلاد',
    'pf.deathPlace': 'مكان الوفاة',
    'pf.placePh': 'مثال: مكة المكرمة',
    'pf.privacy': 'ما يُنشر من تاريخ الميلاد',
    'pf.priv.full': 'التاريخ كاملاً',
    'pf.priv.year': 'السنة فقط',
    'pf.priv.hidden': 'لا شيء',
    'pf.privHint': 'للأحياء تُنشر السنة فقط افتراضياً، فكل ما في هذا الموقع يستطيع أي شخص على الإنترنت رؤيته.',
    'pf.privMinor': 'لمن هم دون 18 سنة: لا يُنشر تاريخ الميلاد كاملاً ولا التفاصيل الشخصية (المكان والعمل والنبذة والصورة).',
    'pf.more': 'تفاصيل إضافية (اختيارية)',
    'pf.occupation': 'العمل أو المهنة',
    'pf.occupationPh': 'مثال: التعليم، الطب، التجارة',
    'pf.bio': 'نبذة قصيرة',
    'pf.bioHint': 'ذكريات وإنجازات وما تحفظه العائلة، مع إبقاء الأمور الخاصة بعيداً عن الموقع.',
    'pf.photo': 'الصورة',
    'pf.photoSend': 'إرسال الصورة إلى {owner} عبر واتساب',
    'pf.photoHint': 'يضيف {owner} الصور بعد مراجعتها.',
    'pf.photoText': 'صورة لـ{name} في شجرة العائلة: {link}',
    'pf.photoUrl': 'رابط الصورة (للمشرف فقط)',
    'pf.err.photo': 'يُرجى استخدام رابط يبدأ بـ https:// أو photos/<id>.jpg',
    'pf.tooLong': 'النص أطول من المسموح (الحد الأقصى {n} حرفاً).',
    'pf.minorNote': 'لا تُنشر التفاصيل الشخصية لمن هم دون 18 سنة.',
    'pf.writtenIn': 'بـ{lang}',
    'pf.langAr': 'العربية',
    'pf.langEn': 'الإنجليزية',
    'pf.lineageAdd': 'إضافة اسم الأب والجد والعائلة',
    'pf.lineageFather': 'اسم الأب',
    'pf.lineageGrandfather': 'اسم الجد',
    'pf.lineageHint': 'يُضاف الأب والجد (من جهة الأب) كلٌّ في سجلّ مستقل، أمّا الجنس وتاريخ الميلاد والحياة أو الوفاة أدناه فلهذا الشخص وحده.',
    'pf.lineageLinkedHint': 'يُضاف هذا الشخص ابناً أو ابنةً له، ويأتي بقية نسبه من الشجرة.',
    'pf.lineageFamilyHint': 'يُسجَّل لهذا الشخص ولأبيه وجدّه.',
    'pf.lineageRemove': 'حذف اسمَي الأب والجد',
    'pf.lineageRemoveAll': 'حذف اسم الأب والجد والعائلة',
    'pf.givenNameHintLin': 'مثال: محمد، عبد الله، نور الدين.',
    'pf.lineageGap': 'يُرجى كتابة اسم الأب أولاً، أو حذف اسم الجد.',
    'pf.lineageMatchTitle': 'هل الأب أحد هؤلاء؟',
    'pf.lineageMatchLead': 'إن كان مسجّلاً في الشجرة، فربطه به يمنع تكرار سجله.',
    'pf.lineageMatchYes': 'نعم، هو',
    'pf.lineageMatchNo': 'لا، ليس منهم',
    'pf.lineageChosen': 'الأب (من الشجرة)',
    'pf.lineageChange': 'تغيير',
    'pf.lineageMother': 'الأم',
    'pf.lineageMotherAsk': 'من هي الأم؟',
    'pf.lineageMotherOther': 'أمّ أخرى أو غير مذكورة',
    'pf.lineageMotherNone': 'غير مذكورة',
    'pf.lineageMotherRequired': 'يُرجى اختيار الأم، أو «غير مذكورة».',
    'pf.useLineage': 'توزيع الاسم على الأب والجد والعائلة',
  },
});

let seq = 0;
const uid = (s) => `pf${++seq}-${s}`;
const PHOTO_RE = /^(https:\/\/\S+|photos\/p[a-z0-9]{3,24}\.(?:jpg|webp))$/;
const trim = (s) => String(s ?? '').trim();

/** Is the owner tooling active? (?admin=1 in the URL, or the #/admin route.) */
export function isAdminMode() {
  try {
    if (/[?&]admin=1\b/.test(location.search) || /[?&]admin=1\b/.test(location.hash)) return true;
    return /^#\/admin\b/.test(location.hash);
  } catch { return false; }
}

// ---------------------------------------------------------------------------------------------------------
// Small building blocks

/** A labelled field: { el, setError(msg), control }. */
export function field({ label, control, hint = '', id = control?.id, className = '', labelTag = 'label' }) {
  const errorEl = h('div', { class: 'field-error', id: `${id}-err`, attrs: { 'aria-live': 'polite' } });
  const hintEl = hint ? h('div', { class: 'field-hint', id: `${id}-hint` }, hint) : null;
  const labelEl = label ? h(labelTag, { class: 'field-label', for: labelTag === 'label' ? id : undefined, id: `${id}-label` }, label) : null;
  const el = h('div', { class: ['field', className] }, labelEl, control, hintEl, errorEl);
  return {
    el,
    errorEl,
    hintEl,
    setError(msg) {
      errorEl.textContent = msg || '';
      el.classList.toggle('has-error', !!msg);
      el.querySelectorAll('input:not([type=checkbox]):not([type=radio]), select, textarea').forEach((c) => {
        if (msg) c.setAttribute('aria-invalid', 'true');
        else c.removeAttribute('aria-invalid');
      });
    },
  };
}

/** Segmented choice built from radio inputs. options: [{value, label, title?}] → {el, get value, set value, onChange} */
export function segmentedChoice({ name = uid('seg'), options, value = '', label = '', onChange = null, className = '' }) {
  const inputs = [];
  const el = h('div', { class: ['segmented', 'form-segmented', className], attrs: { role: 'radiogroup', 'aria-label': label || null } },
    options.map((o) => {
      const input = h('input', { type: 'radio', name, value: o.value, checked: o.value === value, disabled: !!o.disabled });
      input.addEventListener('change', () => { if (input.checked && onChange) onChange(o.value); });
      inputs.push(input);
      return h('label', { title: o.title || null, attrs: { 'aria-label': o.title || null } }, input, h('span', null, o.label));
    }));
  return {
    el,
    inputs,
    get value() { return (inputs.find((i) => i.checked) || {}).value || ''; },
    set value(v) { inputs.forEach((i) => { i.checked = i.value === v; }); },
    setDisabled(v, disabled) { inputs.forEach((i) => { if (i.value === v) { i.disabled = disabled; i.parentElement.classList.toggle('is-disabled', disabled); } }); },
  };
}

/**
 * Arabic + English inputs side by side. English auto-fills from the Arabic while untouched.
 * value() → {ar, en} where en is '' when it equals the automatic spelling.
 * `known(ar)` → a spelling already used in the tree ('' if none; family names: treeSurnameEnglish): it is filled in
 * instead of the transliteration for Arabic typed here (not for the value the field opened with), and saved as the
 * person's English, since the display would otherwise transliterate.
 */
export function bilingualInputs({ id, value = {}, kind = 'given', maxLength = LIMITS.name, placeholderAr = '', placeholderEn = '', describedBy = '', known = null }) {
  const plain = (s) => transliterate(trim(s), { kind });
  const knownOf = (s) => { if (!known || !trim(s)) return ''; try { return trim(known(trim(s))); } catch { return ''; } };
  const initialAr = trim(value.ar);
  const initialEn = trim(value.en);
  // the value the field opened with keeps its plain automatic spelling (what the site shows for it)
  const auto = (s) => (trim(s) !== initialAr ? knownOf(s) : '') || plain(s);
  let touched = !!initialEn && initialEn !== plain(initialAr);
  const ar = h('input', {
    id, class: 'input form-input-ar', type: 'text', dir: 'rtl', lang: 'ar', maxLength, autocomplete: 'off',
    placeholder: placeholderAr, attrs: { 'aria-describedby': describedBy || null, spellcheck: 'false' },
  });
  const en = h('input', {
    id: `${id}-en`, class: 'input form-input-en', type: 'text', dir: 'ltr', lang: 'en', maxLength, autocomplete: 'off',
    placeholder: placeholderEn, attrs: { autocapitalize: 'words', spellcheck: 'false', 'aria-describedby': `${id}-auto` },
  });
  ar.value = initialAr;
  en.value = initialEn || plain(initialAr);
  const autoNote = h('span', { class: 'form-auto-note small', id: `${id}-auto` }, icon('star', { size: 13 }), t('pf.autoHint'));
  const refresh = () => {
    autoNote.hidden = touched || !trim(ar.value);
    en.classList.toggle('is-auto', !touched && !!trim(ar.value));
  };
  ar.addEventListener('input', () => { if (!touched) en.value = auto(ar.value); refresh(); });
  en.addEventListener('input', () => { touched = !!trim(en.value) && trim(en.value) !== auto(ar.value); refresh(); });
  en.addEventListener('blur', () => { if (!trim(en.value)) { touched = false; en.value = auto(ar.value); refresh(); } });
  refresh();
  const el = h('div', { class: 'form-bi' },
    h('div', { class: 'form-bi-col' }, h('span', { class: 'form-lang', attrs: { 'aria-hidden': 'true' } }, t('pf.arabic')), ar),
    h('div', { class: 'form-bi-col' },
      h('label', { class: 'form-lang', for: `${id}-en` }, t('pf.english')),
      en, autoNote));
  return {
    el,
    ar,
    en,
    value() {
      const a = trim(ar.value);
      // untouched: the automatic spelling — kept with the person only when it is the tree's own (not the plain one)
      let e = touched ? trim(en.value) : auto(a);
      if (e && e === plain(a)) e = '';
      return { ar: a, en: e };
    },
    setAr(text) { ar.value = text; if (!touched) en.value = auto(text); refresh(); },
    clear() { ar.value = ''; en.value = ''; touched = false; refresh(); },
    get autoValue() { return auto(ar.value); },
    initialEn,
  };
}

/** Month names for the month select. */
function monthNames(calendar) {
  const L = lang();
  if (calendar === 'hijri') return HIJRI_MONTHS[L] || HIJRI_MONTHS.en;
  if (L === 'ar' && getMonthNames() === 'levantine') return LEVANTINE_MONTHS;
  const f = new Intl.DateTimeFormat(intlLocale(), { month: 'long', timeZone: 'UTC' });
  return Array.from({ length: 12 }, (_, i) => f.format(new Date(Date.UTC(2001, i, 1))));
}

function currentYears() {
  const now = new Date();
  const gy = now.getUTCFullYear();
  let hy = 1500;
  try { hy = Number(String(gregorianToHijri(now.toISOString().slice(0, 10))?.hijri || '').slice(0, 4)) || 1500; } catch { /* ignore */ }
  return { gy, hy };
}

function splitParts(s) {
  const m = /^(\d{1,4})(?:-(\d{2}))?(?:-(\d{2}))?$/.exec(trim(s));
  if (!m) return { y: '', m: '', d: '' };
  return { y: m[1], m: m[2] ? String(Number(m[2])) : '', d: m[3] ? String(Number(m[3])) : '' };
}
const pad2 = (n) => String(n).padStart(2, '0');

/**
 * Date input: year (numeric text, Arabic digits accepted) + optional month/day + approximate + calendar م/هـ.
 *   read() → { empty, error, date, hijri, approx, year (Gregorian year for comparisons) }
 *   setDetail(bool) shows/hides month & day (birth-date privacy "year" publishes the year only).
 */
export function dateInput({ value = {}, id = uid('date'), withApprox = true, withDetail = true, onChange = null, labelledBy = '' } = {}) {
  const cfgCal = store.config?.primaryCalendar === 'hijri' ? 'hijri' : 'gregorian';
  let cal = trim(value.hijri) ? 'hijri' : cfgCal;
  const parts = splitParts(cal === 'hijri' ? value.hijri : value.date);
  let detail = withDetail;
  const changed = () => { if (onChange) onChange(); };

  const year = h('input', {
    id, class: 'input form-year', type: 'text', inputMode: 'numeric', autocomplete: 'off', maxLength: 4, dir: 'ltr', size: 6,
    attrs: { inputmode: 'numeric', pattern: '[0-9٠-٩۰-۹]*', 'aria-describedby': `${id}-err`, 'aria-labelledby': labelledBy || null },
  });
  year.value = parts.y;
  year.addEventListener('input', () => {
    const v = toAsciiDigits(year.value).replace(/\D/g, '').slice(0, 4);
    if (v !== year.value) year.value = v;
    changed();
  });

  const month = h('select', { class: 'select form-month', attrs: { 'aria-label': t('pf.month') } });
  const day = h('select', { class: 'select form-day', attrs: { 'aria-label': t('pf.day') } });
  function fillMonths() {
    const keep = month.value;
    month.replaceChildren(h('option', { value: '' }, t('pf.monthNone')),
      ...monthNames(cal).map((n, i) => h('option', { value: String(i + 1) }, n)));
    month.value = keep;
  }
  function fillDays() {
    const keep = day.value;
    day.replaceChildren(h('option', { value: '' }, t('pf.dayNone')),
      ...Array.from({ length: cal === 'hijri' ? 30 : 31 }, (_, i) => h('option', { value: String(i + 1) }, String(i + 1))));
    day.value = keep;
  }
  fillMonths();
  fillDays();
  month.value = parts.m;
  day.value = parts.d;
  month.addEventListener('change', () => { day.disabled = !month.value; if (!month.value) day.value = ''; changed(); });
  day.addEventListener('change', changed);
  day.disabled = !month.value;

  const approx = h('input', { type: 'checkbox', checked: !!value.approx });
  approx.addEventListener('change', changed);

  const placeholder = () => {
    year.placeholder = t('pf.yearPh', { y: cal === 'hijri' ? '1385' : '1965' });
  };
  placeholder();
  const calSeg = segmentedChoice({
    label: t('pf.calendar'),
    value: cal,
    className: 'form-cal',
    options: [
      { value: 'gregorian', label: t('pf.cal.g'), title: t('pf.cal.gLong') },
      { value: 'hijri', label: t('pf.cal.h'), title: t('pf.cal.hLong') },
    ],
    onChange: (v) => { cal = v; placeholder(); fillMonths(); fillDays(); changed(); },
  });

  const detailRow = h('div', { class: 'form-date-detail' }, month, day);
  const el = h('div', { class: 'form-date' },
    h('div', { class: 'form-date-main' }, year, calSeg.el),
    detailRow,
    withApprox ? h('label', { class: 'check form-approx' }, approx, h('span', null, t('pf.approx'))) : null);
  const setDetail = (on) => { detail = !!on; detailRow.hidden = !detail; };
  setDetail(withDetail);

  function read() {
    const y = trim(year.value);
    if (!y) return { empty: true, date: '', hijri: '', approx: false, year: null };
    const { gy, hy } = currentYears();
    const n = Number(y);
    const sample = cal === 'hijri' ? '1385' : '1965';
    if (!/^\d{3,4}$/.test(y) || n < 1) return { error: t('pf.err.year', { y: sample }) };
    if ((cal === 'hijri' && n > hy) || (cal !== 'hijri' && n > gy)) return { error: t('pf.err.future') };
    let s = pad2(n).padStart(4, '0');
    if (detail && month.value) {
      s += `-${pad2(month.value)}`;
      if (day.value) s += `-${pad2(day.value)}`;
    }
    const ok = cal === 'hijri' ? isValidHijri(s) : isValidDate(s);
    if (!ok) return { error: t('pf.err.day') };
    let gYear = n;
    if (cal === 'hijri') {
      const g = hijriToGregorian(s);
      gYear = g ? yearOf(g.date) : null;
      return { empty: false, date: '', hijri: s, approx: approx.checked, year: gYear, gdate: g ? g.date : '' };
    }
    return { empty: false, date: s, hijri: '', approx: approx.checked, year: gYear, gdate: s };
  }
  return { el, year, read, setDetail, focus: () => year.focus(), get calendar() { return cal; } };
}

// ---------------------------------------------------------------------------------------------------------
// Lineage typed with a new person: «+ إضافة اسم الأب والجد والعائلة»

/** Skeleton keys of a typed {ar, en} name (Arabic, English, and the automatic English of the Arabic). */
function typedKeys(x, kind = 'given') {
  const keys = new Set();
  const add = (s) => { const k = trim(s) ? skeletonKey(s) : ''; if (k) keys.add(k); };
  if (!x) return keys;
  add(x.ar);
  add(x.en);
  if (trim(x.ar) && !trim(x.en)) add(transliterate(trim(x.ar), { kind }));
  return keys;
}
/** Skeleton keys of a recorded person's given name. */
function givenKeys(p) {
  if (!p || (p.nameStatus && p.nameStatus !== 'known')) return new Set();
  return typedKeys({ ar: p.name?.ar || '', en: p.name?.en || '' });
}
const meets = (a, b) => [...a].some((k) => b.has(k));

/**
 * People already in the tree who may be the typed father: men with the same given name (محمد = Mohamed =
 * Muhammad) AND at least one more typed part that matches what the tree knows about them — a given name alone
 * matches far too many people, so nothing is offered before a grandfather or a family name is typed. A typed
 * grandfather must be their recorded father's name; a typed family name must be their family name (inherited along
 * the father's line). A part the tree does not know (no recorded father, no family name) neither rules a man out
 * nor counts as a match. Best first. Pure: reads only `graph`. Shared by the add dialogs and the wizard.
 *   lineage { father, grandfather, family }  ({ar, en} each)   opts { exclude: Set<id>, limit }
 */
export function fatherMatches(graph, lineage, { exclude = new Set(), limit = 3 } = {}) {
  if (!graph || !lineage) return [];
  const fKeys = typedKeys(lineage.father);
  const q = trim(lineage.father?.ar) || trim(lineage.father?.en);
  if (!fKeys.size || q.length < 2) return [];
  const gKeys = typedKeys(lineage.grandfather);
  const famKeys = typedKeys(lineage.family, 'surname');
  if (!gKeys.size && !famKeys.size) return [];
  const gq = trim(lineage.grandfather?.ar) || trim(lineage.grandfather?.en);
  const seen = new Set();
  const out = [];
  const consider = (results) => {
    for (const r of results || []) {
      const p = r.person;
      if (!p || seen.has(p.id) || exclude.has(p.id)) continue;
      seen.add(p.id);
      if (p.gender && p.gender !== 'm') continue;
      if (!meets(fKeys, givenKeys(p))) continue;
      let rank = Math.min(r.score || 0, 999);
      let confirmed = false;
      if (gKeys.size) {
        const gf = graph.father(p.id);
        if (gf) {
          if (!meets(gKeys, givenKeys(gf))) continue;
          rank += 4000;
          confirmed = true;
        }
      }
      if (famKeys.size) {
        const fam = typedKeys({ ar: familyName(graph, p.id, 'ar'), en: familyName(graph, p.id, 'en') }, 'surname');
        if (fam.size) {
          if (!meets(famKeys, fam)) continue;
          rank += 2000;
          confirmed = true;
        }
      }
      if (confirmed) out.push({ p, rank });
    }
  };
  // "محمد أحمد" also finds محمد بن أحمد through the lineage index; the father's name alone covers the rest.
  if (gq) consider(graph.search(`${q} ${gq}`, { limit: 40 }));
  consider(graph.search(q, { limit: 80 }));
  return out.sort((a, b) => b.rank - a.rank).slice(0, limit).map((x) => x.p);
}

/**
 * The wives of a father picked from the tree («هل الأب أحد هؤلاء؟» → yes): the mother the new person can be placed
 * with (their marriage). Wives in `exclude` (the person a dialog is about and his line) are left out. Pure.
 */
export function fatherWives(graph, fatherId, exclude = new Set()) {
  if (!graph || !fatherId) return [];
  let list = [];
  try { list = graph.spouses(fatherId) || []; } catch { list = []; }
  const seen = new Set();
  const out = [];
  for (const s of list) {
    const w = s?.person;
    if (!w || seen.has(w.id) || exclude.has(w.id) || w.gender === 'm') continue;
    seen.add(w.id);
    out.push(w);
  }
  return out;
}

/** Skeleton keys of a family name and of each of its endings («حسن كابلي» → also «كابلي»): married-in people often
 *  keep the rest of their full name there. */
function familyKeys(x) {
  const keys = new Set();
  for (const side of ['ar', 'en']) {
    const words = trim(x?.[side]).split(/\s+/).filter(Boolean);
    // one side at a time: an Arabic ending also gives its automatic English
    for (let i = 0; i < words.length; i++) typedKeys({ [side]: words.slice(i).join(' ') }, 'surname').forEach((k) => keys.add(k));
  }
  return keys;
}

/**
 * Does the tree say `p` has another father, grandfather or family name than the lineage typed with a new person?
 * Only what the tree knows counts: no recorded father, or no family name, never contradicts. A father picked from the
 * tree (lineage.fatherId) must be p's recorded father. Family names compare by their endings too (typed «القحطاني»
 * agrees with a recorded «سعد القحطاني»). Pure: reads only `graph`.
 */
export function lineageContradicts(graph, p, lineage) {
  if (!graph || !p || !lineage || typeof lineage !== 'object') return false;
  let f = null;
  try { f = graph.father(p.id) || null; } catch { f = null; }
  const fatherId = trim(lineage.fatherId);
  if (fatherId) {
    if (f && f.id !== fatherId) return true;
  } else if (f) {
    const fk = typedKeys(lineage.father);
    const known = givenKeys(f);
    if (fk.size && known.size && !meets(fk, known)) return true;
    const gk = typedKeys(lineage.grandfather);
    const gf = gk.size ? graph.father(f.id) : null;
    const gKnown = givenKeys(gf);
    if (gf && gKnown.size && !meets(gk, gKnown)) return true;
  }
  const famTyped = familyKeys(lineage.family);
  if (famTyped.size) {
    const fam = familyKeys({ ar: familyName(graph, p.id, 'ar'), en: familyName(graph, p.id, 'en') });
    if (fam.size && !meets(famTyped, fam)) return true;
  }
  return false;
}

/** The tree's own English spelling of an Arabic family name ('' if none), cached per working graph. */
let spellings = { graph: null, map: null };
export function treeSurnameEnglish(ar) {
  const graph = store.working;
  if (!graph || typeof graph.people !== 'function') return '';
  if (spellings.graph !== graph) {
    let map = new Map();
    try { map = surnameSpellings(graph.people()); } catch { map = new Map(); }
    spellings = { graph, map };
  }
  return knownSurnameEnglish(ar, spellings.map);
}

/** A person row for the lineage suggestions (same look as the dialogs' "Is it one of these?" rows). */
function matchRow(p, onPick) {
  const y = yearsOf(p);
  return h('li', { class: 'dlg-dupe' },
    h('a', { class: 'dlg-dupe-person', href: `#/p/${encodeURIComponent(p.id)}`, target: '_blank', rel: 'noopener' },
      avatar(p),
      h('span', { class: 'person-row-main' },
        nameLabel(p, { other: true }),
        h('bdi', { class: 'small muted' }, lineageOf(p)),
        y ? h('span', { class: 'small muted' }, y) : null)),
    h('button', { type: 'button', class: 'btn btn-sm dlg-dupe-yes', on: { click: () => onPick(p) } }, icon('link', { size: 16 }), t('pf.lineageMatchYes')));
}

/**
 * The lineage disclosure. `surField` (the form's family-name field) moves into it while open, so the family
 * name is typed once. → { addBtn, panel, open(), close(clear), fill({father, grandfather, family}, isAr),
 *   value() → lineage | null, check() → LINEAGE_GAP / mother-not-chosen error | null, isOpen, chosen,
 *   inputs: {father, grandfather} }
 * A father picked from the tree comes with the choice of the mother among his wives (fatherWives): one wife is
 * chosen by default («أمّ أخرى أو غير مذكورة» changes it), several are asked about («من هي الأم؟» + «غير مذكورة»).
 * `brief`: the form has no family-name section of its own (one of several people), so closing with `clear` empties
 * the family name too — it would otherwise be saved while nowhere to be seen.
 */
function lineageBlock({ surField, surBi, exclude = new Set(), brief = false }) {
  const fatherId = uid('lfather');
  const grandId = uid('lgrand');
  const fatherBi = bilingualInputs({ id: fatherId, kind: 'given', placeholderAr: 'محمد', placeholderEn: 'Muhammad' });
  const grandBi = bilingualInputs({ id: grandId, kind: 'given', placeholderAr: 'أحمد', placeholderEn: 'Ahmad' });
  const fatherField = field({ label: t('pf.lineageFather'), control: fatherBi.el, id: fatherId });
  const grandField = field({ label: t('pf.lineageGrandfather'), control: grandBi.el, id: grandId });
  const matchHost = h('div', { class: 'form-lineage-match', hidden: true, attrs: { 'aria-live': 'polite' } });
  const chosenHost = h('div', { class: 'form-lineage-chosen', hidden: true });
  const motherHost = h('div', { class: 'form-lineage-mother', hidden: true });
  const typed = h('div', { class: 'form-lineage-typed' }, fatherField.el, matchHost, grandField.el);
  const familySlot = h('div', { class: 'form-lineage-family' });
  const hint = h('p', { class: 'field-hint form-lineage-hint' }, t('pf.lineageHint'));
  const removeBtn = h('button', { type: 'button', class: 'btn btn-sm btn-ghost form-lineage-remove', on: { click: () => close(true) } },
    icon('close', { size: 16 }), h('span', null, t(brief ? 'pf.lineageRemoveAll' : 'pf.lineageRemove')));
  const panelId = uid('lineage');
  const panel = h('div', { class: 'form-lineage', id: panelId, hidden: true, attrs: { role: 'group', 'aria-label': t('pf.lineageAdd') } },
    typed, chosenHost, familySlot, hint, removeBtn);
  const addBtn = h('button', {
    type: 'button', class: 'btn btn-sm btn-ghost form-lineage-add',
    attrs: { 'aria-expanded': 'false', 'aria-controls': panelId }, on: { click: () => { open(); fatherBi.ar.focus(); } },
  }, icon('plus', { size: 16 }), h('span', null, t('pf.lineageAdd')));

  let isOpen = false;
  let chosen = null; // an existing father picked from the suggestions
  let wives = []; // his wives (the mother to choose)
  let mother = null; // undefined: not chosen yet (several wives) · null: another / not known · id: that wife
  let motherErr = null;
  let dismissedKey = '';
  let home = null; // where the family-name field lives while the panel is closed
  const surHint = surField.hintEl ? surField.hintEl.textContent : '';

  const typedValue = () => ({ father: fatherBi.value(), grandfather: grandBi.value(), family: surBi.value() });
  const keyOf = (v) => JSON.stringify([fatherBi.ar.value, fatherBi.en.value, grandBi.ar.value, grandBi.en.value, v.family.ar, v.family.en].map(trim));

  let renderedKey = null; // the typed names the suggestions were built for
  function renderMatches({ force = false } = {}) {
    const v = typedValue();
    const key = `${isOpen}|${chosen?.id || ''}|${keyOf(v)}`;
    // Rebuilt only when something changed: a blur right before a click on «نعم، هو» must not replace the button.
    if (!force && key === renderedKey) return;
    renderedKey = key;
    matchHost.replaceChildren();
    matchHost.hidden = true;
    if (!isOpen || chosen) return;
    if (keyOf(v) === dismissedKey) return;
    let list = [];
    try { list = fatherMatches(store.working, v, { exclude }); } catch { list = []; }
    if (!list.length) return;
    matchHost.append(
      h('p', { class: 'form-lineage-match-title' }, t('pf.lineageMatchTitle')),
      h('p', { class: 'small muted form-lineage-match-lead' }, t('pf.lineageMatchLead')),
      h('ul', { class: 'list dlg-dupes-list' }, list.map((p) => matchRow(p, pick))),
      h('button', { type: 'button', class: 'btn btn-sm btn-ghost form-lineage-match-no', on: { click: () => { dismissedKey = keyOf(typedValue()); renderMatches({ force: true }); fatherBi.ar.focus(); } } }, t('pf.lineageMatchNo')));
    matchHost.hidden = false;
  }
  let timer = null;
  const soon = () => { clearTimeout(timer); timer = setTimeout(renderMatches, 450); };
  for (const inp of [fatherBi.ar, fatherBi.en, grandBi.ar, grandBi.en, surBi.ar, surBi.en]) inp.addEventListener('input', soon);
  fatherBi.ar.addEventListener('input', () => fatherField.setError(''));
  fatherBi.ar.addEventListener('blur', () => { clearTimeout(timer); renderMatches(); });

  /** «الأم» (one wife, chosen) / «من هي الأم؟» (several): his wives, then another / not known. */
  function renderMother() {
    motherHost.replaceChildren();
    motherErr = null;
    motherHost.hidden = !chosen || !wives.length;
    if (motherHost.hidden) return;
    const several = wives.length > 1;
    const name = uid('lmother');
    const errEl = h('div', { class: 'field-error', attrs: { 'aria-live': 'polite' } });
    const options = [
      ...wives.map((w) => ({ value: w.id, label: lineageOf(w) || nameOf(w), lead: avatar(w, { size: 'sm' }) })),
      { value: '', label: t(several ? 'pf.lineageMotherNone' : 'pf.lineageMotherOther') },
    ];
    const set = h('fieldset', { class: 'dlg-choices form-lineage-mother-choices' },
      h('legend', null, t(several ? 'pf.lineageMotherAsk' : 'pf.lineageMother')),
      options.map((o) => {
        const input = h('input', { type: 'radio', name, value: o.value, checked: o.value ? mother === o.value : mother === null });
        input.addEventListener('change', () => {
          if (!input.checked) return;
          mother = o.value || null;
          errEl.textContent = '';
          set.classList.remove('has-error');
        });
        return h('label', { class: 'dlg-choice' }, input, o.lead || null,
          h('span', { class: 'dlg-choice-text' }, h('bdi', { class: 'dlg-choice-label' }, o.label)));
      }),
      errEl);
    motherErr = (msg) => { errEl.textContent = msg || ''; set.classList.toggle('has-error', !!msg); };
    motherHost.append(set);
  }
  function pick(p) {
    chosen = p;
    fatherField.setError('');
    const y = yearsOf(p);
    wives = fatherWives(store.working, p.id, exclude);
    mother = wives.length === 1 ? wives[0].id : wives.length ? undefined : null;
    chosenHost.replaceChildren(h('div', { class: 'dlg-chosen form-lineage-chosen-card' },
      avatar(p, { size: 'sm' }),
      h('div', { class: 'dlg-target-text' },
        h('span', { class: 'small muted dlg-target-caption' }, t('pf.lineageChosen')),
        nameLabel(p, { other: false }),
        h('span', { class: 'small muted' }, h('bdi', null, lineageOf(p)), y ? ` · ${y}` : '')),
      h('button', { type: 'button', class: 'btn btn-sm btn-ghost', on: { click: unpick } }, t('pf.lineageChange'))),
    motherHost);
    renderMother();
    chosenHost.hidden = false;
    typed.hidden = true;
    hint.textContent = t('pf.lineageLinkedHint');
    if (surField.hintEl) surField.hintEl.hidden = true; // the family name is then this person's only
    renderMatches();
    chosenHost.querySelector('button')?.focus();
  }
  function unpick() {
    chosen = null;
    wives = [];
    mother = null;
    chosenHost.hidden = true;
    chosenHost.replaceChildren();
    typed.hidden = false;
    hint.textContent = t('pf.lineageHint');
    if (surField.hintEl) surField.hintEl.hidden = false;
    renderMatches();
    fatherBi.ar.focus();
  }
  function open() {
    if (isOpen) return;
    isOpen = true;
    home = { parent: surField.el.parentNode, next: surField.el.nextSibling };
    familySlot.append(surField.el);
    if (surField.hintEl) surField.hintEl.textContent = t('pf.lineageFamilyHint');
    panel.hidden = false;
    addBtn.hidden = true;
    addBtn.setAttribute('aria-expanded', 'true');
    renderMatches();
  }
  /** Close; with `clear` the father and grandfather are emptied (the family name stays, back in its place — except in
   *  a brief form, where that place is hidden: there it is emptied too). */
  function close(clear = true) {
    if (!isOpen) return;
    isOpen = false;
    if (clear) {
      fatherBi.clear(); grandBi.clear(); chosen = null; wives = []; mother = null; chosenHost.hidden = true; chosenHost.replaceChildren(); typed.hidden = false; hint.textContent = t('pf.lineageHint');
      if (brief) surBi.clear();
    }
    fatherField.setError('');
    if (home?.parent) home.parent.insertBefore(surField.el, home.next && home.next.parentNode === home.parent ? home.next : null);
    if (surField.hintEl) { surField.hintEl.textContent = surHint; surField.hintEl.hidden = false; }
    panel.hidden = true;
    addBtn.hidden = false;
    addBtn.setAttribute('aria-expanded', 'false');
    matchHost.hidden = true;
    addBtn.focus();
  }
  /** Fill from a split full name (only the empty fields; `isAr` picks the Arabic or the English inputs). */
  function fill({ father = '', grandfather = '', family = '' } = {}, isAr = true) {
    open();
    const put = (bi, v) => { if (!v) return; if (isAr) { if (!trim(bi.ar.value)) bi.setAr(v); } else if (!trim(bi.en.value)) { bi.en.value = v; bi.en.dispatchEvent(new Event('input')); } };
    put(fatherBi, father);
    put(grandBi, grandfather);
    put(surBi, family);
    renderMatches();
  }
  function value() {
    if (!isOpen) return null;
    const v = typedValue();
    const out = { father: v.father, grandfather: v.grandfather, family: v.family };
    if (chosen) {
      out.fatherId = chosen.id;
      if (mother) out.motherId = mother;
      delete out.father; delete out.grandfather;
    }
    return out;
  }
  /** LINEAGE_GAP (a grandfather without a father) → error on the father field; a father from the tree with several
   *  wives and no mother chosen → error on that choice. */
  function check() {
    fatherField.setError('');
    if (motherErr) motherErr('');
    if (isOpen && chosen && wives.length > 1 && mother === undefined) {
      if (motherErr) motherErr(t('pf.lineageMotherRequired'));
      return { msg: t('pf.lineageMotherRequired'), focusEl: motherHost.querySelector('input') };
    }
    if (!isOpen || chosen) return null;
    const v = typedValue();
    const has = (x) => !!(x.ar || x.en);
    if (has(v.grandfather) && !has(v.father)) {
      fatherField.setError(t('pf.lineageGap'));
      return { msg: t('pf.lineageGap'), focusEl: fatherBi.ar };
    }
    return null;
  }
  return {
    addBtn, panel, open, close, fill, value, check,
    get isOpen() { return isOpen; },
    get chosen() { return chosen; },
    inputs: { father: fatherBi, grandfather: grandBi },
  };
}

// ---------------------------------------------------------------------------------------------------------
// The form

const GENDER_CONTEXTS = ['child', 'spouse', 'parent', 'sibling'];

export function personForm({ mode = 'add', person = null, context = {} } = {}) {
  const isAdd = mode !== 'edit';
  const p = normalizePerson(person || { id: '' });
  const rel = GENDER_CONTEXTS.includes(context.relation) ? context.relation : 'self';
  const fixedGender = context.gender === 'm' || context.gender === 'f' ? context.gender : '';
  const admin = context.admin ?? isAdminMode();
  const L = lang();
  const femaleDefault = store.config?.privacyDefaults?.femaleNameStatus || 'known';
  const brief = isAdd && !!context.brief;

  const state = {
    nameStatus: isAdd ? 'known' : (p.nameStatus || 'known'),
    nsTouched: !isAdd,
    gender: fixedGender || p.gender || context.defaultGender || '',
    deceased: !!p.deceased,
    privacy: initialPrivacy(p, isAdd),
    // Untouched privacy follows life status; in edit mode an untouched value is only sent with a birth-date change.
    privTouched: false,
    minor: false,
  };
  if (isAdd && state.gender === 'f' && femaleDefault !== 'known') state.nameStatus = femaleDefault;

  // --- name --------------------------------------------------------------------------------------------
  const nameId = uid('name');
  const nameBi = bilingualInputs({
    id: nameId, value: p.nameStatus === 'known' ? p.name : {}, kind: 'given', maxLength: LIMITS.name,
    placeholderAr: 'محمد', placeholderEn: 'Muhammad', describedBy: `${nameId}-hint`,
  });
  const fullNameBox = h('div', { class: 'notice notice-info form-fullname', hidden: true, attrs: { role: 'status' } });
  const nsUnknown = h('input', { type: 'checkbox', checked: state.nameStatus === 'unknown' });
  const nsWithheld = h('input', { type: 'checkbox', checked: state.nameStatus === 'withheld' });
  const nsHint = h('p', { class: 'field-hint form-ns-hint' }, t('pf.nsHint'));
  const nameInputs = h('div', { class: 'form-name-inputs' }, nameBi.el, fullNameBox);
  // The lineage «+» sits right under the given name (outside nameInputs: a father can be known when the name is not).
  const lineageHost = h('div', { class: 'form-lineage-host' });
  const nameField = field({
    // With the lineage «+» right below, the father's and family names are typed there, not taken from the tree.
    label: t('pf.givenName'), id: nameId, hint: t(isAdd && context.lineage ? 'pf.givenNameHintLin' : 'pf.givenNameHint'),
    control: h('div', { class: 'form-name' },
      nameInputs,
      lineageHost,
      h('div', { class: 'form-ns' },
        h('label', { class: 'check' }, nsUnknown, h('span', null, t('pf.ns.unknown'))),
        h('label', { class: 'check' }, nsWithheld, h('span', null, t('pf.ns.withheld')))),
      nsHint),
  });
  // move the hint right under the inputs (before the name-status options)
  if (nameField.hintEl) nameInputs.insertBefore(nameField.hintEl, fullNameBox);

  function applyNameStatus() {
    nsUnknown.checked = state.nameStatus === 'unknown';
    nsWithheld.checked = state.nameStatus === 'withheld';
    const known = state.nameStatus === 'known';
    nameInputs.hidden = !known;
    nsHint.hidden = known;
    if (!known) nameField.setError('');
  }
  nsUnknown.addEventListener('change', () => { state.nsTouched = true; state.nameStatus = nsUnknown.checked ? 'unknown' : 'known'; applyNameStatus(); });
  nsWithheld.addEventListener('change', () => { state.nsTouched = true; state.nameStatus = nsWithheld.checked ? 'withheld' : 'known'; applyNameStatus(); });

  // Rebuilt only when the typed name changed: the blur that comes right before a tap on one of its buttons must not
  // replace that button (the tap would land on nothing).
  let fullKey = null;
  function checkFullName() {
    const key = JSON.stringify([nameBi.ar.value, nameBi.en.value, surBi.ar.value, surBi.en.value, !!lin?.isOpen]);
    if (key === fullKey) return;
    fullKey = key;
    const v = trim(nameBi.ar.value) || trim(nameBi.en.value);
    fullNameBox.replaceChildren();
    if (!v || !looksLikeFullName(v)) { fullNameBox.hidden = true; return; }
    const s = splitFullName(v);
    if (!s.given) { fullNameBox.hidden = true; return; }
    const isAr = !!trim(nameBi.ar.value);
    const useGiven = () => {
      if (isAr) nameBi.setAr(s.given); else nameBi.en.value = s.given;
      fullNameBox.hidden = true;
      fullKey = null;
      nameBi.ar.focus();
    };
    const lines = [h('p', null, t('pf.fullNameDetected', { given: s.given }))];
    // With the lineage «+» the father and grandfather can be typed here, so the name is split into its fields.
    // Only up to one grandfather fits the fields: a longer chain keeps the plain hint (nothing is silently dropped).
    const split = !!(lin && s.father && s.grandfathers.length <= 1);
    if (lin) {
      // the father is not taken from the tree here: he is typed with the «+» (a longer chain than it holds: by hand)
      if (!split && (s.father || s.family)) lines.push(h('p', { class: 'small' }, t('pf.fullNameLin')));
    } else {
      if (s.father) lines.push(h('p', { class: 'small' }, t('pf.fullNameFather', { father: s.father })));
      // a brief form has no family-name field of its own to move it to
      if (s.family && !brief) lines.push(h('p', { class: 'small' }, t('pf.fullNameFamily', { family: s.family })));
    }
    const btns = h('div', { class: 'row form-fullname-actions' },
      split ? h('button', {
        type: 'button', class: 'btn btn-sm form-use-lineage',
        on: { click: () => { lin.fill({ father: s.father, grandfather: s.grandfathers[0] || '', family: s.family }, isAr); useGiven(); } },
      }, t('pf.useLineage')) : null,
      h('button', { type: 'button', class: split ? 'btn btn-sm btn-ghost' : 'btn btn-sm', on: { click: useGiven } }, t('pf.useGiven', { given: s.given })));
    const surnameEmpty = !trim(surBi.ar.value) && !trim(surBi.en.value);
    if (s.family && surnameEmpty && !split && (lin || !brief)) {
      btns.appendChild(h('button', {
        type: 'button', class: 'btn btn-sm btn-ghost',
        on: {
          click: () => {
            // with the «+», the family name goes into it (opened, so it stays in sight — also in a brief form)
            if (lin) lin.fill({ family: s.family }, isAr);
            else if (isAr) surBi.setAr(s.family); else surBi.en.value = s.family;
            useGiven();
          },
        },
      }, t('pf.useGivenFamily', { given: s.given, family: s.family })));
    }
    fullNameBox.append(icon('info'), h('div', null, ...lines, btns));
    fullNameBox.hidden = false;
  }
  nameBi.ar.addEventListener('blur', checkFullName);
  nameBi.en.addEventListener('blur', checkFullName);
  // Checked while typing (debounced) so the hint does not push the next field away at the moment of a tap.
  let fullTimer = null;
  const checkSoon = () => { clearTimeout(fullTimer); fullTimer = setTimeout(checkFullName, 650); };
  nameBi.ar.addEventListener('input', () => { nameField.setError(''); checkSoon(); });
  nameBi.en.addEventListener('input', checkSoon);

  // --- gender ------------------------------------------------------------------------------------------
  const genderLabelId = uid('gender');
  const genderSeg = segmentedChoice({
    label: t(`pf.g.${rel}`),
    value: state.gender,
    className: 'form-gender',
    options: [
      { value: 'm', label: t(`pf.g.${rel}.m`) },
      { value: 'f', label: t(`pf.g.${rel}.f`) },
    ],
    onChange: (v) => {
      applyGender(v);
      if (typeof context.onGenderChange === 'function') context.onGenderChange(v);
    },
  });
  function applyGender(v) {
    state.gender = v;
    genderField.setError('');
    if (isAdd && !state.nsTouched) {
      state.nameStatus = v === 'f' ? (femaleDefault === 'withheld' || femaleDefault === 'unknown' ? femaleDefault : 'known') : 'known';
      applyNameStatus();
    }
  }
  genderSeg.el.setAttribute('aria-labelledby', `${genderLabelId}`);
  const genderField = field({ label: t(`pf.g.${rel}`), control: genderSeg.el, id: genderLabelId, labelTag: 'div' });
  genderField.el.classList.add('form-gender-field');
  if (fixedGender) genderField.el.hidden = true;

  // --- family name & nickname --------------------------------------------------------------------------
  const surId = uid('surname');
  // A family name already spelled in English in the tree keeps that spelling (e.g. «الريس» → Al-Rayess).
  const surBi = bilingualInputs({ id: surId, value: p.surname, kind: 'surname', maxLength: LIMITS.surname, placeholderAr: 'عالم', placeholderEn: 'Alam', known: treeSurnameEnglish });
  const surField = field({ label: t('pf.surname'), control: surBi.el, id: surId, hint: t('pf.surnameHint') });
  // Lineage «+» (add mode, where the relation does not already give the father)
  const lin = isAdd && context.lineage
    ? lineageBlock({ surField, surBi, brief, exclude: context.lineageExclude instanceof Set ? context.lineageExclude : new Set() })
    : null;
  if (lin) lineageHost.append(lin.addBtn, lin.panel);
  else lineageHost.hidden = true;
  const nickId = uid('nick');
  // Without a recorded kunya the tree shows an automatic one (eldest son, else eldest daughter): show it as the
  // placeholder so it is clear what appears unless something else is typed.
  const autoK = mode === 'edit' && p.id ? { ar: autoKunya(p, 'ar', store.working), en: autoKunya(p, 'en', store.working) } : { ar: '', en: '' };
  const nickBi = bilingualInputs({ id: nickId, value: p.nickname, kind: 'given', maxLength: LIMITS.nickname, placeholderAr: autoK.ar || 'أبو خالد', placeholderEn: autoK.en || 'Abu Khalid' });
  const nickField = field({ label: t('pf.nickname'), control: nickBi.el, id: nickId, hint: autoK.ar ? t('pf.nicknameAuto', { k: lang() === 'ar' ? autoK.ar : autoK.en }) : t('pf.nicknameHint') });
  // «إخفاء الكنية»: no kunya beside the name at all (recorded or automatic) — §2.1 hideKunya.
  const hideKunyaId = uid('hidek');
  const hideKunya = h('input', { type: 'checkbox', id: hideKunyaId, class: 'form-hide-kunya-input', checked: !!p.hideKunya, attrs: { 'aria-describedby': `${hideKunyaId}-hint` } });
  const hideKunyaHint = h('p', { class: 'field-hint form-hide-kunya-hint', id: `${hideKunyaId}-hint` }, t('pf.hideKunyaHint'));
  const syncHideKunya = () => { nickField.el.classList.toggle('is-kunya-hidden', hideKunya.checked); if (nickField.hintEl) nickField.hintEl.hidden = hideKunya.checked; };
  hideKunya.addEventListener('change', syncHideKunya);
  nickField.el.append(h('div', { class: 'form-hide-kunya' },
    h('label', { class: 'check', for: hideKunyaId }, hideKunya, h('span', null, t('pf.hideKunya'))),
    hideKunyaHint));
  syncHideKunya();

  // --- life status ---------------------------------------------------------------------------------------
  const lifeId = uid('life');
  const lifeSeg = segmentedChoice({
    label: t('pf.life'),
    value: state.deceased ? 'dead' : 'alive',
    className: 'form-life',
    options: [{ value: 'alive', label: t('pf.living') }, { value: 'dead', label: t('pf.deceased') }],
    onChange: (v) => {
      state.deceased = v === 'dead';
      if (!state.privTouched) { state.privacy = state.deceased ? 'full' : 'year'; privSeg.value = state.privacy; }
      refresh();
    },
  });
  lifeSeg.el.setAttribute('aria-labelledby', lifeId);
  const lifeField = field({ label: t('pf.life'), control: lifeSeg.el, id: lifeId, labelTag: 'div' });

  // --- birth ---------------------------------------------------------------------------------------------
  const birthId = uid('birth');
  const birthInput = dateInput({ id: birthId, value: p.birth, onChange: () => { birthField.setError(''); refresh(); } });
  const birthField = field({ label: t('pf.birth'), control: birthInput.el, id: birthId, hint: t('pf.dateHint') });
  const privId = uid('privacy');
  const privSeg = segmentedChoice({
    label: t('pf.privacy'),
    value: state.privacy,
    className: 'form-privacy',
    options: ['year', 'full', 'hidden'].map((v) => ({ value: v, label: t(`pf.priv.${v}`) })),
    onChange: (v) => { state.privacy = v; state.privTouched = true; refresh(); },
  });
  privSeg.el.setAttribute('aria-labelledby', privId);
  const privNote = h('p', { class: 'field-hint form-priv-note' });
  const privField = field({ label: t('pf.privacy'), control: h('div', null, privSeg.el, privNote), id: privId, labelTag: 'div' });
  privField.el.classList.add('form-privacy-field');

  // --- death ---------------------------------------------------------------------------------------------
  const deathId = uid('death');
  const deathInput = dateInput({ id: deathId, value: p.death, onChange: () => deathField.setError('') });
  const deathField = field({ label: t('pf.death'), control: deathInput.el, id: deathId, hint: t('pf.dateHint') });
  const deathPlaceId = uid('dplace');
  const deathPlace = h('input', { id: deathPlaceId, class: 'input', type: 'text', maxLength: LIMITS.place, placeholder: t('pf.placePh'), dir: 'auto' });
  deathPlace.value = p.death.place?.[L] || '';
  const deathPlaceField = field({ label: t('pf.deathPlace'), control: deathPlace, id: deathPlaceId });
  const deathGroup = h('div', { class: 'form-group form-death' }, deathField.el, deathPlaceField.el);

  // --- more details ------------------------------------------------------------------------------------
  const birthPlaceId = uid('bplace');
  const birthPlace = h('input', { id: birthPlaceId, class: 'input', type: 'text', maxLength: LIMITS.place, placeholder: t('pf.placePh'), dir: 'auto' });
  birthPlace.value = p.birth.place?.[L] || '';
  const birthPlaceField = field({ label: t('pf.birthPlace'), control: birthPlace, id: birthPlaceId });
  const occId = uid('occ');
  const occupation = h('input', { id: occId, class: 'input', type: 'text', maxLength: LIMITS.text, placeholder: t('pf.occupationPh'), dir: 'auto' });
  occupation.value = p.occupation?.[L] || '';
  const occField = field({ label: t('pf.occupation'), control: occupation, id: occId });
  const bioId = uid('bio');
  const bio = h('textarea', { id: bioId, class: 'textarea', maxLength: LIMITS.bio, rows: 4, dir: 'auto' });
  bio.value = p.bio?.[L] || '';
  const bioField = field({ label: t('pf.bio'), control: bio, id: bioId, hint: t('pf.bioHint') });

  const photoId = uid('photo');
  let photoInput = null;
  let photoField;
  if (admin) {
    photoInput = h('input', { id: photoId, class: 'input', type: 'url', dir: 'ltr', maxLength: LIMITS.text, placeholder: 'https://… / photos/<id>.jpg' });
    photoInput.value = p.photo || '';
    photoField = field({ label: t('pf.photoUrl'), control: photoInput, id: photoId });
  } else {
    const who = p.id ? (lineageOf(p) || '') : '';
    const link = p.id ? store.siteLink(`#/p/${encodeURIComponent(p.id)}`) : store.siteLink('');
    const text = t('pf.photoText', { name: who || '…', link });
    photoField = field({
      label: t('pf.photo'), id: photoId, labelTag: 'div',
      hint: t('pf.photoHint', { owner: ownerName() }),
      control: h('a', {
        id: photoId, class: 'btn btn-sm form-photo-link', target: '_blank', rel: 'noopener',
        href: whatsappUrl(text, store.config?.owner?.whatsapp || ''),
      }, icon('whatsapp', { size: 18 }), t('pf.photoSend', { owner: ownerName() })),
    });
  }
  const minorNote = h('p', { class: 'notice notice-info form-minor-note', hidden: true }, icon('info'), h('span', null, t('pf.minorNote')));
  const moreBody = h('div', { class: 'form-more-body' }, birthPlaceField.el, occField.el, bioField.el, photoField.el);
  const hasMore = !!(birthPlace.value || occupation.value || bio.value || (admin && p.photo));
  const more = h('details', { class: 'form-more', open: !isAdd && hasMore },
    h('summary', { class: 'form-more-summary' }, icon('chevronDown', { size: 18, className: 'form-more-chevron' }), h('span', null, t('pf.more'))),
    moreBody);
  if (context.compact && !hasMore) more.hidden = true;

  // --- reactive bits -----------------------------------------------------------------------------------
  function minorNow() {
    if (state.deceased) return false;
    const b = birthInput.read();
    if (!b || b.empty || b.error || !b.gdate) return false;
    try { return isMinor({ deceased: false, privacy: 'full', birth: { date: b.gdate } }, new Date()); } catch { return false; }
  }
  function refresh() {
    state.minor = minorNow();
    deathGroup.hidden = !state.deceased;
    // A brief form keeps the publishing choice (year / full date / nothing) for the living: the full date is
    // entered through it. Only its long explanation is left out, unless it explains why a minor gets no full date.
    privField.el.hidden = state.deceased && isAdd;
    privNote.hidden = brief && !state.minor;
    // Minors: no full date, no personal details.
    privSeg.setDisabled('full', state.minor);
    if (state.minor && state.privacy === 'full') { state.privacy = 'year'; privSeg.value = 'year'; }
    privNote.textContent = state.minor ? t('pf.privMinor') : t('pf.privHint');
    birthInput.setDetail(state.deceased || state.privacy === 'full');
    more.hidden = brief || state.minor || (context.compact && !hasMore);
    minorNote.hidden = brief || !state.minor;
  }
  applyNameStatus();
  refresh();

  const namesSection = h('div', { class: 'form-section form-names-section' }, surField.el, nickField.el);
  if (brief) {
    namesSection.hidden = true;
    if (nameField.hintEl) nameField.hintEl.hidden = true;
  }
  const el = h('div', { class: ['form', 'person-form', brief ? 'is-brief' : ''], dataset: { mode: isAdd ? 'add' : 'edit' } },
    h('div', { class: 'form-section' }, nameField.el, genderField.el),
    namesSection,
    h('div', { class: 'form-section' }, lifeField.el, birthField.el, privField.el, deathGroup),
    minorNote,
    more);

  // --- validate ------------------------------------------------------------------------------------------
  function readAll() {
    const errors = [];
    const fail = (f, msg, focusEl) => { f.setError(msg); errors.push({ msg, focusEl: focusEl || f.el.querySelector('input, select, textarea') }); };
    [nameField, genderField, surField, nickField, birthField, deathField, deathPlaceField, birthPlaceField, occField, bioField, photoField, privField]
      .forEach((f) => f.setError(''));

    const ns = state.nameStatus;
    const name = ns === 'known' ? nameBi.value() : { ar: '', en: '' };
    const nick = nickBi.value();
    const sur = surBi.value();
    if (ns === 'known' && !name.ar && !name.en && !nick.ar && !nick.en) fail(nameField, t('pf.nameRequired'), nameBi.ar);
    if (name.ar.length > LIMITS.name || name.en.length > LIMITS.name) fail(nameField, t('pf.tooLong', { n: LIMITS.name }));
    if (isAdd && !state.gender) fail(genderField, t('pf.genderRequired'), genderSeg.inputs[0]);

    const b = birthInput.read();
    if (b.error) fail(birthField, b.error, birthInput.year);
    let d = null;
    if (state.deceased) {
      d = deathInput.read();
      if (d.error) fail(deathField, d.error, deathInput.year);
      else if (!b.error && b.year && d.year && d.year < b.year) fail(deathField, t('pf.err.deathBeforeBirth'), deathInput.year);
    }
    let photo = p.photo || '';
    if (photoInput) {
      photo = trim(photoInput.value);
      if (photo && !PHOTO_RE.test(photo)) fail(photoField, t('pf.err.photo'), photoInput);
    }
    if (lin) {
      const gap = lin.check();
      // shown right under the given name: report it right after the name's own errors (focus order = page order)
      if (gap) {
        const pos = errors.findIndex((e) => !nameInputs.contains(e.focusEl));
        errors.splice(pos < 0 ? errors.length : pos, 0, gap);
      }
    }
    return { errors, ns, name, nick, sur, b, d, photo };
  }

  function validate({ focus: doFocus = true } = {}) {
    const r = readAll();
    if (r.errors.length) {
      const first = r.errors[0];
      if (first.focusEl && doFocus) {
        if (more.contains(first.focusEl)) more.open = true;
        first.focusEl.focus({ preventScroll: false });
      }
      return { ok: false, errors: r.errors.map((e) => e.msg) };
    }
    const minor = state.minor;
    const bi = (o) => {
      const out = {};
      if (o.ar) out.ar = o.ar;
      if (o.en) out.en = o.en;
      return Object.keys(out).length ? out : null;
    };
    const side = (v) => (trim(v) ? { [L]: trim(v) } : null);

    if (isAdd) {
      const value = {};
      if (bi(r.name)) value.name = bi(r.name);
      if (r.ns !== 'known') value.nameStatus = r.ns;
      if (bi(r.sur)) value.surname = bi(r.sur);
      if (bi(r.nick)) value.nickname = bi(r.nick);
      if (hideKunya.checked) value.hideKunya = true;
      value.gender = state.gender;
      const birth = {};
      if (!r.b.empty) {
        if (r.b.hijri) birth.hijri = r.b.hijri; else birth.date = r.b.date;
        if (r.b.approx) birth.approx = true;
      }
      if (!minor && side(birthPlace.value)) birth.place = side(birthPlace.value);
      if (Object.keys(birth).length) value.birth = birth;
      if (state.deceased) {
        value.deceased = true;
        const death = {};
        if (r.d && !r.d.empty) {
          if (r.d.hijri) death.hijri = r.d.hijri; else death.date = r.d.date;
          if (r.d.approx) death.approx = true;
        }
        if (side(deathPlace.value)) death.place = side(deathPlace.value);
        if (Object.keys(death).length) value.death = death;
      }
      if (!minor) {
        if (side(occupation.value)) value.occupation = side(occupation.value);
        if (side(bio.value)) value.bio = side(bio.value);
        if (r.photo) value.photo = r.photo;
      }
      value.privacy = state.deceased && !state.privTouched ? 'full' : state.privacy;
      const lineage = lin ? lin.value() : null;
      return { ok: true, value, lineage, warnings: [] };
    }

    // edit: diff against the current values
    const cur = flatten(p);
    const next = { ...cur };
    next.nameStatus = r.ns;
    next['name.ar'] = r.name.ar;
    next['name.en'] = r.name.en;
    next['surname.ar'] = r.sur.ar;
    next['surname.en'] = r.sur.en;
    next['nickname.ar'] = r.nick.ar;
    next['nickname.en'] = r.nick.en;
    if (state.gender) next.gender = state.gender;
    next.deceased = state.deceased;
    next.privacy = state.privacy;

    const set = {};
    const put = (path) => { if (!same(next[path], cur[path])) set[path] = next[path]; };
    ['nameStatus', 'name.ar', 'name.en', 'surname.ar', 'surname.en', 'nickname.ar', 'nickname.en', 'gender'].forEach(put);
    if (state.privTouched) put('privacy');
    // An English spelling stored equal to the automatic one stays (it is not a change).
    for (const k of ['name', 'surname', 'nickname']) {
      if (set[`${k}.en`] === '' && cur[`${k}.ar`] === next[`${k}.ar`] && cur[`${k}.en`] === transliterate(cur[`${k}.ar`], { kind: k === 'surname' ? 'surname' : 'given' })) delete set[`${k}.en`];
    }
    if (set.nameStatus && r.ns !== 'known') { set['name.ar'] = ''; set['name.en'] = ''; if (!cur['name.ar']) delete set['name.ar']; if (!cur['name.en']) delete set['name.en']; }
    if (hideKunya.checked !== !!p.hideKunya) set.hideKunya = hideKunya.checked; // only when it changed

    dateDiff('birth', r.b, p.birth, set);
    // Privacy the visitor did not touch: a living person's changed birth date is published as the year only (the
    // default for the living); minors never keep a full date. (Choosing "full date" explicitly is sent as chosen.)
    if (!state.privTouched) {
      const birthChanged = ['birth.date', 'birth.hijri'].some((k) => set[k]);
      if ((birthChanged || minor) && !same(state.privacy, cur.privacy)) set.privacy = state.privacy;
    }
    if (state.deceased !== !!p.deceased) set.deceased = state.deceased;
    if (state.deceased && r.d) dateDiff('death', r.d, p.death, set);
    if (state.deceased && !same(trim(deathPlace.value), p.death.place?.[L] || '')) set[`death.place.${L}`] = trim(deathPlace.value);
    if (!minor) {
      if (!same(trim(birthPlace.value), p.birth.place?.[L] || '')) set[`birth.place.${L}`] = trim(birthPlace.value);
      if (!same(trim(occupation.value), p.occupation?.[L] || '')) set[`occupation.${L}`] = trim(occupation.value);
      if (!same(trim(bio.value), p.bio?.[L] || '')) set[`bio.${L}`] = trim(bio.value);
      if (photoInput && !same(r.photo, p.photo || '')) set.photo = r.photo;
    }
    const before = {};
    for (const path of Object.keys(set)) before[path] = getPath(p, path);
    return { ok: true, set, before, warnings: [] };
  }

  function peek() {
    return { ar: trim(nameBi.ar.value), en: trim(nameBi.en.value), nickname: nickBi.value(), gender: state.gender, nameStatus: state.nameStatus };
  }

  function focus() {
    if (state.nameStatus === 'known') nameBi.ar.focus();
    else if (!fixedGender && !state.gender) genderSeg.inputs[0].focus();
    else birthInput.focus();
  }

  function isBlank() {
    const typed = (bi) => !!(trim(bi.ar.value) || trim(bi.en.value));
    // The name status counts only when the visitor chose it (the female default may be "withheld").
    if ((state.nsTouched && state.nameStatus !== 'known') || state.deceased) return false;
    if (typed(nameBi) || typed(nickBi) || typed(surBi) || trim(birthInput.year.value)) return false;
    if (lin && lin.isOpen && (lin.chosen || typed(lin.inputs.father) || typed(lin.inputs.grandfather))) return false;
    return true;
  }

  /** Set the gender from outside (no onGenderChange call). */
  function setGender(v) {
    if (v !== 'm' && v !== 'f') return;
    genderSeg.value = v;
    applyGender(v);
  }

  return { el, validate, focus, peek, setGender, isBlank, lineage: lin };
}

// ---------------------------------------------------------------------------------------------------------
// helpers for the edit diff

/**
 * Birth-date privacy the form starts with. New people: "year" for the living, "full" for the deceased. Existing
 * living people start at "year" (or "hidden" when stored so) — except a full date already published with
 * privacy "full", which stays as approved; deceased people keep what is stored.
 */
function initialPrivacy(p, isAdd) {
  if (isAdd) return p.deceased ? 'full' : 'year';
  const stored = p.privacy || 'full';
  if (p.deceased) return stored;
  if (stored === 'hidden') return 'hidden';
  const detailed = /^\d{4}-\d{2}/.test(p.birth?.date || '') || /^\d{1,4}-\d{2}/.test(p.birth?.hijri || '');
  return stored === 'full' && detailed ? 'full' : 'year';
}

function getPath(obj, path) {
  let cur = obj;
  for (const k of path.split('.')) {
    if (cur === null || cur === undefined) return '';
    cur = cur[k];
  }
  if (cur === undefined || cur === null) return typeof cur === 'boolean' ? false : '';
  return cur;
}

function flatten(p) {
  const out = {};
  for (const path of ['nameStatus', 'name.ar', 'name.en', 'surname.ar', 'surname.en', 'nickname.ar', 'nickname.en', 'gender', 'privacy']) {
    out[path] = getPath(p, path);
  }
  out.hideKunya = !!p.hideKunya;
  out.deceased = !!p.deceased;
  return out;
}

const same = (a, b) => (typeof a === 'boolean' || typeof b === 'boolean' ? !!a === !!b : String(a ?? '') === String(b ?? ''));

/** Add `${which}.date|hijri|approx` changes between a dateInput reading and the stored date object. */
function dateDiff(which, r, cur, set) {
  if (!r || r.error) return;
  const curDate = cur?.date || '';
  const curHijri = cur?.hijri || '';
  if (r.empty) {
    if (curDate || curHijri) { set[`${which}.date`] = ''; if (curHijri) set[`${which}.hijri`] = ''; }
    if (cur?.approx) set[`${which}.approx`] = false;
    return;
  }
  if (r.hijri) {
    if (r.hijri !== curHijri) set[`${which}.hijri`] = r.hijri;
  } else if (curHijri || r.date !== curDate) {
    set[`${which}.date`] = r.date;
  }
  if (!!r.approx !== !!cur?.approx) set[`${which}.approx`] = !!r.approx;
}
