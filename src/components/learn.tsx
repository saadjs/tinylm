import { useState } from "react"
import {
  ArrowRight,
  CircleHelp,
  RotateCcw,
  Settings2,
  Volume2,
} from "lucide-react"
import { windows } from "@/lib/stories"
import {
  accurate,
  chime,
  defaultSettings,
  percent,
  type Model,
  type Settings,
} from "@/lib/play"
import { Button } from "./ui/button"
import { Field, FieldGroup, FieldLabel } from "./ui/field"
import { Slider } from "./ui/slider"
import { Switch } from "./ui/switch"
import { ToggleGroup, ToggleGroupItem } from "./ui/toggle-group"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "./ui/dialog"
import { Picture } from "./book-parts"

export function Help({
  pause,
  teach,
  replay,
}: {
  pause: () => void
  teach: () => void
  replay: () => void
}) {
  const [open, setOpen] = useState(false)
  const [keys, setKeys] = useState(2)
  const [stars, setStars] = useState(1)
  const total = keys + stars
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (v) pause()
        setOpen(v)
      }}
    >
      <DialogTrigger
        render={
          <Button
            variant="plain"
            size="compact"
            aria-label="How it works"
            className="help-trigger"
          />
        }
      >
        <CircleHelp data-icon="inline-start" />
        <span>How it works</span>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>How does TinyLM learn?</DialogTitle>
          <DialogDescription>
            It practices guessing the next piece of text, called a token. A
            token can be a word or even a full stop.
          </DialogDescription>
        </DialogHeader>
        <div className="mini-lesson">
          <h3>
            I found a <span>?</span>
          </h3>
          <p>Tap a card to add one example. Watch the chances change.</p>
          <div className="mini-choices">
            <Button
              variant="word"
              size="natural"
              onClick={() => setKeys(keys + 1)}
            >
              <Picture word="key" />
              <span>+ key</span>
              <b>{percent(keys / total)}</b>
            </Button>
            <Button
              variant="word"
              size="natural"
              onClick={() => setStars(stars + 1)}
            >
              <Picture word="star" />
              <span>+ star</span>
              <b>{percent(stars / total)}</b>
            </Button>
          </div>
          <span aria-live="polite">
            “key” came next {keys} out of {total} times.
          </span>
          <Button
            variant="plain"
            size="round"
            aria-label="Reset examples"
            onClick={() => {
              setKeys(2)
              setStars(1)
            }}
          >
            <RotateCcw />
          </Button>
        </div>
        <p>
          That’s counting. In Play, a tiny neural network also learns patterns
          so it can guess after phrases it’s never seen.
        </p>
        <Button
          variant="plain"
          size="compact"
          onClick={() => {
            setOpen(false)
            replay()
          }}
        >
          <RotateCcw data-icon="inline-start" />
          Replay tour
        </Button>
        <DialogFooter>
          <DialogClose render={<Button variant="soft" size="play" />}>
            Got it
          </DialogClose>
          <Button
            variant="action"
            size="play"
            onClick={() => {
              setOpen(false)
              teach()
            }}
          >
            Teach TinyLM
            <ArrowRight data-icon="inline-end" />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function Memory({
  value,
  change,
  limit = 32,
  disabled = false,
}: {
  value: number
  change: (v: number) => void
  limit?: number
  disabled?: boolean
}) {
  return (
    <Field>
      <div className="line">
        <strong>Memory</strong>
        <span>{value} tokens</span>
      </div>
      <ToggleGroup
        className="segments"
        aria-label="Memory in tokens"
        deselectable={false}
        value={[String(value)]}
        onValueChange={(v) => {
          if (v.length) change(Number(v[0]))
        }}
        disabled={disabled}
      >
        {windows.map((size) => (
          <ToggleGroupItem
            key={size}
            value={String(size)}
            disabled={size > limit}
          >
            {size}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <p>How many recent words or symbols it can look back at.</p>
    </Field>
  )
}

interface SettingsProps {
  model: Model
  custom: boolean
  settings: Settings
  apply: (preferences: Settings, length: number) => void
  teach: () => void
  pause: () => void
}
export function SettingsPanel({
  model,
  custom,
  settings,
  apply,
  teach,
  pause,
}: SettingsProps) {
  const [open, setOpen] = useState(false)
  const [draft, update] = useState(settings)
  const [length, memory] = useState(model.contextLength)
  const limit = accurate(model) ? model.trainedLength : 32
  const changeable = !custom || accurate(model)
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (v) {
          pause()
          update(settings)
          memory(model.contextLength)
        }
        setOpen(v)
      }}
    >
      <DialogTrigger
        render={<Button variant="plain" size="round" aria-label="Settings" />}
      >
        <Settings2 />
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Play settings</DialogTitle>
          <DialogDescription>Change how TinyLM guesses.</DialogDescription>
        </DialogHeader>
        <FieldGroup>
          {changeable ? (
            <Memory value={length} change={memory} limit={limit} />
          ) : (
            <div className="line">
              <strong>Memory · {length} tokens</strong>
              <Button
                variant="soft"
                size="compact"
                onClick={() => {
                  setOpen(false)
                  teach()
                }}
              >
                Change in Teach
                <ArrowRight data-icon="inline-end" />
              </Button>
            </div>
          )}
          {accurate(model) && length !== model.trainedLength && (
            <p>
              Using a shorter view of the same {model.trainedLength}-token
              model.
            </p>
          )}
          <Field>
            <div className="line">
              <strong>Creativity</strong>
              <span>{draft.temperature.toFixed(1)}×</span>
            </div>
            <Slider
              className="temperature"
              aria-label="Creativity"
              min={0.3}
              max={2}
              step={0.1}
              value={[draft.temperature]}
              onValueChange={(v) =>
                update({ ...draft, temperature: Array.isArray(v) ? v[0] : v })
              }
            />
            <div className="line">
              <span>Familiar</span>
              <span>Surprising</span>
            </div>
          </Field>
          <Field orientation="horizontal">
            <FieldLabel htmlFor="phrases">Match familiar phrases</FieldLabel>
            <Switch
              id="phrases"
              checked={draft.usePhrases}
              onCheckedChange={(usePhrases) => update({ ...draft, usePhrases })}
            />
          </Field>
          <Field orientation="horizontal">
            <FieldLabel htmlFor="sound">
              <Volume2 aria-hidden />
              Sound effects
            </FieldLabel>
            <Switch
              id="sound"
              checked={draft.sound}
              onCheckedChange={(sound) => {
                if (sound) chime()
                update({ ...draft, sound })
              }}
            />
          </Field>
        </FieldGroup>
        <DialogFooter className="editing-tools">
          <Button
            variant="plain"
            size="compact"
            onClick={() => {
              update(defaultSettings)
              memory(
                custom ? (accurate(model) ? limit : model.contextLength) : 3
              )
            }}
          >
            Reset
          </Button>
          <Button
            variant="action"
            size="play"
            onClick={() => {
              apply(draft, length)
              setOpen(false)
            }}
          >
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
