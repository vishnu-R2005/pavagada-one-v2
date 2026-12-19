'use server';
import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import {authenticate,logout,lifetime} from '../db/auth.mjs';
import {database,cookieName} from './session';
export async function submit(data:FormData){
  const mode=String(data.get('mode'));
  const db=database();
  let token;
  try{
    token=await authenticate(db,mode,String(data.get('phone')).trim(),String(data.get('password')??''));
  }catch{redirect('/?error=service')}finally{db.close()}
  if(!token)redirect('/?error=details'+(mode==='register'?'&new=1':''));
  (await cookies()).set(cookieName,token,{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/',maxAge:lifetime});
  redirect('/');
}
export async function signOut(){
  const jar=await cookies();
  const db=database();
  try{await logout(db,jar.get(cookieName)?.value)}finally{db.close()}
  jar.delete(cookieName);
  redirect('/');
}

export async function seen(id:number){
 const {markRead}=await import('../db/inbox.mjs');
 const db=database();
 try{await markRead(db,(await cookies()).get(cookieName)?.value,id)}finally{db.close()}
}
export async function signOutAll(){
 const {revokeAll}=await import('../db/auth.mjs');
 const jar=await cookies();
 const db=database();
 try{await revokeAll(db,jar.get(cookieName)?.value)}finally{db.close()}
 jar.delete(cookieName);
 redirect('/');
}
