import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ChromaEngine, rgbToHsv, hexToHsv, hueDistance, medianBackground, sampleColor } from '../engine.js';
const settings = { hue: 0, tolerance: 18, minSaturation: .65, minValue: .12, softness: 0, opacity: 1, cleanup: false };
const rgba = (...pixels) => new Uint8ClampedArray(pixels.flatMap(p => [...p, 255]));
function solid(w,h,r,g,b) { const p = new Uint8ClampedArray(w*h*4); for(let i=0;i<p.length;i+=4){p[i]=r;p[i+1]=g;p[i+2]=b;p[i+3]=255;}return p; }
function setPixel(frame,w,x,y,r,g,b){frame.set([r,g,b,255], (y*w+x)*4);}

test('HSV conversion and hue wraparound', () => {
  assert.deepEqual(rgbToHsv(255,0,0),{h:0,s:1,v:1});
  assert.equal(hexToHsv('#00ff00').h,120);
  assert.equal(hexToHsv('#0000ff').h,240);
  assert.equal(hueDistance(355,5),10);
  assert.throws(()=>hexToHsv('red'));
});
test('red on both sides of zero; muted and dark colors are rejected',()=>{
  const frame=rgba([240,15,0],[240,0,15],[210,160,160],[12,0,0],[0,255,0],[0,0,255]);
  const result=new Uint8ClampedArray(frame.length);
  const mask=new ChromaEngine(6,1).process(frame,null,settings,result);
  assert.deepEqual([...mask],[255,255,0,0,0,0]);
  assert.deepEqual(result,frame);
});
test('green and blue keys use arbitrary hue',()=>{
  const frame=rgba([255,0,0],[0,255,0],[0,0,255]);
  const engine=new ChromaEngine(3,1), out=new Uint8ClampedArray(frame.length);
  assert.deepEqual([...engine.process(frame,null,{...settings,hue:120},out)],[0,255,0]);
  assert.deepEqual([...engine.process(frame,null,{...settings,hue:240},out)],[0,0,255]);
});
test('exact replacement, preserving foreground and adjustable opacity',()=>{
  const front=rgba([255,0,0],[30,40,50]), back=rgba([10,20,30],[99,99,99]), out=new Uint8ClampedArray(8);
  const engine=new ChromaEngine(2,1);
  engine.process(front,back,settings,out);
  assert.deepEqual([...out],[10,20,30,255,30,40,50,255]);
  engine.process(front,back,{...settings,opacity:.5},out);
  assert.deepEqual([...out],[132,10,15,255,30,40,50,255]);
  engine.process(front,back,{...settings,opacity:0},out); assert.deepEqual(out,front);
});
test('cleanup removes an isolated speckle and fills an isolated hole',()=>{
  const w=17,h=17, frame=solid(w,h,220,220,220),out=new Uint8ClampedArray(frame.length);
  for(let y=5;y<12;y++)for(let x=5;x<12;x++)setPixel(frame,w,x,y,250,0,0);
  setPixel(frame,w,8,8,220,220,220);setPixel(frame,w,1,1,250,0,0);
  const mask=new ChromaEngine(w,h).process(frame,null,{...settings,cleanup:true},out);
  assert.equal(mask[1*w+1],0);assert.equal(mask[8*w+8],255);assert.equal(mask[5*w+5],255);
});
test('feathering creates smooth alpha near an edge, including narrow images',()=>{
  const frame=rgba([255,0,0],[255,0,0],[0,100,0],[0,100,0]);
  const mask=new ChromaEngine(4,1).process(frame,null,{...settings,softness:1},new Uint8ClampedArray(frame.length));
  assert.deepEqual([...mask],[255,170,85,0]);
});
test('median background rejects moving outliers and sorts all five permutations',()=>{
  const samples=[50,200,30,30,30].map(v=>rgba([v,10,80]));
  assert.deepEqual([...medianBackground(samples)],[30,10,80,255]);
  for(let j=0;j<1000;j++) {
    const a=Array.from({length:5},()=>Math.floor(Math.random()*256));
    const sorted=[...a].sort((a,b)=>a-b);
    const result=medianBackground(a.map(v=>rgba([v,v,v])));
    assert.equal(result[0],sorted[2]);
  }
  assert.equal(medianBackground([rgba([2,4,8]),rgba([7,3,7]),rgba([9,2,6])])[0],7);
});
test('sampling at a corner clamps its patch and preserves a saturated hue',()=>{
  const frame=solid(4,4,231,25,25);
  assert.equal(sampleColor(frame,4,4,-3,-9),'#e71919');
  setPixel(frame,4,0,1,210,210,210);
  assert.equal(sampleColor(frame,4,4,0,0),'#e71919');
});
test('processing handles frames touching borders and reuses mask storage',()=>{
  const frame=solid(10,10,255,0,0),out=new Uint8ClampedArray(frame.length), engine=new ChromaEngine(10,10);
  const m=engine.process(frame,null,{...settings,cleanup:true,softness:8},out);
  assert.ok(m.every(v=>v===255));
  assert.equal(engine.process(frame,null,settings,out),m);
});
