export interface TrainingData {
  ids: Map<string, number>
  words: (string | null)[]
  counts: number[]
  after: number[][]
  stream: Uint32Array
  positions: Uint32Array
}

export interface Prediction {
  probabilities: Float64Array
  neural: Float64Array
  guesses: Float64Array
  words: string[]
  context: number[]
  matches: { counts: Map<number, number>; total: number }[]
}

export interface Predictor {
  data: TrainingData
  contextLength: number
  parameters: number
  steps: number
  predict: (
    prompt: string,
    options?: { temperature?: number; usePhrases?: boolean }
  ) => Prediction
}

export interface Quick extends Predictor {
  fork: () => Quick
  train: (steps: number, rate: number) => number
}

declare const TinyLM: {
  END: 0
  CONTEXT: 3
  MAX_CONTEXT: 32
  Model: new (
    data: TrainingData,
    options?: { contextLength?: number; seed?: number }
  ) => Quick
  tokenize: (text: string) => string[]
  readExamples: (text: string, format?: "auto" | "jsonl" | "text") => string[]
  prepare: (examples: string[]) => TrainingData
  trainingPlan: (model: Quick) => { rate: number; steps: number }[]
  sample: (probabilities: Float64Array, random?: () => number) => number
}
export default TinyLM
