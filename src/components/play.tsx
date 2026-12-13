import { Disclosure } from "./disclosure"
import { useEffect, useMemo, useRef, useState } from "react"
import {
  ChevronRight,
  Dices,
  Download,
  Lightbulb,
  Pause,
  Play,
  Shuffle,
  Sparkles,
  Undo2,
} from "lucide-react"
import { download } from "@/lib/lessons"
import type { CSSProperties } from "react"
import LM from "@/engine/model.js"
import { books, type Story } from "@/lib/stories"
import {
  append,
  chime,
  edit,
  nextChoices,
  nextStart,
  percent,
  undo,
  type Session,
  type Settings,
} from "@/lib/play"
import { Button } from "./ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "./ui/dialog"
import { BookPicker, Editor, Picture, landscapes } from "./book-parts"

const punctuation = new Map([
  [".", "Period"],
  [",", "Comma"],
  ["?", "Question mark"],
  ["!", "Exclamation"],
  [":", "Colon"],
  [";", "Semicolon"],
])
const tokenLabel = (word: string | null) =>
  word === null
    ? "Finish"
    : word === "i"
      ? "I"
      : (punctuation.get(word) ?? word)

type Choices = ReturnType<typeof nextChoices>

function Why({
  session,
  choices,
  settings,
  pause,
}: {
  session: Session
  choices: Choices
  settings: Settings
  pause: () => void
}) {
  const { words, matches, top, probabilities, context } = choices
  const [selected, setSelected] = useState<number>()
  const id =
    selected !== undefined && top.includes(selected) ? selected : top[0]
  const match = matches.findLastIndex((row) => row.total > 0)
  const count = matches[match]?.counts.get(id) ?? 0
  const label = (word: number) => tokenLabel(session.model.data.words[word])
  const phrase = words.slice(-match - 1).join(" ")
  return (
    <Dialog
      onOpenChange={(open) => {
        if (open) {
          pause()
          setSelected(undefined)
        }
      }}
    >
      <DialogTrigger
        render={<Button variant="plain" size="compact" className="why" />}
      >
        <Lightbulb data-icon="inline-start" />
        Why these?
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Why these guesses?</DialogTitle>
          <DialogDescription>
            {words.length
              ? "TinyLM looks back at this part of your story."
              : "TinyLM is guessing how a new line might start."}
          </DialogDescription>
        </DialogHeader>
        {words.length > 0 && (
          <div className="context">
            {words.map((word, i) => (
              <span key={words.length - i} data-unknown={context[i] === -1}>
                {word}
              </span>
            ))}
            <ChevronRight aria-hidden /> <strong>?</strong>
          </div>
        )}
        {context.includes(-1) && <p>The dotted words are new to TinyLM.</p>}
        <div className="why-choices">
          {top.map((token) => (
            <Button
              variant="soft"
              size="compact"
              key={token}
              aria-pressed={id === token}
              onClick={() => setSelected(token)}
            >
              {label(token)}
            </Button>
          ))}
        </div>
        <div className="lesson-result" aria-live="polite">
          <div className="line">
            <Picture word={session.model.data.words[id]} />
            <strong>{label(id)}</strong>
            <b>{percent(probabilities[id], 1)}</b>
          </div>
          <p>
            {match < 0 ? (
              "TinyLM hasn’t seen that ending before. It uses the patterns it learned to make a guess."
            ) : (
              <>
                In its examples,{" "}
                {id === LM.END ? "a line ended" : <b>“{label(id)}” appeared</b>}{" "}
                {phrase ? <>after “{phrase}”</> : "at the start"} {count} out of{" "}
                {matches[match].total} times.
              </>
            )}
          </p>
        </div>
        <p>
          {!settings.usePhrases
            ? "Phrase matching is off. Only the neural network is guessing. "
            : match >= 0
              ? "TinyLM mixes those counts with patterns learned by its neural network. "
              : ""}
          The cards show up to five guesses.{" "}
          {session.model.data.words.length > 5 && "Other words can still win."}
        </p>
        <Disclosure title="See the numbers">
          <dl className="stats">
            <dt>Network alone</dt>
            <dd>{percent(choices.neural[id], 1)}</dd>
            <dt>After phrase matching {settings.usePhrases ? "" : "(off)"}</dt>
            <dd>{percent(choices.guesses[id], 1)}</dd>
            <dt>After creativity</dt>
            <dd>{percent(probabilities[id], 1)}</dd>
          </dl>
        </Disclosure>
      </DialogContent>
    </Dialog>
  )
}

interface PlayProps {
  story: Story
  session: Session
  settings: Settings
  change: (session: Session) => void
  choose: (story: Story) => void
  hasCustom: boolean
  teach: () => void
  playing: number
  auto: (remaining: number) => void
}

export function PlayPanel({
  story,
  session,
  change,
  settings,
  choose,
  hasCustom,
  teach,
  playing,
  auto,
}: PlayProps) {
  const { model, text } = session
  const choices = useMemo(
    () => nextChoices(model, text, settings),
    [model, text, settings]
  )
  const { probabilities, top } = choices
  const { finished } = session
  const pause = () => auto(0)
  const first = useRef<HTMLButtonElement>(null)
  const focusFirst = useRef(false)
  const save = (value: string) => change(edit(session, value))
  function pick(id: number) {
    pause()
    if (settings.sound) chime(id === LM.END)
    change(append(session, id))
  }
  function newStart() {
    pause()
    change(
      nextStart(session, story === "custom" ? undefined : books[story].starts)
    )
  }
  useEffect(() => {
    if (!playing || finished) return
    const timer = window.setTimeout(() => {
      const id = LM.sample(probabilities)
      if (settings.sound) chime(id === LM.END)
      change(append(session, id))
      auto(id === LM.END ? 0 : playing - 1)
    }, 560)
    return () => window.clearTimeout(timer)
  }, [
    playing,
    finished,
    session,
    settings.sound,
    text,
    model,
    probabilities,
    change,
    auto,
  ])

  useEffect(() => {
    if (focusFirst.current) {
      first.current?.focus({ preventScroll: true })
      focusFirst.current = false
    }
  }, [text, finished])

  return (
    <section className="board" aria-label="Story playground">
      <div className="scene" data-theme={story}>
        <img
          src={landscapes[story]}
          className="landscape"
          alt=""
          fetchPriority="high"
        />
        <div className="scene-tools">
          <BookPicker {...{ story, hasCustom, choose, teach, pause }} />
          <Button variant="float" size="compact" onClick={newStart}>
            <Shuffle data-icon="inline-start" />
            New start
          </Button>
        </div>
        <Editor
          text={text}
          finished={finished}
          previous={session.undo.at(-1)?.text}
          onSave={save}
          pause={pause}
        />
      </div>
      <div className="game">
        <h1 className="question">
          <i aria-hidden />
          {finished ? "Your story is ready!" : "What comes next?"}
          <i aria-hidden />
        </h1>
        {finished ? (
          <div className="ending">
            <div className="celebrate" aria-hidden>
              <Sparkles />
              <Picture word="star" />
              <Sparkles />
            </div>
            <Button
              ref={first}
              variant="action"
              size="play"
              onClick={() => {
                focusFirst.current = true
                newStart()
              }}
            >
              <Shuffle data-icon="inline-start" />
              Start another story
            </Button>
            <Button
              variant="plain"
              size="compact"
              onClick={() => {
                focusFirst.current = true
                save(text.trimEnd() + "\n")
              }}
            >
              Keep writing
            </Button>
          </div>
        ) : (
          <div className="choices" data-total={top.length}>
            {top.map((id, index) => {
              const word = model.data.words[id]
              const label = tokenLabel(word)
              const chance = percent(probabilities[id])
              const width = {
                "--chance": probabilities[id] * 100 + "%",
              } as CSSProperties
              return (
                <Button
                  key={id}
                  variant="word"
                  size="natural"
                  ref={index === 0 ? first : null}
                  aria-description={
                    word === null ? "End this story" : "Add this to your story"
                  }
                  onClick={(e) => {
                    focusFirst.current = e.detail === 0
                    pick(id)
                  }}
                >
                  <Picture word={word} />
                  <span
                    className="token"
                    title={label}
                    data-length={
                      label.length > 10
                        ? "long"
                        : label.length > 7
                          ? "medium"
                          : "short"
                    }
                  >
                    {label}
                  </span>
                  <span aria-hidden className="meter">
                    <span style={width} />
                  </span>{" "}
                  <span className="chance">{chance}</span>
                </Button>
              )
            })}
          </div>
        )}
        <div className="game-tools">
          <Button
            variant="plain"
            size="compact"
            onClick={() => {
              pause()
              change(undo(session))
            }}
            disabled={!session.undo.length}
          >
            <Undo2 data-icon="inline-start" />
            Undo
          </Button>
          {!finished && (
            <div className="play-tools">
              <Button
                variant="action"
                size="play"
                onClick={() => pick(LM.sample(probabilities))}
              >
                <Dices data-icon="inline-start" />
                Surprise me
              </Button>
              <Button
                variant="soft"
                size="play"
                aria-pressed={!!playing}
                onClick={() => auto(playing ? 0 : 30)}
              >
                {playing ? (
                  <Pause data-icon="inline-start" />
                ) : (
                  <Play data-icon="inline-start" />
                )}
                {playing ? "Pause" : "Auto-write"}
              </Button>
            </div>
          )}
          {!finished && <Why {...{ session, choices, settings, pause }} />}
          {finished && (
            <Button
              variant="plain"
              size="compact"
              className="save-story"
              onClick={() =>
                download("my-story.txt", text, "text/plain;charset=utf-8")
              }
            >
              <Download data-icon="inline-start" /> Save story
            </Button>
          )}
        </div>
      </div>
    </section>
  )
}
