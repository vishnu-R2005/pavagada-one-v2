import {database,cookieName} from '../../../session';
import {cookies} from 'next/headers';
import {createHash} from 'node:crypto';

export async function GET(_:Request,{params}:{params:Promise<{revision:string}>}){
 const {revision}=await params;
 if(!/^[a-f0-9-]{36}$/.test(revision))return new Response(null,{status:404});
 const token=(await cookies()).get(cookieName)?.value;
 if(!token)return new Response(null,{status:401});
 const db=database();
 try{
  const [row]=(await db.execute({sql:`SELECT f.jpeg FROM product_photos f
   JOIN products p ON p.id=f.product_id JOIN shops s ON s.id=p.shop_id
   JOIN sessions t ON t.token_hash=? JOIN profiles u ON u.id=t.profile_id
   WHERE f.revision=? AND t.expires>? AND (u.role='admin'
   OR (u.role='merchant' AND s.owner_id=u.id)
   OR (u.role='customer' AND s.approved=1 AND NOT EXISTS(
    SELECT 1 FROM settings WHERE key='closed:'||s.id)))`,
   args:[createHash('sha256').update(token).digest('hex'),revision,Date.now()]})).rows;
  if(!row)return new Response(null,{status:404});
  return new Response(new Uint8Array(row.jpeg as ArrayBuffer),{headers:{
   'Content-Type':'image/jpeg','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'
  }});
 }finally{db.close()}
}
