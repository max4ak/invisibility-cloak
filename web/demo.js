/* An original, generated demo scene. No image assets or network requests. */
export const DEMO_WIDTH = 800;
export const DEMO_HEIGHT = 540;

function rect(ctx, x, y, w, h, color) {
  ctx.fillStyle = color; ctx.fillRect(x, y, w, h);
}
function path(ctx, points, color) {
  ctx.beginPath(); ctx.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i]);
  ctx.closePath(); ctx.fillStyle = color; ctx.fill();
}
function ellipse(ctx, x, y, rx, ry, color, rotation = 0) {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rotation, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill();
}
function rounded(ctx, x, y, w, h, r, color) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); ctx.fillStyle = color; ctx.fill();
}

export function paintRoom(ctx) {
  const {width: w, height: h} = ctx.canvas;
  ctx.save(); ctx.scale(w / DEMO_WIDTH, h / DEMO_HEIGHT);
  const wall = ctx.createLinearGradient(0, 0, 720, 340);
  wall.addColorStop(0, '#d6d9d4'); wall.addColorStop(.58, '#bbbfb8'); wall.addColorStop(1, '#9ca7a1');
  rect(ctx, 0, 0, 800, 404, wall);
  path(ctx, [[675,0],[800,0],[800,401],[675,365]], '#9aa49f');
  const floor = ctx.createLinearGradient(0, 374, 0, 540);
  floor.addColorStop(0, '#a5977f'); floor.addColorStop(1, '#b7ab96');
  path(ctx, [[0,380],[675,365],[800,400],[800,540],[0,540]], floor);
  path(ctx, [[0,372],[674,357],[800,393],[800,400],[674,368],[0,384]], '#dfe0d8');
  ctx.lineWidth = 1.1; ctx.strokeStyle = '#7b766853';
  for (let x = -250; x < 1100; x += 100) {
    ctx.beginPath(); ctx.moveTo(420 + (x-420)*.38, 374); ctx.lineTo(x,540);ctx.stroke();
  }
  for (let y = 404; y < 540; y += 38) { ctx.beginPath(); ctx.moveTo(0,y);ctx.lineTo(800,y+4);ctx.stroke(); }
  // Window with a stylized skyline and sky.
  rect(ctx, 66, 54, 248, 242, '#a3aba5'); rect(ctx, 72, 60, 236, 232, '#eef0e9');
  const sky = ctx.createLinearGradient(0, 60, 0, 292);
  sky.addColorStop(0, '#8aabb7'); sky.addColorStop(1, '#baccbe');
  rect(ctx, 84, 72, 213, 207, sky);
  path(ctx, [[84,203],[135,149],[175,186],[204,143],[242,176],[297,127],[297,279],[84,279]], '#74928d');
  path(ctx, [[84,244],[121,210],[164,226],[202,191],[246,214],[297,183],[297,279],[84,279]], '#526f65');
  rect(ctx, 184, 70, 9, 211, '#e5e9e3'); rect(ctx, 81, 170, 218, 9, '#e5e9e3');
  rect(ctx, 58, 288, 267, 9, '#e8e8df');
  path(ctx, [[67,297],[316,297],[310,308],[71,308]], '#9ca8a1');
  // Warm daylight across the wall and floor.
  path(ctx, [[314,66],[379,78],[479,364],[375,368]], '#dfe1cb35');
  path(ctx, [[81,394],[313,376],[455,540],[26,540]], '#e4d8b244');
  // Cabinet and books, purposely not using highly saturated red.
  ellipse(ctx, 615, 418, 150, 16, '#6d6c5e40');
  rect(ctx, 554, 91, 132, 319, '#686d60');
  rect(ctx, 562, 99, 116, 303, '#e2ddcc');
  for (const y of [168,241,314,402]) { rect(ctx, 555,y-4,131,8,'#898b79'); }
  const books = ['#688584','#4b686a','#b9ac82','#a5aba0','#738b70'];
  for (let row=0; row<3; row++) {
    const base=165+row*73;
    for (let i=0;i<5;i++) {
      const bh=36+(i*17+row*9)%21;
      rect(ctx,574+i*17,base-bh,12,bh,books[(i+row)%books.length]);
      rect(ctx,576+i*17,base-9,8,2,'#dfe2d680');
    }
  }
  rounded(ctx, 566,332,108,67,3,'#b4b1a0');
  rect(ctx, 618,333,2,65,'#8e9282');
  ellipse(ctx, 610,363,2.4,2.4,'#535e50');ellipse(ctx, 628,363,2.4,2.4,'#535e50');
  // Side chair.
  ellipse(ctx, 160, 452, 107, 17, '#69685b48');
  ctx.strokeStyle='#6b695b';ctx.lineWidth=7;ctx.lineCap='round';
  for(const [a,b,c,d] of [[85,363,77,446],[225,363,243,445],[108,385,112,440],[209,385,205,435]]){ctx.beginPath();ctx.moveTo(a,b);ctx.lineTo(c,d);ctx.stroke();}
  rounded(ctx, 77, 302, 162, 85, 15, '#627b71');
  rounded(ctx, 86, 319, 145, 66, 16, '#729087');
  rounded(ctx, 81, 369, 157, 31, 10, '#8a9e90');
  // A plant on the far right.
  ellipse(ctx, 748, 451, 42, 10, '#656b5f55');
  path(ctx, [[720,402],[772,402],[762,450],[731,450]], '#667b73');
  ellipse(ctx, 746,403,26,6,'#4c635b');
  ctx.strokeStyle='#577262';ctx.lineWidth=3;
  for(const [x,y] of [[720,348],[765,335],[735,311],[779,368],[702,383]]){ctx.beginPath();ctx.moveTo(745,408);ctx.quadraticCurveTo(748,365,x,y);ctx.stroke();ellipse(ctx,x,y,10,26,'#507864',(x-745)/40);}
  // Gentle tonal vignetting, preserved in the stored background.
  const vignette=ctx.createRadialGradient(375,240,100,375,240,520);
  vignette.addColorStop(0,'#00000000');vignette.addColorStop(1,'#17252127');
  rect(ctx,0,0,800,540,vignette);
  ctx.restore();
}

export function createDemoBackdrop() {
  const canvas = document.createElement('canvas');canvas.width=DEMO_WIDTH;canvas.height=DEMO_HEIGHT;
  const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true});paintRoom(ctx);
  return canvas;
}

export function drawDemoFrame(ctx, backdrop, time, showActor = true) {
  ctx.drawImage(backdrop,0,0,ctx.canvas.width,ctx.canvas.height);
  if (!showActor) return;
  const t = time / 1000;
  const sway = Math.sin(t*.92)*11;
  const lift = Math.sin(t*1.1)*34;
  const x = 420 + sway;
  ctx.save();ctx.scale(ctx.canvas.width/DEMO_WIDTH,ctx.canvas.height/DEMO_HEIGHT);
  ellipse(ctx,x,504,101,16,'#3f514641');
  // Stylized figure behind the cloth.
  rounded(ctx,x-58,329,46,148,19,'#34414a');rounded(ctx,x+12,329,46,148,19,'#34414a');
  ellipse(ctx,x-36,478,31,10,'#2c3435');ellipse(ctx,x+38,478,30,10,'#2c3435');
  ctx.beginPath();ctx.moveTo(x-91,188);ctx.quadraticCurveTo(x-59,155,x-25,153);ctx.lineTo(x+28,153);ctx.quadraticCurveTo(x+71,159,x+94,188);ctx.lineTo(x+67,351);ctx.lineTo(x-69,351);ctx.closePath();
  const shirt=ctx.createLinearGradient(x-100,170,x+100,330);shirt.addColorStop(0,'#314851');shirt.addColorStop(1,'#25404b');ctx.fillStyle=shirt;ctx.fill();
  rounded(ctx,x-16,136,32,31,8,'#ae8265');
  ellipse(ctx,x,106,38,47,'#c39976');ellipse(ctx,x-34,113,8,14,'#b68c6e');ellipse(ctx,x+34,114,8,14,'#b68c6e');
  ctx.beginPath();ctx.moveTo(x-38,106);ctx.bezierCurveTo(x-48,62,x-12,44,x+14,58);ctx.bezierCurveTo(x+43,57,x+46,88,x+36,104);ctx.bezierCurveTo(x+15,85,x-11,89,x-34,99);ctx.closePath();ctx.fillStyle='#353b36';ctx.fill();
  ellipse(ctx,x-13,109,3.8,2.7,'#3d4340');ellipse(ctx,x+13,109,3.8,2.7,'#3d4340');
  ctx.strokeStyle='#8c6b59';ctx.lineWidth=1.6;ctx.beginPath();ctx.arc(x,124,11,.12,Math.PI-.12);ctx.stroke();
  // Hands hold a flexible bright-red rectangle whose height changes over time.
  const left=x-145, right=x+145, top=208+lift, bottom=top+224;
  const skew=Math.sin(t*1.3)*9;
  ctx.lineWidth=32;ctx.lineCap='round';ctx.strokeStyle='#31464c';
  ctx.beginPath();ctx.moveTo(x-70,191);ctx.quadraticCurveTo(left-22,231,left,top+6);ctx.stroke();
  ctx.beginPath();ctx.moveTo(x+73,191);ctx.quadraticCurveTo(right+24,235,right,top+skew+6);ctx.stroke();
  ctx.beginPath();ctx.moveTo(left,top);ctx.bezierCurveTo(left+80,top-12,right-67,top+15+skew,right,top+skew);ctx.quadraticCurveTo(right+1,bottom-45,right-6,bottom+skew);ctx.bezierCurveTo(right-78,bottom+6,left+90,bottom-8,left+3,bottom);ctx.quadraticCurveTo(left-3,top+55,left,top);ctx.closePath();
  const cloth=ctx.createLinearGradient(left,top,right,bottom);cloth.addColorStop(0,'#ee1828');cloth.addColorStop(.5,'#c80b15');cloth.addColorStop(.77,'#ee1120');cloth.addColorStop(1,'#a70913');ctx.fillStyle=cloth;ctx.fill();
  ctx.save();ctx.clip();ctx.lineWidth=2.1;
  for(let i=1;i<5;i++){ctx.beginPath();const xx=left+i*48;ctx.moveTo(xx,top-3);ctx.bezierCurveTo(xx-12,top+65,xx+14,bottom-55,xx-3,bottom+6);ctx.strokeStyle=i%2?'#a50b18':'#f82a33';ctx.stroke();}
  ctx.restore();
  ellipse(ctx,left+6,top+6,15,12,'#c39a79',-.5);ellipse(ctx,right-5,top+skew+5,15,12,'#c39a79',.5);
  ctx.restore();
}
