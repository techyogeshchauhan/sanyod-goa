import type en from '../en';
import common from './common.json';
import layout from './layout.json';

// The type makes a text missing in Hindi a compile error; tests/unit/i18n.test.ts checks the rest.
const hi: typeof en = { common, layout };
export default hi;
