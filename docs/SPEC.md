# Grand Family Tree — Technical Specification (v2)

Single source of truth for every module. If code and spec disagree, the spec wins (or is changed deliberately).
v2 incorporates an independent design review (UX/culture, GitHub automation/security, genealogy data model).

## 0. Goals

A bilingual (Arabic / English) collaborative family-tree portal:

* Hosted free on **GitHub Pages**, readable by everyone, no login to browse (`noindex` — not listed by search engines).
* Relatives **propose** changes: add people (spouses, children, parents, siblings — whole branches at once), correct info,
  "mark as" (deceased, verified, needs-info, duplicate, private…), re-arrange (order of children/spouses, change parents).
  Proposals never change the live data directly.
* **Only approvers** (the owner; `config.approvers`) can approve, on GitHub (label or `/approve` comment). A GitHub Action
  validates, applies to `data/family.json`, commits, and the site updates.
* **Owner mode** (§5.1): the keeper — an approver signed in on a device with a GitHub key — edits the tree DIRECTLY from the
  site, always: every change is committed at once (no proposal, no approval step), and a relative's proposal can be applied
  with "Apply now".
* **Deletion is never casual**: removals are soft (restorable), need a reason code + typed-name confirmation, are blocked when
  they would orphan descendants, are capped per proposal, and need a *separate* approval (`approve-deletion`). Any approval can be
  undone (`/undo`).
* Spouses who married in can add *their own* families → the model is a graph (unions), not a single tree.
* Most relatives will use **WhatsApp**, not GitHub: WhatsApp-to-owner is the primary send path; GitHub is optional. When the owner
  sets up the **e-mail relay** (§5, §6.8), "Send to {owner}" posts the proposal for them and the owner approves by replying to an
  e-mail — nobody copies codes; WhatsApp then becomes one of the other ways.
* Privacy & culture: living people's birth dates default to year-only and are *stored* truncated; names may be withheld
  (shown as kunya or polite relational label); divorce is not displayed by default; no crosses for the deceased.
* Zero build step, zero runtime dependencies: plain HTML + CSS + ES modules. Node ≥ 20 (CI uses 22) for scripts/tests.

## 1. Repository layout

The portal lives in `family-tree/` (movable to its own repo unchanged). The repo root hosts an unrelated app (Spelling Coach) —
never touch files outside `family-tree/` and `.github/`.

```
family-tree/
  index.html  manifest.json  config.json  package.json
  img/                         # icons, og image
  data/
    family.json                # canonical data (§2)
    changelog.json             # applied proposals, newest first (§6.6)
    applied.json               # permanent ledger of applied proposal hashes (§6.6) — never truncated
    photos/                    # optional person photos  <personId>.jpg|webp
  css/  base.css tree.css person.css forms.css pages.css home-tree.css flows.css owner.css
  js/
    core/                      # PURE logic (no DOM/fetch). Browser AND Node ES modules.
      schema.js dates.js names.js graph.js ops.js codec.js describe.js kinship.js messages.js lineage.js milk.js rel-chart.js
    i18n.js dom.js store.js app.js ui.js submit.js owner.js (owner mode: GitHub API, save queue) owner-ui.js
    views/   home.js home-tree.js home-customise.js tree.js person.js search.js wizard.js draft.js me.js relationship.js changes.js about.js admin.js preview.js
    forms/   person-form.js dialogs.js picker.js
  scripts/
    apply-proposal.mjs  check-proposal.mjs  validate-data.mjs  import-initial.mjs  backup.mjs(optional)
    lib/  github.mjs labels.mjs commands.mjs render.mjs hash.mjs repo.mjs
  tests/   *.test.mjs (node:test)   e2e/smoke.mjs (Playwright, local only)   fake-github-api.mjs (owner-mode fake API)
  tools/relay/Code.gs          # e-mail relay (Google Apps Script web app + 5-minute trigger, run by the owner) — §5, §6.8
  docs/    SPEC.md  OWNER-GUIDE.md
.github/
  workflows/family-tree-check.yml     # issues opened/edited/reopened → dry-run + bot comment
  workflows/family-tree-apply.yml     # approvals queue → apply → commit → comment/close; /reject /undo
  workflows/family-tree-ci.yml        # push/PR touching family-tree/** → tests + validate-data
  workflows/family-tree-backup.yml    # weekly data release
  ISSUE_TEMPLATE/family-tree-proposal.yml
  ISSUE_TEMPLATE/config.yml           # blank_issues_enabled: true (keeps Spelling Coach issues working)
```
Live URL (after merge to `main`; Pages "deploy from branch" root): `https://<owner>.github.io/<repo>/family-tree/`.
All site paths are relative. GitHub automation & the issue form only work once merged to the default branch.

## 2. Data model — `data/family.json`

```jsonc
{
  "schema": 1,
  "meta": { "title": {"ar":"…","en":"…"}, "rootPersonId": "p…", "revision": 12, "updatedAt": "ISO", "demo": false },
  "people": { "<pid>": Person },     // keyed by id, insertion order = creation order
  "unions": { "<uid>": Union }
}
```

### 2.1 Person — full in-memory shape (`normalizePerson`)
```jsonc
{
  "id": "pa1b2c3d",
  "name":       {"ar": "أحمد", "en": "Ahmad"},  // GIVEN name only (ism; compounds like "عبد الله", "عماد الدين" are one name)
  "nameStatus": "known",                       // "known" | "unknown" | "withheld"  (see below)
  "surname":    {"ar": "", "en": ""},          // family/tribe name or rest of a married-in spouse's full name, rendered VERBATIM
  "nickname":   {"ar": "", "en": ""},          // kunya/laqab/other name: "أبو خالد", "بيبي"
  "hideKunya":  false,                         // true: no kunya shown beside the name at all (recorded or automatic)
  "gender":     "m",                           // "m" | "f" | ""   (UI requires it for new people; data may be "")
  "birth":  {"date": "1950", "hijri": "", "approx": false, "place": {"ar":"","en":""}},
  "deceased":   false,
  "death":  {"date": "", "hijri": "", "approx": false, "place": {"ar":"","en":""}},
  "occupation": {"ar": "", "en": ""},
  "bio":        {"ar": "", "en": ""},
  "photo":      "",                            // "" | "https://…" | "photos/<pid>.jpg|webp"
  "privacy":    "year",                        // birth-date precision STORED & shown: "full" | "year" | "hidden"
  "tags":       [],                            // "verified", "needs-info"
  "needsInfo":  "",                            // what is missing (free text, ≤300)
  "duplicateOf": "",
  "spouseOrder": [],                           // uids: display order of this person's unions
  "ties": [],                                  // non-biological ties, see below
  "removed":    null,                          // soft-delete record (§2.4) or null
  "history":    []                             // newest last, max 20: {"issue":12|null,"rev":13,"at":"ISO","action":"add-person","from"?:uid,"index"?:n}
}
```
* **Auto English** (`js/core/translit.js`): `name.en`, `surname.en`, `nickname.en` are stored ONLY when someone typed or corrected
  them. When empty, the English spelling is generated from the Arabic (`englishOf(field, kind)`; dictionary of preferred spellings —
  the owner chose **Muhammad** for محمد — plus compound rules and a letter-based fallback). Every English display (cards, lineage,
  describe, search index, issue text) uses `englishOf`, never raw Arabic, when the language is English. Forms auto-fill the English
  field live as Arabic is typed until the user edits it; on save the English value is sent only if it differs from the automatic one.
  The person page marks automatic spellings subtly ("automatic spelling — correct it") so each person can choose their own.
* **Compact stored form** (`compactPerson`): drops `""`, empty bilingual objects, `approx:false`, empty arrays, `null`, `deceased:false`,
  `hideKunya:false`, `nameStatus:"known"`, `privacy:"full"`; empty `birth`/`death` objects. Always keeps `id`. Key order on write = order above.
  `normalizePerson` restores the full shape. Note: compact drops `privacy:"full"`, so a missing `privacy` means `"full"`.
* **nameStatus**: `known` → `name.ar` or `name.en` or `nickname.*` non-empty (kunya-only men allowed).
  `unknown` / `withheld` → `name.ar` and `name.en` MUST be empty (`NAME_SHOULD_BE_EMPTY`) so a withheld name never reaches the repo.
  Display for unknown/withheld: nickname if any (e.g. "أم خالد"), else a polite relational label computed by names.js
  (§4 names). Surname may still be shown.
* **Kunya** (`names.js`): beside a known name the site shows the recorded `nickname`, else an AUTOMATIC kunya «أبو/أم + eldest son
  (else eldest daughter)» (`autoKunya`), low-key. **`hideKunya`** (boolean, default `false`; `normalizePerson` keeps a real boolean only,
  `validateData` type-checks it) hides both: `nickOf()` → `""` and `displayName()` shows no kunya; someone who would be shown BY their
  kunya (kunya-only, or an unknown/withheld name) gets the polite relational label instead; a relative whose kunya is hidden is not named
  by it in others' labels. The recorded nickname stays in the data and search still finds it. The form offers «إخفاء الكنية» /
  "Don't show a kunya" under the kunya field (§7.4); a merge keeps it hidden when either record hides it.
* **Privacy is enforced in storage**: `normalizePerson` truncates `birth.date`/`birth.hijri` to the year when `privacy:"year"` and clears
  them when `"hidden"`. So private detail never reaches the public repo, whatever path the data came from.
  Forms default to `year` for every living person; `full` is the default only for deceased people (or after an explicit warning).
* **Dates**: partial Gregorian `"YYYY" | "YYYY-MM" | "YYYY-MM-DD"` (real calendar dates, year 1–9999) or `""`.
  `hijri` holds the date *as entered* in Hijri (`"YYYY"…`, year 1–1500). When `hijri` is set, `date` is derived from it:
  full → exact Gregorian (Umm al-Qura via Intl); year/month only → Gregorian of day 1 of that Hijri year/month, `approx:true`.
  Setting `date` directly (edit path `birth.date`) clears `hijri`. Display shows the original calendar first.
* `death.date` or `death.hijri` non-empty ⇒ `deceased:true`. Setting `deceased:false` clears `death.*`.
* **ties** (never parentage — excluded from ancestors, cycles, lineage, branches, generations, invariant 6):
  `{"type": "milk-child-of" | "foster-child-of", "person": "<pid>", "note": {"ar":"","en":""}}` stored on the child;
  milk-child-of = nursed by (rada'a, «من الرضاع»); foster-child-of = raised under kafala by. The **milk father** (صاحب اللبن, her
  husband whose marriage produced the milk) is a second `milk-child-of` tie on the same child, to a man who must be the husband (any
  union, any status) of one of the child's milk mothers — chosen explicitly (a woman may have married more than once; marriage dates
  are mostly unknown), never derived. The role follows the target's gender (f = the woman who nursed, m = milk father); the pairing
  is read back from their marriage (`graph.milkFatherOf`). The family's note goes on the mother's tie. No schema change.

### 2.2 Union — a couple and/or a set of children sharing parents
```jsonc
{
  "id": "ux9y8z7w",
  "partners": ["p…", "p…"],          // 0..2 distinct (0 = siblings with unknown parents)
  "children": ["p…", "p…"],          // ORDERED (birth order / as re-arranged)
  "status":   "married",             // "married" | "divorced" | "widowed" | "unknown"
  "marriage": {"date": "", "hijri": "", "approx": false, "place": {"ar":"","en":""}},
  "divorce":  {"date": "", "hijri": "", "approx": false},
  "note":     {"ar": "", "en": ""},  // ≤500, e.g. "remarried in 1980"
  "removed":  null
}
```
Compact drops empty `marriage`/`divorce`/`note`, `status:"unknown"`, empty `children`, `removed:null`.
Remarriage to the same person = the same union (status back to `married`; earlier divorce in `note`).
Widowhood is *derived*: status `married` + a deceased partner → UI shows أرملة/أرمل (widow/widower), kinship says "late husband".
`config.showDivorce` (default `false`): when false, divorced unions display like any marriage and kinship never says "former".

### 2.3 Invariants — `validateData(data, {allowTempIds = false})` → `{ok, errors:[Issue], warnings:[Issue]}`
Errors:
1. `schema === 1`; `people`/`unions` are objects; keys equal ids.
2. ids: people `/^p[a-z0-9]{3,24}$/`, unions `/^u[a-z0-9]{3,24}$/`. With `allowTempIds` (preview mode only) also people `/^new[0-9]+$/`,
   unions `/^newu[0-9]+$/` and `/^tmpu[0-9]+$/`.
3. nameStatus rules (§2.1). 4. Enumerations, dates (incl. hijri), photo format, string limits.
5. Union partners ≤2, distinct, existing; children existing, no duplicates; nobody is partner and child of the same union.
6. A person is a child of **at most one** non-removed union.
7. No cycles (ancestor = partner of birth union, transitively, active unions only).
8. `duplicateOf`, `removed.mergedInto`, `ties[].person` reference existing people ≠ self.
9. At most one active union per 2-partner set, and at most one active single-partner union per person (`DUPLICATE_UNION`).
10. In an active 2-partner union neither partner is an ancestor of the other (`ANCESTOR_LINK`).
11. `privacy` truncation respected (`PRIVATE_DATE_STORED`).
12. Milk ties (`milk-child-of`, rada'a; foster ties are not checked): the woman who nursed and the milk father (her husband) need a
    gender (`MILK_PARENT_GENDER {id, person}`); never the child's own blood mother (`MILK_PARENT_IS_PARENT` — the blood father is
    allowed: his other wife nursed the child, or the parentage was recorded after the nursing; such a tie adds nothing and graph /
    kinship read past it, so the order of the saves never matters); never a blood or milk descendant of the child (`MILK_CYCLE`: the milk mother as milk
    child of her own nursling, a man nursed "by" his own daughter). Run on every result, so merges and gender edits are caught too.
Warnings: stale `spouseOrder`; root missing/removed; death before birth; child born before parent aged 12 / >1y after father's death /
after mother's death (±1y tolerance for Hijri-year-only dates); siblings with the same normalized name; `SAME_GENDER_PARTNERS`;
`PARENT_GENDER_UNKNOWN`; `MARRIAGE_BEFORE_12`; `MARRIAGE_AFTER_DEATH`; `WIDOWED_BUT_LIVING`; `CONCURRENT_HUSBANDS`;
`DIVORCE_DATE_WITHOUT_STATUS`; union with < 2 members; `MILK_FATHER_UNPAIRED` (a male milk parent who is not the husband — any
union, any status — of a female milk parent of the same child); `MILK_MOTHER_YOUNG` (the child born before the woman who nursed was
12); `MILK_AFTER_MOTHER_DEATH` (born after her death).

`Issue` = `{code: "UPPER_SNAKE", params: {...}, op?: number, path?: string}`; `messages.js#formatIssue(issue, lang)` renders every code in `ar` and `en`.

### 2.4 Removal records
`removed = {at, reasonCode, issue, by, mergedInto?, with?, auto?, merge?}` where
`reasonCode ∈ "duplicate" | "entered-by-mistake" | "wrong-parents" | "person-requested" | "other"` — **no free text** (sensitive
family matters stay private; "other" → the UI asks the user to explain to the owner on WhatsApp).
`with: pid` = union auto-removed because that person was removed; `auto: true` = removed because it became empty.

## 3. Proposals

### 3.1 Envelope
```jsonc
{ "kind": "gft-proposal", "v": 1,
  "id": "k3j9x0a2mq",                 // 10 random base36 chars, stable for this proposal
  "createdAt": "ISO", "baseRevision": 12,
  "dependsOn": ["<proposalId>", …],   // earlier proposals (same browser) whose temp refs this one uses
  "submitter": {"name": "", "relation": "", "personId": ""},
  "note": "",                          // ≤2000
  "ops": [Op, …] }                     // 1..150
```
LIMITS: ops ≤150; names ≤100; surname/nickname/place ≤200; other text ≤2000; bio ≤4000; needsInfo ≤300; union note ≤500;
encoded code ≤ 60,000 chars; decoded JSON ≤ 1 MB; destructive ≤3 + merges ≤30 per proposal.

### 3.2 References & resolution
* `PersonRef` = existing person id, or temp ref `/^new[0-9]+$/` declared by an `add-person` (`ref`) earlier in this proposal **or** in a
  proposal listed in `dependsOn`. `UnionRef` = existing union id or `/^newu[0-9]+$/` bound by an op's `unionRef`.
* Temp refs come from a per-browser monotonic counter (never reused, even across drafts), so refs are unique across one person's proposals.
* Re-declaring a ref → `DUPLICATE_REF`; undeclared temp ref → `UNKNOWN_REF` (in final mode refs from `dependsOn` resolve via `opts.refMap`;
  a missing dependency → `DEPENDS_ON_PENDING {proposalId}`); a real-looking id that does not exist → `UNKNOWN_ID`.
* Resolving any ref field (id, of, with, a, b, union, keep, remove, mark `of`, `order[]`, tie person): if the target exists but is removed
  and has `removed.mergedInto` → follow it (transitively, ≤10 hops), warning `MERGED_REDIRECT {from,to}`; removed without mergedInto →
  `TARGET_REMOVED` (except restore ops, which require a removed target).
* Ops that use **or** create a union carry `"unionRef":"newuN"` (the site always sets it), binding the ref to the union actually used.
  Without it, a created union gets preview id `tmpu<n>` (not referenceable).

### 3.3 Operations
`PersonInput` = any of `name, nameStatus, surname, nickname, hideKunya, gender, birth, deceased, death, occupation, bio, photo, privacy, needsInfo`.
Unknown keys → `UNKNOWN_FIELD`.

| op | fields | semantics |
|---|---|---|
| `add-person` | `ref`, `person`, `link`?, `unionRef`?, `index`? | Create person (nameStatus rules apply). Warning `POSSIBLE_DUPLICATE {id}` when an active person has the same normalized given name AND (same target birth union \| same father \| same normalized surname & birth year ±2 \| link is spouse/parent and same nickname or surname). Warning `MINOR_DETAIL` if a person under 18 has photo/bio/occupation/birth place or a full birth date. Warning `NAME_LOOKS_FULL` (name contains بن/بنت/ابن/bin/bint/ibn or > 2 tokens after joining compounds). Warning `GENDER_MISSING`. |
| `edit-person` | `id`, `set` {path:value}, `before`? | Paths: `name.ar name.en nameStatus surname.ar surname.en nickname.ar nickname.en hideKunya gender birth.date birth.hijri birth.approx birth.place.ar birth.place.en deceased death.date death.hijri death.approx death.place.ar death.place.en occupation.ar occupation.en bio.ar bio.en photo privacy`. Result must satisfy nameStatus rules (`NAME_REQUIRED`). `hideKunya` (and `deceased`, `*.approx`) take a boolean (`BAD_TYPE` otherwise); describe reads `{hideKunya}` alone as «إخفاء كنية X» / "Hide the kunya of X" («إظهار كنية X» / "Show the kunya of X"). `before[path]` ≠ current → `STALE_EDIT`: **error in final mode** unless `opts.force`, warning in preview. Changing gender of a parent → warning `GENDER_FLIPS_PARENT`. |
| `mark` | `id`, `mark`, `date`?, `hijri`?, `of`?, `note`? | `deceased` (deceased=true; date/hijri → death) · `living` (deceased=false, death cleared) · `verified`/`unverified` · `needs-info` (tag + needsInfo=note) / `info-complete` · `duplicate` (duplicateOf=`of`, active other person) / `not-duplicate` · `private` (privacy→year with truncation, clears places, occupation, bio, photo, sets nameStatus `withheld` and clears name — for people who ask to be hidden; links kept). |
| `link-spouse` | `a`, `b`, `status`?, `marriage`?, `unionRef`? | New union [a,b]. Errors `SAME_PERSON`, `DUPLICATE_UNION`, `ANCESTOR_LINK`. |
| `move-person` | `id`, `to`: `{union}` \| `{of, with}`, `unionRef`?, `index`? | Change parents (remove from current birth union, add to target resolved as in §3.4). Errors `INVALID_RELATION` (target has id as partner), `CYCLE`, `ANCESTOR_LINK`. If a known parent (an active partner of the old birth union not in the target) is dropped → warning `REPARENT {from, droppedParents, descendants}` and the proposal becomes destructive (needs approve-deletion; does not count toward the cap). History `{action, from, index}`. |
| `edit-union` | `union`, `set`, `before`? | Paths: `status marriage.date marriage.hijri marriage.approx marriage.place.ar marriage.place.en divorce.date divorce.hijri divorce.approx note.ar note.en`. STALE_EDIT as edit-person. |
| `reorder-children` | `union`, `order`, `beforeOrder`? | New order = listed current children in that order + the rest in current order. Unknown ids → warning `ORDER_IGNORED`. `beforeOrder` ≠ current → STALE_EDIT rule. |
| `reorder-spouses` | `id`, `order` [UnionRef] | spouseOrder = listed unions containing id, then the remaining ones in current display order. |
| `add-tie` | `id`, `type`, `person`, `note`? | Add a milk/foster tie (no duplicates `DUPLICATE_TIE`, not self). A milk mother and her husband as milk father are two ops of one save; the milk rules (`MILK_*`, §2.3 invariant 12) are checked on the result. |
| `restore-person` | `id` | `removed=null`; re-activates unions with `removed.with===id`. Errors `RESTORE_CONFLICT {reason}` (would break invariants 6/9/10 or create a cycle); merged person → `MERGED_USE_UNDO`. |
| `restore-union` | `union` | Re-activate a removed union (same conflict checks). |
| **`remove-person`** ⚠ | `id`, `reasonCode`, `redact`? | Soft delete. Errors `IS_ROOT`, `HAS_CHILDREN {children}` (active children in any of their unions), `ALREADY_REMOVED`. Also soft-removes their active childless unions (`removed.with=id`). `redact:true` additionally clears every personal field (nameStatus withheld) — for "remove me" requests. |
| **`unlink-spouse`** ⚠ | `union`, `reasonCode` | Soft-remove a 2-partner union; `HAS_CHILDREN` if it has active children. |
| **`detach-person`** ⚠ | `id`, `reasonCode` | Remove id from its birth union's children (UI label: "linked to the wrong parents"). Union kept (soft-removed with `auto` if emptied). History `{from, index}` so `move-person {union: from}` undoes it. |
| **`remove-tie`** ⚠ | `id`, `type`, `person`, `reasonCode` | Remove a tie. |
| **`merge-person`** ⚠ | `keep`, `remove`, `reasonCode`, `parents`? (`"keep"\|"remove"`) | `remove` is the same human as `keep`. Errors: `SAME_PERSON`, `TARGET_REMOVED`, `MERGE_SPOUSES` (they are partners in one union), `GENDER_CONFLICT`, `ANCESTOR_LINK`, `CYCLE` (checked on result), `CONFLICTING_PARENTS` (different birth unions and no `parents` choice). Unions where `remove` is partner → `keep` replaces it; if that yields two active unions with the same partner set, the later one's children are appended to the earlier, empty marriage/status fields filled, and the later is soft-removed with `mergedInto`. Birth union: `parents` decides; same union → drop remove; only remove has one → keep takes its slot. Empty fields of keep filled from remove; differing non-empty fields → warning `MERGE_FIELD_CONFLICT {path, keep, remove}` (keep wins). Tags/ties merged; `hideKunya` kept when either record has it; others' `duplicateOf===remove` → keep (cleared if self); `rootPersonId===remove` → keep; remove's unions appended to keep.spouseOrder. `remove.removed = {…, mergedInto: keep}`. Undo is via `/undo` (§6.5). |

⚠ destructive. `DESTRUCTIVE_OPS = remove-person, unlink-spouse, detach-person, remove-tie, merge-person`; plus move-person with REPARENT.
Max 3 non-merge destructive (`TOO_MANY_DESTRUCTIVE`) and 30 merges (`TOO_MANY_MERGES`). Destructive ops need existing ids (`TEMP_NOT_ALLOWED`).

**Every path that creates a union or adds a partner** (add-person links, link-spouse, move-person, merge, restores) runs
`SAME_PERSON`, `ANCESTOR_LINK`, `DUPLICATE_UNION` and `CYCLE` checks and reports them with its op index.

### 3.4 Links of `add-person` (and target resolution of `move-person`)
* `{"as":"child","of":P,"with":Q|null}` → active union whose partner set is exactly `{P,Q}` (or `{P}`); found → insert child; else create
  `{partners:[P,(Q)], status: Q ? "married" : "unknown"}`. `{"as":"child","union":U}` → insert into U.
  Insert position: `index` if given, else before the first sibling with a later known birth date, else append.
* `{"as":"spouse","of":P,"status"?,"marriage"?}` → create `[P,new]` (status default `married`; the UI's "former spouse" sends `divorced`).
* `{"as":"parent","of":P,"scope":"union"|"only"}` (default union) → B = birth union of P.
  `union`: B has <2 partners → add new as partner (every child of B gains this parent — describeOp lists them); 2 partners → `PARENTS_FULL`;
  same non-empty gender as B's single partner → `PARENT_GENDER_CONFLICT`; no B → create `{partners:[new], children:[P]}`.
  `only`: move P alone into find-or-create union {B's single partner (if any), new}.
* `{"as":"sibling","of":P,"share":"both"|"father"|"mother","otherParent"?:Q|null}` → `both`: append to P's birth union (create
  `{partners:[], children:[P,new]}` if none); `father`: resolve as `{as:"child", of: father(P), with: otherParent ?? null}`
  (`FATHER_UNKNOWN` if P has no male parent); `mother` likewise (`MOTHER_UNKNOWN`).

### 3.5 Apply — `applyProposal(data, proposal, opts)`
```
opts = { mode: "final"|"preview", now, issue, actor, rev?, allowDestructive (preview: true, final: false),
         force: false, refMap: {ref→id} (final: temp refs of dependsOn proposals), idGen?(prefix) }
→ { ok, data, errors, warnings, idMap, touched:{people,unions}, created:{people,unions}, destructive, reparent:[…], merges:n }
```
* Never mutates input; returns normalized deep copy. **Atomic**: any error → `ok:false`, data unchanged, all errors listed (with `op`).
* `validateProposal` first (shape, types, limits, ref declaration order).
* Preview: created people get id = their ref; unions get their `unionRef` (or `tmpu<n>`). Final: random ids `p`/`u` + 7 base36
  (crypto.getRandomValues), never colliding; `idMap` maps refs → real ids.
* Pruning: only unions **created by this proposal** left with <2 members are deleted. Pre-existing unions that drop below 2 members are
  soft-removed (`auto:true`). Soft-removed people count as members.
* Final: `meta.revision += 1`, `meta.updatedAt = now`, history entries `{issue, rev, at, action}` on touched people (cap 20).
* Destructive (incl. REPARENT) and `!allowDestructive` → `DESTRUCTIVE_NOT_ALLOWED`.
* Post-condition: `validateData(result, {allowTempIds: mode==="preview"}).ok`, else `ok:false` with those errors.
* `applyProposals(data, [proposal…], opts)` helper applies several in sequence (preview overlay of sent proposals).

## 4. Core module APIs (`js/core/*.js`)
Named exports only; no DOM/fetch/Node-only imports (`globalThis.crypto`, `CompressionStream`/`DecompressionStream`, `btoa/atob`,
`TextEncoder`, `Intl` exist in Node ≥20 and browsers).

**schema.js** — constants (`SCHEMA_VERSION, GENDERS, PRIVACY, NAME_STATUSES, UNION_STATUSES, MARKS, TIE_TYPES, REASON_CODES,
DESTRUCTIVE_OPS, PERSON_EDIT_PATHS, UNION_EDIT_PATHS, LIMITS`), id/ref predicates, `emptyPerson emptyUnion normalizePerson
normalizeUnion normalizeData compactPerson compactUnion compactData validateData(data,{allowTempIds}) emptyData serializeData`
(compact, 2-space, trailing newline), `newProposalId()`.

**dates.js** — `toAsciiDigits(s)` (U+0660–0669, U+06F0–06F9 → 0–9) · `parseDate` · `isValidDate` · `isValidHijri` · `compareDates` ·
`yearOf` · `hijriToGregorian(h)` ("YYYY[-MM[-DD]]" Hijri → {date, approx}) by searching Gregorian days with
`Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn')` (no tables) · `gregorianToHijri(date)` · `formatDate(dateObj|string, lang,
{precision:"full"|"year"|"hidden", approx, hijri, calendar:"gregorian"|"hijri"})` → AR `"12 مارس 1950"`, EN `"12 Mar 1950"`, approx
`"حوالي 1950"`/`"c. 1950"`, Hijri-entered `"1370 هـ (حوالي 1950)"` / `"1370 AH (c. 1950–51)"` · `setDigits("latn"|"arab")` ·
`setMonthNames("standard"|"levantine")` (levantine: كانون الثاني…, static table) · `age(birth, end, today)` · `isMinor(person, today)` ·
`yearsLabel(person, lang)` (e.g. "1950–2010", "b. 1990"/"م 1990", "d. 2010"/"ت 2010" — never a cross). Locales are pinned:
`ar-u-ca-gregory-nu-latn|nu-arab`, `en-GB-u-ca-gregory`, Hijri via `-u-ca-islamic-umalqura`.

**translit.js** (exists) — `transliterate(ar, {kind:"given"|"surname"})`, `englishOf(field, kind)`, `isAutoEnglish(field)`,
`autoEnglish(person)`, `normalizeForTranslit`.

**names.js** — `personName(p, lang)` (given name; for `en` uses `englishOf(name)` so Arabic-only names get auto English; for `ar` falls
back to the English text) · `autoKunya(p, lang, graph)` (raw automatic kunya) · `nickOf(p, lang, graph)` (the kunya shown beside a known
name; `""` when `hideKunya`) · `displayName(p, lang, graph?)`: known → name (+ " (nickname or automatic kunya)", none when `hideKunya`);
unknown/withheld → nickname, else a polite relational label using graph: wife "زوجة X"/"Wife of X" (withheld wife: "حرم X"), daughter
"ابنة X" (withheld: "كريمة X"), son "ابن X", unknown gender "أحد أبناء X"/"Child of X", a woman who nursed X "مرضعة X"/"Milk mother
of X", else "غير معروف"/"Unknown"; plus surname
when present · `fullName(p, lang, graph?)` (displayName + surname verbatim, never adds آل/Al-) · `lineageName(graph, id, lang,
{depth:3, style})`: style `"plain"` (default from `config.lineageStyle`) → "محمد حسن سالم عالم" / "Mohammed Hassan Salem Alam";
`"bin"` → "محمد بن حسن بن سالم عالم" / "Mohammed bin Hassan bin Salem Alam" (بنت/bint for women; kunya-only ancestor in genitive
after بن: أبو→أبي). Follows ONLY a male father (gender m); stops at unknown/withheld/absent father; surname = the first non-empty
surname along the whole paternal chain (unbounded) · `initials` · `normalizeArabic` (strip tashkeel/tatweel; أإآٱ→ا; ة→ه; ى→ي; ؤ→و;
ئ→ي; "عبد ال"≡"عبدال"; "ابو "≡"ابو") · `searchKey(s)` · `skeletonKey(s)`: shared consonant skeleton for Arabic, Latin and Arabizi
(Latin: lowercase, strip diacritics, Arabizi 2→'' 3→'' 5→kh 6→t 7→h 9→s, drop al/el tokens or glued prefix on words ≥5, drop vowels
a e i o u y w after the first letter, collapse doubles; Arabic: normalize, strip leading ال on tokens ≥4, transliterate consonants with
a static table, drop ا و ي ى and final ة/ه) so `Mohamed`, `Muhammad`, `محمد` share a key; `abdulrahman`↔`عبد الرحمن`; `alharbi`↔`الحربي`;
`3li`↔`علي` · `looksLikeFullName(s)` · `splitFullName(s)` → {given, father, family} suggestions · `setLineageStyle(style)`.

**graph.js** — `buildGraph(data, {includeRemoved:false})` → immutable `Graph`:
```
person(id) union(id) people() removedPeople() removedUnions() resolve(id) (follows mergedInto)
birthUnion(id) parents(id) father(id) mother(id)        // father/mother by gender only (null if gender "")
unionsOf(id)   // active unions where id is partner: spouseOrder first, then marriage date, then insertion
spouses(id) → [{person, union}]   childrenOfUnion(uid)   children(id) (by birth year when known, else union order then child order)
siblings(id) → {full:[], half:[{person, via:"father"|"mother"}], unspecified:[]}   // full only via one 2-partner union
ties(id) → [{type, person, direction:"to"|"from"}]
milkParents(id) → {mothers, fathers, others}   milkChildren(id)   milkFatherOf(childId, motherId) → the male milk parent married to her
                         (a milk tie to one's own blood parent is left out of all of them: he is the father, not also a milk father)
milkSiblings(id, {via}) → the children (by any spouse) and other nurslings of id's milk parents + the nurslings of id's own parents;
                         {via:true} → [{person, via}] (the milk mother / father or parent who links them; mother first)
ancestors(id) → Map<id,depth>   descendants(id) → Map<id,depth> (blood only: unions where the focal person is partner)
isAncestor(a,b)   branches() → [{person, partner|null, label, count}]   // §4 below   generationDepth(id)
stats() → {people, living, deceased, unions, generations, branches}
search(query, {limit:30}) → [{person, score}]   // exact > normalized > skeleton; ar + en (stored OR auto English) name, nickname, surname, lineage tokens
duplicatesSuspects() → [[a,b,reason]]   recentlyAdded(n) (by history)
```
`branches()`: parentless active people with descendants, none of whose spouses in child-bearing unions has active parents; when both
partners of a union are parentless, the union is listed once, represented by the male partner (or partners[0]) and labelled "X & Y".

**ops.js** — `validateProposal(p)` · `applyProposal` · `applyProposals` · `isDestructive(p)` (static ops only; REPARENT known after apply) ·
`newProposal()` (with fresh id) · `opRefs(op)` → {declares, uses} · `proposalHash(p)` (sha-256 hex of canonical JSON with sorted keys,
excluding `createdAt`; async, `crypto.subtle`) · `skipOps(p, indexes)` → proposal without those ops and every op depending on them.

**codec.js** — `encodeProposal(p)` → `"GFT1:" + base64url(deflate-raw(UTF-8 JSON)) + "." + crc32(payload) in base36`
(`GFT0:` + base64url(JSON) when CompressionStream is missing) · `decodeProposal(text)`: accepts a code anywhere in text (regex
`/GFT[01]:[A-Za-z0-9_-]+(?:\.[0-9a-z]{1,7})?/`, whitespace/backticks inside are stripped first), raw JSON, or a fenced ```json block with
`kind:"gft-proposal"`; ignores codes on quoted lines (`> `) when `{ignoreQuoted:true}`; stops inflating at 1 MB; throws Error with
`.code ∈ NO_PROPOSAL | BAD_CODE | BAD_JSON | TRUNCATED_CODE | TOO_LARGE` · `extractProposal(body, opts)` → `{proposal, code}|null` (async).

**describe.js** — `describeOp(op, ctx, lang)` one-line plain text (no HTML/markdown), e.g. EN `Add “Ahmad” as son of Mohammed Hassan`,
AR `إضافة «أحمد» ابناً لـ محمد حسن`; ctx = `{graph, refNames}` (temp refs named from their add-person op) ·
`describeProposal(p, graph, lang)` → `{title, lines, destructive, counts:{add, edit, mark, arrange, remove}}` · Arabic is natural MSA with
gender agreement (ابناً/ابنةً، زوجاً/زوجةً، والداً/والدةً); never echo removal reasons beyond the reason-code label.

**lineage.js** — the father, grandfather and family name typed together with a new person (the lineage «+», §7.4/§7.7) ·
`lineageOps({ref, lineage: {father, grandfather, family, fatherId?, motherId?}, newRef, newUnionRef})` → `{ok, ops, surname, errors}`: ops to append
right after the person's own add-person op in the same `store.addOps` call — the father as a new man linked `parent` of the person, the
grandfather as a new man `parent` of the father, each with the family name as `surname`; the person gets `surname` too. Gender, birth and
life status are the person's only. `fatherId` (an existing man picked instead of typing) → one `move-person` placing the person under him
— in his marriage to `motherId` when the mother was chosen with him, else with the mother not recorded — nothing created.
`errors: [{code: 'LINEAGE_GAP'}]` for a grandfather without a father · `lineageIsEmpty(lineage)` ·
`surnameTrim(surname, [father, grandfather?])` → `{surname, set, before, count} | null`: a family-name field that STARTS with the new
father's given name (then the grandfather's, right after it) loses those words — married-in people often keep the rest of their full name
there (إلهام «حسن كابلي» + father حسن would show «إلهام حسن حسن كابلي»). Strict comparison after Arabic normalisation («عبد الله» =
«عبدالله», أ = ا), never a loose match or a word elsewhere; one name never empties the surname (it may be the real family name), father +
grandfather may; the Arabic decides and a stored English follows when its words line up · `fatherChain(name, lineage, graph)` → the
`[father, grandfather?]` names (his father typed in his «+» or picked from the tree) · `surnameTrimOp(person, names)` → the edit-person op ·
`namePreview(person, names, surname, lang)` → «إلهام حسن كابلي».
describe.js reads the `move-person` of a person added by the same proposal (no birth union of their own yet) as «تسجيل «X» ابنةً لـ Y» /
"Record “X” as daughter of Y", and a move into a record of brothers and sisters without parents as «تسجيل X أخاً لـ …» (refNames lists
the children of a record a sibling op opens, so it is never named by its temp ref).

**milk.js** — the «الرضاع» dialog's ops and questions, pure: `husbandsOf(graph, woman)` / `wivesOf(graph, man)` → `[{person, union,
former}]` · `canBeMilkChild(graph, motherId, person)` (not herself, her child or her ancestor; descendants — a grandchild — allowed;
not already) · `canBeMilkMother(graph, childId, person)` (a woman, not his mother, not his descendant, not already) ·
`milkTieOps({mother: {id}|{input, lineage?}, children: [{id}|{input, lineage?}, father?], note, graph, newRef, newUnionRef})` →
`{ops, refs, errors}`: a new woman / child is an `add-person` (privacy `year`) followed by her «+» lineage (core/lineage.js
`lineageOps`: the father and grandfather as records of their own, the family name on all three; a father picked from the tree places
her under him) — a nursling from another family keeps his own lineage; then per child `add-tie` to her (with the note) and to the
chosen husband (never to the child's own father — an existing child's recorded father or a new one's «+» father: his other wife
nursed) — one `store.addOps` call; `errors` = `[{child, code: 'LINEAGE_GAP'}]` · `milkRows(graph, id)` → the recorded bonds `[{child,
mother, father}]` · `milkRemovalOps(graph, row, reasonCode)` → `remove-tie` for her and her husband together (him only when no other
woman who nursed the child is his wife too; a tie to her husband who is the child's own father goes with hers) ·
`milkSiblingsAfter(graph, {mother, father, child})` (the dialog's "after saving" line, exactly what graph.milkSiblings lists once saved:
a milk father who is the child's own father counts no one).

**kinship.js** — `findRelationship(graph, aId, bId)` → `{type:"self"|"blood"|"spouse"|"affinal"|"milk"|"tie"|"none", up, down, path, lca,
half, via, side:"paternal"|"maternal"|null, spouseVia?, tie?, milk?, alsoMilk?}` ("what is b to a"; shortest path; cousin marriages →
shortest) · **Milk kinship** (rada'a): a *milk view* of the graph adds the milk parents (the woman who nursed, her husband when he is
recorded as milk father) as parents, so the blood search names the milk family like the blood one — milk parents, grandparents, عمّ/
عمّة (the milk father's side), خال/خالة (hers), milk brothers and sisters (her children by any husband, his by any wife, their other
nurslings), nephews and nieces, the nursling's own children and grandchildren — «أمك / أبوك / جدّتك / عمّك / ابن أخيك من الرضاع»,
"your milk mother / uncle / nephew" (no لأب/لأم, no paternal/maternal, never شقيق). It reaches the milk family and the nursling's
descendants only, never the nursling's own parents, brothers and sisters. A milk path has at least one milk link and up + down ≤
`MILK_MAX_STEPS` (3: no milk cousins or in-laws); it costs up + down + 1; at equal cost blood wins, then milk, then foster, then in-law
(a co-wife who nursed you is «أمك من الرضاع», not «زوجة أبيك»; a kafil who is your sister's husband is «كافلك», not «زوج أختك»);
milk brothers and sisters meet in the woman who nursed. A milk tie to one's own blood parent is not a milk link. In a chain the milk
parent next to you is أب / أم, never the birth words والد / والدة («جدّ أمك من الرضاع», but «جدّ والدك من الرضاع» when the milk link is
your father's); in English "milk" goes on the unit that holds the milk link ("your milk mother's sibling", "your brother's milk child").
`rel.milk = {nursling, parent}`; `rel.alsoMilk` = the milk relation of a blood / in-law winner («ابن عمّك، وأخوك من الرضاع» via
`relationLabelWithMilk`). Foster ties (kafala) never spread: direct only (كافل / مكفول), cost 3. Milk links are `kind:"tie"` steps
with `tieType: "milk-child-of"` (kafala steps: `"foster-child-of"`), so a woman who both nursed and raised a child reads «أم من
الرضاع» in pathSteps, never «كافلة» ·
`relationLabel(rel, graph, lang, {you:true, name})`: EN "your paternal uncle" / "Ahmad's paternal uncle"; AR "عمّك" / "عمّ أحمد".
Vocabulary — EN: father/mother, son/daughter, brother/sister (half-brother via father/mother), grandfather/grandmother (paternal/maternal),
grandson/granddaughter, great-…, uncle/aunt (paternal/maternal), great-uncle, nephew/niece, first cousin, n-th cousin k times removed,
husband/wife (late husband/wife; "former" only when showDivorce), *-in-law, "spouse of your …", "your spouse's …", milk mother/
father/brother/uncle/grandmother/nephew/son, foster parent/child. AR: أب/أم، ابن/ابنة، أخ/أخت شقيق/شقيقة، أخ لأب/لأم، أخ (unspecified)، جد/جدة لأب/لأم، حفيد/حفيدة، عم/عمة/خال/خالة،
ابن/ابنة الأخ/الأخت، ابن/ابنة العم/العمة/الخال/الخالة، composed chains for distant relations ("ابن ابن عمّ والدك"، "عمّ جدّك")، زوج/زوجة،
زوجها الراحل، حمو/حماة، زوجة الأخ، زوج الأخت، "زوج/زوجة <relation>"، "<relation> زوجتك/زوجك"، أم/أب/أخ/عمّ/خال/جدّة/ابن أخ من
الرضاع، كافل/مكفول.
Gender-unknown people use neutral forms ("قريب/Relative" fallback with a path description).

**messages.js** — `formatIssue(issue, lang)`; `ISSUE_CODES`. Every code has ar+en text; unknown → generic text with code.

## 5. Proposal transport (how a proposal reaches the owner)
The site never holds a GitHub credential. `submit.js` precomputes (on every draft/sent change) the code and every target URL, and renders
each link option as a plain `<a href>`; their click handlers do no async work (iOS/in-app browsers block windows/clipboard after awaits).
The relay send (0.) is the one asynchronous action: a `fetch`, which needs no window or clipboard.
Before any send, a mandatory notice: "Everything you send will be public on the internet and stays in GitHub's public history /
كل ما ترسله سيكون مرئياً لأي شخص على الإنترنت ويبقى في سجل GitHub العام" (checkbox acknowledgement, remembered).

0. **Primary when `config.relayUrl` is set (an https URL): "Send to {owner.name} / إرسال إلى {owner.name}"** — the e-mail relay
   (`tools/relay/Code.gs`, a Google Apps Script web app the owner deploys; §6.8). `fetch(relayUrl, {method:"POST", body:
   JSON.stringify(payload), redirect:"follow"})` with NO custom headers (a string body is `text/plain` → no CORS preflight; Apps Script
   answers through a redirect to googleusercontent.com with `Access-Control-Allow-Origin: *`), 45 s timeout. Payload
   `{code, title, submitter, note, lang, summary, proposalId, destructive, website}`: `title` = the issue title below (≤120 chars),
   `submitter` = "name — relation" ≤200, `note` ≤2000, `summary` = describe lines, Arabic list then English list, each numbered from
   "1. " (the relay starts the English block where the numbering restarts), ≤15 per language (14 + "…and n more"), ≤300 chars each;
   `website` = a visually hidden honeypot input (must stay empty). Answer `{ok:true, issue, url}` (also for a repeat: the issue already
   opened) or `{ok:false, error}` (`invalid`, `rate_limited`, `github_error`, `not_configured`, `busy`, `server_error`; network /
   timeout / http_<n> on the site's side). Sending state on the button ("Sending… / جارٍ الإرسال…"). Success → `store.markSent('relay',
   {issue})` and the thank-you panel "Sent ✓ — {owner} will review it; you'll see it in the tree once approved" with the request number
   (no "it was not sent" undo). Failure → an error notice (rate limit → "try again a little later") and the other ways opened, WhatsApp
   first; the draft stays unsent and the button can retry (the relay folds a repeat into the same issue).
1. **"Send to {owner.name} on WhatsApp"** — primary only when no relay is configured (else the first of the other ways).
   `https://wa.me/<owner.whatsapp>?text=…` (digits only). If no number is configured the
   button opens `https://wa.me/?text=…` and the label says "choose {owner.name} in WhatsApp" (never presented as automatic).
   Text: greeting; submitter name & relation; up to 10 describe lines (+ "…and {n} more"); proposal id; blank line;
   "رمز التعديلات — يُرجى عدم تغييره / Change code — do not edit"; the code alone on its own line inside ``` fences. If the text exceeds
   4,000 chars → copy to clipboard (precomputed, synchronous) and show paste instructions instead of opening wa.me.
2. **Other ways** (collapsed): **GitHub issue** (labelled "(computer) — needs a GitHub account and a computer browser": the GitHub
   mobile app opens `github.com/…/issues/new` links with the issue form emptied, keeping only the title; §6.2 answers such issues) →
   `https://github.com/<o>/<r>/issues/new?template=family-tree-proposal.yml&title=…&code=…&submitter=…&note=…` measured on the fully
   encoded URL ≤ 7,500 chars (drop note, then submitter, then shorten title to 60; then clipboard fallback); **Email** (if `owner.email`);
   **Copy code**.
3. After sending, the draft moves to the **sent queue** (§7.3). With the relay configured, each sent proposal not sent through it offers
   "Send to {owner}" (relay) besides "Send again" (WhatsApp) — the way out when a GitHub request arrived empty; success records
   `via:"relay"` and the request number (`store.updateSent`).
Issue title: `🌳 <describe title>` (prefix `⚠️ ` when destructive), ≤ 120 chars. The relay's owner side (e-mails, replies → commands)
is §6.8.

### 5.1 Owner mode — the keeper edits directly (`js/owner.js` logic, no DOM; `js/owner-ui.js` interface)
The one exception to "the site never holds a GitHub credential": the keeper's own key, on the keeper's own devices.
* **Sign-in** (`#/admin`, top card «وضع المشرف» / "Owner mode", with click-by-click key instructions): a fine-grained PAT (only this
  repository; Contents: Read and write; Issues: Read and write — the same key can serve the relay, §6.8). `verifyToken`:
  `GET /user` → login must be in `config.approvers` (case-insensitive); `GET /repos/{o}/{r}` → access, and `permissions.push`
  (or maintain/admin) when GitHub reports it; `POST /repos/{o}/{r}/git/blobs` (an unreferenced blob: invisible) proves the key
  may write contents. Refusals: `empty, format, invalid (401), notApprover, noAccess, noPush, rateLimit, network, http`, each
  with a bilingual hint. Stored in `localStorage gft.owner.v1 {v, token, login, at}` on this device only (re-checked against
  approvers on load); "Sign out" removes it. The token goes ONLY to `https://api.github.com`, in `Authorization: Bearer` (never in
  a URL), with `cache: "no-store"`; errors carry kind/status/GitHub's short message only — never the token. Header pill «المشرف»
  / "Owner" → "Saving…" / "Saved ✓" (6 s) / "Not saved" (phones: icon only); it replaces the pending pill and badges.
* **Direct edits** (`store.direct`, set by owner.js): while signed in, `store.addOps(ops)` swaps temp refs already saved
  (`store.aliases`); ops that use temp refs declared by the draft or a sent proposal cannot go to the tree alone → the normal
  draft path. Otherwise: trial-apply (preview) on data + `store.saving` → `{ok:false, errors, warnings}` (op indexes offset by the
  draft length, as for the draft) or `{ok:true, saving:true, warnings, idMap}`; the item `{id, at, proposal}` joins
  `store.saving` (persisted `gft.saving.v1`; overlaid first in `store.working`, without pending badges) and is queued. Every
  dialog, the wizard and the owner tools show the same toast (`ui.js notifyAdded`): «تم الحفظ — يظهر في الموقع خلال دقيقة» /
  "Saved — live on the site in about a minute" (else "added to your proposal"). Destructive dialogs keep their confirmations
  (reason, typed name) and then save directly — the keeper is the approver.
* **Save queue** (one save at a time; direct edits not yet started share one commit; "Save all", "Apply now" and the startup
  refresh are separate jobs): `GET git/ref/heads/<branch>` → head; `GET contents/<portalPath>data/{family,changelog,applied}.json
  ?ref=<head>` (base64 → UTF-8; the blob API when a file is over 1 MB) → `planSave`: each item in final mode (`actor` = login,
  `issue` = request number or null, `allowDestructive: true`, refMap/appliedDeps from applied.json for `dependsOn`; the keeper's
  own refs also from aliases and earlier items of the save) → family.json (serializeData) + one changelog entry per item (bot
  shape §6.6, `action: "owner-edit"`, `approvedBy` = login, `issue: null`, `idMap`, bilingual describe) [+ applied.json for
  "apply" items], committed in ONE commit with the Git Data API: blobs → tree (`base_tree`) → commit (parent = head) →
  `PATCH git/refs/heads/<branch> {force:false}`. Message (no proposal text): `family-tree: owner edit (rev N, K changes)` +
  `Gft-Owner-Edit: <proposalId>` per item (+ `Gft-Apply: #n <hash> rev N` for a request). 409/422 on the ref update → wait
  1/2/4 s, re-read, re-apply on the fresh data (≤ 4 tries). Idempotent: an edit whose proposal id the changelog already lists
  as `owner-edit` (or an apply whose hash applied.json holds) counts as saved — an interrupted save resumes after a reload.
* **After a save**: `store.finishSave` → `setData(newData, {ledgers: {changelog, applied}})` at once (before Pages rebuilds);
  temp refs → `store.aliases` (`gft.aliases.v1`, ≤ 400; `#/p/newN`, the tree, the wizard and "me" follow them); queued edits
  and the draft get the real ids. A signed-in device reads the repository on load and adopts a newer revision; `refreshData()`
  only ever adopts a newer revision.
* **Failures never lose ops**: refused on the latest data → those items join the draft + a toast with the problems
  (formatIssue); network / rate limit / conflicts exhausted / http → every unsaved direct edit joins the draft + toast "Try
  again" (= Save all); 401 → signed out on this device + a dialog (changes kept in "My proposal"; add a new key in Owner tools);
  403 → a dialog (key without Contents write, or a protected branch; "Sign out").
* **«حفظ الكل في الشجرة» / "Save all to the tree"** (`#/draft`, replaces the send card in owner mode; the draft bar reads "n
  changes not saved in the tree yet"): the whole draft as one item; a draft with `source` (correcting a relative's proposal)
  is an "apply" item for `source.issue` (request closed as below). Saved ops leave the draft.
* **«تطبيق مباشرة» / "Apply now"** (owner mode, every proposal preview: `#/preview?code=`, `#/preview/<n>`, admin paste; a
  destructive proposal asks first): changelog `action: "apply"` (submitter kept) + `applied.json {hash: {issue: n|null,
  proposalId, commit: "", idMap, at, rev}}`, so the bot treats the same proposal arriving later as already applied; with a request
  number: a bilingual note (no "/"), label `applied`, close (best effort). Hash already applied → "already in the tree"; an id
  already used under another hash → refused. A relative's temp refs never become aliases (other devices' counters).
* **Home-page settings** (keeper only; `config.json` `"home"`, §6.1): in owner mode the title of the home trees section carries ONE
  low-key button «تخصيص الصفحة الرئيسية» / "Customise the home page" (dashed, sliders icon; with «المخفيّ: n» / "hidden: n" when
  the keeper hid something). It opens the **customise panel** (`js/views/home-customise.js`; a sheet on phones, a dialog on wider
  screens): every family the home page knows in the current order — «أشجار العائلات» (drawn trees) then «عائلات أخرى» (named under
  the trees) — each row with the family name, a show / hide switch (`role=switch`, `aria-checked`, named by the row) and reorder
  controls inside its group: a drag handle (pointer events, so mouse, finger and pen alike; `touch-action: none`; the panel scrolls
  near its edges; the arrow keys on the handle move it too) and ▲ ▼ buttons («نقل … إلى الأعلى/الأسفل»; a live region says the new
  position); «الترتيب الأصلي» / "Original order" when the order is not the natural one; then «سطور «يلتقي»» with a switch per line
  (a line naming a hidden family says «مخفيّ مع آل …» / "Hidden with …", and switching it on keeps it: `shownBridges`). Every control is
  ≥ 40px; it works at 360px without sideways scrolling. Nothing is saved while the keeper works: the panel edits a copy of `"home"` with
  the same functions as the page (`patchHome`, `bridgeToggle`, `homeView`), so it always says what the page will show. «حفظ» / "Save"
  sends `homeDiff(before, after)` — the lists as added / removed entries (a change made meanwhile on another device survives) and
  `setOrder` (the whole order; `home-tree.js homeOrderFor(fams, ids, prev)`: [] when each group is in its natural order, else every
  saved family's head id in the panel's order; the special entries of the saved order keep their place — after as many families as
  stood before them — on every move and on «الترتيب الأصلي») — as ONE patch. A «يلتقي» line switched on while its family was off
  leaves no idle `shownBridges` entry once the family is on again (`idleKeeps`: dropped at once for entries added in the session, and
  at «حفظ» for those of a family switched back on), so a session that changes nothing on the page makes no commit and a later hide of
  that family hides the line with it; «إلغاء» / "Cancel", Esc and × discard (the backdrop closes it only for a tap that starts and
  ends there, never for a drag released outside). Signed out meanwhile (another tab: the `storage` event): «حفظ» keeps the panel open
  with the changes and a notice «سُجِّل الخروج من وضع المشرف على هذا الجهاز…» (`role=alert`), cleared when owner mode comes back (event
  `owner`); a save cut off by «تسجيل الخروج» on this device (`signedOut`) → toast «لم يُحفظ: سُجِّل الخروج…». After a save the page re-renders at once at the same scroll position (`app.js`
  keeps it for a re-render of the same route) and the focus returns to the customise button. `#/admin` has a «الصفحة الرئيسية» card
  that opens the same panel (§7.8). There are no other hide buttons on the page. People not saved yet (temporary ids) have their
  controls disabled («لم يُحفظ في الشجرة بعد»: an id that is not `p…` would hide nothing). `owner.saveHome(patch)` (`patch` =
  `{hideTrees|showTrees|hideBridges|showBridges|keepBridges|unkeepBridges: [...], setOrder?: [...]}`; keep/unkeep add to / remove from
  `shownBridges`; `setOrder` replaces `order`, `[]` removes it) changes `store.config.home` at once (`store.setHome` → event `config`,
  the page re-renders), then queues ONE save job: `GET git/ref` → `GET contents/<portalPath>config.json?ref=<head>` → `planHomeConfig`
  applies the patch to the LATEST `"home"` only (other keys and their order untouched; empty lists and an empty `"home"` dropped;
  malformed ids never written) → a commit changing only `config.json`, message `family-tree: owner home settings` (no personal text);
  nothing to change → no commit; 409/422 → re-read and re-patch (≤ 4 tries). Toast «تم الحفظ — يصل التغيير إلى الجميع خلال دقيقة» / "Saved —
  the change reaches everyone in about a minute". Failures drop the patch again (the page goes back): 401 → signed out + the dialog; 403 → the
  "GitHub refused to save" dialog (both say «لم تتغيّر الصفحة الرئيسية» / "The home page was not changed" when only a home setting
  failed — nothing joined «مقترحي»); network / rate limit / http → «لم يُحفظ: …» toast; one toast at a time. A reload before GitHub
  Pages republishes keeps the new settings: the device that saved keeps them (`gft.owner.home.v1`, `{home, at}`, used for 10 minutes,
  forgotten on sign-out) and shows them before the first render (`owner.load`), and a signed-in device re-reads `config.json` from the
  repository on load (`refresh`: the home-page settings first, then the data). Visitors never see these controls.
* **Bot side**: `commitTrailers` maps `Gft-Owner-Edit: <id>` → `owner:<id>`, so `backfillCommits` fills the `commit` of owner
  entries; an applied.json entry without issue → "already applied directly by the keeper" (check comment, queue).

## 6. GitHub automation

### 6.1 `config.json`
```jsonc
{ "repo": {"owner":"gtsgate","name":"family-tree","branch":"main"}, "portalPath":"",
  "siteUrl":"https://gtsgate.github.io/family-tree/",
  "relayUrl":"",                       // e-mail relay Web app URL (https://script.google.com/macros/s/…/exec); "" = no relay
  "approvers":["gtsgate"],
  "owner": {"personId":"", "name":{"ar":"…","en":"…"}, "welcome":{"ar":"","en":""}, "whatsapp":"", "email":""},
  "defaultLanguage":"ar", "arabicDigits":false, "arabicMonthNames":"standard", "primaryCalendar":"gregorian",
  "lineageStyle":"plain", "showDivorce":false, "treeDefaultDepth":3,
  "privacyDefaults": {"femaleNameStatus":"known", "photos":"all"},
  "specialTrees": [{"id":"ahl-al-bayt", "root":"<personId>", "title":{"ar":"شجرة السادة آل البيت","en":"The Ahl al-Bayt tree"},
                    "short":{"ar":"آل البيت","en":"Ahl al-Bayt"}, "imams":["<personId>", …], "through":["<personId>", …]}],  // optional
  "home": {"hiddenTrees": ["<head personId>" | "<special tree id>"], "hiddenBridges": ["<husbandId>|<wifeId>"],
           "shownBridges": ["<husbandId>|<wifeId>"],
           "order": ["<head personId>" | "tree:<special tree id>"]} }   // optional; absent = nothing hidden, natural order
```
`specialTrees` (js/core/special-trees.js; drawn on the home page by the same engine as the family trees, §7.2): `through` = the
daughters the line passes through (the family trees follow sons): on the trunk each is drawn with her husband — the father of the next man
of the line — as one couple box, both in the men's colours, whatever the options. `imams` in order — the n-th id is Imam n, the number
disc on his name, so adding the next id is all it takes (the header counts the line's men and women, as on every tree — no count of
the Imams); an id missing from the data is left out and the others keep their numbers. Every man of the line is drawn (no grouping). Unknown ids are left out; `validate-data`
warns about them, about a `through` id that is not a woman descending from the root, and about an Imam not on the tree.
`home` is written by owner mode (§5.1). A tree is hidden when `hiddenTrees` holds its founder (head) or a man of its trunk (so adding an
older ancestor later keeps it hidden). A caption is hidden by `"<husbandId>|<wifeId>"` or the same couple the other way round (a hand
edit); «إظهار» removes either. A special tree is hidden by its own id (`"ahl-al-bayt"`, or `"tree:ahl-al-bayt"`), never by its root's. A caption naming a hidden family is hidden with it unless `shownBridges` names it (either spelling;
`hiddenBridges` wins over it). `order` is the order of the families on the home page (the drawn trees, the phone family switch —
whose first family is the one shown; a family a device picked on the switch, `gft.hometree.family` with `gft.hometree.familyOrder` =
the order of the drawn trees it was picked under, is shown again only until the keeper re-arranges the trees: `rememberedFamily` — and
the names of «عائلات أخرى»): the families it names come first, in that order
(by founder, or a man of the trunk, like `hiddenTrees`), then the others in their natural order (`graph.branches()`); unknown or
stale ids are ignored. An entry may also be a special home-page item `"<kind>:<name>"`: `"tree:<id>"` places a special tree (so
does its root's id, as saved before it was drawn; unlisted, it comes first). The panel lists the special trees in the data like the
families and writes `"tree:<id>"`; an item it does not list keeps its place — after as many families as stood before it — on every save (`homeOrderFor`; a natural order then names only the first families needed to place them). `validate-data` warns on entries naming unknown/removed people,
non-founders, non-couples or wrong shapes (they hide or order nothing).
Label names are constants in `scripts/lib/labels.mjs` (not config): `family-tree, approve, approve-deletion, needs-changes, applied,
deletion-request, duplicate, undone`.

### 6.2 Check (`family-tree-check.yml`): `issues: [opened, edited, reopened]` + `workflow_dispatch {issue}`
* permissions `contents: read, issues: write`; checkout `persist-credentials: false`; Node 22; actions pinned.
* Re-fetch the issue via REST (never trust event payload state). Skip closed / `applied` issues and issues without a proposal
  (no comment, no labels) — except issues titled like the site's requests (`🌳 …`, or `⚠️ 🌳 …`): opened from the GitHub mobile app,
  they arrive with the title only. Those get ONE friendly bilingual check comment (marker `hash=none … why=missing-code`: the code did
  not arrive, probably the GitHub app, which drops the form — please send it again with the site's Send button, from "My proposal")
  and the label `needs-changes`; re-runs write nothing; if a code is added later, the same comment becomes the normal check and that
  `needs-changes` is removed. The workflow's job-level `if:` therefore also passes `startsWith(github.event.issue.title, '🌳')` /
  `contains(github.event.issue.title, '🌳')`. Ensure labels exist. Add `family-tree` (+ `deletion-request` when destructive).
* proposalHash; fingerprint `fp` = first 16 hex chars (`fingerprintOf` in ops.js; 64 bits — a 6-char/24-bit fp could be ground in
  seconds). If the hash is in `applied.json` or equals another open issue → say
  "identical to #N". Dry-run `applyProposal(mode:"final", allowDestructive:true)` with `refMap` from applied.json for `dependsOn`.
  Refs of `dependsOn` proposals already applied are shown as the real people they resolve to (describe runs on the proposal with those
  refs replaced by their ids). A proposal whose `id` is already used in `applied.json` (not undone) under a DIFFERENT hash is refused
  (❌ "this proposal's id was already used by a different proposal, applied in #N", bilingual): ids are public, and the first applied
  entry of an id is the one `dependsOn` resolves to.
* Outsider-controlled text is parsed in linear time: bodies are cut at 65,536 chars (GitHub's limit), issue-form fields are read line
  by line (sections start at lines beginning with `### `).
* ONE bot comment (found by marker `<!-- gft-bot:check … -->` AND author `github-actions[bot]`), updated in place, containing: status
  ✅/❌, bilingual errors & warnings, submitter, numbered change lines (1-based op index) in English and Arabic, preview link
  `<siteUrl>#/preview?code=<code>` (fallback `#/preview/<n>` when code > 30,000 chars), and owner instructions with the exact commands
  in code blocks: `/approve <fp>` (or `/approve-deletion <fp>`), `/approve <fp> skip 3,5`, `/reject`, close to ignore.
  Marker stores `hash=<full> rev=<revision> edits=<n>`; `edits` increments on every `edited` event where the hash changed.
* Untrusted text: never interpolate `${{ github.event.* }}` outsider-controlled values (issue title/body, comment body, label name) in
  `run:`; scripts read `$GITHUB_EVENT_PATH` / REST. Rendered comments escape markdown/HTML, insert U+2060 after `@` and `#`, are cut at
  60,000 chars ("…and N more — see preview").

### 6.3 Apply (`family-tree-apply.yml`)
Triggers: `issues: [labeled, opened]`, `issue_comment: [created]`, `schedule: "23 */6 * * *"`, `workflow_dispatch {issue?, dry_run?}`.
Job-level `if:` only passes for: labeled with `approve`/`approve-deletion`; opened with one of those labels; comments on issues (not PRs:
`github.event.issue.pull_request == null`) whose body contains `/` anywhere (`contains`, not `startsWith`: a quote-reply puts `> …` before
the command; the script reads the first non-quoted line and decides); schedule; dispatch. `concurrency: {group: family-tree-data,
cancel-in-progress: false}` is on the **job**. permissions `contents: write, issues: write, pages: write`.
* **Commands** (first non-empty line, case-insensitive, trailing punctuation stripped; quoted lines ignored; the line is cut at 200 chars
  and bodies at 65,536 before any parsing, which is linear): `/approve [fp] [skip 3,5] [force]`, `/approve-deletion [fp] …`, `/reject`,
  `/undo`; Arabic aliases `/موافق`, `/موافق-حذف`, `/رفض`, `/تراجع`. A hex word of 6–64 chars is read as the fp; one shorter than 16 is
  refused as too short (reply with the 16-char command).
  Comment author must be in `config.approvers` (case-insensitive; `author_association` is not trusted) — else a polite reply.
  An approve comment adds the matching label via API (recording fp/skip/force AND the FULL hash of the version checked at that moment in
  a hidden bot note `<!-- gft-bot:approval … hash=<64 hex> -->`), then the queue runs.
  A comment may contain a corrected proposal code (owner correction): it replaces the issue's proposal; it is dry-run and the result posted.
* **Replies & the sweep**: every bot reply to a command carries `for=<comment id>` in its marker (queue results carry `for=-`). A command
  counts as answered only when a bot comment names its id (legacy replies without any `for` answer every command before them). Every run
  first answers, per issue, the NEWEST approver command if it is unanswered (a newer run cancelled its run, or it failed): approve /
  approve-deletion / correct / reject on open proposals, and `/undo` on closed `applied` proposals updated in the last 3 days. Only
  approvers' comments are parsed (authorization first), so outsiders can neither hide a command nor slow the sweep down.
* **Queue**: every run lists open issues labelled `family-tree` + (`approve` | `approve-deletion`) without `applied`, oldest first, and for
  each re-fetches the issue and verifies via the issue events API that the actor of the most recent approve label was an approver (or the
  bot acting on an approver's comment). A cancelled/failed run therefore loses nothing; the schedule picks up stragglers.
* **Integrity**: recompute the hash from the current body (or correction). A label/bare `/approve` is accepted only if the body was never
  edited after the first check (`edits==0`) or the issue author is the approver; otherwise `/approve <fp>` with the current fp is required
  (reply with the exact command, remove label). A typed fp must be ≥ 16 hex chars and a prefix of the current hash. An approval given by
  comment is bound to the full hash in its bot note: if the current hash differs (whatever the fp says), reply asking to approve the
  current version (with its fp) and remove the label. If the hash is in `applied.json` → comment "already applied in #N", labels
  `applied` + `duplicate` (only `applied` when N is the issue itself), close.
* Destructive (incl. REPARENT) without `approve-deletion` → comment with the exact `/approve-deletion <fp>`; remove `approve`; skip.
* Apply all queued proposals in order into ONE commit: `applyProposal(mode:"final", allowDestructive, force, refMap, issue, actor, now)`.
  Failure → bilingual errors comment, label `needs-changes`, remove approve label (others in the batch still apply).
  `DEPENDS_ON_PENDING` → "approve #N first". Building the batch (also after every fetch + reset of the push loop) re-reads `applied.json`
  and skips every item whose hash is already there (e.g. our own push that landed although it was reported as failed → reported as
  applied with that commit) or that an earlier item of the same batch applies (→ "already applied in #N", `applied` + `duplicate`,
  close; "retry" instead if that batch was not pushed). An item whose proposal id an applied (or earlier-in-batch) proposal uses under
  another hash is refused (as in §6.2).
* Write `family.json` (serializeData), prepend changelog entries, add `applied.json` entries `{hash: {issue, proposalId, commit,
  idMap, at}}`; commit message built in Node via `git commit -F` from issue numbers, counts and (validated) proposal ids ONLY — never
  proposal text (a name "Closes #1" would close issue #1): title `family-tree: apply #12, #13` (≤72 chars), one line per issue
  `#12 (rev 6): proposal <id>, 3 changes[, 1 skipped]`, trailers `Gft-Apply: #12 <hash> rev 6`; the bilingual descriptions stay in the
  comments and the changelog. Checkout: the default branch BY NAME (its current tip; for schedule runs the name comes from
  `GET /repos/{repo}`), never `github.sha`; push loop ≤5 attempts with backoff; on non-fast-forward: `git fetch && git reset --hard
  origin/main`, reload, re-apply the batch, commit, push. Never rebase/merge JSON. After 5 failures: comment "will retry automatically",
  leave labels.
* Pages: poll `GET /pages/builds/latest` ≤90 s; `POST /pages/builds` only if it is not building the pushed SHA (continue-on-error).
* Success comment: ✅ commit link; links `<siteUrl>#/p/<id>?rev=<N>` for created/changed people; warnings (bilingual); a "tell them on
  WhatsApp" link (`https://wa.me/?text=` bilingual "your update is now on the family tree … it may take a few minutes to appear");
  then label `applied`, close (completed). Afterwards re-run the check on other open family-tree issues (≤30) so their comments are current.
* `/reject` → fixed polite bilingual thank-you/decline text (never echoes a reason), close as not planned.

### 6.4 CI (`family-tree-ci.yml`): push/PR touching `family-tree/**` → `node --test` in `family-tree/`, `node scripts/validate-data.mjs`.
### 6.5 Undo: `/undo` (approver, on a closed `applied` issue). Using the changelog entry's `commit`: load family.json at `<commit>^` and
`<commit>`; for each person/union that commit changed: if current == `<commit>` version → restore `<commit>^` version (delete if it did
not exist); if any changed since → refuse, listing them. Commit `family-tree: undo #N`, changelog entry `{action:"undo", issue:N}`, label
`undone`, revision +1. (Batch commits: restore only records listed for that issue in the changelog entry's `touched`; a record that ANY
other proposal of the same commit also touched — earlier or later in the batch — blocks the undo, since `<commit>^` predates the whole
batch: refuse, listing those records and naming the other issues.) A push that fails 5 times → "will retry automatically": that reply
does not name the `/undo`, so the sweep (§6.3) retries it.
### 6.6 Ledgers
`changelog.json`: `{"entries":[{"issue","proposalId","hash","commit","rev","at","title","summary":{"en":[],"ar":[]},"submitter",
"approvedBy","people":[ids],"touched":{"people":[],"unions":[]},"destructive","action":"apply"|"undo"|"owner-edit"}]}` newest first,
max 500. Owner-mode entries (§5.1): `issue` may be null; `owner-edit` entries also hold the edit's `idMap`.
`applied.json`: `{"<hash>": {"issue","proposalId","commit","idMap","at"}}`, never truncated (`issue: null` = applied directly by
the keeper with "Apply now"). Per `proposalId`, the FIRST applied
(not undone) entry is the one `dependsOn` resolves to; a different proposal re-using that id is refused by check and apply.
### 6.7 Backup (`family-tree-backup.yml`): weekly (`41 2 * * 5`) + dispatch: release `data-YYYY-MM-DD` with family.json, changelog.json,
applied.json attached; keep the latest 12 data releases.

### 6.8 E-mail relay (`tools/relay/Code.gs`, Google Apps Script V8, one file, no libraries)
Owner-run glue between the site, Gmail and the workflows above; it never decides anything itself. Script Properties: `GITHUB_TOKEN`
(the owner's fine-grained PAT: only this repository, Issues read & write — the owner-mode key of §5.1, which adds Contents, serves too), `REPO`, `SITE_URL`, `OWNER_EMAIL` (optional; default the
account running the script). `setup()` validates them, tests GitHub (`GET /repos/{REPO}`), installs ONE 5-minute `checkReplies`
trigger and sends a test e-mail; `stopRelay()` removes the trigger; `doGet` → `{ok:true}` health.
* **doPost** (web app, Execute as: Me, Anyone): strict validation (code `/^GFT[01]:[A-Za-z0-9_-]+(\.[0-9a-z]{1,7})?$/` after removing
  whitespace, ≤60,000, CRC checked; title ≤120, submitter ≤200, note ≤2000, summary ≤30 lines ≤300 — lengths in characters;
  proposalId `/^[a-z0-9]{4,32}$/`; lang ar|en; destructive boolean; honeypot empty). A repeat within 24 h (same proposal id or same
  code) returns the issue already opened. Global rate limit counted on issues opened: ≤10 per hour, ≤40 per day. Creates the issue
  (`POST /repos/{REPO}/issues`, `Authorization: Bearer`, `Accept: application/vnd.github+json`, `X-GitHub-Api-Version: 2022-11-28`)
  with the issue-form body layout (`### <code label>` + ```` ```text ```` fence, `### <name label>`, `### <note label>`, `_No response_`
  when empty; name and note Markdown-escaped like render.mjs#esc) and label `family-tree`, so §6.2 parses it like a form issue. Then
  one plain-text e-mail to the owner (subject `🌳 [GFT #<n>] <title>`; Arabic then English: submitter, the site's change lines marked
  as described by the sender's browser, a ⚠️ paragraph and «موافق حذف» instructions when the payload says destructive, note, preview
  link `<siteUrl>#/preview/<n>`, issue link, reply instructions; untrusted text cleaned of control/bidi characters, links defused;
  last line `gft-relay:<n>`), and remembers `{n, thread, relay message ids, status: pending}`.
* **checkReplies** (every 5 min; ≤20 requests and ≤4 min per run): in each open request's own Gmail thread, new messages that are not
  the relay's (known ids, or an unquoted `gft-relay:` line), not drafts, from `OWNER_EMAIL` only, without failed DMARC/SPF/DKIM, and —
  when `OWNER_EMAIL` is the script's account — found in its Sent mail (`in:sent rfc822msgid:`; a forged From cannot be there; retried
  for 6 runs while Gmail indexes). The first non-empty, non-quoted line before any "On … wrote:" header/signature is read: digits
  unified, Arabic letters normalised; approve words (موافق، موافقة، أوافق، نعم، اعتماد، لا مانع، approve, yes, ok …), + حذف/deletion →
  approve-deletion, رفض/reject/no/لا → reject, تخطي/skip + numbers (ranges, «و»), فرض/force; a pasted bot command is accepted (its
  fingerprint ignored). Unclear lines (contradictions, negated approval, stray numbers) → the instructions again (≤5 times). The fp and
  the needed command come from the bot's check comment (author `github-actions[bot]`, marker `gft-bot:check … fp=`; `/approve-deletion`
  code block or label `deletion-request` → deletion needed); no check comment yet → retry on the next run. Plain approve (without skip)
  when deletion is needed → an explanation in the thread asking for «موافق حذف», nothing posted. Otherwise it posts
  `/approve <fp>[ skip 3,5][ force]`, `/approve-deletion <fp>…` or `/reject` as an issue comment with the owner's token (so §6.3 sees
  an approver's command; the same command is not re-posted within 30 min).
* **Outcome**: after a command, the bot's `gft-bot:result` comments newer than it are turned into plain text (markers, HTML, Markdown
  removed) and e-mailed in the same thread: `applied` → "✅ Applied" (people links, "tell them on WhatsApp" link) and done;
  `rejected` → a short confirmation, done; `duplicate`/`already-applied` → forwarded, done; `retry` → forwarded, still waiting; anything
  else (needs-changes, deletion approval, fingerprint) → forwarded, and the owner may answer again. A request closed on GitHub otherwise
  is dropped quietly (checked every 30 min while nothing is pending); a late answer is told it is closed. Finished requests are forgotten
  after 30 days, repeats after 24 h; unanswered requests are dropped after 90 days.
* **Notes for §6.2–6.3**: relay issues are authored by the owner's account and relay commands are ordinary approver comments made with
  a PAT (so they trigger the workflows, unlike `GITHUB_TOKEN`). The relay never adds approval labels and never forwards a relative's
  text as a command; the fingerprint binds the approval to the version the bot checked.

## 7. Front-end

### 7.1 Contracts (read `js/i18n.js`, `js/dom.js`, `js/store.js`, `js/app.js`, `js/ui.js`)
* View module: `export default { title(params, query) → string, render(root, params, query) → cleanup|void }`. Re-render happens on
  route change, language change and store `draft`/`sent`/`data`/`me` events — keep UI state (zoom, wizard step, open panels) in module
  variables so re-renders are seamless.
* i18n: each module `register({en:{…}, ar:{…}})` at top level; namespaced keys; `t(key, vars)`; `bi(obj)`. Arabic copy is natural MSA,
  warm, respectful and **gender-neutral when addressing the user**: buttons/headings use verbal nouns (إضافة فرد، تعديل المعلومات،
  إرسال، بحث، اختيار) never masculine imperatives (أضف، اختر، أرسل، اكتب، ابحث، اضغط، تعرّف); sentences use forms valid for both
  genders (لديك، عائلتك). A test enforces this. Never use a cross for deceased; use "رحمه الله / رحمها الله" on person pages.
* Never build HTML from user data (`innerHTML`); use `h()`/text. Logical CSS properties only; names in `<bdi>`.
* Mobile-first: works at 360px; base font 17px; Arabic line-height ≥1.7; tap targets ≥44px; text-size control (A / A+ / A++) in header;
  dark mode; `prefers-reduced-motion`; keyboard accessible; AA contrast; no console errors.
* Base CSS component classes (base.css provides; everyone uses): `.btn .btn-primary .btn-ghost .btn-danger .btn-sm .btn-lg .btn-block
  .btn-icon .card .card-header .stack .row .grid .chip .chip-link .badge .badge-pending .badge-sent .badge-verified .badge-needs-info
  .badge-deceased .avatar .avatar-sm .avatar-lg .avatar-m .avatar-f .avatar-u .field .field-label .field-hint .field-error .input .select
  .textarea .check .radio-group .segmented .notice .notice-info .notice-warning .notice-danger .muted .small .empty-state .spinner .sheet
  .tabs .list .list-item .section-title .kbd .sr-only .modal… .toast…` (see dom.js for modal/toast markup).

### 7.2 Routes
| hash | module | purpose |
|---|---|---|
| `#/` | home | owner welcome (config.owner) + "get to know me" link; search; primary actions (Explore tree, Add my family); "Who are you?" (set me); then one illustrated tree per family branch that has a crown (`home-tree.js`, titled «شجرة آل عالم» / "The Alam family tree" from `branches()[i].family`): trunk = founder + the single line of sons above him (names written on it) — a man whose other sons have no children does not end it: they hang beside his name as side shoots and the trunk goes on through the one son whose line does (`trunkLine`; a line that runs out in a single man ends, as before, at the last man passed who had other sons); nor does a SHORT side family beside a line that goes on long (at least 4 generations, as for a fork) — a son whose own family is two generations at most and at most 4 people, he included, whatever the options (`shortFamily`): he hangs beside his father's name as a side branch, his leaf with his children's leaves beyond it on short twigs from its end (the side shoots' look, the Imams' discs), and the trunk goes on through the long line (a fork ignores such sons too); where the man at the top of a trunk has two or more sons with children and each carries a long single line on (at least 4 generations, the son included, before it branches: `forkOf`), the trunk FORKS (`layoutForked`): the base trunk carries its names up to him, and from its top (widened into a collar, the feet side by side, the bark fading from one into the other) a big trunk for each such son rises, leaning out a little then straight up, in birth order (the first-born on the side read first), as close as their shoots and crowns allow, each carrying the names of its line up to where it branches into a family, where it grows a normal crown with every rule below (a line that never branches: its last man is its crown); a long trunk (8 names or more) never wraps a name, and is as tall as its names need; **the card: a phone scrolls down, not sideways — EVERY tree's card is fitted to its width** (as «شجرة السادة آل البيت»'s always was), as tall as that needs, the drawing never more than 1.5 × its own size (`--ht-maxw` on every tree, from one constant in `home-tree.js`), so how big a phone shows a tree is its width alone (`phoneScale` = min(394 / w, 1.5) on a 412-px screen; no card is capped at 666 px tall any more); on a wide screen (`.ht-svg`, ≥ 701 px) at most 1.25 × its size, a little in from the card's edges, and a tree not much taller than wide no taller than the screen less the page's bars (at least 20 rem), so it is seen whole, as before; a tree that grows a leader (below) counts as tall once it is taller than wide — drawn by its width, at least its own size (a row of its own where a column beside another tree would shrink it), and scrolled; **open: the crown itself still grows round a centre a little above the fork — a big family's crown is wide and comes down the sides beside the trunk; a crown that sits on the trunk and fills upward in tiers is not built yet** (measured by `crownReport`, below) — **but for THE LEADER: where the man at the top of a trunk that does not fork has two or more drawn wives with children on the tree («الأمهات والزوجات», alone or with «البنات»), his band of the trunk grows on up as a leader (a column as wide as the trunk's top, tapering as it rises — 0.012 units of half-width less for every unit of height, never under half the trunk's top (its neck, from where it rises straight); untapered under a crown of the children of no drawn mother, whose own trunk is the leader itself, straight — each wife's part standing in to the leader's edge at its pill) and his families grow up it instead of round one crown (`layoutLeader`): each wife's pill sits on the leader at the foot of her own family's part, her children growing out of it on her side only (a one-sided crown, from just off the vertical out to level); each wife, in the order of the marriages, takes the side whose families so far stand less high (the heights of their parts as laid out), so the two sides climb about as high — on a tie the side of the rule (the first on the side read first, the second on the other) — and on each side their families stack upward in that order, nothing of one within 10 units of another's; the two sides interleave; a wife with no child on the tree has her pill on the leader too; the children of no drawn mother grow at the top of the leader as an ordinary crown; the SVG carries `data-leader` (how many parts grow up it); men only, «البنات» only or one wife with children: no leader, the crown round the trunk exactly as before (آل محمود with «الأمهات والزوجات», this file's live data / the tests' data, ar–en: 810–955 / 740–1004 units wide, none of its crown below the foot of its part, every wood rule kept; its crown round the trunk was 972–1243 / 641–999 wide, 5–11 / 5–14 members of it below the top of the trunk, 2–12 broken rules on the live data; still wider than a phone wants — the target was ≤ 760 —, and on the tests' data slower: 110–380 ms against 90–250 — open)**; a tree much taller than wide (height > 2.1 × width; a fork's once a phone's screen would show it only by its height, a leader's once taller than wide; `is-tall`) opens in its viewer as wide as the screen at the foot of the tree; male line as branches, sons who have families as name tags, everyone else as a leaf with their first name («؟» when unknown); two option chips (remembered, `gft.hometree.*`) add leaves in their own colour + outline: «الأمهات والزوجات» (the wives of the men in the line, mothers included, one colour; a divorced wife with no children from that marriage is neither drawn nor counted) and «البنات»; there is no "others" option, and a child with no gender recorded is not drawn; leaves never overlap; each generation has its own look and every father's children grow together: generation 1 = the sons (and daughters) of the man at the top of the trunk, each child one more than his father, a wife her husband's; a fixed ramp of 6 generation colours (gold, teal, copper, periwinkle, lime, rose; cycled — in this order two neighbouring generations, 6 → 7 included, stay apart under deuteranopia and protanopia too; tokens for both themes in `css/home-tree.css`, the dark theme's bands pastel so they never read as bark) colours a name tag's border and tint (dark text on light / light text on dark, ≥ 10:1), a leaf's stem pip and the band behind a bunch; not by colour alone, the tag steps down in size (14/26, 13/24, 12.5/22, 12/21) and border weight (2.8, 2.2, 1.8, 1.6) with the generation, so a father and his son never look alike; leaves keep their category colours; screen readers hear the generation in every tag's and leaf's name («عصام، الجيل الثاني» / "Essam, 2nd generation"; the popover's role line says it too); under the counts, a key «الجيل: ● الأول ● الثاني …» / "Generations: ● 1st ● 2nd …" lists the generations the tree has (text, decorative dots; also in the viewer's header); the sons (and daughters) of the man at the top of the trunk are grouped by the fork itself (no band), each with his wives at the free spot nearest to the fork in his own sector; every other father's children on the tree are one bunch (عنقود): side by side in birth order on one arc of the crown — first-born on the right in Arabic, on the left in English, i.e. anticlockwise round the crown in Arabic (clockwise in English): in an Arabic bunch that stands upright at the right of the crown the first-born is the lowest, at the left the highest — two staggered rows for a large family only when clearly more compact (the sons with families of their own in the outer row), as near the father's direction as its room allows, further out than him, with a soft band in their generation's colour behind them (low-opacity fill, faint rim) fading in with its leaves on the first view, ONE branch from the father to a knot (a round joint as wide as the branch; the branch leaves his tag towards it, out from the crown, along the way his own limb came, or turned well to one side — round his own wives beside him) at the near side of the bunch and twigs / limbs fanning out from it — every one within 70° of the way the branch arrives, so that two never leave it back to back and read as one line through it — each to a point just inside its child and then into him (the sons of the top man grow from the fork up the middle and straight out); whatever a twig passes under, a reader takes it to hang from, so the curves that will be drawn are tested while a bunch looks for its spot (each twig, limb and wife's stalk tries a few ways in; a knot further in if none fits): no branch, limb, twig or stalk passes over (or under), or within a small margin of, any leaf, leaf pip or name tag but the two it joins — another family's, a brother's, a sister's, a co-wife's, a wife's beside the man it leaves (a wife is her husband's household) — nor over another father's band, nor crosses another father's wood (a branch may leave its father's tag across his own brothers' band right beside him); the knot lies between the father and his children, ≥ 4 units from every pip and off every leaf and tag; a son with a family of his own has his wives on his side away from the knot, so his limb passes none of them; the bunches of brothers keep their fathers' order round the crown, side by side, never one nested behind another; the space right in front of a man who will have a bunch of his own is kept for his branch; each trunk man's side shoots keep clear of the others' (the top man's first, beside his name; none above its own name); if some bunch finds no such spot within its search (bounded: a few thousand tested pieces and candidate spots per bunch, fewer once the tree has used its share; a tree of more than 110 leaves and tags searches more coarsely and briefly, one of more than 250 very briefly, so a layout never freezes the page) it takes a spot where its twigs may pass its own brothers' and sisters' leaves but every other rule holds, then one outside its room, then the cheapest spot keeping the other rules (on the real trees a few bunches with «البنات» and both options take the first of these — every rule still holds there; in about half the seeded synthetic layouts with every option, crowded crowns of 52–217 leaves and tags, and in most of those whose men have three or more wives); the strict wood rules cost room: on a 412-px phone (scale min(394 / w, 666 / h) — the card of those rounds, at most 666 px tall —, measured in the browser with real fonts) the real trees are drawn at 68–111% of their size before the wood rules (آل عالم / آل محمود — men only: Arabic 103% / 88%, English 90% / 87%; «البنات»: 91% / 86%, 96% / 92%; «الأمهات والزوجات»: 111% / 91%, 87% / 94%; both: 86% / 79%, 81% / 68%) and, against the round before the units (each wife a leaf beside her husband), no smaller with men only (104–113%) and at 78–123% with the options (smallest: آل محمود with both options in English, 78% — his three wives and the crowded crown round the fork; an open issue); with the wives of the trunk's men on its bark (against the round before them, same measure; each mother's children ONE bunch out of her pill, found and tested in the bunch search, and each trunk man's name at its own size): آل محمود with «الأمهات والزوجات» 83% (Arabic) / 95% (English), with both options 88% / 105% (an open issue: the bunches of محمد علي's five wives on the bark take more width round the crown than when they were leaves beside the trunk), آل البيت 98–104%, آل عالم 100–102%, men only and «البنات» alone unchanged; a tree (of up to 110 leaves and tags) that is wide for its height is laid out once more on a taller trunk (its crown can then grow down the sides, never under the hill) and the narrower is kept (the one a phone shows bigger) (unless more of its bunches found no spot keeping every rule); laying out costs little: candidates are visited best first (the wood — the costly test — only for the cheapest that no other can beat), a cheap estimate of how much a candidate grows the tree spares packing most others, the ways out of a father already taken are found once (but آل محمود with «الأمهات والزوجات» tests about 2.5–5 times the pieces of wood it did before the wives stood on the bark, and takes as much longer — an open issue: each of محمد علي's mothers on the bark has her children as ONE bunch, found with its wood in one search, and عائشة's three sons, whose wives' children need the way out of their pills kept free, try some 1300 packings side by side before one fits; bounded in `tests/home-tree.test.mjs`); the page keeps each layout while nothing it depends on changes (the people, the options, the language, the fonts) and a phone lays out the tree it shows first, the others when they are picked or when the browser is idle; the layout reserves each band with 8 units of clear sky between the bands of two fathers, so no one else sits inside or between a set of brothers and cousins never read as one bunch; a bunch costs more where a son would sit nearer an uncle than his father, where it widens or heightens the tree (phones fit a tree to their width: in the trees of today, up to 110 leaves and tags, widening costs far more than growing taller) and where it hangs under the hill; **what joins what — one model for every case** (with «الأمهات والزوجات»; no case has geometry or a check of its own): (1) every drawn man is a unit — his shape (his tag in the crown, his band of the trunk, his half of a couple box) has the pills of his drawn wives stuck to its rim, in read order (the man first, then his wives by the order of the marriages; on the trunk, where he is the column itself, the first wife on the side read first, the second on the other, then on down its sides); a pill touches its host — no stalk, no gap — with a joint ring (none for a former wife); (2) every piece of wood joins two shapes at ports — a point a little inside the drawn outline, on the side the wood leaves or arrives — all computed by one function from one table (`portOf`, `ATTACH`; the trunk's drawn outline: `trunkEdge`, the feet of a fork's trunks included — where they stand inside the trunk below and what they cover, both from `trunkEdge`'s `feet`), every piece built by one function (`woodBetween`), which is given the two SHAPES and the aim of the wood at each — never a point — and finds the two ports itself (the room kept free in front of a source starts at its port too; the widths of a side shoot's stalk and twigs are in the same table; the joint ring is drawn the same everywhere, the couple box's included; every tag, pill and half of a couple box is drawn by ONE drawer, `tagBody`; every shape handed to `woodBetween` is made by an end maker — `outEnd`, `inEnd` (a tag's centre, a leaf's or a side shoot's stem), `tipEnd` (a side branch's tip), `knotAt` (a knot), `stubEnd` (the far end of a stub tried out of a source), `trunkAt` — and nowhere else); (3) a child's wood leaves his mother when she is drawn — from her pill —, else his father's shape: ONE bunch per union, in the crown and on the trunk alike — her branch out of her pill to ONE knot, a limb or a twig from there to each child, placed and tested together in one search (her only son's limb straight out of her pill; a limb leaves its knot thinner than the branch that ends there) (the exceptions are the trunk itself: the son it goes on through, the trunks of a fork, the «through» couple box); (4) a man's children are grouped by mother, in the order their sources sit round his rim from the side read first, and within a mother in birth order; (5) one check (r13 in `tests/home-tree-wood.mjs`, with r1–r12) holds 1–4 on every layout; the cases below follow from it; a man and his wives are ONE fused unit (with «الأمهات والزوجات»; men only, nothing changes), always read in order — a wife's name read before her husband's would read as her own name and her father's («خديجة أحمد»): a man with children of his own and one wife is one capsule in two halves sharing a straight edge — his in his generation's look ALWAYS on the side read first (the right in Arabic), hers in the wives' gold after it, a small ring on the joint (none for a former wife); low on the side of the crown where her half would face the trunk (more than 50° off the top) and she has children, the capsule stands upright — his half on top, hers below (read first in either language), so that her children's branch grows outwards from her pill without passing him; with several wives his tag is taller and rounder (flat sides) and each wife is a smaller pill stuck to its edge by the order of the marriages alone (the same whatever the options): the first on the side read first, the second on the other side, the third above him, the fourth below, the next ones beside those, side by side along his edge (the earlier marriage on the side read first); low on a side of the crown, where a wife on his inner side has children, the unit stands upright: the first wife above him, the second on his outer side, the next below, then his inner side — his own wood comes in from the trunk's side, below him and on his inner side, so those places are the last taken and a wife's children's wood need not cross his (the second wife then reads before him where his outer side is the side read first: the order of the marriages, read from the top down, holds); a married man with no children on the tree follows the same pattern (the keeper: «they should follow the same pattern»): one fused tag, the size of a leaf, his half read first — side by side near the top of the crown, upright low on its sides (more than 45° off the top), or upright wherever its bunch's search finds that only so do the limbs into his brothers further along pass none of their wives (each candidate spot is tried both ways, the other at a little more cost); the twig into him — thin, as into a leaf: nothing grows from him — ends in his own half, at its edge nearest the knot if it can; his sector holds either way he may stand, and nearly as much again for the wood past him; every part is its own target (tap → that person's popover; the wives' pills keyboard-focusable right after their husband — the husband first, then his wives in the order of the marriages; aria-label with the name, the generation and «زوجة …» / "wife of …" — «طليقة …» / "former wife of …" for a divorced mother; is-me / pending per part); his children are grouped by their mother — one bunch per union, each with its own band and ONE branch starting in its mother's pill (leaving it between straight out of the crown and away from him, or — her pill on his inner side — out of its top or bottom edge), never passing under her husband or a co-wife, not even as a last resort; the children of no drawn mother from his own tag; the bunches of one man's children by different mothers follow the places of their mothers' pills round him, side by side, never nested (those of the wives above and below him placed first); the way out of each mother's pill is kept free (no one else's wood passes there; round the fork, where the first generation's units crowd, no other unit sits in front of a mother with children); a man of the trunk is a unit too (the trunk's band holding his name is his shape): his wives' pills stand on the bark beside his name, the first on the side read first, the second on the other, then on down its sides row by row (each side's pills one width; a pill touches the bark, biting a little into it), his band of the trunk as tall as they need and the next man's name at least 6 units below them — his name keeps the size it has without them (their first row stands beside it where it clears their joint rings by 6 units, else they all stand below it); the sons of the man at the top of the trunk grow from their own mother's pill — ONE bunch per union, as a mother's in the crown, its wood tested in the same search that places it: her branch out of her pill's outer end, level, then up to the crown in a lane of its own, to ONE knot, the limbs and twigs fanning out from there (her only son: his limb straight out of her pill, the same way; her only child who is a leaf or a couple with no children of his own: her branch, as thick as the wood it carries, as far as a knot 8 units, and its half-width, short of him, then his short twig — so no long thin twig crosses the crown from the trunk) (the wood out of a higher pill on the inside, a lower pill's outside it, so that the wood out of the pills of one side never crosses) — and the sons of no drawn mother from the cap of the trunk, each alone; round the crown each mother's sons sit side by side in birth order on her side of the trunk, the mothers in the order of their places on it (a higher pill's sons nearer the middle, a lower one's further down the side; the sons of no drawn mother in the middle) — when the top man has sons by wives on both sides, each side of the crown takes its own wives' sons and the fuller side sets the scale, so no son's wood crosses the middle of the crown, each side shared by need as the whole crown is (the room a son's family will need, his descendants' with his own); a mother whose children are all leaves has them at the end of her room nearest her pill; each lane rises as near the trunk as clears the pills above it on her side (worked out from the curve itself, so the lower lanes find their way round the higher ones); a mother with several children has ONE knot, made with her branch before any of them is placed (beside the trunk, under its top, opening towards her children's rooms); then they are placed lanes first (the cap's sons, then the highest pills'), then the men with families of their own, the middle first — each son with a family alone, her other children a run at a time, each by the bunch search with his wood from her knot, beyond it, within its fan and nearer it than her pill (the crown's rules for a bunch and its knot), the way from it to a brother's room kept free until he is placed — each in his own sector and never past a brother by the same mother already placed; a limb from the trunk bends into its son as the crown's limbs do; a man whose trunk forks keeps his pills below the crotch, where the feet of the fork's trunks fade into his; a son on a side shoot of the trunk grows from his mother's pill too; the ancestors' other children (daughters, a short family beside a long line) stay side shoots, placed first beside their names; no bunch hangs under the hill; «is-me» is a bright ring with a glow; keyboard focus a dashed ring outside a tag (its border keeps the generation's colour); a pending tag keeps its generation's colour, dashed; pending people dashed; tap → popover (profile, "show in the detailed tree" `#/tree/<head>?focus=<id>`), on phones too (a tap never zooms in); phones: family switch (visible drawn trees only); «تكبير» → full-screen pan/zoom viewer, which closes by itself when a link in it opens another page. A family whose male line has NO crown (every man on the trunk: no tags/leaves with men only — typically a family added for someone who married in) is not drawn as a bare trunk: under the trees one compact low-key line «عائلات أخرى: عائلة أحمد الريس، آل عيد» / "Other families: …" names each such family (its `branches()[i].family` title) as a link to `#/tree/<head>` (the test ignores the leaf options; when no shown family has a crown the line reads «العائلات: …» and nothing is drawn). Under that, every «يلتقي آل X وآل Y بزواج …» caption (marriages joining two families) the keeper did not hide — no cap, so the panel's switches say exactly what the page shows — those between two drawn families first, then a drawn and a named one, then two named ones, then by the families' order. The families follow `config.home.order` (§6.1: the keeper's order first, then the natural one) in the drawings, the phone switch (its first family is shown — a family the device picked is shown again until the keeper re-arranges the trees) and the «عائلات أخرى» line. Families and captions listed in `config.home` are shown to nobody, and a caption naming a hidden family is hidden with it unless `home.shownBridges` names it; when every family is hidden the section shows nothing — except, in owner mode, its title with the customise button and a one-line note; the keeper's «تخصيص الصفحة الرئيسية» panel is §5.1. **Special trees** (`config.specialTrees`, §6.1; `js/core/special-trees.js`, drawn by `home-tree.js` like the others — `homeSpecials` builds them with the same rules, the line passing through the daughters of `through`): «شجرة السادة آل البيت» / "The Ahl al-Bayt tree" is one more card among the trees, in deep green and gold, with a row of its own on wide screens (wherever the order puts it; unlisted, first): under the title, as on every tree, «N رجلاً · M امرأة» / "N men · M women" — the line's men (the men it draws: its trunks' men and the husbands in their couple boxes, its side shoots, crowns and forks') and its women (the daughters of the men walked from the root and of the `through` daughters — not the husband's by another wife — and the wives of the men walked from the root), counted whatever the options; no count of the Imams and no generations (its screen-reader summary too: «تبدأ من محمد …، وتضمّ N رجلاً وM امرأة.»); the base trunk carries «محمد» (with «صلى الله عليه وآله وسلم» under it), then علي بن أبي طالب and فاطمة الزهراء as ONE couple box across the trunk (the crown couples' shape — his half read first, a ring where they meet — both halves in the men's blue, each a target, always shown); there the trunk forks into the trunks of her sons: الحسن المجتبى … محمد الزواوي (the crown فيصل) and الحسين الشهيد … جعفر الصادق, which forks again into موسى الكاظم … أحمد صدقي (beside علي الهادي a side branch: الحسن العسكري, and محمد المهدي beyond him; the crown طارق, هشام and, with «البنات», their sisters — زلفى's children are on آل عالم's tree) and علي العريضي … عبدالله (the crown خالد); every man of the line is a name or a leaf — no grouping, no link cards. The Imams carry their number in a dark disc on their names (Arabic-Indic digits in Arabic, Western in English) — trunk names, side-shoot leaves, the couple box. Every name opens the same popover as the other trees (role line «الإمام الرابع», «زوجة علي بن أبي طالب»; "show in the detailed tree" = `#/tree/<root>?focus=<id>`), on phones too; screen readers hear «الإمام الرابع، علي السجاد»; «تكبير», the phone switch (by its short name «آل البيت»), both themes and reduced motion as the others. Its root's own family branch (a single line of men through a daughter, «السادة آل البيت») is never also named in «عائلات أخرى»; its «يلتقي» lines follow the special tree's switch. The panel lists it as a row of the trees (show / hide → `home.hiddenTrees` "ahl-al-bayt"; reorder → `home.order` "tree:ahl-al-bayt"). The title is the configured one, never «عائلة محمد …». No suggestions list (it lives on `#/me`), no birthdays. |
| `#/tree/:id?` `?view=chart\|list&dir=down\|up` | tree | descendants chart, ancestors (`dir=up`), outline list (default when width < 700px) |
| `#/p/:id` | person | family card (§7.5) |
| `#/search?q=` | search | results with lineage & years |
| `#/add-family?near=<pid>` | wizard | §7.7 |
| `#/draft` | draft | review & send (§5, §7.3) |
| `#/me` | me | who I am, my sent proposals & status, my close family, tasks near me |
| `#/relationship/:a?/:b?` | relationship | "How are we related?" with the path drawn like the tree (rel-chart.js: one row per generation, the common ancestor on top, a marriage as a side step, milk / kafala dashed and labelled, a child of only one of a couple labelled «من زواج آخر», half-siblings' shared parent labelled «إخوة لأب / لأم», «الجدّ المشترك» on blood paths only, a long path folded in the middle; the steps with their role words in a screen-reader list) |
| `#/changes` | changes | changelog |
| `#/about` | about | how it works, privacy ("to hide yourself message {owner}"), deletion policy, public-data notice |
| `#/admin` | admin | §7.8 (top: owner mode sign-in, §5.1) |
| `#/preview?code=` / `#/preview/:issue` | preview | decode (or fetch issue via public REST) → dry-run → summary, errors, "Correct this proposal", "Load into my draft" |
Any route with `?rev=N` where N > loaded `meta.revision` shows "Publishing your update… / جارٍ نشر التحديث…" and re-fetches every 20 s for
≤5 min (handled by app.js). `#/p/<merged id>` redirects to its `mergedInto`.

### 7.3 Draft, sent queue, overlay
* Draft (`localStorage gft.draft.v1`): ops + submitter + note + proposal id + `dependsOn`. `store.addOps()` trial-applies; failing ops are
  refused with messages. Removing an op prunes dependants (opRefs) and anything that no longer applies (user told how many).
* On any send action the draft becomes a **sent** proposal (`gft.sent.v1`: `[{id, at, via, proposal}]`) and a new empty draft starts
  (counter continues). `store.working` = preview-apply of sent proposals not yet in the changelog, then the draft. Sent people show badge
  "sent — awaiting approval / أُرسل — بانتظار الموافقة"; draft people "not sent yet / لم يُرسل بعد". New ops that use refs from a sent
  proposal automatically add it to `dependsOn`.
* When the changelog lists a sent proposal id → drop it from the queue and toast "your changes were approved" with links. A sent proposal
  that no longer applies is hidden from the overlay and flagged on `#/me`.
* Sticky bottom bar on every route while the draft is non-empty: "You have {n} unsent changes — Send / لديك {n} تعديلات لم تُرسل — إرسال"
  (owner mode: "{n} changes not saved in the tree yet — Review & save", badges "Not saved yet").
* Owner mode (§5.1): `store.saving` (direct edits being committed) is overlaid before the sent proposals, with no badges;
  `store.addOps` returns `{ok, saving:true}` for them; `store.aliases`/`store.realId(ref)` map saved temp refs to real ids.
* Large drafts: when ops > 150 or the code > 60,000 chars, the draft page asks to send what exists first (continuing is possible thanks to
  dependsOn).

### 7.4 Forms & dialogs (`js/forms/`)
* `person-form.js`: English name/surname/nickname fields auto-fill from the Arabic (translit.js) while untouched (shown with an
  "automatic" hint); once edited they keep the user's spelling; the value is included only when it differs from the automatic one.
  Given-name field labelled "الاسم الأول فقط (مثال: محمد، عبد الله، نور الدين)" with `NAME_LOOKS_FULL` hint offering
  to split into given/father/family; Arabic `dir=rtl` and English `dir=ltr` side by side (English optional; a "suggest" transliteration
  button is NOT required); "Name not known" and "Prefer not to publish the name" options (nameStatus) — prefilled from
  `privacyDefaults.femaleNameStatus` for women; surname; nickname (placeholder "أبو خالد، أم خالد، الحاج"; the automatic kunya as
  placeholder/hint when none is recorded) with the checkbox «إخفاء الكنية» / "Don't show a kunya" + a short hint (`hideKunya`; the edit
  diff includes it only when it changed); gender as
  ابن/ابنة (son/daughter) or زوج/زوجة wording by context, required for new people; birth date = year text input
  (`inputmode=numeric`, `toAsciiDigits`) + optional month/day + approximate + calendar switch م/هـ (stores `hijri` when هـ); living/deceased +
  death date/place; birth-date privacy (living → year by default; minors cannot choose full); occupation, bio, photo hidden for minors;
  photo → "send the photo to {owner} on WhatsApp" link for members (URL field only in admin). Returns PersonInput or an edit `set` diff with `before`.
* `picker.js`: person search-as-you-type picker (uses graph.search incl. skeleton keys; shows lineage + years; keyboard accessible).
* `dialogs.js`: edit person; add child (asks ابن/ابنة; other parent = one of the spouses, "another mother/father", or unknown; kind:
  biological / raised under kafala → tie; a milk child opens «الرضاع» below); add spouse (first searches existing people: "already in the tree → link";
  current/former); add parent (scope question when siblings exist); add sibling ("same father and mother / same father only / same mother
  only"); link existing; mark as…; reorder children (drag + up/down, keyboard); reorder spouses; change parents (move); merge duplicate;
  request removal (reason code select, consequences, HAS_CHILDREN/IS_ROOT blocks, type the name to confirm; "other" → WhatsApp explanation).
  Before any add, a quick duplicate check shows "Is it one of these?" matches. Each dialog ends with `store.addOps([...])` + the shared
  toast (`ui.js notifyAdded`: linking to the draft, or "Saved — live on the site in about a minute" in owner mode, whose dialogs
  also say "Save to the tree" and drop the "needs the owner's approval" notes).
* **Several people in one add** (`openAddRelative`): the relation questions (other parent and kind for children, scope for parents,
  shared parents for siblings) are asked once for the whole save; under them a numbered list of entries, each a `personForm` of its own,
  and a «+» button: «+ ابن أو ابنة أخرى» / «+ إضافة أخ أو أخت آخر» / «+ زوجة أخرى» («زوج آخر» for a woman) / for parents «إضافة الأم
  أيضاً» or «إضافة الأب أيضاً» — only while neither parent is recorded, at most two, the second gets the other gender (picking one
  gender for either gives the other the other one). Entry 1 is the full form, so a single add is exactly as before; entries 2+ are
  `brief` (name, gender, living/passed away, birth date with the year / full date / nothing choice, death date — no kunya/family-name
  section or "more details") with a × to remove them; an untouched extra entry is dropped on save. A spouse's current/former status is
  per entry. All entries of one save → ONE `store.addOps` call (owner mode: one commit), built by the pure `relativeBatchOps({as, of,
  entries, opts, graph, newRef, newUnionRef})` → `{ops, owner, errors}` (`owner[i]` = the entry op i belongs to, so errors are shown on
  that entry). Validation errors stay inline on their entry; the duplicate check runs entry by entry («علي — 1 من 3»): «نعم، ربطهما»
  marks the entry "will be linked to this person already in the tree" and the save goes on (with one entry it saves the link at once, as
  before). Several children with "another mother" share one new mother; a second new parent joins the birth union the first one completed;
  brothers and sisters of someone with no family record: he first joins a linked person's brothers and sisters whose parents are not
  recorded either, else the new ones open a record that a linked person without any family joins — anyone with parents or other
  brothers and sisters is an error on his entry (add a parent first), never moved away from them.
* **Lineage «+»** (`personForm` context `lineage`), only where the relation does not give the new person's father: a spouse and a parent
  (for a father: HIS father and grandfather) — never a child or a sibling. A small ghost button «إضافة اسم الأب والجد والعائلة» / "Add
  father, grandfather and family name" right under the given name (whose hint then drops "the father's name comes from the tree") opens
  اسم الأب، اسم الجد، اسم العائلة (each Arabic + automatic English; the form's family-name field moves into it) and a one-line hint: the
  father and grandfather become people of their own (male line); gender, birth date and living/deceased are this person's only. «حذف
  اسمَي الأب والجد» closes and clears it (in a brief entry «حذف اسم الأب والجد والعائلة», the family name too: its usual place is hidden
  there). A full name typed into the given-name box offers «توزيع الاسم على الأب والجد والعائلة» (one grandfather at most; a longer chain
  keeps the plain hint). A typed father who matches a man in the tree — `fatherMatches(graph, lineage, {exclude})`: same given name plus a
  matching recorded father (the typed grandfather) or family name, never from a given name alone; the person's own ancestors and
  descendants excluded — is offered as «هل الأب أحد هؤلاء؟» → «نعم، هو» (→ `lineage.fatherId`, a chosen card with «تغيير») or «لا، ليس
  منهم»; never linked silently. Under the chosen card, the mother among his wives (`fatherWives`, → `lineage.motherId`): one wife is
  chosen by default («الأم»: her, or «أمّ أخرى أو غير مذكورة»); several are asked about («من هي الأم؟»: his wives + «غير مذكورة», an
  answer required). A grandfather without a father is an error on the father field. The ops come from core/lineage.js. A family name
  typed for a new person fills in the English the tree already uses for that Arabic surname (translit.js `surnameSpellings`: «الريس» →
  Al-Rayess), saved with the person; else the transliteration.
* **A new father and the family-name field**: adding a father (with or without his own «+»), or linking a man already in the tree as
  the father («هل هو أحد هؤلاء؟» → «نعم، ربطهما», «ربط شخص موجود في الشجرة» → «والد أو والدة»: `linkOps` / `parentPairLinkOps`, his
  recorded father as the second name), for someone whose family-name field starts with his given name (then his father's) trims those
  words in the same save (an edit-person op, core/lineage.js `surnameTrim`); the dialog shows it first, right under the person's card,
  naming the change (core/lineage.js `trimSummary`): «يُحذف «حسن» من اسم العائلة فيصير «كابلي»، ويبقى الاسم: إلهام حسن كابلي» («ويصير
  الاسم: …» when the name she shows changes, e.g. a grandfather typed who was not in the field). Never otherwise (a mother, a different
  name).
* The duplicate check ("Is it one of these?") reads the «+» too: people the tree gives another father, grandfather or family name are left
  out (`lineageContradicts`; a family name also agrees by its ending). Its question agrees with the gender: «هل هو أحد هؤلاء؟» /
  «هل هي إحداهن؟» ("Is he / she one of these?").
* **`openMilkTies(id, {mode, newChildren, wife})` — «الرضاع»** (the milk ops come from core/milk.js; one save = one `store.addOps` call = one commit in
  owner mode). Lead «تُسجَّل هنا صلة الرضاع كما تعرفها العائلة. لا تُغيّر النسب، ولا تظهر في الشجرة كأبناء.» and a small disclaimer
  «سجلّ عائلي وليس فتوى؛ شروط الرضاع المحرِّم يُسأل عنها أهل العلم.». First the bonds already recorded for the person («المسجّل»: one
  row per bond, the woman who nursed with her husband as milk father, each with «إزالة»). Then what to record (`mode`, asked when
  several apply): «أرضعت {name} طفلاً» (`mother`, a woman), «أرضعت إحدى زوجاته طفلاً» (`father`, a married man: «أيّ زوجاته
  أرضعت؟», preselected when he has one wife; he is the milk father), «رضع/رضعت {name} من امرأة» (`child`, anyone).
  * mother / father: «من الذي رضع من {M}؟» — a person picker («البحث عن الشخص في الشجرة», hint «قد يكون من الأقارب أو الجيران أو
    أحفادها.»; `canBeMilkChild`, her grandchildren allowed, no near-only) or «شخص غير مسجّل في الشجرة» (a compact `personForm`,
    ابن/ابنة, with the family name and the lineage «+» — father, grandfather, family name; never «يأتيان من الشجرة»: nothing links
    him to a father here; focus moves to the new row's milk father, then back to the list when a row is removed); several children in one save («طفل آخر رضع منها»), each row with its milk father «الأب من الرضاع»: a select of her
    husbands («زواج سابق» for a divorce) + «غير مذكور» — her only husband by default, an answer required when she married more than
    once (hint: her husband when she nursed; his children by other wives are milk siblings too).
  * child: «من التي أرضعت {name}؟» — a woman from the tree (`canBeMilkMother`) or «امرأة غير مسجّلة في الشجرة» (gender f, the
    female name-status default, the same compact form with the «+»; «يمكن تسجيلها بكنيتها (مثل: أم خالد) أو اختيار عدم نشر
    الاسم.»); then «زوجها صاحب اللبن (الأب من الرضاع)»: her husbands + «غير مذكور», preselected when she has one.
  * A new child or woman gets "Is it one of these?" before saving (`findMatches` near her / with no family, plus the people already
    recorded in this bond whatever the distance): «نعم، ربطهما» puts that person in the row (already recorded → the row goes, «الصلة
    مسجّلة من قبل: …»), «لا، إضافة شخص جديد» keeps the new record; POSSIBLE_DUPLICATE about the people shown is not asked again.
  * «ملاحظة (اختيارية)» (on her tie; «تظهر الملاحظة لكل من يزور الموقع، فلا تُكتب فيها تفاصيل خاصة.») and a live «بعد الحفظ:» line per
    child: «{child} ابنٌ لـ{M} من الرضاع، وإخوته من الرضاع: …» (`milkSiblingsAfter`: exactly what the saved bond gives). Errors and
    warnings (`MILK_*`) through the usual trial + confirm.
  * «إزالة» → «إزالة رابطة الرضاع»: «ستُزال رابطة الرضاع بين {child} و{M} وزوجها {H}. لا يُحذف أحد من الشجرة.», a reason worded
    for a bond («الصلة مسجّلة مرتين»، «سُجّلت عن طريق الخطأ»، «طلب صاحب الشأن إزالتها»، «سبب آخر» — REASON_CODES without
    wrong-parents), «طلب الإزالة» / «إزالة» (owner): `milkRemovalOps` (≤ 2 destructive ops, one bond per save); «رجوع» returns focus to
    that bond's «إزالة». A bond that is only in an unapproved change shows «لم تُنشر بعد», and under the list, in sight: «ما لم يُنشر
    بعد ينتظر الموافقة، وللتراجع عنه يُحذف ذلك التعديل من صفحة المقترح.» with «فتح مقترحي» (#/draft).
  Entry points: under the four tiles of «إضافة قريب» a full-width «أمّ أو ابن من الرضاع»; «خيارات أخرى» → «الرضاع»
  («إضافة أو إزالة أمّ أو ابن من الرضاع»); the person page's ties section («إضافة صلة رضاع»); «ربط شخص موجود في الشجرة» → two
  buttons under the form, «ابن أو ابنة من الرضاع» / «أمّ من الرضاع», open this dialog (buttons, not choices: arrowing through the
  relation radios never leaves the dialog; never `move-person`: linking a cousin as a milk child must not take him from his
  parents); the add-child dialog's «طفل بالكفالة أو الرضاع؟» has «ابن أو ابنة من الرضاع» for it (kafala stays there), which carries
  what was typed there into the new dialog as its new children (`openMilkTies(id, {mode, newChildren, wife})`; on a man's page the
  mother chosen there is the wife who nursed).
  `relativeBatchOps` kind `milk` builds the same ties (on a man's page the wife who nursed is the mother; none → an error).

### 7.5 Person page (family card)
Order: avatar, display name (other language small), lineage name, nickname, badges, "رحمه الله/رحمها الله" if deceased, relation to me;
then Parents (chips), Spouses (status per showDivorce; widow/er derived), Children grouped per spouse, Siblings (full / via father / via
mother / unspecified), Ties — «الرضاع» («الرضاع والكفالة» with a kafala tie too): «الأم من الرضاع» (with the family's note), «الأب من
الرضاع», «الأبناء من الرضاع», «الإخوة والأخوات من الرضاع» grouped «عن طريق {M}» (the woman — or man — through whom), then the kafala
groups and «إضافة صلة رضاع»; the "relation to me" line adds a milk relation («ابن عمّتك، وأخوك من الرضاع»); then details (dates in both calendars, places, occupation, bio, needs-info). Exactly three primary buttons:
"إضافة قريب / Add a relative" (sheet with 4 big tiles child/spouse/parent/sibling), "تصحيح المعلومات / Correct info", "هذا أنا / This is me".
"خيارات أخرى / More options": mark as…, re-arrange, change parents, link existing person, merge duplicate, share on WhatsApp, invite a
relative (`siteUrl#/add-family?near=<id>`), view in tree, how are we related; and last, set apart in red, "request removal".

### 7.6 Tree view
* Descendants chart: node = person card + spouse cards; each union's children hang below that union. Tidy layout (subtree widths), SVG
  connectors under absolutely positioned HTML cards, pan (pointer/touch), zoom (wheel, pinch, buttons), fit, center. Collapsible; default
  depth `config.treeDefaultDepth`; expand-all with a safety cap (e.g. 600 nodes). RTL mirrors (first child on the right). Blood-only: a
  spouse's other unions appear as "also married to Y (n children)" links. A person reachable twice (cousin marriage) is drawn once; the
  other occurrence is a compact linked card.
* Ancestors chart (`dir=up`). Outline list (`view=list`): nested, expandable, virtual-friendly (thousands of people), default on phones.
* Toggle "paternal line only / الخط الأبوي فقط" (children of female descendants collapsed, expandable).
* Card: avatar (photo per privacyDefaults.photos, never for minors; else initials with subtle gender tint), display name, years label,
  badges (draft/sent pending, needs-info, verified; a small heart «صلة رضاع» for someone with a milk mother/father or milk children).
  Tap → popover: «من الرضاع:» with up to 3 of those people (links), open profile, focus tree here, add child/spouse. Milk ties are
  never drawn: a milk child never hangs under a union (children stay blood-only), and the home trees ignore ties.

### 7.7 Wizard `#/add-family` (the growth flow; state in module variables; each committed row → `store.addOps` immediately)
Step 0 "من أنت؟ / Who are you?": (a) "I'm in the tree" → search (scoped near `?near=`) → set me; (b) "I'm not listed" → find father or
mother → add self as son/daughter; (c) "I married into the family" → find spouse → add self as spouse. Step 1 spouses: confirm/add,
"+ another spouse". Step 2 children per union: inline repeatable rows [name · ابن/ابنة toggle · birth year with م/هـ · living/deceased]
with "+ another child" on ONE screen (no modal per child). Step 3 (optional per child row "add their family"): spouse & children (recursive).
Step 4 «الوالدان والإخوة» (every path, optional, about the person of steps 1–2): a row for a missing father and for a missing mother only
(both recorded → just listed), with «هل هو كذلك والد …؟ / هل هي كذلك والدة …؟» (all of them / only F) when F shares the birth union
with others — a parent "of all of them" is committed before one "only of F", and two "only" answers put both in one new record for F —
then brothers and sisters, several at once («+ إضافة أخ أو أخت آخر», share both parents); the duplicate check of a sibling row lists the
siblings already there and, elsewhere in the tree, only someone with F's family name and no parents or brothers and sisters of his own
(«نعم، الشخص نفسه» moves him into F's birth union); with the public-data notice. Step 5: review describe lines → send (§5).
Lineage «+» (as §7.4, the wizard's own compact panel) on the spouse rows, the father and mother rows of step 4 and the "I married into
the family" self row — not on child or sibling rows: «إضافة اسم الأب والجد والعائلة» opens father, grandfather and family name under
the first name (Arabic + automatic English each), «إزالة» clears it; «هل الأب أحد هؤلاء؟» uses the same `fatherMatches` and leaves out
the person of the row (the anchor for the self row) with his ancestors, descendants and spouses; a full name typed as the first name
offers «توزيع الاسم». A father picked there comes with the mother among his wives (as §7.4: one wife by default, «من هي الأم؟» for
several). The father row of step 4 shows the same note («يُحذف «حسن» من اسم العائلة …») and trims the family-name field as §7.4. "Is it one of these?" leaves out
people whose recorded father or family name contradicts the row's «+» and asks «هل هي إحداهن؟» / «هل هو أحد هؤلاء؟» by the row's gender.
Each row's lineage ops follow its add-person op; all the rows of a step (children of every union, parents and
siblings) go in ONE `store.addOps` call on "Next" (owner mode: one commit per step).
Every step: Skip, and "Tell {owner} on WhatsApp instead (voice notes welcome)" → wa.me with "بخصوص: <lineageName> <siteUrl>#/p/<id>".
Owner mode (§5.1): each committed row (rows committed together → one commit) is saved straight into the tree; the wizard's state
and typed rows follow the new real ids (`store.realId`); step 5 becomes «تم» / "Done" (anything not saved is listed with
"Review & save").
Acceptance: self + spouse + 5 children in ≤3 screens and ≤25 taps at 360px. Duplicate check on each row.

### 7.8 Admin `#/admin` (tools; real power is GitHub permissions)
**Owner mode card** first (§5.1): signed out → what it does, the key field (password, `autocomplete=off`), "Sign in", the
click-by-click key steps (Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token;
name "family-tree keeper", 1 year, only this repository, Contents + Issues: Read and write; the same key serves the relay) and
a link to the owner guide; signed in → "Signed in as {login} on this device" + "Sign out". With owner mode on, every preview
offers "Apply now" and restores/photo paths save directly, and a **«الصفحة الرئيسية» / "Home page" card** follows the owner card: a
one-line status («المخفيّ: n» / "Hidden: n" — what the keeper hid, lines hidden only with their family not counted — or «كلّ العائلات
والسطور ظاهرة» / "Every family and line is shown"), what the page shows in order («الأشجار: …», «عائلات أخرى: …», «المخفيّ: …») and a
button «تخصيص الصفحة الرئيسية» that opens the same panel as the home page (§5.1; one save = one commit).
Paste code(s) → preview → **"Create issue and approve"** (issue-form URL with `&labels=family-tree,approve` or `approve-deletion` — GitHub
honours labels only for users with triage rights; noted "needs a computer browser", as the GitHub app empties the form). With
`config.relayUrl` set, the primary action is **"Send for approval by e-mail"** instead (same payload as the draft send, §5.0; "Sent ✓ —
you'll get the e-mail to approve it", or "already sent as request #n"), and the GitHub link becomes the secondary "Or create it on GitHub
(computer browser only)"; the same holds for the draft page's correction of a pasted code · "Correct this proposal" → loads into draft with `source:{issue, hash}`; the draft page
then offers "Copy approval comment" (`/approve` + new code) · open proposals list (public REST, handles rate-limit errors) · removed people
& unions with restore buttons · data health (validateData warnings, duplicatesSuspects) · after approval: "copy thank-you message" (bilingual,
links) and "weekly family news" generator from the changelog · photo tool: pick image → canvas resize 400px JPEG → download `<pid>.jpg` → open
`https://github.com/<o>/<r>/upload/<branch>/family-tree/data/photos` · download family.json.

### 7.9 Personalization
`store.me` (localStorage; rewritten through mergedInto on load). Person pages show "He is your paternal uncle / هو عمّك"; home greets.

## 8. Testing
* `family-tree/tests/*.test.mjs` with `node:test` + `node:assert/strict`; `cd family-tree && node --test`.
* Core: every op + error code, atomicity, preview vs final ids (preview drafts with add-person pass validateData with allowTempIds; a later
  reorder on a `newuK` union resolves), pruning vs soft-removal, merge (incl. union collapse, redirect), restore conflicts, sibling share,
  parent scope, privacy truncation, hijri derivation, STALE_EDIT final vs preview, dependsOn/refMap, codec round-trip with Arabic, CRC
  truncation detection, 1 MB inflate cap, describe both languages, kinship both languages (polygamy half-siblings, cousins, in-laws,
  milk kinship: the milk family table up to 3 steps, never the nursling's own family, alsoMilk, cap, co-wife, a milk tie to one's own father adding nothing in either save order, أب / أم in milk chains and "milk" on the right English unit, kafala before in-law at equal cost, a woman who nursed and raised him read as «أم من الرضاع» in the chain), the milk validation
  codes, core/milk.js ops (`tests/milk.test.mjs`), names (lineage plain/bin, withheld labels, normalization, skeleton search: Mohamed→محمد, Muhammad, abdulrahman→عبد الرحمن,
  alharbi→الحربي, 3li→علي), dates (partial, hijri, digits), branches, the real data file validates.
* i18n: every registered key exists in both languages; no Arabic string starts with a masculine imperative (§7.1).
* Scripts: check & apply on fixture events with a fake GitHub client: label/comment/unauthorized/destructive/fp mismatch/edited body/
  duplicate hash/skip/force/dependsOn/undo/reject/push conflict retry.
* Relay (`tests/relay.test.mjs`): Code.gs in `node:vm` with fakes for UrlFetchApp (backed by the scripts' fake GitHub, with the real
  check and apply answering), GmailApp, PropertiesService, CacheService, LockService, ContentService, ScriptApp, Session, Utilities:
  issue-form layout parsed by check.mjs, honeypot, invalid payloads, rate limits, repeats, replies → commands, destructive gating,
  quoted text, foreign/forged senders, waiting for the check comment, forwarded problems, "✅ Applied", setup.
* Owner mode (`tests/owner.test.mjs`, GitHub faked by `tests/fake-github-api.mjs` and injected as fetch): sign-in checks (non-approver,
  no push, no contents write, bad/malformed token, the token only in the Authorization header to api.github.com), a direct edit =
  ONE commit (family.json + changelog.json, parent = head, message without names), several ops → one commit and a dependent edit
  waiting for real ids, conflict → re-applied on fresh data, 401 → signed out with ops in the draft, network → draft then "Save
  all", refused on fresh data → draft + problems, resume after a reload without applying twice, removal applies directly,
  "Apply now" (applied.json entry, already applied, request closed with Gft-Apply trailer, refused proposals), home-page settings
  (one commit changing only config.json, other keys kept, show again drops "home", conflict → re-patched on top, 401 → signed out and
  the page goes back, 403 / network, a signed-in device adopts the repository's settings — the home-page settings read first; the
  customise panel's patch: several changes + `setOrder` in ONE commit, the order replaced as a whole and dropped by `[]`, key order
  kept; a reload right after a save shows the saved settings before any GitHub request, not after 10 minutes, forgotten on sign-out).
  `tests/special-trees.test.mjs`: «شجرة السادة آل البيت» on the real data — the Imams in order with their numbers, the line through
  فاطمة, the base trunk (محمد, then the علي | فاطمة box) forking into الحسن's trunk (35 names) and الحسين's up to جعفر الصادق, which
  forks again into two long trunks (32 and 34 names), with their crowns, every one of the 117
  men of the line drawn once (counted against the data) and the header's count of the line's men and women (not of the Imams), the couple box, the numbers, no wrapped name on a long trunk, the wood of each
  part and of the fork clean (`treeReport`), missing / wrong ids left out (numbers kept), a synthetic 12th Imam, the config warnings; on the home page: its own title and keys, first when unlisted, its root's family never named again, hidden by
  "ahl-al-bayt" (not its root), placed by "tree:ahl-al-bayt" (or its root's id), `patchHome` writing its id.
  `tests/home-tree.test.mjs` also covers `home.order` (`orderFamilies`: listed first, then natural; unknown ids and special items
  ignored; a man of the trunk keeps the place; drawn / named / hidden all follow it; every caption shown, ranked by the order),
  `homeOrderFor` (natural → no setting; temporary ids left out; special entries kept in their place on a move and on reset, through
  `patchHome` / `homeDiff`), `idleKeeps` (a shownBridges entry is idle once both families are shown; dropping it changes nothing on
  the page), `treeOrderSig` / `rememberedFamily` (hiding a tree or re-arranging «عائلات أخرى» keeps a phone's pick, re-arranging the
  trees resets it) and `patchHome(from, homeDiff(from, to))`, and the trees' layout: no overlaps, deterministic, the first-born on
  the right in Arabic, the 300-man family fast; generations (the key's ordinals, 6 hues cycled, a father's class / colour / size
  never his son's); on the real data and synthetic families (a big first generation, a father of ten sons in two rows, married
  men with no children, a deep line) in both directions: every child further from the crown centre than his father, one bunch
  per father with the brothers contiguous in birth order, nobody else inside a bunch's band, the bands of two fathers ≥ 8
  units apart rim to rim, one bunch per union (a father and one mother), each wife fused to her husband (her pill touching his tag, or her leaf sharing his stem; nobody between them) in his bunch, her nearest man her husband (by the gap between their shapes, and
  by their centres among the men of his generation) and nearer to him than to any of his children; a second layout of the
  same family identical to the first; the real trees shown on a phone (fitted to the 394-px width of its card: `phoneScale`) no smaller than now (−3%) and no smaller than before the units (but for the views with every option listed with their gap, an open issue); the units: عصام / زلفى one capsule, جميل's bigger tag with two wife pills and each wife's bunch growing from her pill, every child with a drawn mother in her bunch and its branch starting in her pill, the children of no drawn mother from his tag, the men-only view with no unit and every branch from the father, the crossing check catching a mother's branch moved over her husband or another family; read in order (one wife never before her husband; several in the order of the marriages, the same with and without «البنات»: عبدالعزيز — سناء, سلوى, زينب); a man with 1 to 6 wives, every part touching him and no two overlapping, no mother's branch under him or a co-wife (r9); a married man with no children on the tree one fused tag like the others (خالد / عهود, عبدالرحيم / نادية, علاء / شهلا), read in order, the wood into him ending in his own half; every drawn shape (side shoots included) inside the viewBox and the side shoots apart; a divorced mother named «طليقة …»; a lopsided and a binary family that need a long search test a bounded number of pieces; the wood (`tests/home-tree-wood.mjs`: every piece sampled along its centre line against the drawn shapes of the items and their pips, the bands and the other pieces): on the real data (every family × men / «البنات» / «الأمهات والزوجات» / both × ar / en) every rule — no piece over another family or crossing another father's wood (r1, r2), the brothers' bunches in their fathers' order (r3), the knot between father and children (r4 — a mother's on the trunk too: each knot of her bunch nearer each of her children than her pill is), no piece within 1.5 units of any item or pip but its own two ends (r5: brothers, sisters, co-wives included), no knot within 4 units of a pip (r6), no twig leaving its knot more than 78° off its branch (r7 — a mother's on the trunk too), no two trunk men's shoots crossing (r8), no mother's branch under her husband or a co-wife and no man's own branch under a wife's pill (r9) — and (`tests/home-tree-seeded.test.mjs`, beside the others) on 14 seeded synthetic families (32 when the slow tests are asked for; 1–8 children, 1–5 generations, daughters and wives: men ar and every option en; every option ar too when slow) the same and the bunches' rules, but for the listed layouts known to break some (with the rules they break; a layout that becomes clean must leave the list), and on 8 (16) seeded families whose men have several wives, their children spread over the mothers, the same, each unit read in order in every layout; the keeper's case (آل عالم, «البنات»: هيام hangs from محمد, not from ابراهيم) and the readers' cases (جميل's sons under no brother, عبداللطيف's knot off عبدالعزيز's pip, فايزة clear of فوزية, لجين and محمد leaving حسن's knot within the fan, co-wives' stalks) by name; the checks are shown to catch a moved branch, a twig under a brother, a knot on a pip and twigs back to back; on the real data no piece of wood folds back on itself (a notch, `foldReport`) by 3 units or more; rule 2 of the tall crown — the crown sits ON the trunk and fills upward — is measured (`crownReport`, r14: a member of the crown below the top of the trunk, a branch or limb flatter than 20° for over 120 units) on the real trees (per view) and the seeded families (summed), as a ratchet — never more than today's counts — not yet held (an open issue: the crown still grows down the sides beside the trunk; with a leader, none of آل محمود's members below the foot of its part, two long flat limbs with both options). The leader (`tests/home-tree-ports.test.mjs`): only on آل محمود with «الأمهات والزوجات» (alone or with «البنات») among the real trees, and on synthetic top men with 2–5 wives; a part per wife (and one for the children of no drawn mother, on top), the pills on the sides of the rule, each above the one before it on its side, each part's children those of its wife in birth order and on her side, nothing of a part below its pill, every rule (r1–r13) in each part and r10 / r11 between them, the trunk's names as without the wives and every pill above the top man's name; the checks are shown to catch a piece of one part moved over another's pill (r10). The e2e home flow checks the units (the capsule عصام / زلفى read in order, «طليقة عصام» in her label; جميل's two wife pills touching his bigger tag in the order of the marriages, «زوجة …» in their labels; a branch from each mother's pill), samples every drawn wood path (`getPointAtLength`) and every knot against every leaf, pip and tag but the piece's own two ends (`isPointInFill`) with each of the 4 option sets (and in English with both options), and checks that every piece, band and knot names its bunch, every trunk shoot its man (the SVG also carries `data-waived`: how many bunches found no spot keeping every wood rule). `tests/hide-kunya.test.mjs`: hideKunya
  in the schema, edit-person (STALE_EDIT), merge, display (incl. the relational-label fallback), describe lines, search. Bot side
  (`tests/scripts-apply.test.mjs`): owner trailers backfill commits; a directly applied proposal arriving as a request.
* E2E (local): `tests/e2e/smoke.mjs` — serve folder, visit every route in both languages at 360px and 1280px, add a family through the
  wizard, check the draft, the WhatsApp/GitHub URLs, the relay send (a routed fake relayUrl: failure → other ways, success → sent with
  the request number), owner mode (api.github.com routed to the fake: sign in, a child added from the person dialog is committed at
  once and shown without a proposal, "Apply now", sign out → proposals again; the «تخصيص الصفحة الرئيسية» panel at 390px (every
  family and line listed with a switch, buttons ≥ 40px, nothing sticking out): آل محمود dragged first by its handle (and ↓ / ▲),
  آل عالم off, one of its lines on, آل عالم on again (nothing left behind), آل عيد switched off → nothing committed until «حفظ», then
  ONE commit of config.json only (`{hiddenTrees, order}`, no `shownBridges`), the page follows at once at the same scroll position with
  the focus back on the button, the keeper's phone shows آل محمود although it remembered آل عالم from an earlier tap, the lines naming
  آل عيد go with it, and a visitor loading that config sees آل محمود first (and shown first on the phone) and no آل عيد; signed out in
  another tab, «حفظ» keeps the panel and its changes and says so (cleared on signing in again); «إلغاء» discards; the #/admin "Home page" card opens
  the same panel, and showing all in the original order drops "home"; «إخفاء الكنية» from the edit form
  removes the kunya from the person's page and card), and that there are no console errors.
