'use strict';
const {chromium}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path');
const site='https://webnvnesc.github.io/tatra-com-vn-actions/design-preview/tatra-home-real.html';
// Visual check: original Tatra servicep image mission section after public deployment.
const out=path.resolve('docs/visual-review');
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-sandbox']});
 const summary=[];
 try{
  for(const [label,width,height] of [['desktop',1440,900],['wide',1920,1080],['mobile',390,844]]){
   const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,locale:'vi-VN',isMobile:width<700,hasTouch:width<700});
   const page=await context.newPage();
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   const response=await page.goto(site+'?v='+process.env.GITHUB_SHA?.slice(0,8),{waitUntil:'domcontentloaded',timeout:55000});
   await page.evaluate(async()=>{
    await Promise.race([document.fonts.ready,new Promise(r=>setTimeout(r,3000))]);
    const step=Math.max(300,window.innerHeight-170);
    for(let y=0;y<document.documentElement.scrollHeight;y+=step){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,55))}
    window.scrollTo(0,0);
   });
   // Wait for locally bundled Tatra images before visual inspection.
   await page.evaluate(async()=>{
    const images=[...document.images];
    await Promise.race([Promise.all(images.map(img=>img.decode().catch(()=>{}))),new Promise(r=>setTimeout(r,9000))]);
   });
   await page.waitForTimeout(450);
   const info=await page.evaluate(()=>{
    const getRect=s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();return {left:Math.round(r.left),right:Math.round(r.right),width:Math.round(r.width),height:Math.round(r.height)}};
    const imgs=[...document.querySelectorAll('img')].map(i=>({src:i.currentSrc||i.src,w:i.naturalWidth,h:i.naturalHeight,displayWidth:Math.round(i.getBoundingClientRect().width),alt:i.alt,broken:i.complete&&i.naturalWidth===0}));
    return {scrollWidth:document.documentElement.scrollWidth,viewportWidth:innerWidth,bodyHeight:document.documentElement.scrollHeight,header:getRect('.header-body'),about:getRect('.about-content'),categories:getRect('.cat-grid'),products:getRect('.product-section-inner'),news:getRect('.news-grid'),footer:getRect('.footer-columns'),headline:getRect('.sec-heading'),images:imgs,sections:[...document.querySelectorAll('main>section')].map(e=>({name:e.className,y:Math.round(e.getBoundingClientRect().top+scrollY),h:Math.round(e.getBoundingClientRect().height)})),font:getComputedStyle(document.body).fontFamily};
   });
   // Snapshot the actual brand panel in-viewport; scroll-reveal content needs to settle.
   const statement=page.locator('.brand-statement');
   await statement.scrollIntoViewIfNeeded();
   await page.waitForTimeout(950);
   await statement.screenshot({path:path.join(out,'tatra-brand-panel-'+label+'.jpg'),type:'jpeg',quality:85,timeout:25000});
   await page.evaluate(()=>{const shade=document.querySelector('.brand-promise-shade');if(shade)shade.style.opacity='0'});
   await statement.screenshot({path:path.join(out,'tatra-brand-original-photo-'+label+'.jpg'),type:'jpeg',quality:84,timeout:25000});
   await page.evaluate(()=>{const shade=document.querySelector('.brand-promise-shade');if(shade)shade.style.opacity=''});
   await page.evaluate(()=>{document.querySelectorAll('[data-motion]').forEach(el=>el.classList.add('motion-visible'))});
   await page.waitForTimeout(700);
   await page.screenshot({path:path.join(out,'tatra-home-after-'+label+'.jpg'),fullPage:true,type:'jpeg',quality:72,timeout:55000});
   if(label==='desktop'){
     const altUrls=[
       ['about_bg','https://bizweb.dktcdn.net/100/322/438/themes/673466/assets/about_bg.jpg?1756890023953'],
       ['servicep','https://bizweb.dktcdn.net/100/322/438/themes/673466/assets/servicep.jpg?1756890023953'],
       ['slider_2','https://bizweb.dktcdn.net/100/322/438/themes/673466/assets/slider_2.jpg?1756890023953'],
       ['slider_3','https://bizweb.dktcdn.net/100/322/438/themes/673466/assets/slider_3.jpg?1756890023953']
     ];
     await page.setContent('<html><head><style>body{font-family:Arial;margin:0;background:#ebf3f9}.grid{display:grid;grid-template-columns:1fr 1fr;gap:12px;padding:12px}.item{background:white;padding:9px}.item h2{font-size:16px;margin:0 0 8px}.item img{width:100%;height:350px;object-fit:contain;background:#dbeaf6}</style></head><body><div class="grid">'+altUrls.map(([name,url])=>'<div class="item"><h2>'+name+'</h2><img src="'+url+'"></div>').join('')+'</div></body></html>');
     await page.evaluate(async()=>{await Promise.race([Promise.all([...document.images].map(img=>img.decode().catch(()=>{}))),new Promise(r=>setTimeout(r,12000))])});
     await page.screenshot({path:path.join(out,'tatra-verified-background-candidates.jpg'),fullPage:true,type:'jpeg',quality:82,timeout:45000});
   }

   summary.push({label,status:response.status(),errors,...info});
   console.log('SCREENSHOT',label,JSON.stringify({status:response.status(),header:info.header,section:info.sections,broken:info.images.filter(i=>i.broken).map(i=>i.src),width:info.scrollWidth}));
   await context.close();
  }
 }finally{await browser.close()}
 fs.writeFileSync(path.join(out,'after.json'),JSON.stringify({site,capturedAt:new Date().toISOString(),summary},null,2));
})().catch(e=>{console.error(e.stack||e);process.exitCode=1});
