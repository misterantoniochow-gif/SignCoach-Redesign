// Hand + face tracking. Prefers a background worker (smooth UI); falls back to
// running MediaPipe on the page if workers, OffscreenCanvas or ImageBitmap are
// unavailable or the worker fails to start.
//
// tracker.detect(video, ts, {face}) → Promise<{hand, face, ms} | null>
//   hand: {landmarks: [{x,y,z}×21] normalized, handedness} | null
//   face: {box, eyes, nose, mouth} in pixels | null

const MP_VERSION = "1.0.1";
export const URLS = {
  bundle: `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}/vision_bundle.js`,
  wasm: `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}/wasm`,
  hand: "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
  face: "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite",
};
const HAND_OPTIONS = {numHands: 1, minHandDetectionConfidence: 0.6, minHandPresenceConfidence: 0.6, minTrackingConfidence: 0.5};

export async function createTracker({preferWorker = true} = {}) {
  const workerOk = preferWorker && typeof Worker !== "undefined" && typeof OffscreenCanvas !== "undefined"
    && typeof createImageBitmap === "function";
  if (workerOk) {
    try { return await workerTracker(); }
    catch (err) { console.warn("Background tracking unavailable, using the main thread:", err); }
  }
  return mainTracker();
}

function workerTracker() {
  return new Promise((resolve, reject) => {
    const worker = new Worker("tracker-worker.js");
    let pending = null, faceWait = null, settled = false;
    const fail = err => { if (!settled) { settled = true; worker.terminate(); reject(err); } };
    const timer = setTimeout(() => fail(new Error("worker start timed out")), 90000);
    worker.onerror = e => { e.preventDefault?.(); fail(new Error(e.message || "worker error")); };
    worker.onmessage = ({data}) => {
      if (data.type === "ready") {
        settled = true; clearTimeout(timer);
        const api = {
          kind: "worker", delegate: data.delegate, faceReady: false,
          async detect(video, ts, {face = false} = {}) {
            if (pending) return null;
            let bitmap;
            try { bitmap = await createImageBitmap(video); } catch { return null; }
            return new Promise(res => {
              const t = setTimeout(() => { pending = null; res(null); }, 2000);
              pending = r => { clearTimeout(t); pending = null; res(r); };
              worker.postMessage({type: "frame", bitmap, ts, wantFace: face && api.faceReady}, [bitmap]);
            });
          },
          enableFace() {
            if (api.faceReady) return Promise.resolve(true);
            faceWait ??= new Promise(res => {
              const prev = worker.onmessage;
              worker.onmessage = e => {
                if (e.data.type === "faceReady") { api.faceReady = true; worker.onmessage = prev; res(true); }
                else if (e.data.type === "faceError") { console.warn(e.data.message); worker.onmessage = prev; faceWait = null; res(false); }
                else prev(e);
              };
              worker.postMessage({type: "face", faceModel: URLS.face});
            });
            return faceWait;
          },
          close() { worker.terminate(); },
        };
        worker.onerror = e => console.error("tracker worker:", e.message);
        worker.onmessage = ({data: d}) => {
          if (d.type === "result" && pending) { api.delegate = d.delegate; if (d.error) console.warn(d.error); pending({hand: d.hand, face: d.face, ms: d.ms}); }
        };
        resolve(api);
      } else if (data.type === "error") {
        fail(new Error(data.message));
      }
    };
    worker.postMessage({type: "init", bundleUrl: URLS.bundle, wasmUrl: URLS.wasm, handModel: URLS.hand, handOptions: HAND_OPTIONS});
  });
}

function loadBundle() {
  if (window.Vision) return Promise.resolve(window.Vision);
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = URLS.bundle;
    s.crossOrigin = "anonymous";
    s.onload = () => (window.Vision ? resolve(window.Vision) : reject(new Error("MediaPipe bundle missing")));
    s.onerror = () => reject(new Error("couldn't download MediaPipe"));
    document.head.append(s);
  });
}

async function mainTracker() {
  const V = await loadBundle();
  const fileset = await V.FilesetResolver.forVisionTasks(URLS.wasm);
  let delegate = "GPU";
  const create = async (Task, model, extra) => {
    const options = d => ({baseOptions: {modelAssetPath: model, delegate: d}, runningMode: "VIDEO", ...extra});
    if (delegate === "GPU") {
      try { return await Task.createFromOptions(fileset, options("GPU")); } catch { delegate = "CPU"; }
    }
    return Task.createFromOptions(fileset, options("CPU"));
  };
  let hand = await create(V.HandLandmarker, URLS.hand, HAND_OPTIONS);
  let face = null;
  const api = {
    kind: "main", delegate, faceReady: false,
    async detect(video, ts, {face: wantFace = false} = {}) {
      const t0 = performance.now();
      try {
        const h = hand.detectForVideo(video, ts);
        const lm = h?.landmarks?.[0];
        const handOut = lm ? {landmarks: lm, handedness: h.handedness?.[0]?.[0]?.categoryName || null} : null;
        let faceOut = null;
        if (wantFace && face) {
          const d = face.detectForVideo(video, ts)?.detections?.[0];
          if (d?.boundingBox && d.keypoints?.length >= 4) {
            const [w, hgt, k, b] = [video.videoWidth, video.videoHeight, d.keypoints, d.boundingBox];
            faceOut = {box: {x: b.originX, y: b.originY, w: b.width, h: b.height},
              eyes: {x: ((k[0].x + k[1].x) / 2) * w, y: ((k[0].y + k[1].y) / 2) * hgt},
              nose: {x: k[2].x * w, y: k[2].y * hgt}, mouth: {x: k[3].x * w, y: k[3].y * hgt}};
          }
        }
        return {hand: handOut, face: faceOut, ms: performance.now() - t0};
      } catch (err) {
        console.error(err);
        if (delegate === "GPU") { delegate = api.delegate = "CPU"; hand = await create(V.HandLandmarker, URLS.hand, HAND_OPTIONS); }
        return null;
      }
    },
    async enableFace() {
      if (face) return true;
      try { face = await create(V.FaceDetector, URLS.face, {minDetectionConfidence: 0.5}); api.faceReady = true; return true; }
      catch (err) { console.warn(err); return false; }
    },
    close() { hand?.close?.(); face?.close?.(); },
  };
  return api;
}
