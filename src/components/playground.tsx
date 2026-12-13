import { useEffect, useState } from "react"
import { Gamepad2, GraduationCap, Target } from "lucide-react"
import mark from "@/assets/mark.svg?inline"
import {
  accurate,
  chime,
  defaultSettings,
  begin,
  trainBook,
  type Model,
  type Session,
  type Settings,
} from "@/lib/play"
import { type Story } from "@/lib/stories"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs"
import { Tour } from "./tour"
import { PlayPanel } from "./play"
import { Help, SettingsPanel } from "./learn"
import { TeachPanel } from "./teach"
import { TestPanel } from "./test-panel"

type Tab = "play" | "teach" | "test"
type Library = Partial<Record<Story, Session>>

const tourKey = "tinylm.tourDismissed"

export function Playground() {
  const [tour, setTour] = useState(false)
  useEffect(() => {
    try {
      if (localStorage.getItem(tourKey)) return
    } catch {
      // The guide still works when browser storage is unavailable.
    }
    setTour(true)
  }, [])
  const [tab, setTab] = useState<Tab>("play")
  const [shelf, setShelf] = useState<Library>(() => ({
    forest: trainBook("forest"),
  }))
  const [story, setStory] = useState<Story>("forest")
  const session = shelf[story]!
  const [settings, setSettings] = useState(defaultSettings)
  const [playing, auto] = useState(0)
  const [training, setTraining] = useState(false)
  const [options, setOptions] = useState(false)
  const pause = () => auto(0)
  function change(next: Session) {
    setShelf((current) => ({ ...current, [story]: next }))
  }
  function choose(next: Story) {
    pause()
    if (!shelf[next] && next !== "custom") {
      const book = trainBook(next)
      setShelf((current) => ({ ...current, [next]: book }))
    }
    setStory(next)
  }
  function go(next: Tab) {
    pause()
    setTab(next)
  }
  function endTour() {
    setTour(false)
    try {
      localStorage.setItem(tourKey, "1")
    } catch {
      // Dismiss for this page even if storage is blocked.
    }
  }
  const teach = () => go("teach")
  function useModel(model: Model) {
    pause()
    const book =
      shelf.custom?.model.data === model.data
        ? { ...shelf.custom, model }
        : begin(model)
    setShelf((current) => ({ ...current, custom: book }))
    setStory("custom")
    if (settings.sound) chime(true)
    if (tab === "teach") {
      setTab("play")
      window.scrollTo({ top: 0 })
    }
  }
  function apply(next: Settings, length: number) {
    setSettings(next)
    if (length === session.model.contextLength) return
    if (accurate(session.model))
      change({ ...session, model: session.model.withContext(length) })
    else if (story !== "custom")
      change({ ...session, model: trainBook(story, length).model })
  }
  return (
    <Tabs
      value={tab}
      onValueChange={(v) => {
        if (v === "play" || v === "teach" || v === "test") go(v)
      }}
      className="app"
    >
      <header className="site-header">
        <div className="header-inner">
          <div className="brand">
            <img src={mark} width="50" height="46" alt="" />
            TinyLM
          </div>
          <TabsList aria-label="Activities" className="navigation">
            <TabsTrigger value="play">
              <Gamepad2 data-icon="inline-start" />
              Play
            </TabsTrigger>
            <TabsTrigger value="teach">
              <GraduationCap data-icon="inline-start" />
              Teach
              {training && <span className="working" aria-label="Training" />}
            </TabsTrigger>
            <TabsTrigger value="test">
              <Target data-icon="inline-start" />
              Test
            </TabsTrigger>
          </TabsList>
          <div className="utilities">
            <Help
              {...{ teach, pause }}
              replay={() => {
                go("play")
                setTour(true)
                window.scrollTo({ top: 0 })
              }}
            />
            <SettingsPanel
              {...{ settings, apply, pause }}
              teach={() => {
                setOptions(true)
                teach()
              }}
              model={session.model}
              custom={story === "custom"}
            />
          </div>
        </div>
      </header>
      <main>
        {tour && <Tour forest={shelf.forest!.model} close={endTour} />}
        <TabsContent value="play">
          <PlayPanel
            {...{
              story,
              session,
              settings,
              change,
              choose,
              teach,
              playing,
              auto,
            }}
            hasCustom={!!shelf.custom}
          />
        </TabsContent>
        <TabsContent value="teach" keepMounted>
          <TeachPanel
            complete={useModel}
            setTraining={setTraining}
            active={tab === "teach"}
            drop={tab !== "test"}
            show={teach}
            story={story}
            current={shelf.custom?.model}
            options={options}
            setOptions={setOptions}
          />
        </TabsContent>
        <TabsContent value="test" keepMounted>
          <TestPanel
            active={tab === "test"}
            story={story}
            model={session.model}
          />
        </TabsContent>
      </main>
    </Tabs>
  )
}
