import { madeUpFamiliesKeepEveryRule } from './home-tree-madeup.mjs';
import { seededFamily } from './home-tree-helpers.mjs';

madeUpFamiliesKeepEveryRule('random families', seededFamily, 12, [[{}, 'ar', 'phone'], [{ wives: true, daughters: true }, 'en', 'phone']]);
