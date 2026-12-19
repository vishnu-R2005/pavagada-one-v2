// Run after npm run build. Uses only synthetic accounts and a temporary local database.
import {spawn,execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import assert from 'node:assert/strict';
import {connect,migrate} from '../db/client.mjs';
import {authenticate} from '../db/auth.mjs';
import {createServer} from 'node:net';
const roles=['customer','merchant','rider','admin'];
const temp=process.argv[2]==='--seed'?process.argv[3]:mkdtempSync(join(tmpdir(),'one-smoke-'));
const url='file:'+join(temp,'test.db');
if(process.argv[2]==='--seed'){
const tokens=[];
const db=connect(url);
try{
 await migrate(db);
 for(const role of roles){
  const phone='900000000'+tokens.length;
  tokens.push(await authenticate(db,'register',phone,'temporary smoke test'));
  await db.execute({sql:'UPDATE profiles SET role=? WHERE phone=?',args:[role,phone]});
 }
 await db.batch([
  "INSERT INTO shops(id,owner_id,name,approved) VALUES(1,2,'Demo shop',1)",
  "INSERT INTO categories VALUES(1,'Groceries'),(2,'Fruit and vegetables'),(3,'Dairy'),(4,'Beverages')",
  "INSERT INTO products VALUES(1,1,4,'Tea',1250,2),(2,1,3,'Milk',2900,3),(3,1,1,'Premium long grain basmati rice',51000,0),(4,1,2,'Tomatoes',3500,10)",
  "INSERT INTO addresses VALUES(1,1,'Sample house, main street')",
  "INSERT INTO settings VALUES('delivery:1:Town','2')",
  "INSERT INTO carts VALUES(1,1,1)",
  "INSERT INTO cart_items VALUES(1,1,1,1)",
  "INSERT INTO orders(id,customer_id,shop_id,address_snapshot,fee_paise,status) VALUES(1,1,1,'Sample',1000,'delivered')",
  "INSERT INTO order_items VALUES(1,1,1,1,1250)",
  "INSERT INTO deliveries VALUES(1,3,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)",
  "INSERT INTO cash_settlements VALUES(1,2250,1250,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)"
 ],'write');
}finally{db.close()}
console.log(JSON.stringify(tokens));
process.exit(0);
}
const tokens=JSON.parse(execFileSync(process.execPath,[process.argv[1],'--seed',temp],{encoding:'utf8'}));
const listener=createServer().listen(0,'127.0.0.1');
await once(listener,'listening');
const port=String(listener.address().port);
await new Promise(resolve=>listener.close(resolve));
const child=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p',port],{
 env:{...process.env,ACCEPT_ORDERS:'true',TURSO_DATABASE_URL:url,TURSO_AUTH_TOKEN:'',NODE_ENV:'production'},stdio:'inherit'});
const get=(path,token)=>fetch('http://127.0.0.1:'+port+'/'+path,{redirect:'manual',signal:AbortSignal.timeout(8000),headers:token?{cookie:'po_session='+token}:{}});
try{
 for(let i=0;i<50;i++){
  if(child.exitCode!==null)throw Error('Server stopped');
  try{if((await get('')).ok)break}catch{}
  await delay(200);
 }
 for(const [i,role] of roles.entries()){
  const response=await get(role,tokens[i]);
  assert.equal(response.status,200,role);
  const html=await response.text();
  assert.doesNotMatch(html,/Ordering is closed during testing|NEXT_HTTP_ERROR_FALLBACK|data-dgst=/);
  if(i===2){assert.match(html,/My active deliveries/);assert.match(html,/I gave the admin/)}
  if(i===0)assert.match(await (await get('customer?view=orders',tokens[i])).text(),/Paid in cash/);
  if(i===3){
   assert.match(html,/Orders and cash/);
   for(const view of ['Orders','Cash','Payouts','Shops','Users','Activity']){
    const res=await get('admin?view='+view,tokens[i]);
    assert.equal(res.status,200);
    const body=await res.text();
    assert.match(body,/Reset filters/);
    assert.doesNotMatch(body,/data-dgst=/);
    if(view==='Payouts')assert.match(body,/Record offline exchanges/);
    if(view==='Users')assert.match(body,/Approve partner access/);
   }
  }
  for(const token of [null,...tokens.filter(t=>t!==tokens[i])]){
   const denied=await get(role,token);
   assert.ok([303,307,308,403,404].includes(denied.status),role+' unauthorized '+denied.status);
  }
  console.log(role,'passed, including signed-out and three wrong roles');
 }
 if(process.argv.includes('--layout')){
  const {checkLayout}=await import('./layout.mjs');
  await checkLayout('http://127.0.0.1:'+port,tokens);
 }
 if(process.argv.includes('--journey')){
  const {journey}=await import('./journey.mjs');
  await journey('http://127.0.0.1:'+port,tokens);
 }
}finally{
 if(child.exitCode===null){const end=once(child,'exit');child.kill();await end}
 rmSync(temp,{recursive:true,force:true,maxRetries:4,retryDelay:200});
}
