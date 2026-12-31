import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir, stat } from 'node:fs/promises';
import { resolve, dirname, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css'};
const server=createServer(async(req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  const path=resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
  if(!path.startsWith(root+sep)){res.writeHead(403).end();return;}
  try {const bytes=await readFile(path);res.writeHead(200,{'Content-Type':mime[extname(path)]||'application/octet-stream'}).end(bytes);}
  catch {res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url=`http://127.0.0.1:${server.address().port}/`;
let browser;
const errors=[];
const redCounts=()=>{
  const count=id=>{
    const c=document.getElementById(id);const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    let n=0;for(let i=0;i<data.length;i+=16){if(data[i]>100&&data[i]>data[i+1]*1.65&&data[i]>data[i+2]*1.45)n++;}return n;
  };return [count('inputCanvas'),count('outputCanvas')];
};
try {
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
  const page=await browser.newPage({viewport:{width:1440,height:1000},acceptDownloads:true});
  page.on('pageerror',error=>errors.push(String(error)));
  await page.goto(url);
  await page.waitForFunction(()=>document.getElementById('fpsValue').textContent!=='— fps');
  assert.equal(await page.locator('#sourceText').textContent(),'Demo');
  assert.equal(await page.locator('#cameraFeed').evaluate(v=>v.srcObject),null);
  await page.waitForFunction(()=>{
    const count=id=>{const c=document.getElementById(id),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=0;i<d.length;i+=16)if(d[i]>100&&d[i]>d[i+1]*1.65&&d[i]>d[i+2]*1.45)n++;return n;};
    const input=count('inputCanvas');return input>1000&&count('outputCanvas')<input*.12;
  });
  console.log('PASS: demo removes the cloth and starts without camera permission',await page.evaluate(redCounts));
  await page.getByRole('button',{name:'Green',exact:true}).click();
  await page.waitForTimeout(300);
  let [raw,result]=await page.evaluate(redCounts);assert.ok(result>raw*.94,'nonmatching cloth should remain visible');
  await page.locator('#pickBtn').click();
  const point=await page.locator('#inputCanvas').evaluate(c=>{
    const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let x=0,y=0,n=0;
    for(let i=0;i<d.length;i+=16)if(d[i]>120&&d[i]>d[i+1]*1.65&&d[i]>d[i+2]*1.45){const p=i/4;x+=p%c.width;y+=Math.floor(p/c.width);n++;}
    const rect=c.getBoundingClientRect(),scale=Math.min(rect.width/c.width,rect.height/c.height);return{x:rect.left+(rect.width-c.width*scale)/2+(x/n)*scale,y:rect.top+(rect.height-c.height*scale)/2+(y/n)*scale};
  });
  await page.mouse.click(point.x,point.y);await page.waitForTimeout(300);
  [raw,result]=await page.evaluate(redCounts);assert.ok(result<raw*.15,'sampled red cloth should disappear again');
  await page.getByRole('button',{name:'Mask',exact:true}).click();
  await page.waitForTimeout(200);
  const mask=await page.locator('#maskCanvas').evaluate(c=>{const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let white=0,black=0;for(let i=0;i<d.length;i+=16){if(d[i]>245)white++;if(d[i]<10)black++;}return{white,black};});
  assert.ok(mask.white>1000&&mask.black>1000);
  await page.locator('#strength').press('Home');await page.waitForTimeout(180);
  [raw,result]=await page.evaluate(redCounts);assert.ok(result>raw*.95,'zero strength should leave the cloth visible');
  await page.locator('#resetBtn').click();
  console.log('PASS: hue preset, pixel color pick, mask, replacement strength and reset');
  await page.locator('#captureBtn').click();await page.waitForTimeout(150);
  assert.ok(await page.locator('#captureOverlay').isVisible());
  await page.locator('#captureBtn').click();assert.equal(await page.locator('#backgroundStatus').textContent(),'Ready');
  console.log('PASS: background countdown can be cancelled');
  await page.locator('#cameraBtn').click();
  await page.waitForFunction(()=>document.getElementById('sourceText').textContent==='Camera live'&&!document.getElementById('captureBtn').disabled,{},{timeout:12000});
  assert.equal(await page.locator('#backgroundStatus').textContent(),'Not captured');
  const tracks=await page.locator('#cameraFeed').evaluate(v=>[v.srcObject.getVideoTracks().length,v.srcObject.getAudioTracks().length]);assert.deepEqual(tracks,[1,0]);
  await page.locator('#captureBtn').click();
  await page.waitForFunction(()=>document.getElementById('backgroundStatus').textContent==='Ready',{},{timeout:15000});
  console.log('PASS: fake webcam permission, video-only input and complete background capture');
  const imageDownload=page.waitForEvent('download');await page.locator('#snapshotBtn').click();const image=await imageDownload;
  assert.match(image.suggestedFilename(),/^vanish-frame-.*\.png$/);assert.ok((await stat(await image.path())).size>1000);
  console.log('PASS: PNG export');
  await page.locator('#cameraBtn').click();assert.equal(await page.locator('#sourceText').textContent(),'Demo');
  assert.equal(await page.locator('#cameraFeed').evaluate(v=>v.srcObject),null);
  if(!await page.locator('#recordBtn').isDisabled()){
    await page.locator('#recordBtn').click();await page.waitForTimeout(1500);
    const videoDownload=page.waitForEvent('download',{timeout:15000});await page.locator('#recordBtn').click();const video=await videoDownload;
    assert.match(video.suggestedFilename(),/^vanish-clip-.*\.(mp4|webm)$/);assert.ok((await stat(await video.path())).size>1000);
    console.log('PASS: silent canvas video recording');
  }else console.log('SKIP: recording not supported by this browser');
  await page.getByRole('button',{name:'Compare',exact:true}).click();
  if(process.env.SCREENSHOT_DIR){await mkdir(process.env.SCREENSHOT_DIR,{recursive:true});await page.screenshot({path:resolve(process.env.SCREENSHOT_DIR,'desktop.png'),fullPage:true});}
  const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});
  mobile.on('pageerror',error=>errors.push(String(error)));
  await mobile.goto(url);await mobile.waitForFunction(()=>document.getElementById('fpsValue').textContent!=='— fps');
  assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'mobile page should not scroll horizontally');
  assert.ok(await mobile.locator('#cameraBtn').isVisible());
  if(process.env.SCREENSHOT_DIR)await mobile.screenshot({path:resolve(process.env.SCREENSHOT_DIR,'mobile.png'),fullPage:true});
  assert.deepEqual(errors,[]);
  console.log('PASS: responsive mobile layout, no page errors');
} finally {await browser?.close();await new Promise(r=>server.close(r));}
