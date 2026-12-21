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
  await visit(shop,'/merchant?shop=1&tab=Products');
  const image=await shop.evaluate(()=>{
   const c=document.createElement('canvas');
   c.width=1000;c.height=800;
   const ctx=c.getContext('2d');ctx.fillStyle='green';ctx.fillRect(0,0,1000,800);
   return c.toDataURL().split(',')[1];
  });
  async function attach(area){
   await area.locator('input[type=file]').setInputFiles({name:'tea.png',mimeType:'image/png',buffer:Buffer.from(image,'base64')});
   await area.locator('img[alt="Product preview"]').waitFor();
  }
  async function checkPhoto(name){
   await visit(buyer,'/customer?q='+encodeURIComponent(name));
   const img=buyer.locator('article').filter({hasText:name}).locator('img');
   await img.waitFor();
   await img.evaluate(el=>el.decode());
   assert.equal(await img.evaluate(el=>el.naturalWidth),640);
   const src=await img.getAttribute('src');
   assert.equal((await rider.request.get(base+src)).status(),404);
   return src;
  }
  await shop.getByText('+ New product').click();
  const creation=shop.locator('form').filter({has:shop.getByRole('button',{name:'Add product'})});
  await creation.locator('[name=name]').fill('Photo rice');
  await creation.locator('[name=stock]').fill('5');
  await creation.locator('[name=price]').fill('55');
  await attach(creation);
  await creation.getByRole('button',{name:'Add product'}).click();
  await shop.locator('summary').filter({hasText:'Photo rice'}).waitFor();
  await checkPhoto('Photo rice');
  console.log('Merchant product photo decoded in customer catalog');
  await visit(admin,'/admin?view=Shops');
  await admin.getByText('Manage products').first().click();
  await admin.getByText('+ New product').click();
  const form=admin.locator('article').filter({hasText:'New product'}).first();
  await form.locator('[name=name]').fill('Pilot tea');
  await form.locator('[name=price]').fill('24.50');
  await form.locator('[name=stock]').fill('6');
  await form.getByRole('button',{name:'Add product'}).click();
  const tea=admin.locator('article').filter({hasText:'Pilot tea'});
  await tea.getByText('Edit product').click();
  await tea.locator('[name=stock]').fill('12');
  await attach(tea);
  await tea.getByText('Save changes').click();
  await tea.getByText('12 in stock').waitFor();
  const oldSrc=await checkPhoto('Pilot tea');
  await tea.getByText('Remove product',{exact:true}).click();
  await tea.getByText('Confirm removal').click();
  await tea.waitFor({state:'detached'});
  assert.equal((await buyer.request.get(base+oldSrc)).status(),404);
  console.log('Admin product create, edit and remove passed');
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
