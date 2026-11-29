// Add my family (#/add-family?near=<pid>) — the growth flow, docs/SPEC.md §7.7.
//   Step 0 "Who are you?": (a) I'm in the tree → find me; (b) I'm not listed → find my father/mother → add me as
//          son/daughter; (c) I married into the family → find my spouse → add me as spouse.
//   Step 1 spouses of the focus person (confirm / inline rows, "+ another").
//   Step 2 children per union: inline repeatable rows [name · son/daughter · birth year م/هـ · living/deceased] on ONE
//          screen, "+ another child"; Step 3 = per child "add their family" (recursion: steps 1–2 for that child).
//   Step 4 (every path, optional): the parents of the person the steps are about (rows only for a missing father or
//          mother; "also the parent of …?" when the birth union has other children — a parent "of all of them" is
//          committed before one "only of F") and their brothers and sisters ("+ another"; the duplicate check lists the
//          ones already there, and elsewhere only a parentless namesake of F's family, who can be linked), with the
//          public-data notice.
//   Step 5 review (describe lines) → #/draft for sending.
// Lineage «+» (js/core/lineage.js) on the rows whose father the relation does not imply — spouses, parents and the
// "I married into the family" self row: father, grandfather and family name typed under the first name become records
// of their own (the male line), or the father is picked from the tree («هل الأب أحد هؤلاء؟»: forms/person-form.js
// fatherMatches, without the row's person, his ancestors, descendants and spouses) — then with the mother among his
// wives (one wife: chosen by default; several: «من هي الأم؟»); their ops follow the row's add-person op in the same
// store.addOps call. All rows of a step go in one store.addOps call on "Next". A family name typed there takes the
// English the tree already uses for it. A new father for someone whose family-name field starts with his name
// («حسن كابلي») trims it in the same save («يُحذف «حسن» من اسم العائلة …» under his row; core/lineage.js surnameTrim). "Is it one
// of these?" leaves out people the tree gives another father or family name than the row's «+».
// Every step: Skip, and "Tell {owner} on WhatsApp instead (voice notes welcome)".
// Each committed row → store.addOps immediately (progress survives reloads). Wizard state lives in module variables
// (re-renders on store events keep input); the step and who-you-are persist in sessionStorage.
// Owner mode (js/owner.js): committed rows are saved straight into the tree — the rows of a step are committed together
// on "Next" (one commit; "+ another" only checks them); temp refs then become real ids (store.realId) and the final step
// is "Done" instead of "Review & send".
import { h, icon, bdi, toast, debounce } from '../dom.js';
import { t, register, lang } from '../i18n.js';
import { store } from '../store.js';
import { nameOf, lineageOf, yearsOf, avatar, badges, ownerName, whatsappUrl, notifyAdded, ownerMode } from '../ui.js';
import { personPicker } from '../forms/picker.js';
import { fatherMatches, fatherWives, lineageContradicts, treeSurnameEnglish } from '../forms/person-form.js';
import { transliterate } from '../core/translit.js';
import { toAsciiDigits, isValidDate, isValidHijri, gregorianToHijri } from '../core/dates.js';
import { skeletonKey, searchKey, looksLikeFullName, splitFullName, familyName } from '../core/names.js';
import { lineageOps, lineageIsEmpty, fatherChain, surnameTrimOp, trimSummary, trimmedSurname } from '../core/lineage.js';
import { formatIssue } from '../core/messages.js';
import { refNames } from '../core/describe.js';
import { LIMITS, isUnionId, isTempUnionRef } from '../core/schema.js';
import { draftSummary, preDraftGraph, opIcon } from './draft.js';
import { aboutText } from '../submit.js';

register({
  en: {
    'wiz.title': 'Add my family',
    'wiz.lead': 'A few quick steps: who you are, your spouse, your children, then your parents and siblings. Each entry is kept on this device as you go — nothing is sent until you choose to.',
    'wiz.step.who': 'Who are you?',
    'wiz.step.spouses': 'Spouse',
    'wiz.step.children': 'Children',
    'wiz.step.parents': 'Parents & siblings',
    'wiz.step.review': 'Review',
    'wiz.stepOf': 'Step {n} of {total}',
    'wiz.who.lead': 'Choose what describes you, then we build the family around you.',
    'wiz.who.in': 'I am in the tree',
    'wiz.who.inHint': 'Find my name, then add my spouse and children',
    'wiz.who.child': 'I am not listed yet',
    'wiz.who.childHint': 'My father or mother is in the tree',
    'wiz.who.spouse': 'I married into the family',
    'wiz.who.spouseHint': 'My husband or wife is in the tree',
    'wiz.who.continueAs': 'Continue as {name}',
    'wiz.who.continueHint': 'Add your spouse and children',
    'wiz.who.findSelf': 'Your name in the tree',
    'wiz.who.findParent': 'Your father or mother in the tree',
    'wiz.who.findSpouse': 'Your husband or wife in the tree',
    'wiz.who.notFound': 'Not there? Choose “I am not listed yet”.',
    'wiz.who.childOf': 'Child of',
    'wiz.who.spouseOf': 'Married to',
    'wiz.who.otherParent': 'The other parent',
    'wiz.who.otherUnknown': 'Someone else / not listed',
    'wiz.who.yourDetails': 'Your details',
    'wiz.who.change': 'Change',
    'wiz.who.continue': 'Continue',
    'wiz.who.thatsMe': 'That is me',
    'wiz.who.isThisYou': 'Already in the tree?',
    'wiz.row.nameAr': 'Name in Arabic',
    'wiz.row.nameArPh': 'First name only, e.g. أحمد',
    'wiz.row.nameEn': 'Name in English',
    'wiz.row.nameEnPh': 'English spelling',
    'wiz.row.autoHint': 'English filled in automatically — it can be corrected.',
    'wiz.row.year': 'Birth year',
    'wiz.row.yearPh': 'Year',
    'wiz.row.cal': 'Calendar',
    'wiz.row.cal.g': 'AD',
    'wiz.row.cal.h': 'AH',
    'wiz.row.son': 'Son',
    'wiz.row.daughter': 'Daughter',
    'wiz.row.husband': 'Husband',
    'wiz.row.wife': 'Wife',
    'wiz.row.brother': 'Brother',
    'wiz.row.sister': 'Sister',
    'wiz.row.male': 'Male',
    'wiz.row.female': 'Female',
    'wiz.row.genderLabel': 'Gender',
    'wiz.row.lifeLabel': 'Living or deceased',
    'wiz.row.living.m': 'Living',
    'wiz.row.living.f': 'Living',
    'wiz.row.deceased.m': 'Deceased',
    'wiz.row.deceased.f': 'Deceased',
    'wiz.row.remove': 'Remove this row',
    'wiz.row.number': 'Row {n}',
    'wiz.row.errName': 'A name is needed (or remove the row).',
    'wiz.row.errGender': 'Please choose “{a}” or “{b}”.',
    'wiz.row.errYear': 'The year does not look right.',
    'wiz.row.errLong': 'The name is too long.',
    'wiz.row.fullName': 'Only the first name here — father and family names come from the tree.',
    'wiz.row.fullNameLin': 'Only the first name here — the father’s and family names go below.',
    'wiz.row.split': 'Split the name',
    'wiz.lin.add': 'Add father, grandfather and family name',
    'wiz.lin.title': 'Father, grandfather and family name',
    'wiz.lin.father': 'Father’s name',
    'wiz.lin.grandfather': 'Grandfather’s name',
    'wiz.lin.family': 'Family name',
    'wiz.lin.hint': 'The father and grandfather get pages of their own (the male line). Gender, birth year and living or deceased below are for this person only.',
    'wiz.lin.hintChosen': 'This person is placed among his children in the tree. Gender, birth year and living or deceased below are for this person only.',
    'wiz.lin.remove': 'Remove',
    'wiz.lin.removeLabel': 'Remove the father, grandfather and family name',
    'wiz.lin.errGap': 'A grandfather’s name needs the father’s name too.',
    'wiz.lin.matchTitle': 'Is the father one of these?',
    'wiz.lin.useFather': 'Yes, he is the father',
    'wiz.lin.fatherInTree': 'Father — in the tree',
    'wiz.row.nameTrim': 'The family name loses “{removed}” and becomes “{rest}”; the name stays: {name}',
    'wiz.row.nameTrim.changes': 'The family name loses “{removed}” and becomes “{rest}”; the name becomes: {name}',
    'wiz.dup.title': 'Is it one of these?',
    'wiz.dup.title.m': 'Is he one of these?',
    'wiz.dup.title.f': 'Is she one of these?',
    'wiz.dup.link': 'Yes, the same person',
    'wiz.dup.already': 'Already listed — this row can be removed.',
    'wiz.dup.linked': 'Linked to the person already in the tree.',
    'wiz.kicker.family': 'Family of',
    'wiz.kicker.nested': 'Now adding the family of',
    'wiz.spouses.title.m': '{name}’s wife',
    'wiz.spouses.title.f': '{name}’s husband',
    'wiz.spouses.title.u': '{name}’s husband or wife',
    'wiz.spouses.lead': 'People already in the tree are shown first. Add anyone missing.',
    'wiz.spouses.another.m': 'Another wife',
    'wiz.spouses.another.f': 'Another husband',
    'wiz.spouses.another.u': 'Another spouse',
    'wiz.children.title': 'Children of {name}',
    'wiz.children.lead': 'One line per child, in birth order if possible. The first name is enough; the rest is optional.',
    'wiz.children.with': 'Children of {a} and {b}',
    'wiz.children.alone': 'Children of {a}',
    'wiz.children.another': 'Another child',
    'wiz.children.addFamily.m': 'Add his family',
    'wiz.children.addFamily.f': 'Add her family',
    'wiz.children.addFamily.u': 'Add their family',
    'wiz.nestedBack': 'Back to the family of {name}',
    'wiz.parents.title': '{name}’s parents and siblings',
    'wiz.parents.lead': 'Optional — your own family, so everyone knows where you come from.',
    'wiz.parents.father': 'Father',
    'wiz.parents.mother': 'Mother',
    'wiz.parents.known': 'In the tree',
    'wiz.parents.siblings': 'Brothers and sisters',
    'wiz.parents.another': 'Add another brother or sister',
    'wiz.parents.scope.m': 'Is he also the father of {names}?',
    'wiz.parents.scope.f': 'Is she also the mother of {names}?',
    'wiz.parents.scope.union': 'Yes, of all of them',
    'wiz.parents.more': '{names} and {n} more',
    'wiz.parents.scope.only': 'Only of {name}',
    'wiz.review.title': 'Review',
    'wiz.review.lead': 'Everything in your proposal so far. Nothing has been sent yet.',
    'wiz.review.count': '{n} changes',
    'wiz.review.send': 'Review & send',
    'wiz.review.more': 'Add more',
    'wiz.review.empty': 'Nothing has been added yet.',
    'wiz.restart': 'Start over',
    'wiz.skip': 'Skip',
    'wiz.next': 'Next',
    'wiz.whatsapp': 'Tell {owner} on WhatsApp instead (voice notes welcome)',
    'wiz.reset': 'Your earlier entry is no longer in the proposal, so the steps started again.',
    'wiz.removed': 'Removed from your proposal.',
    'wiz.removedMore': 'Removed, together with {n} changes that depended on it.',
    'wiz.pendingLabel': 'Remove {name} from your proposal',
    'wiz.leadOwner': 'A few quick steps: who it is about, the spouse, the children, then parents and siblings. Owner mode is on: each entry is saved straight into the tree.',
    'wiz.review.ownerTitle': 'Saved to the tree',
    'wiz.review.ownerLead': 'Everything added here was saved straight into the tree; it appears on the site within about a minute.',
    'wiz.review.ownerSaving': 'Still saving the last entries…',
    'wiz.review.ownerUnsaved': 'These changes could not be saved yet and are kept on this device:',
    'wiz.review.ownerSave': 'Review & save',
    'wiz.review.done': 'Done',
  },
  ar: {
    'wiz.title': 'إضافة عائلتي',
    'wiz.lead': 'خطوات قليلة وسريعة: من أنت، ثم الزوج أو الزوجة، ثم الأبناء، ثم الوالدان والإخوة. تُحفظ كل إضافة على هذا الجهاز أولاً بأول، ولا يُرسل شيء إلا عند اختيار الإرسال.',
    'wiz.step.who': 'من أنت؟',
    'wiz.step.spouses': 'الزواج',
    'wiz.step.children': 'الأبناء',
    'wiz.step.parents': 'الوالدان والإخوة',
    'wiz.step.review': 'المراجعة',
    'wiz.stepOf': 'الخطوة {n} من {total}',
    'wiz.who.lead': 'يكفي اختيار الوصف المناسب، ثم نبني معاً ما حوله من أفراد العائلة.',
    'wiz.who.in': 'اسمي موجود في الشجرة',
    'wiz.who.inHint': 'البحث عن اسمي ثم إضافة الزوج والأبناء',
    'wiz.who.child': 'اسمي غير موجود بعد',
    'wiz.who.childHint': 'أبي أو أمي في الشجرة',
    'wiz.who.spouse': 'صلتي بالعائلة عن طريق الزواج',
    'wiz.who.spouseHint': 'زوجي أو زوجتي في الشجرة',
    'wiz.who.continueAs': 'المتابعة باسم {name}',
    'wiz.who.continueHint': 'إضافة الزوج والأبناء',
    'wiz.who.findSelf': 'اسمك في الشجرة',
    'wiz.who.findParent': 'الأب أو الأم في الشجرة',
    'wiz.who.findSpouse': 'الزوج أو الزوجة في الشجرة',
    'wiz.who.notFound': 'لم يظهر الاسم؟ يمكن اختيار «اسمي غير موجود بعد».',
    'wiz.who.childOf': 'من أبناء',
    'wiz.who.spouseOf': 'الزواج من',
    'wiz.who.otherParent': 'الوالد الآخر',
    'wiz.who.otherUnknown': 'شخص آخر أو غير مذكور',
    'wiz.who.yourDetails': 'بياناتك',
    'wiz.who.change': 'تغيير',
    'wiz.who.continue': 'متابعة',
    'wiz.who.thatsMe': 'هذا أنا',
    'wiz.who.isThisYou': 'موجود في الشجرة مسبقاً؟',
    'wiz.row.nameAr': 'الاسم بالعربية',
    'wiz.row.nameArPh': 'الاسم الأول فقط، مثل: أحمد',
    'wiz.row.nameEn': 'الاسم بالإنجليزية',
    'wiz.row.nameEnPh': 'الكتابة بالإنجليزية',
    'wiz.row.autoHint': 'الكتابة الإنجليزية تلقائية، ويمكن تصحيحها.',
    'wiz.row.year': 'سنة الميلاد',
    'wiz.row.yearPh': 'السنة',
    'wiz.row.cal': 'التقويم',
    'wiz.row.cal.g': 'م',
    'wiz.row.cal.h': 'هـ',
    'wiz.row.son': 'ابن',
    'wiz.row.daughter': 'ابنة',
    'wiz.row.husband': 'زوج',
    'wiz.row.wife': 'زوجة',
    'wiz.row.brother': 'أخ',
    'wiz.row.sister': 'أخت',
    'wiz.row.male': 'ذكر',
    'wiz.row.female': 'أنثى',
    'wiz.row.genderLabel': 'الجنس',
    'wiz.row.lifeLabel': 'على قيد الحياة أو متوفّى',
    'wiz.row.living.m': 'حيّ',
    'wiz.row.living.f': 'حيّة',
    'wiz.row.deceased.m': 'متوفّى',
    'wiz.row.deceased.f': 'متوفّاة',
    'wiz.row.remove': 'حذف هذا السطر',
    'wiz.row.number': 'السطر {n}',
    'wiz.row.errName': 'الاسم مطلوب (أو حذف السطر).',
    'wiz.row.errGender': 'يُرجى اختيار «{a}» أو «{b}».',
    'wiz.row.errYear': 'السنة غير صحيحة.',
    'wiz.row.errLong': 'الاسم أطول من المسموح.',
    'wiz.row.fullName': 'الاسم الأول فقط هنا؛ فاسم الأب واسم العائلة يأتيان من الشجرة.',
    'wiz.row.fullNameLin': 'الاسم الأول فقط هنا؛ واسم الأب والعائلة في الخانات أدناه.',
    'wiz.row.split': 'توزيع الاسم',
    'wiz.lin.add': 'إضافة اسم الأب والجد والعائلة',
    'wiz.lin.title': 'اسم الأب والجد والعائلة',
    'wiz.lin.father': 'اسم الأب',
    'wiz.lin.grandfather': 'اسم الجد',
    'wiz.lin.family': 'اسم العائلة',
    'wiz.lin.hint': 'للأب والجد صفحة مستقلة لكلٍّ منهما (من جهة الأب). أما الجنس وسنة الميلاد والحالة أدناه فلهذا الشخص وحده.',
    'wiz.lin.hintChosen': 'يُضاف هذا الشخص إلى أبنائه في الشجرة. أما الجنس وسنة الميلاد والحالة أدناه فلهذا الشخص وحده.',
    'wiz.lin.remove': 'إزالة',
    'wiz.lin.removeLabel': 'إزالة اسم الأب والجد والعائلة',
    'wiz.lin.errGap': 'اسم الجد يحتاج إلى اسم الأب أيضاً.',
    'wiz.lin.matchTitle': 'هل الأب أحد هؤلاء؟',
    'wiz.lin.useFather': 'نعم، هو الأب',
    'wiz.lin.fatherInTree': 'الأب — في الشجرة',
    'wiz.row.nameTrim': 'يُحذف «{removed}» من اسم العائلة فيصير «{rest}»، ويبقى الاسم: {name}',
    'wiz.row.nameTrim.changes': 'يُحذف «{removed}» من اسم العائلة فيصير «{rest}»، ويصير الاسم: {name}',
    'wiz.dup.title': 'هل هو أحد هؤلاء؟',
    'wiz.dup.title.m': 'هل هو أحد هؤلاء؟',
    'wiz.dup.title.f': 'هل هي إحداهن؟',
    'wiz.dup.link': 'نعم، الشخص نفسه',
    'wiz.dup.already': 'موجود في القائمة — يمكن حذف هذا السطر.',
    'wiz.dup.linked': 'تم الربط بالشخص الموجود في الشجرة.',
    'wiz.kicker.family': 'عائلة',
    'wiz.kicker.nested': 'الآن: إضافة عائلة',
    'wiz.spouses.title.m': 'زوجة {name}',
    'wiz.spouses.title.f': 'زوج {name}',
    'wiz.spouses.title.u': 'زوج {name} أو زوجته',
    'wiz.spouses.lead': 'يظهر أولاً من هو موجود في الشجرة، ويمكن إضافة من لم يُذكر.',
    'wiz.spouses.another.m': 'زوجة أخرى',
    'wiz.spouses.another.f': 'زوج آخر',
    'wiz.spouses.another.u': 'زوج أو زوجة أخرى',
    'wiz.children.title': 'أبناء {name}',
    'wiz.children.lead': 'سطر لكل ابن أو ابنة، بترتيب الولادة إن أمكن. يكفي الاسم الأول، والباقي اختياري.',
    'wiz.children.with': 'أبناء {a} و{b}',
    'wiz.children.alone': 'أبناء {a}',
    'wiz.children.another': 'ابن أو ابنة أخرى',
    'wiz.children.addFamily.m': 'إضافة عائلته',
    'wiz.children.addFamily.f': 'إضافة عائلتها',
    'wiz.children.addFamily.u': 'إضافة عائلته',
    'wiz.nestedBack': 'العودة إلى عائلة {name}',
    'wiz.parents.title': 'الوالدان والإخوة — {name}',
    'wiz.parents.lead': 'اختياري — العائلة الأصلية، ليعرف الجميع النسب والأصل.',
    'wiz.parents.father': 'الأب',
    'wiz.parents.mother': 'الأم',
    'wiz.parents.known': 'في الشجرة',
    'wiz.parents.siblings': 'الإخوة والأخوات',
    'wiz.parents.another': 'إضافة أخ أو أخت آخر',
    'wiz.parents.scope.m': 'هل هو كذلك والد {names}؟',
    'wiz.parents.scope.f': 'هل هي كذلك والدة {names}؟',
    'wiz.parents.scope.union': 'نعم، لهم جميعاً',
    'wiz.parents.more': '{names} و{n} غيرهم',
    'wiz.parents.scope.only': 'لـ{name} فقط',
    'wiz.review.title': 'المراجعة',
    'wiz.review.lead': 'كل ما في مقترحك حتى الآن، ولم يُرسل شيء بعد.',
    'wiz.review.count': 'عدد التعديلات: {n}',
    'wiz.review.send': 'المراجعة والإرسال',
    'wiz.review.more': 'إضافة المزيد',
    'wiz.review.empty': 'لم تُضف أي معلومات بعد.',
    'wiz.restart': 'البدء من جديد',
    'wiz.skip': 'تخطّي الخطوة',
    'wiz.next': 'التالي',
    'wiz.whatsapp': 'أو التواصل مع {owner} عبر واتساب بدلاً من ذلك (الرسائل الصوتية مرحّب بها)',
    'wiz.reset': 'لم يعد إدخالك السابق موجوداً في المقترح، لذا بدأت الخطوات من جديد.',
    'wiz.removed': 'حُذف من مقترحك.',
    'wiz.removedMore': 'حُذف ومعه {n} من التعديلات المرتبطة به.',
    'wiz.pendingLabel': 'حذف {name} من مقترحك',
    'wiz.leadOwner': 'خطوات قليلة وسريعة: صاحب العائلة، ثم الزوج أو الزوجة، ثم الأبناء، ثم الوالدان والإخوة. وضع المشرف مفعّل، لذا تُحفظ كل إضافة في الشجرة مباشرة.',
    'wiz.review.ownerTitle': 'حُفظت في الشجرة',
    'wiz.review.ownerLead': 'حُفظ كل ما أُضيف هنا في الشجرة مباشرة، ويظهر في الموقع خلال دقيقة تقريباً.',
    'wiz.review.ownerSaving': 'جارٍ حفظ آخر الإضافات…',
    'wiz.review.ownerUnsaved': 'هذه التعديلات لم تُحفظ بعد، وهي باقية على هذا الجهاز:',
    'wiz.review.ownerSave': 'مراجعة وحفظ',
    'wiz.review.done': 'تم',
  },
});

// ---------------------------------------------------------------------------------------------------------------
// State

const SS_KEY = 'gft.wizard.v1';
const STEP = { WHO: 0, SPOUSES: 1, CHILDREN: 2, PARENTS: 4, REVIEW: 5 };

/** Persisted: step, path ('in' | 'child' | 'spouse'), self (person id or temp ref), anchor (parent/spouse picked),
 *  near (?near=), stack (focus ids for "add their family"). */
let W = loadState();
/** Step-0 selections before anything is committed. */
let ui = { choice: null, otherParent: undefined };
/** Uncommitted rows by group key. */
const groups = new Map();
let rowSeq = 0;
let focusRowKey = null;
let lastRoot = null;
let lastQuery = {};
/** id of the wizard input that had the focus — restored after re-renders triggered by store events. */
let lastFocusId = null;
if (typeof document !== 'undefined') {
  document.addEventListener('focusin', (e) => {
    const el = e.target;
    if (el && el.id && el.id.startsWith('wiz-r')) lastFocusId = el.id;
    else if (el && el !== document.body) lastFocusId = null;
  });
}

function fresh(near = null) {
  return { step: STEP.WHO, path: null, self: null, anchor: null, near, stack: [] };
}
function loadState() {
  try {
    const s = JSON.parse(sessionStorage.getItem(SS_KEY) || 'null');
    if (s && typeof s === 'object' && Number.isInteger(s.step)) return { ...fresh(), ...s, stack: Array.isArray(s.stack) ? s.stack : [] };
  } catch { /* ignore */ }
  return fresh();
}
function saveState() {
  try { sessionStorage.setItem(SS_KEY, JSON.stringify(W)); } catch { /* ignore */ }
}
function setState(patch) {
  Object.assign(W, patch);
  saveState();
}

function defaultCal() {
  return store.config?.primaryCalendar === 'hijri' ? 'h' : 'g';
}
/** A row: one person being typed. `lin` = the lineage «+» ({father, grandfather, family: {ar, en, enTouched}, fatherId,
 *  motherId: null (not chosen yet) | '' (another / not listed) | id, askMother: he has several wives}) while it is open,
 *  else null. */
function newRow(kind, extra = {}) {
  return { key: `r${++rowSeq}`, kind, ar: '', en: '', enTouched: false, gender: '', year: '', cal: defaultCal(), deceased: false, err: '', lin: null, ...extra };
}
const LIN_PARTS = ['father', 'grandfather', 'family'];
function emptyLin() {
  const part = () => ({ ar: '', en: '', enTouched: false });
  return { father: part(), grandfather: part(), family: part(), fatherId: '', motherId: null, askMother: false };
}
function rowsOf(key) {
  if (!groups.has(key)) groups.set(key, []);
  return groups.get(key);
}
function isBlank(row) {
  return !row.ar.trim() && !row.en.trim() && !String(row.year).trim() && !row.deceased && !(row.gender && !row.fixedGender)
    && lineageIsEmpty(lineageInput(row));
}

const g = () => store.working;
const focusId = () => (W.stack.length ? W.stack[W.stack.length - 1] : W.self);
const gword = (p) => (p?.gender === 'f' ? 'f' : p?.gender === 'm' ? 'm' : 'u');

/** t() with element substitutes: tNodes('k', {name: bdi(x)}) → [text, node, text]. */
function tNodes(key, nodes) {
  return t(key).split(/(\{\w+\})/).filter(Boolean).map((part) => {
    const m = /^\{(\w+)\}$/.exec(part);
    return m && nodes[m[1]] !== undefined ? nodes[m[1]] : part;
  });
}

function rerender() {
  if (lastRoot && lastRoot.isConnected) render(lastRoot, {}, lastQuery);
}

// ---------------------------------------------------------------------------------------------------------------
// Rows → ops

const ARABIC = /[؀-ۿ]/;
const thisYear = new Date().getFullYear();
let thisHijriYear = 1460;
try { thisHijriYear = Number(String(gregorianToHijri(new Date().toISOString().slice(0, 10))?.hijri || '').slice(0, 4)) || 1460; } catch { /* keep */ }

/** Transliteration of Arabic ('' for anything else). */
function plainEn(ar, kind = 'given') {
  if (!ar || !ARABIC.test(ar)) return '';
  try { return transliterate(ar.trim(), { kind }); } catch { return ''; }
}
/** Automatic English: for a family name, the spelling the tree already uses for it («الريس» → Al-Rayess). */
function autoEn(ar, kind = 'given') {
  const known = kind === 'surname' && ar && ARABIC.test(ar) ? treeSurnameEnglish(ar.trim()) : '';
  return known || plainEn(ar, kind);
}

/**
 * {ar, en} as stored: English only when it is not the transliteration (shown anyway at display time) — typed by hand,
 * or the tree's own spelling of a family name (which the display would not know).
 */
function biInput(v, kind = 'given') {
  let ar = String(v?.ar || '').trim();
  let en = String(v?.en || '').trim();
  if (ar && !ARABIC.test(ar) && !en) { en = ar; ar = ''; } // Latin typed into the Arabic box
  const out = {};
  if (!ar) { if (en) out.en = en; return out; }
  out.ar = ar;
  const eff = v.enTouched ? en : autoEn(ar, kind);
  if (eff && eff !== plainEn(ar, kind)) out.en = eff;
  return out;
}

/** The row's lineage for js/core/lineage.js (null when the «+» is closed). */
function lineageInput(row) {
  const L = row.lin;
  if (!L) return null;
  return {
    father: biInput(L.father),
    grandfather: biInput(L.grandfather),
    family: biInput(L.family, 'surname'),
    ...(L.fatherId ? { fatherId: L.fatherId, ...(L.motherId ? { motherId: L.motherId } : {}) } : {}),
  };
}

function personInput(row) {
  const p = { name: biInput(row) };
  if (row.gender) p.gender = row.gender;
  const y = toAsciiDigits(String(row.year)).trim();
  if (y) p.birth = row.cal === 'h' ? { hijri: y } : { date: y };
  if (row.deceased) p.deceased = true;
  return p;
}

function genderWords(kind) {
  if (kind === 'child') return ['wiz.row.son', 'wiz.row.daughter'];
  if (kind === 'sibling') return ['wiz.row.brother', 'wiz.row.sister'];
  if (kind === 'spouse') return ['wiz.row.husband', 'wiz.row.wife'];
  return ['wiz.row.male', 'wiz.row.female'];
}

/** '' when valid, else an error text. */
function validateRow(row) {
  const ar = row.ar.trim();
  const en = row.en.trim();
  if (!ar && !en) return t('wiz.row.errName');
  if (ar.length > LIMITS.name || en.length > LIMITS.name) return t('wiz.row.errLong');
  if (!row.gender) {
    const [a, b] = genderWords(row.kind);
    return t('wiz.row.errGender', { a: t(a), b: t(b) });
  }
  const y = toAsciiDigits(String(row.year)).trim();
  if (y) {
    const n = Number(y);
    const ok = /^\d{3,4}$/.test(y) && (row.cal === 'h' ? isValidHijri(y) && n <= thisHijriYear : isValidDate(y) && n <= thisYear && n >= 1000);
    if (!ok) return t('wiz.row.errYear');
  }
  const L = row.lin;
  if (L) {
    const long = LIN_PARTS.some((k) => [L[k].ar, L[k].en].some((x) => String(x || '').trim().length > (k === 'family' ? LIMITS.surname : LIMITS.name)));
    if (long) return t('wiz.row.errLong');
    const r = lineageOps({ ref: 'new0', lineage: lineageInput(row), newRef: () => 'new0', newUnionRef: () => 'newu0' });
    if (r.errors.some((e) => e.code === 'LINEAGE_GAP')) return t('wiz.lin.errGap');
    if (L.fatherId && L.askMother && (L.motherId === null || L.motherId === undefined)) return t('pf.lineageMotherRequired');
  }
  return '';
}

/**
 * The ops of one row: makeOp(row) (its add-person op), then the lineage typed with it (father, grandfather → records of
 * their own; the family name → the person's surname; an existing father → the person placed under him).
 */
function rowOps(row, makeOp, familyOf = null) {
  const op = makeOp(row);
  let lineage = lineageInput(row);
  // familyOf(row): a family name for the new person (and the grandfather typed with him) when none was typed for him —
  // a new father takes what is left of the child's trimmed family-name field («مرزوقي» of «عارف مرزوقي»).
  const family = familyOf && op?.op === 'add-person' && !op.person?.surname ? familyOf(row) : null;
  if (family && !(lineage?.family?.ar || lineage?.family?.en)) lineage = { ...(lineage || {}), family };
  if (!op || op.op !== 'add-person' || lineageIsEmpty(lineage)) return op ? [op] : [];
  const r = lineageOps({ ref: op.ref, lineage, newRef: () => store.newRef(), newUnionRef: () => store.newUnionRef() });
  if (r.surname) op.person.surname = r.surname;
  return [op, ...r.ops];
}

/** Validate the non-blank rows of some groups ([{key}]); → [{key, makeOp, todo}] or null (errors shown on the rows). */
function checkGroups(list) {
  const items = list.map((it) => ({ ...it, todo: rowsOf(it.key).filter((r) => !isBlank(r)) }));
  let bad = false;
  for (const it of items) {
    for (const r of it.todo) {
      r.err = validateRow(r);
      if (r.err) bad = true;
    }
  }
  if (bad) { focusRowKey = items.flatMap((it) => it.todo).find((r) => r.err)?.key || null; rerender(); return null; }
  return items;
}
/** Validate the non-blank rows of a group without committing them (errors shown on the rows). */
function checkGroup(key) {
  return !!checkGroups([{ key }]);
}

/**
 * Commit the non-blank rows of some groups ([{key, makeOp, afterOps?, familyOf?}]) in ONE store.addOps call (owner
 * mode: one commit): per row its add-person op from makeOp(row), its lineage ops (familyOf(row): the family name when
 * none was typed, see rowOps), then afterOps(row) (e.g. the trimmed family name of the person a father is added for). Returns true when every row was committed (or there was nothing to commit).
 */
function commitGroups(list) {
  const items = checkGroups(list);
  if (!items) return false;
  const ops = [];
  const owners = []; // the row each op came from (errors are shown on it)
  for (const it of items) {
    for (const r of it.todo) {
      const rops = rowOps(r, it.makeOp, it.familyOf);
      if (rops.length && it.afterOps) rops.push(...it.afterOps(r));
      ops.push(...rops);
      owners.push(...rops.map(() => r));
    }
  }
  const clear = () => { for (const it of items) groups.set(it.key, []); };
  if (!ops.length) { clear(); return true; }
  return addOpsFor(ops, owners, clear);
}
function commitGroup(key, makeOp) {
  return commitGroups([{ key, makeOp }]);
}

/** store.addOps with row-level error reporting (rows[i] = the row op i came from) and duplicate warnings as toasts. */
function addOpsFor(ops, rows, onOk) {
  const base = store.draft.ops.length;
  const res = store.addOps(ops);
  const graph = preDraftGraph();
  const ctx = { graph, refNames: refNames([...store.draft.ops, ...ops], graph) };
  if (!res.ok) {
    const errs = res.errors || [];
    let assigned = false;
    errs.forEach((e) => {
      const i = Number.isInteger(e.op) ? e.op - base : -1;
      const row = rows[i];
      if (row) { row.err = formatIssue(e, lang(), { ...ctx, withOp: false }); assigned = true; }
    });
    if (!assigned && rows[0]) rows[0].err = errs.length ? formatIssue(errs[0], lang(), { ...ctx, withOp: false }) : t('common.error');
    focusRowKey = rows.find((r) => r.err)?.key || null;
    rerender();
    return false;
  }
  onOk?.();
  if (res.saving) notifyAdded(res); // owner mode: saved straight into the tree
  const fresh = (res.warnings || []).filter((w) => Number.isInteger(w.op) && w.op >= base && ['POSSIBLE_DUPLICATE', 'NAME_LOOKS_FULL'].includes(w.code));
  if (fresh.length) {
    const wctx = { graph: store.working, refNames: refNames(store.draft.ops, store.working) };
    toast(fresh.map((w) => formatIssue(w, lang(), { ...wctx, withOp: false })).join(' · '), { type: 'warning', timeout: 9000 });
  }
  return true;
}

/** Index in the draft of the add-person op that declared `ref`, or -1. */
function draftOpIndexOf(ref) {
  return store.draft.ops.findIndex((o) => o && o.op === 'add-person' && o.ref === ref);
}

function removeFromDraft(ref) {
  const i = draftOpIndexOf(ref);
  if (i < 0) return;
  const n = store.removeOp(i);
  toast(n > 1 ? t('wiz.removedMore', { n: n - 1 }) : t('wiz.removed'));
}

// ---------------------------------------------------------------------------------------------------------------
// Duplicate suggestions ("Is it one of these?")

function sameGiven(p, typed, { strict = false } = {}) {
  const key = strict ? searchKey : skeletonKey;
  const k = key(typed || '');
  if (!k) return false;
  const n = p?.name || {};
  return [n.ar, n.en].some((x) => x && key(x) === k);
}

/**
 * [{person, action: 'link' | 'already' | 'me' | null}] for a row. ctx = {kind, F, S, anchor}. With the row's «+» filled
 * in, people the tree gives another father, grandfather or family name are left out (a «ريم» of خالد القحطاني is not
 * ريما عدنان الفواز).
 */
function candidatesFor(row, ctx) {
  const typed = row.ar.trim() || row.en.trim();
  if (typed.length < 2) return [];
  const graph = g();
  const out = [];
  const seen = new Set();
  const push = (p, action) => { if (p && !seen.has(p.id)) { seen.add(p.id); out.push({ person: p, action }); } };
  const genderOk = (p) => !row.gender || !p.gender || p.gender === row.gender;
  if (ctx.kind === 'child') {
    const parents = [ctx.F, ctx.S].filter(Boolean);
    for (const pid of parents) for (const c of graph.children(pid) || []) if (sameGiven(c, typed) && genderOk(c)) push(c, 'already');
    for (const r of graph.search(typed, { limit: 40 }) || []) {
      const p = r.person;
      if (!sameGiven(p, typed) || !genderOk(p) || parents.includes(p.id)) continue;
      if (!graph.parents(p.id).length && !graph.isAncestor(p.id, ctx.F)) push(p, 'link');
    }
  } else if (ctx.kind === 'spouse') {
    const existing = new Set((graph.spouses(ctx.F) || []).map((s) => s.person.id));
    for (const r of graph.search(typed, { limit: 40 }) || []) {
      const p = r.person;
      if (p.id === ctx.F || !sameGiven(p, typed) || !genderOk(p)) continue;
      push(p, existing.has(p.id) ? 'already' : 'link');
    }
  } else if (ctx.kind === 'sibling') {
    // The brothers and sisters already listed; elsewhere in the tree only someone who can really be linked as one
    // ("Yes, the same person"): the same family name as F, no parents and no brothers or sisters of his own yet, not
    // of F's own line or a spouse — and only while F has a family record to join him to.
    for (const p of ctx.sibs || []) if (sameGiven(p, typed) && genderOk(p)) push(p, 'already');
    const B = graph.birthUnion(ctx.F);
    const famKeys = (id) => new Set(['ar', 'en'].map((l) => skeletonKey(familyName(graph, id, l) || '')).filter(Boolean));
    const fFam = famKeys(ctx.F);
    if (B && (isUnionId(B.id) || isTempUnionRef(B.id)) && fFam.size) {
      const spouses = new Set((graph.spouses(ctx.F) || []).map((s) => s.person.id));
      for (const r of graph.search(typed, { limit: 40 }) || []) {
        const p = r.person;
        if (!p || p.id === ctx.F || spouses.has(p.id) || !sameGiven(p, typed, { strict: true }) || !genderOk(p)) continue;
        if (graph.birthUnion(p.id) || graph.isAncestor(p.id, ctx.F)) continue;
        if (![...famKeys(p.id)].some((k) => fFam.has(k))) continue;
        push(p, 'link');
      }
    }
  } else if (ctx.kind === 'self-child') {
    for (const c of graph.children(ctx.anchor) || []) if (sameGiven(c, typed) && genderOk(c)) push(c, 'me');
  } else if (ctx.kind === 'self-spouse') {
    for (const s of graph.spouses(ctx.anchor) || []) if (sameGiven(s.person, typed)) push(s.person, 'me');
  } else {
    for (const r of graph.search(typed, { limit: 20 }) || []) if (sameGiven(r.person, typed, { strict: true }) && genderOk(r.person)) push(r.person, null);
  }
  const lin = lineageInput(row);
  const agree = lin && !lineageIsEmpty(lin) ? out.filter((c) => !lineageContradicts(graph, c.person, lin)) : out;
  return agree.slice(0, 3);
}

/** «هل هي إحداهن؟» / «هل هو أحد هؤلاء؟»: the row's gender, else the one all the candidates share. */
function dupTitle(row, list) {
  const gd = row.gender === 'm' || row.gender === 'f' ? row.gender
    : ['m', 'f'].find((x) => list.length && list.every((c) => c.person.gender === x)) || '';
  return t(gd ? `wiz.dup.title.${gd}` : 'wiz.dup.title');
}

function linkExisting(cand, ctx, row) {
  let op;
  if (ctx.kind === 'child') op = { op: 'move-person', id: cand.id, to: { of: ctx.F, with: ctx.S || null }, unionRef: store.newUnionRef() };
  else if (ctx.kind === 'spouse') op = { op: 'link-spouse', a: ctx.F, b: cand.id, unionRef: store.newUnionRef() };
  else if (ctx.kind === 'sibling') {
    const B = g().birthUnion(ctx.F);
    if (B) op = { op: 'move-person', id: cand.id, to: { union: B.id } };
  }
  if (!op) return;
  const ok = addOpsFor([op], [row], () => {
    const rows = rowsOf(ctx.group);
    const i = rows.indexOf(row);
    if (i >= 0) rows.splice(i, 1);
  });
  if (ok) toast(t('wiz.dup.linked'), { type: 'success' });
}

function dupBox(row, ctx) {
  const box = h('div', { class: 'wiz-dup', attrs: { 'aria-live': 'polite' } });
  const fill = () => {
    const list = candidatesFor(row, ctx);
    box.replaceChildren();
    if (!list.length) { box.hidden = true; return; }
    box.hidden = false;
    box.append(h('p', { class: 'wiz-dup-title' }, icon('users', { size: 16 }), h('span', null, ctx.kind.startsWith('self') ? t('wiz.who.isThisYou') : dupTitle(row, list))));
    for (const { person, action } of list) {
      box.append(h('div', { class: 'wiz-dup-item' },
        h('a', { class: 'wiz-dup-person', href: `#/p/${encodeURIComponent(person.id)}`, target: '_blank', rel: 'noopener' },
          avatar(person, { size: 'sm' }),
          h('span', { class: 'wiz-dup-text' }, bdi(lineageOf(person), { class: 'wiz-dup-name' }), yearsOf(person) ? h('small', { class: 'muted' }, yearsOf(person)) : null)),
        action === 'link' ? h('button', { type: 'button', class: 'btn btn-sm', on: { click: () => linkExisting(person, ctx, row) } }, icon('link', { size: 16 }), t('wiz.dup.link')) : null,
        action === 'me' ? h('button', { type: 'button', class: 'btn btn-sm btn-primary', on: { click: () => chooseSelf(person, ctx.kind === 'self-spouse' ? 'spouse' : 'in') } }, icon('check', { size: 16 }), t('wiz.who.thatsMe')) : null,
        action === 'already' ? h('small', { class: 'wiz-dup-already' }, t('wiz.dup.already')) : null));
    }
  };
  box.refresh = fill;
  fill();
  return box;
}

// ---------------------------------------------------------------------------------------------------------------
// Row UI

function segmented(label, options, value, onPick, cls = '') {
  const btns = options.map(([v, text]) => h('button', {
    type: 'button', attrs: { 'aria-pressed': String(v === value) }, dataset: { v: String(v) },
    on: {
      click: () => {
        for (const b of btns) b.setAttribute('aria-pressed', String(b.dataset.v === String(v)));
        onPick(v);
      },
    },
  }, text));
  return h('div', { class: `segmented ${cls}`.trim(), attrs: { role: 'group', 'aria-label': label } }, btns);
}

/**
 * One inline person row. opts = {kind: 'child'|'spouse'|'sibling'|'parent'|'self', index, ctx (dup context), onRemove,
 * fixedGender, lineage (show the «+» for father, grandfather and family name), note(row) → a one-line note under the
 * row ('' for none), redrawn as the row is typed}.
 */
function rowEl(row, opts) {
  const { index = 0, ctx = null, onRemove = null } = opts;
  const linOn = !!opts.lineage;
  const idBase = `wiz-${row.key}`;
  const err = h('p', { class: 'field-error wiz-row-error', id: `${idBase}-err`, attrs: { 'aria-live': 'polite' } }, row.err || '');
  const clearErr = () => { if (row.err) { row.err = ''; err.textContent = ''; rowBox.classList.remove('has-error'); } };
  const dup = ctx ? dupBox(row, ctx) : null;
  const refreshDup = debounce(() => dup?.refresh(), 250);
  const note = opts.note ? h('p', { class: 'notice notice-info wiz-row-note', attrs: { role: 'status' } }) : null;
  const drawNote = () => {
    if (!note) return;
    let text = '';
    try { text = opts.note(row) || ''; } catch { text = ''; }
    note.replaceChildren(...(text ? [icon('info', { size: 16 }), h('span', null, text)] : []));
    note.hidden = !text;
  };
  const refreshNote = debounce(drawNote, 200);
  drawNote();

  // "Only the first name here" — on a row with the lineage «+», with a button that splits a typed full name into it.
  const fullHint = h('p', { class: 'field-hint wiz-full-hint' });
  const drawFullHint = () => {
    const typed = row.ar.trim() || row.en.trim();
    fullHint.hidden = !looksFull(typed);
    if (fullHint.hidden) { fullHint.replaceChildren(); return; }
    const split = linOn ? splitFullName(typed) : null;
    const canSplit = !!(split && split.given && split.given !== typed && split.grandfathers.length <= 1);
    fullHint.replaceChildren(h('span', null, t(linOn ? 'wiz.row.fullNameLin' : 'wiz.row.fullName')),
      canSplit ? h('button', { type: 'button', class: 'btn btn-sm wiz-split', on: { click: () => splitInto(row, split) } }, t('wiz.row.split')) : null);
  };
  drawFullHint();

  const en = h('input', {
    id: `${idBase}-en`, class: 'input wiz-en', type: 'text', dir: 'ltr', lang: 'en', autocomplete: 'off', spellcheck: false,
    maxLength: LIMITS.name, placeholder: t('wiz.row.nameEnPh'), value: row.en,
    attrs: { 'aria-label': t('wiz.row.nameEn') },
    on: { input: (e) => { row.en = e.target.value; row.enTouched = true; enWrap.classList.remove('is-auto'); drawFullHint(); refreshDup(); } },
  });
  const ar = h('input', {
    id: `${idBase}-ar`, class: 'input wiz-ar', type: 'text', dir: 'rtl', lang: 'ar', autocomplete: 'off', spellcheck: false,
    maxLength: LIMITS.name, placeholder: t('wiz.row.nameArPh'), value: row.ar,
    attrs: { 'aria-label': `${t('wiz.row.nameAr')} — ${t('wiz.row.number', { n: index + 1 })}`, 'aria-describedby': `${idBase}-err`, enterkeyhint: 'next' },
    on: {
      input: (e) => {
        row.ar = e.target.value;
        if (!row.enTouched) { row.en = autoEn(row.ar); en.value = row.en; }
        clearErr();
        drawFullHint();
        refreshDup();
        refreshNote();
      },
    },
  });
  const enWrap = h('div', { class: ['wiz-en-wrap', row.enTouched ? '' : 'is-auto'], title: t('wiz.row.autoHint') },
    h('span', { class: 'wiz-en-tag', attrs: { 'aria-hidden': 'true' } }, 'EN'), en);

  // Lineage «+»: father, grandfather and family name (records of their own), under the first name.
  const linHost = linOn ? h('div', { class: 'wiz-lin-host' }) : null;
  const plus = linOn ? h('button', {
    type: 'button', class: 'btn btn-ghost btn-sm wiz-lin-add', attrs: { 'aria-expanded': 'false', 'aria-controls': `${idBase}-lin` },
    on: { click: () => { row.lin = row.lin || emptyLin(); drawLin(`${idBase}-lin-father-ar`); } },
  }, icon('plus', { size: 16 }), t('wiz.lin.add')) : null;
  let linDrawn = false;
  const drawLin = (focusId = '') => {
    if (!linOn) return;
    plus.hidden = !!row.lin;
    plus.setAttribute('aria-expanded', String(!!row.lin));
    linHost.replaceChildren(...(row.lin ? [lineagePanel(row, {
      idBase, ctx,
      onInput: () => { clearErr(); refreshDup(); refreshNote(); },
      onRedraw: drawLin,
      onClose: () => { row.lin = null; clearErr(); drawLin(); plus.focus(); },
    })] : []));
    if (linDrawn) { dup?.refresh(); drawNote(); } // the «+» opened, closed or changed: the lineage they read changed
    linDrawn = true;
    if (focusId) {
      lastFocusId = focusId;
      requestAnimationFrame(() => document.getElementById(focusId)?.focus());
    }
  };
  drawLin();

  // Gender
  const lifeLabels = () => [
    [false, t(`wiz.row.living.${row.gender === 'f' ? 'f' : 'm'}`)],
    [true, t(`wiz.row.deceased.${row.gender === 'f' ? 'f' : 'm'}`)],
  ];
  let life;
  const buildLife = () => segmented(t('wiz.row.lifeLabel'), lifeLabels(), row.deceased, (v) => { row.deceased = v; }, 'wiz-life');
  life = buildLife();
  const [mKey, fKey] = genderWords(opts.kind);
  const gender = opts.fixedGender ? null : segmented(t('wiz.row.genderLabel'), [['m', t(mKey)], ['f', t(fKey)]], row.gender, (v) => {
    row.gender = v;
    clearErr();
    const nl = buildLife();
    life.replaceWith(nl);
    life = nl;
    dup?.refresh();
  }, 'wiz-gender');

  // Birth year + calendar
  const year = h('input', {
    id: `${idBase}-year`, class: 'input wiz-year', type: 'text', inputMode: 'numeric', dir: 'ltr', maxLength: 4, autocomplete: 'off',
    placeholder: t('wiz.row.yearPh'), value: row.year, attrs: { 'aria-label': t('wiz.row.year'), inputmode: 'numeric', pattern: '[0-9٠-٩۰-۹]*' },
    on: { input: (e) => { const v = toAsciiDigits(e.target.value).replace(/[^0-9]/g, '').slice(0, 4); if (v !== e.target.value) e.target.value = v; row.year = v; } },
  });
  const cal = segmented(t('wiz.row.cal'), [['g', t('wiz.row.cal.g')], ['h', t('wiz.row.cal.h')]], row.cal, (v) => { row.cal = v; }, 'wiz-cal');

  const remove = onRemove ? h('button', {
    type: 'button', class: 'btn-icon wiz-row-remove', title: t('wiz.row.remove'), attrs: { 'aria-label': t('wiz.row.remove') },
    on: { click: onRemove },
  }, icon('close', { size: 18 })) : null;

  const rowBox = h('div', { class: ['wiz-row', `wiz-row-${opts.kind}`, row.err ? 'has-error' : ''], dataset: { row: row.key } },
    h('div', { class: 'wiz-row-names' },
      h('span', { class: 'wiz-row-num', attrs: { 'aria-hidden': 'true' } }, String(index + 1)),
      h('div', { class: 'wiz-row-namebox' }, ar, enWrap, plus),
      remove),
    fullHint,
    linHost,
    h('div', { class: 'wiz-row-meta' },
      gender,
      h('div', { class: 'wiz-yearbox' }, year, cal),
      life),
    err,
    note,
    dup);
  rowBox.focusName = () => ar.focus();
  if (focusRowKey === row.key) {
    // Focus is (re)applied at the end of every render (a store event may re-render right after this one). A grandfather
    // without a father: the father's box.
    const target = (row.err && row.err === t('wiz.lin.errGap') && linHost?.querySelector('.wiz-lin-father .wiz-ar'))
      || (row.err && row.err === t('pf.lineageMotherRequired') && linHost?.querySelector('.wiz-lin-mother .chip')) || ar;
    lastFocusId = target.id;
    requestAnimationFrame(() => {
      if (!target.isConnected || focusRowKey !== row.key) return;
      focusRowKey = null;
      const reduce = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      target.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
    });
  }
  return rowBox;
}

/** A full name typed into the first-name box → first name + father, grandfather and family name in the «+». */
function splitInto(row, split) {
  const side = row.ar.trim() ? 'ar' : 'en';
  row[side] = split.given;
  if (side === 'ar' && !row.enTouched) row.en = autoEn(row.ar);
  row.lin = row.lin || emptyLin();
  const put = (k, v, kind = 'given') => {
    if (!v) return;
    const part = row.lin[k];
    part[side] = v;
    if (side === 'ar' && !part.enTouched) part.en = autoEn(v, kind);
  };
  put('father', split.father);
  put('grandfather', split.grandfathers[0] || '');
  put('family', split.family, 'surname');
  row.err = '';
  lastFocusId = `wiz-${row.key}-ar`;
  rerender();
}

/**
 * People who can never be the father typed in a row's «+» (as in the add dialogs): the person the row is about — the
 * focus person, or the anchor for the "I married into the family" row — with his ancestors, descendants and spouses.
 * A wife whose father is among them would be his sister, aunt or daughter; a parent's father among them, a loop.
 */
function lineageExclude(ctx) {
  const graph = g();
  const base = ctx?.kind === 'self-spouse' ? ctx.anchor : ctx?.F || ctx?.anchor;
  const out = new Set();
  if (!base || !graph.person(base)) return out;
  out.add(base);
  try {
    graph.ancestors(base).forEach((_, id) => out.add(id));
    graph.descendants(base).forEach((_, id) => out.add(id));
    for (const s of graph.spouses(base) || []) out.add(s.person.id);
  } catch { /* keep the person alone */ }
  return out;
}

/**
 * Men already in the tree who may be the father typed in a row's «+» — the dialogs' matcher (forms/person-form.js
 * fatherMatches: same given name plus a matching grandfather or family name), without the people above. → up to 3.
 */
function fatherCandidates(row, ctx) {
  const L = row.lin;
  if (!L || L.fatherId) return [];
  try { return fatherMatches(g(), lineageInput(row), { exclude: lineageExclude(ctx) }); } catch { return []; }
}

/**
 * The open «+» of a row: father, grandfather and family name (each Arabic + automatic English), the existing-father
 * suggestions ("Is the father one of these?" → lineage.fatherId) — then the mother among his wives (lineage.motherId:
 * one wife chosen by default, «أمّ أخرى أو غير مذكورة» to change; several: «من هي الأم؟» + «غير مذكورة», an answer
 * needed) — and the hint that gender, birth year and life status are the person's own. opts = {idBase, ctx (the row's
 * dup context: whose line is left out), onInput, onRedraw(focusId), onClose}.
 */
function lineagePanel(row, { idBase, ctx, onInput, onRedraw, onClose }) {
  const L = row.lin;
  if (L.fatherId && !g().person(L.fatherId)) { L.fatherId = ''; L.motherId = null; L.askMother = false; }
  if (L.motherId && !g().person(L.motherId)) L.motherId = L.askMother ? null : '';
  const chosen = L.fatherId ? g().person(L.fatherId) : null;
  const match = h('div', { class: 'wiz-dup wiz-lin-match', hidden: true, attrs: { 'aria-live': 'polite' } });
  const fillMatch = () => {
    const list = fatherCandidates(row, ctx);
    match.replaceChildren();
    match.hidden = !list.length;
    if (!list.length) return;
    match.append(h('p', { class: 'wiz-dup-title' }, icon('users', { size: 16 }), h('span', null, t('wiz.lin.matchTitle'))));
    for (const p of list) {
      match.append(h('div', { class: 'wiz-dup-item' },
        h('a', { class: 'wiz-dup-person', href: `#/p/${encodeURIComponent(p.id)}`, target: '_blank', rel: 'noopener' },
          avatar(p, { size: 'sm' }),
          h('span', { class: 'wiz-dup-text' }, bdi(lineageOf(p), { class: 'wiz-dup-name' }), yearsOf(p) ? h('small', { class: 'muted' }, yearsOf(p)) : null)),
        h('button', {
          type: 'button', class: 'btn btn-sm wiz-lin-use',
          on: {
            click: () => {
              const wives = fatherWives(g(), p.id, lineageExclude(ctx));
              L.fatherId = p.id;
              L.askMother = wives.length > 1;
              L.motherId = wives.length === 1 ? wives[0].id : wives.length ? null : '';
              onInput();
              onRedraw(`${idBase}-lin-change`);
            },
          },
        }, icon('link', { size: 16 }), t('wiz.lin.useFather'))));
    }
  };
  const refreshMatch = debounce(fillMatch, 250);

  const part = (k) => {
    const v = L[k];
    const kind = k === 'family' ? 'surname' : 'given';
    const id = `${idBase}-lin-${k}`;
    const enI = h('input', {
      id: `${id}-en`, class: 'input wiz-en', type: 'text', dir: 'ltr', lang: 'en', autocomplete: 'off', spellcheck: false,
      maxLength: k === 'family' ? LIMITS.surname : LIMITS.name, value: v.en,
      attrs: { 'aria-label': `${t(`wiz.lin.${k}`)} — ${t('wiz.row.nameEn')}` },
      on: { input: (e) => { v.en = e.target.value; v.enTouched = true; enW.classList.remove('is-auto'); onInput(); refreshMatch(); } },
    });
    const arI = h('input', {
      id: `${id}-ar`, class: 'input wiz-ar wiz-lin-ar', type: 'text', dir: 'rtl', lang: 'ar', autocomplete: 'off', spellcheck: false,
      maxLength: k === 'family' ? LIMITS.surname : LIMITS.name, value: v.ar,
      attrs: { enterkeyhint: 'next' },
      on: {
        input: (e) => {
          v.ar = e.target.value;
          if (!v.enTouched) { v.en = autoEn(v.ar, kind); enI.value = v.en; }
          onInput();
          refreshMatch();
        },
      },
    });
    const enW = h('div', { class: ['wiz-en-wrap', v.enTouched ? '' : 'is-auto'], title: t('wiz.row.autoHint') },
      h('span', { class: 'wiz-en-tag', attrs: { 'aria-hidden': 'true' } }, 'EN'), enI);
    return h('div', { class: ['wiz-lin-field', `wiz-lin-${k}`] },
      h('label', { class: 'wiz-lin-label', attrs: { for: `${id}-ar` } }, t(`wiz.lin.${k}`)), arI, enW);
  };

  const fatherChosen = chosen ? h('div', { class: 'wiz-lin-field wiz-lin-chosen' },
    h('span', { class: 'wiz-lin-label' }, t('wiz.lin.fatherInTree')),
    h('div', { class: 'wiz-lin-chosen-row' },
      h('a', { class: 'wiz-lin-chosen-person', href: `#/p/${encodeURIComponent(chosen.id)}`, target: '_blank', rel: 'noopener' },
        avatar(chosen, { size: 'sm' }), bdi(lineageOf(chosen), { class: 'wiz-lin-chosen-name' })),
      h('button', {
        type: 'button', id: `${idBase}-lin-change`, class: 'btn btn-ghost btn-sm',
        on: { click: () => { L.fatherId = ''; L.motherId = null; L.askMother = false; onInput(); onRedraw(`${idBase}-lin-father-ar`); } },
      }, t('wiz.who.change')))) : null;

  // The mother, among the chosen father's wives
  const wives = chosen ? fatherWives(g(), chosen.id, lineageExclude(ctx)) : [];
  const several = wives.length > 1;
  const motherLabel = t(several ? 'pf.lineageMotherAsk' : 'pf.lineageMother');
  const motherBox = wives.length ? h('div', { class: 'wiz-lin-mother wiz-other-parent' },
    h('span', { class: 'wiz-lin-label', id: `${idBase}-lin-mother` }, motherLabel),
    h('div', { class: 'chips', attrs: { role: 'radiogroup', 'aria-labelledby': `${idBase}-lin-mother` } },
      [...wives.map((w) => [w.id, lineageOf(w)]), ['', t(several ? 'pf.lineageMotherNone' : 'pf.lineageMotherOther')]].map(([id, label]) => {
        const on = id ? L.motherId === id : L.motherId === '';
        const bid = `${idBase}-lin-mother-${id || 'none'}`;
        return h('button', {
          type: 'button', class: 'chip', id: bid, attrs: { role: 'radio', 'aria-checked': String(on), 'aria-pressed': String(on) },
          on: { click: () => { L.motherId = id; onInput(); onRedraw(bid); } },
        }, bdi(label));
      }))) : null;

  const box = h('div', { class: 'wiz-lin', id: `${idBase}-lin`, attrs: { role: 'group', 'aria-label': t('wiz.lin.title') } },
    h('div', { class: 'wiz-lin-head' },
      h('span', { class: 'wiz-lin-title' }, t('wiz.lin.title')),
      h('button', {
        type: 'button', class: 'btn btn-ghost btn-sm wiz-lin-remove', title: t('wiz.lin.removeLabel'), attrs: { 'aria-label': t('wiz.lin.removeLabel') },
        on: { click: onClose },
      }, icon('close', { size: 16 }), h('span', null, t('wiz.lin.remove')))),
    h('div', { class: ['wiz-lin-fields', chosen ? 'has-chosen' : ''] },
      chosen ? fatherChosen : [part('father'), part('grandfather')],
      part('family')),
    motherBox,
    match,
    h('p', { class: 'field-hint wiz-lin-hint' }, t(chosen ? 'wiz.lin.hintChosen' : 'wiz.lin.hint')));
  fillMatch();
  return box;
}

function looksFull(s) {
  try { return !!s && looksLikeFullName(s.trim()); } catch { return false; }
}

/** Group of rows with an "+ another" button. lineage: rows get the «+» for father, grandfather and family name; note:
 *  see rowEl. */
function rowGroup({ key, kind, ctx, fixedGender = '', addLabel, autoOne = true, onAnother = null, offset = 0, lineage = false, note = null }) {
  const rows = rowsOf(key);
  if (autoOne && !rows.length) rows.push(newRow(kind, fixedGender ? { gender: fixedGender, fixedGender: true } : {}));
  const box = h('div', { class: 'wiz-rows', dataset: { group: key } });
  const draw = () => {
    box.replaceChildren(...rows.map((r, i) => rowEl(r, {
      kind, index: offset + i, fixedGender, lineage, note, ctx: ctx ? { ...ctx, group: key } : null,
      onRemove: () => {
        const j = rows.indexOf(r);
        if (j >= 0) rows.splice(j, 1);
        draw();
      },
    })));
  };
  draw();
  const another = addLabel ? h('button', {
    type: 'button', class: 'btn wiz-another',
    on: {
      click: () => {
        // Commit what is filled in so far (progress survives reloads), then open a fresh row. Owner mode: rows added
        // together are saved together (one commit, on "Next"), so they are only checked here.
        if (onAnother && (ownerMode() ? !checkGroup(key) : !onAnother())) return;
        const fresh = newRow(kind, fixedGender ? { gender: fixedGender, fixedGender: true } : {});
        rowsOf(key).push(fresh);
        focusRowKey = fresh.key;
        rerender();
      },
    },
  }, icon('plus', { size: 18 }), addLabel) : null;
  return h('div', { class: 'wiz-group-rows' }, box, another);
}

// ---------------------------------------------------------------------------------------------------------------
// Existing people (already in the tree or committed to the draft)

function personLine(p, { trailing = null } = {}) {
  const created = store.isCreated(p.id) && draftOpIndexOf(p.id) >= 0;
  return h('li', { class: ['wiz-person', created ? 'is-new' : ''] },
    h('a', { class: 'wiz-person-link', href: `#/p/${encodeURIComponent(p.id)}` },
      avatar(p, { size: 'sm' }),
      h('span', { class: 'wiz-person-text' },
        h('span', { class: 'wiz-person-name' }, bdi(nameOf(p)), ...badges(p, { compact: true })),
        yearsOf(p) ? h('small', { class: 'muted' }, yearsOf(p)) : null)),
    trailing,
    created ? h('button', {
      type: 'button', class: 'btn-icon wiz-person-remove', title: t('wiz.pendingLabel', { name: nameOf(p) }),
      attrs: { 'aria-label': t('wiz.pendingLabel', { name: nameOf(p) }) },
      on: { click: () => removeFromDraft(p.id) },
    }, icon('close', { size: 18 })) : null);
}

// ---------------------------------------------------------------------------------------------------------------
// Steps

function stepsFor() {
  return [STEP.WHO, STEP.SPOUSES, STEP.CHILDREN, STEP.PARENTS, STEP.REVIEW];
}
const STEP_KEY = { 0: 'who', 1: 'spouses', 2: 'children', 4: 'parents', 5: 'review' };

function stepper() {
  const list = stepsFor();
  const cur = list.indexOf(W.step);
  return h('nav', { class: 'wiz-stepper', attrs: { 'aria-label': t('wiz.stepOf', { n: cur + 1, total: list.length }) } },
    h('ol', null, list.map((s, i) => h('li', {
      class: ['wiz-stepper-item', i < cur ? 'is-done' : '', i === cur ? 'is-current' : ''],
      attrs: { 'aria-current': i === cur ? 'step' : null },
    },
    h('span', { class: 'wiz-stepper-dot', attrs: { 'aria-hidden': 'true' } }, i < cur ? icon('check', { size: 14 }) : String(i + 1)),
    h('span', { class: 'wiz-stepper-label' }, t(`wiz.step.${STEP_KEY[s]}`))))),
    h('p', { class: 'wiz-stepper-count small muted' }, t('wiz.stepOf', { n: cur + 1, total: list.length })));
}

/** Where "Next"/"Skip" go from the current step. */
function nextStep() {
  if (W.step === STEP.WHO) return STEP.SPOUSES;
  if (W.step === STEP.SPOUSES) return STEP.CHILDREN;
  if (W.step === STEP.CHILDREN) return W.stack.length ? 'pop' : STEP.PARENTS;
  return STEP.REVIEW;
}
function go(step) {
  if (step === 'pop') {
    W.stack.pop();
    setState({ step: STEP.CHILDREN, stack: W.stack });
  } else setState({ step });
  lastScrollTop = true;
  rerender();
}
function back() {
  if (W.step === STEP.SPOUSES && W.stack.length) { go('pop'); return; }
  if (W.step === STEP.SPOUSES) { go(STEP.WHO); return; }
  if (W.step === STEP.CHILDREN) { go(STEP.SPOUSES); return; }
  if (W.step === STEP.PARENTS) { go(STEP.CHILDREN); return; }
  if (W.step === STEP.REVIEW) { go(W.self ? STEP.PARENTS : STEP.WHO); return; }
}
let lastScrollTop = false;

function footer({ onNext, nextLabel = t('wiz.next'), skip = true, showBack = true }) {
  return h('div', { class: 'wiz-footer' },
    showBack ? h('button', { type: 'button', class: 'btn btn-ghost wiz-back', on: { click: back } }, icon('chevronStart', { size: 18, className: 'flip-rtl' }), t('common.back')) : h('span'),
    h('div', { class: 'wiz-footer-main' },
      skip ? h('button', { type: 'button', class: 'btn btn-ghost wiz-skip', on: { click: () => go(nextStep()) } }, t('wiz.skip')) : null,
      h('button', { type: 'button', class: 'btn btn-primary wiz-next', on: { click: onNext } }, nextLabel, icon('chevronEnd', { size: 18, className: 'flip-rtl' }))));
}

function whatsappLink() {
  const graph = g();
  const candidates = [focusId(), W.anchor, W.near, store.me].filter(Boolean);
  const person = candidates.map((id) => store.base.person(id)).find(Boolean) || null;
  const label = person ? lineageOf(graph.person(person.id) || person) : '';
  const link = person ? store.siteLink(`#/p/${encodeURIComponent(person.id)}`) : store.siteLink('#/');
  const text = aboutText(lang(), label || t('app.title'), link);
  return h('a', { class: 'wiz-whatsapp', href: whatsappUrl(text, store.config?.owner?.whatsapp || ''), target: '_blank', rel: 'noopener' },
    icon('whatsapp', { size: 20 }), h('span', null, t('wiz.whatsapp', { owner: ownerName() })));
}

function focusHeader(F) {
  const p = g().person(F);
  if (!p) return null;
  const parentId = W.stack.length ? (W.stack.length > 1 ? W.stack[W.stack.length - 2] : W.self) : null;
  const parent = parentId ? g().person(parentId) : null;
  return h('div', { class: 'wiz-focus' },
    avatar(p),
    h('div', { class: 'wiz-focus-text' },
      h('span', { class: 'wiz-focus-kicker small muted' }, W.stack.length ? t('wiz.kicker.nested') : t('wiz.kicker.family')),
      h('strong', { class: 'wiz-focus-name' }, bdi(lineageOf(p)))),
    parent ? h('button', { type: 'button', class: 'btn btn-ghost btn-sm wiz-focus-back', on: { click: () => go('pop') } },
      icon('chevronStart', { size: 16, className: 'flip-rtl' }), h('span', null, tNodes('wiz.nestedBack', { name: bdi(nameOf(parent)) }))) : null);
}

// Step 0 -------------------------------------------------------------------------------------------------------

function chooseSelf(person, path = 'in') {
  ui = { choice: null, otherParent: undefined };
  groups.delete('self');
  setState({ path, self: person.id, step: STEP.SPOUSES, stack: [] });
  lastScrollTop = true;
  if (store.me !== person.id) store.setMe(person.id); // re-renders
  else rerender();
}

function commitSelf() {
  const anchor = g().person(W.anchor);
  if (!anchor) return;
  const rows = rowsOf('self');
  const row = rows[0];
  if (ui.choice !== 'spouse') row.lin = null; // the father of a child is the parent picked above
  row.err = validateRow(row);
  if (row.err) { focusRowKey = row.key; rerender(); return; }
  const ref = store.newRef();
  const person = personInput(row);
  let op;
  if (ui.choice === 'child') {
    const other = ui.otherParent && g().person(ui.otherParent) ? ui.otherParent : null;
    op = { op: 'add-person', ref, person, link: { as: 'child', of: anchor.id, with: other }, unionRef: store.newUnionRef() };
  } else {
    op = { op: 'add-person', ref, person, link: { as: 'spouse', of: anchor.id }, unionRef: store.newUnionRef() };
  }
  const ops = rowOps(row, () => op);
  const path = ui.choice;
  const L = lineageInput(row);
  const typedName = [row.ar.trim() || row.en.trim(), ...(L && !L.fatherId ? ['father', 'grandfather'] : []).map((k) => L[k].ar || L[k].en || ''), L ? L.family.ar || L.family.en || '' : '']
    .filter(Boolean).join(' ');
  const ok = addOpsFor(ops, ops.map(() => row), () => groups.delete('self'));
  if (!ok) return;
  if (!String(store.draft.submitter.name || '').trim() && typedName) store.setSubmitter({ name: typedName });
  ui = { choice: null, otherParent: undefined };
  setState({ path, self: ref, step: STEP.SPOUSES, stack: [] });
  lastScrollTop = true;
  store.setMe(ref);
}

function whoStep() {
  const graph = g();
  const me = store.me ? graph.person(store.me) : null;
  const tile = (choice, ic, title, hint) => h('button', {
    type: 'button', class: ['wiz-tile', ui.choice === choice ? 'is-active' : ''], attrs: { 'aria-pressed': String(ui.choice === choice) },
    on: { click: () => { ui = { choice, otherParent: undefined }; setState({ anchor: null }); rerender(); } },
  }, h('span', { class: 'wiz-tile-icon', attrs: { 'aria-hidden': 'true' } }, icon(ic, { size: 24 })),
  h('span', { class: 'wiz-tile-text' }, h('span', { class: 'wiz-tile-title' }, title), h('small', null, hint)));

  const parts = [
    h('h2', { class: 'wiz-step-title' }, t('wiz.step.who')),
    h('p', { class: 'muted wiz-step-lead' }, t('wiz.who.lead')),
  ];
  if (me && !ui.choice) {
    parts.push(h('button', {
      type: 'button', class: 'wiz-tile wiz-tile-me',
      on: { click: () => chooseSelf(me, W.self === me.id && W.path ? W.path : 'in') },
    }, avatar(me), h('span', { class: 'wiz-tile-text' }, h('span', { class: 'wiz-tile-title' }, tNodes('wiz.who.continueAs', { name: bdi(nameOf(me)) })), h('small', null, t('wiz.who.continueHint')))));
  }
  parts.push(h('div', { class: 'wiz-tiles' },
    tile('in', 'user', t('wiz.who.in'), t('wiz.who.inHint')),
    tile('child', 'users', t('wiz.who.child'), t('wiz.who.childHint')),
    tile('spouse', 'heart', t('wiz.who.spouse'), t('wiz.who.spouseHint'))));

  if (ui.choice === 'in') {
    parts.push(h('div', { class: 'wiz-who-pick card' },
      personPicker({ label: t('wiz.who.findSelf'), near: W.near || null, autofocus: true, onPick: (p) => chooseSelf(p) }),
      h('p', { class: 'small muted' }, t('wiz.who.notFound'))));
  } else if (ui.choice === 'child' || ui.choice === 'spouse') {
    const anchor = W.anchor ? graph.person(W.anchor) : null;
    if (!anchor) {
      parts.push(h('div', { class: 'wiz-who-pick card' },
        personPicker({
          label: ui.choice === 'child' ? t('wiz.who.findParent') : t('wiz.who.findSpouse'),
          near: W.near || null,
          autofocus: true,
          onPick: (p) => {
            setState({ anchor: p.id });
            const sp = graph.spouses(p.id) || [];
            ui.otherParent = sp.length === 1 ? sp[0].person.id : '';
            const rows = rowsOf('self');
            if (!rows.length) rows.push(newRow('self'));
            if (ui.choice === 'spouse' && p.gender) rows[0].gender = p.gender === 'm' ? 'f' : 'm';
            focusRowKey = rows[0].key;
            rerender();
          },
        })));
    } else {
      const rows = rowsOf('self');
      if (!rows.length) rows.push(newRow('self', ui.choice === 'spouse' && anchor.gender ? { gender: anchor.gender === 'm' ? 'f' : 'm' } : {}));
      const spouses = graph.spouses(anchor.id) || [];
      const other = ui.choice === 'child' && spouses.length
        ? h('div', { class: 'field wiz-other-parent' },
          h('span', { class: 'field-label' }, t('wiz.who.otherParent')),
          h('div', { class: 'chips', attrs: { role: 'radiogroup', 'aria-label': t('wiz.who.otherParent') } },
            [...spouses.map((s) => [s.person.id, nameOf(s.person)]), ['', t('wiz.who.otherUnknown')]].map(([id, label]) => h('button', {
              type: 'button', class: 'chip', attrs: { role: 'radio', 'aria-checked': String((ui.otherParent ?? '') === id), 'aria-pressed': String((ui.otherParent ?? '') === id) },
              on: { click: () => { ui.otherParent = id; rerender(); } },
            }, bdi(label)))))
        : null;
      parts.push(h('div', { class: 'wiz-who-pick card stack' },
        h('div', { class: 'wiz-anchor' },
          h('span', { class: 'small muted' }, ui.choice === 'child' ? t('wiz.who.childOf') : t('wiz.who.spouseOf')),
          h('span', { class: 'wiz-anchor-person' }, avatar(anchor, { size: 'sm' }), bdi(lineageOf(anchor), { class: 'wiz-anchor-name' })),
          h('button', { type: 'button', class: 'btn btn-ghost btn-sm', on: { click: () => { setState({ anchor: null }); rerender(); } } }, t('wiz.who.change'))),
        other,
        h('h3', { class: 'wiz-sub' }, t('wiz.who.yourDetails')),
        rowEl(rows[0], {
          kind: ui.choice === 'child' ? 'child' : 'spouse',
          index: 0,
          lineage: ui.choice === 'spouse',
          ctx: { kind: ui.choice === 'child' ? 'self-child' : 'self-spouse', anchor: anchor.id, group: 'self' },
        }),
        h('div', { class: 'row row-end' },
          h('button', { type: 'button', class: 'btn btn-primary wiz-next', on: { click: commitSelf } }, t('wiz.who.continue'), icon('chevronEnd', { size: 18, className: 'flip-rtl' })))));
    }
  }
  parts.push(h('div', { class: 'wiz-footer wiz-footer-who' },
    h('span'),
    h('button', { type: 'button', class: 'btn btn-ghost wiz-skip', on: { click: () => go(STEP.REVIEW) } }, t('wiz.skip'))));
  return h('div', { class: 'wiz-step wiz-step-who' }, ...parts);
}

// Step 1 -------------------------------------------------------------------------------------------------------

function spousesStep() {
  const F = focusId();
  const graph = g();
  const fp = graph.person(F);
  const w = gword(fp);
  const spouseGender = fp?.gender === 'm' ? 'f' : fp?.gender === 'f' ? 'm' : '';
  const key = `sp:${F}`;
  const existing = graph.spouses(F) || [];
  const makeOp = (r) => ({ op: 'add-person', ref: store.newRef(), person: personInput(r), link: { as: 'spouse', of: F }, unionRef: store.newUnionRef() });
  const commit = () => commitGroup(key, makeOp);
  const group = rowGroup({
    key, kind: 'spouse', fixedGender: spouseGender, ctx: { kind: 'spouse', F }, offset: existing.length, lineage: true,
    addLabel: t(`wiz.spouses.another.${w}`), autoOne: !existing.length, onAnother: commit,
  });
  return h('div', { class: 'wiz-step wiz-step-spouses' },
    focusHeader(F),
    h('h2', { class: 'wiz-step-title' }, tNodes(`wiz.spouses.title.${w}`, { name: bdi(nameOf(fp)) })),
    h('p', { class: 'muted wiz-step-lead' }, t('wiz.spouses.lead')),
    existing.length ? h('ul', { class: 'wiz-people' }, existing.map((s) => personLine(s.person))) : null,
    group,
    footer({ onNext: () => { if (commit()) go(nextStep()); } }));
}

// Step 2 -------------------------------------------------------------------------------------------------------

function childGroups(F) {
  const graph = g();
  const unions = graph.unionsOf(F) || [];
  const list = unions.map((u) => {
    const S = (u.partners || []).find((x) => x !== F) || null;
    // Keyed by partner set (unique among active unions), so a union created by the first committed row keeps its rows.
    return { union: u, S, key: `ch:${F}:${S || '-'}` };
  });
  if (!list.length) list.push({ union: null, S: null, key: `ch:${F}:-` });
  return list;
}

function childrenStep() {
  const F = focusId();
  const graph = g();
  const fp = graph.person(F);
  const groupsList = childGroups(F);
  const makeOpFor = (S) => (r) => ({ op: 'add-person', ref: store.newRef(), person: personInput(r), link: { as: 'child', of: F, with: S || null }, unionRef: store.newUnionRef() });
  // Every union's rows in one go (owner mode: one commit for the step).
  const commitAll = () => commitGroups(groupsList.map((gr) => ({ key: gr.key, makeOp: makeOpFor(gr.S) })));
  let firstEmptyAuto = true;
  const cards = groupsList.map((gr) => {
    const kids = gr.union ? graph.childrenOfUnion(gr.union.id) : [];
    const Sp = gr.S ? graph.person(gr.S) : null;
    const title = Sp ? t('wiz.children.with', { a: nameOf(fp), b: nameOf(Sp) }) : t('wiz.children.alone', { a: nameOf(fp) });
    const autoOne = !kids.length && firstEmptyAuto;
    if (autoOne) firstEmptyAuto = false;
    return h('section', { class: 'wiz-union card' },
      h('h3', { class: 'wiz-union-title' }, Sp ? avatar(Sp, { size: 'sm' }) : null, bdi(title)),
      kids.length ? h('ul', { class: 'wiz-people' }, kids.map((c) => personLine(c, {
        trailing: h('button', {
          type: 'button', class: 'btn btn-ghost btn-sm wiz-addfamily',
          on: { click: () => { if (!commitAll()) return; W.stack.push(c.id); setState({ stack: W.stack, step: STEP.SPOUSES }); lastScrollTop = true; rerender(); } },
        }, icon('users', { size: 16 }), t(`wiz.children.addFamily.${gword(c)}`)),
      }))) : null,
      rowGroup({
        key: gr.key, kind: 'child', ctx: { kind: 'child', F, S: gr.S }, offset: kids.length,
        addLabel: t('wiz.children.another'), autoOne, onAnother: () => commitGroup(gr.key, makeOpFor(gr.S)),
      }));
  });
  const nested = W.stack.length > 0;
  return h('div', { class: 'wiz-step wiz-step-children' },
    focusHeader(F),
    h('h2', { class: 'wiz-step-title' }, tNodes('wiz.children.title', { name: bdi(nameOf(fp)) })),
    h('p', { class: 'muted wiz-step-lead' }, t('wiz.children.lead')),
    ...cards,
    footer({
      onNext: () => { if (commitAll()) go(nextStep()); },
      nextLabel: nested ? t('common.done') : t('wiz.next'),
    }));
}

// Step 4 -------------------------------------------------------------------------------------------------------

/** "Is she also the mother of …?" for a missing parent while the birth union has other children: `${F}:${gender}` →
 *  'union' | 'only' (default 'union', as in the add-parent dialog). */
const parentScope = new Map();

function listNames(people, max = 3) {
  const shown = people.length > max ? people.slice(0, max - 1) : people;
  const names = shown.map((p) => nameOf(p)).join(lang() === 'ar' ? '، ' : ', ');
  return shown.length < people.length ? t('wiz.parents.more', { names, n: people.length - shown.length }) : names;
}

function parentsStep() {
  const F = W.self;
  const graph = g();
  const fp = graph.person(F);
  const B = graph.birthUnion(F);
  const partners = B ? (B.partners || []).map((x) => graph.person(x)).filter(Boolean) : [];
  const full = partners.length >= 2; // both parents recorded: nothing to add (changing them is a person-page action)
  const father = graph.father(F) || (full ? partners.find((p) => p.gender !== 'f') : null) || null;
  const mother = graph.mother(F) || (full ? partners.find((p) => p.id !== father?.id) : null) || null;
  const shared = B ? (graph.childrenOfUnion(B.id) || []).filter((c) => c.id !== F) : [];
  const sibs = graph.siblings(F) || { full: [], half: [], unspecified: [] };
  const sibList = [...sibs.full, ...sibs.half.map((x) => x.person), ...sibs.unspecified];
  const scopeOf = (gender) => (shared.length ? parentScope.get(`${F}:${gender}`) || 'union' : null);
  const parentOp = (scope) => (r) => ({
    op: 'add-person', ref: store.newRef(), person: personInput(r), link: { as: 'parent', of: F, ...(scope ? { scope } : {}) }, unionRef: store.newUnionRef(),
  });
  const sibOp = (r) => ({ op: 'add-person', ref: store.newRef(), person: personInput(r), link: { as: 'sibling', of: F, share: 'both' }, unionRef: store.newUnionRef() });
  // A new father whose name (then his father's) starts F's family-name field («حسن كابلي»): trimmed in the same save.
  const fatherNames = (r) => fatherChain(biInput(r), lineageInput(r), g());
  const trimOps = (r) => { const op = surnameTrimOp(g().person(F), fatherNames(r)); return op ? [op] : []; };
  const trimFamily = (r) => { const names = fatherNames(r); return names.length ? trimmedSurname(g().person(F), names) : null; };
  const nameNote = (r) => {
    const chain = fatherNames(r);
    const sum = chain.length ? trimSummary(g().person(F), chain, lang()) : null;
    return sum ? t(sum.same ? 'wiz.row.nameTrim' : 'wiz.row.nameTrim.changes', sum) : '';
  };
  /**
   * Parents first (the siblings then join their union), all in one go (owner mode: one commit for the step). A parent
   * "of all of them" goes before one "only of F": ops.js reads scope "union" as F's birth union at that moment, so
   * the "only" parent, coming second, moves F alone under the pair and the others keep the first one. Two "only"
   * answers: the second simply joins the record the first one made for F.
   */
  const parentGroups = () => {
    const typed = ['m', 'f'].filter((gd) => !(gd === 'm' ? father : mother) && rowsOf(`par:${gd}:${F}`).some((r) => !isBlank(r)));
    const order = [...typed].sort((a, b) => Number(scopeOf(a) === 'only') - Number(scopeOf(b) === 'only'));
    return order.map((gd, i) => ({
      key: `par:${gd}:${F}`,
      makeOp: parentOp(i > 0 && scopeOf(order[0]) === 'only' ? 'union' : scopeOf(gd)),
      ...(gd === 'm' ? { afterOps: trimOps, familyOf: trimFamily } : {}),
    }));
  };
  const commitAll = () => commitGroups([...parentGroups(), { key: `sib:${F}`, makeOp: sibOp }]);
  const scopeChoice = (gender) => {
    if (!shared.length) return null;
    const cur = scopeOf(gender);
    return h('div', { class: 'wiz-scope' },
      h('p', { class: 'small wiz-scope-q' }, tNodes(`wiz.parents.scope.${gender}`, { names: bdi(listNames(shared)) })),
      segmented(t(`wiz.parents.scope.${gender}`, { names: listNames(shared) }), [
        ['union', t('wiz.parents.scope.union')],
        ['only', t('wiz.parents.scope.only', { name: nameOf(fp) })],
      ], cur, (v) => parentScope.set(`${F}:${gender}`, v), 'wiz-scope-choice'));
  };
  const parentBlock = (gender, person, labelKey) => h('div', { class: 'wiz-parent' },
    h('h3', { class: 'wiz-sub' }, t(labelKey)),
    person
      ? h('ul', { class: 'wiz-people' }, personLine(person))
      : [rowGroup({ key: `par:${gender}:${F}`, kind: 'parent', fixedGender: gender, ctx: { kind: 'other', F }, autoOne: true, lineage: true, note: gender === 'm' ? nameNote : null }), scopeChoice(gender)]);
  return h('div', { class: 'wiz-step wiz-step-parents' },
    focusHeader(F),
    h('h2', { class: 'wiz-step-title' }, tNodes('wiz.parents.title', { name: bdi(nameOf(fp)) })),
    h('p', { class: 'muted wiz-step-lead' }, t('wiz.parents.lead')),
    h('div', { class: 'notice notice-info wiz-public' }, icon('globe'), h('p', null, t('draft.publicText'))),
    h('div', { class: 'card stack wiz-parents' },
      parentBlock('m', father, 'wiz.parents.father'),
      parentBlock('f', mother, 'wiz.parents.mother')),
    h('section', { class: 'card wiz-siblings' },
      h('h3', { class: 'wiz-sub' }, t('wiz.parents.siblings')),
      sibList.length ? h('ul', { class: 'wiz-people' }, sibList.map((p) => personLine(p))) : null,
      rowGroup({
        key: `sib:${F}`, kind: 'sibling', ctx: { kind: 'sibling', sibs: sibList, F }, offset: sibList.length,
        addLabel: t('wiz.parents.another'), autoOne: !sibList.length, onAnother: () => commitGroup(`sib:${F}`, sibOp),
      })),
    footer({ onNext: () => { if (commitAll()) go(STEP.REVIEW); } }));
}

// Step 5 -------------------------------------------------------------------------------------------------------

function reviewStep() {
  const ops = store.draft.ops;
  const summary = ops.length ? draftSummary() : { lines: [], title: '' };
  if (ownerMode()) return ownerReviewStep(ops, summary);
  return h('div', { class: 'wiz-step wiz-step-review' },
    h('h2', { class: 'wiz-step-title' }, t('wiz.review.title')),
    h('p', { class: 'muted wiz-step-lead' }, ops.length ? t('wiz.review.lead') : t('wiz.review.empty')),
    ops.length ? h('section', { class: 'card wiz-review' },
      summary.title && ops.length > 1 ? h('p', { class: 'draft-summary-title' }, bdi(summary.title)) : null,
      h('ol', { class: 'draft-ops wiz-review-list' }, ops.map((op, i) => {
        const { cat, icon: ic } = opIcon(op);
        return h('li', { class: ['draft-op', `draft-op-${cat}`] },
          h('span', { class: 'draft-op-num', attrs: { 'aria-hidden': 'true' } }, String(i + 1)),
          h('span', { class: 'draft-op-icon', attrs: { 'aria-hidden': 'true' } }, icon(ic, { size: 16 })),
          h('span', { class: 'draft-op-text' }, bdi(summary.lines[i] || '')));
      })),
      h('p', { class: 'small muted' }, t('wiz.review.count', { n: ops.length }))) : null,
    h('div', { class: 'wiz-review-actions' },
      ops.length ? h('a', { class: 'btn btn-primary btn-lg btn-block wiz-send', href: '#/draft' }, icon('send', { size: 20 }), t('wiz.review.send')) : null,
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'btn', on: { click: () => { W.stack = []; setState({ stack: [] }); go(W.self ? STEP.CHILDREN : STEP.WHO); } } }, icon('plus', { size: 18 }), t('wiz.review.more')),
        h('button', { type: 'button', class: 'btn btn-ghost btn-sm', on: { click: () => back() } }, t('common.back')))));
}

// ---------------------------------------------------------------------------------------------------------------

function restart() {
  W = fresh(lastQuery.near || null);
  ui = { choice: null, otherParent: undefined };
  groups.clear();
  parentScope.clear();
  saveState();
  lastScrollTop = true;
  rerender();
}

/** Owner mode: the entries are already in the tree — "Done" (plus anything that could not be saved yet). */
function ownerReviewStep(ops, summary) {
  const saving = store.saving.length > 0;
  const doneHref = W.self && g().person(W.self) ? `#/p/${encodeURIComponent(W.self)}` : '#/';
  return h('div', { class: 'wiz-step wiz-step-review wiz-review-owner' },
    h('h2', { class: 'wiz-step-title' }, t('wiz.review.ownerTitle')),
    h('p', { class: 'muted wiz-step-lead' }, t('wiz.review.ownerLead')),
    saving ? h('p', { class: 'small wiz-owner-saving', attrs: { role: 'status' } }, h('span', { class: 'spinner owner-pill-spin', attrs: { 'aria-hidden': 'true' } }), ' ', t('wiz.review.ownerSaving')) : null,
    ops.length ? h('section', { class: 'card wiz-review' },
      h('p', { class: 'small' }, t('wiz.review.ownerUnsaved')),
      h('ol', { class: 'draft-ops wiz-review-list' }, ops.map((op, i) => {
        const { cat, icon: ic } = opIcon(op);
        return h('li', { class: ['draft-op', `draft-op-${cat}`] },
          h('span', { class: 'draft-op-num', attrs: { 'aria-hidden': 'true' } }, String(i + 1)),
          h('span', { class: 'draft-op-icon', attrs: { 'aria-hidden': 'true' } }, icon(ic, { size: 16 })),
          h('span', { class: 'draft-op-text' }, bdi(summary.lines[i] || '')));
      })),
      h('a', { class: 'btn btn-sm', href: '#/draft' }, t('wiz.review.ownerSave'))) : null,
    h('div', { class: 'wiz-review-actions' },
      h('a', { class: 'btn btn-primary btn-lg btn-block wiz-send wiz-done', href: doneHref }, icon('check', { size: 20 }), t('wiz.review.done')),
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'btn', on: { click: () => { W.stack = []; setState({ stack: [] }); go(W.self ? STEP.CHILDREN : STEP.WHO); } } }, icon('plus', { size: 18 }), t('wiz.review.more')),
        h('button', { type: 'button', class: 'btn btn-ghost btn-sm', on: { click: () => back() } }, t('common.back')))));
}

/**
 * Owner saves turn temp refs (newN) into real ids: follow them in the wizard's state and in the keys of rows still
 * being typed (so nothing resets and no typed row is lost).
 */
function followSaved() {
  if (!Object.keys(store.aliases || {}).length) return;
  const f = (id) => (id ? store.realId(id) : id);
  const next = { self: f(W.self), anchor: f(W.anchor), near: f(W.near), stack: W.stack.map(f) };
  if (next.self !== W.self || next.anchor !== W.anchor || next.near !== W.near || next.stack.some((x, i) => x !== W.stack[i])) setState(next);
  for (const key of [...groups.keys()]) {
    const moved = key.split(':').map((part) => store.realId(part)).join(':');
    if (moved === key) continue;
    const rows = groups.get(key);
    groups.delete(key);
    if (!groups.has(moved) || !groups.get(moved).length) groups.set(moved, rows);
  }
  for (const rows of groups.values()) {
    for (const r of rows) {
      if (r.lin?.fatherId) r.lin.fatherId = f(r.lin.fatherId);
      if (r.lin?.motherId) r.lin.motherId = f(r.lin.motherId);
    }
  }
  for (const [key, v] of [...parentScope]) {
    const moved = key.split(':').map((part) => store.realId(part)).join(':');
    if (moved !== key) { parentScope.delete(key); parentScope.set(moved, v); }
  }
}

function render(root, params, query = {}) {
  lastRoot = root;
  lastQuery = query || {};
  root.replaceChildren();
  followSaved();
  // ?near= scopes the first step's search.
  if (query.near && W.step === STEP.WHO && W.near !== query.near) setState({ near: query.near });
  // The person the steps are about must still exist (the draft may have been cleared or sent and dropped).
  const graph = g();
  let notice = null;
  if (W.step !== STEP.WHO && W.step !== STEP.REVIEW && (!W.self || !graph.person(W.self))) {
    W = fresh(query.near || W.near || null);
    saveState();
    notice = h('div', { class: 'notice notice-info' }, icon('info'), h('p', null, t('wiz.reset')));
  }
  if (W.stack.some((id) => !graph.person(id))) setState({ stack: W.stack.filter((id) => graph.person(id)) });
  if (W.step === STEP.PARENTS && W.stack.length) setState({ stack: [] }); // the parents step is about W.self

  let body;
  if (W.step === STEP.WHO) body = whoStep();
  else if (W.step === STEP.SPOUSES) body = spousesStep();
  else if (W.step === STEP.CHILDREN) body = childrenStep();
  else if (W.step === STEP.PARENTS) body = parentsStep();
  else body = reviewStep();

  root.append(...[
    h('header', { class: 'page-head wiz-head' },
      h('div', { class: 'row row-between wiz-head-row' },
        h('h1', null, t('wiz.title')),
        W.step !== STEP.WHO || W.self ? h('button', { type: 'button', class: 'btn btn-ghost btn-sm wiz-restart', on: { click: restart } }, icon('restore', { size: 16 }), t('wiz.restart')) : null),
      W.step === STEP.WHO ? h('p', { class: 'lead' }, ownerMode() ? t('wiz.leadOwner') : t('wiz.lead')) : null),
    stepper(),
    notice,
    h('div', { class: 'wiz-body' }, body),
    h('div', { class: 'wiz-help' }, whatsappLink()),
  ].filter(Boolean));
  if (lastFocusId) {
    const want = lastFocusId;
    requestAnimationFrame(() => {
      const el = document.getElementById(want);
      const cur = document.activeElement;
      if (el && el !== cur && (!cur || cur === document.body || !cur.isConnected)) el.focus({ preventScroll: true });
    });
  }
  if (lastScrollTop) {
    lastScrollTop = false;
    lastFocusId = null;
    requestAnimationFrame(() => { try { window.scrollTo({ top: 0 }); } catch { /* ignore */ } });
  }
}

export default {
  title: () => t('wiz.title'),
  render,
};
