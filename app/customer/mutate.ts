'use server';
import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import {revalidatePath} from 'next/cache';
import {database,cookieName} from '../session';
import {change,CheckoutError} from '../../db/shop.mjs';
export async function mutate(form:FormData){
 const raw=String(form.get('back')||'');
 const back=/^\/customer(?:\?[^#]*)?$/.test(raw)?raw:'/customer?view=cart';
 if(form.get('action')==='place'&&process.env.NODE_ENV==='production'&&process.env.ACCEPT_ORDERS!=='true'){
  redirect('/customer?view=cart&error=Ordering+is+paused');
 }
 const db=database();
 let target=back;
 try{
  const id=await change(db,(await cookies()).get(cookieName)?.value,Object.fromEntries(['id','action','address','addressId','revision','area','pin'].map(k=>[k,String(form.get(k)??'')])));
  if(id)target='/customer?view=orders&placed='+id;
 }catch(e){
  target=back+(back.includes('?')?'&':'?')+'error='+encodeURIComponent(e instanceof CheckoutError?e.message:'Unable to save. Check orders before retrying.');
 }finally{db.close()}
 revalidatePath('/customer');
 if(['place','cancel'].includes(String(form.get('action'))))revalidatePath('/merchant');
 redirect(target);
}
