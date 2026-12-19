import {createHash} from 'node:crypto';
const rows=async(db,sql,...args)=>(await db.execute({sql,args})).rows;
async function admin(db,token){
 const [user]=await rows(db,`SELECT p.id FROM profiles p JOIN sessions s ON s.profile_id=p.id
 WHERE p.role='admin' AND s.expires>? AND s.token_hash=?`,Date.now(),createHash('sha256').update(token||'').digest('hex'));
 if(!user)throw Error('Admin required');
 return user.id;
}
export async function overview(db,token){
 await admin(db,token);
 return {
 users:await rows(db,"SELECT id,phone FROM profiles WHERE role='customer' ORDER BY id DESC"),
 shops:await rows(db,"SELECT s.id,s.name,p.phone FROM shops s JOIN profiles p ON p.id=s.owner_id WHERE s.approved=0 AND p.role='merchant'"),
 orders:await rows(db,`SELECT o.id,s.name,o.status,d.rider_id,c.*,o.fee_paise,
 (SELECT SUM(quantity*unit_paise) FROM order_items WHERE order_id=o.id) items
 FROM orders o JOIN shops s ON s.id=o.shop_id LEFT JOIN deliveries d ON d.order_id=o.id
 LEFT JOIN cash_settlements c ON c.order_id=o.id ORDER BY o.id DESC`)
 };
}
export async function approve(db,token,action,id){
 const tx=await db.transaction('write');
 try{
  const actor=await admin(tx,token);
  let changed;
  if(action==='merchant'||action==='rider'){
   changed=await rows(tx,`UPDATE profiles SET role=? WHERE id=? AND role='customer'
    AND NOT EXISTS(SELECT 1 FROM orders WHERE customer_id=? AND status NOT IN ('cancelled','delivered')) RETURNING id`,action,id,id);
   if(changed.length)await rows(tx,'DELETE FROM sessions WHERE profile_id=?',id);
  }else if(action==='shop'){
   changed=await rows(tx,"UPDATE shops SET approved=1 WHERE id=? AND approved=0 AND owner_id IN (SELECT id FROM profiles WHERE role='merchant') RETURNING id",id);
  }else if(action==='verify'){
   changed=await rows(tx,`UPDATE cash_settlements SET verified_at=CURRENT_TIMESTAMP
    WHERE order_id=? AND verified_at IS NULL AND handed_over_at IS NOT NULL AND merchant_confirmed_at IS NOT NULL
    AND EXISTS(SELECT 1 FROM orders o JOIN deliveries d ON d.order_id=o.id
      WHERE o.id=cash_settlements.order_id AND o.status='delivered' AND d.delivered_at IS NOT NULL
      AND collected_paise=shop_paise+o.fee_paise
      AND shop_paise=(SELECT SUM(quantity*unit_paise) FROM order_items WHERE order_id=o.id)) RETURNING order_id`,id);
   if(changed.length)await rows(tx,"INSERT INTO order_events(order_id,actor_id,event) VALUES(?,?,'cash_verified')",id,actor);
  }
  if(!changed?.length)throw Error('Unavailable');
  await tx.commit();
 }catch(e){if(!tx.closed)await tx.rollback();throw e}
}
