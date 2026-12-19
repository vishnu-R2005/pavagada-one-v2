import {connect} from '../db/client.mjs';
const env=process.env;
let blocked=false;
function check(title,ok){
 console.log((ok?'PASS ':'HOLD ')+title);
 if(!ok)blocked=true;
}
check('Production domain',/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(env.LAUNCH_DOMAIN||''));
check('Public support contact',Boolean(env.PUBLIC_SUPPORT_CONTACT?.trim()));
const configured=env.TURSO_DATABASE_URL?.startsWith('libsql://')&&env.TURSO_AUTH_TOKEN;
check('Turso credentials configured',Boolean(configured));
if(configured){
 const db=connect();
 try{
  const count=async sql=>Number((await db.execute(sql)).rows[0].n);
  check('Notification and area tables',await count("SELECT COUNT(*) n FROM sqlite_master WHERE type='table' AND name IN ('notices','area_log')")===2);
  for(const role of ['admin','merchant','rider']){
   check(role+' account',await count("SELECT COUNT(*) n FROM profiles p JOIN credentials c ON c.profile_id=p.id WHERE role='"+role+"'")>0);
  }
  check('Open approved shop with stock and delivery area',await count(`SELECT COUNT(*) n FROM shops s
    JOIN products p ON p.shop_id=s.id JOIN profiles u ON u.id=s.owner_id AND u.role='merchant'
    WHERE s.approved=1 AND p.stock>0 AND NOT EXISTS(SELECT 1 FROM settings WHERE key='closed:'||s.id)
    AND EXISTS(SELECT 1 FROM settings WHERE key LIKE 'delivery:'||s.id||':%' AND CAST(value AS REAL)>0 AND CAST(value AS REAL)<=20)`)>0);
 }catch{check('Schema and connectivity',false)}finally{db.close()}
}
console.log('Order intake setting:',env.ACCEPT_ORDERS==='true'?'enabled':'paused');
if(blocked)process.exitCode=1;
