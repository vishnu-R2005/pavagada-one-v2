import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {connect,migrate} from '../db/client.mjs';
import {authenticate} from '../db/auth.mjs';

import {change} from '../db/shop.mjs';
import {manage} from '../db/merchant.mjs';

import {saveProduct,inventory} from '../db/admin.mjs';
test('admin inventory permissions, edits, stock conflicts and safe removal',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'admin-products-'));
 const db=connect('file:'+join(dir,'store.db'));
 t.after(()=>{db.close();try{rmSync(dir,{recursive:true,force:true})}catch(e){if(!['EPERM','EBUSY'].includes(e.code))throw e}});
 await migrate(db);
 const signup=n=>authenticate(db,'register','900000000'+n,'test merchant pass');
 const admin=await signup(1),owner=await signup(2),buyer=await signup(3);
 await db.batch(["UPDATE profiles SET role='admin' WHERE id=1","UPDATE profiles SET role='merchant' WHERE id=2"],'write');
 for(const name of ['Market','Second'])await manage(db,owner,{action:'register',name,address:'High street',phone:'9000000002'});
 const item={shop:'1',action:'add',name:'Tea',price:'12.50',stock:'3'};
 for(const token of [owner,buyer,'']){
  await assert.rejects(saveProduct(db,token,item));
  await assert.rejects(inventory(db,token,'1'));
 }
 const act=extra=>saveProduct(db,admin,{...item,...extra});
 await assert.rejects(act({price:'-1'}));
 await act({});
 const read=async()=> (await inventory(db,admin,'1')).products;
 const first={id:'1',version:JSON.stringify(['Tea',null,1250,3])};
 await assert.rejects(act({...first,action:'edit',shop:'2'}));
 await act({...first,action:'edit',price:'14',stock:'8',name:'Green tea'});
 assert.equal((await read())[0].price_paise,1400);
 await assert.rejects(act({...first,action:'edit'}),/stale/);
 await act({action:'remove',id:'1',version:JSON.stringify(['Green tea',null,1400,8])});
 assert.equal((await read()).length,0);
 await act({});
 await db.batch(["UPDATE shops SET approved=1","INSERT INTO settings VALUES('delivery:1:Town','2')"],'write');
 await manage(db,owner,{shop:'1',action:'open'});
 const id=String((await read())[0].id);
 await change(db,buyer,{action:'add',id});
 await assert.rejects(act({...first,id,action:'remove'}),/linked/);
});