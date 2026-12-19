import type {Row} from '@libsql/client';
import {recordPayment,PaymentError} from '../../db/payments.mjs';
import Inbox from '../Inbox';
import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import {revalidatePath} from 'next/cache';
import {database,currentRole,cookieName} from '../session';
import {signOut} from '../actions';
import {riderDashboard,riderAction,RiderError} from '../../db/rider.mjs';
import css from './rider.module.css';
const money=(x:unknown)=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2}).format(Number(x)/100);
async function update(form:FormData){
 'use server';
 const action=String(form.get('action')),order=String(form.get('order')??'');
 const db=database();let message='';
 try{if(action==='fee_sent'||action==='acknowledged'){
  await recordPayment(db,(await cookies()).get(cookieName)?.value,action,order);
 }else await riderAction(db,(await cookies()).get(cookieName)?.value,action,order,String(form.get('cash')??''))}
 catch(e){message=e instanceof RiderError||e instanceof PaymentError?e.message:'Unable to update delivery.'}
 finally{db.close()}
 revalidatePath('/rider');revalidatePath('/customer');revalidatePath('/merchant');
 redirect('/rider'+(message?'?error='+encodeURIComponent(message):'?saved=1'));
}
export default async function Rider({searchParams}:{searchParams:Promise<{error?:string,saved?:string}>}){
 const role=await currentRole();if(role!=='rider')redirect(role?'/'+role:'/');
 const db=database();const token=(await cookies()).get(cookieName)?.value;
 const data=await riderDashboard(db,token).finally(()=>db.close());
 const q=await searchParams;
 const sums=(test:(r:Row)=>boolean,key:string)=>(data.history as Row[]).filter(test).reduce((sum,r)=>sum+Number(r[key]??0),0);
 const form=(action:string,id?:unknown,label?:string)=><form action={update}>
 <input type="hidden" name="order" value={String(id??'')}/>{action==='deliver'&&<label>Cash collected (INR)<input required type="number" inputMode="decimal" min="0" step="0.01" name="cash"/></label>}<button name="action" value={action}>{label??action}</button></form>;
 return <div className={css.shell}>
 <header><a href="/rider" className="brand"><span>1</span>Pavagada One</a><form action={signOut}><button>Sign out</button></form></header><Inbox/>
 <section className={css.hero}><small>DELIVERY PARTNER</small><h1>{data.online?'You are online':'Ready to deliver?'}</h1><p>{String(data.rider.phone)} · {data.active.length} active / {data.available.length} available</p>
 {form(data.online?'offline':'online',undefined,data.online?'Go offline':'Go online')}</section>
 {q.error&&<p role="alert" className={css.alert}>{q.error.slice(0,160)}</p>}
 {q.saved&&<p role="status">Delivery updated successfully.</p>}
 <nav aria-label="Rider shortcuts"><a href="#active">Active ({data.active.length})</a><a href="#available">Available</a><a href="#earnings">Earnings</a></nav>
 <div className={css.routes}><section id="active"><div className={css.heading}><h2>My active deliveries</h2><a href="/rider">Refresh</a></div>
 {!data.active.length&&<article>No active deliveries yet.</article>}
 {(data.active as Row[]).map(o=><article key={String(o.id)}><small>ORDER #{String(o.id)} · {o.status==='ready'?'GO TO SHOP':'ON THE WAY'}</small>
 <h3>{String(o.shop)}</h3><p>Pickup: {String(o.shop_contact??o.shop)}</p><h3>Collect {money(o.due)} in cash</h3><p>Deliver to: {String(o.address_snapshot)}</p><p>Delivery fee: {money(o.fee_paise)}</p>
 {form(o.status==='ready'?'pickup':'deliver',o.id,o.status==='ready'?'Confirm pickup':'Confirm cash and delivery')}
 </article>)}</section>
 <section id="available"><h2>Available orders</h2><p>First rider to accept gets the order. Go online to accept.</p>
 {!data.available.length&&<article>No orders ready for pickup.</article>}
 {(data.available as Row[]).map(o=><article key={String(o.id)}><small>ORDER #{String(o.id)}</small><h3>{String(o.shop)}</h3>
 <p>Delivery fee: {money(o.fee_paise)}</p>
 {data.online?form('claim',o.id,'Accept delivery'):<p>Go online to accept this order.</p>}</article>)}</section>
 </div><section id="earnings"><h2>Delivery history</h2><div className={css.stats}><article><small>Completed</small><strong>{data.history.length}</strong></article>
 <article><small>Delivery fees (indicative)</small><strong>{money((data.history as Row[]).reduce((n:number,o:Row)=>n+Number(o.fee_paise),0))}</strong></article></div>
 <h2>My earnings</h2>
 <div className={css.stats}>
 <article>Approved and unpaid<strong>{money(sums(r=>!r.paid,'earnings'))}</strong></article>
 <article>Confirm receipt<strong>{money(sums(r=>!!r.paid&&!r.acknowledged,'earnings'))}</strong></article>
 <article>Received<strong>{money(sums(r=>!!r.acknowledged,'earnings'))}</strong></article>
 <article>Fees to return<strong>{money(sums(r=>!r.fee_sent,'fee_paise'))}</strong></article>
 </div><p>Return delivery fees to the admin separately. Confirm payments only after receiving them.</p>
 {(data.history as Row[]).map(o=><article key={String(o.id)}>Order #{String(o.id)} · Delivered · {money(o.fee_paise)}
 {o.shop_paise!=null&&<p>{String(o.shop)} | Shop share {money(o.shop_paise)}</p>}
 {o.shop_paise!=null&&(o.handed_over_at?<small>Handover recorded</small>:form('handover',o.id,'Confirm cash given to shop'))}{o.flagged?<p>Under review</p>:!o.verified_at?<p>Waiting for shop cash verification</p>:
 !o.fee_sent&&Number(o.fee_paise)>0?form('fee_sent',o.id,'I gave the admin '+money(o.fee_paise)):
 !o.fee_received&&Number(o.fee_paise)>0?<p>Waiting for admin fee receipt</p>:
 o.earnings==null?<p>Earnings awaiting approval</p>:<><p>Earnings {money(o.earnings)}</p>
 {o.acknowledged?<strong>Received</strong>:o.paid?form('acknowledged',o.id,'I received '+money(o.earnings)):<p>Approved, awaiting payment</p>}</>}
 </article>)}</section>
 </div>;
}
