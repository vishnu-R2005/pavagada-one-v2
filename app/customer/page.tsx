import {Thumbnail} from '../ProductPhoto';
import Inbox from '../Inbox';
import {cookies} from 'next/headers';
import {cookieName} from '../session';
import {review,history} from '../../db/shop.mjs';
import {Quantity,Summary,Orders,Checkout} from './basket';
import type {Row} from '@libsql/client';
import {redirect} from 'next/navigation';
import {database,currentRole} from '../session';
import {signOut} from '../actions';
import {catalog} from '../../db/catalog.mjs';
import styles from './store.module.css';
type Params=Record<string,string|string[]|undefined>;
const money=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:0});
const clean=(v:Params[string])=>typeof v==='string'?v.trim().slice(0,80):'';
function symbol(label:string){
  const icons:[RegExp,string][]=[
    [/milk|dairy/i,'🥛'],[/rice/i,'🍚'],[/tea|coffee/i,'☕'],[/bread|bakery/i,'🍞'],
    [/tomato/i,'🍅'],[/onion/i,'🧅'],[/vegetable/i,'🥕'],[/fruit/i,'🍎'],
    [/snack/i,'🍿'],[/egg/i,'🥚'],[/grocery|groceries|staples/i,'🌾']
  ];
  return icons.find(([match])=>match.test(label))?.[1]??'🛍️';
}
export default async function Store({searchParams}:{searchParams:Promise<Params>}){
  const role=await currentRole();
  if(role!=='customer')redirect(role?'/'+role:'/');
  const raw=await searchParams;
  const q=clean(raw.q),category=clean(raw.category),shop=clean(raw.shop);
  const url=(c:string,s:string)=>'/customer?'+new URLSearchParams({q,category:c,shop:s});
  const db=database();
  const view=clean(raw.view);
  const token=(await cookies()).get(cookieName)?.value;
  const [basket,orders,data]=await Promise.all([
   review(db,token),view==='orders'?history(db,token):Promise.resolve([]),
   ['cart','orders'].includes(view)?Promise.resolve(null):catalog(db,{q,category,shop}).catch(()=>null)
  ]).finally(()=>db.close());
  const filtered=Boolean(q||category||shop);
  return <div className={styles.store}>
    <header><a href="/customer" className="brand"><span>1</span>Pavagada One</a>
      <form action={signOut}><button>Sign out</button></form></header>
    <div className={styles.wrap}><Inbox/>
      <nav className={styles.links} aria-label="Customer navigation"><a href="/customer" aria-current={!["cart","orders"].includes(view)?"page":undefined}>Shop</a><a href="/customer?view=cart" aria-current={view==="cart"?"page":undefined}>Cart ({basket.count})</a><a href="/customer?view=orders" aria-current={view==="orders"?"page":undefined}>Orders</a></nav>
      {raw.error&&<p role="alert">{clean(raw.error)}</p>}
      {view==='orders'?<Orders orders={orders} placed={clean(raw.placed)}/>:view==='cart'?<Checkout basket={basket} area={clean(raw.area)} selected={clean(raw.address)} edit={clean(raw.edit)}/>:<>
      <div className={styles.hero}>
        <svg viewBox="0 0 400 156" aria-hidden="true"><circle cx="293" cy="68" r="52" fill="#ffbd45"/><path fill="#31816a" d="M0 114L70 89 140 80 213 44 245 55 330 120 400 90V156H0Z"/><path fill="#123e38" d="M0 77L85 100 144 71 195 59V34H205V42H222V34H232V60L300 94 400 116V156H0Z"/><path fill="#fff5d8" d="M41 156V95H154V156H133V118H110V156Z"/><path fill="#ff865b" d="M20 101L40 70H156L175 101Z"/><path fill="#ffedcb" d="M50 101L62 70H79L75 101ZM105 101L102 70H121L131 101Z"/><path fill="#12453f" d="M54 115h42v29H54z"/></svg>
        <small>PAVAGADA • KARNATAKA</small>
        <h1>Your local<br/>market.</h1>
        <form role="search" action="/customer">
          {shop&&<input type="hidden" name="shop" value={shop}/>}
          {category&&<input type="hidden" name="category" value={category}/>}
          <input type="search" name="q" aria-label="Search shops and products" maxLength={80} placeholder="Search items" defaultValue={q}/>
          <button>Search</button>
        </form>
      </div>
      {!data?<p role="alert">The catalog could not load. <a href="/customer">Try again</a></p>:<>
      <h2>Categories</h2>
      <nav aria-label="Categories">
        <a href={url('',shop)} aria-current={!category?'page':undefined}>All</a>
        {data.groups.map((c:Row)=><a key={String(c.id)} href={url(String(c.id),shop)} aria-current={category===String(c.id)?'page':undefined}>{String(c.name)}</a>)}
      </nav>
      {filtered&&<p>{q&&<>Results for “{q}” · </>}<a href="/customer">Clear filters</a></p>}
      <h2>Local shops</h2>
      {data.stores.length?<div className={styles.grid}>{data.stores.map((s:Row)=>
        <a key={String(s.id)} aria-current={shop===String(s.id)?'page':undefined} href={url(category,String(s.id))}>
          <b><i aria-hidden="true">{String(s.name).trim().slice(0,1).toUpperCase()}</i>{String(s.name)}</b><span>{shop===String(s.id)?'Selected':'Browse →'}</span></a>)}</div>:
        <article><b>{filtered?'No matching shops':'Shops are coming to Pavagada'}</b>
        <p>{filtered?'Try a different name or category.':'Local shops will appear here once approved.'}</p></article>}
      {(data.stores.length>0||shop)&&<><h2>Products</h2>
      {basket.count>0&&<p>Shopping at {String(basket.items[0].store)} · One shop per order</p>}
      <div className={styles.products}>{data.items.map((i:Row)=><article key={String(i.id)}>
        <div aria-hidden="true" className={styles.tile}><Thumbnail revision={String(i.photo??'')} fallback={symbol(String(i.name)+' '+String(i.category))}/></div>
        <small>{String(i.category??'Local goods')}</small>
        <b>{String(i.name)}</b><p>{String(i.store)}</p>
        <strong>{money.format(Number(i.price_paise)/100)}</strong>
        <span className={Number(i.stock)>0?styles.stock:styles.sold}>{Number(i.stock)>0?'In stock':'Out of stock'}</span>
        <Quantity id={Number(i.id)} n={Number(basket.items.find((x:Row)=>x.id===i.id)?.quantity??0)} stock={Number(i.stock)} back={url(category,shop)}/></article>)}</div>
      {!data.items.length&&<p>No products available for this selection.</p>}</>}
      </>}
    <Summary basket={basket}/></>}
    </div></div>
}
