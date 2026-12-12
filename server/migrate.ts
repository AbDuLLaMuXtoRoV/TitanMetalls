/**
 * Brings the database up to date. Imported for its effect, before anything that reads the
 * database at start-up (the page renderer builds the published content as it loads).
 */
import { migrate } from './db.ts';

const applied = migrate();
if (applied.length) console.log(`[db] applied migrations: ${applied.join(', ')}`);
