import type {Row} from '@libsql/client';
import css from './timeline.module.css';

const labels:Record<string,string>={
 placed_cod:'Order placed',accepted:'Accepted by shop',ready:'Ready for pickup',
 customer_cancelled:'Cancelled by customer',merchant_rejected:'Declined by shop',
 rider_assigned:'Rider assigned',picked_up:'Out for delivery',delivered:'Delivered'
};
type Entry={event:string,at:string,sequence:number};
function events(order:Row):Entry[]{
 const list:Entry[]=JSON.parse(String(order.timeline??'[]'));
 return list.sort((a,b)=>a.sequence-b.sequence);
}
export function statusText(order:Row){
 const status=String(order.status);
 if(status==='cancelled')return labels[events(order).at(-1)?.event??'']??'Cancelled';
 return status==='placed'?'Waiting for shop':labels[status]??status;
}
export function OrderTimeline({order}:{order:Row}){
 const entries=events(order);
 if(!entries.length)return null;
 return <details className={css.history}>
  <summary>Order timeline</summary>
  <ol>{entries.map(e=><li key={e.sequence}>
   <span>{labels[e.event]??e.event.replaceAll('_',' ')}</span>
   <time>{new Date(e.at.replace(' ','T')+'Z').toLocaleString('en-IN',{
    day:'numeric',month:'short',hour:'numeric',minute:'2-digit',timeZone:'Asia/Kolkata'
   })}</time>
  </li>)}</ol>
 </details>
}
