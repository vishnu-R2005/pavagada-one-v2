import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {connect,migrate} from '../db/client.mjs';
import {authenticate} from '../db/auth.mjs';
import {change,review,history,withinRadius} from '../db/shop.mjs';
test('COD, stock rollback, isolation, address ownership and stale checkout',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'po-'));const db=connect('file:'+join(dir,'test.db'));t.after(async()=>{await db.close();try{rmSync(dir,{recursive:true,force:true,maxRetries:10,retryDelay:200})}catch(error){if(error.code!=='EPERM'&&error.code!=='EBUSY')throw error}});await migrate(db);
 const token=await authenticate(db,'register','9111111111','sample password');
 const other=await authenticate(db,'register','9222222222','sample password');
 const send=(action,id='1',extra={})=>change(db,token,{action,id,...extra});
 await db.batch(["INSERT INTO shops VALUES(1,1,'A',1),(2,1,'B',1)","INSERT INTO products VALUES(1,1,NULL,'Rice',1000,2),(2,1,NULL,'Tea',1250,2),(3,2,NULL,'Milk',300,1)","INSERT INTO settings VALUES('delivery:1:Town','3'),('delivery:1:Far','20.01')"],'write');
 await send('add');await send('add');await assert.rejects(send('add'),/stock/);
 await assert.rejects(send('add','3'),/One shop/);
 await send('less');await send('add','2');await send('remove','2');await send('add','2');
 await send('save','',{address:'Market road'});
 await change(db,other,{action:'delete',id:'1'});
 const b=await review(db,token);
 assert.equal(b.addresses.length,1);assert.equal(b.zones.length,1);
 const place=(area='Town',pin='14.1252,77.2807')=>send('place','',{pin,revision:b.revision,addressId:'1',area});
 await assert.rejects(place('Far'),/valid delivery area/);
 await assert.rejects(place('Town','14.3,77.2807'),/20 km/);
 await assert.rejects(place('Town',''),/20 km/);
 await db.execute('UPDATE products SET stock=0 WHERE id=2');
 await assert.rejects(place(),/stock/);
 assert.equal((await db.execute('SELECT stock FROM products WHERE id=1')).rows[0].stock,2);
 assert.equal((await history(db,token)).length,0);
 await db.execute('UPDATE products SET stock=2 WHERE id=2');
 await place();await assert.rejects(place());
 assert.equal((await history(db,token))[0].total,2850);
 assert.equal((await history(db,other)).length,0);
 assert.equal((await review(db,token)).count,0);
});

test('Pavagada Circle includes 20 km and excludes 20.01 km',()=>{
 for(const km of [-20.01,-20,0,20,20.01]){
  const latitude=14.0982+km/6371.0088*180/Math.PI;
  assert.equal(withinRadius(latitude+',77.2807'),Math.abs(km)<=20);
 }
 for(const pin of [undefined,'','14.0982,','91,77','14.0982,77.2807,0'])assert.equal(withinRadius(pin),false);
});
