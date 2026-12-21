import {writePhoto} from './photos.mjs';
import {cancelPlaced,timelineSQL} from './orders.mjs';
import {createHash} from 'node:crypto';
export class MerchantError extends Error {}
function requireThat(ok,message='Refresh the dashboard and try again.'){
 if(!ok)throw new MerchantError(message);
}
const rows=async(db,sql,...args)=>(await db.execute({sql,args})).rows;
async function owner(db,token){
 const digest=createHash('sha256').update(token||'').digest('hex');
 const [user]=await rows(db,"SELECT profile_id FROM sessions JOIN profiles ON id=profile_id WHERE token_hash=? AND expires>? AND role='merchant'",digest,Date.now());
 requireThat(user,'Sign in with a merchant account.');
 return user.profile_id;
}
export async function dashboard(db,token,selected){
 const uid=await owner(db,token);
 const shops=await rows(db,`SELECT s.*,c.value closed,d.value contact FROM shops s
 LEFT JOIN settings c ON c.key='closed:'||s.id
 LEFT JOIN settings d ON d.key='contact:'||s.id WHERE owner_id=? ORDER BY s.id`,uid);
 const shop=shops.find(s=>String(s.id)===selected)??shops[0];
 if(!shop)return {shops,shop,products:[],categories:[],orders:[]};
 const [products,categories,orders]=await db.batch([
  {sql:'SELECT *, (SELECT revision FROM product_photos WHERE product_id=products.id) photo FROM products WHERE shop_id=? ORDER BY name',args:[shop.id]},
  'SELECT * FROM categories ORDER BY name',
  {sql:`SELECT o.id,o.status,${timelineSQL},o.created_at,group_concat(i.quantity||' × '||p.name,', ') items,
   sum(i.unit_paise*i.quantity) amount,c.collected_paise,c.shop_paise,c.handed_over_at,c.merchant_confirmed_at,c.verified_at
   FROM orders o JOIN order_items i ON i.order_id=o.id JOIN products p ON p.id=i.product_id
   LEFT JOIN cash_settlements c ON c.order_id=o.id WHERE o.shop_id=? GROUP BY o.id ORDER BY o.id DESC`,args:[shop.id]}
 ],'read');
 return {shops,shop,products:products.rows,categories:categories.rows,orders:orders.rows};
}
export async function manage(db,token,input){
 const tx=await db.transaction('write');
 const run=(sql,...args)=>rows(tx,sql,...args);
 const {action,id}=input;
 let shop=input.shop;
 try{
  const uid=await owner(tx,token);
  const name=String(input.name??'').trim();
  if(action==='register'){
   const address=String(input.address??'').trim(),phone=String(input.phone??'').trim();
   requireThat(name.length>=2&&name.length<=80&&address.length>=6&&address.length<=200&&/^[6-9]\d{9}$/.test(phone),'Check shop name, address and mobile number.');
   requireThat(!(await run('SELECT 1 FROM shops WHERE owner_id=? AND name=? COLLATE NOCASE',uid,name)).length,'This shop is already registered.');
   const [s]=await run('INSERT INTO shops(owner_id,name) VALUES(?,?) RETURNING id',uid,name);
   shop=String(s.id);
   await run("INSERT INTO settings VALUES(?,?),(?,'1')",'contact:'+shop,address+' · '+phone,'closed:'+shop);
  }else{
   const [s]=await run('SELECT * FROM shops WHERE owner_id=? AND id=?',uid,shop);
   requireThat(s&&String(s.id)===shop,'Shop unavailable.');
   if(action==='open'||action==='close'){
    if(action==='open'){
     requireThat(s.approved,'Wait for shop approval.');
     requireThat((await run("SELECT 1 FROM settings WHERE key LIKE ? AND CAST(value AS REAL)>0 AND CAST(value AS REAL)<=20 LIMIT 1",'delivery:'+shop+':%')).length,'Ask the admin to add a delivery area first.');
     await run('DELETE FROM settings WHERE key=?','closed:'+shop);
    }else await run("INSERT OR REPLACE INTO settings VALUES(?,'1')",'closed:'+shop);
   }else if(action==='product'){
    requireThat(name.length>=2&&name.length<=100&&/^\d{1,7}(\.\d{1,2})?$/.test(input.price)&&Number(input.price)>0&&/^\d{1,6}$/.test(input.stock),'Check product name, price and whole-unit stock.');
    const values=[name,input.category||null,Math.round(Number(input.price)*100),Number(input.stock)];
    let productId=id;
    if(id){
     const updated=await run('UPDATE products SET name=?,category_id=?,price_paise=?,stock=? WHERE id=? AND shop_id=? AND stock=? AND price_paise=? RETURNING id',...values,id,shop,input.oldStock,input.oldPrice);
     requireThat(updated.length,'Stock or price changed. Review the latest values.');
    }else productId=(await run('INSERT INTO products(name,category_id,price_paise,stock,shop_id) VALUES(?,?,?,?,?) RETURNING id',...values,shop))[0].id;
    await writePhoto(tx,productId,input);
   }else if(action==='remove'){
    const removed=await run(`DELETE FROM products WHERE id=? AND shop_id=?
     AND NOT EXISTS(SELECT 1 FROM order_items WHERE product_id=?)
     AND NOT EXISTS(SELECT 1 FROM cart_items WHERE product_id=?) RETURNING id`,id,shop,id,id);
    requireThat(removed.length,'This item may be in a cart or order. Set stock to zero instead.');
   }else if(action==='receipt'){
    const changed=await run(`UPDATE cash_settlements SET merchant_confirmed_at=CURRENT_TIMESTAMP
     WHERE order_id=? AND handed_over_at IS NOT NULL AND merchant_confirmed_at IS NULL
     AND order_id IN (SELECT id FROM orders WHERE shop_id=? AND status='delivered') RETURNING order_id`,id,shop);
    requireThat(changed.length,'No pending receipt for this shop.');
    await run("INSERT INTO order_events(order_id,actor_id,event) VALUES(?,?,'cash_received')",id,uid);
   }else if(action==='reject'){
    requireThat(await cancelPlaced(tx,id,uid,shop),'Order already updated or unavailable.');
   }else{
    requireThat(['accept','ready'].includes(action));
    const next={accept:'accepted',ready:'ready'}[action];
    const changed=await run('UPDATE orders SET status=? WHERE id=? AND shop_id=? AND status=? RETURNING id',next,id,shop,action==='ready'?'accepted':'placed');
    requireThat(changed.length,'Order already updated or unavailable.');
    await run('INSERT INTO order_events(order_id,actor_id,event) VALUES(?,?,?)',id,uid,next);
   }
  }
  await tx.commit();
  return shop;
 }catch(e){if(!tx.closed)await tx.rollback();throw e}
}
