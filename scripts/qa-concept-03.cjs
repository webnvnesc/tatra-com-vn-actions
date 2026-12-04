const {chromium}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve('private-source/dist'),base='/tatra-com-vn-actions/';
const concept=process.argv[2]||'03';if(!['03','04'].includes(concept))throw Error('Unsupported concept');
const types={'.html':'text/html; charset=utf-8','.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.webp':'image/webp','.css':'text/css','.js':'text/javascript'};
const server=http.createServer((req,res)=>{let uri=new URL(req.url,'http://localhost').pathname;let rel=uri.startsWith(base)?uri.slice(base.length):uri.replace(/^\//,'');let f=path.resolve(root,rel);if(!f.startsWith(root+path.sep)&&f!==root){res.writeHead(403).end();return}if(fs.existsSync(f)&&fs.statSync(f).isDirectory())f=path.join(f,'index.html');if(!fs.existsSync(f)){res.writeHead(404).end();return}res.writeHead(200,{'Content-Type':types[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res)});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;const results=[];try{
browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-sandbox']});
for(const [name,width,height] of [['laptop',1366,768],['desktop',1440,900],['wide',1920,1080],['tablet',768,1024],['mobile',390,844],['small-mobile',320,720]]){
const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1,reducedMotion:'reduce'});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const res=await page.goto('http://127.0.0.1:'+server.address().port+base+'design-preview/tatra-home-concept-'+concept+'.html',{waitUntil:'domcontentloaded'});
if(!res.ok())throw Error('HTTP '+res.status());
await page.evaluate(async()=>{await Promise.race([document.fonts.ready,new Promise(r=>setTimeout(r,3500))]);for(const im of document.images)im.loading='eager';await Promise.race([Promise.all([...document.images].map(im=>im.decode().catch(()=>{}))),new Promise(r=>setTimeout(r,7000))])});
const info=await page.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,images:document.images.length,broken:[...document.images].filter(im=>!im.complete||!im.naturalWidth).map(im=>im.src),headings:document.querySelectorAll('h1').length,sections:document.querySelectorAll('main>section').length,pageHeight:document.documentElement.scrollHeight}));
if(info.scrollWidth>width+1||info.broken.length||info.headings!==1||info.images!==18||errors.length||(name==='laptop'&&info.pageHeight<=height))throw Error(name+' '+JSON.stringify({info,errors}));
if(width<=850){await page.locator('.menu-toggle').click();if(await page.locator('.menu-toggle').getAttribute('aria-expanded')!=='true'||!(await page.locator('.nav').isVisible()))throw Error('Mobile menu failed');await page.keyboard.press('Escape');if(await page.locator('.menu-toggle').getAttribute('aria-expanded')!=='false')throw Error('Mobile Escape failed');}
if(concept==='04'){
const initial=await page.locator('[data-caption]').textContent();await page.locator('[data-next]').click();if(await page.locator('[data-caption]').textContent()===initial||!(await page.locator('[data-slide="1"]').isVisible()))throw Error('Banner next failed');await page.locator('[data-prev]').click();if(!(await page.locator('[data-slide="0"]').isVisible()))throw Error('Banner previous failed');
await page.locator('.search-toggle').click();await page.locator('.search-input').fill('ecosip');if(await page.locator('.search-result').count()!==1||!(await page.locator('.search-result').textContent()).includes('ECOSIP'))throw Error('Search failed');await page.keyboard.press('Escape');await page.locator('.search-dialog').waitFor({state:'hidden',timeout:3000});if(!(await page.locator('.search-toggle').evaluate(el=>document.activeElement===el)))throw Error('Search focus restoration failed');
await page.locator('[data-products-next]').click();await page.waitForTimeout(150);if(!(await page.locator('.product-track').evaluate(el=>el.scrollLeft>0)))throw Error('Product scrolling failed');await page.locator('.product-track').evaluate(el=>el.scrollLeft=0);await page.evaluate(()=>window.scrollTo(0,0));
const links=await page.locator('a[href^="'+base+'"]').evaluateAll(nodes=>[...new Set(nodes.map(a=>a.getAttribute('href')))]);const missing=links.filter(h=>{const rel=h.slice(base.length).replace(/\/$/,'');return !fs.existsSync(path.join(root,rel,'index.html'))});if(missing.length)throw Error('Missing routes '+JSON.stringify(missing));
}
if(['laptop','desktop','mobile'].includes(name)){await page.screenshot({path:path.join(root,'design-preview','concept-'+concept+'-'+name+'.jpg'),type:'jpeg',quality:88,fullPage:true,animations:'disabled'});await page.screenshot({path:path.join(root,'design-preview','concept-'+concept+'-'+name+'-first-screen.jpg'),type:'jpeg',quality:90,animations:'disabled'});}
results.push({name,...info,errors});await page.close();
}
fs.writeFileSync(path.join(root,'design-preview','concept-'+concept+'-qa.json'),JSON.stringify(results,null,2));console.log('CONCEPT_'+concept+'_QA',JSON.stringify(results));
}finally{if(browser)await browser.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});
