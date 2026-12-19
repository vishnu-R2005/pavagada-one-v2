import css from '../admin/admin.module.css';
const views=['Orders','Cash','Payouts','Shops','Users','Activity'] as const;
const samples:Record<string,{name:string,state:string,detail:string}[]>={
 Orders:[{name:'Order #PO-1042 · Lakshmi Stores',state:'Out for delivery',detail:'Customer #C-18 · Rider #R-04 · Items ₹425 + delivery ₹20 = ₹445'},{name:'Order #PO-1041 · Fresh Mart',state:'Preparing',detail:'Customer #C-12 · Items ₹280 + delivery ₹15 = ₹295'}],
 Cash:[{name:'Order #PO-1038 · Lakshmi Stores',state:'Awaiting verification',detail:'Cash collected ₹520 · Shop share ₹495 · Delivery fee ₹25'},{name:'Order #PO-1035 · Fresh Mart',state:'Verified',detail:'Cash collected ₹310 · Shop share ₹290 · Delivery fee ₹20'}],
 Payouts:[{name:'Rider #R-04 · Order #PO-1038',state:'Payable',detail:'Delivery fee ₹25 · Agreed rider earnings ₹18'},{name:'Rider #R-02 · Order #PO-1035',state:'Paid',detail:'Rider earnings ₹15 · Recorded paid'}],
 Shops:[{name:'Lakshmi Stores',state:'Approved',detail:'Pavagada · Groceries · Owner #M-01'},{name:'Village Fresh',state:'Pending approval',detail:'Pavagada · Vegetables · Owner #M-05'}],
 Users:[{name:'Customer #C-18',state:'Customer',detail:'Registered customer · Demo profile'},{name:'Rider #R-04',state:'Rider',detail:'Delivery partner · Demo profile'},{name:'Merchant #M-01',state:'Merchant',detail:'Shop owner · Demo profile'}],
 Activity:[{name:'Order #PO-1042',state:'Rider assigned',detail:'Today · Order status changed'},{name:'Shop #M-01',state:'Approved',detail:'Yesterday · Merchant approval recorded'}]
};
export default async function Preview({searchParams}:{searchParams:Promise<{view?:string}>}){
 const q=await searchParams;const view=views.find(v=>v===q.view)??'Orders';
 return <div className={css.shell}>
 <header><a href="/admin-preview" className="brand"><span>1</span>Pavagada One</a><a href="/">Exit preview</a></header>
 <p role="status"><strong>DEMO PREVIEW — READ ONLY.</strong> All figures and records are fictional examples. No database is connected and no actions can change orders, users, or payments.</p>
 <div className={css.hero}><small>ADMIN DASHBOARD · SAMPLE DATA</small><h1>Orders and cash</h1>
 <div className={css.metrics}>
 <a href="/admin-preview?view=Orders">Active orders<strong>2</strong></a>
 <a href="/admin-preview?view=Shops">Pending shops<strong>1</strong></a>
 <a href="/admin-preview?view=Users">Accounts<strong>3</strong></a>
 <a href="/admin-preview?view=Cash">Unverified shop cash<strong>₹495</strong></a>
 </div></div>
 <details><summary>All-time report · sample</summary><p>8 delivered / 1 cancelled</p><p>Cash collected ₹4,250 / Verified shop share ₹3,800</p><p>Delivery fees received ₹210 / Rider pay due ₹18 / Recorded paid ₹105</p></details>
 <nav aria-label="Preview sections">{views.map(v=><a key={v} href={'/admin-preview?view='+v} aria-current={view===v?'page':undefined}>{v}</a>)}</nav>
 <div className={css.row}><b>{samples[view].length} sample records · {view}</b><span>Actions disabled</span></div>
 {samples[view].map((r,i)=><article key={i}><div className={css.row}><b>{r.name}</b><em>{r.state}</em></div><p>{r.detail}</p></article>)}
 <footer>Preview only · No sign-in required</footer>
 </div>;
}
