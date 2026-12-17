import {connect,migrate} from '../db/client.mjs';
const db=connect();
try {
  await migrate(db);
  console.log((await db.execute("SELECT name FROM sqlite_master WHERE type='table'")).rows);
} finally {db.close()}
