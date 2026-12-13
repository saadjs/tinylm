import type { Predictor, TrainingData } from "./model.js"

type Hits = { counts: number; neural: number; combined: number }
export interface Guess {
  context: string[]
  actual: string | null
  predicted: string | null
  probability: number
}
export interface Score {
  tokens: number
  total: number
  unknown: number
  endings: number
  hits: Hits
  endHits: Hits
  topFive: number
}
export interface Round {
  contextLength: number
  stage: "Training" | "Testing"
  progress: number
  result?: Score
}

declare const TinyEval: {
  score: (
    model: Predictor,
    examples: string[],
    showGuess?: (guess: Guess) => void
  ) => Generator<Score>
  evaluate: (model: Predictor, examples: string[]) => Score
  compareContexts: (
    data: TrainingData,
    examples: string[],
    lengths: number[]
  ) => Generator<Round>
}
export default TinyEval
