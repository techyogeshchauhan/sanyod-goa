import type en from '../en';
import auth from './auth.json';
import common from './common.json';
import courses from './courses.json';
import health from './health.json';
import layout from './layout.json';
import payments from './payments.json';
import programs from './programs.json';
import shop from './shop.json';
import topics from './topics.json';

// The type makes a text missing in Hindi a compile error; tests/unit/i18n.test.ts checks the rest.
const hi: typeof en = { auth, common, courses, health, layout, payments, programs, shop, topics };
export default hi;
export { default as messages } from './messages.json';
