import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

// The workflow runs this script from shorts-bot/animation.
const root=path.resolve('.');
const out=path.join(root,'preview.mp4');
const server=http.createServer((req,res)=>{
 const name=decodeURIComponent((req.url||'/').split('?')[0]);
 const file=path.resolve(root,'.'+name);
 if(!file.startsWith(root)){res.writeHead(403);return res.end();}
 if(!fs.existsSync(file)){console.error('404:',name);res.writeHead(404);return res.end('not found');}
 res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.html')?'text/html':'application/octet-stream');
 fs.createReadStream(file).pipe(res);
}).listen(0,'127.0.0.1');
await new Promise(r=>server.on('listening',r));
let browser;
try{
 browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 const page=await browser.newPage({viewport:{width:480,height:854},deviceScaleFactor:1});
 page.on('pageerror',e=>console.error('Browser page error:',e.stack||e.message));
 page.on('console',m=>{if(m.type()==='error')console.error('Browser console:',m.text());});
 page.on('requestfailed',r=>console.error('Request failed:',r.url(),r.failure()?.errorText));
 await page.goto(`http://127.0.0.1:${server.address().port}/index.html`);
 try{await page.waitForFunction(()=>window.ready===true,{timeout:60000});}
 catch(e){console.error('Scene startup failed. Page URL:',page.url());console.error('Scene startup error:',e.message);throw e;}
 const frames=path.join(root,'frames');fs.rmSync(frames,{recursive:true,force:true});fs.mkdirSync(frames,{recursive:true});
 const total=144;
 for(let f=0;f<total;f++){
  const data=await page.evaluate(f=>{window.renderFrame(f);return document.querySelector('canvas').toDataURL('image/jpeg',.88);},f);
  fs.writeFileSync(path.join(frames,`f${String(f).padStart(4,'0')}.jpg`),Buffer.from(data.split(',')[1],'base64'));
  if(f%24===0)console.log(`Rendered ${f}/${total} frames`);
 }
 execFileSync('ffmpeg',['-y','-hide_banner','-loglevel','error','-framerate','12','-i',path.join(frames,'f%04d.jpg'),'-c:v','libx264','-preset','veryfast','-pix_fmt','yuv420p','-movflags','+faststart',out],{stdio:'inherit'});
 console.log('Preview created:',out);
}finally{if(browser)await browser.close();server.close();}
