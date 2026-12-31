# inTensions-app.github.io

## Study now, on the Verbatim pages

`assets/study` runs in the visitor's browser. Two parts of it are other people's files, both Apache 2.0:

- `sherpa/`: `sherpa-onnx-wasm-simd-v1.12.35-en-asr-zipformer.tar.bz2` from the sherpa-onnx releases on
  GitHub, without its `.data` model. v2.0.4 does not attach this build.
- `model/`: `csukuangfj/sherpa-onnx-streaming-zipformer-en-2023-06-26` on Hugging Face, the
  `chunk-16-left-128` files (int8 encoder and joiner), renamed.

`worker.js` lists the files' sizes for the progress it shows. GitHub Pages does not serve Git LFS files.
