import {cancelPlaced,timelineSQL} from './orders.mjs';
import {createHash} from 'node:crypto';
const hash=x=>createHash('sha256').update(x).digest('hex');
const rows=async(db,sql,...args)=>(await db.execute({sql,args})).rows;
export class CheckoutError extends Error {}
function check(value,message='Please reload and try again.'){
 if(!value)throw new CheckoutError(message);
}
// Straight-line radius from the confirmed Pavagada Circle pin by Shani Mahatma Temple.
export function withinRadius(pin){
 if(typeof pin!=='string'||pin.length>80)return false;
 const parts=pin.split(',').map(v=>v.trim());
 if(parts.length!==2||!parts.every(v=>/^-?\d+(?:\.\d+)?$/.test(v)))return false;
 const [lat,lon]=parts.map(Number);
 if(Math.abs(lat)>90||Math.abs(lon)>180)return false;
 const r=Math.PI/180;
 const a=Math.sin((lat-14.0982)*r/2)**2+
  Math.cos(lat*r)*Math.cos(14.0982*r)*Math.sin((lon-77.2807)*r/2)**2;
 return 12742.0176*Math.asin(Math.sqrt(a))<=20+1e-10;
}
async function customer(db,token){
 const [person]=await rows(db,"SELECT id FROM profiles JOIN sessions ON profiles.id=sessions.profile_id WHERE token_hash=? AND expires>? AND role='customer'",hash(token||''),Date.now());
 check(person,'Sign in as a customer to continue.');
 return person.id;
}
async function basket(db,id){
 const items=await rows(db,`SELECT p.id,p.name,p.price_paise,p.stock,c.shop_id,c.id cart_id,i.quantity,s.name store,s.approved, NOT EXISTS(SELECT 1 FROM settings WHERE key='closed:'||s.id) available
 FROM carts c JOIN cart_items i ON c.id=i.cart_id JOIN products p ON p.id=i.product_id JOIN shops s ON s.id=c.shop_id
 WHERE c.customer_id=? ORDER BY p.id`,id);
 const subtotal=items.reduce((n,i)=>n+i.quantity*i.price_paise,0);
 const count=items.reduce((n,i)=>n+i.quantity,0);
 return {items,subtotal,count};
}
export async function cart(db,token){return basket(db,await customer(db,token))}
async function details(db,id){
 const b=await basket(db,id);
 const addresses=await rows(db,'SELECT id,address FROM addresses WHERE customer_id=? ORDER BY id DESC',id);
 const zones=[];
 if(b.count){
  const prefix='delivery:'+b.items[0].shop_id+':';
  for(const z of await rows(db,'SELECT key,value FROM settings WHERE key LIKE ? ORDER BY key',prefix+'%')){
   const km=Number(z.value);
   if(Number.isFinite(km)&&km>0&&km<=20)zones.push({area:z.key.slice(prefix.length),km,fee:Math.round(km*200)});
  }
 }
 const revision=hash(JSON.stringify([b.items.map(x=>[x.id,x.quantity,x.price_paise,x.shop_id]),addresses,zones]));
 return {...b,addresses,zones,revision};
}
export async function review(db,token){return details(db,await customer(db,token))}
export async function change(db,token,input){
 const tx=await db.transaction('write');
 try{
  const user=await customer(tx,token);
  const run=(sql,...args)=>rows(tx,sql,...args);
  const {action}=input;
  let orderId;
  if(action==='cancel'){
   check(await cancelPlaced(tx,input.id,user),'This order is no longer available for cancellation.');
  }else if(action==='save'||action==='delete'){
   if(action==='delete')await run('DELETE FROM addresses WHERE customer_id=? AND id=?',user,input.id);
   else{
    const text=String(input.address??'').trim();
    check(text.length>=6&&text.length<=240,'Enter a full street address and landmark.');
    if(input.id)await run('UPDATE addresses SET address=? WHERE customer_id=? AND id=?',text,user,input.id);
    else await run('INSERT INTO addresses(customer_id,address) VALUES(?,?)',user,text);
   }
  }else if(action==='place'){
   const b=await details(tx,user);
   check(b.count&&input.revision===b.revision,'Your cart or delivery details changed. Review them again.');
   const address=b.addresses.find(a=>String(a.id)===input.addressId);
   const zone=b.zones.find(z=>z.area===input.area);
   check(withinRadius(input.pin),'Choose a delivery pin within 20 km of Pavagada Circle.');
   check(address&&zone,'Choose a saved address and a valid delivery area.');
   check(Number.isSafeInteger(b.subtotal+zone.fee)&&b.subtotal+zone.fee<=999999999999,'Order total exceeds cash collection limits.');
   const first=b.items[0];
   check(first.approved&&first.available,'This shop is unavailable.');
   const [order]=await run('INSERT INTO orders(customer_id,shop_id,address_snapshot,fee_paise) VALUES(?,?,?,?) RETURNING id',user,first.shop_id,address.address+', '+zone.area+' (pin '+input.pin.trim()+')',zone.fee);
   orderId=order.id;
   for(const item of b.items){
    const updated=await run('UPDATE products SET stock=stock-? WHERE id=? AND shop_id=? AND stock>=? RETURNING id',item.quantity,item.id,first.shop_id,item.quantity);
    check(updated.length,'Insufficient stock. Reduce the quantity in your cart.');
    await run('INSERT INTO order_items VALUES(?,?,?,?,?)',orderId,item.id,first.shop_id,item.quantity,item.price_paise);
   }
   await run("INSERT INTO order_events(order_id,actor_id,event) VALUES(?,?,'placed_cod')",orderId,user);
   await run('DELETE FROM cart_items WHERE cart_id=?',first.cart_id);
   await run('DELETE FROM carts WHERE customer_id=?',user);
  }else{
   check(['add','less','remove'].includes(action));
   const [product]=await run(`SELECT p.id,p.stock,p.shop_id,s.approved, NOT EXISTS(SELECT 1 FROM settings WHERE key='closed:'||s.id) available FROM products p JOIN shops s ON p.shop_id=s.id WHERE p.id=?`,input.id);
   check(product);
   const b=await basket(tx,user);
   const old=b.items.find(i=>i.id===product.id);
   if(action==='add'){
    check(product.available,"This shop is closed.");
    check(product.approved&&product.stock>(old?.quantity||0),'No more stock available.');
    check(!b.count||b.items[0].shop_id===product.shop_id,'One shop per order. Remove your current items before switching shops.');
    await run('INSERT INTO carts(customer_id,shop_id) VALUES(?,?) ON CONFLICT(customer_id) DO NOTHING',user,product.shop_id);
    await run('INSERT INTO cart_items SELECT id,?,shop_id,1 FROM carts WHERE customer_id=? ON CONFLICT(cart_id,product_id) DO UPDATE SET quantity=quantity+1',product.id,user);
   }else if(old){
    if(action==='less'&&old.quantity>1)await run('UPDATE cart_items SET quantity=quantity-1 WHERE cart_id=? AND product_id=?',old.cart_id,old.id);
    else{
     await run('DELETE FROM cart_items WHERE cart_id=? AND product_id=?',old.cart_id,old.id);
     if(b.items.length===1)await run('DELETE FROM carts WHERE customer_id=?',user);
    }
   }
  }
  await tx.commit();
  return orderId;
 }catch(e){if(!tx.closed)await tx.rollback();throw e}
}
export async function history(db,token){
 const user=await customer(db,token);
 return rows(db,`SELECT o.id,o.status,${timelineSQL},(SELECT collected_paise FROM cash_settlements WHERE order_id=o.id) collected_paise,o.address_snapshot,o.fee_paise,o.created_at,s.name,
 json_group_array(json_object('name',p.name,'quantity',i.quantity,'price',i.unit_paise)) lines,
 sum(i.quantity*i.unit_paise)+o.fee_paise total,sum(i.quantity) count
 FROM orders o JOIN order_items i ON o.id=i.order_id JOIN products p ON p.id=i.product_id JOIN shops s ON s.id=o.shop_id
 WHERE o.customer_id=? GROUP BY o.id ORDER BY o.id DESC`,user);
}
