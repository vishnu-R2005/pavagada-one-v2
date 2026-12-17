import {cookies} from 'next/headers';
import {connect} from '../db/client.mjs';
import {roleFor} from '../db/auth.mjs';
export const cookieName='po_session';
export function database(){
  if(process.env.NODE_ENV==='production'&&!process.env.TURSO_DATABASE_URL) throw Error('Set database URL');
  return connect();
}
export async function currentRole(){
  const token=(await cookies()).get(cookieName)?.value;
  if(!token)return null;
  const db=database();
  try{return await roleFor(db,token)}finally{db.close()}
}
