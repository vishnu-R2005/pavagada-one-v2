import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
export async function journey(base,tokens){
 assert.ok(base.startsWith('http://127.0.0.1:'));
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  const [buyer,shop,rider,admin]=await Promise.all(tokens.map(async token=>{
   const context=await browser.newContext({viewport:{width:390,height:844}});
   await context.addCookies([{name:'po_session',value:token,url:base}]);
   const page=await context.newPage();
   page.setDefaultTimeout(15000);
   return page;
  }));
  const visit=async(p,path)=>{
   const res=await p.goto(base+path);
   assert.equal(res.status(),200);
   assert.equal(res.headers()['x-frame-options'],'DENY');
   await p.waitForLoadState('networkidle');
  };
  const click=async(p,key,order=false)=>{
   const scope=order?p.locator('article').filter({hasText:/#2(?![0-9])/}):p;
   const button=scope.locator('button[value="'+key+'"]');
   await button.waitFor();
   const sent=p.waitForResponse(r=>r.request().method()==='POST');
   await button.click();
   const res=await sent;
   assert.ok(res.status()<400,key+' '+res.status());
   await p.waitForLoadState('networkidle');
   assert.ok(!p.url().includes('error='),key+' failed');
   console.log('Verified form submission',key);
  };
  await visit(buyer,'/customer?view=cart');
  await buyer.locator('[name=pin]').fill('14.1162,77.2807');
  await click(buyer,'place');
  await buyer.getByText('Order placed',{exact:true}).first().waitFor();
  await visit(shop,'/merchant');
  await shop.locator('summary').filter({hasText:'Notifications'}).click();
  await shop.getByText('New cash order #2',{exact:false}).waitFor();
  await shop.getByRole('button',{name:'Mark all as read'}).click();
  await shop.getByRole('button',{name:'Mark all as read'}).waitFor({state:'hidden'});
  await click(shop,'accept',true);
  await click(shop,'ready',true);
  await visit(rider,'/rider');
  await click(rider,'online');
  await click(rider,'claim',true);
  await click(rider,'pickup',true);
  await rider.locator('[name=cash]').fill('16.50');
  await click(rider,'deliver',true);
  await click(rider,'handover',true);
  await visit(shop,'/merchant?shop=1&tab=Sales');
  await click(shop,'receipt',true);
  await visit(admin,'/admin?view=Cash');
  await click(admin,'verify',true);
  await visit(rider,'/rider');
  await click(rider,'fee_sent',true);
  await visit(admin,'/admin?view=Payouts');
  await click(admin,'fee_received',true);
  await admin.locator('[name=amount]').fill('8.25');
  await click(admin,'earnings',true);
  await admin.getByText('Record rider payment').click();
  await click(admin,'paid',true);
  await visit(rider,'/rider');
  await click(rider,'acknowledged',true);
  await visit(admin,'/admin?view=Payouts&filter=complete');
  await admin.locator('article').filter({hasText:/#2(?![0-9])/}).waitFor();
  await visit(buyer,'/customer?view=orders');
  assert.equal(await buyer.getByText(/Paid in cash/).count(),2);
  console.log('Browser pilot complete: order 2, receipts and rider payout');
 }finally{await browser.close()}
}
