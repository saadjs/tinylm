import { expect, test } from "vitest"
import LM from "@/engine/model.js"
import { findLesson, practice } from "@/lib/lessons"
import { books, themes } from "@/lib/stories"
import {
  append,
  begin,
  defaultSettings,
  edit,
  nextChoices,
  nextStart,
  percent,
  trainBook,
  undo,
} from "@/lib/play"

test("each chapter opens on the five best model probabilities", () => {
  for (const theme of themes) {
    const { model } = trainBook(theme)
    for (const prompt of books[theme].starts) {
      const { top, probabilities } = nextChoices(model, prompt, defaultSettings)
      const exact = [...probabilities.keys()]
        .sort((a, b) => probabilities[b] - probabilities[a])
        .slice(0, 5)
      expect(top).toEqual(exact)
      expect(probabilities.reduce((sum, n) => sum + n, 0)).toBeCloseTo(1, 9)
    }
  }
})

test("the card probabilities remain honest for very small or large chances", () => {
  expect([0, 0.0001, 0.128, 0.9999, 1].map((p) => percent(p))).toEqual([
    "0%",
    "<1%",
    "13%",
    ">99%",
    "100%",
  ])
  expect(percent(0.00019, 1)).toBe("<0.1%")
  expect(percent(0.9999, 1)).toBe(">99.9%")
})

test("starting a new story and ending it can both be undone", () => {
  const book = trainBook("forest")
  const next = nextStart(book, books.forest.starts)
  const back = undo(next)
  expect(nextStart(back, books.forest.starts).text).toBe(next.text)
  const end = append(next, LM.END)
  expect(end.finished).toBe(true)
  const more = edit(end, end.text + "\n")
  expect(more.finished).toBe(false)
  expect(nextChoices(more.model, more.text, defaultSettings).words).toEqual([])
  expect(undo(more).finished).toBe(true)
  expect(undo(end).finished).toBe(false)
  expect(undo(end).text).toBe(next.text)
})

test("short texts can be played, including a vocabulary of one", () => {
  const model = new LM.Model(LM.prepare(["pop"]))
  const session = begin(model)
  expect(session.text).toBe("")
  expect(nextChoices(model, "", defaultSettings).top).toHaveLength(2)
  const word = append(session, 1)
  expect(word.text).toBe("Pop")
  expect(nextStart(word).text).toBe("")
})

test("a paused or discarded extra round never changes the active model", () => {
  const data = LM.prepare(["hello moon", "hello stars", "hello world"])
  const quick = new LM.Model(data, { contextLength: 8 })
  const losses = [...practice(quick)].flatMap((step) =>
    step.loss === null ? [] : [step.loss]
  )
  const before = quick.predict("hello").probabilities
  const copy = quick.fork()
  const nextRound = practice(copy)
  nextRound.next()
  expect(copy.steps).toBeGreaterThan(quick.steps)
  expect(quick.predict("hello").probabilities).toEqual(before)
  expect(findLesson([{ model: quick, losses }], "quick", 8)?.model).toBe(quick)
  expect(findLesson([{ model: quick, losses }], "quick", 32)).toBeUndefined()
  expect(findLesson([{ model: quick, losses }], "accurate", 8)).toBeUndefined()
  const rest = [...nextRound]
  expect(rest.at(-1)?.progress).toBe(1)
  expect([...practice(quick)].at(-1)?.progress).toBe(1)
  expect(quick.predict("hello").probabilities).toEqual(
    copy.predict("hello").probabilities
  )
})
