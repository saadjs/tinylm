import TinyLM from "./model.js"

// Read the local trainer's numeric weights. The vocabulary and phrase counts
// come from the text already loaded in the playground.
const TinyAccuracy = (() => {
  "use strict"
  const lm = TinyLM
  const encoder = new TextEncoder()
  const decoder = new TextDecoder()

  async function hash(bytes) {
    if (!("crypto" in globalThis) || typeof crypto.subtle === "undefined")
      throw new Error(
        "Open TinyLM over HTTPS or locally to use Accurate models."
      )
    const digest = await crypto.subtle.digest("SHA-256", bytes)
    return Array.from(new Uint8Array(digest), (n) =>
      n.toString(16).padStart(2, "0")
    ).join("")
  }

  async function fingerprint(data) {
    // Bind both the ID-to-word mapping and every message boundary to the file.
    const vocabulary = encoder.encode(JSON.stringify(data.words))
    const bytes = new Uint8Array(vocabulary.length + data.stream.byteLength)
    bytes.set(vocabulary)
    bytes.set(new Uint8Array(data.stream.buffer), vocabulary.length)
    return hash(bytes)
  }

  async function trainingData(data, contextLength) {
    return {
      digest: await fingerprint(data),
      contextLength,
      stream: Array.from(data.stream),
    }
  }

  const sigmoid = (x) => 1 / (1 + Math.exp(-x))
  function dot(matrix, offset, x) {
    // Four independent sums let the CPU multiply several weights at once.
    let a = 0,
      b = 0,
      c = 0,
      d = 0,
      i = 0
    for (; i + 3 < x.length; i += 4) {
      a += matrix[offset + i] * x[i]
      b += matrix[offset + i + 1] * x[i + 1]
      c += matrix[offset + i + 2] * x[i + 2]
      d += matrix[offset + i + 3] * x[i + 3]
    }
    for (; i < x.length; i++) a += matrix[offset + i] * x[i]
    return a + b + c + d
  }

  class RecurrentNet {
    constructor({ type, width }, vocab, read) {
      const rows = (type === "gru" ? 3 : 4) * width
      this.type = type
      this.width = width
      this.vocab = vocab
      this.embedding = read((vocab + 2) * width)
      this.bias = read(vocab)
      this.input = read(rows * width)
      this.recurrent = read(rows * width)
      this.inputBias = read(rows)
      this.recurrentBias = read(rows)
      this.hidden = new Float64Array(width)
      this.cell = new Float64Array(width)
      this.gates = new Float64Array(rows)
      this.scores = new Float64Array(vocab)
      this.projections = new Map()
      this.prefix = []
    }

    // The input side of each gate depends only on the current token. Reuse
    // projections for recent tokens, even after the context window slides.
    project(id) {
      if (this.projections.has(id)) return this.projections.get(id)
      const w = this.width
      const word = this.embedding.subarray(id * w, (id + 1) * w)
      const projection = new Float64Array(this.gates.length)
      for (let i = 0; i < projection.length; i++) {
        projection[i] = this.inputBias[i] + dot(this.input, i * w, word)
      }
      if (this.projections.size >= 512)
        this.projections.delete(this.projections.keys().next().value)
      this.projections.set(id, projection)
      return projection
    }

    // Reproduce the gate order in PyTorch's nn.GRU and nn.LSTM.
    advance(id) {
      const { width: w, gates: g, hidden: h, cell: c } = this
      const x = this.project(id)
      for (let i = 0; i < g.length; i++) {
        g[i] = this.recurrentBias[i] + dot(this.recurrent, i * w, h)
      }
      if (this.type === "gru") {
        for (let i = 0; i < w; i++) {
          const reset = sigmoid(x[i] + g[i])
          const keep = sigmoid(x[w + i] + g[w + i])
          const candidate = Math.tanh(x[2 * w + i] + reset * g[2 * w + i])
          h[i] = keep * h[i] + (1 - keep) * candidate
        }
      } else {
        for (let i = 0; i < w; i++) {
          const input = sigmoid(x[i] + g[i])
          const forget = sigmoid(x[w + i] + g[w + i])
          const candidate = Math.tanh(x[2 * w + i] + g[2 * w + i])
          const output = sigmoid(x[3 * w + i] + g[3 * w + i])
          c[i] = forget * c[i] + input * candidate
          h[i] = output * Math.tanh(c[i])
        }
      }
    }

    probabilities(tokens) {
      const { prefix, hidden, scores, embedding, bias, width } = this
      // Reuse state only when the entire previous prefix is still in view.
      // Sliding by one word requires recomputing from a clean state.
      if (
        prefix.length > tokens.length ||
        !prefix.every((id, i) => id === tokens[i])
      ) {
        this.hidden.fill(0)
        this.cell.fill(0)
        this.prefix = []
      }
      for (let i = this.prefix.length; i < tokens.length; i++)
        this.advance(tokens[i])
      this.prefix = tokens

      // The embedding table doubles as the output matrix.
      let maximum = -Infinity
      for (let id = 0; id < scores.length; id++) {
        scores[id] = bias[id] + dot(embedding, id * width, hidden)
        maximum = Math.max(maximum, scores[id])
      }
      let sum = 0
      for (let i = 0; i < scores.length; i++)
        sum += scores[i] = Math.exp(scores[i] - maximum)
      for (let i = 0; i < scores.length; i++) scores[i] /= sum
      return scores
    }
  }

  class AccurateModel extends lm.Predictor {
    constructor(data, header, weights) {
      super()
      this.data = data
      this.contextLength = header.contextLength
      this.trainedLength = header.contextLength
      this.phraseStrength = header.phraseStrength
      this.firstStrength = header.firstStrength ?? this.phraseStrength
      this.repeatWeight = header.repeatWeight ?? 0
      this.calibration = header.calibration
      this.parameters = weights.length
      this.losses = header.losses
      this.steps = this.losses.length * data.positions.length
      let offset = 0
      function read(count) {
        offset += count
        if (offset > weights.length) throw new Error("The model is incomplete.")
        return weights.subarray(offset - count, offset)
      }
      this.members = header.members.map(
        (config) => new RecurrentNet(config, data.words.length, read)
      )
      if (offset !== weights.length) throw new Error("Unexpected model size.")
    }

    get limited() {
      return this.contextLength !== this.trainedLength
    }

    // Compare visible windows without changing a single learned parameter.
    // The views share weights and can only shorten the training window.
    withContext(length) {
      if (![3, 8, 16, 32].includes(length) || length > this.trainedLength) {
        throw new Error(
          `Choose a supported length up to ${this.trainedLength} tokens for this model.`
        )
      }
      return Object.assign(Object.create(AccurateModel.prototype), this, {
        contextLength: length,
      })
    }

    neural(context) {
      const size = this.data.words.length
      const tokens = Array.from(context.slice(-this.contextLength), (id) =>
        id < 0 ? size + 1 : id
      )
      if (tokens.length < this.contextLength) tokens.unshift(size) // Start of message
      const p = new Float64Array(size)
      for (const net of this.members) {
        const member = net.probabilities(tokens)
        for (let i = 0; i < p.length; i++)
          p[i] += member[i] / this.members.length
      }
      return lm.withTemperature(p, this.calibration)
    }

    combine(neural, matches, context) {
      const p = lm.blend(
        neural,
        matches,
        this.phraseStrength,
        this.firstStrength
      )
      if (!this.repeatWeight) return p
      // Reserve a small share for recognizable tokens in this message.
      // The square root gives less common words a chance to be repeated.
      const weights = context.map((id) => (id < 0 ? 0 : Math.sqrt(p[id])))
      const total = weights.reduce((sum, value) => sum + value, 0)
      if (!total) return p
      for (let i = 0; i < context.length; i++) {
        if (weights[i])
          p[context[i]] += (this.repeatWeight * weights[i]) / total
      }
      for (let i = 0; i < p.length; i++) p[i] /= 1 + this.repeatWeight
      return p
    }
  }

  function valid(header) {
    return (
      header &&
      [3, 8, 16, 32].includes(header.contextLength) &&
      Number.isFinite(header.phraseStrength) &&
      header.phraseStrength > 0 &&
      header.phraseStrength <= 1000 &&
      (header.firstStrength === undefined ||
        (Number.isFinite(header.firstStrength) &&
          header.firstStrength > 0 &&
          header.firstStrength <= 1000)) &&
      (header.repeatWeight === undefined ||
        (Number.isFinite(header.repeatWeight) &&
          header.repeatWeight >= 0 &&
          header.repeatWeight <= 1)) &&
      Number.isFinite(header.calibration) &&
      header.calibration >= 0.1 &&
      header.calibration <= 10 &&
      Array.isArray(header.members) &&
      header.members.length > 0 &&
      header.members.length <= 4 &&
      header.members.every(
        (m) =>
          m &&
          ["gru", "lstm"].includes(m.type) &&
          Number.isInteger(m.width) &&
          m.width >= 1 &&
          m.width <= 512
      ) &&
      Array.isArray(header.losses) &&
      header.losses.length > 0 &&
      header.losses.length <= 2048 &&
      header.losses.every((n) => Number.isFinite(n) && n >= 0)
    )
  }

  async function load(data, buffer) {
    const bytes = new Uint8Array(buffer)
    if (
      bytes.length < 80 ||
      decoder.decode(bytes.subarray(0, 8)) !== "TINYLM01"
    ) {
      throw new Error("Choose a .tinylm file saved by TinyLM.")
    }
    const length = new DataView(bytes.buffer, bytes.byteOffset).getUint32(
      8,
      true
    )
    const end = bytes.length - 64
    if (
      length > 131072 ||
      length % 4 ||
      end % 4 ||
      12 + length >= end ||
      (await hash(bytes.subarray(0, end))) !==
        decoder.decode(bytes.subarray(end))
    ) {
      throw new Error("The model file is incomplete or damaged.")
    }
    let header
    try {
      header = JSON.parse(decoder.decode(bytes.subarray(12, 12 + length)))
    } catch {
      /* invalid header */
    }
    if (!valid(header)) throw new Error("The model settings are invalid.")
    if (
      header.vocab !== data.words.length ||
      header.digest !== (await fingerprint(data))
    ) {
      throw new Error(
        "This model belongs to different text. Import its original training text first, then load the .tinylm file."
      )
    }
    const weights = new Float32Array(
      bytes.buffer,
      bytes.byteOffset + 12 + length,
      (end - 12 - length) / 4
    )
    if (!weights.every((x) => Number.isFinite(x) && Math.abs(x) < 1e6))
      throw new Error("Invalid weights.")
    const model = new AccurateModel(data, header, weights)
    model.file = bytes
    return model
  }

  async function fromGRU(data, contextLength, weights, losses) {
    const large = data.stream.length > 50000
    const header = encoder.encode(
      JSON.stringify({
        digest: await fingerprint(data),
        contextLength,
        vocab: data.words.length,
        members: [{ type: "gru", width: 64 }],
        losses,
        calibration: 1.05,
        phraseStrength: large ? 12 : 6,
        firstStrength: large ? 128 : 6,
        repeatWeight: large ? 0.025 : 0,
      })
    )
    const length = Math.ceil(header.length / 4) * 4
    const file = new Uint8Array(12 + length + weights.byteLength + 64)
    file.set(encoder.encode("TINYLM01"))
    new DataView(file.buffer).setUint32(8, length, true)
    file.fill(32, 12, 12 + length)
    file.set(header, 12)
    file.set(
      new Uint8Array(weights.buffer, weights.byteOffset, weights.byteLength),
      12 + length
    )
    file.set(
      encoder.encode(await hash(file.subarray(0, -64))),
      file.length - 64
    )
    return load(data, file.buffer)
  }

  // The local helper streams progress lines and then raw model bytes. A
  // network chunk can end anywhere, including halfway through a line.
  async function train(data, length, onProgress, signal) {
    const response = await fetch("./train", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(await trainingData(data, length)),
      signal,
      mode: "same-origin",
    })
    if (!response.ok) throw new Error(await response.text())
    const reader = response.body.getReader()
    let line = "",
      file,
      offset = 0
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      let chunk = value
      while (!file && chunk.length) {
        const newline = chunk.indexOf(10)
        if (newline < 0) {
          line += decoder.decode(chunk)
          break
        }
        const event = JSON.parse(
          line + decoder.decode(chunk.subarray(0, newline))
        )
        line = ""
        chunk = chunk.subarray(newline + 1)
        if (event.error) throw new Error(event.error)
        if (event.bytes) file = new Uint8Array(event.bytes)
        else onProgress(event)
      }
      if (file) {
        file.set(chunk, offset)
        offset += chunk.length
      }
    }
    if (!file || offset !== file.length)
      throw new Error(
        "Training was interrupted. Restart the local trainer and try again."
      )
    return load(data, file.buffer)
  }

  return { fingerprint, trainingData, load, train, fromGRU, AccurateModel }
})()

export default TinyAccuracy
