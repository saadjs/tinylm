import { useEffect, useState } from "react"
import { createPortal } from "react-dom"
import {
  FileInput,
  FileInputDropzone,
  FileInputTrigger,
} from "@ui-sdk/react/file-input"
import { AlertCircle, Upload } from "lucide-react"
import { Button } from "./ui/button"
import { Alert, AlertDescription } from "./ui/alert"
import { Progress, ProgressLabel } from "./ui/progress"
import { percent } from "@/lib/play"

export function Import({
  training = false,
  drop,
  disabled,
  accept,
  reject,
}: {
  training?: boolean
  drop: boolean
  disabled: boolean
  accept: (files: File[]) => void
  reject: (problem: string) => void
}) {
  const [overlay, setOverlay] = useState<HTMLElement>()
  useEffect(() => setOverlay(document.body), [])
  return (
    <FileInput
      multiple={training}
      value={[]}
      disabled={disabled}
      data-agent-secret
      accept={
        training
          ? ".txt,.jsonl,.ndjson,.tinylm,text/plain"
          : ".txt,.jsonl,.ndjson,text/plain"
      }
      onReject={() =>
        reject(
          training
            ? "Choose a text, JSONL or .tinylm file."
            : "Choose a text or JSONL file."
        )
      }
      onValueChange={(files, details) => {
        if (files.length && !details.rejected.length) accept(files)
      }}
    >
      <FileInputTrigger render={<Button variant="soft" size="compact" />}>
        <Upload data-icon="inline-start" />
        Import file
      </FileInputTrigger>
      {drop &&
        overlay &&
        createPortal(
          <FileInputDropzone
            target="document"
            className="file-drop"
            aria-hidden
          >
            <div>
              <Upload aria-hidden />
              {training
                ? "Drop your examples or saved model"
                : "Drop your test text"}
            </div>
          </FileInputDropzone>,
          overlay
        )}
    </FileInput>
  )
}

export function Notice({ error }: { error: string }) {
  return error ? (
    <Alert variant="destructive">
      <AlertCircle aria-hidden />
      <AlertDescription>{error}</AlertDescription>
    </Alert>
  ) : null
}

export function Status({
  stage,
  progress,
}: {
  stage: string
  progress: number
}) {
  return (
    <Progress value={progress * 100}>
      <ProgressLabel>{stage}</ProgressLabel>
      <strong>{percent(progress)}</strong>
    </Progress>
  )
}

export function LearningCurve({ losses }: { losses: number[] }) {
  if (!losses.length) return null
  const high = Math.max(...losses)
  const points = losses
    .map(
      (loss, i) =>
        `${(i / Math.max(losses.length - 1, 1)) * 300},${58 - (54 * loss) / Math.max(high, 0.01)}`
    )
    .join(" ")
  return (
    <div className="curve">
      <div className="line">
        <strong>Training loss</strong>
        <span>
          {losses[0].toFixed(2)} → {losses.at(-1)?.toFixed(2)}
        </span>
      </div>
      {losses.length > 1 && (
        <svg viewBox="0 0 300 62" preserveAspectRatio="none" aria-hidden="true">
          <polygon points={"0,62 " + points + " 300,62"} fill="var(--mint)" />
          <polyline
            points={points}
            stroke="var(--leaf)"
            strokeWidth="2.4"
            fill="none"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      )}
      <p>
        Lower means fewer surprises on the examples. Try Test to see how it does
        on new words.
      </p>
    </div>
  )
}
