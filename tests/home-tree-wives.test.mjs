import { madeUpFamiliesKeepEveryRule } from './home-tree-madeup.mjs';
import { ALL, multiWifeFamily, manyWivesFamily } from './home-tree-helpers.mjs';

madeUpFamiliesKeepEveryRule('families of men with several wives', multiWifeFamily, 12, [[{ wives: true }, 'ar', 'phone'], [{ wives: true, daughters: true }, 'en', 'wide']]);
// (a man with three to six wives in the crown, a child of his of no recorded mother, many married sons without children)
madeUpFamiliesKeepEveryRule('families of a man with many wives', manyWivesFamily, 8, [[ALL, 'ar', 'phone'], [{ wives: true }, 'en', 'half']]);
