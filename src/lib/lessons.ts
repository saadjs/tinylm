import LM, { type Quick } from "@/engine/model.js"
import type { Model } from "./play"
import { accurate } from "./play"

export type Source = { text: string; format: "auto" | "text" }
export type Lesson = { model: Model; losses: number[] }
export const blank: Source = { text: "", format: "auto" }

export function examples(source: Source) {
  return LM.readExamples(source.text, source.format)
}

export function message(error: unknown) {
  return error instanceof Error
    ? error.message
    : "Please check the file and try again."
}

export async function fileText(file: File): Promise<Source> {
  const raw = await file.text()
  if (raw.includes("\0")) throw new Error("Choose a plain text or JSONL file.")
  const rows = LM.readExamples(
    raw,
    /\.(jsonl|ndjson)$/i.test(file.name) ? "jsonl" : "auto"
  )
  return {
    text: rows.map((line) => line.replace(/[\r\n]+/g, " ")).join("\n"),
    format: "text",
  }
}

export function download(name: string, body: BlobPart, type: string) {
  const link = document.createElement("a")
  const url = URL.createObjectURL(new Blob([body], { type }))
  link.href = url
  link.download = name
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 10000)
}

export function findLesson(cache: Lesson[], mode: string, length: number) {
  const exact = cache.find(
    (entry) =>
      entry.model.contextLength === length &&
      (accurate(entry.model) ? "accurate" : "quick") === mode
  )
  if (exact || mode !== "accurate") return exact
  for (const { model, losses } of cache) {
    if (accurate(model) && model.trainedLength > length)
      return { model: model.withContext(length), losses }
  }
}

export interface TrainingStep {
  progress: number
  loss: number | null
  stage: string
}
export function* practice(model: Quick): Generator<TrainingStep> {
  const size = model.data.positions.length
  const plan = model.steps
    ? [{ rate: 0.003, steps: Math.ceil(1500 / size) * size }]
    : LM.trainingPlan(model)
  const total = plan.reduce((n, pass) => n + pass.steps, 0)
  let steps = 0
  for (const [index, round] of plan.entries()) {
    let sum = 0
    for (let at = 0; at < round.steps; at += 512) {
      const n = Math.min(512, round.steps - at)
      sum += n * model.train(n, round.rate)
      steps += n
      yield {
        progress: steps / total,
        loss: at + n === round.steps ? sum / round.steps : null,
        stage: `Practice round ${index + 1} of ${plan.length}`,
      }
    }
  }
}

export function runSlice<T>(iterator: Generator<T>, step: (value: T) => void) {
  const deadline = performance.now() + 10
  do {
    const next = iterator.next()
    if (next.done) return true
    step(next.value)
  } while (performance.now() < deadline)
  return false
}
