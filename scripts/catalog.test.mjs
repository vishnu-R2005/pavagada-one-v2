import {test} from 'node:test';
import assert from 'node:assert/strict';
import {connect,migrate} from '../db/client.mjs';
import {catalog} from '../db/catalog.mjs';
test('empty catalog, approvals, category, store and literal search',async t=>{
 const db=connect('file::memory:');t.after(()=>db.close());await migrate(db);
 assert.deepEqual(await catalog(db),{groups:[],stores:[],items:[]});
 await db.batch(["INSERT INTO profiles(phone) VALUES('test')","INSERT INTO categories VALUES(1,'Fruit'),(2,'Dairy')",
 "INSERT INTO shops VALUES(1,1,'Market',1),(2,1,'Hidden',0),(3,1,'Farm',1)",
 "INSERT INTO products VALUES(1,1,1,'Apple',100,1),(2,2,1,'Hidden apple',100,1),(3,3,2,'Milk',200,0)"],'write');
 for(const filter of [{q:'ApP'},{category:'1'},{shop:'1'},{q:'market'}])
   assert.deepEqual((await catalog(db,filter)).items.map(x=>x.name),['Apple']);
 assert.equal((await catalog(db,{q:'%'})).items.length,0);
 assert.equal((await catalog(db,{shop:'2'})).items.length,0);
 assert.equal((await catalog(db,{q:'milk'})).items[0].stock,0);
});
