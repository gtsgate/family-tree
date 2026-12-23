import { realTreesKeepEveryRule } from './home-tree-screens.mjs';
import { scaleOf } from '../js/views/tree-layout.js';

// A phone fits every tree to the width of its card: how big its names are then, at the least, for آل عالم, آل محمود and «شجرة
// السادة آل البيت» with each set of options (OPTION_SETS). Node measures text by a rough width for each letter: in the browser
// they are a little bigger. A layout that makes the names smaller must say why here: with few names on a tree its crown is a
// round one, not as narrow as it could be (آل عالم, men only: 1.29 in the browser, 1.34 with a narrow one).
const least = {
  ar: [[1.17, 1.08, 0.97, 0.94, 0.91, 0.91, 0.93, 0.87], [1.15, 0.97, 1.06, 0.89, 1.02, 0.85, 0.91, 0.87], Array(8).fill(0.85)],
  en: [[1.19, 1.12, 0.95, 0.89, 0.87, 0.89, 0.86, 0.89], [1.14, 0.88, 0.96, 0.84, 0.91, 0.83, 0.95, 0.84], Array(8).fill(0.72)],
};
realTreesKeepEveryRule('phone', { least, scaleOf });
