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
 {name:'home-reduced-motion',route:'',width:390,height:844,reducedMotion:true},
 {name:'catalogue',route:'san-pham/',width:1440,height:900},
 {name:'product-mobile',route:'san-pham/kem-giam-dau-ecosip/',width:390,height:844},
 {name:'news',route:'tin-tuc/',width:1440,height:900},
 {name:'article',route:'bai-viet/tuyen-dung-vi-tri-trinh-duoc-vien-khu-vuc/',width:390,height:844},
 {name:'about-mobile',route:'gioi-thieu/',width:390,height:844},
 {name:'history',route:'lich-su-hinh-thanh/',width:390,height:844},
 {name:'activities',route:'chuyen-muc/hoat-dong-khac/',width:1440,height:900},
 {name:'medical-category',route:'danh-muc/thiet-bi-y-te/',width:390,height:844}
 ];
 const results=[];let problems=0;
 try{
 for(const item of scenarios){
  const ctx=await browser.newContext({viewport:{width:item.width,height:item.height},deviceScaleFactor:1,locale:'vi-VN',isMobile:item.width<700,hasTouch:item.width<700,reducedMotion:item.reducedMotion?'reduce':'no-preference'});
  const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  try{
   const target=new URL(item.route,base);target.searchParams.set('qa_refresh','krehel_ui_v2');
   let response=await page.goto(target.href,{waitUntil:'domcontentloaded',timeout:45000});
   if(item.name==='home-desktop'){
    for(let attempt=0;attempt<6 && await page.locator('[data-slider-toggle]').count()===0;attempt++){
     await page.waitForTimeout(2500);
     target.searchParams.set('qa_refresh','krehel_ui_v2_'+attempt);
     response=await page.goto(target.href,{waitUntil:'domcontentloaded',timeout:45000});
    }
   }
   await page.evaluate(async()=>{try{await Promise.race([document.fonts.ready,new Promise(r=>setTimeout(r,4000))]);}catch{}const h=Math.min(10000,document.documentElement.scrollHeight);for(let y=0;y<h;y+=Math.max(300,innerHeight-160)){scrollTo(0,y);await new Promise(r=>setTimeout(r,40));}scrollTo(0,0);});
   await page.waitForTimeout(750);
   const info=await page.evaluate(()=>({title:document.title,lang:document.documentElement.lang,font:getComputedStyle(document.body).fontFamily,overflowX:document.documentElement.scrollWidth>innerWidth,productCount:document.querySelectorAll('.filtered-card').length,articleCount:document.querySelectorAll('.news-card').length,slideCount:document.querySelectorAll('[data-slide]').length,images:[...document.querySelectorAll('img')].filter(i=>i.complete&&i.naturalWidth===0).map(i=>i.src).slice(0,15)}));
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
   if(item.name==='home-desktop'){
    const menu=page.locator('.desktop-nav .nav-node').filter({hasText:'Sản phẩm'});
    if(await menu.count()!==1)failures.push('Product submenu missing');
    else{
     await menu.locator('.nav-expand').click();
     if(await menu.locator('.nav-panel-links a').count()<5)failures.push('Product submenu destinations missing');
     if(await menu.locator('.nav-expand').getAttribute('aria-expanded')!=='true')failures.push('Desktop menu did not expand');
    }
    const slides=page.locator('[data-slide]');
    if(await slides.count()===3){
     const initially=await slides.nth(0).getAttribute('aria-hidden');
     await page.locator('[data-slider-next]').click();
     const after=await slides.nth(1).getAttribute('aria-hidden');
     if(initially!=='false'||after!=='false')failures.push('Slider next does not switch slides');
     await page.locator('[data-slider-prev]').click();
     if(await slides.nth(0).getAttribute('aria-hidden')!=='false')failures.push('Slider previous does not switch back');
    }
    const newsImages=await page.locator('.tt-editorial .tt-story-image img').count();
    if(newsImages<2)failures.push('Home editorial photos missing');
    if(!await page.locator('.footer-company').count())failures.push('Corporate footer missing');
    const pause=page.locator('[data-slider-toggle]');
    if(await pause.count()!==1)failures.push('Pause/play control missing');
    else{
     await pause.click();
     if(await pause.getAttribute('aria-pressed')!=='true')failures.push('Pause state not announced');
     if(!(await pause.getAttribute('aria-label'))?.includes('Tiếp tục'))failures.push('Resume label missing when paused');
     await page.locator('[data-slider-next]').click();
     if(await slides.nth(1).getAttribute('aria-hidden')!=='false')failures.push('Manual slide change broken while paused');
     await pause.click();
     if(await pause.getAttribute('aria-pressed')!=='false')failures.push('Play state not restored');
    }
    if(await page.locator('.tt-product-entry').count()!==6)failures.push('Homepage should have 6 curated products');
    const focusable=page.locator('[data-slider-toggle]');
    if(await focusable.count()){
     await focusable.focus({timeout:5000});
     const ring=await focusable.evaluate(el=>getComputedStyle(el).outlineStyle);
     if(ring==='none')failures.push('Pause button keyboard focus is invisible');
    }

   }
   if(item.name==='home-reduced-motion'){
    const sliderPausedByPreference=await page.locator('[data-slider-progress]').evaluate(el=>getComputedStyle(el).animationName==='none');
    if(!sliderPausedByPreference)failures.push('Reduced motion should disable slider progress animation');
    const visibleContent=await page.locator('.tt-about-copy').evaluate(el=>getComputedStyle(el).opacity);
    if(visibleContent==='0')failures.push('Reveal content hidden under reduced motion');
   }
   if(item.name==='home-mobile'){
    await page.locator('[data-menu-toggle]').click();
    const groups=page.locator('.mobile-group');
    if(await groups.count()<4)failures.push('Mobile submenu groups missing');
    const productGroup=groups.filter({hasText:'Sản phẩm'});
    await productGroup.locator('summary').click();
    if(await productGroup.locator('.mobile-subnav a').count()<5)failures.push('Mobile product submenu links missing');
    await page.locator('[data-menu-toggle]').click();
   }
   if(item.name==='home-mobile'){
    await page.locator('[data-menu-toggle]').click();
    if(await page.locator('[data-menu-toggle]').getAttribute('aria-expanded')!=='true')failures.push('mobile menu does not open');
    await page.screenshot({path:path.join(output,'home-mobile-menu.jpg'),type:'jpeg',quality:75,timeout:45000});
    await page.locator('[data-menu-toggle]').click();
   }
   if(item.name==='activities'){
    const pageTitle=await page.locator('h1').first().textContent();
    if(!pageTitle?.includes('Hoạt động'))failures.push('Incorrect activity submenu destination');
   }
   if(item.name==='home-desktop'){
    const slider=page.locator('[data-slider]');
    if(await slider.count()){
     await page.locator('[data-slider-next]').click();
     if(await page.locator('[data-slide]').nth(1).getAttribute('aria-hidden')!=='false')failures.push('Slider did not advance by next arrow');
     await page.locator('[data-slider-prev]').click();
    }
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
