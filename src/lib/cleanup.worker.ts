import { computeCutoutMask } from './cleanupMask';

export interface CutoutWorkerRequest {
  id: number;
  buffer: ArrayBuffer;
  width: number;
  height: number;
  tolerance: number;
}

export interface CutoutWorkerResponse {
  id: number;
  ok: boolean;
  maskBuffer: ArrayBuffer;
  removedRatio: number;
  reason: string | null;
}

self.onmessage = (event: MessageEvent<CutoutWorkerRequest>) => {
  const { id, buffer, width, height, tolerance } = event.data;
  const data = new Uint8ClampedArray(buffer);
  const result = computeCutoutMask(data, width, height, tolerance);
  const maskCopy = new Uint8ClampedArray(result.mask);
  const response: CutoutWorkerResponse = {
    id,
    ok: result.ok,
    maskBuffer: maskCopy.buffer,
    removedRatio: result.removedRatio,
    reason: result.reason,
  };
  self.postMessage(response, { transfer: [response.maskBuffer] });
};
