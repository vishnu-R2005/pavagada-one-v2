import {createHash} from 'node:crypto';
const hash=t=>createHash('sha256').update(t||'').digest('hex');
const target='SELECT profile_id FROM sessions WHERE token_hash=? AND expires>?';
export async function inbox(db,token){
 return (await db.execute({sql:`SELECT id,event,subject,created_at,read_at FROM notices
 WHERE recipient=(${target}) ORDER BY id DESC LIMIT 30`,args:[hash(token),Date.now()]})).rows;
}
export async function markRead(db,token,id){
 if(!Number.isSafeInteger(id)||id<1)throw Error('Invalid notice');
 await db.execute({sql:`UPDATE notices SET read_at=CURRENT_TIMESTAMP WHERE read_at IS NULL
 AND recipient=(${target}) AND id<=? AND EXISTS(SELECT 1 FROM notices n WHERE n.id=? AND n.recipient=notices.recipient)`,
 args:[hash(token),Date.now(),id,id]});
}
