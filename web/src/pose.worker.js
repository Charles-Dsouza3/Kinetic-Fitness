import {PoseLandmarker} from '@mediapipe/tasks-vision'
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_module_internal.js?url'
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_module_internal.wasm?url'

const points = list => (list?.[0] || []).map(p=>[p.x,p.y,p.z,p.visibility??0])
let engine
self.onmessage=async ({data:{frame,time}})=>{
  try {
    if(!frame) {
      engine=await PoseLandmarker.createFromOptions({wasmLoaderPath,wasmBinaryPath},{
        baseOptions:{modelAssetPath:'/pose_lite.task'},
        runningMode:'VIDEO',numPoses:1,
        minPoseDetectionConfidence:.5,minPosePresenceConfidence:.5,minTrackingConfidence:.5
      })
      self.postMessage({ready:true})
    } else {
      const result=engine.detectForVideo(frame,time)
      self.postMessage({image:points(result.landmarks),world:points(result.worldLandmarks)})
      result.close()
    }
  }catch(error){self.postMessage({error:String(error)})}
  finally{frame?.close()}
}
