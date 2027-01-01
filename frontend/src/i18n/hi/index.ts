import type en from '../en';
import about from './about.json';
import auth from './auth.json';
import common from './common.json';
import courses from './courses.json';
import health from './health.json';
import home from './home.json';
import layout from './layout.json';
import payments from './payments.json';
import programs from './programs.json';
import shop from './shop.json';
import spirituality from './spirituality.json';
import topics from './topics.json';
import videos from './videos.json';

// The type makes a text missing in Hindi a compile error; tests/unit/i18n.test.ts checks the rest.
const hi: typeof en = { about, auth, common, courses, health, home, layout, payments, programs, shop, spirituality, topics, videos };
export default hi;
export { default as messages } from './messages.json';
