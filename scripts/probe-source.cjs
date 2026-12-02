'use strict';
const fs=require('node:fs');
const {chromium}=require('playwright-core');
const root='https://www.tatra.com.vn';
const urlPaths=['/','/sitemap.xml','/robots.txt','/products.json?limit=250','/collections.json?limit=250','/pages.json?limit=250','/tin-tuc','/duoc-pham','/thiet-bi-y-te','/my-pham','/thuc-pham-bao-ve-suc-khoe','/gioi-thieu','/lien-he'];
// Probe only public pages and product catalogue for the design migration.
const inspected=[];
const browserPaths=['/','/duoc-pham','/thiet-bi-y-te','/my-pham','/thuc-pham-bao-ve-suc-khoe','/tin-tuc','/hoat-dong-khac','/gioi-thieu','/lien-he','/kem-giam-dau-ecosip','/tuyen-dung-vi-tri-trinh-duoc-vien-khu-vuc'];
async function request(p){
 const item={path:p};
 try{
  const r=await fetch(root+p,{headers:{'User-Agent':'Mozilla/5.0 (compatible; TatraWebsiteMigrationAudit/1.0)'},signal:AbortSignal.timeout(19000)});
  const txt=await r.text();
  item.status=r.status;item.contentType=r.headers.get('content-type');
  item.length=txt.length;
  item.sample=txt.slice(0,(item.contentType||'').includes('json')?850:250);
  if(txt.startsWith('{')||txt.startsWith('[')){
   try{const j=JSON.parse(txt);item.jsonKeys=Object.keys(j);for(const [key,value] of Object.entries(j))if(Array.isArray(value))item[key+'Count']=value.length;}catch{}
  }
  if(p.includes('sitemap')&&txt.includes('<loc>'))item.urls=[...txt.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]).slice(0,100);
  if(p==='/robots.txt')item.sample=txt.slice(0,2500);
 }catch(e){item.error=String(e.message)}
 console.log('REQUEST',p,item.status,item.length,item.error||'');
 return item;
}
function selectorsReport(page){return page.evaluate(()=>{
 const sels=['.product-content','.product-detail','.product-info','.product_description','.product-description','.product-detail-content','.product-tabs','.tab-content','.details-product','.rte','.article-content','.article-body','.article-details','.content-article','.content-page','.page-content','.page-detail','.blog-content','.blog-articles','.article-item','.blog-item','.product-grid','.products-view','.product-block','.title-head','.product-name','article','main','#main','.main-content','.bread-crumb','.breadcrumb','.sidebar'];
 const report=sels.map(selector=>({selector,n:document.querySelectorAll(selector).length,examples:[...document.querySelectorAll(selector)].slice(0,3).map(el=>({chars:(el.innerText||'').trim().length,text:(el.innerText||'').replace(/\s+/g,' ').slice(0,180),html:(el.innerHTML||'').length}))})).filter(x=>x.n>0);
 const unique=(x,limit=150)=>[...new Set(x)].slice(0,limit);
 const links=[...document.querySelectorAll('a[href]')].map(a=>({text:(a.textContent||'').replace(/\s+/g,' ').trim().slice(0,85),href:a.href})).filter(a=>a.href.startsWith(location.origin)&&a.href!==location.origin+'/');
 const metadata=[...document.querySelectorAll('meta[property],meta[name]')].filter(el=>/(description|og:image|og:type|keywords|og:title)/.test(el.getAttribute('property')||el.getAttribute('name')||'')).map(el=>({key:el.getAttribute('property')||el.getAttribute('name'),value:el.content})).slice(0,20);
 const images=[...document.images].filter(i=>i.naturalWidth>130).map(i=>({src:i.currentSrc||i.src,alt:i.alt,w:i.naturalWidth,h:i.naturalHeight,near:i.closest('a')?.href})).slice(0,30);
 const headings=[...document.querySelectorAll('h1,h2,h3')].map(h=>({tag:h.tagName,text:(h.innerText||'').trim()})).slice(0,30);
 const anchors=[...document.querySelectorAll('a[href]')].filter(a=>a.href.startsWith(location.origin)&&a.getBoundingClientRect().width>0).map(a=>({href:a.href,text:(a.innerText||'').trim().slice(0,60)}));
 return {title:document.title,canonical:document.querySelector('link[rel="canonical"]')?.href||'',metadata,headings,selectors:report,images,links:links.slice(0,140),anchors:anchors.slice(0,100),htmlLength:document.documentElement.outerHTML.length};
});}
(async()=>{
 const requests=[];
 for(const p of urlPaths){requests.push(await request(p));}
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-sandbox']});
 const pages=[];
 try{
  for(const p of browserPaths){
   const page=await browser.newPage({viewport:{width:1440,height:900}});
   try{const response=await page.goto(root+p,{waitUntil:'domcontentloaded',timeout:45000});await page.waitForTimeout(350);const data=await selectorsReport(page);pages.push({path:p,status:response?.status(),...data});console.log('PAGE',p,response?.status(),data.headings[0]?.text,data.links.length);}catch(e){pages.push({path:p,error:String(e.message)});console.log('PAGE_ERROR',p,e.message)}finally{await page.close();}
  }
 }finally{await browser.close()}
 fs.mkdirSync('docs',{recursive:true});
 fs.writeFileSync('docs/tatra-source-probe.json',JSON.stringify({capturedAt:new Date().toISOString(),root,requests,pages},null,2)+'\n');
})().catch(e=>{console.error(e);process.exitCode=1});
