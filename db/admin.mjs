import {writePhoto} from './photos.mjs';
import {createHash} from 'node:crypto';
const rows=async(db,sql,...args)=>(await db.execute({sql,args})).rows;
async function admin(db,token){
 const [user]=await rows(db,`SELECT p.id FROM profiles p JOIN sessions s ON s.profile_id=p.id
 WHERE p.role='admin' AND s.expires>? AND s.token_hash=?`,Date.now(),createHash('sha256').update(token||'').digest('hex'));
 if(!user)throw Error('Admin required');
 return user.id;
}
const views={
 Users:["customer","merchant","rider","admin"],
 Shops:["pending","open","closed"],
 Payouts:["blocked","fee_due","fee_sent","set_earnings","payable","awaiting_rider","complete"],
 Activity:["merchant","rider","shop","verify","flag","resolve"],
 Orders:["active","flagged","placed","accepted","ready","picked_up","delivered","cancelled"],
 Cash:["handover","receipt","review","verified","missing","mismatch"]
};
const accountList="SELECT id,phone,role state,phone searchable FROM profiles";
const shopList=`SELECT s.id,s.name,p.phone,s.owner_id,
 (SELECT json_group_array(json_object('name',substr(key,length('delivery:'||s.id||':')+1),'km',value)) FROM settings
  WHERE key LIKE 'delivery:'||s.id||':%') areas,
 CASE WHEN s.approved=0 THEN 'pending' WHEN EXISTS(SELECT 1 FROM settings WHERE key='closed:'||s.id)
 THEN 'closed' ELSE 'open' END state,s.name||' '||p.phone searchable
 FROM shops s JOIN profiles p ON p.id=s.owner_id`;
const orderList=`SELECT o.id,s.name,o.status,o.customer_id,d.rider_id,EXISTS(SELECT 1 FROM support_flags WHERE order_id=o.id) flagged,c.*,o.fee_paise,o.created_at,
 s.name||' customer '||o.customer_id||' rider '||coalesce(d.rider_id,'') searchable,
 (SELECT SUM(quantity*unit_paise) FROM order_items WHERE order_id=o.id) items
 FROM orders o JOIN shops s ON s.id=o.shop_id LEFT JOIN deliveries d ON d.order_id=o.id
 LEFT JOIN cash_settlements c ON c.order_id=o.id`;
const cashList=`SELECT *,CASE WHEN collected_paise IS NULL THEN 'missing'
 WHEN items IS NULL OR shop_paise<>items OR collected_paise<>items+fee_paise THEN 'mismatch'
 WHEN verified_at IS NOT NULL THEN 'verified' WHEN merchant_confirmed_at IS NOT NULL THEN 'review'
 WHEN handed_over_at IS NOT NULL THEN 'receipt' ELSE 'handover' END cash_state
 FROM (${orderList}) WHERE status='delivered'`;
const payoutList=`SELECT x.*,a.fee_sent,a.fee_received,a.earnings,a.paid,a.acknowledged,
 CASE WHEN x.flagged OR x.cash_state!='verified' THEN 'blocked'
 WHEN x.fee_paise>0 AND a.fee_sent IS NULL THEN 'fee_due'
 WHEN x.fee_paise>0 AND a.fee_received IS NULL THEN 'fee_sent'
 WHEN a.earnings IS NULL THEN 'set_earnings' WHEN a.paid IS NULL THEN 'payable'
 WHEN a.acknowledged IS NULL THEN 'awaiting_rider' ELSE 'complete' END state
 FROM (${cashList}) x LEFT JOIN rider_accounts a ON a.order_id=x.id`;
const queries={
 Payouts:payoutList,
 Activity:"SELECT id,actor_id,target_id,action state,created_at,action||' '||target_id||' by '||actor_id searchable FROM admin_activity",
 Users:accountList,Shops:shopList,Orders:`SELECT *,status state FROM (${orderList})`,Cash:`SELECT *,cash_state state FROM (${cashList})`};

export async function overview(db,token,params={}){
 await admin(db,token);
 const view=typeof params.view==='string'&&Object.hasOwn(views,params.view)?params.view:'Orders';
 const options=views[view];
 const filter=options.includes(params.filter)?params.filter:'';
 const search=String(params.q??'').trim().slice(0,80);
 const condition=filter==='active'?"state NOT IN ('delivered','cancelled')":filter==='flagged'?'flagged=1':"(?='' OR state=?)";
 const where=` FROM (${queries[view]}) WHERE ${condition}
 AND (?='' OR CAST(id AS TEXT)=? OR instr(lower(searchable),lower(?))>0)`;
 const args=[...(['active','flagged'].includes(filter)?[]:[filter,filter]),search,search.replace(/^#/,''),search];
 const [stats]=await rows(db,`SELECT
 (SELECT COUNT(*) FROM profiles) users,
 (SELECT COALESCE(SUM(earnings),0) FROM rider_accounts WHERE paid IS NULL) payable,
 (SELECT COALESCE(SUM(earnings),0) FROM rider_accounts WHERE paid IS NOT NULL) paid,
 (SELECT COALESCE(SUM(amount_paise),0) FROM payment_events WHERE kind='fee_received') fees,
 (SELECT COUNT(*) FROM support_flags) flags,
 (SELECT COUNT(*) FROM orders WHERE status='delivered') delivered,
 (SELECT COUNT(*) FROM orders WHERE status='cancelled') cancelled,
 (SELECT COALESCE(SUM(collected_paise),0) FROM cash_settlements) collected,
 (SELECT COALESCE(SUM(shop_paise),0) FROM cash_settlements WHERE verified_at IS NOT NULL) verified,
 (SELECT COUNT(*) FROM shops WHERE approved=0) pending,
 (SELECT COUNT(*) FROM orders WHERE status NOT IN ('delivered','cancelled')) active,
 (SELECT COALESCE(SUM(shop_paise),0) FROM cash_settlements WHERE verified_at IS NULL) unsettled`);
 const [count]=await rows(db,'SELECT COUNT(*) total'+where,...args);
 const pages=Math.max(1,Math.ceil(Number(count.total)/20));
 const page=Math.min(pages,Math.max(1,parseInt(params.page,10)||1));
 const records=await rows(db,'SELECT *'+where+' ORDER BY id DESC LIMIT 20 OFFSET ?',...args,(page-1)*20);
 let events=[];
 if(records.length&&(view==='Orders'||view==='Cash'||view==='Payouts')){
  events=await rows(db,`SELECT order_id,actor_id,event,created_at FROM order_events
   WHERE order_id IN (${records.map(()=>'?').join(',')}) ORDER BY id`,...records.map(row=>row.id));
 }
 if(view==='Payouts'&&records.length){
  const payments=await rows(db,`SELECT order_id,actor_id,kind event,amount_paise,created_at FROM payment_events
   WHERE order_id IN (${records.map(()=>'?').join(',')}) ORDER BY rowid`,...records.map(r=>r.id));
  events.push(...payments);
 }
 return {stats,view,options,filter,search,page,pages,total:count.total,records,events};
}
export async function approve(db,token,action,id){
 const tx=await db.transaction('write');
 try{
  const actor=await admin(tx,token);
  let changed;
  if(action==='flag'){
   changed=await rows(tx,'INSERT OR IGNORE INTO support_flags(order_id,actor_id) SELECT id,? FROM orders WHERE id=? RETURNING order_id',actor,id);
  }else if(action==='resolve'){
   changed=await rows(tx,'DELETE FROM support_flags WHERE order_id=? RETURNING order_id',id);
  }else if(action==='merchant'||action==='rider'){
   changed=await rows(tx,`UPDATE profiles SET role=? WHERE id=? AND role='customer'
    AND NOT EXISTS(SELECT 1 FROM orders WHERE customer_id=? AND status NOT IN ('cancelled','delivered')) RETURNING id`,action,id,id);
   if(changed.length)await rows(tx,'DELETE FROM sessions WHERE profile_id=?',id);
  }else if(action==='shop'){
   changed=await rows(tx,"UPDATE shops SET approved=1 WHERE id=? AND approved=0 AND owner_id IN (SELECT id FROM profiles WHERE role='merchant') RETURNING id",id);
  }else if(action==='verify'){
   changed=await rows(tx,`UPDATE cash_settlements SET verified_at=CURRENT_TIMESTAMP
    WHERE order_id=? AND NOT EXISTS(SELECT 1 FROM support_flags WHERE order_id=cash_settlements.order_id) AND verified_at IS NULL AND handed_over_at IS NOT NULL AND merchant_confirmed_at IS NOT NULL
    AND EXISTS(SELECT 1 FROM orders o JOIN deliveries d ON d.order_id=o.id
      WHERE o.id=cash_settlements.order_id AND o.status='delivered' AND d.delivered_at IS NOT NULL
      AND collected_paise=shop_paise+o.fee_paise
      AND shop_paise=(SELECT SUM(quantity*unit_paise) FROM order_items WHERE order_id=o.id)) RETURNING order_id`,id);
   if(changed.length)await rows(tx,"INSERT INTO order_events(order_id,actor_id,event) VALUES(?,?,'cash_verified')",id,actor);
  }
  if(!changed?.length)throw Error('Unavailable');
  await rows(tx,'INSERT INTO admin_activity(actor_id,action,target_id) VALUES(?,?,?)',actor,action,id);
  await tx.commit();
 }catch(e){if(!tx.closed)await tx.rollback();throw e}
}

export async function serviceArea(db,token,id,area,km,remove=false){
 const tx=await db.transaction('write');
 try{
  const actor=await admin(tx,token);
  const name=String(area).trim().normalize('NFC');
  if(!/^[1-9]\d*$/.test(id)||!name||name.length>64||/[:\x00-\x1f]/.test(name))throw Error('Invalid area');
  if(!remove&&(!/^\d{1,2}(\.\d{1,2})?$/.test(km)||Number(km)<=0||Number(km)>20))throw Error('Invalid distance');
  const [shop]=await rows(tx,'SELECT id FROM shops WHERE id=? AND approved=1',id);
  if(!shop)throw Error('Shop approval required');
  const key='delivery:'+shop.id+':'+name;
  if(remove){
   const removed=await rows(tx,'DELETE FROM settings WHERE key=? RETURNING key',key);
   if(!removed.length)throw Error('Missing area');
  }else{
   await rows(tx,'INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',key,String(Number(km)));
  }
  await rows(tx,'INSERT INTO area_log(actor,shop,area,km) VALUES(?,?,?,?)',actor,shop.id,name,remove?null:km);
  await tx.commit();
 }catch(err){if(!tx.closed)await tx.rollback();throw err}
}

// Product management is scoped to the selected shop, including on writes.
export async function inventory(db,token,shop){
 await admin(db,token);
 const [store]=await rows(db,'SELECT id,name FROM shops WHERE id=?',shop);
 if(!store)return null;
 const [products,categories]=await db.batch([
  {sql:'SELECT *, (SELECT revision FROM product_photos WHERE product_id=products.id) photo FROM products WHERE shop_id=? ORDER BY name,id',args:[store.id]},
  'SELECT id,name FROM categories ORDER BY name'
 ],'read');
 return {store,products:products.rows,categories:categories.rows};
}

export async function saveProduct(db,token,input){
 const tx=await db.transaction('write');
 try{
  await admin(tx,token);
  const {shop,id,action,price,stock,category}=input;
  const name=String(input.name??'').trim();
  const validId=v=>/^[1-9]\d*$/.test(v);
  if(!validId(shop)||!(await rows(tx,'SELECT id FROM shops WHERE id=?',shop)).length)throw Error('shop');
  if(action!=='add'){
   if(!validId(id))throw Error('id');
   const [current]=await rows(tx,'SELECT * FROM products WHERE shop_id=? AND id=?',shop,id);
   if(!current||JSON.stringify([current.name,current.category_id,current.price_paise,current.stock])!==input.version)throw Error('stale');
  }
  if(action==='remove'){
   const deleted=await rows(tx,`DELETE FROM products WHERE shop_id=? AND id=?
    AND NOT EXISTS(SELECT 1 FROM order_items WHERE product_id=?)
    AND NOT EXISTS(SELECT 1 FROM cart_items WHERE product_id=?) RETURNING id`,shop,id,id,id);
   if(!deleted.length)throw Error('linked');
  }else{
   if(!['add','edit'].includes(action)||name.length<2||name.length>100||
    !/^\d{1,7}(\.\d{1,2})?$/.test(price)||Number(price)<=0||!/^\d{1,6}$/.test(stock))throw Error('invalid');
   if(category&&(!validId(category)||!(await rows(tx,'SELECT id FROM categories WHERE id=?',category)).length))throw Error('category');
   const values=[name,category||null,Math.round(Number(price)*100),Number(stock),shop];
   let productId=id;
   if(action==='add')productId=(await rows(tx,'INSERT INTO products(name,category_id,price_paise,stock,shop_id) VALUES(?,?,?,?,?) RETURNING id',...values))[0].id;
   else await rows(tx,'UPDATE products SET name=?,category_id=?,price_paise=?,stock=? WHERE shop_id=? AND id=?',...values,id);
   await writePhoto(tx,productId,input);
  }
  await tx.commit();
 }catch(err){if(!tx.closed)await tx.rollback();throw err}
}
