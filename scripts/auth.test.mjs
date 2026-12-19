import {test} from 'node:test';
import assert from 'node:assert/strict';
import {connect,migrate} from '../db/client.mjs';
import {authenticate,roleFor,logout,revokeAll} from '../db/auth.mjs';
test('customer registration, role changes, revocation and expiry',async t=>{
 const db=connect('file::memory:');t.after(()=>db.close());await migrate(db);
 const auth=(mode,p='example passphrase')=>authenticate(db,mode,'9000000000',p);
 const token=await auth('register');
 assert.equal(await roleFor(db,token),'customer');
 assert.equal(await auth('register'),null);
 assert.equal(await auth('login','incorrect password'),null);
 for(const role of ['merchant','admin','rider']){
  await db.execute({sql:'UPDATE profiles SET role=?',args:[role]});
  assert.equal(await roleFor(db,token),role);
 }
 await logout(db,token);assert.equal(await roleFor(db,token),null);
 const first=await auth('login'),second=await auth('login');
 await revokeAll(db,first);
 assert.equal(await roleFor(db,first),null);
 assert.equal(await roleFor(db,second),null);
 const fresh=await auth('login');assert.equal(await roleFor(db,fresh),'rider');
 await db.execute('UPDATE sessions SET expires=0');
 assert.equal(await roleFor(db,fresh),null);
});
