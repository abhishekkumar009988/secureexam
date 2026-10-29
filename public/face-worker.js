/* Local face presence only. No identity, liveness, recording or network upload. */
'use strict';
let detector, canvas, context;
self.onmessage = async ({data}) => {
  if (data.type === 'init') {
    try {
      importScripts('/vendor/face/tf.min.js', '/vendor/face/blazeface.min.umd.js');
      // Explicit CPU backend also works when WebGL is disabled or unavailable.
      await tf.setBackend('cpu');
      await tf.ready();
      detector = await blazeface.load({modelUrl:'/vendor/face/model.json', maxFaces:5, scoreThreshold:.75, iouThreshold:.3});
      canvas = new OffscreenCanvas(320, 240);
      context = canvas.getContext('2d', {willReadFrequently: true});
      self.postMessage({type: 'ready'});
    } catch (e) { self.postMessage({type: 'error', message: String(e.message || e)}); }
    return;
  }
  if (data.type !== 'frame') return;
  const {bitmap, id, generation, timestamp} = data;
  try {
    if (!detector || !context) throw new Error('Face check is not ready');
    canvas.width = bitmap.width; canvas.height = bitmap.height;
    context.drawImage(bitmap, 0, 0);
    const frame = context.getImageData(0, 0, canvas.width, canvas.height);
    const pixels = frame.data;
    let sum = 0, dark = 0, n = 0;
    for (let i = 0; i < pixels.length; i += 64) {
      const light = .2126 * pixels[i] + .7152 * pixels[i + 1] + .0722 * pixels[i + 2];
      sum += light; dark += light < 15 ? 1 : 0; n++;
    }
    const tooDark = sum / n < 12 && dark / n > .95;
    let count = 0;
    if(!tooDark){
      const input=tf.browser.fromPixels(frame);
      try{count=(await detector.estimateFaces(input,false,false,false)).length;}finally{input.dispose();}
    }
    self.postMessage({type: 'result', id, generation, count, reason: tooDark ? 'dark' : count === 1 ? 'ok' : count > 1 ? 'multiple_faces' : 'no_face'});
  } catch (e) {
    self.postMessage({type: 'error', id, generation, message: String(e.message || e)});
  } finally { bitmap?.close(); }
};
