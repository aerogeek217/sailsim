// Which boat the tests sail. BOAT=laser node tools/test_tack.mjs ...  A Sunfish if nothing is said. Import this before anything else.
import { setBoat, KIND } from '../src/boat.js'; setBoat(process.env.BOAT || 'sunfish'); export { KIND };
