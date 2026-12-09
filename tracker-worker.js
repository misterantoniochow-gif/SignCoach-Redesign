// Runs MediaPipe hand (and face) tracking on a background thread so the page
// stays smooth. Classic worker on purpose: MediaPipe loads its runtime with
// importScripts, which module workers don't support.
/* global Vision */

let fileset = null, hand = null, face = null, delegate = "GPU", cfg = null;

async function create(Task, model, extra) {
  const options = d => ({baseOptions: {modelAssetPath: model, delegate: d}, runningMode: "VIDEO", ...extra});
  if (delegate === "GPU") {
    try {
      return await Task.createFromOptions(fileset, {...options("GPU"), canvas: new OffscreenCanvas(1, 1)});
    } catch (err) {
      delegate = "CPU";
    }
  }
  return Task.createFromOptions(fileset, options("CPU"));
}

function packHand(res) {
  const lm = res?.landmarks?.[0];
  return lm ? {landmarks: lm.map(p => ({x: p.x, y: p.y, z: p.z})), handedness: res.handedness?.[0]?.[0]?.categoryName || null} : null;
}

function packFace(res, w, h) {
  const d = res?.detections?.[0];
  if (!d?.boundingBox || !d.keypoints || d.keypoints.length < 4) return null;
  const k = d.keypoints, b = d.boundingBox;
  return {
    box: {x: b.originX, y: b.originY, w: b.width, h: b.height},
    eyes: {x: ((k[0].x + k[1].x) / 2) * w, y: ((k[0].y + k[1].y) / 2) * h},
    nose: {x: k[2].x * w, y: k[2].y * h},
    mouth: {x: k[3].x * w, y: k[3].y * h},
  };
}

self.onmessage = async ({data: msg}) => {
  if (msg.type === "init") {
    try {
      cfg = msg;
      importScripts(msg.bundleUrl);
      fileset = await Vision.FilesetResolver.forVisionTasks(msg.wasmUrl);
      hand = await create(Vision.HandLandmarker, msg.handModel, msg.handOptions);
      postMessage({type: "ready", delegate});
    } catch (err) {
      postMessage({type: "error", message: String(err?.message || err)});
    }
  } else if (msg.type === "face") {
    try {
      cfg.faceModel = msg.faceModel;
      face ??= await create(Vision.FaceDetector, msg.faceModel, {minDetectionConfidence: 0.5});
      postMessage({type: "faceReady"});
    } catch (err) {
      postMessage({type: "faceError", message: String(err?.message || err)});
    }
  } else if (msg.type === "frame") {
    const {bitmap, ts, wantFace} = msg;
    const t0 = performance.now();
    let handOut = null, faceOut = null, error = null;
    try {
      handOut = packHand(hand.detectForVideo(bitmap, ts));
      if (wantFace && face) faceOut = packFace(face.detectForVideo(bitmap, ts), bitmap.width, bitmap.height);
    } catch (err) {
      error = String(err?.message || err);
      if (delegate === "GPU") { // some GPUs fail only at run time: rebuild on the CPU
        delegate = "CPU";
        try { hand = await create(Vision.HandLandmarker, cfg.handModel, cfg.handOptions); } catch { /* reported below */ }
        if (face) try { face = await create(Vision.FaceDetector, cfg.faceModel, {minDetectionConfidence: 0.5}); } catch { face = null; }
      }
    }
    bitmap.close();
    postMessage({type: "result", ts, hand: handOut, face: faceOut, ms: performance.now() - t0, delegate, error});
  }
};
