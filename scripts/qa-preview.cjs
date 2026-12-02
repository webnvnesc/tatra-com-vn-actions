'use strict';
const {chromium}=require('playwright-core'),fs=require('node:fs'),path=require('node:path');
const base='https://webnvnesc.github.io/tatra-com-vn-actions/';
const output=path.resolve('qa-preview');fs.mkdirSync(output,{recursive:true});
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-sandbox']});
 const scenarios=[
 {name:'home-desktop',route:'',width:1440,height:900},
 {name:'home-mobile',route:'',width:390,height:844},
 {name:'home-small',route:'',width:320,height:720},
 {name:'catalogue',route:'san-pham/',width:1440,height:900},
 {name:'product-mobile',route:'san-pham/kem-giam-dau-ecosip/',width:390,height:844},
 {name:'news',route:'tin-tuc/',width:1440,height:900},
 {name:'article',route:'bai-viet/tuyen-dung-vi-tri-trinh-duoc-vien-khu-vuc/',width:390,height:844},
 {name:'about-mobile',route:'gioi-thieu/',width:390,height:844}
 ];
 const results=[];let problems=0;
 try{
 for(const item of scenarios){
  const ctx=await browser.newContext({viewport:{width:item.width,height:item.height},deviceScaleFactor:1,locale:'vi-VN',isMobile:item.width<700,hasTouch:item.width<700});
  const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  try{
   const response=await page.goto(new URL(item.route,base).href,{waitUntil:'domcontentloaded',timeout:45000});
   await page.evaluate(async()=>{try{await Promise.race([document.fonts.ready,new Promise(r=>setTimeout(r,4000))]);}catch{}const h=Math.min(10000,document.documentElement.scrollHeight);for(let y=0;y<h;y+=Math.max(300,innerHeight-160)){scrollTo(0,y);await new Promise(r=>setTimeout(r,40));}scrollTo(0,0);});
   await page.waitForTimeout(750);
   const info=await page.evaluate(()=>({title:document.title,lang:document.documentElement.lang,font:getComputedStyle(document.body).fontFamily,overflowX:document.documentElement.scrollWidth>innerWidth,productCount:document.querySelectorAll('.filtered-card').length,articleCount:document.querySelectorAll('.news-card').length,slideCount:document.querySelectorAll('.source-slide').length,images:[...document.querySelectorAll('img')].filter(i=>i.complete&&i.naturalWidth===0).map(i=>i.src).slice(0,15)}));
   const failures=[];
   if(!response||response.status()>=400)failures.push('bad response '+response?.status());
   if(!info.font.toLowerCase().includes('quicksand'))failures.push('Quicksand missing');
   if(info.lang!=='vi')failures.push('non-vietnamese lang');
   if(info.overflowX)failures.push('horizontal overflow');
   if(info.images.length)failures.push('broken images: '+info.images.slice(0,5).join(', '));
   if(errors.length)failures.push('js error '+errors.join(';'));
   if(item.name==='catalogue'&&info.productCount<30)failures.push('expected 30 products, got '+info.productCount);
   if(item.name==='news'&&info.articleCount<10)failures.push('expected 10+ articles');
   if(item.name.startsWith('home')&&info.slideCount!==3)failures.push('expected three original banners');
   if(item.name==='home-mobile'){
    await page.locator('[data-menu-toggle]').click();
    if(await page.locator('[data-menu-toggle]').getAttribute('aria-expanded')!=='true')failures.push('mobile menu does not open');
    await page.screenshot({path:path.join(output,'home-mobile-menu.jpg'),type:'jpeg',quality:75,timeout:45000});
    await page.locator('[data-menu-toggle]').click();
   }
   if(item.name==='catalogue'){
    const chips=page.locator('.filter-chip');
    if(await chips.count()>1){await chips.nth(1).click();const visible=await page.locator('.filtered-card:visible').count();if(visible===0)failures.push('category filter failed');}
   }
   await page.screenshot({path:path.join(output,item.name+'.jpg'),fullPage:true,type:'jpeg',quality:75,timeout:60000});
   results.push({name:item.name,status:response?.status(),...info,failures,jsErrors:errors});
   if(failures.length)problems++;
   console.log(failures.length?'FAIL':'PASS',item.name,JSON.stringify({font:info.font,products:info.productCount,articles:info.articleCount,slides:info.slideCount,imagesBroken:info.images.length,failures}));
  }catch(e){problems++;results.push({name:item.name,error:e.message});console.error('FAIL',item.name,e.message);}
  finally{await ctx.close();}
 }
 }finally{await browser.close()}
 fs.writeFileSync(path.join(output,'results.json'),JSON.stringify({base,capturedAt:new Date().toISOString(),results},null,2));
 console.log('QA_SUMMARY',JSON.stringify({count:results.length,problems}));
 if(problems)process.exitCode=1;
})().catch(e=>{console.error(e.stack||e);process.exitCode=1});
