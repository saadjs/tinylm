import { useState } from "react"
import { ArrowRight, Check, RotateCcw } from "lucide-react"
import { defaultSettings, nextChoices, percent, type Model } from "@/lib/play"
import { books } from "@/lib/stories"
import { landscapes, Picture } from "./book-parts"
import { Button } from "./ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog"

const steps = [
  {
    tab: "Play",
    title: "What comes next?",
    text: "TinyLM learned from short stories. Here are two of its guesses. Pick a word to see what it predicts next.",
  },
  {
    tab: "Teach",
    title: "Teach it a pattern",
    text: "Write one example per line in Teach, then choose Teach & play. What might come after “I like” if it sees these lines?",
  },
  {
    tab: "Test",
    title: "Did it guess right?",
    text: "Give TinyLM a new sentence and choose Run test. It guesses each word, punctuation mark and line ending before seeing it.",
  },
]

export function Tour({ forest, close }: { forest: Model; close: () => void }) {
  const [step, setStep] = useState(0)
  const [picked, pick] = useState("")
  const [apples, setApples] = useState(2)
  const start = books.forest.starts[0]
  const prompt = picked ? start + " " + picked : start
  const { top, probabilities } = nextChoices(forest, prompt, defaultSettings)
  const current = steps[step]
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogContent
        className="tour"
        initialFocus="content"
        finalFocus='[role="tab"][aria-selected="true"]'
      >
        <div className="tour-scene" aria-hidden="true">
          <img src={landscapes.forest} alt="" />
          <span>
            {step === 0
              ? prompt + " …"
              : step === 1
                ? "I like …"
                : "I like green apples."}
          </span>
        </div>
        <DialogHeader aria-live="polite" aria-atomic="true">
          <div className="tour-step">
            {step + 1} of 3 · {current.tab}
          </div>
          <DialogTitle>{current.title}</DialogTitle>
          <DialogDescription>
            {step === 0 && <span className="sr-only">{prompt} … </span>}
            {step === 0 && picked
              ? "Every word you add changes the clues TinyLM uses. The percentage is its estimate of how likely a word is to come next."
              : current.text}
          </DialogDescription>
        </DialogHeader>
        {step === 0 && (
          <div className="tour-demo" aria-live="polite">
            {!picked ? (
              <div className="mini-choices">
                {top.slice(0, 2).map((id) => {
                  const word = forest.data.words[id]!
                  return (
                    <Button
                      key={id}
                      variant="word"
                      size="natural"
                      onClick={() => pick(word)}
                    >
                      <Picture word={word} />
                      <span>{word}</span>
                      <b>{percent(probabilities[id])}</b>
                    </Button>
                  )
                })}
              </div>
            ) : (
              <>
                <strong>
                  You chose “{picked}”. Now its top guess is “
                  {forest.data.words[top[0]]}” ({percent(probabilities[top[0]])}
                  ).
                </strong>
                <Button variant="plain" size="compact" onClick={() => pick("")}>
                  <RotateCcw data-icon="inline-start" />
                  Try again
                </Button>
              </>
            )}
          </div>
        )}
        {step === 1 && (
          <div className="tour-demo">
            <div aria-live="polite">
              I like apples.
              <br />I like bananas.
              <br />
              {apples === 2 && (
                <>
                  I like apples.
                  <br />
                </>
              )}
              <strong>
                Apples appear in {apples} of {apples + 1} examples.
              </strong>
            </div>
            <Button
              variant="soft"
              size="compact"
              onClick={() => setApples(apples === 2 ? 1 : 2)}
            >
              {apples === 2
                ? "Remove one apple example"
                : "Add an apple example"}
            </Button>
          </div>
        )}
        {step === 2 && (
          <div className="tour-demo">
            <strong>Imagine TinyLM sees “I like …”</strong>
            <span>
              Its guess was <b>apples</b>. The next word was <b>green</b>.
            </span>
            <span>That’s one miss. Now it sees “I like green …”</span>
          </div>
        )}
        <div className="tour-actions">
          {step !== 2 && (
            <Button variant="plain" size="compact" onClick={close}>
              Skip tour
            </Button>
          )}
          {step > 0 && (
            <Button
              variant="plain"
              size="compact"
              onClick={() => setStep(step - 1)}
            >
              Back
            </Button>
          )}
          <Button
            variant="action"
            size="compact"
            onClick={() => (step === 2 ? close() : setStep(step + 1))}
          >
            {step === 2 ? (
              <>
                Start playing
                <Check data-icon="inline-end" />
              </>
            ) : (
              <>
                Next
                <ArrowRight data-icon="inline-end" />
              </>
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
