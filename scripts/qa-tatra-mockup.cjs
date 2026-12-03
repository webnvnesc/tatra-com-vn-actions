'use strict';
const {chromium}=require('playwright-core'),fs=require('node:fs'),path=require('node:path');
const base='https://webnvnesc.github.io/tatra-com-vn-actions/';
const output=path.resolve('qa-mockup');
// Verify final Tatra photo-backed mission panel after dependency-corrected public build.
fs.mkdirSync(output,{recursive:true});
const scenarios=[
 {name:'desktop-1440',width:1440,height:900},
 {name:'wide-1920',width:1920,height:1080},
 {name:'tablet-900',width:900,height:850},
 {name:'mobile-390',width:390,height:844},
 {name:'mobile-320',width:320,height:700},
 {name:'reduced-motion',width:390,height:844,motion:'reduce'}
];
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-sandbox']});
 const results=[];
 try{
 // GitHub Pages may briefly serve the previous deployment while a new Pages release propagates.
 // Block browser QA on a source-stamped revision rather than treating stale assets as UI regressions.
 const expectedRevision='tatra-20261203-menu-v4';
 let revisionReady=false;
 for(let attempt=0;attempt<24;attempt++){
  const probe=await browser.newPage();
  try{
   const response=await probe.goto(base+'?revision_check='+expectedRevision+'&attempt='+attempt,{waitUntil:'domcontentloaded',timeout:25000});
   const observed=await probe.locator('body').getAttribute('data-mockup-revision');
   if(response?.status()===200&&observed===expectedRevision&&await probe.locator('body').getAttribute('data-published-home')==='approved-tatra-home-v1'){revisionReady=true;console.log('DEPLOY_REVISION_READY',expectedRevision,'attempt',attempt+1);break}
   console.log('DEPLOY_REVISION_PENDING',JSON.stringify({attempt:attempt+1,status:response?.status(),observed}));
  }catch(error){console.log('DEPLOY_REVISION_RETRY',attempt+1,error.message.slice(0,160))}
  finally{await probe.close()}
  await new Promise(resolve=>setTimeout(resolve,10000));
 }
 if(!revisionReady)throw new Error('Latest Tatra mockup revision is not deployed: '+expectedRevision);
 for(const sc of scenarios){
  const context=await browser.newContext({viewport:{width:sc.width,height:sc.height},locale:'vi-VN',deviceScaleFactor:1,reducedMotion:sc.motion||'no-preference',isMobile:sc.width<800,hasTouch:sc.width<800});
  const page=await context.newPage(),errors=[],failures=[];
  page.on('pageerror',e=>errors.push(e.message));
  try{
   const url=new URL(base);url.searchParams.set('qa','navmotion_'+process.env.GITHUB_SHA?.slice(0,8)+'_'+sc.name);
   const response=await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:45000});
   if(!response||response.status()!==200)failures.push('HTTP '+response?.status());
   await page.evaluate(async()=>{
    await Promise.race([document.fonts.ready,new Promise(r=>setTimeout(r,3000))]);
    await Promise.race([Promise.all([...document.images].map(img=>img.decode().catch(()=>{}))),new Promise(r=>setTimeout(r,6500))]);
   });
   const layout=await page.evaluate(()=>{
     const rect=(selector)=>{const el=document.querySelector(selector);if(!el)return null;const r=el.getBoundingClientRect();return {left:r.left,right:r.right,width:r.width,center:r.left+r.width/2}};
     return {nav:rect('.header .nav'),logo:rect('.header .brand'),contact:rect('.header .header-contact'),header:rect('.header .header-body'),visibleHints:[...document.querySelectorAll('.nav-sub-hint')].filter(el=>el.getClientRects().length).length};
   });
   if(layout.visibleHints!==0)failures.push('Redundant submenu hint still visible');
   const footerInset=await page.evaluate(()=>{
     const footer=document.querySelector('.footer');
     const columns=document.querySelector('.footer .footer-columns');
     const copyright=document.querySelector('.footer .footer-sub>.container');
     if(!footer||!columns||!copyright)return null;
     const fr=footer.getBoundingClientRect(),cr=columns.getBoundingClientRect(),last=copyright.getBoundingClientRect();
     const style=getComputedStyle(columns);
     const first=columns.firstElementChild?.getBoundingClientRect();
     return {leftInset:Math.round((first?.left||0)-fr.left),rightInset:Math.round(fr.right-cr.right+parseFloat(style.paddingRight)),copyrightLeft:Math.round(last.left-fr.left+parseFloat(getComputedStyle(copyright).paddingLeft)),columns:Math.round(cr.width),paddingLeft:style.paddingLeft};
   });
   if(!footerInset)failures.push('Footer missing');
   else{
     const minimum=sc.width<=560?20:sc.width<=1000?24:38;
     if(footerInset.leftInset<minimum)failures.push('Footer logo too close to left edge ('+footerInset.leftInset+'px)');
     if(footerInset.rightInset<minimum)failures.push('Footer content too close to right edge ('+footerInset.rightInset+'px)');
     if(footerInset.copyrightLeft<minimum)failures.push('Copyright too close to edge ('+footerInset.copyrightLeft+'px)');
     console.log('FOOTER_INSET',sc.name,JSON.stringify(footerInset));
   }

   if(sc.width>=1350&&layout.nav&&layout.header){
     const offset=Math.abs(layout.nav.center-layout.header.center);
     if(offset>34)failures.push('Main navigation is not centered ('+Math.round(offset)+'px)');
     if(layout.nav.width>760)failures.push('Navigation items still too far apart ('+Math.round(layout.nav.width)+'px)');
     if(layout.logo&&layout.nav.left-layout.logo.right<25)failures.push('Logo and nav overlap or are too close');
     if(layout.contact&&layout.contact.left-layout.nav.right<25)failures.push('Nav and contact overlap or are too close');
   }
   // Brand background is lazy-loaded. Scroll into view and await image decode before asserting.
   await page.locator('.brand-statement').scrollIntoViewIfNeeded();
   await page.locator('.brand-promise-photo').evaluate(async img=>{
     if(!img.complete)await new Promise(resolve=>{img.addEventListener('load',resolve,{once:true});img.addEventListener('error',resolve,{once:true});setTimeout(resolve,9000)});
     if(img.naturalWidth)await img.decode().catch(()=>{});
   });
   const statement=await page.evaluate(()=>{
     const section=document.querySelector('.brand-statement');
     const title=section?.querySelector('h2');
     const before=section?getComputedStyle(section,'::before'):null;
     const after=section?getComputedStyle(section,'::after'):null;
     return {
       images:section?.querySelectorAll('img').length??-1,
       backgroundPhoto:section?.querySelector('.brand-promise-photo')?.getAttribute('src')||'',
       backgroundRendered:section?.querySelector('.brand-promise-photo')?.naturalWidth||0,
       featureCount:section?.querySelectorAll('.brand-feature').length??-1,
       tint:!!section?.querySelector('.brand-promise-shade'),
       dividers:section?.querySelectorAll('.brand-divider').length??-1,
       heading:title?.textContent?.trim()||'',
       before:before?.content||'',
       after:after?.content||'',
       width:section?.scrollWidth||0
     };
   });
   if(statement.images!==1)failures.push('Expected one verified original background photo');
   if(!statement.backgroundPhoto.includes('servicep')&&!statement.backgroundPhoto.includes('/design-preview/assets/'))failures.push('Brand photo is not a Tatra original asset');
   if(statement.backgroundRendered===0)failures.push('Tatra brand photo failed to load');
   if(statement.featureCount!==3)failures.push('Expected 3 Tatra field highlights');
   if(!statement.tint)failures.push('Photo tint missing');
   if(statement.dividers!==0)failures.push('Hairline divider remains in statement');
   if(statement.before!=='none'||statement.after!=='none')failures.push('Decorative hairline pseudo elements remain');
   if(!statement.heading.includes('Improving')||!statement.heading.includes('Quality of Life'))failures.push('Brand slogan missing');
   // Validate the latest interface changes with real browser interactions.
   const iconAlignment=await page.evaluate(()=>{
     const items=['.header-contact','.about .action','.product-section .action','.brand-promise-link'];
     return items.map(selector=>{
       const el=document.querySelector(selector),svg=el?.querySelector('.cta-icon svg');
       if(!el||!svg)return {selector,missing:true};
       const a=el.getBoundingClientRect(),b=svg.getBoundingClientRect();
       return {selector,difference:Math.round(Math.abs((a.top+a.height/2)-(b.top+b.height/2)))};
     });
   });
   for(const item of iconAlignment){
     if(item.missing&&sc.width>1150)failures.push('CTA icon missing '+item.selector);
     if(!item.missing&&item.difference>3)failures.push('CTA icon misaligned '+item.selector+' by '+item.difference+'px');
   }
   // The activity card must show a verified Tatra article photo instead of the Ta. placeholder.
   const activity=page.locator('.news .story').filter({has:page.locator('h3:text-is("Tatra Mừng Xuân 2018")')});
   if(await activity.count()!==1)failures.push('Tatra activity article card missing');
   else{
     const href=await activity.getAttribute('href');
     const image=activity.locator('.story-photo img');
     if(!href?.includes('/tatra-mung-xuan-2018'))failures.push('Activity card does not link to the source article');
     if(await image.count()!==1)failures.push('Activity card photo missing');
     else if(await image.evaluate(img=>img.complete&&img.naturalWidth===0))failures.push('Activity article image could not load');
   }
   if(await page.locator('.accuracy').count())failures.push('Bottom mockup disclaimer still visible');
   if((await page.locator('.footer-sub').innerText()).includes('Bản mockup duyệt giao diện'))failures.push('Footer still contains mockup disclaimer');
   // Menu flyouts must not animate the whole text-containing box or slide the links.
   if(sc.width>=1350){
     const hover=await page.evaluate(()=>{
       const panel=document.querySelector('.header .nav-group .nav-sub');
       const link=document.querySelector('.header .nav-sub-items a');
       if(!panel||!link)return null;
       return {
         transform:getComputedStyle(panel).transform,
         transition:getComputedStyle(panel).transitionProperty,
         linkTransform:getComputedStyle(link).transform
       };
     });
     if(!hover)failures.push('Menu flyout missing');
     else{
       if(hover.transform!=='none')failures.push('Menu flyout still transforms: '+hover.transform);
       if(hover.linkTransform!=='none')failures.push('Menu text link still transforms: '+hover.linkTransform);
       if(hover.transition.includes('transform'))failures.push('Menu flyout still animates transforms');
     }
     const testLink=page.locator('.header [data-nav-group] .nav-sub-items a').first();
     await testLink.evaluate(el=>{el.dispatchEvent(new MouseEvent('mouseenter',{bubbles:true}))});
   }
   const facebook=page.locator('.footer a[href="https://www.facebook.com/duocphamtatra"]');
   if(await facebook.count()!==1)failures.push('Footer Facebook link missing');
   const support=page.locator('[data-service-toggle]');
   if(await support.count()!==1)failures.push('Floating service button missing');
   else{
     await support.click();
     if(await support.getAttribute('aria-expanded')!=='true')failures.push('Service bubble did not open');
     const panel=page.locator('[data-service-panel]');
     if(!await panel.isVisible())failures.push('Service chat panel invisible');
     await page.locator('[data-chat-prompt]').first().click();
     if(await page.locator('.service-message-user').count()<1)failures.push('FAQ chat did not record question');
     if(await page.locator('.service-message-agent').count()<2)failures.push('FAQ chat did not answer');
     await page.locator('[data-chat-input]').fill('Địa chỉ công ty');
     await page.locator('[data-chat-form] button[type="submit"]').click();
     if(await page.locator('.service-message-user').count()<2)failures.push('Chat input send failed');
     await page.locator('[data-service-close]').click();
     if(await support.getAttribute('aria-expanded')!=='false')failures.push('Service bubble did not close');
   }
   // Article cards should use original-resolution sources, not the medium thumb path.
   const articleSources=await page.locator('.news .story-photo img').evaluateAll(imgs=>imgs.map(img=>({url:img.currentSrc||img.src,complete:img.complete,width:img.naturalWidth})));
   if(articleSources.some(image=>image.url.includes('/thumb/medium/')))failures.push('Article still uses small thumbnail');
   if(articleSources.some(image=>image.complete&&image.width===0))failures.push('Original-resolution article image unavailable');
   await page.evaluate(()=>window.scrollTo(0,380));
   await page.waitForTimeout(400);
   const stickyVisual=await page.evaluate(()=>{
     const logo=document.querySelector('.header .brand img');
     const header=document.querySelector('.header');
     return {compact:header?.classList.contains('is-scrolled'),blur:getComputedStyle(header).backdropFilter,scale:getComputedStyle(logo).transform};
   });
   if(!stickyVisual.compact)failures.push('Sticky header did not become compact');
   if(stickyVisual.blur==='none')failures.push('Sticky header blur missing');
   if(stickyVisual.scale==='none')failures.push('Sticky logo scale missing');
   const desktop=page.locator('.nav');
   const isDesktop=await desktop.isVisible();
   if(sc.width>1150&&!isDesktop)failures.push('Desktop nav hidden');
   if(sc.width<=1150&&isDesktop)failures.push('Desktop nav visible on mobile');
   if(sc.width>1150){
    const menu=page.locator('[data-nav-group]').filter({has:page.locator('.nav-parent:text-is("Sản phẩm")')});
    if(await menu.count()!==1)failures.push('Product menu missing');
    else{
     const toggle=menu.locator('[data-nav-toggle]');
     await toggle.click();
     if(await toggle.getAttribute('aria-expanded')!=='true')failures.push('Click dropdown did not expand');
     if(await menu.locator('.nav-sub-items a').count()<5)failures.push('Product submenu links missing');
     try{await menu.locator('.nav-sub').waitFor({state:'visible',timeout:2200})}catch{failures.push('Dropdown invisible')}
     await page.keyboard.press('Escape');
     if(await toggle.getAttribute('aria-expanded')!=='false')failures.push('Escape did not close dropdown');
    }
   }else{
    const button=page.locator('[data-mobile-toggle]');
    if(!await button.isVisible())failures.push('Mobile toggle hidden');
    else{
     await button.click();
     const drawer=page.locator('[data-mobile-nav]');
     if(await button.getAttribute('aria-expanded')!=='true')failures.push('Mobile drawer did not open');
     try{await drawer.waitFor({state:'visible',timeout:2200})}catch{failures.push('Mobile drawer invisible')}
     const group=drawer.locator('[data-mobile-group]').filter({hasText:'Sản phẩm'});
     await group.locator('summary').click({timeout:6000});
     if(!(await group.evaluate(el=>el.open)))failures.push('Mobile product accordion did not open');
     if(await group.locator('a').count()<5)failures.push('Mobile product destinations missing');
     await page.screenshot({path:path.join(output,sc.name+'-menu.jpg'),type:'jpeg',quality:72,timeout:30000});
     await page.keyboard.press('Escape');
     if(await button.getAttribute('aria-expanded')!=='false')failures.push('Escape did not close mobile menu');
    }
   }
   const slides=page.locator('[data-hero-slide]');
   if(await slides.count()!==3)failures.push('Not three original banners');
   else{
    // Autoplay can advance while image checks run, so assert relative transitions.
    const current=async()=>page.locator('[data-hero-slide][aria-hidden="false"]').evaluate(el=>[...el.parentElement.children].indexOf(el));
    const pause=page.locator('[data-hero-pause]');
    await pause.click();
    if(await pause.getAttribute('aria-pressed')!=='true')failures.push('Slider pause failed');
    const start=await current();
    await page.locator('[data-hero-next]').click();
    if(await current()!==(start+1)%3)failures.push('Next slider does not advance relative to current slide');
    await page.locator('[data-hero-prev]').click();
    if(await current()!==start)failures.push('Previous slider does not return relative to current slide');
    await page.locator('[data-hero-next]').click();
    if(await current()!==(start+1)%3)failures.push('Manual slide while paused failed');
    await pause.click();
    if(await pause.getAttribute('aria-pressed')!=='false')failures.push('Slider resume failed');
   }
   if(sc.motion==='reduce'){
    const animation=await page.locator('[data-hero-progress]').evaluate(el=>getComputedStyle(el).animationName);
    if(animation!=='none')failures.push('Reduced motion still animates slider');
   }
   const info=await page.evaluate(()=>{
    const broken=[...document.images].filter(x=>x.complete&&x.naturalWidth===0).map(x=>x.src);
    const navLinks=[...document.querySelectorAll('[data-nav-sub] a')].length;
    return {scrollWidth:document.documentElement.scrollWidth,viewport:innerWidth,broken,navLinks,images:document.images.length,bodyFont:getComputedStyle(document.body).fontFamily,heroHeight:document.querySelector('[data-hero]').getBoundingClientRect().height};
   });
   if(info.scrollWidth>info.viewport)failures.push('Horizontal overflow '+info.scrollWidth);
   if(info.broken.length)failures.push('Broken images '+info.broken.join(', '));
   if(!info.bodyFont.toLowerCase().includes('quicksand'))failures.push('Wrong font');
   if(errors.length)failures.push('JS '+errors.join(';'));
   // Scroll checks are deferred until the page is no longer focused on the slider.
   await page.locator('.categories').scrollIntoViewIfNeeded();
   await page.waitForTimeout(450);
   const scrolled=await page.evaluate(()=>({sticky:document.querySelector('.header').classList.contains('is-scrolled'),backVisible:document.querySelector('[data-back-top]').classList.contains('is-visible')}));
   if(!scrolled.sticky)failures.push('Sticky nav did not update');
   if(!scrolled.backVisible)failures.push('Back-to-top did not show');
   await page.locator('[data-back-top]').click();
   await page.waitForTimeout(sc.motion==='reduce'?150:850);
   if(await page.evaluate(()=>scrollY)>400)failures.push('Back to top failed');
   await page.screenshot({path:path.join(output,sc.name+'.jpg'),fullPage:true,type:'jpeg',quality:72,timeout:55000});
   results.push({name:sc.name,http:response?.status(),...info,failures,errors});
   console.log(failures.length?'FAIL':'PASS',sc.name,JSON.stringify({failures,heroHeight:info.heroHeight,images:info.images,links:info.navLinks}));
  }catch(e){failures.push(String(e.message));results.push({name:sc.name,failures,errors});console.log('FAIL',sc.name,JSON.stringify(failures));}
  finally{await context.close();}
 }
 }finally{await browser.close()}
 const failed=results.filter(x=>x.failures.length);
 fs.writeFileSync(path.join(output,'report.json'),JSON.stringify({site:base,capturedAt:new Date().toISOString(),scenarios:results,failed:failed.length},null,2));
 console.log('MOCKUP_QA_RESULT',JSON.stringify({total:results.length,passed:results.length-failed.length,failed:failed.length}));
 if(failed.length)process.exitCode=1;
})().catch(e=>{console.error(e.stack||e);process.exitCode=1});
