'use strict';
window.SecureExamCore={
 live(stream,kind){return !!stream?.getTracks().some(t=>t.kind===kind&&t.readyState==='live'&&t.enabled!==false&&!t.muted)},
 fits(view,display){return !!(display.width&&display.height&&view.width>=display.width*.92&&view.height>=display.height*.88)},
 resized(base,view){return !!base&&(Math.abs(view.width-base.width)>Math.max(45,base.width*.07)||Math.abs(view.height-base.height)>Math.max(65,base.height*.1)||Math.abs(view.x-base.x)>60||Math.abs(view.y-base.y)>60)},
 missing(s,checks){const missing=[];if(!checks.consent)missing.push('accept the device notice');for(const k of ['camera','microphone','screenShare','displays','fullscreen'])if(s[k]&&!checks[k])missing.push(k);if(s.camera&&(!checks.faceMonitor||!checks.facePresent))missing.push('one visible face in the camera');if(s.screenShare&&checks.displaySurface!=='monitor')missing.push('share your entire screen');if(s.displays&&checks.displayCount!==1)missing.push('use one display');if(s.fullscreen&&!checks.viewportFits)missing.push('exit split view');if(!checks.visible||!checks.focused)missing.push('return to the exam tab');return [...new Set(missing)]},
};
