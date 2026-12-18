import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {connect,migrate} from '../db/client.mjs';
import {authenticate} from '../db/auth.mjs';
import {change,history} from '../db/shop.mjs';
import {manage,dashboard} from '../db/merchant.mjs';

test('order ownership, cancellation race, stock and shared timeline',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'orders-'));
 const url='file:'+join(dir,'test.db');
 const db=connect(url),second=connect(url);
 t.after(()=>{db.close();second.close();try{rmSync(dir,{recursive:true,force:true})}catch(e){if(!['EPERM','EBUSY'].includes(e.code))throw e}});
 await migrate(db);
 const signup=n=>authenticate(db,'register','900000000'+n,'example passphrase');
 const owner=await signup(1),buyer=await signup(2),other=await signup(3);
 await db.batch(["UPDATE profiles SET role='merchant' WHERE id=1","INSERT INTO shops VALUES(1,1,'Market',1)",
  "INSERT INTO products VALUES(1,1,NULL,'Rice',6500,5),(2,1,NULL,'Tea',1000,2)",
  "INSERT INTO orders(customer_id,shop_id,address_snapshot,fee_paise) VALUES(2,1,'Test address',500),(2,1,'Test address',500),(2,1,'Test address',500)",
  "INSERT INTO order_items VALUES(1,1,1,2,6000),(1,2,1,1,1000),(2,1,1,1,6000),(3,1,1,1,6000)",
  "INSERT INTO order_events(order_id,actor_id,event) SELECT id,2,'placed_cod' FROM orders"],'write');
 const cancel=(id,token=buyer)=>change(db,token,{action:'cancel',id});
 const merchant=(id,action)=>manage(second,owner,{action,id,shop:'1'});
 await assert.rejects(cancel('1',other),/cancellation/);
 await cancel('1');
 await assert.rejects(cancel('1'),/cancellation/);
 await assert.rejects(merchant('1','accept'));
 await merchant('2','accept');
 await assert.rejects(cancel('2'),/cancellation/);
 await merchant('2','ready');
 const race=await Promise.allSettled([cancel('3'),merchant('3','reject')]);
 assert.equal(race.filter(x=>x.status==='fulfilled').length,1);
 const orders=await history(db,buyer);
 assert.equal(orders[0].status,'cancelled');
 assert.equal(JSON.parse(orders[0].timeline).length,2);
 assert.equal(orders[2].total,13500);
 assert.equal(JSON.parse(orders[2].lines).length,2);
 const view=await dashboard(db,owner,'1');
 assert.deepEqual(view.products.map(p=>p.stock),[8,3]);
 assert.deepEqual(view.orders.map(o=>o.timeline),orders.map(o=>o.timeline));
 assert.deepEqual(JSON.parse(orders[1].timeline).map(e=>e.event),['placed_cod','accepted','ready']);
});
