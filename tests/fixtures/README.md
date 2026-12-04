# Test fixtures

`family.json`, `changelog.json` and `applied.json` are a frozen copy of `data/` taken on 2026-12-04, at revision 117.

The unit tests (`node --test`) and the e2e suite (`tests/e2e/smoke.mjs`) check this copy, not the live `data/`. The keeper edits `data/` every day, and those edits must never break a test that checks code.

The live data is still checked on every run:
- `scripts/validate-data.mjs`
- the "real data/family.json passes validateData" test in `tests/schema.test.mjs`

To refresh the copy (e.g. to test a new shape of data), copy the three files from `data/` and update the tests whose expectations follow the data.
