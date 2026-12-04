const {chromium}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve('private-source/dist'),base='/tatra-com-vn-actions/';
const types={'.html':'text/html; charset=utf-8','.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.webp':'image/webp','.css':'text/css','.js':'text/javascript'};
const server=http.createServer((req,res)=>{let uri=new URL(req.url,'http://localhost').pathname;let rel=uri.startsWith(base)?uri.slice(base.length):uri.replace(/^\//,'');let f=path.resolve(root,rel);if(!f.startsWith(root+path.sep)&&f!==root){res.writeHead(403).end();return}if(fs.existsSync(f)&&fs.statSync(f).isDirectory())f=path.join(f,'index.html');if(!fs.existsSync(f)){res.writeHead(404).end();return}res.writeHead(200,{'Content-Type':types[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res)});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;const results=[];try{
browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-sandbox']});
for(const [name,width,height] of [['desktop',1440,900],['wide',1920,1080],['tablet',768,1024],['mobile',390,844],['small-mobile',320,720]]){
const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1,reducedMotion:'reduce'});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const res=await page.goto('http://127.0.0.1:'+server.address().port+base+'design-preview/tatra-home-concept-03.html',{waitUntil:'domcontentloaded'});
if(!res.ok())throw Error('HTTP '+res.status());
await page.evaluate(async()=>{await Promise.race([document.fonts.ready,new Promise(r=>setTimeout(r,3500))]);for(const im of document.images)im.loading='eager';await Promise.race([Promise.all([...document.images].map(im=>im.decode().catch(()=>{}))),new Promise(r=>setTimeout(r,7000))])});
const info=await page.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,images:document.images.length,broken:[...document.images].filter(im=>!im.complete||!im.naturalWidth).map(im=>im.src),headings:document.querySelectorAll('h1').length,sections:document.querySelectorAll('main>section').length}));
if(info.scrollWidth>width+1||info.broken.length||info.headings!==1||info.images!==18||errors.length)throw Error(name+' '+JSON.stringify({info,errors}));
if(width<=850){await page.locator('.menu-toggle').click();if(await page.locator('.menu-toggle').getAttribute('aria-expanded')!=='true'||!(await page.locator('.nav').isVisible()))throw Error('Mobile menu failed');await page.keyboard.press('Escape');if(await page.locator('.menu-toggle').getAttribute('aria-expanded')!=='false')throw Error('Mobile Escape failed');}
if(name==='desktop'||name==='mobile'){await page.screenshot({path:path.join(root,'design-preview','concept-03-'+name+'.jpg'),type:'jpeg',quality:82,fullPage:true,animations:'disabled'});await page.screenshot({path:path.join(root,'design-preview','concept-03-'+name+'-first-screen.jpg'),type:'jpeg',quality:90,animations:'disabled'});}
results.push({name,...info,errors});await page.close();
}
fs.writeFileSync(path.join(root,'design-preview','concept-03-qa.json'),JSON.stringify(results,null,2));console.log('CONCEPT_03_QA',JSON.stringify(results));
}finally{if(browser)await browser.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});
