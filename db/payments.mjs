import {createHash} from 'node:crypto';
export class PaymentError extends Error {}
const check=(ok,message='Refresh the order and check the settlement stage.')=>{
 if(!ok)throw new PaymentError(message);
};
const roles={fee_sent:'rider',fee_received:'admin',earnings:'admin',paid:'admin',acknowledged:'rider'};
export async function recordPayment(db,token,kind,order,amount=''){
 check(Object.hasOwn(roles,kind)&&/^[1-9]\d*$/.test(String(order))&&Number.isSafeInteger(Number(order)));
 const tx=await db.transaction('write');
 const read=async(sql,...args)=>(await tx.execute({sql,args})).rows[0];
 try{
  const user=await read(`SELECT p.id,p.role FROM sessions s JOIN profiles p ON p.id=s.profile_id
   WHERE s.token_hash=? AND s.expires>?`,createHash('sha256').update(token||'').digest('hex'),Date.now());
  check(user?.role===roles[kind],'Access denied.');
  const row=await read(`SELECT o.fee_paise,d.rider_id,a.* FROM orders o
   JOIN deliveries d ON d.order_id=o.id JOIN cash_settlements c ON c.order_id=o.id
   LEFT JOIN rider_accounts a ON a.order_id=o.id
   WHERE o.id=? AND o.status='delivered' AND d.delivered_at IS NOT NULL AND c.verified_at IS NOT NULL
    AND c.collected_paise=c.shop_paise+o.fee_paise
    AND c.shop_paise=(SELECT SUM(quantity*unit_paise) FROM order_items WHERE order_id=o.id)
    AND NOT EXISTS(SELECT 1 FROM support_flags WHERE order_id=o.id)`,Number(order));
  check(row&&(user.role==='admin'||row.rider_id===user.id));
  check(row[kind]==null);
  let value=row.fee_paise;
  if(kind==='fee_received')check(row.fee_sent);
  if(kind==='earnings'){
   check(row.fee_received||row.fee_paise===0);
   check(typeof amount==='string'&&/^\d{1,8}(\.\d{1,2})?$/.test(amount),'Enter the agreed earnings in rupees.');
   const [whole,part='']=amount.split('.');
   value=Number(whole)*100+Number(part.padEnd(2,'0'));
   check(value>0,'Earnings must be positive.');
  }
  if(kind==='paid'||kind==='acknowledged'){
   check(row.earnings>0&&(kind==='paid'||row.paid));
   value=row.earnings;
  }
  await tx.execute({sql:'INSERT INTO payment_events(order_id,kind,actor_id,amount_paise) VALUES(?,?,?,?)',
   args:[Number(order),kind,user.id,value]});
  await tx.commit();
 }catch(err){if(!tx.closed)await tx.rollback();throw err}
}
