// Dialogs for proposing changes (docs/SPEC.md §3.3, §3.4, §7.4, §7.5). Every export takes a person id and resolves
// to true when operations were added to the visitor's draft proposal (false when cancelled):
//
//   openEditPerson(id)            "Correct info"
//   openAddRelative(id, as)       as: 'child' | 'spouse' | 'parent' | 'sibling' — one or several people of that
//                                 relation in one save («+ ابن أو ابنة أخرى»…); spouses and parents may get their
//                                 father, grandfather and family name typed with them (lineage «+»)
//   openAddRelativeSheet(id)      4 big tiles → the specific add dialog
//   openMarkAs(id)                deceased / living / verified / needs-info / duplicate / private …
//   openReorderChildren(id)       picks the union when there are several
//   openReorderSpouses(id)
//   openChangeParents(id)         move-person (REPARENT needs a separate approval)
//   openLinkExisting(id)          link someone already in the tree as spouse / child / parent
//   openMerge(id)                 merge a duplicate record
//   openRequestRemoval(id)        soft removal with reason code + typed-name confirmation
//   openMoreOptions(id)           sheet listing the secondary actions of the person page
//   openMilkTies(id, {mode})      «الرضاع»: who nursed whom (mode 'mother' | 'father' | 'child' | null = ask),
//                                 a person already in the tree or a new one, several children in one save, her
//                                 husband as milk father; the recorded bonds with «إزالة» (core/milk.js builds the ops)
//
// Each dialog builds ops, trial-applies them on top of the draft (errors stay inline and the dialog stays open;
// warnings such as POSSIBLE_DUPLICATE / NAME_LOOKS_FULL / MINOR_DETAIL / STALE_EDIT / REPARENT are shown for
// confirmation), then store.addOps() and a toast linking to #/draft — or, in owner mode (js/owner.js), the change is
// saved straight into the tree and the toast says "Saved — live on the site in about a minute" (ui.js notifyAdded).
// Before adding a person, a quick duplicate check asks "Is it one of these?" so an existing record can be linked
// instead. Never inserts user data as HTML.
import { h, icon, bdi, toast, copyText } from '../dom.js';
import { t, register, lang, fmtNumber } from '../i18n.js';
import { store } from '../store.js';
import { nameOf, lineageOf, avatar, nameLabel, yearsOf, whatsappUrl, ownerName, notifyAdded, ownerMode } from '../ui.js';
import { personPicker, neighbourhood } from './picker.js';
import { personForm, dateInput, field, bilingualInputs, lineageContradicts } from './person-form.js';
import { formatIssue } from '../core/messages.js';
import { refNames } from '../core/describe.js';
import { opRefs } from '../core/ops.js';
import { REASON_CODES, LIMITS, isPersonId, isUnionId, isTempUnionRef } from '../core/schema.js';
import { normalizeArabic, skeletonKey, personName, displayName } from '../core/names.js';
import { englishOf } from '../core/translit.js';
import { lineageOps, lineageIsEmpty, fatherChain, surnameTrimOp, trimSummary, trimmedSurname } from '../core/lineage.js';
import {
  husbandsOf, wivesOf, canBeMilkChild, canBeMilkMother, milkTieOps, milkRows, milkRemovalOps, milkSiblingsAfter,
} from '../core/milk.js';

register({
  en: {
    'dlg.saveToDraft': 'Save to my proposal',
    'dlg.addToDraft': 'Add to my proposal',
    'dlg.addAnyway': 'Yes, add it anyway',
    'dlg.confirmWarnings': 'Please check these points before continuing:',
    'dlg.fixErrors': 'This cannot be added yet:',
    'dlg.nothingChanged': 'Nothing was changed.',
    'dlg.cancel': 'Cancel',
    'dlg.back': 'Back',
    'dlg.close': 'Close',
    'dlg.pendingOnly': '{name} is only in your proposal so far. To undo it, remove that change on the proposal page.',
    'dlg.openDraft': 'Open my proposal',
    'dlg.reviewNote': 'Nothing changes on the tree until {owner} reviews and approves your proposal.',
    // add relative
    'dlg.add.child': 'Add a son or daughter',
    'dlg.add.spouse': 'Add a husband or wife',
    'dlg.add.parent': 'Add a father or mother',
    'dlg.add.sibling': 'Add a brother or sister',
    'dlg.addRelative': 'Add a relative',
    'dlg.addRelativeOf': 'Add a relative of {name}',
    'dlg.tile.child': 'Son or daughter',
    'dlg.tile.spouse': 'Husband or wife',
    'dlg.tile.parent': 'Father or mother',
    'dlg.tile.sibling': 'Brother or sister',
    'dlg.tile.parentsFull': 'Both are recorded',
    'dlg.wizardHint': 'Adding a whole family at once?',
    'dlg.wizardLink': 'Use the family wizard',
    'dlg.otherParent.f': 'Who is the mother?',
    'dlg.otherParent.m': 'Who is the father?',
    'dlg.otherParent.u': 'Who is the other parent?',
    'dlg.anotherMother': 'Another mother (not listed)',
    'dlg.anotherFather': 'Another father (not listed)',
    'dlg.anotherParent': 'Another parent (not listed)',
    'dlg.anotherHint.f': 'She will also be added as the wife of {name}.',
    'dlg.anotherHint.m': 'He will also be added as the husband of {name}.',
    'dlg.anotherHint.u': 'Will also be added as the spouse of {name}.',
    'dlg.parentUnknown': 'Not known',
    'dlg.parentUnknown.f': 'Not known',
    'dlg.parentUnknown.m': 'Not known',
    'dlg.parentUnknown.u': 'Not known',
    'dlg.parentUnknownHint.f': 'She can be added later.',
    'dlg.parentUnknownHint.m': 'He can be added later.',
    'dlg.parentUnknownHint.u': 'It can be added later.',
    'dlg.otherName': 'Her or his first name',
    'dlg.otherNameRequired.f': 'Please write the name, or choose “Not known”.',
    'dlg.otherNameRequired.m': 'Please write the name, or choose “Not known”.',
    'dlg.otherNameRequired.u': 'Please write the name, or choose “Not known”.',
    'dlg.chooseOne': 'Please choose one of the options.',
    'dlg.kind': 'This child is…',
    'dlg.kindToggle': 'A child by kafala or nursing?',
    'dlg.kind.bio': 'Their own child',
    'dlg.kind.foster': 'Raised under kafala (foster child)',
    'dlg.kind.tieHint': 'This records a kafala bond, not parentage.',
    'dlg.spouseSearch': 'Is the husband or wife already in the tree?',
    'dlg.spouseSearchHint': 'Spouses from another branch may already be listed — linking keeps one record per person.',
    'dlg.spouseNew': 'Not in the tree — add a new person',
    'dlg.spouseStatus': 'Marriage',
    'dlg.current': 'Current marriage',
    'dlg.former': 'Former (ended)',
    'dlg.linkThem': 'Link them',
    'dlg.chosen': 'Chosen:',
    'dlg.change': 'Change',
    'dlg.parentsFull': 'Both parents of {name} are already in the tree. To replace one of them, use “Change parents”.',
    'dlg.changeParents': 'Change parents',
    'dlg.scope': 'Is this also the {role} of {siblings}?',
    'dlg.pron.m': 'he',
    'dlg.pron.f': 'she',
    'dlg.pron.u': 'this person',
    'dlg.scope.union': 'Yes, of all of them',
    'dlg.scope.only': 'No, only of {name}',
    'dlg.role.m': 'father',
    'dlg.role.f': 'mother',
    'dlg.role.u': 'parent',
    'dlg.share': 'Which parents do they share?',
    'dlg.share.both': 'Same father and mother',
    'dlg.share.father': 'Same father only',
    'dlg.share.mother': 'Same mother only',
    'dlg.share.noFather': 'The father is not recorded yet.',
    'dlg.share.noMother': 'The mother is not recorded yet.',
    'dlg.share.noParents': 'Parents are not recorded yet — they will be grouped as siblings.',
    'dlg.siblingOther.m': 'Their mother',
    'dlg.siblingOther.f': 'Their father',
    // several at once
    'dlg.another.child': 'Another son or daughter',
    'dlg.another.sibling': 'Add another brother or sister',
    'dlg.another.spouse.m': 'Another wife',
    'dlg.another.spouse.f': 'Another husband',
    'dlg.another.spouse.u': 'Another husband or wife',
    'dlg.another.parent.m': 'Add the mother too',
    'dlg.another.parent.f': 'Add the father too',
    'dlg.another.parent.u': 'Add the other parent too',
    'dlg.entryRemove': 'Remove person {n}',
    'dlg.fixEntries': 'Some of them need a correction — see the marked ones below.',
    'dlg.parentsPair': 'Please make one of them the father and the other the mother.',
    'dlg.scope.both': 'Are they also the parents of {siblings}?',
    'dlg.dupFor': '{name} — {n} of {total}',
    'dlg.willLink': 'Will be linked to this person already in the tree',
    'dlg.nameTrim': 'The family name loses “{removed}” and becomes “{rest}”; the name stays:',
    'dlg.nameTrim.changes': 'The family name loses “{removed}” and becomes “{rest}”; the name becomes:',
    // duplicates
    'dlg.dupTitle.m': 'Is he one of these?',
    'dlg.dupTitle.f': 'Is she one of these?',
    'dlg.dupLead': 'These people in the tree have a similar name. If one of them is the same person, linking avoids a duplicate.',
    'dlg.dupYes': 'Yes, link them',
    'dlg.dupNo': 'No, add a new person',
    'dlg.dupNoParents': 'No parents recorded',
    // edit
    'dlg.edit': 'Correct the information',
    'dlg.editLead': 'Change only what needs correcting. Empty fields can be filled in.',
    // mark
    'dlg.mark': 'Mark as…',
    'dlg.mark.deceased': 'Passed away',
    'dlg.mark.deceasedHint': 'The date of death can be added if known.',
    'dlg.mark.living': 'Living (not deceased)',
    'dlg.mark.livingHint': 'Removes the recorded death.',
    'dlg.mark.verified': 'Verified',
    'dlg.mark.verifiedHint': 'The details were confirmed with the family — for this person and all their descendants (a ✓ on each).',
    'dlg.mark.unverified': 'Not verified',
    'dlg.mark.unverifiedHint': 'Removes the “verified” mark.',
    'dlg.mark.needs-info': 'Needs information',
    'dlg.mark.needsInfoHint': 'Asks relatives to help complete this person’s details.',
    'dlg.mark.needsInfoNote': 'What is missing?',
    'dlg.mark.needsInfoPh': 'e.g. the mother’s name, the year of birth',
    'dlg.mark.info-complete': 'Information complete',
    'dlg.mark.infoCompleteHint': 'Removes the “needs information” request.',
    'dlg.mark.duplicate': 'Duplicate of another record',
    'dlg.mark.duplicateHint': 'Flags it for the owner. To combine the two records, use “Merge a duplicate”.',
    'dlg.mark.duplicateOf': 'Which record is the same person?',
    'dlg.mark.duplicateRequired': 'Please choose the other record.',
    'dlg.mark.not-duplicate': 'Not a duplicate',
    'dlg.mark.notDuplicateHint': 'Clears the duplicate flag.',
    'dlg.mark.private': 'Private (hide details)',
    'dlg.mark.privateHint': 'For someone who asked to be hidden: the name is withheld and the place of birth, work, bio and photo are cleared; only the birth year stays. Family links are kept.',
    'dlg.mark.deathDate': 'Year of death (optional)',
    // reorder
    'dlg.reorderChildren': 'Re-arrange children',
    'dlg.reorderSpouses': 'Re-arrange spouses',
    'dlg.reorderLead': 'Drag the handle, or use the arrow buttons, to put them in the right order (eldest first).',
    'dlg.reorderSpousesLead': 'Drag the handle, or use the arrow buttons, to put the marriages in order (first marriage first).',
    'dlg.whichFamily': 'Which family?',
    'dlg.childrenWith': 'Children with {name}',
    'dlg.childrenOtherUnknown': 'Children (other parent not recorded)',
    'dlg.nChildren': '{n} children',
    'dlg.moveUp': 'Move {name} up',
    'dlg.moveDown': 'Move {name} down',
    'dlg.dragHandle': 'Drag to move {name}. Arrow keys move it too.',
    'dlg.movedTo': '{name}: position {n}',
    'dlg.sortByYear': 'Sort by year of birth',
    'dlg.nothingToReorder': 'There is nothing to re-arrange here yet.',
    'dlg.unknownSpouse': 'Spouse not recorded',
    'dlg.cannotReorderNew': 'This family was just created in your proposal; it can be re-arranged after it is approved.',
    // change parents
    'dlg.changeParentsLead': 'Choose the correct father and mother of {name}. Only {name} moves; brothers and sisters stay as they are.',
    'dlg.reparentWarn': 'Replacing a parent who is already recorded moves {name} and their descendants to another branch, so it needs the owner’s separate approval.',
    'dlg.father': 'Father',
    'dlg.mother': 'Mother',
    'dlg.notKnown': 'Not known',
    'dlg.clear': 'Clear',
    'dlg.pickParent': 'Search for the {role}…',
    'dlg.needOneParent': 'Please choose at least one parent.',
    // link existing
    'dlg.link': 'Link a person already in the tree',
    'dlg.linkLead': 'For someone who is already in the tree but not yet connected to {name}.',
    'dlg.linkAs': 'This person is {name}’s…',
    'dlg.linkAs.spouse': 'Husband or wife',
    'dlg.linkAs.child': 'Son or daughter',
    'dlg.linkAs.parent': 'Father or mother',
    'dlg.linkAs.sibling': 'Brother or sister',
    'dlg.linkPick': 'Who?',
    'dlg.linkPickRequired': 'Please choose a person.',
    'dlg.linkReparent': '{name} already has parents recorded. Moving them needs the owner’s separate approval.',
    'dlg.noSiblingUnion': 'Please add a parent of {name} first, then link the brother or sister.',
    'dlg.parentSameGender': '{name} already has a {role} recorded.',
    // merge
    'dlg.merge': 'Merge a duplicate',
    'dlg.mergeLead': 'When the same person was entered twice, the two records can be combined into one. Details, marriages and children are kept.',
    'dlg.mergeApproval': 'Merging needs the owner’s special approval before it appears.',
    'dlg.mergePick': 'Which record is the same person as {name}?',
    'dlg.mergeKeep': 'Which record should stay?',
    'dlg.mergeKeepThis': 'Keep this one',
    'dlg.mergeParents': 'They have different parents. Which parents are correct?',
    'dlg.mergeParentsOf': 'The parents of this record: {names}',
    'dlg.mergeNew': 'Only records that are already approved can be merged.',
    'dlg.mergeRequired': 'Please choose the duplicate record.',
    'dlg.mergeStats': 'Parents: {p} · Spouses: {s} · Children: {c}',
    // removal
    'dlg.remove': 'Request removal',
    'dlg.removeLead': 'Removal hides {name} from the tree. It can be restored later, and it needs the owner’s separate approval.',
    'dlg.removeReason': 'Why should it be removed?',
    'dlg.reason.duplicate': 'This person is listed twice',
    'dlg.reason.entered-by-mistake': 'Added by mistake',
    'dlg.reason.wrong-parents': 'Linked to the wrong family',
    'dlg.reason.person-requested': 'The person asked to be removed',
    'dlg.reason.other': 'Another reason',
    'dlg.reasonChoose': 'Choose a reason…',
    'dlg.reasonRequired': 'Please choose a reason.',
    'dlg.reasonDuplicateHint': 'Merging keeps the information of both records — usually better than removing.',
    'dlg.reasonWrongParentsHint': 'If only the parents are wrong, changing the parents keeps this person in the tree.',
    'dlg.reasonOther': 'Reasons are never published. Please explain the reason privately to {owner} on WhatsApp.',
    'dlg.reasonOtherLink': 'Message {owner} on WhatsApp',
    'dlg.reasonOtherText': 'About removing {name} from the family tree: {link}',
    'dlg.useMerge': 'Merge a duplicate instead',
    'dlg.useChangeParents': 'Change parents instead',
    'dlg.consequences': 'What will happen',
    'dlg.cons.hidden': '{name} will no longer appear in the tree (the record is kept and can be restored).',
    'dlg.cons.unions': 'The marriage records with {names} will be hidden too.',
    'dlg.cons.approval': 'The owner must approve removals separately.',
    'dlg.blockedChildren': '{name} has children in the tree ({names}). Removing {name} would cut them off from the family, so it is not possible.',
    'dlg.blockedChildrenHint': 'If {name} was linked to the wrong parents, change the parents. If it is a duplicate, merge the two records.',
    'dlg.blockedRoot': '{name} is the root of the family tree and cannot be removed.',
    'dlg.typeName': 'To confirm, please type the name: {name}',
    'dlg.typeNameWrong': 'The name does not match yet.',
    'dlg.redact': 'Also erase their personal details completely',
    'dlg.redactHint': 'Recommended when the person asked to be removed: the name and details are cleared, not just hidden.',
    'dlg.removeSubmit': 'Request removal',
    // more options
    'dlg.more': 'More options',
    'dlg.group.change': 'Changes',
    'dlg.group.share': 'Share and explore',
    'dlg.opt.mark': 'Mark as…',
    'dlg.opt.markHint': 'Passed away, verified, needs information, private…',
    'dlg.opt.reorderChildren': 'Re-arrange children',
    'dlg.opt.reorderSpouses': 'Re-arrange spouses',
    'dlg.opt.changeParents': 'Change parents',
    'dlg.opt.link': 'Link a person already in the tree',
    'dlg.opt.merge': 'Merge a duplicate',
    'dlg.opt.share': 'Share on WhatsApp',
    'dlg.opt.invite': 'Invite a relative to add their family',
    'dlg.opt.tree': 'View in the tree',
    'dlg.opt.ancestors': 'View ancestors',
    'dlg.opt.related': 'How are we related?',
    'dlg.opt.marriage': 'Marriage details',
    'dlg.opt.marriageHint': 'Status, date and place of a marriage',
    'dlg.marriage': 'Marriage details',
    'dlg.marriageWith': 'Marriage to {name}',
    'dlg.whichMarriage': 'Which marriage?',
    'dlg.marriageStatus': 'Status',
    'dlg.mstatus.married': 'Married',
    'dlg.mstatus.divorced': 'Ended (divorce)',
    'dlg.mstatus.divorcedHint': 'On the family trees, a gap between the two (without children, it is not drawn); elsewhere on the site, like any marriage.',
    'dlg.mstatus.widowed': 'Ended by a death',
    'dlg.mstatus.unknown': 'Not known',
    'dlg.marriageDate': 'Date of marriage (optional)',
    'dlg.divorceDate': 'Date it ended (optional)',
    'dlg.marriagePlace': 'Place of marriage (optional)',
    'dlg.marriageNote': 'Note (optional)',
    'dlg.marriageNotePh': 'e.g. remarried in 1980',
    'dlg.noMarriage': 'No marriage is recorded for {name} yet.',
    'dlg.cannotEditNewUnion': 'This marriage is part of a change that is not sent yet; its details can be added once it is approved.',
    'dlg.opt.remove': 'Request removal',
    'dlg.shareText': '{name} — on our family tree:\n{link}',
    'dlg.invite': 'Invite a relative',
    'dlg.inviteLead': 'Send this link to a relative from {name}’s family. It opens a simple form to add their own family.',
    'dlg.inviteText': 'Salam! Our family tree is online. Please add your family here — it only takes a few minutes:\n{link}',
    'dlg.copyLink': 'Copy the link',
    'dlg.linkCopied': 'Link copied',
    'dlg.copyFailed': 'Could not copy — please select the link and copy it.',
    'dlg.sendWhatsApp': 'Send on WhatsApp',
    // Owner mode (the keeper's changes go straight into the tree; the keeper IS the approver)
    'dlg.saveToDraft.owner': 'Save to the tree',
    'dlg.addToDraft.owner': 'Save to the tree',
    'dlg.reparentWarn.owner': 'Replacing a parent who is already recorded moves {name} and their descendants to another branch. It is saved straight into the tree.',
    'dlg.linkReparent.owner': '{name} already has parents recorded; linking moves them to this family.',
    'dlg.mergeApproval.owner': 'The merge is saved straight into the tree. It can be undone only by restoring from the history on GitHub.',
    'dlg.removeLead.owner': 'Removal hides {name} from the tree. It can be restored later from Owner tools.',
    'dlg.cons.approval.owner': 'It is saved straight into the tree (owner mode).',
    'dlg.removeSubmit.owner': 'Remove from the tree',
    // nursing (rada'a) — openMilkTies
    'dlg.tile.milk': 'A milk mother or milk child',
    'dlg.opt.milk': 'Nursing (rada’a)',
    'dlg.opt.milkHint': 'Add or remove a milk mother or child',
    'dlg.linkAs.milkChild': 'A milk son or daughter',
    'dlg.linkAs.milkMother': 'A milk mother (she nursed them)',
    'dlg.kind.milkOpen': 'A milk son or daughter (nursed)',
    'dlg.kind.milkNeedsWife': 'A milk child is recorded with the wife who nursed: please add her first.',
    'milk.title': 'Nursing (rada’a)',
    'milk.lead': 'Records a nursing bond as the family knows it. It does not change lineage and never shows in the tree as parentage.',
    'milk.disclaimer': 'A family record, not a religious ruling; ask a scholar about the conditions.',
    'milk.mode': 'What should be recorded?',
    'milk.mode.mother': '{name} nursed a child',
    'milk.mode.father': 'One of his wives nursed a child',
    'milk.mode.child.m': '{name} was nursed by a woman',
    'milk.mode.child.f': '{name} was nursed by a woman',
    'milk.mode.child.u': '{name} was nursed by a woman',
    'milk.whichWife': 'Which of his wives nursed?',
    'milk.whoNursedBy': 'Who was nursed by {name}?',
    'milk.whoNursedByAny': 'Who was nursed?',
    'milk.searchTree': 'Search the tree',
    'milk.searchHint': 'Often a relative, a neighbour’s child or a grandchild.',
    'milk.newChild': 'Someone not in the tree yet',
    'milk.anotherChild': 'Another child she nursed',
    'milk.removeRow': 'Remove {name} from this list',
    'milk.childRequired': 'Please choose who was nursed.',
    'milk.whoNursed': 'Who nursed {name}?',
    'milk.womanHint': 'Often a relative or a neighbour.',
    'milk.newWoman': 'A woman not in the tree yet',
    'milk.newWomanHint': 'You can record her by kunya (e.g. Umm Khalid) or choose not to publish her name.',
    'milk.backToSearch': 'Search the tree instead',
    'milk.motherRequired': 'Please choose the woman who nursed.',
    'milk.alreadyRecorded': 'This bond is already recorded: {names}.',
    'milk.father': 'Her husband at the time (the milk father)',
    'milk.fatherShort': 'Milk father',
    'milk.fatherUnknown': 'Not named',
    'milk.fatherChoose': 'Choose…',
    'milk.fatherRequired': 'Please choose her husband, or “Not named”.',
    'milk.former': 'earlier marriage',
    'milk.fatherHint': 'If she married more than once: her husband when she nursed. His children by other wives are milk siblings too.',
    'milk.note': 'Note (optional)',
    'milk.notePh': 'e.g. nursed in the first year',
    'milk.noteHint': 'Every visitor sees the note, so leave out private details.',
    'milk.after': 'After saving:',
    'milk.preview.m': '{child} is the milk son of {mother}',
    'milk.preview.f': '{child} is the milk daughter of {mother}',
    'milk.preview.u': '{child} is a milk child of {mother}',
    'milk.previewSibs.m': '; his milk brothers and sisters: {names}',
    'milk.previewSibs.f': '; her milk brothers and sisters: {names}',
    'milk.previewSibs.u': '; milk brothers and sisters: {names}',
    'milk.recorded': 'Recorded',
    'milk.rowMother': 'Milk mother: {name}',
    'milk.rowFather': 'Milk father: {name}',
    'milk.remove': 'Remove',
    'milk.removeOf': 'Remove the nursing bond of {name}',
    'milk.tiePending': 'What is not published yet is waiting for approval; to undo it, remove that change on the proposal page.',
    'milk.pendingShort': 'Not published yet',
    'milk.removeTitle': 'Remove the nursing bond',
    'milk.removeText': 'The nursing bond between {child} and {mother} will be removed. Nobody is removed from the tree.',
    'milk.removeTextPair': 'The nursing bond between {child} and {mother} and her husband {father} will be removed. Nobody is removed from the tree.',
    'milk.removeReason': 'Why should it be removed?',
    'milk.reason.duplicate': 'The bond is recorded twice',
    'milk.reason.entered-by-mistake': 'Recorded by mistake',
    'milk.reason.person-requested': 'Someone concerned asked for it',
    'milk.reason.other': 'Another reason',
    'milk.removeSubmit': 'Request removal',
    'milk.removeSubmit.owner': 'Remove',
    'milk.removeApproval': 'The removal needs the owner’s separate approval.',
    'milk.removeApproval.owner': 'It is saved straight into the tree (owner mode).',
  },
  ar: {
    'dlg.saveToDraft': 'حفظ في مقترحي',
    'dlg.addToDraft': 'إضافة إلى مقترحي',
    'dlg.addAnyway': 'نعم، المتابعة رغم ذلك',
    'dlg.confirmWarnings': 'يُرجى التحقق من هذه النقاط قبل المتابعة:',
    'dlg.fixErrors': 'تعذّرت الإضافة بعد:',
    'dlg.nothingChanged': 'لم يتغيّر شيء.',
    'dlg.cancel': 'إلغاء',
    'dlg.back': 'رجوع',
    'dlg.close': 'إغلاق',
    'dlg.pendingOnly': '{name} موجود في مقترحك فقط حتى الآن. للتراجع عنه يمكن حذف ذلك التعديل من صفحة المقترح.',
    'dlg.openDraft': 'فتح مقترحي',
    'dlg.reviewNote': 'لا يتغيّر شيء في الشجرة قبل أن يراجع {owner} مقترحك ويوافق عليه.',
    'dlg.add.child': 'إضافة ابن أو ابنة',
    'dlg.add.spouse': 'إضافة زوج أو زوجة',
    'dlg.add.parent': 'إضافة والد أو والدة',
    'dlg.add.sibling': 'إضافة أخ أو أخت',
    'dlg.addRelative': 'إضافة قريب',
    'dlg.addRelativeOf': 'إضافة قريب لـ{name}',
    'dlg.tile.child': 'ابن أو ابنة',
    'dlg.tile.spouse': 'زوج أو زوجة',
    'dlg.tile.parent': 'والد أو والدة',
    'dlg.tile.sibling': 'أخ أو أخت',
    'dlg.tile.parentsFull': 'كلاهما مسجّل',
    'dlg.wizardHint': 'لإضافة عائلة كاملة دفعة واحدة:',
    'dlg.wizardLink': 'معالج إضافة العائلة',
    'dlg.otherParent.f': 'من هي الأم؟',
    'dlg.otherParent.m': 'من هو الأب؟',
    'dlg.otherParent.u': 'من هو الوالد الآخر؟',
    'dlg.anotherMother': 'أمّ أخرى (غير موجودة في القائمة)',
    'dlg.anotherFather': 'أب آخر (غير موجود في القائمة)',
    'dlg.anotherParent': 'والد آخر (غير موجود في القائمة)',
    'dlg.anotherHint.f': 'ستُضاف أيضاً زوجةً لـ{name}.',
    'dlg.anotherHint.m': 'سيُضاف أيضاً زوجاً لـ{name}.',
    'dlg.anotherHint.u': 'يُضاف هذا الوالد أيضاً بوصفه زوجاً أو زوجةً لـ{name}.',
    'dlg.parentUnknown': 'غير معروف',
    'dlg.parentUnknown.f': 'غير معروفة',
    'dlg.parentUnknown.m': 'غير معروف',
    'dlg.parentUnknown.u': 'غير معروف',
    'dlg.parentUnknownHint.f': 'يمكن إضافتها لاحقاً.',
    'dlg.parentUnknownHint.m': 'يمكن إضافته لاحقاً.',
    'dlg.parentUnknownHint.u': 'يمكن إضافته لاحقاً.',
    'dlg.otherName': 'الاسم الأول',
    'dlg.otherNameRequired.f': 'يُرجى كتابة اسمها، أو اختيار «غير معروفة».',
    'dlg.otherNameRequired.m': 'يُرجى كتابة اسمه، أو اختيار «غير معروف».',
    'dlg.otherNameRequired.u': 'يُرجى كتابة الاسم، أو اختيار «غير معروف».',
    'dlg.chooseOne': 'يُرجى اختيار أحد الخيارات.',
    'dlg.kind': 'هذا الطفل…',
    'dlg.kindToggle': 'طفل بالكفالة أو الرضاع؟',
    'dlg.kind.bio': 'من الأبناء (نسباً)',
    'dlg.kind.foster': 'مكفول في رعايته (كفالة)',
    'dlg.kind.tieHint': 'يُسجَّل هذا رابطَ كفالة، لا نسباً.',
    'dlg.spouseSearch': 'هل الزوج أو الزوجة موجود في الشجرة من قبل؟',
    'dlg.spouseSearchHint': 'قد يكون مسجّلاً في فرع آخر من العائلة، والربط يُبقي سجلاً واحداً لكل شخص.',
    'dlg.spouseNew': 'غير موجود — إضافة شخص جديد',
    'dlg.spouseStatus': 'الزواج',
    'dlg.current': 'زواج قائم',
    'dlg.former': 'زواج سابق (انتهى)',
    'dlg.linkThem': 'ربطهما',
    'dlg.chosen': 'تم اختيار:',
    'dlg.change': 'تغيير',
    'dlg.parentsFull': 'والدا {name} مسجّلان في الشجرة. لاستبدال أحدهما يمكن استخدام «تغيير الوالدين».',
    'dlg.changeParents': 'تغيير الوالدين',
    'dlg.scope': 'هل {pron} كذلك {role} {siblings}؟',
    'dlg.pron.m': 'هو',
    'dlg.pron.f': 'هي',
    'dlg.pron.u': 'هذا الشخص',
    'dlg.scope.union': 'نعم، لهم جميعاً',
    'dlg.scope.only': 'لا، لـ{name} فقط',
    'dlg.role.m': 'والد',
    'dlg.role.f': 'والدة',
    'dlg.role.u': 'أحد والدَي',
    'dlg.share': 'ما الوالدان المشتركان؟',
    'dlg.share.both': 'الأب والأم نفسهما (شقيق)',
    'dlg.share.father': 'الأب فقط (أخ لأب)',
    'dlg.share.mother': 'الأم فقط (أخ لأم)',
    'dlg.share.noFather': 'الأب غير مسجّل بعد.',
    'dlg.share.noMother': 'الأم غير مسجّلة بعد.',
    'dlg.share.noParents': 'الوالدان غير مسجّلين بعد — سيُجمعان إخوةً.',
    'dlg.siblingOther.m': 'والدته',
    'dlg.siblingOther.f': 'والده',
    'dlg.another.child': 'ابن أو ابنة أخرى',
    'dlg.another.sibling': 'إضافة أخ أو أخت آخر',
    'dlg.another.spouse.m': 'زوجة أخرى',
    'dlg.another.spouse.f': 'زوج آخر',
    'dlg.another.spouse.u': 'زوج أو زوجة أخرى',
    'dlg.another.parent.m': 'إضافة الأم أيضاً',
    'dlg.another.parent.f': 'إضافة الأب أيضاً',
    'dlg.another.parent.u': 'إضافة الوالد الآخر أيضاً',
    'dlg.entryRemove': 'حذف الشخص {n}',
    'dlg.fixEntries': 'بعضهم يحتاج إلى تصحيح — انظر المواضع المعلَّمة أدناه.',
    'dlg.parentsPair': 'يُرجى أن يكون أحدهما الأب والآخر الأم.',
    'dlg.scope.both': 'هل هما كذلك والدا {siblings}؟',
    'dlg.dupFor': '{name} — {n} من {total}',
    'dlg.willLink': 'سيُربط بهذا الشخص الموجود في الشجرة',
    'dlg.nameTrim': 'يُحذف «{removed}» من اسم العائلة فيصير «{rest}»، ويبقى الاسم:',
    'dlg.nameTrim.changes': 'يُحذف «{removed}» من اسم العائلة فيصير «{rest}»، ويصير الاسم:',
    'dlg.dupTitle.m': 'هل هو أحد هؤلاء؟',
    'dlg.dupTitle.f': 'هل هي إحداهن؟',
    'dlg.dupLead': 'في الشجرة أشخاص بأسماء مشابهة. إن كان أحدهم هو الشخص نفسه، فربطه يمنع التكرار.',
    'dlg.dupYes': 'نعم، ربطهما',
    'dlg.dupNo': 'لا، إضافة شخص جديد',
    'dlg.dupNoParents': 'والداه غير مسجّلين',
    'dlg.edit': 'تصحيح المعلومات',
    'dlg.editLead': 'يكفي تعديل ما يحتاج إلى تصحيح، ويمكن ملء الحقول الفارغة.',
    'dlg.mark': 'تحديد الحالة',
    'dlg.mark.deceased': 'انتقل إلى رحمة الله',
    'dlg.mark.deceasedHint': 'يمكن إضافة تاريخ الوفاة إن كان معروفاً.',
    'dlg.mark.living': 'على قيد الحياة',
    'dlg.mark.livingHint': 'يُلغي تسجيل الوفاة.',
    'dlg.mark.verified': 'معلومات موثّقة',
    'dlg.mark.verifiedHint': 'تم التأكد من التفاصيل مع العائلة، له ولجميع ذريته (علامة ✓ عند كلٍّ منهم).',
    'dlg.mark.unverified': 'غير موثّقة',
    'dlg.mark.unverifiedHint': 'يُزيل علامة التوثيق.',
    'dlg.mark.needs-info': 'تنقصه معلومات',
    'dlg.mark.needsInfoHint': 'يطلب من الأقارب المساعدة في استكمال بياناته.',
    'dlg.mark.needsInfoNote': 'ما المعلومات الناقصة؟',
    'dlg.mark.needsInfoPh': 'مثال: اسم الأم، سنة الميلاد',
    'dlg.mark.info-complete': 'اكتملت المعلومات',
    'dlg.mark.infoCompleteHint': 'يُزيل طلب استكمال المعلومات.',
    'dlg.mark.duplicate': 'سجل مكرّر لشخص آخر',
    'dlg.mark.duplicateHint': 'تنبيه للمشرف فقط. لدمج السجلين يمكن استخدام «دمج سجل مكرّر».',
    'dlg.mark.duplicateOf': 'ما السجل الآخر للشخص نفسه؟',
    'dlg.mark.duplicateRequired': 'يُرجى اختيار السجل الآخر.',
    'dlg.mark.not-duplicate': 'ليس مكرّراً',
    'dlg.mark.notDuplicateHint': 'يُزيل علامة التكرار.',
    'dlg.mark.private': 'خاص (إخفاء التفاصيل)',
    'dlg.mark.privateHint': 'لمن طلب الإخفاء: يُحجب الاسم، وتُمسح أماكن الميلاد والعمل والنبذة والصورة، ولا يبقى إلا سنة الميلاد. وتبقى صلات القرابة كما هي.',
    'dlg.mark.deathDate': 'سنة الوفاة (اختياري)',
    'dlg.reorderChildren': 'ترتيب الأبناء',
    'dlg.reorderSpouses': 'ترتيب الزوجات والأزواج',
    'dlg.reorderLead': 'يمكن السحب من المقبض أو استخدام أزرار الأسهم لوضعهم بالترتيب الصحيح (الأكبر أولاً).',
    'dlg.reorderSpousesLead': 'يمكن السحب من المقبض أو استخدام أزرار الأسهم لترتيب الزيجات (الزواج الأول أولاً).',
    'dlg.whichFamily': 'أيّ أسرة؟',
    'dlg.childrenWith': 'الأبناء من {name}',
    'dlg.childrenOtherUnknown': 'الأبناء (الوالد الآخر غير مسجّل)',
    'dlg.nChildren': 'الأبناء: {n}',
    'dlg.moveUp': 'نقل {name} إلى الأعلى',
    'dlg.moveDown': 'نقل {name} إلى الأسفل',
    'dlg.dragHandle': 'السحب لنقل {name}، وتعمل مفاتيح الأسهم أيضاً.',
    'dlg.movedTo': '{name}: الترتيب {n}',
    'dlg.sortByYear': 'الترتيب حسب سنة الميلاد',
    'dlg.nothingToReorder': 'لا يوجد ما يحتاج إلى ترتيب هنا بعد.',
    'dlg.unknownSpouse': 'الزوج أو الزوجة غير مسجّل',
    'dlg.cannotReorderNew': 'أُنشئت هذه الأسرة في مقترحك للتو، ويمكن ترتيبها بعد الموافقة عليها.',
    'dlg.changeParentsLead': 'اختيار الأب والأم الصحيحين لـ{name}. يُنقل {name} وحده، ويبقى الإخوة والأخوات كما هم.',
    'dlg.reparentWarn': 'استبدال والد مسجّل من قبل ينقل {name} وذريته إلى فرع آخر، لذا يحتاج إلى موافقة منفصلة من المشرف.',
    'dlg.father': 'الأب',
    'dlg.mother': 'الأم',
    'dlg.notKnown': 'غير معروف',
    'dlg.clear': 'إزالة',
    'dlg.pickParent': 'البحث عن {role}…',
    'dlg.needOneParent': 'يُرجى اختيار أحد الوالدين على الأقل.',
    'dlg.link': 'ربط شخص موجود في الشجرة',
    'dlg.linkLead': 'لشخص مسجّل في الشجرة لكنه غير مرتبط بعدُ بـ{name}.',
    'dlg.linkAs': 'ما صلة هذا الشخص بـ{name}؟',
    'dlg.linkAs.spouse': 'زوج أو زوجة',
    'dlg.linkAs.child': 'ابن أو ابنة',
    'dlg.linkAs.parent': 'والد أو والدة',
    'dlg.linkAs.sibling': 'أخ أو أخت',
    'dlg.linkPick': 'من هو؟',
    'dlg.linkPickRequired': 'يُرجى اختيار شخص.',
    'dlg.linkReparent': 'لـ{name} والدان مسجّلان من قبل، ونقله يحتاج إلى موافقة منفصلة من المشرف.',
    'dlg.noSiblingUnion': 'يُرجى إضافة أحد والدَي {name} أولاً، ثم ربط الأخ أو الأخت.',
    'dlg.parentSameGender': 'لـ{name} {role} مسجّل من قبل.',
    'dlg.merge': 'دمج سجل مكرّر',
    'dlg.mergeLead': 'إذا سُجّل الشخص نفسه مرتين، يمكن دمج السجلين في سجل واحد مع الاحتفاظ بالتفاصيل والزيجات والأبناء.',
    'dlg.mergeApproval': 'يحتاج الدمج إلى موافقة خاصة من المشرف قبل ظهوره.',
    'dlg.mergePick': 'ما السجل الآخر لـ{name}؟',
    'dlg.mergeKeep': 'أيّ السجلين يبقى؟',
    'dlg.mergeKeepThis': 'إبقاء هذا السجل',
    'dlg.mergeParents': 'لكلٍّ منهما والدان مختلفان. أيّهما الصحيح؟',
    'dlg.mergeParentsOf': 'والدا هذا السجل: {names}',
    'dlg.mergeNew': 'لا يمكن دمج إلا السجلات التي تمت الموافقة عليها.',
    'dlg.mergeRequired': 'يُرجى اختيار السجل المكرّر.',
    'dlg.mergeStats': 'الوالدان: {p} · الأزواج: {s} · الأبناء: {c}',
    'dlg.remove': 'طلب الحذف',
    'dlg.removeLead': 'الحذف يُخفي {name} من الشجرة، ويمكن استعادته لاحقاً، ويحتاج إلى موافقة منفصلة من المشرف.',
    'dlg.removeReason': 'ما سبب الحذف؟',
    'dlg.reason.duplicate': 'الشخص مسجّل مرتين',
    'dlg.reason.entered-by-mistake': 'أُضيف عن طريق الخطأ',
    'dlg.reason.wrong-parents': 'مرتبط بعائلة غير صحيحة',
    'dlg.reason.person-requested': 'صاحب الشأن طلب الحذف',
    'dlg.reason.other': 'سبب آخر',
    'dlg.reasonChoose': 'اختيار السبب…',
    'dlg.reasonRequired': 'يُرجى اختيار السبب.',
    'dlg.reasonDuplicateHint': 'الدمج يحفظ معلومات السجلين، وهو غالباً أفضل من الحذف.',
    'dlg.reasonWrongParentsHint': 'إن كان الخطأ في الوالدين فقط، فتغيير الوالدين يُبقي الشخص في الشجرة.',
    'dlg.reasonOther': 'لا تُنشر الأسباب أبداً. يُرجى توضيح السبب لـ{owner} على انفراد عبر واتساب.',
    'dlg.reasonOtherLink': 'مراسلة {owner} عبر واتساب',
    'dlg.reasonOtherText': 'بخصوص حذف {name} من شجرة العائلة: {link}',
    'dlg.useMerge': 'دمج السجل المكرّر بدلاً من ذلك',
    'dlg.useChangeParents': 'تغيير الوالدين بدلاً من ذلك',
    'dlg.consequences': 'ما الذي سيحدث',
    'dlg.cons.hidden': 'لن يظهر {name} في الشجرة (يُحفظ السجل ويمكن استعادته).',
    'dlg.cons.unions': 'ستُخفى كذلك سجلات الزواج مع {names}.',
    'dlg.cons.approval': 'يوافق المشرف على الحذف بموافقة منفصلة.',
    'dlg.blockedChildren': 'لـ{name} أبناء في الشجرة ({names})، وحذفه يفصلهم عن العائلة، لذا لا يمكن حذفه.',
    'dlg.blockedChildrenHint': 'إن كان {name} مرتبطاً بوالدين غير صحيحين فيمكن تغيير الوالدين، وإن كان مكرّراً فيمكن دمج السجلين.',
    'dlg.blockedRoot': '{name} هو أصل شجرة العائلة، ولا يمكن حذفه.',
    'dlg.typeName': 'للتأكيد، يُرجى كتابة الاسم: {name}',
    'dlg.typeNameWrong': 'الاسم المكتوب لا يطابق بعد.',
    'dlg.redact': 'مسح بياناته الشخصية بالكامل أيضاً',
    'dlg.redactHint': 'يُنصح به إذا طلب صاحب الشأن الحذف: تُمسح البيانات ولا تُخفى فقط.',
    'dlg.removeSubmit': 'طلب الحذف',
    'dlg.more': 'خيارات أخرى',
    'dlg.group.change': 'التعديلات',
    'dlg.group.share': 'المشاركة والاستكشاف',
    'dlg.opt.mark': 'تحديد الحالة',
    'dlg.opt.markHint': 'الوفاة، التوثيق، نقص المعلومات، الخصوصية…',
    'dlg.opt.reorderChildren': 'ترتيب الأبناء',
    'dlg.opt.reorderSpouses': 'ترتيب الزوجات والأزواج',
    'dlg.opt.changeParents': 'تغيير الوالدين',
    'dlg.opt.link': 'ربط شخص موجود في الشجرة',
    'dlg.opt.merge': 'دمج سجل مكرّر',
    'dlg.opt.share': 'مشاركة عبر واتساب',
    'dlg.opt.invite': 'دعوة قريب لإضافة عائلته',
    'dlg.opt.tree': 'العرض في الشجرة',
    'dlg.opt.ancestors': 'عرض الأجداد',
    'dlg.opt.related': 'ما صلة القرابة؟',
    'dlg.opt.marriage': 'تفاصيل الزواج',
    'dlg.opt.marriageHint': 'حالة الزواج وتاريخه ومكانه',
    'dlg.marriage': 'تفاصيل الزواج',
    'dlg.marriageWith': 'الزواج من {name}',
    'dlg.whichMarriage': 'أيّ زواج؟',
    'dlg.marriageStatus': 'الحالة',
    'dlg.mstatus.married': 'زواج قائم',
    'dlg.mstatus.divorced': 'انتهى بالطلاق',
    'dlg.mstatus.divorcedHint': 'في أشجار العائلة يظهر بفاصل بين الاثنين (ولا يظهر إن لم يكن بينهما أبناء)، وفي بقية الموقع كأي زواج آخر.',
    'dlg.mstatus.widowed': 'انتهى بالوفاة',
    'dlg.mstatus.unknown': 'غير معروفة',
    'dlg.marriageDate': 'تاريخ الزواج (اختياري)',
    'dlg.divorceDate': 'تاريخ انتهائه (اختياري)',
    'dlg.marriagePlace': 'مكان الزواج (اختياري)',
    'dlg.marriageNote': 'ملاحظة (اختيارية)',
    'dlg.marriageNotePh': 'مثال: تجدّد الزواج عام 1980',
    'dlg.noMarriage': 'لا يوجد زواج مسجّل لـ{name} بعد.',
    'dlg.cannotEditNewUnion': 'هذا الزواج جزء من تعديل لم يُرسل بعد؛ يمكن إضافة تفاصيله بعد الموافقة عليه.',
    'dlg.opt.remove': 'طلب الحذف',
    'dlg.shareText': '{name} — في شجرة عائلتنا:\n{link}',
    'dlg.invite': 'دعوة قريب',
    'dlg.inviteLead': 'هذا الرابط لقريب من عائلة {name}، يفتح نموذجاً بسيطاً لإضافة عائلته.',
    'dlg.inviteText': 'السلام عليكم! شجرة عائلتنا أصبحت على الإنترنت، ونرجو إضافة عائلتكم هنا — لا يستغرق ذلك إلا دقائق:\n{link}',
    'dlg.copyLink': 'نسخ الرابط',
    'dlg.linkCopied': 'تم نسخ الرابط',
    'dlg.copyFailed': 'تعذّر النسخ — يمكن تحديد الرابط ونسخه يدوياً.',
    'dlg.sendWhatsApp': 'إرسال عبر واتساب',
    'dlg.saveToDraft.owner': 'حفظ في الشجرة',
    'dlg.addToDraft.owner': 'حفظ في الشجرة',
    'dlg.reparentWarn.owner': 'استبدال والد مسجّل من قبل ينقل {name} وذريته إلى فرع آخر، ويُحفظ ذلك في الشجرة مباشرة.',
    'dlg.linkReparent.owner': 'لـ{name} والدان مسجّلان من قبل، والربط ينقله إلى هذه العائلة.',
    'dlg.mergeApproval.owner': 'يُحفظ الدمج في الشجرة مباشرة، ولا يمكن التراجع عنه إلا بالاستعادة من السجل على GitHub.',
    'dlg.removeLead.owner': 'الحذف يُخفي {name} من الشجرة، ويمكن استعادته لاحقاً من أدوات المشرف.',
    'dlg.cons.approval.owner': 'يُحفظ في الشجرة مباشرة (وضع المشرف).',
    'dlg.removeSubmit.owner': 'الحذف من الشجرة',
    'dlg.tile.milk': 'أمّ أو ابن من الرضاع',
    'dlg.opt.milk': 'الرضاع',
    'dlg.opt.milkHint': 'إضافة أو إزالة أمّ أو ابن من الرضاع',
    'dlg.linkAs.milkChild': 'ابن أو ابنة من الرضاع',
    'dlg.linkAs.milkMother': 'أمّ من الرضاع',
    'dlg.kind.milkOpen': 'ابن أو ابنة من الرضاع',
    'dlg.kind.milkNeedsWife': 'يُسجَّل الابن من الرضاع مع الزوجة التي أرضعته، فيُرجى إضافتها أولاً.',
    'milk.title': 'الرضاع',
    'milk.lead': 'تُسجَّل هنا صلة الرضاع كما تعرفها العائلة. لا تُغيّر النسب، ولا تظهر في الشجرة كأبناء.',
    'milk.disclaimer': 'سجلّ عائلي وليس فتوى؛ شروط الرضاع المحرِّم يُسأل عنها أهل العلم.',
    'milk.mode': 'ما الذي يُسجَّل؟',
    'milk.mode.mother': 'أرضعت {name} طفلاً',
    'milk.mode.father': 'أرضعت إحدى زوجاته طفلاً',
    'milk.mode.child.m': 'رضع {name} من امرأة',
    'milk.mode.child.f': 'رضعت {name} من امرأة',
    'milk.mode.child.u': 'رضع {name} من امرأة',
    'milk.whichWife': 'أيّ زوجاته أرضعت؟',
    'milk.whoNursedBy': 'من الذي رضع من {name}؟',
    'milk.whoNursedByAny': 'من الذي رضع؟',
    'milk.searchTree': 'البحث عن الشخص في الشجرة',
    'milk.searchHint': 'قد يكون من الأقارب أو الجيران أو أحفادها.',
    'milk.newChild': 'شخص غير مسجّل في الشجرة',
    'milk.anotherChild': 'طفل آخر رضع منها',
    'milk.removeRow': 'حذف {name} من القائمة',
    'milk.childRequired': 'يُرجى اختيار من رضع منها.',
    'milk.whoNursed': 'من التي أرضعت {name}؟',
    'milk.womanHint': 'قد تكون من القريبات أو الجارات.',
    'milk.newWoman': 'امرأة غير مسجّلة في الشجرة',
    'milk.newWomanHint': 'يمكن تسجيلها بكنيتها (مثل: أم خالد) أو اختيار عدم نشر الاسم.',
    'milk.backToSearch': 'البحث في الشجرة بدلاً من ذلك',
    'milk.motherRequired': 'يُرجى اختيار المرضعة.',
    'milk.alreadyRecorded': 'الصلة مسجّلة من قبل: {names}.',
    'milk.father': 'زوجها صاحب اللبن (الأب من الرضاع)',
    'milk.fatherShort': 'الأب من الرضاع',
    'milk.fatherUnknown': 'غير مذكور',
    'milk.fatherChoose': 'اختيار…',
    'milk.fatherRequired': 'يُرجى اختيار الزوج، أو «غير مذكور».',
    'milk.former': 'زواج سابق',
    'milk.fatherHint': 'إن تزوّجت أكثر من مرة: الزوج الذي كانت في عصمته وقت الرضاع. وأبناؤه من زوجاته الأخريات إخوة من الرضاع أيضاً.',
    'milk.note': 'ملاحظة (اختيارية)',
    'milk.notePh': 'مثال: أرضعته في سنته الأولى',
    'milk.noteHint': 'تظهر الملاحظة لكل من يزور الموقع، فلا تُكتب فيها تفاصيل خاصة.',
    'milk.after': 'بعد الحفظ:',
    'milk.preview.m': '{child} ابنٌ لـ{mother} من الرضاع',
    'milk.preview.f': '{child} ابنةٌ لـ{mother} من الرضاع',
    'milk.preview.u': '{child} من أبناء {mother} من الرضاع',
    'milk.previewSibs.m': '، وإخوته من الرضاع: {names}',
    'milk.previewSibs.f': '، وإخوتها من الرضاع: {names}',
    'milk.previewSibs.u': '، وإخوته من الرضاع: {names}',
    'milk.recorded': 'المسجّل',
    'milk.rowMother': 'الأم من الرضاع: {name}',
    'milk.rowFather': 'الأب من الرضاع: {name}',
    'milk.remove': 'إزالة',
    'milk.removeOf': 'إزالة صلة الرضاع لـ{name}',
    'milk.tiePending': 'ما لم يُنشر بعد ينتظر الموافقة، وللتراجع عنه يُحذف ذلك التعديل من صفحة المقترح.',
    'milk.pendingShort': 'لم تُنشر بعد',
    'milk.removeTitle': 'إزالة رابطة الرضاع',
    'milk.removeText': 'ستُزال رابطة الرضاع بين {child} و{mother}. لا يُحذف أحد من الشجرة.',
    'milk.removeTextPair': 'ستُزال رابطة الرضاع بين {child} و{mother} وزوجها {father}. لا يُحذف أحد من الشجرة.',
    'milk.removeReason': 'ما سبب الإزالة؟',
    'milk.reason.duplicate': 'الصلة مسجّلة مرتين',
    'milk.reason.entered-by-mistake': 'سُجّلت عن طريق الخطأ',
    'milk.reason.person-requested': 'طلب صاحب الشأن إزالتها',
    'milk.reason.other': 'سبب آخر',
    'milk.removeSubmit': 'طلب الإزالة',
    'milk.removeSubmit.owner': 'إزالة',
    'milk.removeApproval': 'تحتاج الإزالة إلى موافقة منفصلة من المشرف.',
    'milk.removeApproval.owner': 'تُحفظ الإزالة في الشجرة مباشرة (وضع المشرف).',
  },
});

// =========================================================================================================
// Small helpers

const g = () => store.working;
const trim = (s) => String(s ?? '').trim();
const issueKey = (x) => `${x.code}|${x.path ?? ''}|${JSON.stringify(x.params ?? {})}`;
const referenceableUnion = (id) => isUnionId(id) || isTempUnionRef(id);
const genderKey = (p) => (p?.gender === 'm' || p?.gender === 'f' ? p.gender : 'u');
/** Warnings that never need the visitor's attention. */
const SILENT = new Set(['MERGED_REDIRECT', 'ORDER_IGNORED', 'UNKNOWN_FIELD', 'GENDER_MISSING']);

/** Keys with an owner-mode wording (`<key>.owner`): approval steps do not exist when the keeper edits directly. */
const OWNER_WORDING = new Set(['dlg.saveToDraft', 'dlg.addToDraft', 'dlg.reparentWarn', 'dlg.linkReparent', 'dlg.mergeApproval',
  'dlg.removeLead', 'dlg.cons.approval', 'dlg.removeSubmit', 'milk.removeSubmit', 'milk.removeApproval']);
const tw = (key, vars) => t(ownerMode() && OWNER_WORDING.has(key) ? `${key}.owner` : key, vars);

function safeRefNames(proposal) {
  try { return refNames(proposal, g()); } catch { return {}; }
}

let dlgSeq = 0;

/**
 * Modal dialog shell with the same markup as dom.js modal(), but with a body and actions that can change
 * between steps. Resolves `promise` with the value passed to close(value) (false on Esc / close button).
 */
function openShell({ title, size = 'md', className = '', backdropClose = false }) {
  let resolveFn;
  const promise = new Promise((r) => { resolveFn = r; });
  const titleId = `dlg-title-${++dlgSeq}`;
  const opener = document.activeElement;
  const titleEl = h('h2', { class: 'modal-title', id: titleId }, title);
  const body = h('div', { class: 'modal-body dlg-body' });
  const footer = h('footer', { class: 'modal-actions dlg-actions', hidden: true });
  const closeBtn = h('button', { type: 'button', class: 'btn-icon modal-close', attrs: { 'aria-label': t('common.close') }, on: { click: () => close(false) } }, icon('close'));
  const dlg = h('dialog', { class: `modal modal-${size} dlg ${className}`.trim(), attrs: { 'aria-labelledby': titleId } },
    h('header', { class: 'modal-header' }, titleEl, closeBtn), body, footer);
  let done = false;
  function close(value = false) {
    if (done) return;
    done = true;
    try { dlg.close(); } catch { /* ignore */ }
    dlg.remove();
    if (!document.querySelector('dialog.modal[open]')) document.body.classList.remove('modal-open');
    if (opener && opener.isConnected && typeof opener.focus === 'function') { try { opener.focus({ preventScroll: true }); } catch { /* ignore */ } }
    resolveFn(value);
  }
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(false); });
  // Navigating away (browser Back, a link) closes the dialog.
  const onHash = () => close(false);
  window.addEventListener('hashchange', onHash);
  promise.then(() => window.removeEventListener('hashchange', onHash));
  dlg.addEventListener('click', (e) => { if (backdropClose && e.target === dlg) close(false); });
  document.body.appendChild(dlg);
  document.body.classList.add('modal-open');
  dlg.showModal();

  const shell = {
    dlg, body, footer, promise, close,
    primary: null,
    busy: false,
    confirmedKey: null,
    setTitle(s) { titleEl.textContent = s; },
    setBody(...nodes) { body.replaceChildren(...nodes.flat().filter(Boolean)); body.scrollTop = 0; },
    /** actions: [{label, variant, icon, onClick, primary, id}] */
    setActions(actions) {
      shell.primary = null;
      const btns = (actions || []).filter(Boolean).map((a) => {
        const external = !!a.href && (a.external || /^(https?:|mailto:)/i.test(a.href));
        const b = h(a.href ? 'a' : 'button', {
          type: a.href ? undefined : 'button',
          href: a.href || undefined,
          target: external ? '_blank' : undefined,
          rel: external ? 'noopener' : undefined,
          class: ['btn', a.variant ? `btn-${a.variant}` : '', a.className || ''],
          disabled: a.href ? undefined : !!a.disabled,
          dataset: a.id ? { action: a.id } : undefined,
          on: {
            click: async (e) => {
              if (!a.onClick) return;
              if (!a.href) e.preventDefault();
              if (shell.busy) return;
              shell.busy = true;
              try { await a.onClick(e); } catch (err) { console.error(err); } finally { shell.busy = false; }
            },
          },
        }, a.icon ? icon(a.icon) : null, h('span', { class: 'btn-label' }, a.label));
        if (a.primary) shell.primary = b;
        return b;
      });
      footer.replaceChildren(...btns);
      footer.hidden = !btns.length;
    },
    setPrimaryLabel(text) {
      const lbl = shell.primary?.querySelector('.btn-label');
      if (lbl) lbl.textContent = text;
    },
    focusFirst() {
      const f = body.querySelector('[autofocus], input:not([type=hidden]):not([disabled]), select, textarea, button');
      if (f) f.focus();
    },
  };
  return shell;
}

/** Issues box (errors / warnings) shown at the top of a dialog body. */
function issuesBox() {
  const el = h('div', { class: 'dlg-issues', hidden: true, tabIndex: -1 });
  return {
    el,
    clear() { el.hidden = true; el.replaceChildren(); },
    show(kind, lead, lines) {
      el.className = `dlg-issues notice notice-${kind === 'danger' ? 'danger' : kind === 'info' ? 'info' : 'warning'}`;
      el.setAttribute('role', kind === 'danger' ? 'alert' : 'status');
      el.replaceChildren(
        icon(kind === 'info' ? 'info' : 'warning'),
        h('div', null,
          lead ? h('p', { class: 'dlg-issues-lead' }, lead) : null,
          lines && lines.length ? h('ul', { class: 'dlg-issues-list' }, lines.map((l) => h('li', null, l))) : null));
      el.hidden = false;
      try { el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch { el.scrollIntoView(); }
      el.focus({ preventScroll: true });
    },
  };
}

/**
 * Trial-apply `ops` after the current draft (on top of sent proposals), as store.addOps would, without adding.
 * Returns {ok, errors, warnings (new ones only), proposal}.
 */
function trialOps(ops) {
  const trial = store.draftProposal();
  const base = trial.ops.length;
  trial.ops.push(...ops.map((o) => structuredClone(o)));
  const declared = new Set(trial.ops.flatMap((o) => opRefs(o).declares));
  const foreign = [...new Set(trial.ops.flatMap((o) => opRefs(o).uses))].filter((r) => /^newu?\d+$/.test(r) && !declared.has(r));
  trial.dependsOn = [...new Set([...(trial.dependsOn || []), ...store.sentProposalsDeclaring(foreign)])];
  let draftResult = null;
  try { ({ draftResult } = store.overlay(trial)); } catch (e) { console.error(e); }
  if (!draftResult) return { ok: false, errors: [{ code: 'NO_OPS', params: {} }], warnings: [], proposal: trial };
  const known = new Set((store.draftWarnings || []).map(issueKey));
  const warnings = (draftResult.warnings || []).filter((w) => (Number.isInteger(w.op) ? w.op >= base : !known.has(issueKey(w))));
  return { ok: !!draftResult.ok, errors: draftResult.errors || [], warnings, proposal: trial };
}

/**
 * Trial → (errors inline | warnings for confirmation) → store.addOps → close + toast.
 * Returns true when the ops were added. `skipDuplicateIds`: POSSIBLE_DUPLICATE warnings about people the visitor
 * already said are different.
 */
function commit(shell, issues, ops, { skipDuplicateIds = [], route = null } = {}) {
  if (!ops || !ops.length) { issues.show('info', t('dlg.nothingChanged')); return false; }
  const tr = trialOps(ops);
  const ctx = { graph: g(), refNames: safeRefNames(tr.proposal), withOp: false };
  const fmt = (list) => [...new Set(list.map((x) => formatIssue(x, lang(), ctx)))];
  if (!tr.ok) {
    shell.confirmedKey = null;
    if (route && showRouted(issues, tr.errors, tr.proposal.ops.length - ops.length, route, fmt)) return false;
    issues.show('danger', t('dlg.fixErrors'), fmt(tr.errors));
    return false;
  }
  const warns = tr.warnings.filter((w) => !SILENT.has(w.code) && !(w.code === 'POSSIBLE_DUPLICATE' && skipDuplicateIds.includes(w.params?.id)));
  // Keyed by the visible text: fresh temp refs on every click must not ask again for the same warnings.
  const key = fmt(warns).join('\n');
  if (warns.length && shell.confirmedKey !== key) {
    shell.confirmedKey = key;
    issues.show('warning', t('dlg.confirmWarnings'), fmt(warns));
    shell.setPrimaryLabel(t('dlg.addAnyway'));
    return false;
  }
  const res = store.addOps(ops);
  if (!res.ok) {
    issues.show('danger', t('dlg.fixErrors'), fmt(res.errors || []));
    return false;
  }
  shell.close(true);
  notifyAdded(res);
  return true;
}

/**
 * Errors of a batch shown next to the entry they belong to: `route(i)` → the issues box of the entry that owns
 * op `i` of the batch (null = the top box). `base` = ops of the draft before the batch. False when none routed.
 */
function showRouted(issues, errors, base, route, fmt) {
  const byBox = new Map();
  const rest = [];
  for (const e of errors) {
    const box = Number.isInteger(e.op) ? route(e.op - base) : null;
    if (box) { if (!byBox.has(box)) byBox.set(box, []); byBox.get(box).push(e); } else rest.push(e);
  }
  if (!byBox.size) return false;
  issues.show('danger', rest.length ? t('dlg.fixErrors') : t('dlg.fixEntries'), fmt(rest));
  // last shown gets the focus: the first entry with a problem
  [...byBox].reverse().forEach(([box, list]) => box.show('danger', '', fmt(list)));
  return true;
}

/** "Relative of" header card for the person a dialog is about. */
function targetCard(person, caption = '') {
  if (!person) return null;
  const lin = lineageOf(person, { depth: 3 });
  return h('div', { class: 'dlg-target' },
    avatar(person, { size: 'sm' }),
    h('div', { class: 'dlg-target-text' },
      caption ? h('span', { class: 'dlg-target-caption small muted' }, caption) : null,
      nameLabel(person, { other: false }),
      lin && lin !== nameOf(person) ? bdi(lin, { class: 'small muted dlg-target-lineage' }) : null));
}

/** Radio "cards" (base .radio-group). options: [{value, label, hint, disabled, lead (node)}] */
function radioCards({ legend = '', options, value = '', onChange = null, name = `rc${++dlgSeq}`, className = '' }) {
  const inputs = [];
  const errorEl = h('div', { class: 'field-error' });
  const el = h('fieldset', { class: ['dlg-choices', className] },
    legend ? h('legend', null, legend) : null,
    options.map((o) => {
      const input = h('input', { type: 'radio', name, value: o.value, checked: o.value === value, disabled: !!o.disabled });
      input.addEventListener('change', () => { if (input.checked) { errorEl.textContent = ''; el.classList.remove('has-error'); if (onChange) onChange(o.value); } });
      inputs.push(input);
      return h('label', { class: ['dlg-choice', o.disabled ? 'is-disabled' : ''] },
        input,
        o.lead || null,
        h('span', { class: 'dlg-choice-text' },
          h('span', { class: 'dlg-choice-label' }, o.label),
          o.hint ? h('small', { class: 'dlg-choice-hint muted' }, o.hint) : null));
    }),
    errorEl);
  return {
    el,
    inputs,
    get value() { return (inputs.find((i) => i.checked) || {}).value || ''; },
    set value(v) { inputs.forEach((i) => { i.checked = i.value === v; }); },
    setError(msg) { errorEl.textContent = msg || ''; el.classList.toggle('has-error', !!msg); if (msg) (inputs.find((i) => !i.disabled) || inputs[0])?.focus(); },
  };
}

/** A chosen person shown as a compact card with a "change" button. */
function chosenCard(person, onChange) {
  return h('div', { class: 'dlg-chosen' },
    avatar(person, { size: 'sm' }),
    h('div', { class: 'dlg-target-text' },
      nameLabel(person, { other: false }),
      h('span', { class: 'small muted' }, [bdi(lineageOf(person)), yearsOf(person) ? ` · ${yearsOf(person)}` : ''])),
    onChange ? h('button', { type: 'button', class: 'btn btn-sm btn-ghost', on: { click: onChange } }, t('dlg.change')) : null);
}

function listNames(people, max = 4) {
  const names = people.map((p) => nameOf(p));
  const more = names.length - max;
  const shown = names.slice(0, max);
  const sep = lang() === 'ar' ? '، ' : ', ';
  return shown.join(sep) + (more > 0 ? (lang() === 'ar' ? ` و${more} آخرين` : ` +${more}`) : '');
}

function notFoundShell(id) {
  toast(t('common.personNotFound'), { type: 'error' });
  return Promise.resolve(false);
}

/** A person only created by the visitor's own unsent/sent proposal (temp ref): destructive ops are impossible. */
function isNewRecord(id) { return !isPersonId(id); }

function pendingOnlyNotice(person) {
  return h('div', { class: 'notice notice-info' }, icon('info'),
    h('div', null,
      h('p', null, t('dlg.pendingOnly', { name: nameOf(person) })),
      h('a', { class: 'btn btn-sm', href: '#/draft' }, t('dlg.openDraft'))));
}

function otherParentKey(p) {
  return p?.gender === 'm' ? 'f' : p?.gender === 'f' ? 'm' : 'u';
}

// =========================================================================================================
// Duplicate check

function nameKeys(person) {
  const keys = new Set();
  const add = (s) => { const k = trim(s) ? skeletonKey(s) : ''; if (k) keys.add(k); };
  if (!person) return keys;
  if (person.nameStatus && person.nameStatus !== 'known') { add(person.nickname?.ar); return keys; }
  add(person.name?.ar);
  add(person.name?.en || (person.name?.ar ? englishOf(person.name) : ''));
  if (!person.name?.ar && !person.name?.en) add(person.nickname?.ar);
  return keys;
}

/**
 * People already in the tree who may be the person being added: same given name (skeleton key: محمد = Mohamed =
 * Muhammad), compatible gender, not excluded. People near `near` come first; with `nearOnly`, far people are kept
 * only when they have no parents recorded (floating records). With the father / grandfather / family name typed in
 * the «+» (`lineage`), people the tree gives another father or family name are left out (lineageContradicts).
 */
function findMatches(input, { near = null, exclude = new Set(), nearOnly = false, limit = 5, lineage = null } = {}) {
  const graph = g();
  const typed = nameKeys({ ...input, name: { ar: input.name?.ar || '', en: input.name?.en || '' } });
  if (!typed.size) return [];
  const q = trim(input.name?.ar) || trim(input.name?.en) || trim(input.nickname?.ar);
  if (q.length < 2) return [];
  let hood = new Set();
  try { hood = near ? neighbourhood(graph, near) : new Set(); } catch { hood = new Set(); }
  const seen = new Set();
  const out = [];
  for (const r of graph.search(q, { limit: 60 }) || []) {
    const p = r.person;
    if (!p || seen.has(p.id) || exclude.has(p.id)) continue;
    seen.add(p.id);
    if (input.gender && p.gender && p.gender !== input.gender) continue;
    const keys = nameKeys(p);
    if (![...typed].some((k) => keys.has(k))) continue;
    if (lineage && lineageContradicts(graph, p, lineage)) continue;
    const isNear = hood.has(p.id);
    if (nearOnly && !isNear && graph.parents(p.id).length) continue;
    out.push({ p, rank: (isNear ? 1e6 : 0) + (r.score || 0) });
  }
  return out.sort((a, b) => b.rank - a.rank).slice(0, limit).map((x) => x.p);
}

/** "Is it one of these?" panel. onLink(person) / onNew(). */
function duplicatesPanel(matches, { onLink, onNew }) {
  return h('div', { class: 'dlg-dupes' },
    h('p', { class: 'dlg-lead' }, t('dlg.dupLead')),
    h('ul', { class: 'list dlg-dupes-list' }, matches.map((p) => {
      const parents = g().parents(p.id);
      const y = yearsOf(p);
      return h('li', { class: 'dlg-dupe' },
        h('a', { class: 'dlg-dupe-person', href: `#/p/${encodeURIComponent(p.id)}`, target: '_blank', rel: 'noopener' },
          avatar(p),
          h('span', { class: 'person-row-main' },
            nameLabel(p, { other: true }),
            bdi(lineageOf(p), { class: 'small muted' }),
            h('span', { class: 'small muted' }, y, y ? ' · ' : '', parents.length ? listNames(parents, 2) : t('dlg.dupNoParents')))),
        h('button', { type: 'button', class: 'btn btn-sm dlg-dupe-yes', on: { click: () => onLink(p) } }, icon('link', { size: 16 }), t('dlg.dupYes')));
    })),
    h('div', { class: 'dlg-dupes-no' },
      h('button', { type: 'button', class: 'btn btn-primary btn-block', on: { click: onNew } }, icon('plus'), t('dlg.dupNo'))));
}

// =========================================================================================================
// Linking an existing person (shared by add dialogs' "Yes, link them" and openLinkExisting)

/**
 * An existing man linked as P's father whose given name (then his father's) starts P's family-name field («حسن
 * كابلي»): those words leave it in the same save, as for a new father (core/lineage.js surnameTrim) — the edit-person
 * op, or null.
 */
/** A name object ({ar, en}) with at least one side written. */
const hasName = (x) => !!(x && typeof x === 'object' && (String(x.ar || '').trim() || String(x.en || '').trim()));

function linkedFatherTrimOp(graph, P, Q) {
  if (!P || !Q || (Q.nameStatus && Q.nameStatus !== 'known')) return null;
  return surnameTrimOp(P, fatherChain(Q.name, { fatherId: graph.father(Q.id)?.id || '' }, graph));
}

/**
 * Ops that make existing person `qId` the `as` of person `pId`.
 * opts: spouse {former}; child {withId|null, kind:'bio'|'foster'|'milk'}; parent {scope}; sibling {share}.
 * Returns {ops} or {error: message}.
 */
function linkOps(pId, as, qId, opts = {}, { graph = g(), newUnionRef = () => store.newUnionRef() } = {}) {
  const P = graph.person(pId);
  const Q = graph.person(qId);
  if (!P || !Q) return { error: t('common.personNotFound') };
  if (as === 'spouse') {
    return { ops: [{ op: 'link-spouse', a: pId, b: qId, status: opts.former ? 'divorced' : 'married', unionRef: newUnionRef() }] };
  }
  if (as === 'child') {
    if (opts.kind === 'milk') {
      // never move-person: the woman who nursed (P, or P's wife) first, then her husband as milk father
      const S = opts.withId ? graph.person(opts.withId) : null;
      const [mother, father] = P.gender === 'm' ? [S, P] : [P, S];
      if (!mother || mother.gender === 'm') return { error: t('dlg.kind.milkNeedsWife') };
      return { ops: milkTieOps({ mother: { id: mother.id }, children: [{ id: qId, father: father?.id || null }], graph, newRef: () => 'new0' }).ops };
    }
    if (opts.kind === 'foster') {
      const type = 'foster-child-of';
      const ops = [{ op: 'add-tie', id: qId, type, person: pId }];
      if (opts.withId) ops.push({ op: 'add-tie', id: qId, type, person: opts.withId });
      return { ops };
    }
    return { ops: [{ op: 'move-person', id: qId, to: { of: pId, with: opts.withId || null }, unionRef: newUnionRef() }] };
  }
  if (as === 'parent') {
    const B = graph.birthUnion(pId);
    const partners = B ? (B.partners || []).filter((x) => graph.person(x)) : [];
    if (partners.includes(qId)) return { ops: [] };
    if (partners.length >= 2) return { error: t('dlg.parentsFull', { name: nameOf(P) }) };
    const X = partners[0] ? graph.person(partners[0]) : null;
    if (X && Q.gender && X.gender === Q.gender) return { error: t('dlg.parentSameGender', { name: nameOf(P), role: t(`dlg.role.${genderKey(Q)}`) }) };
    const kids = B && opts.scope !== 'only' ? graph.childrenOfUnion(B.id).map((c) => c.id) : [pId];
    if (!kids.includes(pId)) kids.unshift(pId);
    const u = newUnionRef();
    const ops = kids.map((cid, i) => (i === 0
      ? { op: 'move-person', id: cid, to: { of: qId, with: X ? X.id : null }, unionRef: u }
      : { op: 'move-person', id: cid, to: { union: u } }));
    const trimOp = Q.gender === 'm' ? linkedFatherTrimOp(graph, P, Q) : null;
    if (trimOp) ops.push(trimOp);
    return { ops };
  }
  if (as === 'sibling') {
    const share = opts.share || 'both';
    if (share === 'both') {
      const B = graph.birthUnion(pId);
      if (!B) {
        // P has no family record yet: P joins Q's brothers and sisters when their parents are not recorded either
        // (nobody's parents change). Otherwise a parent of P is needed first.
        const QB = graph.birthUnion(qId);
        if (QB && !(QB.partners || []).some((x) => graph.person(x)) && referenceableUnion(QB.id)) {
          return { ops: [{ op: 'move-person', id: pId, to: { union: QB.id } }] };
        }
        return { error: t('dlg.noSiblingUnion', { name: nameOf(P) }) };
      }
      const partners = (B.partners || []).filter((x) => graph.person(x));
      if (referenceableUnion(B.id)) return { ops: [{ op: 'move-person', id: qId, to: { union: B.id } }] };
      if (!partners.length) return { error: t('dlg.noSiblingUnion', { name: nameOf(P) }) };
      return { ops: [{ op: 'move-person', id: qId, to: { of: partners[0], with: partners[1] || null }, unionRef: newUnionRef() }] };
    }
    const parent = share === 'father' ? graph.father(pId) : graph.mother(pId);
    if (!parent) return { error: t(share === 'father' ? 'dlg.share.noFather' : 'dlg.share.noMother') };
    return { ops: [{ op: 'move-person', id: qId, to: { of: parent.id, with: opts.otherParent || null }, unionRef: newUnionRef() }] };
  }
  return { error: t('common.error') };
}

// =========================================================================================================
// openAddRelative — one or several new relatives of the same kind in one save

/** How many people one add dialog takes at once (a person has at most two parents). */
const MAX_ENTRIES = { child: 15, sibling: 15, spouse: 6, parent: 2 };

/**
 * Both parents at once, both already in the tree: P (and, with scope "union", the brothers and sisters of P's
 * birth union) move under the pair. Only when no parent is recorded yet. → {ops} or {error}.
 */
function parentPairLinkOps(pId, xId, yId, scope, { graph, newUnionRef }) {
  const P = graph.person(pId);
  const X = graph.person(xId);
  const Y = graph.person(yId);
  if (!P || !X || !Y) return { error: t('common.personNotFound') };
  if (X.gender && Y.gender && X.gender === Y.gender) return { error: t('dlg.parentsPair') };
  const B = graph.birthUnion(pId);
  const partners = B ? (B.partners || []).filter((x) => graph.person(x)) : [];
  if (partners.length) return { error: t('dlg.parentsFull', { name: nameOf(P) }) };
  const kids = B && scope !== 'only' ? graph.childrenOfUnion(B.id).map((c) => c.id) : [pId];
  if (!kids.includes(pId)) kids.unshift(pId);
  const u = newUnionRef();
  const ops = kids.map((cid, i) => (i === 0
    ? { op: 'move-person', id: cid, to: { of: xId, with: yId }, unionRef: u }
    : { op: 'move-person', id: cid, to: { union: u } }));
  const father = [X, Y].find((x) => x.gender === 'm');
  const trimOp = father ? linkedFatherTrimOp(graph, P, father) : null;
  if (trimOp) ops.push(trimOp);
  return { ops };
}

/**
 * Ops for one save of the add-relative dialog: one or several people, all `as` of person `of` — for one
 * store.addOps call (owner mode: one commit). Reads only `graph`; refs come from the factories.
 *   entries [{ input: PersonInput, lineage: {father, grandfather, family, fatherId?} | null,
 *              link: id of a person already in the tree ("Is it one of these?" → yes) | null,
 *              status: 'married' | 'divorced' (spouse) }]
 *   opts    child   { other: 's:<spouse id>' | 'new' | 'unknown', otherInput (the new other parent), kind: 'bio'|'foster'|'milk' }
 *           parent  { scope: 'union' | 'only' }      sibling { share: 'both'|'father'|'mother', otherParent }
 * → { ops, owner: [index of the entry each op belongs to; -1 = shared], errors: [{ entry, message }] }
 * Each new person's own add-person op comes first, then their lineage (core/lineage.js: the father and the
 * father's father as records of their own, the family name on all three; birth / gender / life status stay on
 * the person). Several parents: the first takes `scope`, the second joins the same birth union. A new father whose
 * given name (then his father's) starts the family-name field of `of` («إلهام» + «حسن كابلي», father «حسن»): those
 * words leave her surname in the same save (an edit-person op owned by his entry; core/lineage.js surnameTrim). Siblings who
 * share both parents when P has no family record: P first joins a linked person's brothers and sisters whose parents
 * are not recorded either (else the new ones open a record); a linked person without a family of his own joins it;
 * anyone with parents or other brothers and sisters is an error on his entry (add a parent first) — never moved.
 */
export function relativeBatchOps({ as, of, entries, opts = {}, graph, newRef, newUnionRef }) {
  const ops = [];
  const owner = [];
  const errors = [];
  const env = { graph, newUnionRef };
  const push = (i, ...list) => { for (const o of list) { ops.push(o); owner.push(i); } };
  const linkInto = (i, r) => { if (r.error) errors.push({ entry: i, message: r.error }); else push(i, ...r.ops); };
  /** The person's own add-person op, then their lineage. */
  const addNew = (i, op, { family = null } = {}) => {
    // family: a family name for this new person (and the grandfather typed with him) when none was typed for him
    let lineage = entries[i].lineage;
    if (family && !hasName(op.person?.surname) && !hasName(lineage?.family)) lineage = { ...(lineage || {}), family };
    const lin = lineage && !lineageIsEmpty(lineage)
      ? lineageOps({ ref: op.ref, lineage, newRef, newUnionRef })
      : null;
    if (lin && !lin.ok) { errors.push({ entry: i, message: t('pf.lineageGap') }); return; }
    const person = { ...op.person };
    if (lin?.surname) person.surname = { ...lin.surname };
    push(i, { ...op, person }, ...(lin ? lin.ops : []));
  };
  const idx = entries.map((_, i) => i);
  const linked = idx.filter((i) => entries[i].link);
  const fresh = idx.filter((i) => !entries[i].link);

  if (as === 'child') {
    const kind = opts.kind === 'foster' || opts.kind === 'milk' ? opts.kind : 'bio';
    const other = String(opts.other || 'unknown');
    const spouseId = other.startsWith('s:') ? other.slice(2) : null;
    if (kind === 'milk') {
      // a nursing bond (core/milk.js): the woman who nursed first, her husband as milk father — on a man's page his
      // wife who nursed (none chosen: an error, a milk father alone is not a nursing)
      const P = graph.person(of);
      const S = spouseId ? graph.person(spouseId) : null;
      const [mother, father] = P?.gender === 'm' ? [S, P] : [P, S];
      if (!mother || mother.gender === 'm') {
        for (const i of idx) errors.push({ entry: i, message: t('dlg.kind.milkNeedsWife') });
      } else {
        for (const i of idx) {
          const c = entries[i].link ? { id: entries[i].link } : { input: entries[i].input, lineage: entries[i].lineage || null };
          push(i, ...milkTieOps({ mother: { id: mother.id }, children: [{ ...c, father: father?.id || null }], graph, newRef, newUnionRef }).ops);
        }
      }
    } else if (kind === 'foster') {
      // a kafala bond: ties, no parentage (and no new "other parent")
      const type = 'foster-child-of';
      for (const i of idx) {
        if (entries[i].link) { linkInto(i, linkOps(of, 'child', entries[i].link, { withId: spouseId, kind }, env)); continue; }
        const ref = newRef();
        push(i, { op: 'add-person', ref, person: entries[i].input }, { op: 'add-tie', id: ref, type, person: of });
        if (spouseId) push(i, { op: 'add-tie', id: ref, type, person: spouseId });
      }
    } else {
      let withId = spouseId;
      if (other === 'new') {
        // one new mother (or father) for all of them
        const pref = newRef();
        push(-1, { op: 'add-person', ref: pref, person: opts.otherInput, link: { as: 'spouse', of }, unionRef: newUnionRef() });
        withId = pref;
      }
      for (const i of idx) {
        if (entries[i].link) linkInto(i, linkOps(of, 'child', entries[i].link, { withId, kind }, env));
        else addNew(i, { op: 'add-person', ref: newRef(), person: entries[i].input, link: { as: 'child', of, with: withId }, unionRef: newUnionRef() });
      }
    }
  } else if (as === 'spouse') {
    for (const i of idx) {
      const status = entries[i].status === 'divorced' ? 'divorced' : 'married';
      if (entries[i].link) linkInto(i, linkOps(of, 'spouse', entries[i].link, { former: status === 'divorced' }, env));
      else addNew(i, { op: 'add-person', ref: newRef(), person: entries[i].input, link: { as: 'spouse', of, status }, unionRef: newUnionRef() });
    }
  } else if (as === 'parent') {
    let scope = opts.scope === 'only' ? 'only' : 'union';
    if (linked.length >= 2) {
      const r = parentPairLinkOps(of, entries[linked[0]].link, entries[linked[1]].link, scope, env);
      linkInto(linked[0], r);
      scope = 'union';
    } else if (linked.length === 1) {
      linkInto(linked[0], linkOps(of, 'parent', entries[linked[0]].link, { scope }, env));
      scope = 'union';
    }
    for (const i of fresh) {
      const before = ops.length;
      // A new father whose name starts P's family-name field («عارف مرزوقي»): the field is trimmed in the same save, and
      // what is left («مرزوقي») is his family name too when none was typed for him.
      const names = entries[i].input?.gender === 'm' ? fatherChain(knownName(entries[i].input), entries[i].lineage, graph) : [];
      const family = names.length ? trimmedSurname(graph.person(of), names) : null;
      addNew(i, { op: 'add-person', ref: newRef(), person: entries[i].input, link: { as: 'parent', of, scope }, unionRef: newUnionRef() }, { family });
      scope = 'union'; // the second parent joins the birth union the first one completed
      if (ops.length > before && names.length) {
        const trim = surnameTrimOp(graph.person(of), names);
        if (trim) push(i, trim);
      }
    }
  } else if (as === 'sibling') {
    const share = ['both', 'father', 'mother'].includes(opts.share) ? opts.share : 'both';
    // P has no family record yet (no parents, no brothers or sisters recorded).
    const noFamily = share === 'both' && !graph.birthUnion(of);
    const hasParents = (u) => (u.partners || []).some((x) => graph.person(x));
    // A linked person whose brothers and sisters have no recorded parents takes P in first (as a single link would),
    // so the new ones join that same record.
    let joined = null;
    let host = -1;
    if (noFamily) {
      host = linked.find((i) => { const qb = graph.birthUnion(entries[i].link); return !!qb && !hasParents(qb) && referenceableUnion(qb.id); }) ?? -1;
      if (host >= 0) {
        joined = graph.birthUnion(entries[host].link).id;
        push(host, { op: 'move-person', id: of, to: { union: joined } });
      }
    }
    let firstUnion = null;
    for (const i of fresh) {
      const link = { as: 'sibling', of, share };
      if (opts.otherParent) link.otherParent = opts.otherParent;
      const ref = newRef();
      const u = newUnionRef();
      if (!firstUnion) firstUnion = u;
      addNew(i, { op: 'add-person', ref, person: entries[i].input, link, unionRef: u });
    }
    for (const i of linked) {
      if (i === host) continue;
      if (noFamily) {
        // Someone with no family of his own yet joins P's new record (the one P joined, or the first new brother or
        // sister opened). Anyone else would lose his own parents or brothers and sisters: a parent of P is needed
        // first, as for a single link — nobody is ever taken away from his family here.
        const qb = graph.birthUnion(entries[i].link);
        const u = joined || firstUnion;
        if (!qb && u) push(i, { op: 'move-person', id: entries[i].link, to: { union: u } });
        else errors.push({ entry: i, message: t('dlg.noSiblingUnion', { name: nameOf(graph.person(of)) }) });
        continue;
      }
      linkInto(i, linkOps(of, 'sibling', entries[i].link, { share, otherParent: opts.otherParent || null }, env));
    }
  }
  return { ops, owner, errors };
}

/** The given name of a PersonInput when it is known (not "unknown" / "withheld"), else null. */
function knownName(input) {
  if (!input || (input.nameStatus && input.nameStatus !== 'known')) return null;
  return input.name || null;
}

/** The typed name of a new person in the page language (for "Is it one of these?" with several people). */
function typedName(input) {
  const n = input?.name || {};
  if (lang() === 'ar') return n.ar || n.en || input?.nickname?.ar || '…';
  return n.en || (n.ar ? englishOf(n) : '') || n.ar || input?.nickname?.en || '…';
}

export function openAddRelative(personId, as = 'child') {
  const graph = g();
  const P = graph.person(personId);
  if (!P) return notFoundShell(personId);
  if (!['child', 'spouse', 'parent', 'sibling'].includes(as)) as = 'child';
  const shell = openShell({ title: t(`dlg.add.${as}`), size: 'md', className: `dlg-add dlg-add-${as}` });
  const issues = issuesBox();
  let shownDupes = [];

  // --- relation-specific questions (shared by every person of this save) -----------------------------------
  const q = {}; // question widgets
  let formCtx = { relation: as };
  let blocked = null; // a node explaining why nothing can be added
  let parentSlots = 2;

  if (as === 'child') {
    const opk = otherParentKey(P);
    const spouses = graph.spouses(personId);
    const options = spouses.map((s) => ({
      value: `s:${s.person.id}`,
      label: nameOf(s.person),
      lead: avatar(s.person, { size: 'sm' }),
      hint: lineageOf(s.person) !== nameOf(s.person) ? lineageOf(s.person) : '',
    }));
    options.push({ value: 'new', label: t(opk === 'f' ? 'dlg.anotherMother' : opk === 'm' ? 'dlg.anotherFather' : 'dlg.anotherParent'), hint: t(`dlg.anotherHint.${opk}`, { name: nameOf(P) }) });
    options.push({ value: 'unknown', label: t(`dlg.parentUnknown.${opk}`), hint: t(`dlg.parentUnknownHint.${opk}`) });
    const initial = spouses.length === 1 ? `s:${spouses[0].person.id}` : spouses.length ? '' : 'unknown';
    const newName = bilingualInputs({ id: `dlg-other-${++dlgSeq}`, kind: 'given', placeholderAr: opk === 'm' ? 'محمد' : 'فاطمة', placeholderEn: opk === 'm' ? 'Muhammad' : 'Fatimah' });
    const newNameField = field({ label: t('dlg.otherName'), control: newName.el, id: newName.ar.id });
    newNameField.el.classList.add('dlg-other-name');
    q.other = radioCards({
      legend: t(`dlg.otherParent.${opk}`), options, value: initial,
      onChange: (v) => { newNameField.el.hidden = v !== 'new'; },
    });
    newNameField.el.hidden = initial !== 'new';
    q.other.el.appendChild(newNameField.el);
    q.newName = newName;
    q.newNameField = newNameField;
    q.kind = radioCards({
      legend: t('dlg.kind'), value: 'bio', className: 'dlg-kind',
      options: [
        { value: 'bio', label: t('dlg.kind.bio') },
        { value: 'foster', label: t('dlg.kind.foster'), hint: t('dlg.kind.tieHint') },
      ],
      onChange: (v) => {
        // a nursing / kafala bond: no "another parent" new record
        const tie = v !== 'bio';
        const newInput = q.other.inputs.find((i) => i.value === 'new');
        if (newInput) { newInput.disabled = tie; newInput.closest('label').classList.toggle('is-disabled', tie); if (tie && newInput.checked) { q.other.value = 'unknown'; newNameField.el.hidden = true; } }
      },
    });
    // A milk child: the nursing dialog (the wife who nursed, her husband as milk father, a child already in the tree).
    // What was typed here goes with it (as its new children; on a man's page the mother chosen here as the wife).
    const milkMode = P.gender === 'f' ? 'mother' : P.gender === 'm' && spouses.some((s) => s.person.gender === 'f') ? 'father' : null;
    const toMilk = () => {
      const typed = entries.filter((e) => !e.decision?.link && !e.form.isBlank()).map((e) => {
        const v = e.form.validate({ focus: false });
        if (v.ok) return v.value;
        const pk = e.form.peek();
        return { name: Object.fromEntries(Object.entries({ ar: pk.ar, en: pk.en }).filter(([, x]) => trim(x))), gender: pk.gender || '' };
      });
      const other = q.other.value || '';
      const wife = other.startsWith('s:') ? other.slice(2) : null;
      shell.close(false);
      openMilkTies(personId, { mode: milkMode, newChildren: typed, wife });
    };
    const milkBtn = milkMode
      ? h('button', { type: 'button', class: 'btn btn-block dlg-kind-milk', on: { click: toMilk } },
        icon('heart', { size: 18 }), h('span', { class: 'btn-label' }, t('dlg.kind.milkOpen')))
      : h('p', { class: 'field-hint dlg-kind-milk-hint' }, t('dlg.kind.milkNeedsWife'));
    q.kindWrap = h('details', { class: 'dlg-kind-wrap' }, h('summary', null, t('dlg.kindToggle')), q.kind.el, milkBtn);
  }

  if (as === 'parent') {
    const B = graph.birthUnion(personId);
    const partners = B ? (B.partners || []).map((x) => graph.person(x)).filter(Boolean) : [];
    parentSlots = Math.max(0, 2 - partners.length);
    if (partners.length >= 2) {
      blocked = h('div', { class: 'notice notice-info' }, icon('info'),
        h('div', null, h('p', null, t('dlg.parentsFull', { name: nameOf(P) })),
          h('button', { type: 'button', class: 'btn btn-sm', on: { click: () => { shell.close(false); openChangeParents(personId); } } }, t('dlg.changeParents'))));
    } else {
      const existing = partners[0] || null;
      if (existing && (existing.gender === 'm' || existing.gender === 'f')) formCtx.gender = existing.gender === 'm' ? 'f' : 'm';
      const sibs = B ? graph.childrenOfUnion(B.id).filter((c) => c.id !== personId) : [];
      if (sibs.length) {
        const role = formCtx.gender ? formCtx.gender : 'u';
        q.scope = radioCards({
          legend: t('dlg.scope', { role: t(`dlg.role.${role}`), pron: t(`dlg.pron.${role}`), siblings: listNames(sibs) }),
          value: 'union',
          options: [
            { value: 'union', label: t('dlg.scope.union') },
            { value: 'only', label: t('dlg.scope.only', { name: nameOf(P) }) },
          ],
        });
        q.scopeLegend = { one: t('dlg.scope', { role: t(`dlg.role.${role}`), pron: t(`dlg.pron.${role}`), siblings: listNames(sibs) }), two: t('dlg.scope.both', { siblings: listNames(sibs) }) };
      }
    }
  }

  if (as === 'sibling') {
    const father = graph.father(personId);
    const mother = graph.mother(personId);
    const B = graph.birthUnion(personId);
    q.share = radioCards({
      legend: t('dlg.share'),
      value: 'both',
      options: [
        { value: 'both', label: t('dlg.share.both'), hint: !B ? t('dlg.share.noParents') : '' },
        { value: 'father', label: t('dlg.share.father'), disabled: !father, hint: father ? nameOf(father) : t('dlg.share.noFather') },
        { value: 'mother', label: t('dlg.share.mother'), disabled: !mother, hint: mother ? nameOf(mother) : t('dlg.share.noMother') },
      ],
      onChange: (v) => renderSiblingOther(v),
    });
    // For a half-sibling: the other parent (one of that parent's other spouses), optional.
    q.siblingOtherWrap = h('div', { class: 'dlg-sibling-other' });
    const renderSiblingOther = (share) => {
      q.siblingOther = null;
      q.siblingOtherWrap.replaceChildren();
      if (share !== 'father' && share !== 'mother') return;
      const parent = share === 'father' ? father : mother;
      const exclude = share === 'father' ? mother?.id : father?.id;
      const others = graph.spouses(parent.id).filter((s) => s.person.id !== exclude);
      if (!others.length) return;
      q.siblingOther = radioCards({
        legend: t(share === 'father' ? 'dlg.siblingOther.m' : 'dlg.siblingOther.f'),
        value: '',
        options: [
          ...others.map((s) => ({ value: s.person.id, label: nameOf(s.person), lead: avatar(s.person, { size: 'sm' }) })),
          { value: '', label: t(share === 'father' ? 'dlg.parentUnknown.f' : 'dlg.parentUnknown.m') },
        ],
      });
      q.siblingOtherWrap.appendChild(q.siblingOther.el);
    };
  }

  // --- the people of this save: one entry each ----------------------------------------------------------------
  // The father, grandfather and family name can be typed only where the relation does not give the father.
  const lineageAllowed = as === 'spouse' || as === 'parent';
  const lineageExclude = new Set([personId]);
  if (lineageAllowed) {
    try {
      graph.ancestors(personId).forEach((_, id) => lineageExclude.add(id));
      graph.descendants(personId).forEach((_, id) => lineageExclude.add(id));
    } catch { /* keep the person alone */ }
  }
  const spouseDefault = P.gender === 'm' ? 'f' : P.gender === 'f' ? 'm' : '';
  const maxEntries = as === 'parent' ? parentSlots : MAX_ENTRIES[as];
  const entries = [];
  const listEl = h('ol', { class: 'dlg-entries' });
  const anotherLabel = h('span', { class: 'btn-label' });
  const anotherBtn = h('button', { type: 'button', class: 'btn btn-block dlg-another', on: { click: () => addEntry({ focus: true }) } }, icon('plus'), anotherLabel);
  // A new father for someone whose family-name field starts with his name («حسن كابلي»): «يُحذف «حسن» من اسم العائلة …».
  const nameNote = as === 'parent' && (trim(P.surname?.ar) || trim(P.surname?.en))
    ? h('p', { class: 'notice notice-info dlg-name-note', hidden: true, attrs: { role: 'status' } })
    : null;
  let noteTimer = null;
  function updateNameNote() {
    if (!nameNote) return;
    let sum = null;
    const e = entries.find((x) => !x.decision?.link && x.form.peek().gender === 'm' && x.form.peek().nameStatus === 'known');
    if (e) {
      const pk = e.form.peek();
      const lin = e.form.lineage?.isOpen ? e.form.lineage.value() : null;
      const chain = fatherChain({ ar: pk.ar, en: pk.en }, lin, g());
      if (chain.length) sum = trimSummary(P, chain, lang());
    }
    // what changes, and the name she keeps: «يُحذف «حسن» من اسم العائلة فيصير «كابلي»، ويبقى الاسم: إلهام حسن كابلي»
    nameNote.replaceChildren(...(sum ? [icon('info'), h('span', null, t(sum.same ? 'dlg.nameTrim' : 'dlg.nameTrim.changes', { removed: sum.removed, rest: sum.rest }), ' ', bdi(sum.name, { class: 'dlg-name-note-name' }))] : []));
    nameNote.hidden = !sum;
  }
  if (nameNote) {
    const soon = () => { clearTimeout(noteTimer); noteTimer = setTimeout(updateNameNote, 200); };
    for (const ev of ['input', 'change', 'click']) listEl.addEventListener(ev, soon);
  }

  const genderOf = (e) => (e.decision?.link ? g().person(e.decision.link)?.gender || '' : e.form.peek().gender || '');
  function anotherText() {
    if (as === 'parent') return t(`dlg.another.parent.${genderOf(entries[0]) || 'u'}`);
    if (as === 'spouse') return t(`dlg.another.spouse.${genderKey(P)}`);
    return t(`dlg.another.${as}`);
  }

  function makeEntry(extraCtx = {}) {
    const e = { issues: issuesBox(), decision: null, status: null };
    e.form = personForm({
      mode: 'add',
      context: { ...formCtx, ...extraCtx, lineage: lineageAllowed, lineageExclude, onGenderChange: (v) => onEntryGender(e, v) },
    });
    if (as === 'spouse') {
      e.status = radioCards({
        legend: t('dlg.spouseStatus'), value: 'current',
        options: [{ value: 'current', label: t('dlg.current') }, { value: 'former', label: t('dlg.former') }],
      });
    }
    e.num = h('span', { class: 'dlg-entry-num', attrs: { 'aria-hidden': 'true' } });
    e.title = h('span', { class: 'dlg-entry-title' });
    e.removeBtn = h('button', { type: 'button', class: 'btn btn-icon btn-sm btn-ghost dlg-entry-remove', on: { click: () => removeEntry(e) } }, icon('close', { size: 18 }));
    e.head = h('div', { class: 'dlg-entry-head' }, e.num, e.title, e.removeBtn);
    e.linked = h('div', { class: 'dlg-entry-linked', hidden: true });
    e.body = h('div', { class: 'dlg-entry-body' }, e.form.el, e.status ? e.status.el : null);
    e.el = h('li', { class: 'dlg-entry' }, e.head, e.issues.el, e.linked, e.body);
    return e;
  }

  /** A father and a mother: picking one gender for one of them gives the other the other one. */
  function onEntryGender(e, v) {
    if (as === 'parent' && entries.length === 2) {
      const other = entries.find((x) => x !== e);
      if (other && !other.decision?.link) other.form.setGender(v === 'm' ? 'f' : 'm');
    }
    renumber();
  }

  function renumber() {
    const multi = entries.length > 1;
    listEl.classList.toggle('is-multi', multi);
    entries.forEach((e, i) => {
      e.head.hidden = !multi;
      e.num.textContent = fmtNumber(i + 1);
      e.removeBtn.hidden = i === 0;
      e.removeBtn.setAttribute('aria-label', t('dlg.entryRemove', { n: fmtNumber(i + 1) }));
      e.removeBtn.title = t('dlg.entryRemove', { n: fmtNumber(i + 1) });
      const gnd = as === 'parent' ? genderOf(e) : '';
      e.title.textContent = gnd === 'm' ? t('dlg.father') : gnd === 'f' ? t('dlg.mother') : '';
    });
    anotherBtn.hidden = entries.length >= maxEntries;
    anotherLabel.textContent = anotherText();
    if (nameNote) updateNameNote();
    if (q.scope && q.scopeLegend) {
      const legend = q.scope.el.querySelector('legend');
      if (legend) legend.textContent = multi ? q.scopeLegend.two : q.scopeLegend.one;
    }
  }

  function addEntry({ focus = false } = {}) {
    if (entries.length >= maxEntries) return null;
    // the first person keeps the full form (a single add is unchanged); the others: name, gender, life, year
    const extra = entries.length ? { brief: true } : {};
    if (as === 'parent' && entries.length === 1) {
      const g0 = genderOf(entries[0]);
      if (g0) extra.gender = g0 === 'm' ? 'f' : 'm';
    }
    if (as === 'spouse' && entries.length) {
      const g0 = genderOf(entries[0]) || spouseDefault;
      if (g0) extra.defaultGender = g0;
    }
    const e = makeEntry(extra);
    entries.push(e);
    listEl.append(e.el);
    renumber();
    if (focus) {
      setTimeout(() => {
        try { e.el.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch { /* ignore */ }
        e.form.focus();
      }, 30);
    }
    return e;
  }

  function removeEntry(e, { focus = true } = {}) {
    const i = entries.indexOf(e);
    if (i <= 0) return;
    e.el.remove();
    entries.splice(i, 1);
    renumber();
    shell.confirmedKey = null;
    if (focus) (anotherBtn.hidden ? entries[i - 1].form : anotherBtn).focus();
  }

  /** The entry is a person already in the tree ("Is it one of these?" → yes, with several people). */
  function setLinked(e, cand) {
    e.decision = { link: cand.id };
    e.linked.replaceChildren(
      h('p', { class: 'small muted dlg-entry-linked-lead' }, t('dlg.willLink')),
      chosenCard(cand, () => {
        e.decision = null;
        e.linked.hidden = true;
        e.linked.replaceChildren();
        e.body.hidden = false;
        renumber();
        e.form.focus();
      }));
    e.linked.hidden = false;
    e.body.hidden = true;
    renumber();
  }

  if (!blocked) addEntry();

  // --- steps ----------------------------------------------------------------------------------------------
  const formStep = h('div', { class: 'dlg-step' },
    nameNote, // right under the person's card (her name as it is now): what the save trims, and the name she keeps
    q.other ? q.other.el : null,
    q.scope ? q.scope.el : null,
    q.share ? q.share.el : null,
    q.siblingOtherWrap || null,
    blocked ? null : h('div', { class: 'dlg-form-wrap' }, listEl, anotherBtn),
    q.kindWrap || null);

  function showForm() {
    shell.setTitle(t(`dlg.add.${as}`));
    shell.setBody(targetCard(P, ''), issues.el, blocked || formStep);
    shell.confirmedKey = null;
    if (blocked) {
      shell.setActions([{ label: t('dlg.close'), variant: 'ghost', onClick: () => shell.close(false) }]);
      return;
    }
    shell.setActions([
      { label: t('dlg.cancel'), variant: 'ghost', onClick: () => shell.close(false) },
      { label: tw('dlg.addToDraft'), variant: 'primary', icon: 'plus', primary: true, onClick: save },
    ]);
  }

  // Spouse: search first.
  function showSpouseSearch() {
    const exclude = new Set([personId, ...graph.spouses(personId).map((s) => s.person.id)]);
    const status = radioCards({
      legend: t('dlg.spouseStatus'), value: 'current',
      options: [{ value: 'current', label: t('dlg.current') }, { value: 'former', label: t('dlg.former') }],
    });
    const chosenWrap = h('div', { class: 'dlg-chosen-wrap', hidden: true });
    let chosen = null;
    const picker = personPicker({
      label: t('dlg.spouseSearch'),
      near: personId,
      autofocus: true,
      filter: (p) => !exclude.has(p.id) && !graph.isAncestor(p.id, personId) && !graph.isAncestor(personId, p.id)
        && (!P.gender || !p.gender || p.gender !== P.gender),
      onPick: (p) => {
        chosen = p;
        chosenWrap.replaceChildren(chosenCard(p, () => { chosen = null; chosenWrap.hidden = true; pickWrap.hidden = false; picker.clear(); picker.focus(); setActs(); }), status.el);
        chosenWrap.hidden = false;
        pickWrap.hidden = true;
        setActs();
      },
    });
    const pickWrap = h('div', { class: 'dlg-pick' }, picker, h('p', { class: 'field-hint' }, t('dlg.spouseSearchHint')));
    const newBtn = h('button', { type: 'button', class: 'btn btn-block dlg-new-person', on: { click: () => { showForm(); entries[0].form.focus(); } } }, icon('plus'), t('dlg.spouseNew'));
    function setActs() {
      shell.setActions(chosen
        ? [
          { label: t('dlg.cancel'), variant: 'ghost', onClick: () => shell.close(false) },
          {
            label: t('dlg.linkThem'), variant: 'primary', icon: 'link', primary: true,
            onClick: () => {
              const r = linkOps(personId, 'spouse', chosen.id, { former: status.value === 'former' });
              if (r.error) return issues.show('danger', r.error);
              commit(shell, issues, r.ops);
            },
          },
        ]
        : [{ label: t('dlg.cancel'), variant: 'ghost', onClick: () => shell.close(false) }]);
    }
    shell.setBody(targetCard(P, ''), issues.el, pickWrap, chosenWrap, h('div', { class: 'dlg-or' }, newBtn));
    setActs();
    setTimeout(() => picker.focus(), 30);
  }

  /** One person only: "Yes, link them" saves the link at once (as it always did). */
  function linkSingle(e, cand) {
    let r;
    if (as === 'child') {
      const other = q.other.value;
      r = linkOps(personId, 'child', cand.id, { withId: other.startsWith('s:') ? other.slice(2) : null, kind: q.kind.value });
    } else if (as === 'spouse') r = linkOps(personId, 'spouse', cand.id, { former: e.status?.value === 'former' });
    else if (as === 'parent') r = linkOps(personId, 'parent', cand.id, { scope: q.scope ? q.scope.value : 'union' });
    else r = linkOps(personId, 'sibling', cand.id, { share: q.share.value, otherParent: q.siblingOther ? q.siblingOther.value || null : null });
    if (r.error) return issues.show('danger', r.error);
    commit(shell, issues, r.ops);
  }

  function showDupes(e, matches, input) {
    const multi = entries.length > 1;
    shownDupes = [...new Set([...shownDupes, ...matches.map((m) => m.id)])];
    shell.setTitle(t(`dlg.dupTitle.${input?.gender === 'f' ? 'f' : 'm'}`));
    const about = multi
      ? h('p', { class: 'dlg-dupes-for' }, bdi(t('dlg.dupFor', { name: typedName(input), n: fmtNumber(entries.indexOf(e) + 1), total: fmtNumber(entries.length) })))
      : null;
    shell.setBody(targetCard(P, ''), issues.el, about, duplicatesPanel(matches, {
      onLink: (cand) => {
        if (!multi) return linkSingle(e, cand);
        setLinked(e, cand);
        showForm();
        save();
      },
      onNew: () => { e.decision = { new: true }; showForm(); save(); },
    }));
    shell.setActions([{ label: t('dlg.back'), variant: 'ghost', icon: 'chevronStart', className: 'dlg-back', onClick: () => { showForm(); } }]);
  }

  /** People who can never be the new relative typed in entry `e` ("Is it one of these?" leaves them out). */
  function dupExclude(e) {
    const graphNow = g();
    const exclude = new Set([personId]);
    // Ancestors and descendants can never be the new child / parent / sibling / spouse.
    graphNow.ancestors(personId).forEach((_, id) => exclude.add(id));
    graphNow.descendants(personId).forEach((_, id) => exclude.add(id));
    if (as === 'spouse') graphNow.spouses(personId).forEach((s) => exclude.add(s.person.id));
    if (as === 'sibling') { const s = graphNow.siblings(personId); [...s.full, ...s.unspecified, ...s.half.map((x) => x.person)].forEach((x) => exclude.add(x.id)); }
    // someone already chosen for another entry of this save
    for (const x of entries) if (x !== e && x.decision?.link) exclude.add(x.decision.link);
    return exclude;
  }

  // --- save -----------------------------------------------------------------------------------------------
  function save() {
    issues.clear();
    // an extra person added with «+» but left untouched is dropped, not an error
    for (const e of entries.slice(1)) if (!e.decision && e.form.isBlank()) removeEntry(e, { focus: false });
    entries.forEach((e) => e.issues.clear());
    // relation questions first
    if (q.other && !q.other.value) { q.other.setError(t('dlg.chooseOne')); return false; }
    if (q.other && q.other.value === 'new') {
      const nm = q.newName.value();
      if (!nm.ar && !nm.en) { q.newNameField.setError(t(`dlg.otherNameRequired.${otherParentKey(P)}`)); q.newName.ar.focus(); return false; }
      q.newNameField.setError('');
    }
    // every person: errors inline on each, the first one focused
    const vals = entries.map((e) => (e.decision?.link ? { ok: true } : e.form.validate({ focus: false })));
    const bad = entries.findIndex((e, i) => !vals[i].ok);
    if (bad >= 0) { entries[bad].form.validate(); return false; }
    if (as === 'parent' && entries.length === 2) {
      const gs = entries.map((e, i) => (e.decision?.link ? g().person(e.decision.link)?.gender || '' : vals[i].value.gender));
      if (gs[0] && gs[0] === gs[1]) { entries[1].issues.show('danger', t('dlg.parentsPair')); return false; }
    }

    // duplicate check, person by person (once each)
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      if (e.decision) continue;
      const matches = findMatches(vals[i].value, { near: personId, exclude: dupExclude(e), nearOnly: as !== 'spouse', lineage: vals[i].lineage || null });
      if (matches.length) { showDupes(e, matches, vals[i].value); return false; }
    }

    const opts = {};
    if (as === 'child') {
      opts.other = q.other.value;
      opts.kind = q.kind.value;
      if (opts.other === 'new') {
        const nm = q.newName.value();
        const opk = otherParentKey(P);
        opts.otherInput = { name: Object.fromEntries(Object.entries(nm).filter(([, x]) => x)), gender: opk === 'u' ? '' : opk, privacy: 'year' };
      }
    } else if (as === 'parent') opts.scope = q.scope ? q.scope.value : 'union';
    else if (as === 'sibling') {
      opts.share = q.share.value || 'both';
      if (q.siblingOther && q.siblingOther.value) opts.otherParent = q.siblingOther.value;
    }
    const r = relativeBatchOps({
      as, of: personId, opts, graph: g(),
      newRef: () => store.newRef(), newUnionRef: () => store.newUnionRef(),
      entries: entries.map((e, i) => ({
        input: vals[i].value,
        lineage: vals[i].lineage || null,
        link: e.decision?.link || null,
        status: e.status?.value === 'former' ? 'divorced' : 'married',
      })),
    });
    if (r.errors.length) {
      const multi = entries.length > 1;
      if (!multi) { issues.show('danger', t('dlg.fixErrors'), r.errors.map((x) => x.message)); return false; }
      issues.show('danger', t('dlg.fixEntries'));
      [...r.errors].reverse().forEach((x) => entries[x.entry]?.issues.show('danger', '', [x.message]));
      return false;
    }
    const route = entries.length > 1 ? (k) => (r.owner[k] >= 0 ? entries[r.owner[k]]?.issues || null : null) : null;
    return commit(shell, issues, r.ops, { skipDuplicateIds: shownDupes, route });
  }

  if (as === 'spouse' && !blocked) showSpouseSearch();
  else { showForm(); setTimeout(() => { if (entries[0]) entries[0].form.focus(); }, 30); }
  return shell.promise;
}

// =========================================================================================================
// openAddRelativeSheet

export function openAddRelativeSheet(personId) {
  const graph = g();
  const P = graph.person(personId);
  if (!P) return notFoundShell(personId);
  const shell = openShell({ title: t('dlg.addRelativeOf', { name: nameOf(P) }), size: 'sm', className: 'dlg-sheet', backdropClose: true });
  const B = graph.birthUnion(personId);
  const parentsFull = !!B && (B.partners || []).filter((x) => graph.person(x)).length >= 2;
  let next = null;
  const tile = (as, ic, disabledHint = '') => h('button', {
    type: 'button', class: ['sheet-tile', 'dlg-tile', `dlg-tile-${as}`], disabled: !!disabledHint,
    on: { click: () => { next = as; shell.close('pick'); } },
  }, icon(ic, { size: 26 }), h('span', null, t(`dlg.tile.${as}`)), disabledHint ? h('small', null, disabledHint) : null);
  shell.setBody(
    targetCard(P, ''),
    h('div', { class: 'sheet-grid dlg-tiles' },
      tile('child', 'arrowDown'),
      tile('spouse', 'heart'),
      tile('parent', 'arrowUp', parentsFull ? t('dlg.tile.parentsFull') : ''),
      tile('sibling', 'users')),
    // nursing (rada'a): never parentage, so not a fifth tile
    h('button', { type: 'button', class: 'btn btn-block dlg-tile-milk', on: { click: () => { next = 'milk'; shell.close('pick'); } } },
      icon('heart', { size: 18 }), h('span', { class: 'btn-label' }, t('dlg.tile.milk'))),
    h('p', { class: 'dlg-wizard-link small muted' }, t('dlg.wizardHint'), ' ',
      h('a', { href: `#/add-family?near=${encodeURIComponent(personId)}`, on: { click: () => shell.close(false) } }, t('dlg.wizardLink'))));
  setTimeout(() => shell.body.querySelector('.sheet-tile')?.focus(), 30);
  return shell.promise.then((v) => (v === 'pick' && next ? (next === 'milk' ? openMilkTies(personId) : openAddRelative(personId, next)) : false));
}

// =========================================================================================================
// openEditPerson

export function openEditPerson(personId) {
  const P = g().person(personId);
  if (!P) return notFoundShell(personId);
  const shell = openShell({ title: t('dlg.edit'), size: 'md', className: 'dlg-edit' });
  const issues = issuesBox();
  const form = personForm({ mode: 'edit', person: P });
  shell.setBody(targetCard(P, ''), h('p', { class: 'muted small dlg-lead' }, t('dlg.editLead')), issues.el, form.el);
  shell.setActions([
    { label: t('dlg.cancel'), variant: 'ghost', onClick: () => shell.close(false) },
    {
      label: tw('dlg.saveToDraft'), variant: 'primary', icon: 'check', primary: true,
      onClick: () => {
        issues.clear();
        const v = form.validate();
        if (!v.ok) return;
        if (!Object.keys(v.set).length) { issues.show('info', t('dlg.nothingChanged')); return; }
        commit(shell, issues, [{ op: 'edit-person', id: personId, set: v.set, before: v.before }]);
      },
    },
  ]);
  setTimeout(() => form.focus(), 30);
  return shell.promise;
}

// =========================================================================================================
// openMarkAs

export function openMarkAs(personId) {
  const graph = g();
  const P = graph.person(personId);
  if (!P) return notFoundShell(personId);
  const shell = openShell({ title: t('dlg.mark'), size: 'md', className: 'dlg-mark' });
  const issues = issuesBox();
  const tags = P.tags || [];
  const marks = [];
  if (!P.deceased) marks.push('deceased'); else marks.push('living');
  marks.push(tags.includes('verified') ? 'unverified' : 'verified');
  marks.push('needs-info');
  if (tags.includes('needs-info')) marks.push('info-complete');
  marks.push(P.duplicateOf ? 'not-duplicate' : 'duplicate');
  if (P.nameStatus !== 'withheld' || P.photo || P.bio?.ar || P.bio?.en) marks.push('private');
  const hintKey = {
    deceased: 'dlg.mark.deceasedHint', living: 'dlg.mark.livingHint', verified: 'dlg.mark.verifiedHint', unverified: 'dlg.mark.unverifiedHint',
    'needs-info': 'dlg.mark.needsInfoHint', 'info-complete': 'dlg.mark.infoCompleteHint', duplicate: 'dlg.mark.duplicateHint',
    'not-duplicate': 'dlg.mark.notDuplicateHint', private: 'dlg.mark.privateHint',
  };
  const extras = {};
  // deceased: optional date of death
  const deathId = `dlg-death-${++dlgSeq}`;
  const death = dateInput({ id: deathId, withApprox: false });
  const deathField = field({ label: t('dlg.mark.deathDate'), control: death.el, id: deathId });
  extras.deceased = deathField.el;
  // needs-info note
  const noteId = `dlg-note-${++dlgSeq}`;
  const note = h('textarea', { id: noteId, class: 'textarea', maxLength: LIMITS.needsInfo, rows: 3, placeholder: t('dlg.mark.needsInfoPh'), dir: 'auto' });
  note.value = P.needsInfo || '';
  const noteField = field({ label: t('dlg.mark.needsInfoNote'), control: note, id: noteId });
  extras['needs-info'] = noteField.el;
  // duplicate of
  let dupOf = null;
  const dupWrap = h('div', { class: 'dlg-dup-of' });
  const dupError = h('div', { class: 'field-error' });
  const renderDup = () => {
    dupWrap.replaceChildren();
    if (dupOf) dupWrap.append(chosenCard(dupOf, () => { dupOf = null; renderDup(); }));
    else {
      const pk = personPicker({
        label: t('dlg.mark.duplicateOf'), near: personId,
        filter: (p) => p.id !== personId,
        onPick: (p) => { dupOf = p; dupError.textContent = ''; renderDup(); },
      });
      dupWrap.append(pk);
      setTimeout(() => pk.focus(), 20);
    }
    dupWrap.append(dupError);
  };
  renderDup();
  extras.duplicate = dupWrap;

  const extraHost = h('div', { class: 'dlg-mark-extra' });
  const choice = radioCards({
    legend: '',
    value: '',
    className: 'dlg-marks',
    options: marks.map((m) => ({ value: m, label: t(`dlg.mark.${m}`), hint: t(hintKey[m]) })),
    onChange: (m) => {
      issues.clear();
      shell.confirmedKey = null;
      extraHost.replaceChildren(extras[m] || '');
      // put the extra fields right under the chosen option
      const label = choice.inputs.find((i) => i.value === m)?.closest('label');
      if (label) label.after(extraHost);
      if (m === 'duplicate' && !dupOf) setTimeout(() => dupWrap.querySelector('input')?.focus(), 20);
    },
  });
  shell.setBody(targetCard(P, ''), issues.el, choice.el);
  shell.setActions([
    { label: t('dlg.cancel'), variant: 'ghost', onClick: () => shell.close(false) },
    {
      label: tw('dlg.saveToDraft'), variant: 'primary', icon: 'check', primary: true,
      onClick: () => {
        issues.clear();
        const m = choice.value;
        if (!m) { choice.setError(t('dlg.chooseOne')); return; }
        const op = { op: 'mark', id: personId, mark: m };
        if (m === 'deceased') {
          const r = death.read();
          if (r.error) { deathField.setError(r.error); death.focus(); return; }
          deathField.setError('');
          if (r.hijri) op.hijri = r.hijri; else if (r.date) op.date = r.date;
        }
        if (m === 'needs-info' && trim(note.value)) op.note = trim(note.value);
        if (m === 'duplicate') {
          if (!dupOf) { dupError.textContent = t('dlg.mark.duplicateRequired'); dupWrap.querySelector('input')?.focus(); return; }
          op.of = dupOf.id;
        }
        commit(shell, issues, [op]);
      },
    },
  ]);
  setTimeout(() => choice.inputs[0]?.focus(), 30);
  return shell.promise;
}

// =========================================================================================================
// Re-arranging (children of a union, spouses of a person)

/**
 * Sortable list: drag the handle with a pointer, or use the up/down buttons / arrow keys on the handle.
 * items: [{id, node}] → {el, order()}
 */
function sortableList(items, { label = (it) => it.id } = {}) {
  const live = h('div', { class: 'sr-only', attrs: { 'aria-live': 'polite' } });
  const list = h('ol', { class: 'dlg-order' });
  const rowOf = new Map();
  function makeRow(it) {
    const name = label(it);
    const handle = h('button', {
      type: 'button', class: 'dlg-order-handle',
      attrs: { 'aria-label': t('dlg.dragHandle', { name }), 'aria-roledescription': 'sortable' },
    }, icon('move', { size: 18 }));
    const up = h('button', { type: 'button', class: 'btn btn-icon btn-sm btn-ghost dlg-order-up', attrs: { 'aria-label': t('dlg.moveUp', { name }) }, on: { click: () => move(row, -1, up) } }, icon('arrowUp', { size: 18 }));
    const down = h('button', { type: 'button', class: 'btn btn-icon btn-sm btn-ghost dlg-order-down', attrs: { 'aria-label': t('dlg.moveDown', { name }) }, on: { click: () => move(row, 1, down) } }, icon('arrowDown', { size: 18 }));
    const pos = h('span', { class: 'dlg-order-pos', attrs: { 'aria-hidden': 'true' } });
    const row = h('li', { class: 'dlg-order-item', dataset: { id: it.id } }, handle, pos, h('div', { class: 'dlg-order-main' }, it.node), h('div', { class: 'dlg-order-btns' }, up, down));
    handle.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowUp') { e.preventDefault(); move(row, -1, handle); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); move(row, 1, handle); }
    });
    handle.addEventListener('pointerdown', (e) => startDrag(e, row, handle));
    rowOf.set(it.id, row);
    return row;
  }
  function renumber() {
    [...list.children].forEach((li, i) => {
      li.querySelector('.dlg-order-pos').textContent = String(i + 1);
      li.querySelector('.dlg-order-up').disabled = i === 0;
      li.querySelector('.dlg-order-down').disabled = i === list.children.length - 1;
    });
  }
  function announce(row) {
    const i = [...list.children].indexOf(row);
    const it = items.find((x) => x.id === row.dataset.id);
    live.textContent = t('dlg.movedTo', { name: label(it), n: i + 1 });
  }
  function move(row, delta, focusEl) {
    const kids = [...list.children];
    const i = kids.indexOf(row);
    const j = i + delta;
    if (j < 0 || j >= kids.length) return;
    if (delta < 0) list.insertBefore(row, kids[j]);
    else list.insertBefore(row, kids[j].nextSibling);
    renumber();
    announce(row);
    if (focusEl) {
      const target = focusEl.disabled ? row.querySelector('.dlg-order-handle') : focusEl;
      target.focus();
    }
  }
  function startDrag(e, row, handle) {
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    // Listen on the document: moving the row in the DOM would release a pointer capture on the handle.
    row.classList.add('is-dragging');
    list.classList.add('is-sorting');
    const startY = e.clientY;
    let lastY = startY;
    const onMove = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      ev.preventDefault();
      lastY = ev.clientY;
      const kids = [...list.children].filter((k) => k !== row);
      let before = null;
      for (const k of kids) {
        const r = k.getBoundingClientRect();
        if (ev.clientY < r.top + r.height / 2) { before = k; break; }
      }
      if (before) { if (row.nextSibling !== before) list.insertBefore(row, before); }
      else if (list.lastChild !== row) list.appendChild(row);
      renumber();
    };
    const onUp = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
      document.removeEventListener('pointercancel', onUp);
      row.classList.remove('is-dragging');
      list.classList.remove('is-sorting');
      if (Math.abs(lastY - startY) > 4) announce(row);
      handle.focus({ preventScroll: true });
    };
    document.addEventListener('pointermove', onMove, { passive: false });
    document.addEventListener('pointerup', onUp);
    document.addEventListener('pointercancel', onUp);
  }
  items.forEach((it) => list.appendChild(makeRow(it)));
  renumber();
  return {
    el: h('div', { class: 'dlg-order-wrap' }, list, live),
    order: () => [...list.children].map((li) => li.dataset.id),
    setOrder(ids) { ids.forEach((id) => { const r = rowOf.get(id); if (r) list.appendChild(r); }); renumber(); },
  };
}

function childNode(c) {
  const y = yearsOf(c);
  return h('span', { class: 'dlg-order-person' }, avatar(c, { size: 'sm' }),
    h('span', { class: 'dlg-order-text' }, nameLabel(c, { other: false }), y ? h('small', { class: 'muted' }, y) : null));
}

export function openReorderChildren(personId) {
  const graph = g();
  const P = graph.person(personId);
  if (!P) return notFoundShell(personId);
  const shell = openShell({ title: t('dlg.reorderChildren'), size: 'md', className: 'dlg-reorder' });
  const issues = issuesBox();
  const unions = graph.unionsOf(personId).filter((u) => graph.childrenOfUnion(u.id).length >= 2);
  const unionLabel = (u) => {
    const other = (u.partners || []).filter((x) => x !== personId).map((x) => graph.person(x)).filter(Boolean)[0];
    return other ? t('dlg.childrenWith', { name: nameOf(other) }) : t('dlg.childrenOtherUnknown');
  };

  function showUnion(u) {
    const kids = graph.childrenOfUnion(u.id);
    const shown = kids.map((c) => c.id);
    // beforeOrder is the union's RAW children list (soft-removed children included), exactly as stored.
    const before = [...(graph.union(u.id)?.children || u.children || shown)];
    const sorter = sortableList(kids.map((c) => ({ id: c.id, node: childNode(c), person: c })), { label: (it) => nameOf(it.person) });
    const withYears = kids.filter((c) => graph.person(c.id) && Number.isFinite(Number(String(c.birth?.date || '').slice(0, 4))) && c.birth?.date);
    const sortBtn = withYears.length >= 2 ? h('button', {
      type: 'button', class: 'btn btn-sm btn-ghost',
      on: {
        click: () => {
          const year = (c) => (c.birth?.date ? Number(c.birth.date.slice(0, 4)) : Infinity);
          const sorted = [...kids].map((c, i) => ({ c, i })).sort((a, b) => year(a.c) - year(b.c) || a.i - b.i).map((x) => x.c.id);
          sorter.setOrder(sorted);
        },
      },
    }, icon('calendar', { size: 16 }), t('dlg.sortByYear')) : null;
    const notRef = !referenceableUnion(u.id);
    shell.setBody(targetCard(P, ''), issues.el,
      unions.length > 1 ? h('h3', { class: 'dlg-subtitle' }, unionLabel(u)) : null,
      notRef ? h('div', { class: 'notice notice-info' }, icon('info'), h('p', null, t('dlg.cannotReorderNew'))) : h('p', { class: 'muted small dlg-lead' }, t('dlg.reorderLead')),
      notRef ? null : sorter.el,
      sortBtn && !notRef ? h('div', { class: 'row dlg-order-tools' }, sortBtn) : null);
    shell.setActions([
      unions.length > 1 ? { label: t('dlg.back'), variant: 'ghost', icon: 'chevronStart', className: 'dlg-back', onClick: pickUnion } : { label: t('dlg.cancel'), variant: 'ghost', onClick: () => shell.close(false) },
      notRef ? null : {
        label: tw('dlg.saveToDraft'), variant: 'primary', icon: 'check', primary: true,
        onClick: () => {
          issues.clear();
          const order = sorter.order();
          if (order.join() === shown.join()) { issues.show('info', t('dlg.nothingChanged')); return; }
          commit(shell, issues, [{ op: 'reorder-children', union: u.id, order, beforeOrder: before }]);
        },
      },
    ]);
  }

  function pickUnion() {
    const choice = radioCards({
      legend: t('dlg.whichFamily'), value: '',
      options: unions.map((u) => {
        const other = (u.partners || []).filter((x) => x !== personId).map((x) => graph.person(x)).filter(Boolean)[0];
        return { value: u.id, label: unionLabel(u), hint: t('dlg.nChildren', { n: graph.childrenOfUnion(u.id).length }), lead: other ? avatar(other, { size: 'sm' }) : null };
      }),
      onChange: (id) => showUnion(unions.find((u) => u.id === id)),
    });
    shell.setBody(targetCard(P, ''), choice.el);
    shell.setActions([{ label: t('dlg.cancel'), variant: 'ghost', onClick: () => shell.close(false) }]);
    setTimeout(() => choice.inputs[0]?.focus(), 30);
  }

  if (!unions.length) {
    shell.setBody(targetCard(P, ''), h('p', { class: 'muted' }, t('dlg.nothingToReorder')));
    shell.setActions([{ label: t('dlg.close'), variant: 'ghost', onClick: () => shell.close(false) }]);
  } else if (unions.length === 1) showUnion(unions[0]);
  else pickUnion();
  return shell.promise;
}

// =========================================================================================================
// openMarriageDetails — status, marriage date (م/هـ), end date, place, note → edit-union with `before`

/** Active two-partner unions of a person (marriages), in display order. */
function marriagesOf(graph, personId) {
  return graph.unionsOf(personId).filter((u) => (u.partners || []).length === 2 && (u.partners || []).every((x) => graph.person(x)));
}

/** `${which}.date|hijri|approx` changes between a dateInput reading and the stored union date. */
function unionDateDiff(which, r, cur, set) {
  if (!r || r.error) return;
  const curDate = cur?.date || '';
  const curHijri = cur?.hijri || '';
  if (r.empty) {
    if (curDate || curHijri) { set[`${which}.date`] = ''; if (curHijri) set[`${which}.hijri`] = ''; }
    if (cur?.approx) set[`${which}.approx`] = false;
    return;
  }
  if (r.hijri) { if (r.hijri !== curHijri) set[`${which}.hijri`] = r.hijri; }
  else if (curHijri || r.date !== curDate) set[`${which}.date`] = r.date;
  if (!!r.approx !== !!cur?.approx) set[`${which}.approx`] = !!r.approx;
}

const unionPath = (u, path) => {
  let cur = u;
  for (const k of path.split('.')) cur = cur == null ? undefined : cur[k];
  if (cur === undefined || cur === null) return path.endsWith('.approx') ? false : '';
  return cur;
};

export function openMarriageDetails(personId, unionId = null) {
  const graph = g();
  const P = graph.person(personId);
  if (!P) return notFoundShell(personId);
  const shell = openShell({ title: t('dlg.marriage'), size: 'md', className: 'dlg-marriage' });
  const issues = issuesBox();
  const unions = marriagesOf(graph, personId);
  const partnerOf = (u) => graph.person((u.partners || []).find((x) => x !== personId));
  const L = lang();

  function showUnion(u) {
    const S = partnerOf(u);
    const back = unions.length > 1 && !unionId
      ? { label: t('dlg.back'), variant: 'ghost', icon: 'chevronStart', className: 'dlg-back', onClick: pickUnion }
      : { label: t('dlg.cancel'), variant: 'ghost', onClick: () => shell.close(false) };
    if (!referenceableUnion(u.id)) {
      shell.setBody(targetCard(P, ''), h('div', { class: 'notice notice-info' }, icon('info'), h('p', null, t('dlg.cannotEditNewUnion'))));
      shell.setActions([back]);
      return;
    }
    const status = radioCards({
      legend: t('dlg.marriageStatus'), value: u.status || 'unknown', className: 'dlg-mstatus',
      options: [
        { value: 'married', label: t('dlg.mstatus.married') },
        { value: 'divorced', label: t('dlg.mstatus.divorced'), hint: store.config?.showDivorce ? '' : t('dlg.mstatus.divorcedHint') },
        { value: 'widowed', label: t('dlg.mstatus.widowed') },
        { value: 'unknown', label: t('dlg.mstatus.unknown') },
      ],
      onChange: (v) => { dField.el.hidden = v !== 'divorced'; },
    });
    const mId = `dlg-mdate-${++dlgSeq}`;
    const mDate = dateInput({ id: mId, value: u.marriage || {}, onChange: () => mField.setError('') });
    const mField = field({ label: t('dlg.marriageDate'), control: mDate.el, id: mId });
    const dId = `dlg-ddate-${++dlgSeq}`;
    const dDate = dateInput({ id: dId, value: u.divorce || {}, onChange: () => dField.setError('') });
    const dField = field({ label: t('dlg.divorceDate'), control: dDate.el, id: dId });
    dField.el.hidden = status.value !== 'divorced';
    const placeId = `dlg-mplace-${++dlgSeq}`;
    const place = h('input', { id: placeId, class: 'input', type: 'text', dir: 'auto', maxLength: LIMITS.place, value: u.marriage?.place?.[L] || '' });
    const placeField = field({ label: t('dlg.marriagePlace'), control: place, id: placeId });
    const noteId = `dlg-mnote-${++dlgSeq}`;
    const note = h('textarea', { id: noteId, class: 'textarea', rows: 2, dir: 'auto', maxLength: LIMITS.unionNote, placeholder: t('dlg.marriageNotePh') });
    note.value = u.note?.[L] || '';
    const noteField = field({ label: t('dlg.marriageNote'), control: note, id: noteId });
    shell.setTitle(S ? t('dlg.marriageWith', { name: nameOf(S) }) : t('dlg.marriage'));
    shell.setBody(targetCard(P, ''), S ? targetCard(S, '') : null, issues.el, status.el, mField.el, dField.el, placeField.el, noteField.el);
    shell.setActions([
      back,
      {
        label: tw('dlg.saveToDraft'), variant: 'primary', icon: 'check', primary: true,
        onClick: () => {
          issues.clear();
          const m = mDate.read();
          if (m.error) { mField.setError(m.error); mDate.focus(); return; }
          const d = status.value === 'divorced' ? dDate.read() : null;
          if (d && d.error) { dField.setError(d.error); dDate.focus(); return; }
          const set = {};
          if (status.value !== (u.status || 'unknown')) set.status = status.value;
          unionDateDiff('marriage', m, u.marriage, set);
          if (d) unionDateDiff('divorce', d, u.divorce, set);
          if (trim(place.value) !== (u.marriage?.place?.[L] || '')) set[`marriage.place.${L}`] = trim(place.value);
          if (trim(note.value) !== (u.note?.[L] || '')) set[`note.${L}`] = trim(note.value);
          if (!Object.keys(set).length) { issues.show('info', t('dlg.nothingChanged')); return; }
          const before = {};
          for (const path of Object.keys(set)) before[path] = unionPath(u, path);
          commit(shell, issues, [{ op: 'edit-union', union: u.id, set, before }]);
        },
      },
    ]);
  }

  function pickUnion() {
    shell.setTitle(t('dlg.marriage'));
    const choice = radioCards({
      legend: t('dlg.whichMarriage'), value: '',
      options: unions.map((u) => {
        const S = partnerOf(u);
        return { value: u.id, label: S ? nameOf(S) : t('common.unknown'), hint: S ? lineageOf(S) : '', lead: S ? avatar(S, { size: 'sm' }) : null };
      }),
      onChange: (id) => showUnion(unions.find((u) => u.id === id)),
    });
    shell.setBody(targetCard(P, ''), choice.el);
    shell.setActions([{ label: t('dlg.cancel'), variant: 'ghost', onClick: () => shell.close(false) }]);
    setTimeout(() => choice.inputs[0]?.focus(), 30);
  }

  const wanted = unionId ? unions.find((u) => u.id === unionId) : null;
  if (!unions.length) {
    shell.setBody(targetCard(P, ''), h('p', { class: 'muted' }, t('dlg.noMarriage', { name: nameOf(P) })));
    shell.setActions([{ label: t('dlg.close'), variant: 'ghost', onClick: () => shell.close(false) }]);
  } else if (wanted || unions.length === 1) showUnion(wanted || unions[0]);
  else pickUnion();
  return shell.promise;
}

export function openReorderSpouses(personId) {
  const graph = g();
  const P = graph.person(personId);
  if (!P) return notFoundShell(personId);
  const shell = openShell({ title: t('dlg.reorderSpouses'), size: 'md', className: 'dlg-reorder' });
  const issues = issuesBox();
  const unions = graph.unionsOf(personId);
  if (unions.length < 2) {
    shell.setBody(targetCard(P, ''), h('p', { class: 'muted' }, t('dlg.nothingToReorder')));
    shell.setActions([{ label: t('dlg.close'), variant: 'ghost', onClick: () => shell.close(false) }]);
    return shell.promise;
  }
  const items = unions.map((u) => {
    const other = (u.partners || []).filter((x) => x !== personId).map((x) => graph.person(x)).filter(Boolean)[0];
    const n = graph.childrenOfUnion(u.id).length;
    const node = other
      ? h('span', { class: 'dlg-order-person' }, avatar(other, { size: 'sm' }), h('span', { class: 'dlg-order-text' }, nameLabel(other, { other: false }), h('small', { class: 'muted' }, t('dlg.nChildren', { n }))))
      : h('span', { class: 'dlg-order-person' }, h('span', { class: 'avatar avatar-sm avatar-u', attrs: { 'aria-hidden': 'true' } }, '؟'), h('span', { class: 'dlg-order-text' }, h('span', null, t('dlg.unknownSpouse')), h('small', { class: 'muted' }, t('dlg.nChildren', { n }))));
    return { id: u.id, node, label: other ? nameOf(other) : t('dlg.unknownSpouse') };
  });
  const before = items.map((x) => x.id);
  const sorter = sortableList(items, { label: (it) => it.label });
  const notRef = items.some((x) => !referenceableUnion(x.id));
  shell.setBody(targetCard(P, ''), issues.el,
    notRef ? h('div', { class: 'notice notice-info' }, icon('info'), h('p', null, t('dlg.cannotReorderNew'))) : h('p', { class: 'muted small dlg-lead' }, t('dlg.reorderSpousesLead')),
    notRef ? null : sorter.el);
  shell.setActions([
    { label: t('dlg.cancel'), variant: 'ghost', onClick: () => shell.close(false) },
    notRef ? null : {
      label: tw('dlg.saveToDraft'), variant: 'primary', icon: 'check', primary: true,
      onClick: () => {
        issues.clear();
        const order = sorter.order();
        if (order.join() === before.join()) { issues.show('info', t('dlg.nothingChanged')); return; }
        commit(shell, issues, [{ op: 'reorder-spouses', id: personId, order }]);
      },
    },
  ]);
  return shell.promise;
}

// =========================================================================================================
// openChangeParents

/** A slot holding one chosen person or a picker. */
function personSlot({ label, initial = null, filter, near, placeholder }) {
  let chosen = initial;
  const el = h('div', { class: 'field dlg-slot' });
  const render = () => {
    el.replaceChildren(h('div', { class: 'field-label' }, label));
    if (chosen) {
      el.append(h('div', { class: 'dlg-chosen' },
        avatar(chosen, { size: 'sm' }),
        h('div', { class: 'dlg-target-text' }, nameLabel(chosen, { other: false }), bdi(lineageOf(chosen), { class: 'small muted' })),
        h('button', { type: 'button', class: 'btn btn-sm btn-ghost', on: { click: () => { chosen = null; render(); el.querySelector('input')?.focus(); } } }, t('dlg.change'))));
    } else {
      el.append(personPicker({ placeholder, filter, near, onPick: (p) => { chosen = p; render(); } }),
        h('p', { class: 'field-hint' }, t('dlg.notKnown')));
    }
  };
  render();
  return { el, get value() { return chosen; } };
}

export function openChangeParents(personId) {
  const graph = g();
  const P = graph.person(personId);
  if (!P) return notFoundShell(personId);
  const shell = openShell({ title: t('dlg.changeParents'), size: 'md', className: 'dlg-parents' });
  const issues = issuesBox();
  const parents = graph.parents(personId);
  let father = parents.find((x) => x.gender === 'm') || null;
  let mother = parents.find((x) => x.gender === 'f') || null;
  for (const x of parents) {
    if (x === father || x === mother) continue;
    if (!father) father = x; else if (!mother) mother = x;
  }
  const desc = graph.descendants(personId);
  const okParent = (p, gender) => p.id !== personId && !desc.has(p.id) && (!p.gender || p.gender === gender);
  const fSlot = personSlot({ label: t('dlg.father'), initial: father, near: personId, filter: (p) => okParent(p, 'm'), placeholder: t('dlg.pickParent', { role: t('dlg.father') }) });
  const mSlot = personSlot({ label: t('dlg.mother'), initial: mother, near: personId, filter: (p) => okParent(p, 'f'), placeholder: t('dlg.pickParent', { role: t('dlg.mother') }) });
  shell.setBody(targetCard(P, ''),
    h('p', { class: 'muted small dlg-lead' }, t('dlg.changeParentsLead', { name: nameOf(P) })),
    parents.length ? h('div', { class: 'notice notice-warning' }, icon('warning'), h('p', null, tw('dlg.reparentWarn', { name: nameOf(P) }))) : null,
    issues.el,
    h('div', { class: 'dlg-slots' }, fSlot.el, mSlot.el));
  shell.setActions([
    { label: t('dlg.cancel'), variant: 'ghost', onClick: () => shell.close(false) },
    {
      label: tw('dlg.saveToDraft'), variant: 'primary', icon: 'check', primary: true,
      onClick: () => {
        issues.clear();
        const F = fSlot.value;
        const M = mSlot.value;
        if (!F && !M) { issues.show('danger', t('dlg.needOneParent')); return; }
        const cur = new Set(parents.map((x) => x.id));
        const next = new Set([F?.id, M?.id].filter(Boolean));
        if (cur.size === next.size && [...cur].every((x) => next.has(x))) { issues.show('info', t('dlg.nothingChanged')); return; }
        const a = F || M;
        const b = F && M ? M : null;
        commit(shell, issues, [{ op: 'move-person', id: personId, to: { of: a.id, with: b ? b.id : null }, unionRef: store.newUnionRef() }]);
      },
    },
  ]);
  return shell.promise;
}

// =========================================================================================================
// openLinkExisting

export function openLinkExisting(personId) {
  const graph = g();
  const P = graph.person(personId);
  if (!P) return notFoundShell(personId);
  const shell = openShell({ title: t('dlg.link'), size: 'md', className: 'dlg-link' });
  const issues = issuesBox();
  let chosen = null;
  const extraHost = h('div', { class: 'dlg-link-extra' });
  const pickHost = h('div', { class: 'dlg-link-pick' });
  let extra = {};

  const anc = graph.ancestors(personId);
  const desc = graph.descendants(personId);
  const filters = {
    spouse: (p) => p.id !== personId && !anc.has(p.id) && !desc.has(p.id) && !graph.spouses(personId).some((s) => s.person.id === p.id) && (!P.gender || !p.gender || p.gender !== P.gender),
    child: (p) => p.id !== personId && !anc.has(p.id) && !graph.children(personId).some((c) => c.id === p.id),
    parent: (p) => p.id !== personId && !desc.has(p.id) && !graph.parents(personId).some((x) => x.id === p.id),
    sibling: (p) => p.id !== personId && !anc.has(p.id) && !desc.has(p.id),
  };
  // A milk child / milk mother is never a move-person (that would take a cousin away from his parents): the
  // nursing dialog records it as a tie.
  // They are buttons below the choices, not choices: moving through the radios with the arrow keys must not leave
  // this dialog.
  const milkChildMode = P.gender === 'f' ? 'mother' : P.gender === 'm' && wivesOf(graph, personId).length ? 'father' : null;
  let next = null;
  const relation = radioCards({
    legend: t('dlg.linkAs', { name: nameOf(P) }), value: '', className: 'dlg-link-as',
    options: ['spouse', 'child', 'parent', 'sibling'].map((v) => ({ value: v, label: t(`dlg.linkAs.${v}`) })),
    onChange: () => {
      chosen = null;
      renderPick();
    },
  });
  const toMilk = (mode) => { next = mode; shell.close('milk'); };
  const milkLinks = h('div', { class: 'dlg-link-milk' },
    milkChildMode ? h('button', { type: 'button', class: 'btn btn-sm dlg-link-milk-child', on: { click: () => toMilk(milkChildMode) } }, icon('heart', { size: 16 }), h('span', null, t('dlg.linkAs.milkChild'))) : null,
    h('button', { type: 'button', class: 'btn btn-sm dlg-link-milk-mother', on: { click: () => toMilk('child') } }, icon('heart', { size: 16 }), h('span', null, t('dlg.linkAs.milkMother'))));

  function renderExtra() {
    extraHost.replaceChildren();
    extra = {};
    const as = relation.value;
    if (!chosen) return;
    if (as === 'spouse') {
      extra.status = radioCards({ legend: t('dlg.spouseStatus'), value: 'current', options: [{ value: 'current', label: t('dlg.current') }, { value: 'former', label: t('dlg.former') }] });
      extraHost.append(extra.status.el);
    } else if (as === 'child') {
      const spouses = graph.spouses(personId);
      const opk = otherParentKey(P);
      if (spouses.length) {
        extra.other = radioCards({
          legend: t(`dlg.otherParent.${opk}`), value: spouses.length === 1 ? spouses[0].person.id : '',
          options: [...spouses.map((s) => ({ value: s.person.id, label: nameOf(s.person), lead: avatar(s.person, { size: 'sm' }) })), { value: 'unknown', label: t(`dlg.parentUnknown.${opk}`) }],
        });
        extraHost.append(extra.other.el);
      }
      if (graph.parents(chosen.id).length) extraHost.append(h('div', { class: 'notice notice-warning' }, icon('warning'), h('p', null, tw('dlg.linkReparent', { name: nameOf(chosen) }))));
    } else if (as === 'parent') {
      const B = graph.birthUnion(personId);
      const sibs = B ? graph.childrenOfUnion(B.id).filter((c) => c.id !== personId) : [];
      if (sibs.length) {
        extra.scope = radioCards({
          legend: t('dlg.scope', { role: t(`dlg.role.${genderKey(chosen)}`), pron: t(`dlg.pron.${genderKey(chosen)}`), siblings: listNames(sibs) }), value: 'union',
          options: [{ value: 'union', label: t('dlg.scope.union') }, { value: 'only', label: t('dlg.scope.only', { name: nameOf(P) }) }],
        });
        extraHost.append(extra.scope.el);
      }
    } else if (as === 'sibling') {
      const father = graph.father(personId);
      const mother = graph.mother(personId);
      extra.share = radioCards({
        legend: t('dlg.share'), value: 'both',
        options: [
          { value: 'both', label: t('dlg.share.both') },
          { value: 'father', label: t('dlg.share.father'), disabled: !father, hint: father ? nameOf(father) : t('dlg.share.noFather') },
          { value: 'mother', label: t('dlg.share.mother'), disabled: !mother, hint: mother ? nameOf(mother) : t('dlg.share.noMother') },
        ],
      });
      extraHost.append(extra.share.el);
      if (graph.parents(chosen.id).length) extraHost.append(h('div', { class: 'notice notice-warning' }, icon('warning'), h('p', null, tw('dlg.linkReparent', { name: nameOf(chosen) }))));
    }
  }

  function renderPick() {
    pickHost.replaceChildren();
    const as = relation.value;
    if (!as) { renderExtra(); return; }
    if (chosen) pickHost.append(h('div', { class: 'field' }, h('div', { class: 'field-label' }, t('dlg.linkPick')), chosenCard(chosen, () => { chosen = null; renderPick(); })));
    else {
      const pk = personPicker({ label: t('dlg.linkPick'), near: personId, filter: filters[as], onPick: (p) => { chosen = p; issues.clear(); renderPick(); } });
      pickHost.append(pk);
      setTimeout(() => pk.focus(), 20);
    }
    renderExtra();
  }

  shell.setBody(targetCard(P, ''), h('p', { class: 'muted small dlg-lead' }, t('dlg.linkLead', { name: nameOf(P) })), issues.el, relation.el, pickHost, extraHost, milkLinks);
  shell.setActions([
    { label: t('dlg.cancel'), variant: 'ghost', onClick: () => shell.close(false) },
    {
      label: tw('dlg.saveToDraft'), variant: 'primary', icon: 'link', primary: true,
      onClick: () => {
        issues.clear();
        const as = relation.value;
        if (!as) { relation.setError(t('dlg.chooseOne')); return; }
        if (!chosen) { issues.show('danger', t('dlg.linkPickRequired')); pickHost.querySelector('input')?.focus(); return; }
        const opts = {};
        if (as === 'spouse') opts.former = extra.status?.value === 'former';
        if (as === 'child') {
          if (extra.other && !extra.other.value) { extra.other.setError(t('dlg.chooseOne')); return; }
          opts.withId = extra.other && extra.other.value !== 'unknown' ? extra.other.value : null;
        }
        if (as === 'parent') opts.scope = extra.scope ? extra.scope.value : 'union';
        if (as === 'sibling') opts.share = extra.share ? extra.share.value : 'both';
        const r = linkOps(personId, as, chosen.id, opts);
        if (r.error) { issues.show('danger', r.error); return; }
        commit(shell, issues, r.ops);
      },
    },
  ]);
  setTimeout(() => relation.inputs[0]?.focus(), 30);
  return shell.promise.then((v) => (v === 'milk' && next ? openMilkTies(personId, { mode: next }) : v));
}

// =========================================================================================================
// openMerge

function mergeCard(p, { keepRadio }) {
  const graph = g();
  const parents = graph.parents(p.id);
  const y = yearsOf(p);
  return h('label', { class: 'dlg-merge-card' },
    keepRadio,
    h('span', { class: 'dlg-merge-head' }, avatar(p, { size: 'sm' }), nameLabel(p, { other: true })),
    bdi(lineageOf(p), { class: 'small muted' }),
    y ? h('span', { class: 'small muted' }, y) : null,
    h('span', { class: 'small' }, t('dlg.mergeStats', { p: parents.length, s: graph.spouses(p.id).length, c: graph.children(p.id).length })),
    h('span', { class: 'dlg-merge-keep small' }, t('dlg.mergeKeepThis')));
}

export function openMerge(personId) {
  const graph = g();
  const P = graph.person(personId);
  if (!P) return notFoundShell(personId);
  const shell = openShell({ title: t('dlg.merge'), size: 'md', className: 'dlg-merge' });
  const issues = issuesBox();
  if (isNewRecord(personId)) {
    shell.setBody(targetCard(P, ''), pendingOnlyNotice(P));
    shell.setActions([{ label: t('dlg.close'), variant: 'ghost', onClick: () => shell.close(false) }]);
    return shell.promise;
  }
  const spouseIds = new Set(graph.spouses(personId).map((s) => s.person.id));
  const anc = graph.ancestors(personId);
  const desc = graph.descendants(personId);
  let other = P.duplicateOf ? graph.person(P.duplicateOf) : null;
  const host = h('div', { class: 'dlg-merge-host' });
  let keepChoice = null;
  let parentsChoice = null;

  function render() {
    host.replaceChildren();
    keepChoice = null;
    parentsChoice = null;
    if (!other) {
      const pk = personPicker({
        label: t('dlg.mergePick', { name: nameOf(P) }), near: personId,
        filter: (p) => p.id !== personId && isPersonId(p.id) && !spouseIds.has(p.id) && !anc.has(p.id) && !desc.has(p.id) && (!P.gender || !p.gender || p.gender === P.gender),
        onPick: (p) => { other = p; issues.clear(); render(); },
      });
      host.append(pk);
      setTimeout(() => pk.focus(), 20);
      return;
    }
    const name = `keep${++dlgSeq}`;
    const keepThis = h('input', { type: 'radio', name, value: personId, checked: true });
    const keepOther = h('input', { type: 'radio', name, value: other.id });
    keepChoice = [keepThis, keepOther];
    host.append(
      h('fieldset', { class: 'dlg-merge-pair' },
        h('legend', { class: 'field-label' }, t('dlg.mergeKeep')),
        h('div', { class: 'dlg-merge-cards' }, mergeCard(P, { keepRadio: keepThis }), mergeCard(other, { keepRadio: keepOther }))),
      h('button', { type: 'button', class: 'btn btn-sm btn-ghost', on: { click: () => { other = null; render(); } } }, t('dlg.change')));
    const bA = graph.birthUnion(personId);
    const bB = graph.birthUnion(other.id);
    if (bA && bB && bA.id !== bB.id) {
      const names = (u) => listNames((u.partners || []).map((x) => graph.person(x)).filter(Boolean), 2) || t('dlg.parentUnknown');
      parentsChoice = radioCards({
        legend: t('dlg.mergeParents'), value: '',
        options: [
          { value: personId, label: t('dlg.mergeParentsOf', { names: names(bA) }), hint: nameOf(P) },
          { value: other.id, label: t('dlg.mergeParentsOf', { names: names(bB) }), hint: nameOf(other) },
        ],
      });
      host.append(parentsChoice.el);
    }
  }
  render();
  shell.setBody(targetCard(P, ''),
    h('p', { class: 'muted small dlg-lead' }, t('dlg.mergeLead')),
    h('div', { class: 'notice notice-warning' }, icon('warning'), h('p', null, tw('dlg.mergeApproval'))),
    issues.el, host);
  shell.setActions([
    { label: t('dlg.cancel'), variant: 'ghost', onClick: () => shell.close(false) },
    {
      label: tw('dlg.saveToDraft'), variant: 'primary', icon: 'merge', primary: true,
      onClick: () => {
        issues.clear();
        if (!other) { issues.show('danger', t('dlg.mergeRequired')); return; }
        const keep = keepChoice.find((i) => i.checked)?.value || personId;
        const remove = keep === personId ? other.id : personId;
        const op = { op: 'merge-person', keep, remove, reasonCode: 'duplicate' };
        if (parentsChoice) {
          if (!parentsChoice.value) { parentsChoice.setError(t('dlg.chooseOne')); return; }
          op.parents = parentsChoice.value === keep ? 'keep' : 'remove';
        }
        commit(shell, issues, [op]);
      },
    },
  ]);
  return shell.promise;
}

// =========================================================================================================
// openRequestRemoval

const looseName = (s) => normalizeArabic(String(s || '')).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

export function openRequestRemoval(personId) {
  const graph = g();
  const P = graph.person(personId);
  if (!P) return notFoundShell(personId);
  const shell = openShell({ title: t('dlg.remove'), size: 'md', className: 'dlg-remove' });
  const issues = issuesBox();
  const name = nameOf(P);
  const typeName = personName(P, lang()) || name;
  const closeOnly = [{ label: t('dlg.close'), variant: 'ghost', onClick: () => shell.close(false) }];

  if (isNewRecord(personId)) {
    shell.setBody(targetCard(P, ''), pendingOnlyNotice(P));
    shell.setActions(closeOnly);
    return shell.promise;
  }
  const rootId = store.data?.meta?.rootPersonId || graph.meta?.rootPersonId;
  if (rootId === personId) {
    shell.setBody(targetCard(P, ''), h('div', { class: 'notice notice-danger' }, icon('warning'), h('p', null, t('dlg.blockedRoot', { name }))));
    shell.setActions(closeOnly);
    return shell.promise;
  }
  const kids = graph.children(personId);
  const switchTo = (fn) => () => { shell.close(false); fn(personId); };
  if (kids.length) {
    shell.setBody(targetCard(P, ''),
      h('div', { class: 'notice notice-danger' }, icon('warning'),
        h('div', null, h('p', null, t('dlg.blockedChildren', { name, names: listNames(kids) })), h('p', { class: 'small' }, t('dlg.blockedChildrenHint', { name })))),
      h('div', { class: 'row dlg-alt-actions' },
        h('button', { type: 'button', class: 'btn btn-sm', on: { click: switchTo(openChangeParents) } }, icon('users', { size: 16 }), t('dlg.useChangeParents')),
        h('button', { type: 'button', class: 'btn btn-sm', on: { click: switchTo(openMerge) } }, icon('merge', { size: 16 }), t('dlg.useMerge'))));
    shell.setActions(closeOnly);
    return shell.promise;
  }

  // Reason (code only — never free text)
  const reasonId = `dlg-reason-${++dlgSeq}`;
  const reason = h('select', { id: reasonId, class: 'select' },
    h('option', { value: '' }, t('dlg.reasonChoose')),
    REASON_CODES.map((c) => h('option', { value: c }, t(`dlg.reason.${c}`))));
  const reasonField = field({ label: t('dlg.removeReason'), control: reason, id: reasonId });
  const reasonNote = h('div', { class: 'dlg-reason-note' });
  const ownerNo = store.config?.owner?.whatsapp || '';
  const redact = h('input', { type: 'checkbox' });
  const redactWrap = h('label', { class: 'check dlg-redact' }, redact, h('span', null, h('span', null, t('dlg.redact')), h('small', { class: 'muted' }, t('dlg.redactHint'))));
  reason.addEventListener('change', () => {
    reasonField.setError('');
    reasonNote.replaceChildren();
    const c = reason.value;
    if (c === 'duplicate') reasonNote.append(h('div', { class: 'notice notice-info' }, icon('info'), h('div', null, h('p', null, t('dlg.reasonDuplicateHint')), h('button', { type: 'button', class: 'btn btn-sm', on: { click: switchTo(openMerge) } }, icon('merge', { size: 16 }), t('dlg.useMerge')))));
    if (c === 'wrong-parents') reasonNote.append(h('div', { class: 'notice notice-info' }, icon('info'), h('div', null, h('p', null, t('dlg.reasonWrongParentsHint')), h('button', { type: 'button', class: 'btn btn-sm', on: { click: switchTo(openChangeParents) } }, icon('users', { size: 16 }), t('dlg.useChangeParents')))));
    if (c === 'other' && !ownerMode()) {
      const text = t('dlg.reasonOtherText', { name: lineageOf(P), link: store.siteLink(`#/p/${encodeURIComponent(personId)}`) });
      reasonNote.append(h('div', { class: 'notice notice-info' }, icon('info'), h('div', null,
        h('p', null, t('dlg.reasonOther', { owner: ownerName() })),
        h('a', { class: 'btn btn-sm', href: whatsappUrl(text, ownerNo), target: '_blank', rel: 'noopener' }, icon('whatsapp', { size: 16 }), t('dlg.reasonOtherLink', { owner: ownerName() })))));
    }
    if (c === 'person-requested') redact.checked = true;
  });

  // Consequences
  const childless = graph.unionsOf(personId).filter((u) => !graph.childrenOfUnion(u.id).length);
  const partnersOf = childless.flatMap((u) => (u.partners || []).filter((x) => x !== personId).map((x) => graph.person(x)).filter(Boolean));
  const cons = h('div', { class: 'dlg-consequences' },
    h('h3', { class: 'dlg-subtitle' }, t('dlg.consequences')),
    h('ul', null,
      h('li', null, t('dlg.cons.hidden', { name })),
      partnersOf.length ? h('li', null, t('dlg.cons.unions', { names: listNames(partnersOf) })) : null,
      h('li', null, tw('dlg.cons.approval'))));

  // Type the name to confirm
  const typeId = `dlg-type-${++dlgSeq}`;
  const typed = h('input', { id: typeId, class: 'input', type: 'text', autocomplete: 'off', dir: 'auto', attrs: { spellcheck: 'false' } });
  const typeField = field({ label: t('dlg.typeName', { name: typeName }), control: typed, id: typeId });
  const targets = new Set([nameOf(P, 'ar'), nameOf(P, 'en'), personName(P, 'ar'), personName(P, 'en'), P.name?.ar, P.name?.en].filter(Boolean).map(looseName).filter(Boolean));
  const matches = () => targets.has(looseName(typed.value));
  typed.addEventListener('input', () => { typeField.setError(''); if (submitBtn()) submitBtn().disabled = !matches(); });
  const submitBtn = () => shell.primary;

  shell.setBody(targetCard(P, ''),
    h('p', { class: 'dlg-lead' }, tw('dlg.removeLead', { name })),
    issues.el, reasonField.el, reasonNote, cons, redactWrap, typeField.el);
  shell.setActions([
    { label: t('dlg.cancel'), variant: 'ghost', onClick: () => shell.close(false) },
    {
      label: tw('dlg.removeSubmit'), variant: 'danger', icon: 'trash', primary: true,
      onClick: () => {
        issues.clear();
        if (!reason.value) { reasonField.setError(t('dlg.reasonRequired')); reason.focus(); return; }
        if (!matches()) { typeField.setError(t('dlg.typeNameWrong')); typed.focus(); return; }
        const op = { op: 'remove-person', id: personId, reasonCode: reason.value };
        if (redact.checked) op.redact = true;
        commit(shell, issues, [op]);
      },
    },
  ]);
  if (shell.primary) shell.primary.disabled = true;
  setTimeout(() => reason.focus(), 30);
  return shell.promise;
}

// =========================================================================================================
// Invite & share

function shareText(P) {
  return t('dlg.shareText', { name: lineageOf(P, { depth: 4 }), link: store.siteLink(`#/p/${encodeURIComponent(P.id)}`) });
}

function openInvite(personId) {
  const P = g().person(personId);
  if (!P) return notFoundShell(personId);
  const shell = openShell({ title: t('dlg.invite'), size: 'sm', className: 'dlg-invite', backdropClose: true });
  const link = store.siteLink(`#/add-family?near=${encodeURIComponent(personId)}`);
  const text = t('dlg.inviteText', { link });
  const linkInput = h('input', { class: 'input dlg-invite-link', type: 'text', readOnly: true, dir: 'ltr', value: link, attrs: { 'aria-label': t('dlg.copyLink') } });
  linkInput.addEventListener('focus', () => linkInput.select());
  shell.setBody(targetCard(P, ''), h('p', { class: 'dlg-lead' }, t('dlg.inviteLead', { name: nameOf(P) })), linkInput);
  shell.setActions([
    { label: t('dlg.copyLink'), icon: 'copy', onClick: async () => { const ok = await copyText(link); toast(ok ? t('dlg.linkCopied') : t('dlg.copyFailed'), { type: ok ? 'success' : 'error' }); } },
    { label: t('dlg.sendWhatsApp'), variant: 'primary', icon: 'whatsapp', href: whatsappUrl(text) },
  ]);
  return shell.promise.then(() => false);
}

// =========================================================================================================
// openMoreOptions

export function openMoreOptions(personId) {
  const graph = g();
  const P = graph.person(personId);
  if (!P) return notFoundShell(personId);
  const shell = openShell({ title: t('dlg.more'), size: 'sm', className: 'dlg-sheet dlg-more', backdropClose: true });
  let next = null;
  const pick = (fn) => () => { next = fn; shell.close('pick'); };
  const item = (ic, label, onClick, { hint = '', href = null, danger = false, external = false } = {}) => h(href ? 'a' : 'button', {
    type: href ? undefined : 'button',
    href: href || undefined,
    target: external ? '_blank' : undefined,
    rel: external ? 'noopener' : undefined,
    class: ['sheet-item', danger ? 'sheet-item-danger' : ''],
    on: { click: onClick || (() => shell.close(false)) },
  }, icon(ic, { size: 20 }), h('span', { class: 'sheet-item-text' }, h('span', null, label), hint ? h('small', { class: 'muted' }, hint) : null));

  const hasChildrenToOrder = graph.unionsOf(personId).some((u) => graph.childrenOfUnion(u.id).length >= 2);
  const hasSpousesToOrder = graph.unionsOf(personId).length >= 2;
  const hasMarriage = marriagesOf(graph, personId).length > 0;
  const me = store.me && store.me !== personId ? store.me : null;
  const relHash = me ? `#/relationship/${encodeURIComponent(me)}/${encodeURIComponent(personId)}` : `#/relationship/_/${encodeURIComponent(personId)}`;

  shell.setBody(targetCard(P, ''),
    h('h3', { class: 'dlg-group-title' }, t('dlg.group.change')),
    h('div', { class: 'sheet-list' },
      item('flag', t('dlg.opt.mark'), pick(openMarkAs), { hint: t('dlg.opt.markHint') }),
      hasChildrenToOrder ? item('list', t('dlg.opt.reorderChildren'), pick(openReorderChildren)) : null,
      hasSpousesToOrder ? item('move', t('dlg.opt.reorderSpouses'), pick(openReorderSpouses)) : null,
      hasMarriage ? item('heart', t('dlg.opt.marriage'), pick(openMarriageDetails), { hint: t('dlg.opt.marriageHint') }) : null,
      item('users', t('dlg.opt.changeParents'), pick(openChangeParents)),
      item('link', t('dlg.opt.link'), pick(openLinkExisting)),
      item('heart', t('dlg.opt.milk'), pick(openMilkTies), { hint: t('dlg.opt.milkHint') }),
      item('merge', t('dlg.opt.merge'), pick(openMerge))),
    h('h3', { class: 'dlg-group-title' }, t('dlg.group.share')),
    h('div', { class: 'sheet-list' },
      item('whatsapp', t('dlg.opt.share'), null, { href: whatsappUrl(shareText(P)), external: true }),
      item('send', t('dlg.opt.invite'), pick(openInvite)),
      item('tree', t('dlg.opt.tree'), null, { href: `#/tree/${encodeURIComponent(personId)}` }),
      item('arrowUp', t('dlg.opt.ancestors'), null, { href: `#/tree/${encodeURIComponent(personId)}?dir=up` }),
      item('users', t('dlg.opt.related'), null, { href: relHash })),
    h('div', { class: 'sheet-list dlg-danger-zone' },
      item('trash', t('dlg.opt.remove'), pick(openRequestRemoval), { danger: true })));
  setTimeout(() => shell.body.querySelector('.sheet-item')?.focus(), 30);
  return shell.promise.then((v) => (v === 'pick' && next ? next(personId) : false));
}

// =========================================================================================================
// openMilkTies — «الرضاع»: who nursed whom (core/milk.js builds the ops; one save = one store.addOps call)

/** A person's name without the kunya, for sentences («أرضعت ريما طفلاً», not «أرضعت ريما (أم دان) طفلاً»). */
function plainName(p) {
  return (p && displayName(p, lang(), g(), { nick: false })) || nameOf(p);
}

/** A select of her husbands as milk father: one husband → him; several → a choice to make; «غير مذكور». */
function milkFatherSelect(husbands, { id = `dlg-mf-${++dlgSeq}`, value } = {}) {
  const sel = h('select', { id, class: 'select dlg-milk-father-select' },
    husbands.length > 1 ? h('option', { value: '' }, t('milk.fatherChoose')) : null,
    husbands.map((x) => h('option', { value: x.person.id }, x.former ? `${plainName(x.person)} (${t('milk.former')})` : plainName(x.person))),
    h('option', { value: 'none' }, t('milk.fatherUnknown')));
  sel.value = value ?? (husbands.length === 1 ? husbands[0].person.id : '');
  const f = field({ label: t('milk.fatherShort'), control: sel, id });
  f.el.classList.add('dlg-milk-father');
  return { el: f.el, sel, setError: f.setError, get value() { return sel.value; } };
}

/** Is this milk tie only in a change that is not approved yet (not in the published tree)? */
function milkTiePending(childId, parentId) {
  if (isNewRecord(childId) || isNewRecord(parentId)) return true;
  const base = store.base?.person?.(childId);
  return !(base?.ties || []).some((x) => x?.type === 'milk-child-of' && x.person === parentId);
}

/**
 * People in the tree who may be the new person typed in the milk dialog ("Is it one of these?"): the same given name,
 * near `near` or with no family recorded (findMatches), plus — whatever the distance — the ones already recorded in
 * this very bond (`recorded`). `ok(p)` = may be recorded here at all.
 */
function milkDupes(v, { near, exclude, recorded = [], ok }) {
  const typed = nameKeys({ ...v.value, name: { ar: v.value.name?.ar || '', en: v.value.name?.en || '' } });
  const out = recorded.filter((p) => !exclude.has(p.id) && (!v.value.gender || !p.gender || p.gender === v.value.gender) && [...nameKeys(p)].some((k) => typed.has(k)));
  for (const p of findMatches(v.value, { near, exclude, nearOnly: true, lineage: v.lineage || null })) {
    if (!out.some((x) => x.id === p.id) && ok(p)) out.push(p);
  }
  return out.slice(0, 5);
}

export function openMilkTies(personId, { mode = null, newChildren = [], wife: wifeId = null } = {}) {
  const graph = g();
  const P = graph.person(personId);
  if (!P) return notFoundShell(personId);
  const shell = openShell({ title: t('milk.title'), size: 'md', className: 'dlg-milk' });
  const issues = issuesBox();
  const wives = P.gender === 'm' ? wivesOf(graph, personId) : [];
  const modes = [...(P.gender === 'f' ? ['mother'] : []), ...(wives.length ? ['father'] : []), 'child'];
  const fixed = modes.includes(mode);
  let current = fixed ? mode : modes.length === 1 ? modes[0] : '';
  let shownDupes = [];
  const noteId = `dlg-milk-note-${++dlgSeq}`;
  const noteInput = h('input', { id: noteId, class: 'input', type: 'text', maxLength: LIMITS.text, dir: 'auto', placeholder: t('milk.notePh') });
  const noteField = field({ label: t('milk.note'), control: noteInput, id: noteId, hint: t('milk.noteHint') });
  noteField.el.classList.add('dlg-milk-note');
  const preview = h('div', { class: 'dlg-milk-preview notice notice-info', hidden: true, attrs: { role: 'status' } });
  const partHost = h('div', { class: 'dlg-milk-part' });
  const parts = {}; // mode → {el, collect()} built once, kept while switching
  const choice = !fixed && modes.length > 1 ? radioCards({
    legend: t('milk.mode'), value: current, className: 'dlg-milk-mode',
    options: modes.map((m) => ({
      value: m,
      label: m === 'child' ? t(`milk.mode.child.${genderKey(P)}`, { name: plainName(P) }) : t(`milk.mode.${m}`, { name: plainName(P) }),
    })),
    onChange: (v) => { current = v; renderPart(); },
  }) : null;
  const rowKey = (row) => [row.child.id, row.mother?.id || '', row.father?.id || ''].join('|');

  // --- the bonds recorded for this person, each with «إزالة» --------------------------------------------------
  function recordedList() {
    const rows = milkRows(g(), personId);
    if (!rows.length) return null;
    let anyPending = false;
    const list = h('ul', { class: 'list dlg-milk-rec-list' }, rows.map((row) => {
      const pending = [row.mother, row.father].filter(Boolean).some((x) => milkTiePending(row.child.id, x.id));
      if (pending) anyPending = true;
      const who = row.child.id === personId ? (row.mother || row.father) : row.child;
      const meta = [];
      if (row.mother && row.mother.id !== personId) meta.push(t('milk.rowMother', { name: plainName(row.mother) }));
      if (row.father && row.father.id !== personId) meta.push(t('milk.rowFather', { name: plainName(row.father) }));
      return h('li', { class: 'dlg-milk-rec' },
        avatar(who, { size: 'sm' }),
        h('div', { class: 'dlg-target-text' },
          row.child.id !== personId ? nameLabel(row.child, { other: false }) : null,
          meta.length ? h('span', { class: 'small muted' }, bdi(meta.join(' · '))) : null),
        pending
          ? h('span', { class: 'small dlg-milk-rec-pending' }, icon('info', { size: 14 }), h('span', null, t('milk.pendingShort')))
          : h('button', {
            type: 'button', class: 'btn btn-sm btn-ghost dlg-milk-rec-remove', dataset: { key: rowKey(row) },
            attrs: { 'aria-label': t('milk.removeOf', { name: plainName(who) }) },
            on: { click: () => showRemove(row) },
          }, icon('trash', { size: 16 }), h('span', null, t('milk.remove'))));
    }));
    // how to undo a bond that is not published yet: in sight (a title tooltip never shows on a phone)
    const pendingNote = anyPending
      ? h('p', { class: 'small muted dlg-milk-pending-note' }, t('milk.tiePending'), ' ', h('a', { href: '#/draft', class: 'dlg-milk-draft-link' }, t('dlg.openDraft')))
      : null;
    return h('section', { class: 'dlg-milk-recorded', attrs: { 'aria-labelledby': `${noteId}-rec` } },
      h('h3', { class: 'dlg-subtitle', id: `${noteId}-rec` }, t('milk.recorded')), list, pendingNote);
  }

  /**
   * A new person of this dialog: the given name, gender, life and birth year, the family name, and the «+» for the
   * father, grandfather and family name — a nursling (or a woman) from another family keeps her own lineage.
   */
  function newPersonForm(context, exclude, prefill = null) {
    return personForm({
      mode: 'add',
      person: prefill ? { ...prefill, id: '' } : null,
      context: { ...context, compact: true, lineage: true, lineageExclude: exclude },
    });
  }

  // --- mother / father modes: one or several children ---------------------------------------------------------
  function childrenPart(asFather) {
    const rows = []; // {id?, form?, el, father?, dupChecked?}
    let motherId = asFather ? null : personId;
    const linExclude = new Set(); // the woman who nursed is never the new child's father («+»)
    const setMother = (id) => { motherId = id || null; linExclude.clear(); if (motherId) linExclude.add(motherId); };
    const husbands = () => (asFather || !motherId ? [] : husbandsOf(g(), motherId));
    const wifeStart = wives.some((w) => w.person.id === wifeId) ? wifeId : wives.length === 1 ? wives[0].person.id : '';
    const wife = asFather ? radioCards({
      legend: t('milk.whichWife'), value: wifeStart, className: 'dlg-milk-wife',
      options: wives.map((w) => ({ value: w.person.id, label: plainName(w.person), lead: avatar(w.person, { size: 'sm' }), hint: w.former ? t('milk.former') : '' })),
      onChange: (v) => { setMother(v); legend.textContent = legendText(); refresh(); },
    }) : null;
    setMother(wife ? wife.value : motherId);
    const legendText = () => (motherId ? t('milk.whoNursedBy', { name: plainName(g().person(motherId)) }) : t('milk.whoNursedByAny'));
    const legend = h('legend', null, legendText());
    const list = h('ol', { class: 'dlg-milk-list' });
    const pickHost = h('div', { class: 'dlg-milk-add' });
    const anotherBtn = h('button', { type: 'button', class: 'btn btn-block dlg-another dlg-milk-another', hidden: true, on: { click: () => { showPicker(true, { focus: true }); } } }, icon('plus'), h('span', { class: 'btn-label' }, t('milk.anotherChild')));
    const fatherHint = !asFather && husbands().length > 1 ? h('p', { class: 'field-hint dlg-milk-father-hint' }, t('milk.fatherHint')) : null;
    const filter = (p) => p.id !== personId && !rows.some((r) => r.id === p.id) && (motherId ? canBeMilkChild(g(), motherId, p) : !g().isAncestor(p.id, personId));

    function removeRow(r) {
      const i = rows.indexOf(r);
      rows.splice(i, 1);
      r.el.remove();
      refresh();
      // focus stays in the list: the next row's ×, else «طفل آخر رضع منها», else the search
      const next = rows[i] || rows[i - 1];
      if (next) next.el.querySelector('.dlg-milk-row-remove')?.focus();
      else showPicker(true, { focus: true });
    }
    function rowShell(r, body, { at = null, father = null } = {}) {
      const remove = h('button', {
        type: 'button', class: 'btn btn-icon btn-sm btn-ghost dlg-entry-remove dlg-milk-row-remove',
        attrs: { 'aria-label': t('milk.removeRow', { name: r.id ? plainName(g().person(r.id)) : t('milk.newChild') }) },
        on: { click: () => removeRow(r) },
      }, icon('close', { size: 18 }));
      r.issues = issuesBox();
      r.el = h('li', { class: ['dlg-milk-row', r.form ? 'is-new' : ''] }, h('div', { class: 'dlg-milk-row-head' }, body, remove), r.issues.el);
      const hs = husbands();
      if (hs.length) {
        r.father = milkFatherSelect(hs, father ? { value: father } : {});
        r.father.sel.addEventListener('change', () => { r.father.setError(''); updatePreview(); });
        r.el.append(r.father.el);
      }
      if (at !== null && at >= 0 && at < rows.length) { list.insertBefore(r.el, rows[at].el); rows.splice(at, 0, r); } else { list.append(r.el); rows.push(r); }
      return r;
    }
    function addExisting(p, opts = {}) {
      const r = rowShell({ id: p.id }, h('div', { class: 'dlg-milk-row-person' }, avatar(p, { size: 'sm' }),
        h('div', { class: 'dlg-target-text' }, nameLabel(p, { other: false }), h('span', { class: 'small muted' }, [bdi(lineageOf(p)), yearsOf(p) ? ` · ${yearsOf(p)}` : '']))), opts);
      showPicker(false);
      refresh();
      // focus stays on the new row (the picker that had it is gone): its milk father, else its ×
      setTimeout(() => (r.father ? r.father.sel : r.el.querySelector('.dlg-milk-row-remove'))?.focus(), 20);
      return r;
    }
    function addNew(prefill = null, { focus = true } = {}) {
      const form = newPersonForm({ relation: 'child' }, linExclude, prefill);
      const r = rowShell({ form }, h('div', { class: 'dlg-milk-row-form' }, form.el));
      showPicker(false);
      refresh();
      if (focus) setTimeout(() => form.focus(), 30);
      return r;
    }
    function showPicker(on, { focus = false } = {}) {
      pickHost.replaceChildren();
      anotherBtn.hidden = on || !rows.length;
      if (!on) { if (focus) setTimeout(() => anotherBtn.focus(), 20); return; }
      const pk = personPicker({ label: t('milk.searchTree'), near: motherId || personId, filter, onPick: (p) => { issues.clear(); addExisting(p); } });
      pickHost.append(pk, h('p', { class: 'field-hint' }, t('milk.searchHint')),
        h('button', { type: 'button', class: 'btn btn-block dlg-new-person dlg-milk-new', on: { click: () => addNew() } }, icon('plus'), t('milk.newChild')));
      if (focus || rows.length) setTimeout(() => pk.focus(), 20);
    }
    function refresh() { shell.confirmedKey = null; updatePreview(); }
    list.addEventListener('input', () => { clearTimeout(list._t); list._t = setTimeout(updatePreview, 250); });
    if (newChildren.length) newChildren.forEach((c, i) => addNew(c, { focus: i === 0 }));
    else showPicker(true);
    if (rows.length) anotherBtn.hidden = false;

    const el = h('div', { class: 'dlg-step' },
      wife ? wife.el : null,
      h('fieldset', { class: 'dlg-choices dlg-milk-children' }, legend, list, pickHost, anotherBtn),
      fatherHint);

    /** Recorded as her milk child already (by a raw tie: the "Is it one of these?" answer adds nothing then). */
    const recordedHere = (p) => !!motherId && (g().person(p.id)?.ties || []).some((x) => x?.type === 'milk-child-of' && x.person === motherId);

    return {
      el,
      /** → {ops} | {dupes} ("Is it one of these?" for a new child first) | null (problems shown) */
      collect() {
        if (wife && !motherId) { wife.setError(t('dlg.chooseOne')); return null; }
        if (!rows.length) { issues.show('danger', t('milk.childRequired')); return null; }
        const children = [];
        let bad = null;
        for (const r of rows) {
          r.issues.clear();
          let father = asFather ? personId : null;
          if (r.father) {
            if (!r.father.value) { r.father.setError(t('milk.fatherRequired')); bad ||= r.father.sel; continue; }
            father = r.father.value === 'none' ? null : r.father.value;
          }
          if (r.form) {
            const v = r.form.validate({ focus: !bad });
            if (!v.ok) { bad ||= true; continue; }
            children.push({ input: v.value, lineage: v.lineage || null, father, r, v });
          } else children.push({ id: r.id, father });
        }
        if (bad) { if (bad !== true) bad.focus(); return null; }
        // duplicate check, row by row (once each)
        for (const c of children) {
          if (!c.r || c.r.dupChecked) continue;
          const exclude = new Set([personId, ...rows.filter((x) => x.id).map((x) => x.id)]);
          const matches = milkDupes(c.v, {
            near: motherId, exclude, recorded: g().milkChildren(motherId),
            ok: (p) => canBeMilkChild(g(), motherId, p) || recordedHere(p),
          });
          if (!matches.length) { c.r.dupChecked = true; continue; }
          const r = c.r;
          return {
            dupes: {
              matches, input: c.v.value, label: rows.length > 1 ? { n: rows.indexOf(r) + 1, total: rows.length } : null,
              fresh: () => { r.dupChecked = true; },
              /** «نعم، ربطهما»: the row becomes that person (already recorded: the row goes) → false = stop saving */
              link: (cand) => {
                const at = rows.indexOf(r);
                const father = r.father?.value || null;
                rows.splice(at, 1);
                r.el.remove();
                if (recordedHere(cand)) {
                  if (!rows.length) { showPicker(true); refresh(); issues.show('info', t('milk.alreadyRecorded', { names: plainName(cand) })); return false; }
                  refresh();
                  return true;
                }
                addExisting(cand, { at, father });
                return true;
              },
            },
          };
        }
        const res = milkTieOps({
          mother: { id: motherId }, children: children.map(({ r, v, ...c }) => c), note: noteValue(), graph: g(),
          newRef: () => store.newRef(), newUnionRef: () => store.newUnionRef(),
        });
        if (res.errors.length) { issues.show('danger', t('dlg.fixErrors'), [t('pf.lineageGap')]); return null; }
        return res;
      },
      /** [{child (person or {name}), mother, father, siblings}] for the "after saving" line */
      previewRows() {
        if (!motherId) return [];
        const M = g().person(motherId);
        const names = rows.map((r) => (r.id ? g().person(r.id) : { typed: r.form.peek() }));
        return rows.map((r, i) => {
          const fatherId = asFather ? personId : r.father && r.father.value && r.father.value !== 'none' ? r.father.value : null;
          const child = r.id || { lineage: r.form.lineage?.isOpen ? r.form.lineage.value() : null };
          const sibs = milkSiblingsAfter(g(), { mother: motherId, father: fatherId, child });
          const others = names.filter((_, k) => k !== i);
          return { child: names[i], mother: M, siblings: [...others, ...sibs.filter((x) => !others.some((o) => o.id === x.id))] };
        });
      },
      focusRow() { (rows.find((r) => r.form && !r.dupChecked)?.form || rows[0]?.form)?.focus(); },
    };
  }

  // --- child mode: the woman who nursed this person -----------------------------------------------------------
  function motherPart() {
    let chosen = null;
    let form = null;
    let father = null;
    const host = h('div', { class: 'dlg-milk-mother' });
    const fatherHost = h('div', { class: 'dlg-milk-father-wrap' });
    function renderFather() {
      father = null;
      fatherHost.replaceChildren();
      if (!chosen) return;
      const hs = husbandsOf(g(), chosen.id);
      if (!hs.length) return;
      father = radioCards({
        legend: t('milk.father'), value: hs.length === 1 ? hs[0].person.id : '', className: 'dlg-milk-father-choice',
        options: [
          ...hs.map((x) => ({ value: x.person.id, label: plainName(x.person), lead: avatar(x.person, { size: 'sm' }), hint: x.former ? t('milk.former') : '' })),
          { value: 'none', label: t('milk.fatherUnknown') },
        ],
        onChange: () => { shell.confirmedKey = null; updatePreview(); },
      });
      fatherHost.append(father.el);
      if (hs.length > 1) fatherHost.append(h('p', { class: 'field-hint' }, t('milk.fatherHint')));
    }
    function choose(p) { chosen = p; form = null; issues.clear(); render(); }
    function render({ focus = true } = {}) {
      host.replaceChildren();
      if (chosen) {
        host.append(h('div', { class: 'field' }, chosenCard(chosen, () => { chosen = null; render(); })));
      } else if (form) {
        host.append(form.el, h('p', { class: 'field-hint' }, t('milk.newWomanHint')),
          h('button', { type: 'button', class: 'btn btn-sm btn-ghost dlg-milk-back', on: { click: () => { form = null; render(); } } }, icon('search', { size: 16 }), t('milk.backToSearch')));
        if (focus) setTimeout(() => form?.focus(), 30);
      } else {
        const pk = personPicker({
          label: t('milk.searchTree'), near: personId, filter: (p) => canBeMilkMother(g(), personId, p),
          onPick: (p) => choose(p),
        });
        host.append(pk, h('p', { class: 'field-hint' }, t('milk.womanHint')),
          h('button', { type: 'button', class: 'btn btn-block dlg-new-person dlg-milk-new', on: { click: () => { form = newPersonForm({ relation: 'parent', gender: 'f' }, new Set([personId])); render(); } } }, icon('plus'), t('milk.newWoman')));
        if (focus) setTimeout(() => pk.focus(), 20);
      }
      renderFather();
      shell.confirmedKey = null;
      updatePreview();
      if (focus && chosen) setTimeout(() => (father ? father.inputs.find((i) => i.checked) || father.inputs[0] : host.querySelector('button'))?.focus(), 20);
    }
    render({ focus: false });
    const el = h('div', { class: 'dlg-step' },
      h('fieldset', { class: 'dlg-choices dlg-milk-who' }, h('legend', null, t('milk.whoNursed', { name: plainName(P) })), host),
      fatherHost);
    const recordedHere = (p) => (P.ties || []).some((x) => x?.type === 'milk-child-of' && x.person === p.id);
    return {
      el,
      collect() {
        if (!chosen && !form) { issues.show('danger', t('milk.motherRequired')); host.querySelector('input')?.focus(); return null; }
        let mother;
        if (form) {
          const v = form.validate();
          if (!v.ok) return null;
          if (!form.dupChecked) {
            const mp = g().milkParents(personId);
            const matches = milkDupes(v, {
              near: personId, exclude: new Set([personId]), recorded: [...mp.mothers, ...mp.others],
              ok: (p) => canBeMilkMother(g(), personId, p) || recordedHere(p),
            });
            if (matches.length) {
              const f0 = form;
              return {
                dupes: {
                  matches, input: { ...v.value, gender: 'f' }, label: null,
                  fresh: () => { f0.dupChecked = true; },
                  link: (cand) => {
                    if (recordedHere(cand)) { issues.show('info', t('milk.alreadyRecorded', { names: plainName(cand) })); return false; }
                    choose(cand);
                    return false; // her husband (the milk father) is asked about first
                  },
                },
              };
            }
            form.dupChecked = true;
          }
          mother = { input: v.value, lineage: v.lineage || null };
        } else mother = { id: chosen.id };
        let f = null;
        if (father) {
          if (!father.value) { father.setError(t('milk.fatherRequired')); return null; }
          f = father.value === 'none' ? null : father.value;
        }
        const res = milkTieOps({
          mother, children: [{ id: personId, father: f }], note: noteValue(), graph: g(),
          newRef: () => store.newRef(), newUnionRef: () => store.newUnionRef(),
        });
        if (res.errors.length) { issues.show('danger', t('dlg.fixErrors'), [t('pf.lineageGap')]); return null; }
        return res;
      },
      previewRows() {
        if (!chosen) return [];
        const fatherId = father && father.value && father.value !== 'none' ? father.value : null;
        return [{ child: P, mother: chosen, siblings: milkSiblingsAfter(g(), { mother: chosen.id, father: fatherId, child: personId }) }];
      },
      focusRow() { form?.focus(); },
    };
  }

  function noteValue() {
    const v = trim(noteInput.value);
    return v ? { [lang()]: v } : null;
  }

  function updatePreview() {
    const part = parts[current];
    const list = part ? part.previewRows() : [];
    preview.replaceChildren();
    preview.hidden = !list.length;
    if (!list.length) return;
    const nm = (x) => (x?.typed ? (lang() === 'ar' ? x.typed.ar || x.typed.en : x.typed.en || x.typed.ar) || '…' : plainName(x));
    const gk = (x) => (x?.typed ? (x.typed.gender || 'u') : genderKey(x));
    const join = (names, max = 6) => {
      const sep = lang() === 'ar' ? '، ' : ', ';
      if (names.length <= max + 1) return names.join(sep); // never «و1 آخرين»
      const more = names.length - max;
      return names.slice(0, max).join(sep) + (lang() === 'ar' ? ` و${fmtNumber(more)} آخرين` : ` and ${fmtNumber(more)} more`);
    };
    const line = (r) => {
      const k = gk(r.child);
      let text = t(`milk.preview.${k}`, { child: nm(r.child), mother: plainName(r.mother) });
      if (r.siblings.length) text += t(`milk.previewSibs.${k}`, { names: join(r.siblings.map(nm)) });
      return `${text}.`;
    };
    preview.append(icon('info'), h('div', null,
      h('p', { class: 'dlg-milk-preview-lead' }, t('milk.after')),
      h('ul', { class: 'dlg-milk-preview-list' }, list.map((r) => h('li', null, bdi(line(r)))))));
  }

  function renderPart() {
    issues.clear();
    shell.confirmedKey = null;
    if (!current) { partHost.replaceChildren(); updatePreview(); return; }
    if (!parts[current]) parts[current] = current === 'child' ? motherPart() : childrenPart(current === 'father');
    partHost.replaceChildren(parts[current].el, noteField.el, preview);
    updatePreview();
  }

  function save() {
    issues.clear();
    if (!current) { choice?.setError(t('dlg.chooseOne')); return false; }
    const r = parts[current].collect();
    if (!r) return false;
    if (r.dupes) { showDupes(r.dupes); return false; }
    return commit(shell, issues, r.ops, { skipDuplicateIds: shownDupes });
  }

  /** "Is it one of these?" for a new person of this save: yes → that person instead; no → a new record. */
  function showDupes(d) {
    shownDupes = [...new Set([...shownDupes, ...d.matches.map((m) => m.id)])];
    shell.setTitle(t(`dlg.dupTitle.${d.input?.gender === 'f' ? 'f' : 'm'}`));
    const about = d.label ? h('p', { class: 'dlg-dupes-for' }, bdi(t('dlg.dupFor', { name: typedName(d.input), n: fmtNumber(d.label.n), total: fmtNumber(d.label.total) }))) : null;
    shell.setBody(targetCard(P, ''), issues.el, about, duplicatesPanel(d.matches, {
      onLink: (cand) => { const go = d.link(cand); showMain(); if (go) save(); },
      onNew: () => { d.fresh(); showMain(); save(); },
    }));
    shell.setActions([{ label: t('dlg.back'), variant: 'ghost', icon: 'chevronStart', className: 'dlg-back', onClick: () => { showMain(); setTimeout(() => parts[current]?.focusRow(), 30); } }]);
    setTimeout(() => shell.body.querySelector('.dlg-dupe-yes')?.focus(), 30);
  }

  function showMain() {
    shell.setTitle(t('milk.title'));
    shell.setBody(targetCard(P, ''),
      h('p', { class: 'dlg-lead small' }, t('milk.lead')),
      h('p', { class: 'dlg-milk-disclaimer small muted' }, icon('info', { size: 14 }), h('span', null, t('milk.disclaimer'))),
      issues.el,
      recordedList(),
      choice ? choice.el : null,
      partHost);
    shell.confirmedKey = null;
    shell.setActions([
      { label: t('dlg.cancel'), variant: 'ghost', onClick: () => shell.close(false) },
      { label: tw('dlg.saveToDraft'), variant: 'primary', icon: 'check', primary: true, onClick: save },
    ]);
  }

  // --- removal of one recorded bond (destructive: a reason code; the pair together) --------------------------
  function showRemove(row) {
    issues.clear();
    shell.setTitle(t('milk.removeTitle'));
    const reasonId = `dlg-milk-reason-${++dlgSeq}`;
    // the reasons say what happens to a bond, not to a person («الصلة مسجّلة مرتين», not «الشخص مسجّل مرتين»)
    const reason = h('select', { id: reasonId, class: 'select' },
      h('option', { value: '' }, t('dlg.reasonChoose')),
      REASON_CODES.filter((c) => c !== 'wrong-parents').map((c) => h('option', { value: c }, t(`milk.reason.${c}`))));
    const reasonField = field({ label: t('milk.removeReason'), control: reason, id: reasonId });
    reason.addEventListener('change', () => reasonField.setError(''));
    const ops0 = milkRemovalOps(g(), row, 'other');
    const removesFather = row.father && ops0.some((o) => o.person === row.father.id);
    const mother = row.mother || row.father;
    const text = row.mother && removesFather
      ? t('milk.removeTextPair', { child: plainName(row.child), mother: plainName(row.mother), father: plainName(row.father) })
      : t('milk.removeText', { child: plainName(row.child), mother: plainName(mother) });
    shell.setBody(targetCard(P, ''),
      h('p', { class: 'dlg-lead' }, text),
      issues.el,
      reasonField.el,
      h('p', { class: 'small muted' }, tw('milk.removeApproval')));
    shell.setActions([
      {
        label: t('dlg.back'), variant: 'ghost', icon: 'chevronStart', className: 'dlg-back',
        onClick: () => {
          showMain();
          // back where the keeper came from: that bond's «إزالة»
          setTimeout(() => ([...shell.body.querySelectorAll('.dlg-milk-rec-remove')].find((b) => b.dataset.key === rowKey(row)) || shell.body.querySelector('button, input'))?.focus(), 30);
        },
      },
      {
        label: tw('milk.removeSubmit'), variant: 'danger', icon: 'trash', primary: true,
        onClick: () => {
          issues.clear();
          if (!reason.value) { reasonField.setError(t('dlg.reasonRequired')); reason.focus(); return; }
          commit(shell, issues, milkRemovalOps(g(), row, reason.value));
        },
      },
    ]);
    setTimeout(() => reason.focus(), 30);
  }

  renderPart();
  showMain();
  const firstFocus = () => {
    if (choice) return choice.inputs.find((i) => i.checked) || choice.inputs[0];
    if (newChildren.length) return null; // the first new row is focused
    return shell.body.querySelector('.dlg-milk-part input:not([type=hidden])');
  };
  setTimeout(() => firstFocus()?.focus(), 30);
  return shell.promise;
}
