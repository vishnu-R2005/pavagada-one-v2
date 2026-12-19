import {cookies} from 'next/headers';
import {database,cookieName} from '../../session';
import {inbox} from '../../../db/inbox.mjs';
export async function GET(){
 const token=(await cookies()).get(cookieName)?.value;
 const db=database();
 try{return Response.json(token?await inbox(db,token):[],{headers:{'Cache-Control':'private, no-store'}})}
 finally{db.close()}
}
