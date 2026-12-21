import {test} from 'node:test';
import assert from 'node:assert/strict';
import jpeg from 'jpeg-js';
import {connect,migrate} from '../db/client.mjs';
import {writePhoto,PhotoError} from '../db/photos.mjs';

test('invalid images and stale replacements leave the saved photo intact',async t=>{
 const db=connect('file::memory:');
 t.after(()=>db.close());
 await migrate(db);
 await db.batch(["INSERT INTO profiles(phone) VALUES('demo')","INSERT INTO shops VALUES(1,1,'Demo',1)",
 "INSERT INTO products VALUES(1,1,NULL,'Rice',500,2)"],'write');
 const photo='data:image/jpeg;base64,'+jpeg.encode({width:2,height:2,data:Buffer.alloc(16,128)}).data.toString('base64');
 const read=async()=> (await db.execute('SELECT revision FROM product_photos')).rows[0]?.revision;
 await writePhoto(db,1,{photo});
 const first=await read();
 assert.ok(first);
 await assert.rejects(writePhoto(db,1,{photo:'data:image/jpeg;base64,AAAA',oldPhoto:first}),PhotoError);
 await assert.rejects(writePhoto(db,1,{photo:'remove',oldPhoto:'stale'}),PhotoError);
 await writePhoto(db,1,{});
 assert.equal(await read(),first);
 await writePhoto(db,1,{photo,oldPhoto:first});
 assert.notEqual(await read(),first);
 await writePhoto(db,1,{photo:'remove',oldPhoto:await read()});
 assert.equal(await read(),undefined);
});
