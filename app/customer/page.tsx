import type {Row} from '@libsql/client';
import {redirect} from 'next/navigation';
import {database,currentRole} from '../session';
import {signOut} from '../actions';
import {catalog} from '../../db/catalog.mjs';
import styles from './store.module.css';
type Params=Record<string,string|string[]|undefined>;
const money=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:0});
const clean=(v:Params[string])=>typeof v==='string'?v.trim().slice(0,80):'';
export default async function Store({searchParams}:{searchParams:Promise<Params>}){
  const role=await currentRole();
  if(role!=='customer')redirect(role?'/'+role:'/');
  const raw=await searchParams;
  const q=clean(raw.q),category=clean(raw.category),shop=clean(raw.shop);
  const url=(c:string,s:string)=>'/customer?'+new URLSearchParams({q,category:c,shop:s});
  const db=database();
  const data=await catalog(db,{q,category,shop}).catch(()=>null).finally(()=>db.close());
  const filtered=Boolean(q||category||shop);
  return <div className={styles.store}>
    <header><a href="/customer" className="brand"><span>1</span>Pavagada One</a>
      <form action={signOut}><button>Sign out</button></form></header>
    <div className={styles.wrap}>
      <div className={styles.hero}>
        <small>PAVAGADA • KARNATAKA</small>
        <h1>Shop close to home.</h1>
        <form role="search" action="/customer">
          <input name="q" aria-label="Search shops and products" maxLength={80} placeholder="Find a shop or product" defaultValue={q}/>
          <button>Search</button>
        </form>
      </div>
      {!data?<p role="alert">The catalog could not load. <a href="/customer">Try again</a></p>:<>
      <h2>Categories</h2>
      <nav aria-label="Categories">
        <a href={url('','')} aria-current={!category?'page':undefined}>All</a>
        {data.groups.map((c:Row)=><a key={String(c.id)} href={url(String(c.id),'')} aria-current={category===String(c.id)?'page':undefined}>{String(c.name)}</a>)}
      </nav>
      {filtered&&<p>{q&&<>Results for “{q}” · </>}<a href="/customer">Clear filters</a></p>}
      <h2>Local shops</h2>
      {data.stores.length?<div className={styles.grid}>{data.stores.map((s:Row)=>
        <a key={String(s.id)} aria-current={shop===String(s.id)?'page':undefined} href={url(category,String(s.id))}>
          <b>{String(s.name)}</b><span>{shop===String(s.id)?'Selected':'Browse →'}</span></a>)}</div>:
        <article><b>{filtered?'No matching shops':'Shops are coming to Pavagada'}</b>
        <p>{filtered?'Try a different name or category.':'Local shops will appear here once approved.'}</p></article>}
      {(data.stores.length>0||shop)&&<><h2>Products</h2>
      <div className={styles.grid}>{data.items.map((i:Row)=><article key={String(i.id)}>
        <small>{String(i.category??'Local goods')}</small>
        <b>{String(i.name)}</b><p>{String(i.store)}</p>
        <strong>{money.format(Number(i.price_paise)/100)}</strong>
        <span>{Number(i.stock)>0?'In stock':'Out of stock'}</span></article>)}</div>
      {!data.items.length&&<p>No products available for this selection.</p>}</>}
      </>}
    </div></div>
}
