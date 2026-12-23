import { madeUpFamiliesKeepEveryRule } from './home-tree-madeup.mjs';
import { ALL, mixedFamily, ancestorsFamily, longLinesFamily } from './home-tree-helpers.mjs';

// (everything a real family has: ancestors with other children and wives beside the trunk, daughters with children of one
// husband or two, unknown mothers, long and missing names)
madeUpFamiliesKeepEveryRule('families with everything', mixedFamily, 14, [[ALL, 'ar', 'phone'], [ALL, 'en', 'half']]);
// (ancestors who have both a wife with children and children of no recorded mother, a brother or a daughter of several
// marriages, to people with long names, beside the trunk)
madeUpFamiliesKeepEveryRule('families with many beside the trunk', ancestorsFamily, 8, [[ALL, 'ar', 'phone'], [ALL, 'en', 'phone']]);
// (several sons with long lines, son after son, and lines that part in two again)
madeUpFamiliesKeepEveryRule('families of long lines', longLinesFamily, 8, [[{}, 'ar', 'phone'], [ALL, 'en', 'half']]);
