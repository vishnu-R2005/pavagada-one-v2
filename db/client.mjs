import {createClient} from '@libsql/client';
import {readFileSync} from 'node:fs';
export function connect(url=process.env.TURSO_DATABASE_URL || 'file:local.db') {
  const local=url.startsWith('file:');
  if(!local && (!url.startsWith('libsql://') || !process.env.TURSO_AUTH_TOKEN))
    throw Error('Turso requires a libsql URL and token');
  return createClient({url,authToken:local?undefined:process.env.TURSO_AUTH_TOKEN});
}
export async function migrate(db) {
  await db.execute('PRAGMA foreign_keys=ON');
  const sql=readFileSync(new URL('./001.sql',import.meta.url),'utf8');
  await db.batch(sql.split(';').map(s=>s.trim()).filter(Boolean),'write');
}
