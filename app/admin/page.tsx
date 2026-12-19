import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import {revalidatePath} from 'next/cache';
import {database,currentRole,cookieName} from '../session';
import {signOut} from '../actions';
import {overview,approve} from '../../db/admin.mjs';
import css from '../rider/rider.module.css';
import type {Row} from '@libsql/client';

const money=(v:unknown)=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(Number(v)/100);
async function update(form:FormData){
 'use server';
 const db=database();
 let ok=false;
 try{
  await approve(db,(await cookies()).get(cookieName)?.value,String(form.get('action')),String(form.get('id')));
  ok=true;
 }catch{ok=false}finally{db.close()}
 revalidatePath('/admin');
 redirect(ok?'/admin?saved=1':'/admin?error=1');
}
export default async function Admin({searchParams}:{searchParams:Promise<{saved?:string,error?:string}>}){
 if(await currentRole()!=='admin')redirect('/');
 const db=database();
 const data=await overview(db,(await cookies()).get(cookieName)?.value).finally(()=>db.close());
 const q=await searchParams;
 const button=(id:unknown,action:string,label:string)=><form action={update}>
 <input type="hidden" name="id" value={String(id)}/><button name="action" value={action}>{label}</button></form>;
 return <main className={css.shell}>
 <header><b>Pavagada One / Admin</b><form action={signOut}><button>Sign out</button></form></header>
 {q.error&&<p role="alert">Unable to approve. Check the order, open deliveries or current role.</p>}
 {q.saved&&<p role="status">Saved successfully.</p>}
 <section><h2>Shop approvals</h2>{!data.shops.length&&<p>No shops waiting.</p>}
 {(data.shops as Row[]).map(s=><article key={String(s.id)}><h3>{String(s.name)}</h3><p>Owner {String(s.phone)}</p>{button(s.id,'shop','Approve shop')}</article>)}</section>
 <details><summary>Partner account approvals</summary><p>Verify identity offline first. Approval replaces customer access and signs the user out.</p>
 {(data.users as Row[]).map(u=><details key={String(u.id)}><summary>#{String(u.id)} / {String(u.phone)}</summary>
 {button(u.id,'rider','Approve as rider')}{button(u.id,'merchant','Approve as merchant')}</details>)}</details>
 <section><h2>Orders and cash</h2>{!data.orders.length&&<p>No orders yet.</p>}
 {(data.orders as Row[]).map(o=><article key={String(o.id)}><small>#{String(o.id)} / {String(o.status)}</small>
 <h3>{String(o.name)}</h3><p>Items {money(o.items)} + delivery {money(o.fee_paise)}</p>
 {o.rider_id!=null&&<p>Rider #{String(o.rider_id)}</p>}
 {o.collected_paise!=null&&<><p>Collected {money(o.collected_paise)} / Shop {money(o.shop_paise)}</p>
 {o.verified_at?'Verified':o.merchant_confirmed_at?button(o.id,'verify','Verify cash settlement'):o.handed_over_at?'Awaiting merchant receipt':'Awaiting rider handover'}</>}</article>)}</section>
 </main>;
}
