import {recordPayment} from '../../db/payments.mjs';
import Inbox from '../Inbox';
import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import {revalidatePath} from 'next/cache';
import {database,currentRole,cookieName} from '../session';
import {signOut} from '../actions';
import {overview,approve,serviceArea} from '../../db/admin.mjs';
import css from './admin.module.css';
import type {Row} from '@libsql/client';

const money=(v:unknown)=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(Number(v)/100);
async function update(form:FormData){
 'use server';
 const db=database();
 let ok=false;
 try{
  const kind=String(form.get('action'));
  if(kind==='zone'||kind==='remove-zone'){
   await serviceArea(db,(await cookies()).get(cookieName)?.value,String(form.get('id')),String(form.get('area')??''),String(form.get('km')??''),kind==='remove-zone');
  }else if(['earnings','paid','fee_received'].includes(kind)){
   await recordPayment(db,(await cookies()).get(cookieName)?.value,kind,String(form.get('id')),String(form.get('amount')??''));
  }else await approve(db,(await cookies()).get(cookieName)?.value,String(form.get('action')),String(form.get('id')));
  ok=true;
 }catch{ok=false}finally{db.close()}
 revalidatePath('/admin');
 const back=url(String(form.get('view')),String(form.get('filter')),String(form.get('q')),Number(form.get('page')));
 redirect(back+(ok?'&saved=1':'&error=1'));
}
type Params=Record<string,string|undefined>;
const url=(view:string,filter='',q='',page=1)=>'/admin?'+new URLSearchParams({view,filter,q,page:String(page)});
const label=(s:unknown)=>String(s).replaceAll('_',' ');
const date=(s:unknown)=>new Date(String(s).replace(' ','T')+'Z').toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'});
export default async function Admin({searchParams}:{searchParams:Promise<Params>}){
 if(await currentRole()!=='admin')redirect('/');
 const q=await searchParams;
 const db=database();
 const data=await overview(db,(await cookies()).get(cookieName)?.value,q).finally(()=>db.close());
 const {stats,view,filter,search,page,pages}=data;
 const button=(id:unknown,action:string,title:string,area?:string)=><form action={update}>
 <input type="hidden" name="id" value={String(id)}/>
 {Object.entries({view,filter,q:search,page}).map(([k,v])=><input key={k} type="hidden" name={k} value={String(v)}/>)}
 {action==='zone'&&<><label>Village or area<input required name="area" maxLength={64}/></label>
 <label>Distance in km<input type="number" required min="0.01" max="20" step="0.01" inputMode="decimal" name="km"/></label></>}
 {area&&<input name="area" type="hidden" value={area}/>}
 {action==='earnings'&&<label>Agreed rider earnings (INR)<input name="amount" inputMode="decimal" type="number" step="0.01" min="0.01" required/></label>}
 <button name="action" value={action}>{title}</button></form>;
 const placeholder=view==='Activity'?'Action or ID':view==='Users'?'Phone or user ID':view==='Shops'?'Shop, phone or ID':'Shop or order ID';
 return <div className={css.shell}>
 <header><a href="/admin" className="brand"><span>1</span>Pavagada One</a><form action={signOut}><button>Sign out</button></form></header><Inbox/>
 <div className={css.hero}><small>ADMIN DASHBOARD</small><h1>Orders and cash</h1>
 <div className={css.metrics}>
 <a href={url('Orders','active')}>Active orders<strong>{String(stats.active)}</strong></a>
 <a href={url('Shops','pending')}>Pending shops<strong>{String(stats.pending)}</strong></a>
 <a href={url('Users')}>Accounts<strong>{String(stats.users)}</strong></a>
 <a href={url('Cash')}>Unverified shop cash<strong>{money(stats.unsettled)}</strong></a>
 </div></div>
 <details><summary>All-time report</summary>
 <p>{String(stats.delivered)} delivered / {String(stats.cancelled)} cancelled</p>
 <p>Cash collected {money(stats.collected)} / Verified shop share {money(stats.verified)}</p>
 <p>Delivery fees received {money(stats.fees)} / Rider pay due {money(stats.payable)} / Recorded paid {money(stats.paid)}</p>
 </details>
 <a href={url('Orders','flagged')}>Support flags ({String(stats.flags)})</a>
 <nav aria-label="Administration">{['Orders','Cash','Payouts','Shops','Users','Activity'].map(v=><a key={v} href={url(v)} aria-current={view===v?'page':undefined}>{v}</a>)}</nav>
 {q.error&&<p role="alert">Unable to save. Review the details, permissions and current status.</p>}
 {q.saved&&<p role="status">Saved successfully.</p>}
 {view==='Payouts'&&<p>Record offline exchanges only. Verify shop cash first. The rider returns the full delivery fee separately from their earnings.</p>}
 <form className={css.filters} method="get" action="/admin">
 <input type="hidden" name="view" value={view}/>
 <input type="search" name="q" aria-label={placeholder} placeholder={placeholder} defaultValue={search} maxLength={80}/>
 <select aria-label="Filter records" name="filter" defaultValue={filter}><option value="">All {view.toLowerCase()}</option>
 {data.options.map((v:string)=><option value={v} key={v}>{label(v)}</option>)}</select>
 <button>Search</button></form>
 <div className={css.row}><b>{String(data.total)} results</b><a href={url(view)}>Reset filters</a></div>
 {!data.records.length&&<article>No matching records.</article>}
 {(data.records as Row[]).map(r=><article key={String(r.id)}>
 <div className={css.row}><b>#{String(r.id)} / {String(r.name??r.phone??('Admin #'+String(r.actor_id)))}</b><em>{label(r.state)}</em></div>
 {view==='Activity'?<p>{date(r.created_at)} IST / {['merchant','rider'].includes(String(r.state))?'Account':r.state==='shop'?'Shop':'Order'} #{String(r.target_id)}</p>
 :view==='Users'?r.state==='customer'&&<details><summary>Approve partner access</summary>
 <p>Verify identity first. This replaces customer access and ends current sessions.</p>
 {button(r.id,'merchant','Approve as merchant')}{button(r.id,'rider','Approve as rider')}</details>
 :view==='Shops'?<><a href={'/admin/products?shop='+String(r.id)}>Manage products</a><p>Owner #{String(r.owner_id)} / {String(r.phone)}</p>
 {r.state==='pending'?button(r.id,'shop','Approve shop'):<details><summary>Delivery areas</summary>
 <p>Use distances from Pavagada Circle (Shani Mahatma Temple). INR 2 per km, up to 20 km. Save the same area name to update it.</p>
 {(JSON.parse(String(r.areas)) as {name:string,km:string}[]).map(z=><div key={z.name}>{z.name} / {z.km} km {button(r.id,'remove-zone','Remove area',z.name)}</div>)}
 {button(r.id,'zone','Save delivery area')}</details>}</>
 :<><p>{date(r.created_at)} IST / Customer #{String(r.customer_id)}{r.rider_id!=null?' / Rider #'+r.rider_id:''}</p>
 <p>Items {money(r.items)} + delivery {money(r.fee_paise)} = <b>{money(Number(r.items)+Number(r.fee_paise))}</b></p>
 {r.collected_paise!=null&&<p>Collected {money(r.collected_paise)} / Shop {money(r.shop_paise)}</p>}
 {view==='Payouts'&&<>
 {r.earnings!=null&&<p>Rider earnings <b>{money(r.earnings)}</b></p>}
 {r.state==='blocked'&&<p>Resolve support flags and verify shop cash before recording payments.</p>}
 {r.state==='fee_sent'&&button(r.id,'fee_received','Confirm fee received '+money(r.fee_paise))}
 {r.state==='set_earnings'&&button(r.id,'earnings','Approve earnings')}
 {r.state==='payable'&&<details><summary>Record rider payment</summary>{button(r.id,'paid','I paid the rider '+money(r.earnings))}</details>}
 {r.state==='awaiting_rider'&&<p>Payment recorded. Waiting for rider confirmation.</p>}
 </>}
 {view==='Cash'&&!r.flagged&&r.state==='review'&&button(r.id,'verify','Verify cash settlement')}
 {view==='Cash'&&['missing','mismatch'].includes(String(r.state))&&<p role="alert">Check the cash record against the order before settlement.</p>}
 {r.flagged?button(r.id,'resolve','Resolve support flag'):button(r.id,'flag','Flag for support')}
 <details><summary>Order history</summary>
 {(data.events as Row[]).filter(e=>e.order_id===r.id).map((e,i)=><p key={i}>{date(e.created_at)} / {label(e.event)} {e.amount_paise!=null&&money(e.amount_paise)} / Account #{String(e.actor_id)}</p>)}</details></>}
 </article>)}
 <footer>{page>1&&<a href={url(view,filter,search,page-1)}>Previous</a>} Page {page} of {pages} {page<pages&&<a href={url(view,filter,search,page+1)}>Next</a>}</footer>
 </div>;
}
