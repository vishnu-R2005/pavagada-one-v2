import jpeg from 'jpeg-js';
import {randomUUID} from 'node:crypto';

export class PhotoError extends Error {}
function sanitize(data){
 try{
  const prefix='data:image/jpeg;base64,';
  if(typeof data!=='string'||!data.startsWith(prefix)||data.length>360000)throw Error();
  const bytes=Buffer.from(data.slice(prefix.length),'base64');
  if(bytes.length>262144)throw Error();
  const {width,height,data:pixels}=jpeg.decode(bytes,{
   maxResolutionInMP:0.42,maxMemoryUsageInMB:32,tolerantDecoding:false
  });
  if(width>640||height>640||!width||!height)throw Error();
  // Encode pixels only. Discard metadata, including camera GPS coordinates.
  const clean=jpeg.encode({width,height,data:pixels},78).data;
  if(clean.length>262144)throw Error();
  return clean;
 }catch{throw new PhotoError('Invalid photo. Choose a smaller JPEG, PNG or WebP image.')}
}

// Only called inside a product write after the role and shop checks.
export async function writePhoto(tx,id,{photo,oldPhoto}){
 if(!photo)return;
 const current=(await tx.execute({sql:'SELECT revision FROM product_photos WHERE product_id=?',args:[id]})).rows[0];
 if((current?.revision??'')!==(oldPhoto??''))throw new PhotoError('Photo changed. Refresh before saving.');
 if(photo==='remove'){
  await tx.execute({sql:'DELETE FROM product_photos WHERE product_id=?',args:[id]});
  return;
 }
 const bytes=sanitize(photo);
 await tx.execute({sql:`INSERT INTO product_photos VALUES(?,?,?)
 ON CONFLICT(product_id) DO UPDATE SET revision=excluded.revision,jpeg=excluded.jpeg`,
 args:[id,randomUUID(),bytes]});
}
