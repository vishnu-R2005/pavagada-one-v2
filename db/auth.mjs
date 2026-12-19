import {randomBytes,createHash,scrypt,timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
const derive=promisify(scrypt);
const random=()=>randomBytes(32).toString('hex');
const hash=s=>createHash('sha256').update(s).digest('hex');
export const lifetime=86400;
export async function authenticate(db,mode,phone,password){
  if(!['register','login'].includes(mode)||! /^[6-9][0-9]{9}$/.test(phone)||password.length<12||password.length>128)return null;
  const now=Date.now();
  const run=(sql,...args)=>db.execute({sql,args});
  const {rows:[limit]}=await run(`INSERT INTO login_limits VALUES(?,1,?)
    ON CONFLICT(phone) DO UPDATE SET attempts=CASE WHEN resets<=? THEN 1 ELSE attempts+1 END,
    resets=CASE WHEN resets<=? THEN excluded.resets ELSE resets END RETURNING attempts`,phone,now+600000,now,now);
  if(limit.attempts>8)return null;
  const {rows:[user]}=await run('SELECT salt,digest FROM profiles JOIN credentials ON profiles.id=credentials.profile_id WHERE phone=?',phone);
  const salt=user?.salt??random();
  const key=await derive(password,salt,64,{N:32768,r:8,p:3,maxmem:67108864});
  const batch=[];
  if(mode==='register'){
    if(user)return null;
    batch.push({sql:'INSERT INTO profiles(phone) VALUES(?)',args:[phone]},
      {sql:'INSERT INTO credentials SELECT id,?,? FROM profiles WHERE phone=?',args:[salt,key.toString('hex'),phone]});
  }else if(!user||!timingSafeEqual(key,Buffer.from(user.digest,'hex')))return null;
  const token=random();
  batch.push({sql:'DELETE FROM sessions WHERE expires<=?',args:[now]},
    {sql:'INSERT INTO sessions SELECT ?,id,? FROM profiles WHERE phone=?',args:[hash(token),now+lifetime*1000,phone]},
    {sql:'DELETE FROM login_limits WHERE phone=?',args:[phone]});
  await db.batch(batch,'write');
  return token;
}
export async function roleFor(db,token){
  if(!token)return null;
  const result=await db.execute({sql:'SELECT role FROM sessions JOIN profiles ON profiles.id=sessions.profile_id WHERE token_hash=? AND expires>?',args:[hash(token),Date.now()]});
  return result.rows[0]?.role??null;
}
export async function logout(db,token){
  if(token)await db.execute({sql:'DELETE FROM sessions WHERE token_hash=?',args:[hash(token)]});
}

export async function revokeAll(db,token){
 if(!token)return;
 await db.execute({sql:'DELETE FROM sessions WHERE profile_id=(SELECT profile_id FROM sessions WHERE token_hash=? AND expires>?)',args:[hash(token),Date.now()]});
}
