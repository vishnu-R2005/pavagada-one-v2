import ProductPhoto,{Thumbnail} from '../../ProductPhoto';
import {PhotoError} from '../../../db/photos.mjs';
import {cookies} from 'next/headers';
import {redirect,notFound} from 'next/navigation';
import {revalidatePath} from 'next/cache';
import type {Row} from '@libsql/client';
import {database,currentRole,cookieName} from '../../session';
import {inventory,saveProduct} from '../../../db/admin.mjs';
import css from '../admin.module.css';

async function save(form:FormData){
 'use server';
 const db=database();
 let result='saved';
 try{
  await saveProduct(db,(await cookies()).get(cookieName)?.value,Object.fromEntries(['shop','id','action','version','price','stock','name','category','photo','oldPhoto'].map(k=>[k,String(form.get(k)??'')])));
 }catch(e){
  result=e instanceof PhotoError?'photo':e instanceof Error&&['linked','stale'].includes(e.message)?e.message:'error';
 }finally{db.close()}
 for(const path of ['/admin/products','/merchant','/customer'])revalidatePath(path);
 redirect('/admin/products?shop='+encodeURIComponent(String(form.get('shop')))+'&result='+result);
}

export default async function Products({searchParams}:{searchParams:Promise<{shop?:string,result?:string}>}){
 if(await currentRole()!=='admin')redirect('/');
 const {shop,result}=await searchParams;
 if(!shop||!/^\d+$/.test(shop))notFound();
 const db=database();
 const data=await inventory(db,(await cookies()).get(cookieName)?.value,shop).finally(()=>db.close());
 if(!data)notFound();
 const {store,products,categories}=data;
 const identity=(p?:Row)=><>
  <input type="hidden" name="shop" value={shop}/>
  {p&&<><input type="hidden" name="id" value={String(p.id)}/>
  <input type="hidden" name="version" value={JSON.stringify([p.name,p.category_id,p.price_paise,p.stock])}/></>}
 </>;
 const editor=(p?:Row)=><form action={save} className={css.editor}>
  {identity(p)}
  <label>Product name<input name="name" required minLength={2} maxLength={100} defaultValue={String(p?.name??'')}/></label>
  <label>Category<select name="category" defaultValue={String(p?.category_id??'')}>
   <option value="">Uncategorized</option>
   {(categories as Row[]).map(c=><option key={String(c.id)} value={String(c.id)}>{String(c.name)}</option>)}
  </select></label>
  <label>Price (INR)<input name="price" required type="number" min="0.01" max="9999999.99" step="0.01" defaultValue={p?(Number(p.price_paise)/100).toFixed(2):''}/></label>
  <label>Stock<input name="stock" required type="number" min="0" max="999999" defaultValue={String(p?.stock??0)}/></label>
  <ProductPhoto key={String(p?.photo??'empty')} revision={String(p?.photo??'')}/>
  <button name="action" value={p?'edit':'add'}>{p?'Save changes':'Add product'}</button>
 </form>;
 return <div className={css.shell}>
 <header><a href="/admin?view=Shops">&larr; All shops</a></header>
 <div className={css.hero}><small>ADMIN / PRODUCTS</small><h1>{String(store.name)}</h1><p>{products.length} products</p></div>
 {result==='saved'?<p role="status">Catalog updated.</p>:result&&<p role="alert">{result==='photo'?'Photo could not be saved. Refresh and choose the image again.':result==='linked'?'This product is in a cart or order. Set stock to zero instead.':result==='stale'?'This product changed. Review the latest values before saving again.':'Unable to save. Check your entries and permissions.'}</p>}
 <article><details><summary>+ New product</summary>{editor()}</details></article>
 {(products as Row[]).map(p=><article key={String(p.id)}>
  <div className={css.row}><b><Thumbnail revision={String(p.photo??'')}/> {String(p.name)}</b><strong>&#8377;{(Number(p.price_paise)/100).toFixed(2)}</strong></div>
  <p>{Number(p.stock)?String(p.stock)+' in stock':'Out of stock'}</p>
  <details><summary>Edit product</summary>{editor(p)}</details>
  <details><summary>Remove product</summary><p>Remove {String(p.name)} from {String(store.name)}?</p>
   <form action={save}>{identity(p)}<button name="action" value="remove">Confirm removal</button></form>
  </details>
 </article>)}
 </div>;
}
