# Local face presence assets

TensorFlow.js 4.22.0 and BlazeFace 0.1.0, Google/TensorFlow contributors, Apache-2.0. Full license in LICENSE; original copyright notices retained in JS files. Model: TensorFlow Hub BlazeFace v1 (model.json plus group1-shard1of1.bin). Pinned upstream package versions and SHA-256 fingerprints are in assets.json.

The legacy BlazeFace wrapper is pinned deliberately for its small CPU-only inference path. No GPU or cloud inference service is required. Runtime and model files are served by the exam origin; images never leave the browser worker. No identity recognition, emotion analysis, gaze scoring or liveness verification. A photograph can be recognized as a face.

Sources: https://github.com/tensorflow/tfjs-models/tree/master/blazeface and https://tfhub.dev/tensorflow/tfjs-model/blazeface/1/default/1 . The wrapper is deprecated upstream in favor of face-detection; migration requires revalidating CPU behavior and these fixtures.
