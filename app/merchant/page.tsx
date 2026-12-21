import {OrderTimeline,statusText} from '../OrderTimeline';
import ProductPhoto,{Thumbnail} from '../ProductPhoto';
import {PhotoError} from '../../db/photos.mjs';
import Inbox from '../Inbox';
import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import {revalidatePath} from 'next/cache';
import type {Row} from '@libsql/client';
import {database,currentRole,cookieName} from '../session';
import {signOut} from '../actions';
import {dashboard,manage,MerchantError} from '../../db/merchant.mjs';
import css from './merchant.module.css';

const money=(x:unknown)=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:0}).format(Number(x)/100);
const date=(o:Row)=>new Date(String(o.created_at).replace(' ','T')+'Z').toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'});
const url=(shop:string,tab:string)=>'/merchant?'+new URLSearchParams({shop,tab});
async function submit(form:FormData){
 'use server';
 const db=database();
 const input:Record<string,string>={};
 form.forEach((v,k)=>{if(typeof v==='string')input[k]=v});
 let target=url(String(input.shop),String(input.tab));
 try{
  const id=await manage(db,(await cookies()).get(cookieName)?.value,input);
  target=url(String(id),String(input.tab))+'&saved=1';
 }catch(e){
  target+='&error='+encodeURIComponent(e instanceof MerchantError||e instanceof PhotoError?e.message:'Unable to save. Refresh and try again.');
 }finally{db.close()}
 revalidatePath('/admin/products');
 revalidatePath('/merchant');
 revalidatePath('/customer');
 redirect(target);
}
export default async function Merchant({searchParams}:{searchParams:Promise<Record<string,string>>}){
 const role=await currentRole();
 if(role!=='merchant')redirect(role?'/'+role:'/');
 const q=await searchParams;
 const db=database();
 const token=(await cookies()).get(cookieName)?.value;
 const {shop,shops,products,categories,orders}:{shop:Row,shops:Row[],products:Row[],categories:Row[],orders:Row[]}=await dashboard(db,token,q.shop).finally(()=>db.close());
 const id=String(shop?.id??'');
 const tab=['Products','Sales'].includes(q.tab)?q.tab:'Orders';
 const active=orders.filter(o=>['placed','accepted','ready'].includes(String(o.status)));
 const delivered=orders.filter(o=>o.status==='delivered');
 const fields=(item:unknown='')=><><input type="hidden" name="shop" value={id}/><input type="hidden" name="tab" value={tab}/><input type="hidden" name="id" value={String(item)}/></>;
 const product=(p?:Row)=><form action={submit}>
  {fields(p?.id)}
  <input type="hidden" name="oldStock" value={String(p?.stock??'')}/>
  <input type="hidden" name="oldPrice" value={String(p?.price_paise??'')}/>
  <label>Product name<input name="name" required minLength={2} maxLength={100} defaultValue={String(p?.name??'')}/></label>
  <label>Category<select name="category" defaultValue={String(p?.category_id??'')}><option value="">Uncategorised</option>
  {categories.map(c=><option key={String(c.id)} value={String(c.id)}>{String(c.name)}</option>)}</select></label>
  <div className={css.pair}><label>Price (₹)<input name="price" type="number" required min="0.01" max="9999999.99" step="0.01" defaultValue={p?Number(p.price_paise)/100:''}/></label>
  <label>Stock<input name="stock" type="number" required min="0" max="999999" defaultValue={String(p?.stock??'')}/></label></div>
  <ProductPhoto key={String(p?.photo??'empty')} revision={String(p?.photo??'')}/>
  <button name="action" value="product">{p?'Save changes':'Add product'}</button>
  {p&&<details><summary>Remove product</summary><button formNoValidate className={css.danger} name="action" value="remove">Confirm removal</button></details>}
 </form>;
 return <div className={css.shell}>
 <header><a className="brand" href="/merchant"><span>1</span>Pavagada One</a><form action={signOut}><button>Sign out</button></form></header><Inbox/>
 {shops.length>1&&<nav>{shops.map(s=><a key={String(s.id)} href={url(String(s.id),tab)} aria-current={s.id===shop.id?'page':undefined}>{String(s.name)}</a>)}</nav>}
 {q.error?<p role="alert">{String(q.error).slice(0,120)}</p>:q.saved?<p role="status">Changes saved</p>:null}
 {shop&&<>
 <div className={css.hero}>
 <small>MERCHANT · {!shop.approved?'PENDING APPROVAL':shop.closed?'CLOSED':'OPEN'}</small>
 <h1>{String(shop.name)}</h1><div className={css.metrics}><span>{active.length} active orders</span><span>{products.length} products</span></div><p>{String(shop.contact??'')}</p>
 {shop.approved?<form action={submit}>{fields()}<button name="action" value={shop.closed?'open':'close'}>{shop.closed?'Open shop':'Close shop'}</button></form>:<p>You can prepare your products while waiting for approval.</p>}
 </div>
 <nav aria-label="Shop management">{['Orders','Products','Sales'].map(t=><a key={t} aria-current={tab===t?'page':undefined} href={url(id,t)}>{t}{t==='Orders'?' · '+active.length:''}</a>)}</nav>
 {tab==='Orders'?<>
 <div className={css.row}><h2>Order queue</h2><a href={url(id,tab)}>Refresh</a></div>
 {!active.length&&<article>No orders waiting for you.</article>}
 {active.map(o=><article key={String(o.id)}>
 <small>#{String(o.id)} · {o.status==='placed'?'NEW':o.status==='accepted'?'ACCEPTED':'READY FOR PICKUP'}</small>
 <h3>{String(o.items)}</h3><p>{date(o)} · Items {money(o.amount)}</p>
 <OrderTimeline order={o}/>
 {o.status!=='ready'&&<form className={css.row} action={submit}>{fields(o.id)}
 {o.status==='placed'?<><button name="action" value="accept">Accept</button><button className={css.danger} name="action" value="reject">Reject</button></>:<button name="action" value="ready">Ready for pickup</button>}</form>}
 </article>)}
 <h2>Past orders</h2>
 {orders.filter(o=>!active.includes(o)).map(o=><article key={String(o.id)}>#{String(o.id)} · {statusText(o)} · {money(o.amount)}<p>{String(o.items)} · {date(o)}</p><OrderTimeline order={o}/></article>)}
 </>:tab==='Products'?<>
 <h2>Inventory</h2><details open={!products.length}><summary>+ New product</summary>{product()}</details>
 {products.map(p=><details key={String(p.id)}><summary><Thumbnail revision={String(p.photo??'')}/> {String(p.name)} · {money(p.price_paise)} · {Number(p.stock)?String(p.stock)+' left':'Out of stock'}</summary>{product(p)}</details>)}
 </>:<>
 <h2>Sales & cash</h2>
 <div className={css.pair}><article>Delivered sales<b>{money(delivered.reduce((n,o)=>n+Number(o.amount),0))}</b></article>
 <article>Verified cash<b>{money(delivered.reduce((n,o)=>n+(o.verified_at?Number(o.shop_paise):0),0))}</b></article></div>
 <p>All time · Item sales exclude delivery fees. Cash shows the shop share.</p>
 {!delivered.length&&<article>No delivered orders yet.</article>}
 {delivered.map(o=><article key={String(o.id)}><small>#{String(o.id)} · {o.verified_at?'Verified':o.merchant_confirmed_at?'Merchant confirmed':o.handed_over_at?'Handed over':o.shop_paise!=null?'Awaiting handover':'No settlement recorded'}</small>
 <h3>Sales {money(o.amount)}</h3>{o.shop_paise!=null&&<p>Shop share {money(o.shop_paise)} · Collected {money(o.collected_paise)}</p>}<p>Ordered {date(o)}</p>{!!o.handed_over_at&&!o.merchant_confirmed_at&&<form action={submit}>{fields(o.id)}<button name="action" value="receipt">Confirm receipt of {money(o.shop_paise)}</button></form>}</article>)}
 </>}
 </>}
 <details open={!shop}><summary>Register shop</summary><form action={submit}>{fields()}
 <label>Shop name<input required name="name" minLength={2} maxLength={80}/></label>
 <label>Shop address<input required name="address" minLength={6} maxLength={200}/></label>
 <label>Mobile number<input required name="phone" type="tel" pattern="[6-9][0-9]{9}"/></label>
 <button name="action" value="register">Submit for approval</button></form></details>
 </div>
}
