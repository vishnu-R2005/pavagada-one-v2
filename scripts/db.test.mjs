import {test} from 'node:test';
import assert from 'node:assert/strict';
import {connect,migrate} from '../db/client.mjs';
test('foundation',async t=>{
 const db=connect('file::memory:');
 t.after(()=>db.close());
 const run=s=>db.execute(s);
 await migrate(db);
 await migrate(db);
 assert.equal((await run("SELECT name FROM sqlite_master WHERE type='table'")).rows.length,22);
 assert.equal((await run("SELECT count(*) n FROM rider_accounts")).rows[0].n,0);
 assert.equal((await run("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('admin_activity','support_flags')")).rows.length,2);
 await run("INSERT INTO profiles(phone) VALUES('test')");
 await run("INSERT INTO shops(owner_id,name) VALUES(1,'A'),(1,'B')");
 await run("INSERT INTO products(shop_id,name,price_paise,stock) VALUES(1,'Tea',500,3)");
 await run("INSERT INTO carts(customer_id,shop_id) VALUES(1,2)");
 await t.test('reject mixed shops',()=>assert.rejects(run("INSERT INTO cart_items VALUES(1,1,2,1)"),/FOREIGN KEY/));
 await t.test('reject negative stock',()=>assert.rejects(run("UPDATE products SET stock=-1"),/CHECK/));
 await t.test('valid cart',async()=>{
   await run("UPDATE carts SET shop_id=1");
   await run("INSERT INTO cart_items VALUES(1,1,1,2)");
   assert.equal((await run("SELECT quantity FROM cart_items")).rows[0].quantity,2);
 });
});
