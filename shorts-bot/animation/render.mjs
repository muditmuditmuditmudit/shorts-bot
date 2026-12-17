import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

// The workflow runs this script from shorts-bot/animation.
const root=path.resolve('.');
const out=path.join(root,'preview.mp4');
const FPS=15, DURATION=42, TOTAL=FPS*DURATION, WIDTH=480, HEIGHT=854;

function makeSoundtrack(file) {
  const sampleRate=22050, samples=sampleRate*DURATION;
  const wav=Buffer.alloc(44+samples*4);
  wav.write('RIFF',0); wav.writeUInt32LE(36+samples*4,4);
  wav.write('WAVE',8); wav.write('fmt ',12); wav.writeUInt32LE(16,16);
  wav.writeUInt16LE(1,20); wav.writeUInt16LE(2,22);
  wav.writeUInt32LE(sampleRate,24); wav.writeUInt32LE(sampleRate*4,28);
  wav.writeUInt16LE(4,32); wav.writeUInt16LE(16,34);
  wav.write('data',36); wav.writeUInt32LE(samples*4,40);

  const bells=[7.6,14.95,21.0,37.7];
  const chordSet=[
    [73.42,110.00,146.83,220.00],
    [58.27,87.31,116.54,174.61],
    [65.41,98.00,130.81,196.00],
    [55.00,82.41,110.00,164.81]
  ];
  const melody=[220.00,261.63,293.66,349.23,293.66,261.63,196.00,220.00];
  let seed=94117, filteredNoise=0;
  const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};

  for(let i=0;i<samples;i++){
    const t=i/sampleRate;
    const fade=Math.min(1,t/1.8,(DURATION-t)/1.3);
    const chord=chordSet[Math.min(3,Math.floor(t/10.5))];
    const slow=0.82+0.18*Math.sin(2*Math.PI*0.075*t);
    let pad=0;
    for(let k=0;k<chord.length;k++) pad+=Math.sin(2*Math.PI*chord[k]*t+(k*0.17))*[0.22,0.15,0.11,0.055][k];
    pad*=0.042*slow*fade;

    // Soft low suspense drone under the musical harmony.
    const drone=(Math.sin(2*Math.PI*46.25*t)+0.45*Math.sin(2*Math.PI*69.3*t))*0.018*fade;

    // Filtered station air and distant wind, kept low below the music.
    const white=(random()*2)-1;
    filteredNoise=filteredNoise*0.965+white*0.035;
    let ambience=filteredNoise*0.023*fade;

    // A delicate ticking clock, then silence while the shadow moves.
    const tickPhase=t%0.72;
    let tick=0;
    if(t<20.5 && tickPhase<0.045){
      const e=Math.exp(-tickPhase*90);
      tick=(Math.sin(2*Math.PI*(1500-600*tickPhase/0.045)*tickPhase)+0.3*Math.sin(2*Math.PI*2450*tickPhase))*e*0.12;
    }

    // Resonant station bell tones with a long, soft decay.
    let bell=0;
    for(const bt of bells){
      const dt=t-bt;
      if(dt>=0 && dt<2.8){
        const env=Math.exp(-dt*1.8);
        bell+=(Math.sin(2*Math.PI*880*dt)+0.55*Math.sin(2*Math.PI*1320*dt)+0.22*Math.sin(2*Math.PI*1760*dt))*env*0.095;
      }
    }

    // Small plucked notes create a restrained, cinematic mystery motif.
    const notePhase=t%1.55, noteIndex=Math.floor(t/1.55)%melody.length;
    const pluck=Math.sin(2*Math.PI*melody[noteIndex]*notePhase)*Math.exp(-notePhase*3.7)*0.028*fade;

    // Short, airy risers lead into the moving shadow and the train reveal.
    let whoosh=0;
    for(const start of [13.9,19.8,27.9,33.3]){
      const dt=t-start;
      if(dt>=0 && dt<1.15){
        const e=Math.sin(Math.PI*dt/1.15);
        whoosh+=filteredNoise*e*0.11;
      }
    }

    // Train enters: layered low motor, rhythmic wheel joints and steam release.
    let train=0;
    const trainAge=t-20.5;
    if(trainAge>=0 && trainAge<17.5){
      const approach=Math.min(1,trainAge/3.5);
      const depart=Math.min(1,Math.max(0,(38-trainAge-15)/2.8));
      const level=(0.25+0.75*approach)*depart;
      train+=Math.sin(2*Math.PI*48*t)*0.075*level;
      train+=(Math.sin(2*Math.PI*96*t)+0.35*Math.sin(2*Math.PI*144*t))*0.022*level;
      const clackPhase=(trainAge*3.7)%1;
      if(clackPhase<0.055) train+=Math.sin(2*Math.PI*115*clackPhase)*Math.exp(-clackPhase*60)*0.17*level;
      const steamPhase=(trainAge-4.1)%3.6;
      if(steamPhase>=0 && steamPhase<0.65) train+=filteredNoise*Math.sin(Math.PI*steamPhase/0.65)*0.20*level;
    }

    // Low cinematic impacts punctuate the shadow, train, and final clock movement.
    let impact=0;
    for(const at of [14.9,20.6,28.4,37.8]){
      const dt=t-at;
      if(dt>=0 && dt<1.0) impact+=Math.sin(2*Math.PI*(72-28*dt)*dt)*Math.exp(-dt*7)*0.17;
    }

    // A distant steam whistle on the train's arrival.
    let whistle=0;
    const whistleAge=t-26.4;
    if(whistleAge>0 && whistleAge<1.7){
      const e=Math.sin(Math.PI*whistleAge/1.7);
      whistle=(Math.sin(2*Math.PI*660*t)+0.35*Math.sin(2*Math.PI*990*t))*e*0.055;
    }

    let sample=(pad+drone+ambience+tick+bell+pluck+whoosh+train+impact+whistle)*0.88;
    sample=Math.tanh(sample*1.25)*0.88;
    const left=Math.max(-1,Math.min(1,sample*(0.98+0.02*Math.sin(t*0.7))));
    const right=Math.max(-1,Math.min(1,sample*(0.98-0.02*Math.sin(t*0.7))));
    wav.writeInt16LE(Math.round(left*32767),44+i*4);
    wav.writeInt16LE(Math.round(right*32767),46+i*4);
  }
  fs.writeFileSync(file,wav);
}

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
 const page=await browser.newPage({viewport:{width:WIDTH,height:HEIGHT},deviceScaleFactor:1});
 page.on('pageerror',e=>console.error('Browser page error:',e.stack||e.message));
 page.on('console',m=>{if(m.type()==='error')console.error('Browser console:',m.text());});
 page.on('requestfailed',r=>console.error('Request failed:',r.url(),r.failure()?.errorText));
 await page.goto('http://127.0.0.1:'+server.address().port+'/index.html');
 try{await page.waitForFunction(()=>window.ready===true,{timeout:60000});}
 catch(e){console.error('Scene startup failed. Page URL:',page.url());console.error('Scene startup error:',e.message);throw e;}

 const frames=path.join(root,'frames');
 fs.rmSync(frames,{recursive:true,force:true}); fs.mkdirSync(frames,{recursive:true});
 for(let frame=0;frame<TOTAL;frame++){
  const data=await page.evaluate(frame=>{window.renderFrame(frame);return document.querySelector('canvas').toDataURL('image/jpeg',0.91);},frame);
  fs.writeFileSync(path.join(frames,'f'+String(frame).padStart(4,'0')+'.jpg'),Buffer.from(data.split(',')[1],'base64'));
  if(frame%45===0)console.log('Rendered '+frame+'/'+TOTAL+' frames');
 }

 const audioPath=path.join(root,'soundtrack.wav');
 console.log('Generating 42-second original music and sound-effects track...');
 makeSoundtrack(audioPath);
 execFileSync('ffmpeg',[
  '-y','-hide_banner','-loglevel','error',
  '-framerate',String(FPS),'-i',path.join(frames,'f%04d.jpg'),
  '-i',audioPath,'-map','0:v:0','-map','1:a:0',
  '-c:v','libx264','-preset','veryfast','-crf','19','-pix_fmt','yuv420p',
  '-c:a','aac','-b:a','160k','-ar','44100','-shortest','-movflags','+faststart',out
 ],{stdio:'inherit'});
 fs.rmSync(frames,{recursive:true,force:true});
 fs.rmSync(audioPath,{force:true});
 console.log('Preview created:',out,'('+DURATION+' seconds, '+FPS+' fps, with stereo soundtrack)');
}finally{if(browser)await browser.close();server.close();}
