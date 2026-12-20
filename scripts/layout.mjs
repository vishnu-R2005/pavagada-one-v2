import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';

export async function checkLayout(base,tokens){
 const browser=await chromium.launch({channel:'chrome',headless:true});
 const problems=[];
 let checks=0;
 const routes=[
  ['','?new=1','help','admin-preview',...['Cash','Payouts','Shops','Users','Activity'].map(view=>'admin-preview?view='+view)],
  ['customer','customer?view=cart','customer?view=orders'],
  ['merchant','merchant?shop=1&tab=Products','merchant?shop=1&tab=Sales'],
  ['rider'],
  ['Orders','Cash','Payouts','Users','Shops','Activity'].map(view=>'admin?view='+view)
 ];
 try{
  for(const [i,paths] of routes.entries()){
   const context=await browser.newContext({reducedMotion:'reduce'});
   if(i)await context.addCookies([{name:'po_session',value:tokens[i-1],url:base}]);
   const page=await context.newPage();
   page.on('pageerror',e=>problems.push(e.message.slice(0,100)));
   for(const path of paths){
    const res=await page.goto(base+'/'+path,{waitUntil:'load'});
    assert.equal(res.status(),200);
    assert.equal(page.url(),base+'/'+path);
    if(path==='customer?view=cart')await page.getByText('Place cash order').waitFor({timeout:3000});
    if(path==='customer')await page.getByRole('search').waitFor({timeout:3000});
    if(path==='rider')await page.getByText('My active deliveries').waitFor({timeout:3000});
    if(path.startsWith('admin-preview')){
     const view=new URL(page.url()).searchParams.get('view')||'Orders';
     assert.match(await page.getByRole('status').innerText(),/READ ONLY/);
     assert.equal(await page.locator('nav [aria-current=page]').innerText(),view);
     assert.equal(await page.locator('article').count(),view==='Users'?3:2);
     assert.equal(await page.locator('form,button,input,select,textarea').count(),0);
     for(const href of await page.locator('a').evaluateAll(nodes=>nodes.map(node=>node.href))){
      const target=new URL(href);
      assert.equal(target.origin,base);
      assert.ok(['/','/admin-preview'].includes(target.pathname));
     }
     await page.locator('details').evaluate(el=>el.open=true);
    }
    if(path.includes('Products'))await page.locator('details').first().evaluate(el=>el.open=true);
    for(const [width,height] of [[320,640],[390,844],[768,1024],[1440,900]]){
     await page.setViewportSize({width,height});
     const issues=await page.evaluate(()=>{
      const errors=[];
      if(document.documentElement.scrollWidth>innerWidth+1)errors.push('page overflow '+document.documentElement.scrollWidth);
      if(document.querySelectorAll('main').length!==1)errors.push('main landmark');
      for(const el of document.querySelectorAll('a,button,input,select,summary')){
       const r=el.getBoundingClientRect();
       if(!r.width||!r.height)continue;
       if(r.height<43.9)errors.push('short '+el.tagName+' '+el.textContent.slice(0,24)+' '+r.height);
       if(!el.closest('nav[aria-label="Categories"]')&&(r.left< -1||r.right>innerWidth+1))errors.push('clipped '+el.tagName);
      }
      return [...new Set(errors)];
     });
     if(issues.length)problems.push([path,width,issues]);
     checks++;
    }
   }
   await context.close();
   console.log('Layout checks run',checks,'issues',problems.length);
  }
 }finally{await browser.close()}
 console.log('Viewport checks',checks,'issues',problems.length,JSON.stringify(problems.slice(0,12)));
 assert.equal(problems.length,0);
}
