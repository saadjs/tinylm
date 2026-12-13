import { useState, useSyncExternalStore } from "react"
import type { CSSProperties } from "react"
import {
  ArrowRight,
  Check,
  ChevronDown,
  Copy,
  Feather,
  Flag,
  PencilLine,
  Rocket,
  Shell,
  Trees,
} from "lucide-react"
import { cn } from "cn"
import forest from "@/assets/forest.webp"
import space from "@/assets/space.webp"
import ocean from "@/assets/ocean.webp"
import { themes, titleFor, type Story } from "@/lib/stories"
import { Button } from "./ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "./ui/dialog"
import { Field, FieldLabel } from "./ui/field"
import { Textarea } from "./ui/textarea"

export const landscapes = { forest, ocean, space, custom: forest }
const emblems = { forest: Trees, ocean: Shell, space: Rocket, custom: Feather }
const stickers = [
  "key",
  "mushroom",
  "map",
  "flower",
  "star",
  "butterfly",
  "apple",
  "acorn",
  "rocket",
  "planet",
  "moon",
  "comet",
  "shell",
  "fish",
  "crab",
  "chest",
  "banana",
  "grape",
  "cookie",
  "cake",
  "cat",
  "dog",
  "bird",
  "rabbit",
  "book",
  "ball",
  "sun",
  "rainbow",
  "tree",
  "leaf",
  "door",
  "cloud",
]
const alternatives = new Map([
  ["puppy", "dog"],
  ["kitten", "cat"],
  ["bunny", "rabbit"],
  ["leaves", "leaf"],
  ["butterflies", "butterfly"],
])

export function Picture({ word }: { word: string | null }) {
  if (word === null)
    return (
      <span aria-hidden className="letter">
        <Flag />
      </span>
    )
  const id = stickers.indexOf(alternatives.get(word) ?? word.replace(/s$/, ""))
  if (id < 0)
    return (
      <span aria-hidden className="letter">
        {Array.from(word)[0]?.toUpperCase()}
      </span>
    )
  const extra = id >= 16
  const column = (extra ? [1.7, 34, 65.4, 97.5] : [0, 100 / 3, 200 / 3, 100])[
    id % 4
  ]
  const row = (extra ? [2.5, 34, 65, 97.4] : [2.5, 34, 67, 99.5])[
    Math.floor((id % 16) / 4)
  ]
  const style = {
    "--column": column + "%",
    "--row": row + "%",
  } as CSSProperties
  return (
    <span
      aria-hidden
      className={cn("picture", extra && "everyday")}
      style={style}
    />
  )
}

interface LibraryProps {
  story: Story
  hasCustom: boolean
  choose: (next: Story) => void
  teach: () => void
  pause: () => void
}

export function BookPicker({
  story,
  hasCustom,
  choose,
  teach,
  pause,
}: LibraryProps) {
  const [open, setOpen] = useState(false)
  const Emblem = emblems[story]
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        setOpen(v)
        if (v) pause()
      }}
    >
      <DialogTrigger render={<Button variant="float" size="compact" />}>
        <Emblem data-icon="inline-start" className="emblem" />
        {titleFor(story)}
        <ChevronDown data-icon="inline-end" />
      </DialogTrigger>
      <DialogContent className="bookshelf">
        <DialogHeader>
          <DialogTitle>Pick a story</DialogTitle>
          <DialogDescription>
            Each world has its own words to play with.
          </DialogDescription>
        </DialogHeader>
        <div className="books">
          {themes.map((theme) => (
            <Button
              key={theme}
              size="natural"
              variant="chapter"
              aria-pressed={story === theme}
              onClick={() => {
                choose(theme)
                setOpen(false)
              }}
            >
              <img src={landscapes[theme]} alt="" />
              <span>{titleFor(theme)}</span>
              {story === theme && <Check data-icon="inline-end" />}
            </Button>
          ))}
          {hasCustom && (
            <Button
              variant="chapter"
              size="natural"
              aria-pressed={story === "custom"}
              onClick={() => {
                choose("custom")
                setOpen(false)
              }}
            >
              <Feather data-icon="inline-start" /> My words{" "}
              {story === "custom" && <Check data-icon="inline-end" />}
            </Button>
          )}
        </div>
        <Button
          variant="soft"
          size="play"
          onClick={() => {
            setOpen(false)
            teach()
          }}
        >
          Teach your own words
          <ArrowRight data-icon="inline-end" />
        </Button>
      </DialogContent>
    </Dialog>
  )
}

function watchSize(refresh: () => void) {
  window.addEventListener("resize", refresh)
  return () => window.removeEventListener("resize", refresh)
}
function excerptLength() {
  if (window.innerWidth <= 680)
    return Math.min(68, Math.floor(window.innerWidth / 8))
  return window.innerWidth < 940 ? 96 : 144
}

function storyExcerpt(text: string, limit: number) {
  const recent = text.trim().replace(/\s+/g, " ")
  if (recent.length <= limit) return recent
  const tail = recent.slice(-limit)
  const gap = tail.indexOf(" ")
  const start = gap !== -1 && gap < limit / 2 ? gap + 1 : 0
  return "… " + tail.slice(start).replace(/^[\uDC00-\uDFFF]/, "")
}

interface EditorProps {
  text: string
  finished: boolean
  previous?: string
  onSave: (text: string) => void
  pause: () => void
}
export function Editor({
  text,
  finished,
  previous,
  onSave,
  pause,
}: EditorProps) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState("")
  const [copy, setCopy] = useState("")
  const limit = useSyncExternalStore(watchSize, excerptLength, () => 144)
  const visible = storyExcerpt(text, limit)
  const added =
    previous && text.startsWith(previous)
      ? text.slice(previous.length).trim()
      : ""
  async function copyText() {
    try {
      await navigator.clipboard.writeText(draft)
      setCopy("Copied!")
    } catch {
      const field = document.getElementById(
        "story-draft"
      ) as HTMLTextAreaElement
      field.select()
      setCopy("Text selected. Use Copy on your device.")
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          pause()
          setDraft(text)
          setCopy("")
        }
        setOpen(next)
      }}
    >
      <div className="story-prompt">
        <div
          aria-live="polite"
          aria-atomic="true"
          className={cn(
            "story-text",
            visible.length > 31 && "medium",
            visible.length > 40 && "long",
            visible.length > 110 && "extra-long"
          )}
        >
          {visible && (
            <bdi>
              {added && visible.endsWith(added) && !/\s/.test(added) ? (
                <>
                  {visible.slice(0, -added.length)}
                  <span key={text.length} className="added">
                    {added}
                  </span>
                </>
              ) : (
                visible
              )}
            </bdi>
          )}
          {!finished && (
            <span key={text.length} className="missing" aria-hidden>
              ?
            </span>
          )}
        </div>
        <DialogTrigger render={<Button variant="prompt" size="natural" />}>
          <PencilLine data-icon="inline-start" />
          {visible.startsWith("… ")
            ? "Read & edit"
            : text
              ? "Edit story"
              : "Start typing"}
        </DialogTrigger>
      </div>
      <DialogContent initialFocus="#story-draft">
        <DialogHeader>
          <DialogTitle>Edit your story</DialogTitle>
          <DialogDescription>
            Try a different start and see what changes.
          </DialogDescription>
        </DialogHeader>
        <Field>
          <FieldLabel htmlFor="story-draft" className="sr-only">
            Your story
          </FieldLabel>
          <Textarea
            id="story-draft"
            data-agent-secret
            value={draft}
            onValueChange={(value) => {
              setDraft(value)
              setCopy("")
            }}
            placeholder="Once upon a time…"
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                onSave(draft)
                setOpen(false)
              }
            }}
          />
        </Field>
        {copy && <p aria-live="polite">{copy}</p>}
        <DialogFooter className="editing-tools">
          <Button
            variant="plain"
            size="compact"
            disabled={!draft}
            onClick={() => {
              setDraft("")
              setCopy("")
            }}
          >
            Clear
          </Button>
          <Button
            variant="soft"
            size="compact"
            onClick={copyText}
            disabled={!draft}
          >
            <Copy data-icon="inline-start" />
            Copy
          </Button>
          <Button
            variant="action"
            size="play"
            onClick={() => {
              onSave(draft)
              setOpen(false)
            }}
          >
            Play
            <ArrowRight data-icon="inline-end" />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
