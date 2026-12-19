import {createHash} from 'node:crypto';
export class RiderError extends Error {}
const rows=async(db,sql,...args)=>(await db.execute({sql,args})).rows;
const ensure=(ok,message='Order changed. Refresh and try again.')=>{if(!ok)throw new RiderError(message)};
async function identity(db,token){
 const hash=createHash('sha256').update(token||'').digest('hex');
 const [r]=await rows(db,"SELECT p.id,p.phone FROM sessions s JOIN profiles p ON p.id=s.profile_id WHERE s.token_hash=? AND s.expires>? AND p.role='rider'",hash,Date.now());
 ensure(r,'Sign in with an approved rider account.');
 return r;
}
export async function riderDashboard(db,token){
 const rider=await identity(db,token);
 const [available,active,history,online]=await Promise.all([
 rows(db,`SELECT o.id,o.fee_paise,o.created_at,s.name shop,
 (SELECT value FROM settings WHERE key='contact:'||s.id) shop_contact
 FROM orders o JOIN shops s ON s.id=o.shop_id WHERE o.status='ready'
 AND NOT EXISTS(SELECT 1 FROM deliveries d WHERE d.order_id=o.id) ORDER BY o.created_at LIMIT 40`),
 rows(db,`SELECT o.id,o.status,o.address_snapshot,o.fee_paise,o.created_at,s.name shop,
 (SELECT value FROM settings WHERE key='contact:'||s.id) shop_contact,
 (SELECT SUM(quantity*unit_paise) FROM order_items WHERE order_id=o.id)+o.fee_paise due,
 d.picked_up_at FROM deliveries d JOIN orders o ON o.id=d.order_id JOIN shops s ON s.id=o.shop_id
 WHERE d.rider_id=? AND o.status IN ('ready','picked_up') ORDER BY o.id DESC`,rider.id),
 rows(db,`SELECT o.id,o.status,o.fee_paise,o.created_at,d.delivered_at,c.shop_paise,c.handed_over_at,c.verified_at,a.fee_sent,a.fee_received,a.earnings,a.paid,a.acknowledged,
 EXISTS(SELECT 1 FROM support_flags WHERE order_id=d.order_id) flagged,s.name shop FROM deliveries d
 LEFT JOIN rider_accounts a ON a.order_id=d.order_id LEFT JOIN cash_settlements c ON c.order_id=d.order_id
 JOIN orders o ON o.id=d.order_id JOIN shops s ON s.id=o.shop_id WHERE d.rider_id=? AND o.status='delivered' ORDER BY o.id DESC`,rider.id),
 rows(db,"SELECT value FROM settings WHERE key=?", 'rider-online:'+rider.id)
 ]);
 return {rider,available,active,history,online:online[0]?.value==='1'};
}
export async function riderAction(db,token,action,order,cash=''){
 const tx=await db.transaction('write');
 try{
  const rider=await identity(tx,token);
  if(action==='online'||action==='offline'){
   await tx.execute({sql:"INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",args:['rider-online:'+rider.id,action==='online'?'1':'0']});
  }else{
   ensure(Number.isSafeInteger(Number(order))&&Number(order)>0,'Invalid order.');
   const id=Number(order);
   if(action==='handover'){
    const changed=await rows(tx,`UPDATE cash_settlements SET handed_over_at=CURRENT_TIMESTAMP
      WHERE order_id=? AND handed_over_at IS NULL AND order_id IN
      (SELECT order_id FROM deliveries WHERE rider_id=? AND delivered_at IS NOT NULL) RETURNING order_id`,id,rider.id);
    ensure(changed.length,'No outstanding handover for this delivery.');
    await rows(tx,"INSERT INTO order_events(order_id,actor_id,event) VALUES(?,?,'cash_handed_over')",id,rider.id);
   }else if(action==='claim'){
    const [online]=await rows(tx,"SELECT value FROM settings WHERE key=?", 'rider-online:'+rider.id);
    ensure(online?.value==='1','Go online before accepting deliveries.');
    const inserted=await rows(tx,`INSERT INTO deliveries(order_id,rider_id)
      SELECT o.id,? FROM orders o WHERE o.id=? AND o.status='ready'
      AND NOT EXISTS(SELECT 1 FROM deliveries d WHERE d.order_id=o.id)
      RETURNING order_id`,rider.id,id);
    ensure(inserted.length,'Another rider has already accepted this order.');
    await rows(tx,'INSERT INTO order_events(order_id,actor_id,event) VALUES(?,?,?)',id,rider.id,'rider_assigned');
   }else if(action==='pickup'||action==='deliver'){
    const status=action==='pickup'?'ready':'picked_up',next=action==='pickup'?'picked_up':'delivered';
    const changed=await rows(tx,`UPDATE orders SET status=? WHERE id=? AND status=?
      AND EXISTS(SELECT 1 FROM deliveries WHERE order_id=orders.id AND rider_id=?)
      RETURNING id`,next,id,status,rider.id);
    ensure(changed.length,'Only the assigned rider can advance this order.');
    if(action==='deliver'){
     const [bill]=await rows(tx,`SELECT SUM(i.quantity*i.unit_paise) items,o.fee_paise fee
      FROM orders o JOIN order_items i ON i.order_id=o.id WHERE o.id=? GROUP BY o.id`,id);
     const total=Number(bill?.items)+Number(bill?.fee);
     ensure(Number.isSafeInteger(total)&&/^\d{1,10}(\.\d{1,2})?$/.test(cash)&&Math.round(Number(cash)*100)===total,'Enter the exact cash collected in rupees.');
     await rows(tx,'INSERT INTO cash_settlements(order_id,collected_paise,shop_paise) VALUES(?,?,?)',id,total,bill.items);
    }
    const column=action==='pickup'?'picked_up_at':'delivered_at';
    await rows(tx,`UPDATE deliveries SET ${column}=CURRENT_TIMESTAMP WHERE order_id=? AND rider_id=? AND ${column} IS NULL`,id,rider.id);
    await rows(tx,'INSERT INTO order_events(order_id,actor_id,event) VALUES(?,?,?)',id,rider.id,next);
   }else throw new RiderError('Unknown action.');
  }
  await tx.commit();
 }catch(e){if(!tx.closed)await tx.rollback();throw e}
}
