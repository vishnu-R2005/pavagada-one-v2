import {OrderTimeline,statusText} from '../OrderTimeline';
import type {Row} from '@libsql/client';
import {mutate} from './mutate';
import DeliveryPin from './DeliveryPin';
import styles from './store.module.css';
const money=(n:number)=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:0}).format(n/100);
type Zone={area:string,km:number,fee:number};
type Basket={items:Row[],subtotal:number,count:number,revision:string,addresses:Row[],zones:Zone[]};
export function Quantity({id,n,stock,back}:{id:number,n:number,stock:number,back:string}){
 return <form action={mutate} className={styles.qty}>
  <input type="hidden" name="back" value={back}/><input type="hidden" name="id" value={id}/>
  {n>0&&<><button name="action" value="less" aria-label="Decrease quantity">−</button><b>{n}</b></>}
  <button name="action" value="add" disabled={stock<=n} aria-label={n?'Increase quantity':'Add to cart'}>{n?'+':'Add +'}</button>
  {n>0&&back.includes('view=cart')&&<button name="action" value="remove">Remove</button>}
 </form>
}
export function Summary({basket:b}:{basket:Basket}){
 if(!b.count)return null;
 return <a className={styles.bar} href="/customer?view=cart"><span>{b.count} {b.count===1?'item':'items'} · {money(b.subtotal)}</span>View cart →</a>
}
type Line={name:string,quantity:number,price:number};
export function Orders({orders,placed}:{orders:Row[],placed:string}){
 const done=orders.find(o=>String(o.id)===placed&&o.status==='placed');
 const active=orders.filter(o=>!['cancelled','delivered'].includes(String(o.status)));
 function card(o:Row){
  const lines:Line[]=JSON.parse(String(o.lines));
  return <article key={String(o.id)}>
   <small>#{String(o.id)} · {statusText(o)}</small>
   <b>{String(o.name)}</b>
   <p>{new Date(String(o.created_at).replace(' ','T')+'Z').toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'})}</p>
   <p>{String(o.address_snapshot)}</p>
   <ul className={styles.bill}>{lines.map((line,i)=><li key={i}><span>{line.quantity} × {line.name}</span><span>{money(line.price*line.quantity)}</span></li>)}
   <li><span>Delivery</span><span>{money(Number(o.fee_paise))}</span></li></ul>
   <strong>{o.status==='cancelled'?'No payment due':o.status==='delivered'?(Number(o.collected_paise)===Number(o.total)&&o.collected_paise!=null?'Paid in cash '+money(Number(o.total)):'Cash receipt under review'):money(Number(o.total))+' · Cash on delivery'}</strong>
   <OrderTimeline order={o}/>
   {o.status==='placed'&&<details className={styles.cancel}>
    <summary>Cancel order</summary>
    <p>You can cancel before the shop accepts. This cannot be undone.</p>
    <form action={mutate}>
     <input type="hidden" name="back" value="/customer?view=orders"/>
     <input type="hidden" name="id" value={String(o.id)}/>
     <button name="action" value="cancel">Confirm cancellation</button>
    </form>
   </details>}
  </article>
 }
 return <><h1>{done?'Order placed':'Your orders'}</h1>
 {done&&<p role="status">Order #{placed} was sent to {String(done.name)}. Pay {money(Number(done.total))} on delivery.</p>}
 {!orders.length?<p>No orders yet. <a href="/customer">Explore local shops</a></p>:<a href="/customer?view=orders">Refresh status</a>}
 {active.length>0&&<><h2>In progress</h2>{active.map(card)}</>}
 {orders.length>active.length&&<><h2>Past orders</h2>{orders.filter(o=>!active.includes(o)).map(card)}</>}
 </>
}
export function Checkout({basket:b,area,selected,edit}:{basket:Basket,area:string,selected:string,edit:string}){
 if(!b.count)return <><h1>Your cart is empty</h1><a href="/customer">Browse shops</a></>;
 const zone=b.zones.find(z=>z.area===area)??b.zones[0];
 const addr=b.addresses.find(a=>String(a.id)===selected)??b.addresses[0];
 const editing=b.addresses.find(a=>String(a.id)===edit);
 const link=(id:string,z=zone?.area??'')=>'/customer?view=cart&address='+id+'&area='+encodeURIComponent(z);
 const back=link(String(addr?.id??''));
 return <><h1>Your cart</h1><p>{String(b.items[0].store)} · One shop per order</p>
 <div className={styles.checkout}><div>
 {b.items.map(i=><article key={String(i.id)}><b>{String(i.name)}</b>
 <p>{money(Number(i.price_paise))} each · {money(Number(i.price_paise)*Number(i.quantity))}</p>
 <Quantity back={back} id={Number(i.id)} n={Number(i.quantity)} stock={Number(i.stock)}/></article>)}
 <h2>Delivery address</h2>
 {b.addresses.map(a=><article key={String(a.id)}>
 <b>{String(a.address)}</b>
 <form action={mutate} className={styles.qty}>
 <a href={link(String(a.id))}>{a===addr?'✓ Selected':'Use this'}</a>
 <a aria-label="Edit address" href={back+'&edit='+a.id}>Edit</a>
 <input type="hidden" name="back" value={back}/>
 <input type="hidden" name="id" value={String(a.id)}/><button name="action" value="delete">Delete</button>
 </form></article>)}
 <form key={edit} action={mutate}>
 <input type="hidden" name="back" value={link(String(editing?.id??''))}/>
 <input type="hidden" name="id" value={String(editing?.id??'')}/>
 <label>{editing?'Edit address':'New address'}<input name="address" defaultValue={String(editing?.address??'')} required minLength={6} maxLength={240} placeholder="House, street and village"/></label>
 <button name="action" value="save">{editing?'Update address':'Save address'}</button>
 </form></div>
 <div className={styles.review}><h2>Delivery area</h2>
 {zone?<><p>Choose the area matching your address. ₹2/km up to 20 km.</p>
 <nav>{b.zones.map(z=><a key={z.area} aria-current={z===zone?'page':undefined} href={link(String(addr?.id??''),z.area)}>{z.area} · {z.km} km</a>)}</nav></>:<p>Delivery rates are not available for this shop yet.</p>}
 <h2>Order total</h2><article>
 <p>Items · {money(b.subtotal)}</p>
 {zone&&<><p>Delivery · {money(zone.fee)}</p><strong>Pay on delivery · {money(b.subtotal+zone.fee)}</strong></>}
 {process.env.NODE_ENV==='production'&&process.env.ACCEPT_ORDERS!=='true'?<p role="status">Ordering is paused.</p>:addr&&zone?<form action={mutate}>
 <p>Deliver to {String(addr.address)}, {zone.area}</p>
 <input type="hidden" name="back" value={back}/>
 <input type="hidden" name="addressId" value={String(addr.id)}/>
 <input type="hidden" name="area" value={zone.area}/>
 <input type="hidden" name="revision" value={b.revision}/>
 <DeliveryPin key={String(addr.id)}/>
 <button name="action" value="place">Place cash order</button></form>:<p>Choose an address and delivery area to continue.</p>}
 </article></div></div></>
}
