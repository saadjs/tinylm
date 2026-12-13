import LM from "@/engine/model.js"
import type { Predictor, Quick, TrainingData } from "@/engine/model.js"
import type { Accurate } from "@/engine/accuracy.js"
import { books, type Theme } from "./stories"

export type Model = Quick | Accurate
export type Settings = {
  temperature: number
  usePhrases: boolean
  sound: boolean
}
export const defaultSettings: Settings = {
  temperature: 1,
  usePhrases: true,
  sound: false,
}

interface Page {
  text: string
  start: number
  finished: boolean
}
export interface Session extends Page {
  model: Model
  undo: Page[]
}

export function begin(model: Model, text = starter(model.data, 0)): Session {
  return { model, text, start: 0, finished: false, undo: [] }
}

export const accurate = (model: Model): model is Accurate =>
  "trainedLength" in model
export const number = (n: number) => n.toLocaleString("en-US")
export const percent = (value: number, decimals = 0) => {
  const step = 0.01 / 10 ** decimals
  if (value > 0 && value < step) return decimals ? "<0.1%" : "<1%"
  if (value < 1 && value >= 1 - step / 2) return decimals ? ">99.9%" : ">99%"
  return (value * 100).toFixed(decimals) + "%"
}

export function trainBook(theme: Theme, contextLength = 3): Session {
  const book = books[theme]
  const data = LM.prepare(LM.readExamples(book.lessons))
  const model = new LM.Model(data, { contextLength })
  for (const { steps, rate } of LM.trainingPlan(model)) model.train(steps, rate)
  return begin(model, book.starts[0])
}

export function nextChoices(
  model: Predictor,
  text: string,
  settings: Settings
) {
  const prediction = model.predict(
    text.slice(text.lastIndexOf("\n") + 1),
    settings
  )
  const { probabilities } = prediction
  const top: number[] = []
  for (let id = 0; id < probabilities.length; id++) {
    let i = top.length
    while (i > 0 && probabilities[top[i - 1]] < probabilities[id]) i--
    if (i < 5) {
      top.splice(i, 0, id)
      if (top.length > 5) top.pop()
    }
  }
  return { ...prediction, top }
}

export function appendWord(text: string, word: string | null): string {
  if (word === null) return text.trimEnd()
  if (word === "i" || /(^|[.!?]\s*|\n)\s*$/.test(text)) {
    word = word.charAt(0).toUpperCase() + word.slice(1)
  }
  const space =
    !text || /[\s([{]$/.test(text) || /^[.,!?;:%)\]}]/.test(word) ? "" : " "
  return text + space + word
}

export function starter(data: TrainingData, index: number, limit = 3): string {
  const at = data.after[LM.END][index]
  const { stream, words } = data
  let length = 0
  while (length < limit && stream[at + length + 1]) length++
  if (length > 1 && /^[.!?]$/.test(words[stream[at + length]] ?? "")) length--
  let text = ""
  for (let i = 0; i < length; i++)
    text = appendWord(text, words[stream[at + i]])
  return text
}

export function edit(session: Session, text: string, finished = false) {
  if (text === session.text && session.finished === finished) return session
  const previous = {
    text: session.text,
    start: session.start,
    finished: session.finished,
  }
  return {
    ...session,
    text,
    finished,
    undo: [...session.undo.slice(-99), previous],
  }
}

export function append(session: Session, id: number) {
  return edit(
    session,
    appendWord(session.text, session.model.data.words[id]),
    id === LM.END
  )
}

export function nextStart(session: Session, starts?: string[]) {
  const count = starts?.length ?? session.model.data.counts[LM.END]
  for (let i = 1; i <= Math.min(count, 100); i++) {
    const start = (session.start + i) % count
    const text = starts ? starts[start] : starter(session.model.data, start)
    if (text !== session.text) return { ...edit(session, text), start }
  }
  return edit(session, session.text.split(" ").slice(0, -1).join(" "))
}

export function undo(editing: Session) {
  const previous = editing.undo.at(-1)
  return previous
    ? { ...editing, ...previous, undo: editing.undo.slice(0, -1) }
    : editing
}

let context: AudioContext | undefined
export function chime(finished = false) {
  if (typeof AudioContext === "undefined") return
  try {
    context ??= new AudioContext()
    if (context.state === "suspended") void context.resume()
    const time = context.currentTime
    const tones = finished ? [523, 659, 784] : [440]
    for (const [i, frequency] of tones.entries()) {
      const osc = context.createOscillator()
      const gain = context.createGain()
      const start = time + i * 0.1
      osc.frequency.setValueAtTime(frequency, start)
      osc.frequency.exponentialRampToValueAtTime(frequency * 1.2, start + 0.08)
      gain.gain.setValueAtTime(0.001, start)
      gain.gain.exponentialRampToValueAtTime(0.055, start + 0.008)
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.18)
      osc.connect(gain).connect(context.destination)
      osc.start(start)
      osc.stop(start + 0.2)
    }
  } catch {
    // Some browsers deny audio until another gesture.
  }
}
