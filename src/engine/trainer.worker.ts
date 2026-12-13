import wasm from "./gru.wasm?url&inline"
import type { Update } from "./accuracy.js"

interface Kernel {
  memory: WebAssembly.Memory
  parameters: () => number
  buffer: () => number
  sequence: () => number
  init: (words: number) => number
  accumulate: (length: number, skip: number) => number
  update: (
    count: number,
    rate: number,
    correct1: number,
    correct2: number
  ) => void
}

export interface Input {
  stream: Uint32Array
  counts: number[]
  length: number
}
export type Result =
  | Update
  | { error: string }
  | { weights: Float32Array<ArrayBuffer>; losses: number[] }

async function fit({ stream, counts, length }: Input) {
  const bytes = Uint8Array.from(atob(wasm.split(",")[1]), (c) =>
    c.charCodeAt(0)
  )
  const { instance } = await WebAssembly.instantiate(bytes, {
    env: { expf: Math.exp, logf: Math.log, tanhf: Math.tanh },
  })
  const kernel = instance.exports as unknown as Kernel
  const memory = kernel.memory.buffer
  new Uint32Array(memory, kernel.buffer(), counts.length).set(counts)
  const size = kernel.init(counts.length)
  if (!size) throw new Error("Invalid vocabulary size.")
  const sequence = new Uint32Array(memory, kernel.sequence(), 33)

  // A window starts with the previous token. Reuse context for the last
  // short window, scoring only the targets not covered by its predecessor.
  const targets = stream.length - 1
  const starts = new Uint32Array(targets)
  const lengths = new Uint8Array(targets)
  const skips = new Uint8Array(targets)
  let chunks = 0
  for (let start = 0, end = 1; end <= targets; end++) {
    if (stream[end] !== 0) continue
    for (let at = start; at < end; at += length) {
      const stop = Math.min(end, at + length)
      const left = Math.max(start, stop - length)
      starts[chunks] = left
      lengths[chunks] = stop - left
      skips[chunks++] = at - left
    }
    start = end
  }
  const passes = Math.min(120, Math.max(20, Math.ceil(16000 / targets)))
  const losses: number[] = []
  let step = 0,
    seed = 427,
    last = 0
  const order = Uint32Array.from({ length: chunks }, (_, i) => i)
  for (let epoch = 0; epoch < passes; epoch++) {
    for (let i = chunks - 1; i > 0; --i) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      const j = Math.floor((seed / 4294967296) * (i + 1))
      const tmp = order[i]
      order[i] = order[j]
      order[j] = tmp
    }
    let sum = 0,
      count = 0,
      seen = 0
    for (const id of order) {
      const start = starts[id],
        n = lengths[id],
        skip = skips[id]
      sequence.set(stream.subarray(start, start + n + 1))
      const loss = kernel.accumulate(n, skip)
      if (!Number.isFinite(loss) || loss < 0)
        throw new Error("Training failed. Try a shorter example.")
      sum += loss
      count += n - skip
      seen += n - skip
      if (count < 128 && seen < targets) continue
      const progress = (epoch + seen / targets) / passes
      const angle = Math.PI * Math.max(0, (progress - 0.18) / 0.82)
      const warmup = Math.min(
        1,
        ++step /
          Math.min(60, Math.floor((passes * Math.ceil(targets / 128)) / 5))
      )
      const rate = 0.009 * warmup * (0.55 + 0.45 * Math.cos(angle))
      kernel.update(count, rate, 1 / (1 - 0.9 ** step), 1 / (1 - 0.999 ** step))
      count = 0
      const finished = seen === targets
      if (finished) losses.push(sum / targets)
      if (finished || performance.now() - last > 200) {
        postMessage({
          network: 1,
          networks: 1,
          progress,
          pass: epoch + Number(finished),
          passes,
          loss: finished ? sum / targets : null,
        } satisfies Update)
        last = performance.now()
      }
    }
  }
  const weights = new Float32Array(memory, kernel.parameters(), size).slice()
  postMessage({ weights, losses } satisfies Result, {
    transfer: [weights.buffer],
  })
}

self.onmessage = (event: MessageEvent<Input>) => {
  fit(event.data).catch((err: unknown) =>
    postMessage({
      error: err instanceof Error ? err.message : "Could not train this model.",
    })
  )
}
