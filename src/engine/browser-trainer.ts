import Trainer from "./trainer.worker?worker&inline"
import type { Input, Result } from "./trainer.worker"
import Accuracy, { type Update } from "./accuracy.js"
import type { TrainingData } from "./model.js"

export async function trainInBrowser(
  data: TrainingData,
  length: number,
  onProgress: (event: Update) => void,
  signal: AbortSignal
) {
  if (data.stream.length > 2000001 || data.words.length > 32768)
    throw new Error("Try up to 2 million tokens and 32,767 distinct tokens.")
  if (![3, 8, 16, 32].includes(length))
    throw new Error("Choose 3, 8, 16 or 32 tokens.")
  signal.throwIfAborted()
  const worker = new Trainer()
  try {
    const result = await new Promise<
      Extract<Result, { weights: Float32Array }>
    >((resolve, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), {
        once: true,
      })
      worker.onerror = () =>
        reject(
          new Error(
            "Couldn’t start the browser trainer. Try Quick or reopen the page."
          )
        )
      worker.onmessage = ({ data: event }: MessageEvent<Result>) => {
        if ("error" in event) reject(new Error(event.error))
        else if ("weights" in event) resolve(event)
        else onProgress(event)
      }
      worker.postMessage({
        stream: data.stream,
        counts: data.counts,
        length,
      } satisfies Input)
    })
    return Accuracy.fromGRU(data, length, result.weights, result.losses)
  } finally {
    worker.terminate()
  }
}
