'use strict';
const {chromium}=require('playwright-core');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:900},locale:'vi-VN'});
 for(const u of ['https://www.tatra.com.vn/','https://www.tatra.com.vn/lien-he','https://www.tatra.com.vn/hoat-dong-khac']){
 try{
  const response=await page.goto(u,{waitUntil:'domcontentloaded',timeout:40000});
  const info=await page.evaluate(()=>{
   const nodes=[...document.querySelectorAll('footer,.footer,.footer-main,#footer,.footer-widget')].filter(x=>getComputedStyle(x).display!=='none');
   let best=nodes.sort((a,b)=>(b.innerText||'').length-(a.innerText||'').length)[0];
   const head=document.querySelector('header,.header')||document.body;
   const navs=[...head.querySelectorAll('nav,ul')].filter(el=>el.querySelectorAll('a[href]').length>=3).slice(0,7).map(x=>({tag:x.tagName,cls:x.className,html:x.outerHTML.slice(0,11000)}));
   const imgs=[...document.querySelectorAll('img[src]')].filter(i=>i.src.includes('articles')||i.src.includes('logo-footer')).slice(0,12).map(x=>({src:x.currentSrc||x.src,alt:x.alt,w:x.naturalWidth,h:x.naturalHeight}));
   return {title:document.title,footerText:(best?.innerText||'').slice(0,6500),footerHTML:(best?.outerHTML||'').slice(0,18000),navs,images:imgs};
  });
  console.log('SITE_UI_START '+u+' '+response.status());
  console.log(JSON.stringify(info));
  console.log('SITE_UI_END '+u);
 }catch(e){console.error('SITE_UI_ERROR '+u+' '+e.message)}
 }
 await browser.close();
})().catch(e=>{console.error(e.stack||e);process.exitCode=1});
