import { madeUpFamiliesKeepEveryRule } from './home-tree-madeup.mjs';
import { ALL, mixedFamily, ancestorsFamily, forkedFamily } from './home-tree-helpers.mjs';

// (everything a real family has: ancestors with other children and wives beside the trunk, daughters with children of one
// husband or two, unknown mothers, long and missing names)
madeUpFamiliesKeepEveryRule('families with everything', mixedFamily, 14, [[ALL, 'ar', 'phone'], [ALL, 'en', 'half']]);
// (ancestors who have both a wife with children and children of no recorded mother, a brother or a daughter of several
// marriages, to people with long names, beside the trunk)
madeUpFamiliesKeepEveryRule('families with many beside the trunk', ancestorsFamily, 8, [[ALL, 'ar', 'phone'], [ALL, 'en', 'phone']]);
// (trunks that fork, and fork again)
madeUpFamiliesKeepEveryRule('families that fork', forkedFamily, 6, [[{}, 'ar', 'phone'], [ALL, 'en', 'wide']]);
