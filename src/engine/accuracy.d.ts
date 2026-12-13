import type { Predictor, TrainingData } from "./model.js"

export interface Accurate extends Predictor {
  trainedLength: number
  limited: boolean
  losses: number[]
  file: Uint8Array<ArrayBuffer>
  withContext: (length: number) => Accurate
}

export interface Update {
  network: number
  networks: number
  pass: number
  passes: number
  progress: number
  loss: number | null
}

declare const TinyAccuracy: {
  fromGRU: (
    data: TrainingData,
    contextLength: number,
    weights: Float32Array,
    losses: number[]
  ) => Promise<Accurate>
  load: (data: TrainingData, buffer: ArrayBuffer) => Promise<Accurate>
  train: (
    data: TrainingData,
    length: number,
    onProgress: (update: Update) => void,
    signal: AbortSignal
  ) => Promise<Accurate>
}
export default TinyAccuracy
