import { ChromaEngine, hexToHsv, medianBackground, sampleColor } from './engine.js';
import { createDemoBackdrop, drawDemoFrame, DEMO_WIDTH, DEMO_HEIGHT } from './demo.js';

const $ = id => document.getElementById(id);
const elements = {
  stage:$('stage'), input:$('inputCanvas'), output:$('outputCanvas'), mask:$('maskCanvas'), background:$('backgroundCanvas'), video:$('cameraFeed'),
  sourceDot:$('sourceDot'), sourceText:$('sourceText'), sourceDetail:$('sourceDetail'), notice:$('notice'),
  camera:$('cameraBtn'), demo:$('demoBtn'), switchCamera:$('switchBtn'), capture:$('captureBtn'), captureHelp:$('captureHelp'),
  overlay:$('captureOverlay'), countdown:$('countdownValue'), countdownLabel:$('countdownLabel'),
  backgroundStatus:$('backgroundStatus'), backgroundEmpty:$('backgroundEmpty'),
  fps:$('fpsValue'), resolution:$('resolutionValue'), keyed:$('keyedValue'),
  color:$('colorPicker'), hue:$('hueValue'), pick:$('pickBtn'), cleanup:$('cleanup'), mirror:$('mirror'), reset:$('resetBtn'),
  snapshot:$('snapshotBtn'), record:$('recordBtn'), recordLabel:$('recordBtnLabel'), recordHelp:$('recordHelp'), recordingIndicator:$('recordingIndicator'), recordingTime:$('recordingTime')
};
const inputContext = elements.input.getContext('2d',{alpha:false,willReadFrequently:true});
const outputContext = elements.output.getContext('2d',{alpha:false});
const maskContext = elements.mask.getContext('2d',{alpha:false});
const backgroundContext = elements.background.getContext('2d',{alpha:false});
const previewButtons = [...document.querySelectorAll('.view-tab')];
const swatches=[...document.querySelectorAll('.swatch')];
const DEFAULT_COLOR='#ef2635';
const DEFAULTS={hue:hexToHsv(DEFAULT_COLOR).h,tolerance:22,minSaturation:.65,minValue:.12,softness:2,opacity:1,cleanup:true};
const FRAME_TIME=1000/30;
const MAX_EDGE=960;
const COUNTDOWN_MS=7000;
const SAMPLE_COUNT=5;
const SAMPLE_INTERVAL_MS=90;
const MAX_CLIP_MS=120000;

let settings={...DEFAULTS};
const state={
  source:'demo',facing:'user',actualFacing:null,cameraCount:null,mirror:true,busy:false,cameraGeneration:0,stream:null,
  width:0,height:0,engine:null,output:null,mask:null,current:null,background:null,demoBackdrop:null,
  view:'compare',pick:false,returnView:'compare',capture:null,recording:null,
  lastRender:0,lastStat:0,fps:0,renderErrors:0,stopped:false
};
const recordingSupported=typeof MediaRecorder!=='undefined' && typeof elements.output.captureStream==='function';
elements.recordHelp.hidden=recordingSupported;

function showNotice(message='',kind='info') {
  elements.notice.hidden=!message;
  elements.notice.textContent=message;
  elements.notice.dataset.kind=kind;
}

function updateUI() {
  const isCamera=state.source==='camera';
  const isDemo=state.source==='demo';
  const hasBackground=Boolean(state.background);
  const recording=Boolean(state.recording);
  elements.sourceDot.dataset.state=state.busy?'pending':isCamera?'camera':'demo';
  elements.sourceText.textContent=state.busy?'Starting camera…':isCamera?'Camera live':'Demo';
  elements.sourceDetail.textContent=state.busy?'Waiting for permission':isCamera?(state.actualFacing==='environment'?'Rear camera':state.actualFacing==='user'?'Front camera':'Camera on'):'Synthetic scene';
  elements.camera.textContent=state.busy?'Starting…':isCamera?'Stop camera':'Start camera';
  elements.camera.disabled=state.busy||recording;
  elements.demo.disabled=state.busy||recording;
  elements.demo.setAttribute('aria-pressed',String(isDemo&&!state.busy));
  elements.switchCamera.disabled=!isCamera||state.busy||recording||state.cameraCount===1;
  elements.mirror.disabled=!isCamera||state.busy||recording;
  elements.mirror.checked=isCamera&&state.mirror;
  elements.capture.disabled=state.busy||recording||(!state.current&&!state.background);
  elements.capture.textContent=state.capture?'Cancel capture':hasBackground?'Recapture background':'Capture empty background';
  elements.backgroundStatus.textContent=state.capture?'Capturing':hasBackground?'Ready':'Not captured';
  elements.backgroundStatus.dataset.ready=String(hasBackground&&!state.capture);
  elements.backgroundEmpty.hidden=hasBackground;
  elements.captureHelp.textContent=state.capture?'Stay out of the frame until capture finishes.':'7-second countdown. Step out of the frame.';
  elements.snapshot.disabled=state.busy||!state.current||Boolean(state.capture);
  elements.record.disabled=recording?Boolean(state.recording.stopping):!recordingSupported||state.busy||!state.current||!hasBackground||Boolean(state.capture);
  elements.record.dataset.recording=String(recording);
  elements.recordLabel.textContent=recording?(state.recording.stopping?'Saving…':'Stop recording'):'Record';
  elements.recordingIndicator.hidden=!recording;
  elements.pick.disabled=state.busy||!state.current||Boolean(state.capture);
  elements.resolution.textContent=state.width?`${state.width} × ${state.height}`:'—';
  elements.overlay.hidden=!state.capture;
}

function setView(view) {
  if (!['result','raw','mask','compare'].includes(view)) return;
  if (state.pick && !['raw','compare'].includes(view)) cancelPick(false);
  state.view=view;
  elements.stage.dataset.view=view;
  for(const button of previewButtons) button.setAttribute('aria-pressed',String(button.dataset.view===view));
}

function configureSize(width,height) {
  if (state.width===width&&state.height===height&&state.engine) return false;
  if(state.recording) stopRecording();
  state.width=width;state.height=height;
  for(const canvas of [elements.input,elements.output,elements.mask,elements.background]){canvas.width=width;canvas.height=height;}
  state.engine=new ChromaEngine(width,height);
  state.output=outputContext.createImageData(width,height);
  state.mask=maskContext.createImageData(width,height);
  state.current=null;
  state.background=null;
  state.capture=null;
  state.lastRender=0;state.fps=0;
  backgroundContext.fillStyle='#0d100e';backgroundContext.fillRect(0,0,width,height);
  updateUI();
  return true;
}

function scaledSize(w,h){
  const scale=Math.min(1,MAX_EDGE/Math.max(w,h));
  return [Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale))];
}

function setBackground(data) {
  state.background=data;
  if(data) {
    const image=backgroundContext.createImageData(state.width,state.height);image.data.set(data);backgroundContext.putImageData(image,0,0);
  } else {
    backgroundContext.fillStyle='#0d100e';backgroundContext.fillRect(0,0,state.width,state.height);
  }
  updateUI();
}
function clearBackground(message='') {
  state.capture=null;
  setBackground(null);
  if(message) showNotice(message,'warning');
}

function releaseCamera() {
  const old=state.stream;state.stream=null;
  if(old) for(const track of old.getTracks()) track.stop();
  elements.video.pause();elements.video.srcObject=null;
}

function startDemo(message='',kind='info') {
  state.cameraGeneration++;
  releaseCamera();
  state.busy=false;state.source='demo';state.capture=null;state.renderErrors=0;
  cancelPick(false);
  if(!state.demoBackdrop) state.demoBackdrop=createDemoBackdrop();
  configureSize(DEMO_WIDTH,DEMO_HEIGHT);
  const ctx=state.demoBackdrop.getContext('2d',{alpha:false,willReadFrequently:true});
  setBackground(ctx.getImageData(0,0,DEMO_WIDTH,DEMO_HEIGHT).data);
  setView('compare');
  drawDemoFrame(inputContext,state.demoBackdrop,performance.now());
  state.current=inputContext.getImageData(0,0,state.width,state.height).data;
  showNotice(message,kind);updateUI();
}

function cameraError(error) {
  if(error?.name==='NotAllowedError'||error?.name==='PermissionDeniedError'||error?.name==='SecurityError') return 'Camera access was denied. Allow camera access in your browser settings, then try again.';
  if(error?.name==='NotFoundError'||error?.name==='DevicesNotFoundError') return 'No camera was found. Connect a camera or use the demo.';
  if(error?.name==='NotReadableError'||error?.name==='TrackStartError') return 'The camera could not be opened. Close other camera apps and try again.';
  return 'The camera could not be started. Open this page in a normal browser and try again.';
}

async function startCamera(facing='user') {
  if(state.busy||state.recording) return;
  if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia){
    showNotice('Camera access needs HTTPS or localhost. Open the app in a regular browser using a secure address.','warning');return;
  }
  const generation=++state.cameraGeneration;
  releaseCamera();state.busy=true;state.capture=null;cancelPick(false);showNotice();updateUI();
  let stream;
  try {
    const video={facingMode:{ideal:facing},width:{ideal:1280},height:{ideal:720},frameRate:{ideal:30,max:60}};
    try {stream=await navigator.mediaDevices.getUserMedia({video,audio:false});}
    catch(error){if(error?.name==='OverconstrainedError') stream=await navigator.mediaDevices.getUserMedia({video:true,audio:false});else throw error;}
    if(generation!==state.cameraGeneration){stream.getTracks().forEach(t=>t.stop());return;}
    state.stream=stream;elements.video.srcObject=stream;elements.video.muted=true;elements.video.playsInline=true;
    await elements.video.play();
    if(generation!==state.cameraGeneration){stream.getTracks().forEach(t=>t.stop());return;}
    state.source='camera';state.busy=false;state.renderErrors=0;state.actualFacing=stream.getVideoTracks()[0]?.getSettings()?.facingMode||null;state.facing=state.actualFacing||facing;state.mirror=state.facing!=='environment';state.cameraCount=null;
    state.current=null;clearBackground();
    if(elements.video.videoWidth&&elements.video.videoHeight) configureSize(...scaledSize(elements.video.videoWidth,elements.video.videoHeight));
    setView('result');updateUI();
    navigator.mediaDevices.enumerateDevices?.().then(devices=>{if(state.stream===stream){const count=devices.filter(d=>d.kind==='videoinput').length;state.cameraCount=count||null;updateUI();}}).catch(()=>{});
    for(const track of stream.getVideoTracks()) track.addEventListener('ended',()=>{
      if(state.stream!==stream||state.stopped) return;
      if(state.recording) stopRecording();
      startDemo('Camera disconnected. You can try the demo or reconnect your camera.','warning');
    },{once:true});
  } catch(error) {
    if(generation!==state.cameraGeneration){stream?.getTracks().forEach(t=>t.stop());return;}
    stream?.getTracks().forEach(t=>t.stop());
    startDemo(cameraError(error),'error');
  }
}

function beginCapture() {
  if(state.busy||state.recording) return;
  if(state.capture){state.capture=null;showNotice('Capture cancelled.');updateUI();return;}
  if(!state.current) return;
  cancelPick(false);showNotice();
  state.capture={deadline:performance.now()+COUNTDOWN_MS,lastSample:-Infinity,samples:[]};
  elements.countdown.textContent=String(COUNTDOWN_MS/1000);
  elements.countdownLabel.textContent='Step out of the frame';
  updateUI();
}

function advanceCapture(frame,now) {
  const capture=state.capture;if(!capture) return;
  if(now<capture.deadline){
    elements.countdown.textContent=String(Math.max(1,Math.ceil((capture.deadline-now)/1000)));
    elements.countdownLabel.textContent='Step out of the frame';return;
  }
  elements.countdown.textContent=`${capture.samples.length}/${SAMPLE_COUNT}`;
  elements.countdownLabel.textContent='Keep the room empty';
  if(now-capture.lastSample<SAMPLE_INTERVAL_MS) return;
  capture.samples.push(frame.slice());capture.lastSample=now;
  if(capture.samples.length<SAMPLE_COUNT) return;
  const data=medianBackground(capture.samples);state.capture=null;
  setBackground(data);showNotice();
}

function renderMask(mask) {
  const out=state.mask.data;
  for(let i=0,j=0;i<mask.length;i++,j+=4){const v=mask[i];out[j]=v;out[j+1]=v;out[j+2]=v;out[j+3]=255;}
  maskContext.putImageData(state.mask,0,0);
}

function updateStats(now,mask) {
  if(state.lastRender>0){const instantaneous=1000/Math.max(1,now-state.lastRender);state.fps=state.fps?state.fps*.86+instantaneous*.14:instantaneous;}
  if(now-state.lastStat>250){
    elements.fps.textContent=`${Math.round(state.fps||0)} fps`;
    let keyed=0, total=0;for(let i=0;i<mask.length;i+=13){total++;if(mask[i]>=128) keyed++;}
    elements.keyed.textContent=`${(100*keyed/Math.max(total,1)).toFixed(1)}%`;
    state.lastStat=now;
  }
  if(state.recording) {
    const elapsed=now-state.recording.startedAt;
    const seconds=Math.max(0,Math.floor(elapsed/1000));
    elements.recordingTime.textContent=`${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`;
    if(elapsed>=MAX_CLIP_MS&&!state.recording.stopping) stopRecording();
  }
}

function render(now) {
  if(state.source==='camera'){
    const video=elements.video;
    if(video.readyState<2||!video.videoWidth||!video.videoHeight) return;
    const [w,h]=scaledSize(video.videoWidth,video.videoHeight);
    if(configureSize(w,h)) showNotice('Capture an empty background before using the cloak.','warning');
    inputContext.save();
    if(state.mirror){inputContext.translate(w,0);inputContext.scale(-1,1);}
    inputContext.drawImage(video,0,0,w,h);inputContext.restore();
  } else {
    drawDemoFrame(inputContext,state.demoBackdrop,now,!state.capture);
  }
  const frame=inputContext.getImageData(0,0,state.width,state.height).data;
  const firstFrame=!state.current;
  state.current=frame;
  const wasCapturing=Boolean(state.capture);
  if(state.capture)advanceCapture(frame,now);
  const mask=state.engine.process(frame,wasCapturing?null:state.background,settings,state.output.data);
  outputContext.putImageData(state.output,0,0);
  if(state.view==='mask') renderMask(mask);
  updateStats(now,mask);state.lastRender=now;
  if(firstFrame) updateUI();
}

function frameLoop(now){
  if(state.stopped) return;
  requestAnimationFrame(frameLoop);
  if(state.busy||document.hidden||state.renderErrors>2||now-state.lastRender<FRAME_TIME-1) return;
  try {render(now);state.renderErrors=0;}
  catch(error){
    state.renderErrors++;console.error('Frame rendering failed',error);
    if(state.renderErrors>2){releaseCamera();showNotice('Preview stopped unexpectedly. Reload the page to restart.','error');updateUI();}
  }
}

function selectColor(hex,{announce=false}={}){
  const hsv=hexToHsv(hex);settings.hue=hsv.h;elements.color.value=hex;
  elements.hue.textContent=`${Math.round(hsv.h)%360}°`;
  for(const swatch of swatches) swatch.setAttribute('aria-pressed',String(swatch.dataset.color.toLowerCase()===hex.toLowerCase()));
  if(announce) {
    if(hsv.s<.25)showNotice('That color is muted. Choose a more vivid color or lower the saturation threshold.','warning');
    else showNotice(`Selected key color ${hex.toUpperCase()}.`);
  }
}

const rangeConfig=[
  ['tolerance','toleranceValue','tolerance',1,v=>`${v}°`],
  ['saturation','saturationValue','minSaturation',100,v=>`${v}%`],
  ['softness','softnessValue','softness',1,v=>`${v} px`],
  ['strength','strengthValue','opacity',100,v=>`${v}%`],
  ['brightness','brightnessValue','minValue',100,v=>`${v}%`]
];
function syncRanges(){
  for(const [input,output,key,scale,format] of rangeConfig){const val=Math.round(settings[key]*scale);$(input).value=String(val);$(output).textContent=format(val);}
  elements.cleanup.checked=settings.cleanup;
}
for(const [input,output,key,scale,format] of rangeConfig) $(input).addEventListener('input',()=>{const v=Number($(input).value);settings[key]=v/scale;$(output).textContent=format(v);});

function cancelPick(restore=true){
  if(!state.pick)return;
  state.pick=false;elements.input.classList.remove('picking');elements.pick.setAttribute('aria-pressed','false');elements.pick.textContent='Pick color from preview';
  if(restore)setView(state.returnView);
}
function togglePick(){
  if(state.pick){cancelPick();showNotice();return;}
  if(!state.current||state.capture) return;
  state.pick=true;state.returnView=state.view;
  setView('raw');elements.input.classList.add('picking');elements.pick.setAttribute('aria-pressed','true');elements.pick.textContent='Cancel color pick';
  showNotice('Tap the cloth or colored object in the original preview.');
}
function pickAt(event){
  if(!state.pick||!state.current)return;
  const rect=elements.input.getBoundingClientRect();
  // Account for object-fit:contain on portrait cameras or a capped-height preview.
  const renderScale=Math.min(rect.width/state.width,rect.height/state.height);
  const drawnWidth=state.width*renderScale,drawnHeight=state.height*renderScale;
  const xx=event.clientX-rect.left-(rect.width-drawnWidth)/2,yy=event.clientY-rect.top-(rect.height-drawnHeight)/2;
  if(xx<0||yy<0||xx>=drawnWidth||yy>=drawnHeight) return;
  const hex=sampleColor(state.current,state.width,state.height,xx/renderScale,yy/renderScale);
  cancelPick();selectColor(hex,{announce:true});
}

function safeStamp(){return new Date().toISOString().replace(/[:.]/g,'-');}
function downloadBlob(blob,filename){
  const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=filename;a.hidden=true;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
function saveSnapshot(){
  if(!state.current)return;
  elements.output.toBlob(blob=>{if(blob){downloadBlob(blob,`vanish-frame-${safeStamp()}.png`);showNotice('Frame export prepared.');}else showNotice('Could not export this frame.','error');},'image/png');
}

function startRecording(){
  if(state.recording||state.busy||state.capture||!state.background||!recordingSupported)return;
  let stream;
  try {
    stream=elements.output.captureStream(30);
    const mimes=['video/mp4','video/webm;codecs=vp8','video/webm'];
    const choice=mimes.find(mime=>MediaRecorder.isTypeSupported?.(mime));
    const recorder=choice?new MediaRecorder(stream,{mimeType:choice,videoBitsPerSecond:4000000}):new MediaRecorder(stream);
    const recording={recorder,stream,chunks:[],startedAt:performance.now(),stopping:false,discard:false,failed:false};
    recorder.addEventListener('dataavailable',event=>{if(event.data&&event.data.size)recording.chunks.push(event.data);});
    recorder.addEventListener('stop',()=>{
      stream.getTracks().forEach(t=>t.stop());
      if(state.recording===recording)state.recording=null;
      if(!recording.discard&&!recording.failed){
        if(recording.chunks.length){
          const type=recorder.mimeType||recording.chunks[0].type||'video/webm';
          const blob=new Blob(recording.chunks,{type});
          downloadBlob(blob,`vanish-clip-${safeStamp()}.${type.includes('mp4')?'mp4':'webm'}`);showNotice('Silent video export prepared.');
        }else showNotice('No video data was captured. Try a longer recording.','warning');
      }
      updateUI();
    });
    recorder.addEventListener('error',()=>{recording.failed=true;stream.getTracks().forEach(t=>t.stop());if(state.recording===recording)state.recording=null;showNotice('Recording failed in this browser. You can use screen recording instead.','error');updateUI();});
    recorder.start(500);state.recording=recording;
    elements.recordingTime.textContent='00:00';setView('result');showNotice();updateUI();
  } catch(error){stream?.getTracks().forEach(t=>t.stop());showNotice('Video recording is unavailable in this browser. Try screen recording instead.','error');updateUI();}
}
function stopRecording(discard=false){
  const recording=state.recording;if(!recording||recording.stopping)return;
  recording.discard=discard;recording.stopping=true;updateUI();
  if(recording.recorder.state!=='inactive')recording.recorder.stop();
}

for(const button of previewButtons) button.addEventListener('click',()=>setView(button.dataset.view));
for(const swatch of swatches) swatch.addEventListener('click',()=>{selectColor(swatch.dataset.color);showNotice();});
elements.camera.addEventListener('click',()=>state.source==='camera'?startDemo():startCamera('user'));
elements.demo.addEventListener('click',()=>startDemo());
elements.switchCamera.addEventListener('click',()=>startCamera(state.facing==='environment'?'user':'environment'));
elements.capture.addEventListener('click',beginCapture);
elements.color.addEventListener('input',()=>selectColor(elements.color.value));
elements.pick.addEventListener('click',togglePick);
elements.input.addEventListener('pointerdown',pickAt);
elements.cleanup.addEventListener('change',()=>settings.cleanup=elements.cleanup.checked);
elements.mirror.addEventListener('change',()=>{state.mirror=elements.mirror.checked;clearBackground('Camera orientation changed. Capture a new empty background.');});
elements.reset.addEventListener('click',()=>{settings={...DEFAULTS};selectColor(DEFAULT_COLOR);syncRanges();showNotice();});
elements.snapshot.addEventListener('click',saveSnapshot);
elements.record.addEventListener('click',()=>state.recording?stopRecording():startRecording());
window.addEventListener('pagehide',()=>{state.stopped=true;state.cameraGeneration++;if(state.recording){state.recording.discard=true;stopRecording(true);}releaseCamera();state.background=null;state.current=null;});
window.addEventListener('pageshow',event=>{if(event.persisted){state.stopped=false;state.renderErrors=0;startDemo();requestAnimationFrame(frameLoop);}});

syncRanges();selectColor(DEFAULT_COLOR);startDemo();requestAnimationFrame(frameLoop);
