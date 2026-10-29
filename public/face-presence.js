'use strict';
(function(root) {
  const GRACE_MS = 8000, FRESH_MS = 4000;
  // Pure temporal policy: brief misses do not count as incidents; stale samples never pass setup.
  class PresenceState {
    constructor() { this.reset(); }
    reset() { this.reason='waiting';this.count=0;this.sampleAt=null;this.good=0;this.badSince=null;this.lastGood=null; }
    observe(count, reason, now) {
      if(this.sampleAt!==null&&now-this.sampleAt>FRESH_MS)this.good=0;
      this.count=count;this.reason=reason;this.sampleAt=now;
      if (reason==='ok' && count===1) { this.good++;if(this.good>=2){this.lastGood=now;this.badSince=null;} }
      else { this.good=0;if(this.badSince===null)this.badSince=now; }
    }
    snapshot(now, active=false) {
      const age=this.sampleAt===null?Infinity:Math.max(0,now-this.sampleAt);
      const fresh=age<=FRESH_MS, stable=fresh&&this.good>=2&&this.reason==='ok';
      const grace=active&&fresh&&this.lastGood!==null&&this.badSince!==null&&now-this.badSince<GRACE_MS;
      return {faceMonitor:fresh,facePresent:stable||grace,faceCount:stable?1:this.count,cameraFrameAgeMs:Number.isFinite(age)?age:-1,
        reason:this.reason,stable,remaining:this.badSince===null?0:Math.max(0,Math.ceil((GRACE_MS-(now-this.badSince))/1000)),
        violation:active&&this.badSince!==null&&now-this.badSince>=GRACE_MS?this.reason:null};
    }
  }
  class Monitor {
    constructor({onUpdate=()=>{},onIncident=()=>{},isActive=()=>false}={}) {
      this.onUpdate=onUpdate;this.onIncident=onIncident;this.isActive=isActive;this.state=new PresenceState();
      this.generation=0;this.phase='off';this.id=0;this.pending=null;this.timer=null;this.worker=null;this.lastVideoTime=-1;
    }
    snapshot(active=false) {
      const s=this.state.snapshot(Date.now(),active);
      if(this.phase!=='running')return {...s,faceMonitor:false,facePresent:false,reason:this.phase};
      return s;
    }
    notify(){this.onUpdate(this.snapshot(this.isActive()));}
    fail(message) {
      this.phase='error';this.error=message;clearTimeout(this.timer);clearTimeout(this.responseTimer);
      this.pending=null;this.notify();
      if(this.isActive())this.onIncident('FACE_CHECK_UNAVAILABLE','Face check stopped working. Restore the camera check; this technical pause adds no warning.');
    }
    async start(stream) {
      if(this.error){this.cancelReady?.();this.cancelReady=null;this.worker?.terminate();this.worker=null;this.ready=null;}
      this.pause();const generation=this.generation;this.stream=stream;this.phase='loading';this.error='';this.notify();
      try {
        if(!root.Worker||!root.createImageBitmap||!root.OffscreenCanvas)throw new Error('This browser cannot run the face check. Update the browser or use another supported device.');
        if(!this.video){this.video=document.createElement('video');this.video.muted=true;this.video.autoplay=true;this.video.playsInline=true;this.video.setAttribute('playsinline','');this.video.setAttribute('aria-hidden','true');this.video.style.cssText='position:fixed;width:2px;height:2px;left:0;bottom:0;opacity:0;pointer-events:none';document.body.appendChild(this.video);}
        this.video.srcObject=stream;await this.video.play();
        if(generation!==this.generation)return;
        if(!this.worker){
          const worker=new root.Worker('/face-worker.js?v=11');this.worker=worker;
          this.ready=new Promise((resolve,reject)=>{
            const timeout=setTimeout(()=>reject(new Error('Face check download timed out. Check your connection and retry.')),30000);
            this.cancelReady=()=>{clearTimeout(timeout);reject(new Error('Face check stopped'));};
            worker.onmessage=({data})=>{
              if(worker!==this.worker)return;
              if(data.type==='ready'){clearTimeout(timeout);this.cancelReady=null;resolve();}
              else if(data.type==='error'){clearTimeout(timeout);reject(new Error(data.message));if(data.generation===undefined||data.generation===this.generation)this.fail('Face check is unavailable. Retry the camera check.');}
              else if(data.type==='result')this.result(data);
            };
            worker.onerror=()=>{clearTimeout(timeout);reject(new Error('Face check could not load. Retry or update your browser.'));this.fail('Face check could not load. Retry or update your browser.');};
          });
          worker.postMessage({type:'init'});
        }
        await this.ready;if(generation!==this.generation)return;
        this.phase='running';this.lastFrameAt=Date.now();this.lastVideoTime=-1;this.notify();this.scan(generation);
      } catch(e) {if(generation===this.generation){this.worker?.terminate();this.worker=null;this.fail(e.message);}}
    }
    async scan(generation) {
      if(generation!==this.generation||this.phase!=='running')return;
      if(document.visibilityState!=='visible'){this.timer=setTimeout(()=>this.scan(generation),1000);return;}
      if(this.pending)return;
      const video=this.video, now=Date.now();
      const decoded=video.getVideoPlaybackQuality?.().totalVideoFrames;
      const frameToken=Number.isFinite(decoded)&&decoded>0?decoded:video.currentTime;
      if(video.readyState<2||!video.videoWidth||frameToken===this.lastVideoTime){
        if(now-this.lastFrameAt>=GRACE_MS){this.fail('No new camera frames. Recheck your camera.');return;}
        this.timer=setTimeout(()=>this.scan(generation),500);return;
      }
      this.lastVideoTime=frameToken;this.lastFrameAt=now;
      try {
        const width=Math.min(480,video.videoWidth),height=Math.max(1,Math.round(width*video.videoHeight/video.videoWidth));
        const bitmap=await root.createImageBitmap(video,{resizeWidth:width,resizeHeight:height});
        if(generation!==this.generation){bitmap.close();return;}
        const id=++this.id;this.pending=id;this.pendingAt=now;
        this.worker.postMessage({type:'frame',id,generation,bitmap,timestamp:performance.now()},[bitmap]);
        this.responseTimer=setTimeout(()=>this.fail('Face check took too long. Retry the camera check.'),6000);
      } catch(e) {if(generation===this.generation)this.fail('Camera image could not be checked. Retry the camera check.');}
    }
    result(data) {
      if(data.generation!==this.generation||data.id!==this.pending||this.phase!=='running')return;
      clearTimeout(this.responseTimer);this.pending=null;
      this.state.observe(data.count,data.reason,this.pendingAt);this.notify();
      const s=this.snapshot(this.isActive());
      if(s.violation){
        const messages={no_face:'No face detected for 8 seconds. Face the camera and improve lighting before resuming.',multiple_faces:'More than one face detected for 8 seconds. Only the candidate should be in camera view.',dark:'Camera image too dark or covered for 8 seconds. Uncover the lens and improve lighting.'};
        this.onIncident(s.violation==='multiple_faces'?'MULTIPLE_FACES':s.violation==='dark'?'CAMERA_OBSCURED':'FACE_NOT_VISIBLE',messages[s.violation]||messages.no_face);
      }
      if(this.phase==='running')this.timer=setTimeout(()=>this.scan(this.generation),1000);
    }
    pause() {
      this.generation++;clearTimeout(this.timer);clearTimeout(this.responseTimer);this.pending=null;
      this.phase='paused';this.state.reset();this.video?.pause();this.notify();
    }
    stop() {
      this.pause();this.cancelReady?.();this.cancelReady=null;this.worker?.terminate();this.worker=null;this.ready=null;
      if(this.video){this.video.srcObject=null;this.video.remove();this.video=null;}this.stream=null;this.phase='off';this.notify();
    }
    async waitUntilReady(timeout=15000) {
      const started=Date.now();
      while(Date.now()-started<timeout){if(this.snapshot().stable)return true;if(['error','off','paused'].includes(this.phase))throw new Error(this.error||'Restart the camera check.');await new Promise(resolve=>setTimeout(resolve,200));}
      throw new Error('Keep exactly one face visible with good lighting, then retry.');
    }
  }
  root.SecureExamFace={PresenceState,Monitor,GRACE_MS,FRESH_MS};
})(window);
