'use strict';
const {chromium}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path');
const base='https://webnvnesc.github.io/tatra-com-vn-actions/';
const output=path.resolve('qa-interior');
fs.mkdirSync(output,{recursive:true});
const routes=[
 ['history','lich-su-hinh-thanh/'],
 ['activities','chuyen-muc/hoat-dong-khac/'],
 ['pharmaceuticals','danh-muc/duoc-pham/'],
 ['medical','danh-muc/thiet-bi-y-te/'],
 ['cosmetics','danh-muc/my-pham/'],
 ['health-food','danh-muc/thuc-pham-bao-ve-suc-khoe/'],
 ['other-products','danh-muc/san-pham-khac/'],
 ['promotions','chuyen-muc/chuong-trinh-khuyen-mai/'],
 ['health-news','chuyen-muc/suc-khoe-doi-song/'],
 ['contact','lien-he/'],
 ['privacy','noi-dung/chinh-sach/'],
 ['shipping','noi-dung/chinh-sach-van-chuyen/'],
 ['returns','noi-dung/chinh-sach-doi-tra/'],
 ['terms','noi-dung/dieu-khoan/'],
 ['purchase-guide','noi-dung/huong-dan-mua-hang/'],
 ['payment-guide','noi-dung/phuong-thuc-thanh-toan/'],
 ['all-news','tin-tuc/']
];
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-sandbox']});
 const results=[],problems=[];
 try{
  let deployed=false;
  for(let retry=0;retry<24;retry++){
   const p=await browser.newPage();
   try{
    const res=await p.goto(base+'lich-su-hinh-thanh/?qa_revision='+retry,{waitUntil:'domcontentloaded',timeout:35000});
    if(res?.status()===200 && await p.locator('[data-interior-revision="tatra-interior-v2"]').count() && await p.locator('body[data-interior-shell="tatra-approved-shell-v2"]').count()){
     deployed=true;console.log('INTERIOR_RELEASE_READY',retry+1);break;
    }
    console.log('INTERIOR_RELEASE_WAIT',retry+1,res?.status());
   }catch(e){console.log('INTERIOR_RELEASE_RETRY',retry+1,e.message.slice(0,120))}
   finally{await p.close()}
   await new Promise(resolve=>setTimeout(resolve,10000));
  }
  if(!deployed)throw Error('The redesigned private-source release has not reached GitHub Pages');
  const cases=[
   ...routes.map(([name,route])=>({name,route,width:1440,height:900})),
   ...['history','activities','pharmaceuticals','medical','cosmetics','health-food','other-products','promotions','health-news','contact','privacy','purchase-guide'].map(name=>{
    const [,route]=routes.find(([n])=>n===name);
    return {name:name+'-mobile',route,width:390,height:844};
   }),
   {name:'contact-small',route:'lien-he/',width:320,height:720},
   {name:'history-wide',route:'lich-su-hinh-thanh/',width:1920,height:1080},
   {name:'news-tablet',route:'chuyen-muc/suc-khoe-doi-song/',width:900,height:850}
  ];
  const headerGeometry=new Map();
  const geometry=()=>[...document.querySelectorAll('.topbar,.header,.header .header-body,.header .brand img,.header .nav,.header .header-mobile')].map(el=>{
    const r=el.getBoundingClientRect(),s=getComputedStyle(el);
    return {key:el.className||el.tagName,x:Math.round(r.left),y:Math.round(r.top),width:Math.round(r.width),height:Math.round(r.height),display:s.display};
  });
  for(const c of cases){
   const ctx=await browser.newContext({viewport:{width:c.width,height:c.height},deviceScaleFactor:1,locale:'vi-VN',hasTouch:c.width<800,isMobile:c.width<800});
   const p=await ctx.newPage(),errors=[];
   p.on('pageerror',e=>errors.push(e.message));
   const failures=[];
   try{
    const url=new URL(c.route,base);url.searchParams.set('qa','interior_'+c.name);
    const response=await p.goto(url.href,{waitUntil:'domcontentloaded',timeout:45000});
    if(response?.status()!==200)failures.push('HTTP '+response?.status());
    await p.evaluate(async()=>{
     await Promise.race([document.fonts.ready,new Promise(r=>setTimeout(r,2600))]);
     for(let y=0;y<document.documentElement.scrollHeight;y+=Math.max(360,innerHeight-200)){
      window.scrollTo(0,y);await new Promise(r=>setTimeout(r,18));
     }
     window.scrollTo(0,0);
    });
    const info=await p.evaluate(()=>{
     const images=[...document.querySelectorAll('.in-article-media img')].filter(x=>x.complete&&x.naturalWidth===0).map(x=>x.src);
     const h=document.querySelector('h1');
     return {
      heading:h?.textContent?.trim()||'',
      version:!!document.querySelector('[data-interior-revision="tatra-interior-v2"]'),
      overflowX:document.documentElement.scrollWidth>window.innerWidth,
      font:getComputedStyle(document.body).fontFamily,
      images,
      policyNav:document.querySelectorAll('nav[aria-label="Các chính sách"] a').length,
      productCards:document.querySelectorAll('a[href*="/san-pham/"]').length,
      shell:!!document.querySelector('body[data-interior-shell="tatra-approved-shell-v2"]'),
      approvedHeader:!!document.querySelector('.header[data-sticky-header]'),
      approvedFooter:!!document.querySelector('.footer'),
      serviceToggle:!!document.querySelector('[data-service-toggle]'),
      oldHeader:!!document.querySelector('.site-header'),
      oldGlobalCss:[...document.styleSheets].some(s=>[...((s.href||'').matchAll(/global\.css/g))].length>0),
      logoBox:(()=>{const b=document.querySelector('.header .brand img')?.getBoundingClientRect();return b?{width:Math.round(b.width),height:Math.round(b.height)}:null})(),
      headerBox:(()=>{const b=document.querySelector('.header')?.getBoundingClientRect();return b?{width:Math.round(b.width),height:Math.round(b.height)}:null})(),
      topBar:!!document.querySelector('.topbar'),
      exposedDemoText:/(Đối chiếu nội dung gốc|Xem nội dung gốc|bản demo|NỘI DUNG LƯU TRỮ|Bản thiết kế tham chiếu)/i.test(document.body.innerText),
      cssFont:getComputedStyle(document.querySelector('h1')).fontFamily
     };
    });
    // Compare actual geometry with the approved homepage, not merely the
    // existence of a header. This catches logo centering/spacing regressions.
    const key=c.width+'x'+c.height;
    if(!headerGeometry.has(key)){
      const reference=await ctx.newPage();
      try{
        const response=await reference.goto(base+'?geometry='+key,{waitUntil:'domcontentloaded',timeout:30000});
        if(response?.status()!==200)failures.push('Cannot load approved homepage for header comparison');
        else {
          await reference.evaluate(()=>document.fonts.ready);
          headerGeometry.set(key,await reference.evaluate(geometry));
        }
      }finally{await reference.close()}
    }
    // On pages with scroll-behavior:smooth, scrollTo(0,0) during the lazy-image
    // sweep can still be animating when geometry is sampled. Normalize scroll
    // synchronously and wait for the exact top position before comparing header.
    await p.evaluate(()=>{
      document.documentElement.style.scrollBehavior='auto';
      document.body.style.scrollBehavior='auto';
      window.scrollTo({top:0,left:0,behavior:'instant'});
    });
    await p.waitForFunction(()=>window.scrollY<1,null,{timeout:3000}).catch(()=>{});
    const currentHeader=await p.evaluate(geometry);
    const expectedHeader=headerGeometry.get(key);
    if(expectedHeader){
      for(let i=0;i<expectedHeader.length;i++){
        const reference=expectedHeader[i],actual=currentHeader[i];
        if(!actual||reference.key!==actual.key){
          failures.push('Header structure differs from approved homepage: '+reference.key);break
        }
        if(['x','y','width','height'].some(field=>Math.abs(actual[field]-reference[field])>3)){
          failures.push('Header geometry differs from approved homepage: '+reference.key+' expected '+JSON.stringify(reference)+' actual '+JSON.stringify(actual));
        }
      }
    }
    if(!info.heading)failures.push('Missing page h1');
    if(!info.version)failures.push('Interior design revision missing');
    if(!info.shell)failures.push('Approved shared shell missing');
    if(!info.approvedHeader||!info.approvedFooter||!info.serviceToggle)failures.push('Approved header, footer, or support widget missing');
    if(info.oldHeader)failures.push('Legacy Astro header still present');
    if(!info.topBar)failures.push('Approved topbar absent');
    if(info.oldGlobalCss)failures.push('Legacy global.css was loaded');
    if(info.exposedDemoText)failures.push('Internal demo/source copy visible');
    if(!info.logoBox||info.logoBox.width<80)failures.push('Invalid logo dimensions');
    if(info.overflowX)failures.push('Horizontal overflow');
    if(!info.font.toLowerCase().includes('quicksand'))failures.push('Quicksand missing');
    if(info.images.length)failures.push('Article images unavailable: '+info.images.join(','));
    if(errors.length)failures.push('JavaScript errors: '+errors.join(';'));
    if(/^(privacy|shipping|returns|terms|purchase-guide|payment-guide)/.test(c.name)&&info.policyNav!==6)failures.push('Policy navigation incomplete');

    if(c.name==='contact'&&await p.locator('a[href="tel:02462815896"]').count()===0)failures.push('Phone action missing');
    if(c.name==='pharmaceuticals'){
      const products=await p.locator('main a[href*="/san-pham/"]').count();
      if(products===0)failures.push('Product category has no product links');
    }
    if(['history','activities'].includes(c.name)){
      const group=p.locator('[data-nav-group]').filter({has:p.locator('a.nav-parent',{hasText:'Giới thiệu'})}).first();
      await group.hover();
      const current=group.locator('.nav-sub-items a[aria-current="page"]');
      if(await current.count()!==1)failures.push('Introduction submenu current item missing or duplicated');
      else {
        const currentStyle=await current.evaluate(el=>{const s=getComputedStyle(el);return {borderLeft:s.borderLeftWidth,bg:s.backgroundColor,transform:s.transform}});
        if(currentStyle.borderLeft!=='0px')failures.push('Current submenu has left border '+currentStyle.borderLeft);
      }
      const links=group.locator('.nav-sub-items a');
      if(await links.count()>1){
        const hoverTarget=links.nth((await current.count())&&await current.evaluate(el=>[...el.parentElement.children].indexOf(el))===0?1:0);
        await hoverTarget.hover();
        const hoverStyle=await hoverTarget.evaluate(el=>{const s=getComputedStyle(el);return {borderLeft:s.borderLeftWidth,transform:s.transform,bg:s.backgroundColor}});
        console.log('INTRO_SUBMENU_HOVER_STYLE',c.name,JSON.stringify(hoverStyle));
        if(hoverStyle.borderLeft!=='0px')failures.push('Hover submenu has left border '+hoverStyle.borderLeft);
        if(hoverStyle.transform!=='none' && !hoverStyle.transform.includes('matrix(1, 0, 0, 1'))failures.push('Hover submenu shifts position: '+hoverStyle.transform);
      }
    }
    if(['activities','promotions','health-news'].includes(c.name)){
      const active=p.locator('nav[aria-label="Chuyên mục tin tức"] a[aria-current="page"]');
      if(await active.count()!==1)failures.push('News category active tab missing or duplicated');
      else {
        const style=await active.evaluate(el=>{const s=getComputedStyle(el);return {color:s.color,bg:s.backgroundColor,border:s.borderTopColor}});
        console.log('NEWS_ACTIVE_TAB_STYLE',c.name,JSON.stringify(style));
        if(style.color!=='rgb(255, 255, 255)')failures.push('Active news tab text not white: '+style.color);
        if(style.bg==='rgba(0, 0, 0, 0)'||style.bg==='transparent')failures.push('Active news tab background missing');
      }
    }
    if(c.name==='history' || c.name==='activities'){
      const support=p.locator('[data-service-toggle]');
      await support.click({timeout:6000});
      if(await support.getAttribute('aria-expanded')!=='true')failures.push('Support bubble did not open');
      await p.locator('[data-service-close]').click({timeout:6000});
    }
    if(c.width<800){
     const mobile=p.locator('[data-mobile-toggle]');
     await mobile.click({timeout:6000});
     if(await mobile.getAttribute('aria-expanded')!=='true')failures.push('Approved mobile menu did not open');
     // CSS opens the portal with a 400ms visibility/translate transition.
     // Wait for that transition rather than checking computed visibility on the
     // same animation frame as the user click.
     let drawerVisible=true;
     try{await p.locator('[data-mobile-nav]').waitFor({state:'visible',timeout:2500})}
     catch{drawerVisible=false}
     if(!drawerVisible){
       const debug=await p.evaluate(()=>{
         const e=document.querySelector('[data-mobile-nav]');
         const b=document.querySelector('body');
         if(!e)return {missing:true};
         const cs=getComputedStyle(e),r=e.getBoundingClientRect();
         return {tag:e.tagName,parent:e.parentElement?.tagName,classes:e.className,
           attrs:{style:e.getAttribute('style'),inert:e.hasAttribute('inert'),aria:e.getAttribute('aria-hidden')},
           bodyAttrs:[...b.attributes].map(a=>[a.name,a.value]),
           display:cs.display,visibility:cs.visibility,opacity:cs.opacity,transform:cs.transform,
           width:r.width,height:r.height,right:r.right,left:r.left,computedZ:cs.zIndex,
           docWidth:window.innerWidth,closeStyle:getComputedStyle(document.querySelector('[data-mobile-close]')).display};
       });
       console.log('DRAWER_DIAGNOSTIC',c.name,JSON.stringify(debug));
       failures.push('Approved mobile drawer hidden');
     }
     const close=p.locator('[data-mobile-close]');
     let closeVisible=false;
     try{await close.waitFor({state:'visible',timeout:2500});closeVisible=true}catch{}
     if(!closeVisible)failures.push('Mobile drawer close button not visible');
     else await close.click({timeout:6000});
     if(await mobile.getAttribute('aria-expanded')!=='false')failures.push('Mobile drawer did not close');
    }
    await p.screenshot({path:path.join(output,c.name+'.jpg'),type:'jpeg',quality:70,fullPage:true,timeout:60000});
    results.push({name:c.name,status:response?.status(),...info,failures});
    console.log(failures.length?'FAIL':'PASS',c.name,JSON.stringify(failures));
   }catch(e){failures.push(e.message);results.push({name:c.name,failures});console.log('FAIL',c.name,e.message)}
   finally{if(failures.length)problems.push(c.name);await ctx.close()}
  }
 }finally{await browser.close()}
 fs.writeFileSync(path.join(output,'results.json'),JSON.stringify({base,scenarios:results,failures:problems},null,2));
 console.log('INTERIOR_QA_SUMMARY',JSON.stringify({total:results.length,passed:results.length-problems.length,failed:problems.length}));
 if(problems.length)process.exitCode=1;
})().catch(e=>{console.error(e.stack||e);process.exitCode=1});
