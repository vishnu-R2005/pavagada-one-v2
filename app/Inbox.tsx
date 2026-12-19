'use client';
import {useEffect,useState} from 'react';
import {seen,signOutAll} from './actions';
import styles from './inbox.module.css';
type Notice={id:number,event:string,subject:number,created_at:string,read_at:string|null};
const titles:Record<string,string>={
 placed_cod:'New cash order',accepted:'Shop accepted your order',ready:'Ready for pickup',rider_assigned:'Rider assigned',
 picked_up:'Out for delivery',delivered:'Delivered',customer_cancelled:'Customer cancelled',merchant_rejected:'Shop declined order',
 cash_handed_over:'Cash handed to shop',cash_received:'Shop confirmed cash',cash_verified:'Cash verified',
 fee_sent:'Rider returned delivery fee',fee_received:'Delivery fee received',earnings:'Earnings approved',paid:'Payment recorded',
 acknowledged:'Rider confirmed payment',shop_requested:'Shop awaiting approval',shop_approved:'Shop approved',
 merchant_approved:'Merchant access approved',rider_approved:'Rider access approved'
};
export default function Inbox(){
 const [items,set]=useState<Notice[]>([]);
 const [error,fail]=useState(false);
 useEffect(()=>{
  const controller=new AbortController();
  let busy=false;
  async function load(){
   if(document.hidden||busy)return;
   busy=true;
   try{
    const response=await fetch('/api/notifications',{cache:'no-store',signal:controller.signal});
    if(!response.ok)throw Error();
    set(await response.json());fail(false);
   }catch{if(!controller.signal.aborted)fail(true)}finally{busy=false}
  }
  load();
  const timer=setInterval(load,60000);
  document.addEventListener('visibilitychange',load);
  return ()=>{clearInterval(timer);controller.abort();document.removeEventListener('visibilitychange',load)};
 },[]);
 const unread=items.filter(n=>!n.read_at).length;
 return <details className={styles.inbox}>
 <summary>Notifications <span aria-live="polite">{unread?unread+' new':'and account'}</span></summary>
 {error?<p role="alert">Updates unavailable. Reload to retry.</p>:!items.length&&<p>No recent updates.</p>}
 {unread>0&&<button type="button" onClick={async()=>{
  const id=items[0].id;
  try{await seen(id);set(list=>list.map(n=>n.id<=id?{...n,read_at:'read'}:n))}catch{fail(true)}
 }}>Mark all as read</button>}
 <ol>{items.map(n=><li key={n.id}><b>{!n.read_at?'New / ':''}{titles[n.event]??'Update'} #{n.subject}</b>
 <time>{new Date(n.created_at.replace(' ','T')+'Z').toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'})}</time></li>)}</ol>
 <a href="/help">Help and privacy</a>
 <form action={signOutAll}><button>Sign out on all devices</button></form>
 </details>;
}
