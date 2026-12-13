import { Disclosure } from "./disclosure"
import { useEffect, useRef, useState } from "react"
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ChartColumn,
  Check,
  Square,
  Target,
} from "lucide-react"
import Evaluate, { type Score, type Guess } from "@/engine/evaluate.js"
import {
  blank,
  examples,
  fileText,
  message,
  runSlice,
  type Source,
} from "@/lib/lessons"
import { books, titleFor, windows, type Story } from "@/lib/stories"
import { accurate, appendWord, number, percent, type Model } from "@/lib/play"
import { Button } from "./ui/button"
import { Field, FieldGroup, FieldLabel } from "./ui/field"
import { Textarea } from "./ui/textarea"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "./ui/table"
import { Picture } from "./book-parts"
import { Import, Notice, Status } from "./workshop"

type Row = { name: string; score: Score; guesses?: Guess[] }
type Activity = { stage: string; progress: number }
type Results = { model: Model; rows: Row[] }

function* test(
  model: Model,
  lines: string[],
  compare: boolean,
  add: (row: Row) => void
): Generator<Activity> {
  const extra = Number(accurate(model))
  const total = windows.length + extra
  if (compare) {
    for (const round of Evaluate.compareContexts(model.data, lines, windows)) {
      const { contextLength, stage, progress, result } = round
      if (result && progress === 1)
        add({ name: "Quick · " + contextLength, score: result })
      yield {
        stage: `${stage} Quick · ${contextLength} tokens`,
        progress:
          (windows.indexOf(contextLength) +
            (Number(stage === "Testing") + progress) / 2) /
          total,
      }
    }
    if (!extra) return
  }
  const guesses: Guess[] = []
  for (const score of Evaluate.score(
    model,
    lines,
    compare ? undefined : (guess) => guesses.push(guess)
  )) {
    if (score.tokens === score.total)
      add({
        name: (extra ? "Accurate" : "Quick") + " · " + model.contextLength,
        score,
        guesses,
      })
    yield {
      stage: `Guessed ${number(score.tokens)} of ${number(score.total)} tokens`,
      progress: compare
        ? (windows.length + score.tokens / score.total) / total
        : score.tokens / score.total,
    }
  }
}

function Replay({ guesses }: { guesses: Guess[] }) {
  const [index, select] = useState(() =>
    Math.max(
      0,
      guesses.findIndex((g) => g.predicted !== g.actual)
    )
  )
  const { context, predicted, actual, probability } = guesses[index]
  const correct = predicted === actual
  const phrase = context.reduce(appendWord, "")
  return (
    <div className="replay">
      <div className="line">
        <Button
          variant="soft"
          size="round"
          aria-label="Previous guess"
          onClick={() => select((index + guesses.length - 1) % guesses.length)}
        >
          <ArrowLeft />
        </Button>
        <span>
          Guess {index + 1} of {guesses.length}
        </span>
        <Button
          variant="soft"
          size="round"
          aria-label="Next guess"
          onClick={() => select((index + 1) % guesses.length)}
        >
          <ArrowRight />
        </Button>
      </div>
      <div
        aria-live="polite"
        aria-atomic="true"
        className="guess"
        data-agent-hidden
      >
        <h3>
          {phrase || "Start of the line"} <span>?</span>
        </h3>
        <div className="line">
          <span>TinyLM guessed</span>
          <b>
            {predicted ?? "Finish"} · {percent(probability)}
          </b>
        </div>
        <div className="line">
          <span>You wrote</span>
          <b>{actual ?? "Finish"}</b>
        </div>
        <strong data-correct={correct}>
          {correct ? (
            <>
              <Check aria-hidden />A match!
            </>
          ) : (
            "A different answer"
          )}
        </strong>
      </div>
    </div>
  )
}

function Report({ rows }: { rows: Row[] }) {
  const { score, guesses } = rows[0]
  const { tokens, hits, unknown, topFive, endHits, endings } = score
  const best = Math.max(...rows.map((row) => row.score.hits.combined))
  return (
    <section className="report" aria-live="polite">
      {rows.length === 1 ? (
        <>
          <div className="result-head">
            <b>{percent(hits.combined / tokens, 1)}</b>
            <span>
              {number(hits.combined)} of {number(tokens)} guesses right
            </span>
          </div>
          <p>
            The answer was in the top five {percent(topFive / tokens, 1)} of the
            time.
          </p>
          {guesses && (
            <Disclosure
              title={
                guesses.at(-1)?.actual === null
                  ? "Replay the first line"
                  : "Replay the first 32 guesses"
              }
            >
              <Replay guesses={guesses} />
            </Disclosure>
          )}
          <Disclosure title="Look closer">
            <dl className="stats">
              <dt>Phrase counts only</dt>
              <dd>{percent(hits.counts / tokens, 1)}</dd>
              <dt>Neural network only</dt>
              <dd>{percent(hits.neural / tokens, 1)}</dd>
              <dt>Both together</dt>
              <dd>{percent(hits.combined / tokens, 1)}</dd>
              <dt>Without line endings</dt>
              <dd>
                {percent(
                  (hits.combined - endHits.combined) / (tokens - endings),
                  1
                )}
              </dd>
              <dt>Tokens it never saw</dt>
              <dd>{number(unknown)}</dd>
            </dl>
            <p>
              Scored {number(tokens)} tokens including {number(endings)} line{" "}
              {endings === 1 ? "ending" : "endings"}. Unseen tokens count as
              misses.
            </p>
          </Disclosure>
        </>
      ) : (
        <>
          <h2>Which memory worked best?</h2>
          <Table aria-label="Accuracy by memory">
            <TableHeader>
              <TableRow>
                <TableHead>Model · tokens</TableHead>
                <TableHead>First guess</TableHead>
                <TableHead>Top five</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(({ name, score: item }) => (
                <TableRow key={name} data-best={item.hits.combined === best}>
                  <TableCell>{name}</TableCell>
                  <TableCell>
                    {percent(item.hits.combined / tokens, 1)}
                  </TableCell>
                  <TableCell>{percent(item.topFive / tokens, 1)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <p>
            Each Quick model practiced on the same examples.{" "}
            {rows.length > windows.length &&
              "Accurate uses your existing weights."}{" "}
            A longer memory won’t always win.
          </p>
        </>
      )}
    </section>
  )
}

export function TestPanel({
  story,
  model,
  active,
}: {
  story: Story
  model: Model
  active: boolean
}) {
  const [drafts, setDrafts] = useState<Partial<Record<Story, Source>>>({})
  const source = drafts[story] ?? blank
  const [error, problem] = useState("")
  const [reading, setReading] = useState(false)
  const [job, setJob] = useState<Activity>()
  const [report, setReport] = useState<Results>()
  const frame = useRef(0)
  const readNumber = useRef(0)
  const reportBlock = useRef<HTMLDivElement>(null)
  const busy = reading || !!job
  const sample = story === "custom" ? undefined : books[story].quiz
  function stop() {
    cancelAnimationFrame(frame.current)
    setJob(undefined)
  }
  useEffect(() => {
    setReport(undefined)
    setJob(undefined)
    problem("")
    setReading(false)
    return () => {
      cancelAnimationFrame(frame.current)
      readNumber.current++
    }
  }, [model])
  function change(next: Source) {
    setDrafts((prev) => ({ ...prev, [story]: next }))
    problem("")
    setReport(undefined)
  }
  async function read(files: File[]) {
    const request = ++readNumber.current
    setReading(true)
    try {
      const next = await fileText(files[0])
      if (request === readNumber.current) change(next)
    } catch (err) {
      if (request === readNumber.current) problem(message(err))
    } finally {
      if (request === readNumber.current) setReading(false)
    }
  }
  function run(compare: boolean) {
    setReport(undefined)
    problem("")
    let lines: string[]
    try {
      lines = examples(source)
    } catch (err) {
      problem(message(err))
      return
    }
    const rows: Row[] = []
    const task = test(model, lines, compare, (row) => rows.push(row))
    setJob({ stage: "Getting ready…", progress: 0 })
    function tick() {
      try {
        let event: Activity | undefined
        const done = runSlice(task, (value) => {
          event = value
        })
        if (done) {
          setReport({ model, rows })
          setJob(undefined)
          frame.current = requestAnimationFrame(() =>
            reportBlock.current?.scrollIntoView({ block: "nearest" })
          )
        } else {
          setJob(event)
          frame.current = requestAnimationFrame(tick)
        }
      } catch (err) {
        stop()
        problem(message(err))
      }
    }
    frame.current = requestAnimationFrame(tick)
  }
  return (
    <section className="workshop" aria-labelledby="test-title">
      <div className="workshop-title">
        <Picture word="star" />
        <div>
          <h1 id="test-title">Test TinyLM</h1>
          <p>Give it a new sentence. How many pieces can it guess?</p>
        </div>
      </div>
      <FieldGroup>
        <Field data-invalid={!!error}>
          <div className="line">
            <FieldLabel htmlFor="quiz">Test text</FieldLabel>
            <div className="tools">
              {sample && (!source.text || source.text === sample) && (
                <Button
                  variant="plain"
                  size="compact"
                  disabled={busy}
                  onClick={() =>
                    change({ text: source.text ? "" : sample, format: "auto" })
                  }
                >
                  <BookOpen data-icon="inline-start" />
                  {source.text ? "Clear example" : "Try an example"}
                </Button>
              )}
              <Import
                drop={active}
                disabled={busy}
                accept={read}
                reject={problem}
              />
            </div>
          </div>
          <Textarea
            id="quiz"
            data-agent-secret
            disabled={busy}
            aria-invalid={!!error}
            value={source.text}
            placeholder={
              sample?.split("\n")[0] ??
              "Write something it hasn’t practiced yet…"
            }
            onValueChange={(text) => change({ text, format: source.format })}
            onPaste={(e) => {
              const { selectionStart, selectionEnd, value } = e.currentTarget
              if (
                !(source.text === sample && selectionStart === selectionEnd) &&
                !(selectionStart === 0 && selectionEnd === value.length)
              )
                return
              const text = e.clipboardData.getData("text/plain")
              if (text) {
                e.preventDefault()
                change({ text, format: "auto" })
              }
            }}
            spellCheck={false}
          />
          <div className="line meta">
            <span>{titleFor(story)}</span>
            <span>
              {accurate(model) ? "Accurate" : "Quick"} · {model.contextLength}
              -token memory
            </span>
          </div>
        </Field>
        <Notice error={error} />
        {job ? (
          <div className="training">
            <Status {...job} />
            <Button variant="soft" size="compact" onClick={stop}>
              <Square data-icon="inline-start" />
              Stop
            </Button>
          </div>
        ) : (
          <div className="line actions">
            <Button
              variant="soft"
              size="play"
              disabled={busy || !source.text.trim()}
              onClick={() => run(true)}
            >
              <ChartColumn data-icon="inline-start" />
              Compare memory
            </Button>
            <Button
              variant="action"
              size="play"
              disabled={busy || !source.text.trim()}
              onClick={() => run(false)}
            >
              <Target data-icon="inline-start" />
              Run test
            </Button>
          </div>
        )}
        {report?.model === model && (
          <div ref={reportBlock}>
            <Report rows={report.rows} />
          </div>
        )}
        <Disclosure title="How scoring works" lined>
          <p>
            For every word, symbol and line ending, TinyLM sees only the real
            text that came before it. Its first guess scores a point if it
            matches. The test uses the network and phrase matching together,
            even if you turned matching off in Play.
          </p>
          <p>
            Compare memory trains four fresh Quick models. Your story and
            trained model stay the same.
          </p>
        </Disclosure>
      </FieldGroup>
    </section>
  )
}
