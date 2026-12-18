import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision'
import simdJS from '../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.js?url'
import simdWasm from '../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm?url'
import plainJS from '../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_nosimd_internal.js?url'
import plainWasm from '../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_nosimd_internal.wasm?url'

export async function openVision() {
  const simd = await FilesetResolver.isSimdSupported()
  const model = await PoseLandmarker.createFromOptions(
    {
      wasmLoaderPath: simd ? simdJS : plainJS,
      wasmBinaryPath: simd ? simdWasm : plainWasm,
    },
    {
      baseOptions: {
        modelAssetPath: import.meta.env.BASE_URL + 'models/pose_landmarker_lite.task',
        delegate: 'CPU',
      },
      runningMode: 'VIDEO',
      numPoses: 1,
    },
  )
  return {
    detect: (video: HTMLVideoElement, now: number) =>
      model.detectForVideo(video, now).landmarks[0] ?? [],
    close: () => model.close(),
  }
}
