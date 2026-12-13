import { Disclosure } from "./disclosure"
import { useEffect, useMemo, useRef, useState } from "react"
import {
  ArrowRight,
  BookOpen,
  Check,
  Download,
  GraduationCap,
  LockKeyhole,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Square,
} from "lucide-react"
import LM from "@/engine/model.js"
import { trainInBrowser } from "@/engine/browser-trainer"
import Accuracy, { type Accurate } from "@/engine/accuracy.js"
import { accurate, number, type Model } from "@/lib/play"
import { books, demoLesson, type Story } from "@/lib/stories"
import {
  blank,
  download,
  examples,
  fileText,
  findLesson,
  message,
  practice,
  runSlice,
  type Lesson,
  type Source,
} from "@/lib/lessons"
import { Button } from "./ui/button"
import { Textarea } from "./ui/textarea"
import { Field, FieldGroup, FieldLabel } from "./ui/field"
import { ToggleGroup, ToggleGroupItem } from "./ui/toggle-group"
import { Import, Notice, LearningCurve, Status } from "./workshop"
import { Memory } from "./learn"
import { Picture } from "./book-parts"

type Mode = "quick" | "accurate"
interface Job {
  progress: number
  stage: string
  losses: number[]
  paused: boolean
}
interface TeachProps {
  current?: Model
  options: boolean
  setOptions: (open: boolean) => void
  complete: (model: Model) => void
  active: boolean
  drop: boolean
  show: () => void
  setTraining: (busy: boolean) => void
  story: Story
}

export function TeachPanel({
  complete,
  active,
  drop,
  show,
  setTraining,
  story,
  current,
  options,
  setOptions,
}: TeachProps) {
  const [trainer] = useState(
    () =>
      typeof document !== "undefined" &&
      document.documentElement.hasAttribute("data-trainer")
  )
  const [mode, setMode] = useState<Mode>(trainer ? "accurate" : "quick")
  const [lengths, setLengths] = useState({ quick: 3, accurate: 32 })
  const length = lengths[mode]
  const [source, setSource] = useState<Source>(blank)
  const [cache, setCache] = useState<Lesson[]>([])
  const [error, problem] = useState("")
  const [reading, setReading] = useState(false)
  const [job, setJob] = useState<Job>()
  const run = useRef<{
    controller: AbortController
    frame?: number
    resume?: () => void
  } | null>(null)
  const destination = useRef({ active, complete })
  useEffect(() => {
    destination.current = { active, complete }
  }, [active, complete])
  useEffect(
    () => () => {
      run.current?.controller.abort()
      if (run.current?.frame) cancelAnimationFrame(run.current.frame)
    },
    []
  )
  const entry = findLesson(cache, mode, length)
  const model = entry?.model
  const busy = reading || !!job
  const example = source.text === demoLesson
  const match = model && accurate(model) && model.limited
  const ready = !!model && !job
  const lines = useMemo(
    () => source.text.match(/^\s*\S/gm)?.length ?? 0,
    [source.text]
  )
  const origin = story === "custom" ? "forest" : story
  const workingData = cache[0]?.model.data

  useEffect(() => {
    if (current && accurate(current) && current.data === workingData) {
      setLengths((previous) => ({
        ...previous,
        accurate: current.contextLength,
      }))
    }
  }, [current, workingData])

  function change(next: Source) {
    setSource(next)
    setCache([])
    problem("")
  }
  function swap(value: Mode) {
    setMode(value)
    problem("")
  }
  function save(lesson: Lesson, other: Lesson[]) {
    const updated = lesson.model
    setCache([
      lesson,
      ...other.filter(
        (item) =>
          item.model.contextLength !== updated.contextLength ||
          accurate(item.model) !== accurate(updated)
      ),
    ])
    if (destination.current.active) destination.current.complete(updated)
  }
  function stop() {
    run.current?.controller.abort()
    if (run.current?.frame) cancelAnimationFrame(run.current.frame)
    run.current = null
    setJob(undefined)
    setTraining(false)
  }
  async function read(files: File[]) {
    if (busy) return
    problem("")
    setReading(true)
    try {
      const weights = files.filter((f) => /\.tinylm$/i.test(f.name))
      const texts = files.filter((f) => !weights.includes(f))
      if (weights.length > 1 || texts.length > 1)
        throw new Error(
          "Choose one text file and, if you have it, its matching .tinylm file."
        )
      const next = texts.length ? await fileText(texts[0]) : source
      let loaded: Accurate | undefined
      if (weights.length) {
        if (!next.text.trim())
          throw new Error(
            "Choose the original training text together with the .tinylm file."
          )
        const data =
          !texts.length && cache.length
            ? cache[0].model.data
            : LM.prepare(examples(next))
        loaded = await Accuracy.load(data, await weights[0].arrayBuffer())
      }
      if (texts.length) change(next)
      if (loaded) {
        setLengths({ ...lengths, accurate: loaded.contextLength })
        swap("accurate")
        save(
          { model: loaded, losses: loaded.losses },
          texts.length ? [] : cache
        )
      }
    } catch (err) {
      problem(message(err))
    } finally {
      setReading(false)
    }
  }
  async function teach(more = false) {
    if (busy) return
    problem("")
    const controller = new AbortController()
    const { signal } = controller
    run.current = { controller }
    setTraining(true)
    const losses = more && entry ? [...entry.losses] : []
    setJob({ progress: 0, stage: "Reading your words…", losses, paused: false })
    function finish(lesson: Lesson) {
      if (signal.aborted) return
      stop()
      save(lesson, cache)
    }
    try {
      const data = cache[0]?.model.data ?? LM.prepare(examples(source))
      if (mode === "accurate") {
        const train = trainer ? Accuracy.train : trainInBrowser
        const result = await train(
          data,
          length,
          (event) => {
            if (signal.aborted) return
            if (event.loss !== null) losses.push(event.loss)
            const stage =
              event.progress === 1
                ? "Opening your model…"
                : `Network ${event.network} of ${event.networks} · Round ${Math.min(event.pass + 1, event.passes)} of ${event.passes}`
            setJob({
              progress: event.progress,
              stage,
              losses: [...losses],
              paused: false,
            })
          },
          signal
        )
        finish({ model: result, losses: result.losses })
        return
      }
      const quick =
        more && model && !accurate(model)
          ? model.fork()
          : new LM.Model(data, { contextLength: length })
      const steps = practice(quick)
      const tick = () => {
        if (!run.current || signal.aborted) return
        let stage = "Practicing…",
          progress = 0
        const done = runSlice(steps, (step) => {
          stage = step.stage
          progress = step.progress
          if (step.loss !== null) losses.push(step.loss)
        })
        if (done) {
          finish({ model: quick, losses })
          return
        }
        setJob({ progress, stage, paused: false, losses: [...losses] })
        run.current.frame = requestAnimationFrame(tick)
      }
      run.current.resume = tick
      run.current.frame = requestAnimationFrame(tick)
    } catch (err) {
      if (signal.aborted) return
      stop()
      problem(
        trainer && err instanceof TypeError && mode === "accurate"
          ? "Couldn’t reach the local trainer. Reopen Run TinyLM.command."
          : message(err)
      )
    }
  }
  function toggle() {
    if (!job || !run.current?.resume) return
    if (job.paused)
      run.current.frame = requestAnimationFrame(run.current.resume)
    else if (run.current.frame) cancelAnimationFrame(run.current.frame)
    setJob({ ...job, paused: !job.paused })
  }
  function saveText() {
    download(
      "my-examples.jsonl",
      examples(source)
        .map((text) => JSON.stringify({ text }))
        .join("\n"),
      "application/x-ndjson"
    )
  }
  return (
    <section className="workshop" aria-labelledby="teach-title">
      <div className="workshop-title">
        <Picture word="apple" />
        <div>
          <h1 id="teach-title">Teach TinyLM</h1>
          <p>Give it a few examples. Put each one on a new line.</p>
        </div>
      </div>
      <FieldGroup>
        <Field data-invalid={!!error}>
          <div className="line">
            <FieldLabel htmlFor="examples">Your examples</FieldLabel>
            <div className="tools">
              {(!source.text || example) && (
                <Button
                  variant="plain"
                  size="compact"
                  onClick={() =>
                    change({ text: example ? "" : demoLesson, format: "auto" })
                  }
                  disabled={busy}
                >
                  <BookOpen data-icon="inline-start" />
                  {example ? "Clear example" : "Try an example"}
                </Button>
              )}
              <Import
                training
                drop={drop}
                disabled={busy}
                accept={(files) => {
                  if (!active) show()
                  void read(files)
                }}
                reject={(issue) => {
                  if (!active) show()
                  problem(issue)
                }}
              />
            </div>
          </div>
          <Textarea
            id="examples"
            data-agent-secret
            value={source.text}
            aria-invalid={!!error}
            onValueChange={(text) => change({ text, format: source.format })}
            onPaste={(e) => {
              const { selectionStart, selectionEnd, value } = e.currentTarget
              if (
                !(example && selectionStart === selectionEnd) &&
                !(selectionStart === 0 && selectionEnd === value.length)
              )
                return
              const text = e.clipboardData.getData("text/plain")
              if (text) {
                e.preventDefault()
                change({ text, format: "auto" })
              }
            }}
            disabled={busy}
            placeholder={"I like apples.\nI like bananas.\nI like apples."}
            spellCheck={false}
          />
          <div className="line meta">
            <span>
              <LockKeyhole aria-hidden />
              Stays on this device
            </span>
            <span>
              {reading
                ? "Opening file…"
                : lines
                  ? number(lines) + (lines === 1 ? " example" : " examples")
                  : "Text, JSONL or .tinylm"}
            </span>
          </div>
        </Field>
        <Notice error={error} />
        {job && (
          <div className="training">
            <Status
              progress={job.progress}
              stage={job.paused ? "Paused" : job.stage}
            />
            <div className="tools">
              {mode === "quick" && (
                <Button variant="soft" size="compact" onClick={toggle}>
                  {job.paused ? (
                    <Play data-icon="inline-start" />
                  ) : (
                    <Pause data-icon="inline-start" />
                  )}
                  {job.paused ? "Resume" : "Pause"}
                </Button>
              )}
              <Button variant="plain" size="compact" onClick={stop}>
                <Square data-icon="inline-start" />
                Stop
              </Button>
            </div>
          </div>
        )}
        <Disclosure
          title="Training options"
          lined
          open={options}
          onOpenChange={setOptions}
        >
          <FieldGroup>
            <Field>
              <strong>Learning mode</strong>
              <ToggleGroup
                aria-label="Learning mode"
                className="segments"
                value={[mode]}
                disabled={busy}
                deselectable={false}
                onValueChange={(v) => {
                  if (v[0] === "quick" || v[0] === "accurate") swap(v[0])
                }}
              >
                <ToggleGroupItem value="quick">Quick</ToggleGroupItem>
                <ToggleGroupItem value="accurate" disabled={busy}>
                  Accurate
                </ToggleGroupItem>
              </ToggleGroup>
              <p>
                {mode === "quick"
                  ? "Quick learns in this tab."
                  : trainer
                    ? "Accurate practices longer with the local trainer."
                    : "Accurate learns longer patterns in this browser. Larger texts take more time."}
              </p>
            </Field>
            <Memory
              value={length}
              change={(v) => {
                setLengths({ ...lengths, [mode]: v })
                problem("")
              }}
              disabled={busy}
            />
            {!source.text && (
              <Button
                variant="soft"
                size="compact"
                disabled={busy}
                onClick={() =>
                  change({ text: books[origin].lessons, format: "text" })
                }
              >
                <BookOpen data-icon="inline-start" />
                Use {books[origin].title} examples
              </Button>
            )}
            {ready && (
              <div className="tools">
                {mode === "quick" && (
                  <Button
                    variant="soft"
                    size="compact"
                    disabled={busy}
                    onClick={() => teach(true)}
                  >
                    <Sparkles data-icon="inline-start" />
                    Train more
                  </Button>
                )}
                <Button
                  variant="plain"
                  size="compact"
                  disabled={busy}
                  onClick={() => teach()}
                >
                  <RotateCcw data-icon="inline-start" />
                  Train from scratch
                </Button>
              </div>
            )}
          </FieldGroup>
        </Disclosure>
        {ready && (
          <div className="learned">
            <div className="line">
              <strong>
                <Check aria-hidden />
                Ready to play
              </strong>
              <span>
                {accurate(model) ? "Accurate" : "Quick"} · {length} tokens
              </span>
            </div>
            {match && (
              <p>
                Using a shorter view of the {model.trainedLength}-token model.
              </p>
            )}
            {accurate(model) && (
              <div className="tools">
                <Button
                  variant="soft"
                  size="compact"
                  onClick={() =>
                    download(
                      "my-model.tinylm",
                      model.file,
                      "application/octet-stream"
                    )
                  }
                >
                  <Download data-icon="inline-start" />
                  Save model
                </Button>
                <Button variant="plain" size="compact" onClick={saveText}>
                  <Download data-icon="inline-start" />
                  Save examples
                </Button>
                <p>Import both files together to play again later.</p>
              </div>
            )}
          </div>
        )}
        {(model || job) && (
          <Disclosure title="See the learning curve" lined>
            <LearningCurve losses={job?.losses ?? entry?.losses ?? []} />
            {ready && (
              <dl className="stats">
                <dt>Distinct tokens</dt>
                <dd>{number(model.data.words.length - 1)}</dd>
                <dt>Practice steps</dt>
                <dd>{number(model.steps)}</dd>
                <dt>Learned numbers</dt>
                <dd>{number(model.parameters)}</dd>
              </dl>
            )}
          </Disclosure>
        )}
        {!job && (
          <div className="line actions">
            {!ready && (
              <span>
                {mode === "quick" ? "Quick" : "Accurate"} · {length}-token
                memory
              </span>
            )}
            <Button
              variant="action"
              size="play"
              className="teach-action"
              disabled={reading || !source.text.trim()}
              onClick={() => (model ? complete(model) : teach())}
            >
              {model ? (
                <ArrowRight data-icon="inline-start" />
              ) : (
                <GraduationCap data-icon="inline-start" />
              )}
              {model ? "Play with my words" : "Teach & play"}
            </Button>
          </div>
        )}
      </FieldGroup>
    </section>
  )
}
