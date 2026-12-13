// A tiny word-level neural network. This file runs in a browser or in Node.js.
const TinyLM = (() => {
  const CONTEXT = 3
  const MAX_CONTEXT = 32
  const TABLES = 3
  const WIDTH = 24
  const END = 0 // A boundary between examples, also used before the first word.

  function tokenize(text) {
    return (
      text
        .normalize("NFC")
        .toLowerCase()
        .replaceAll("’", "'")
        .match(
          /[\p{L}\p{M}\p{N}_]+(?:'[\p{L}\p{M}\p{N}_]+)*|\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier}|\u200D\p{Extended_Pictographic})*|[^\s]/gu
        ) || []
    )
  }

  function readExamples(text, format = "auto") {
    const lines = text.split(/\r\n?|\n/)
    const first = lines.find((line) => line.trim()) || ""
    const jsonl =
      format === "jsonl" ||
      (format === "auto" && /^\s*\{.*"text"\s*:/.test(first))
    const examples = []
    for (let i = 0; i < lines.length; i++) {
      let line = lines[i].trim()
      if (!line) continue
      if (jsonl) {
        let record
        try {
          record = JSON.parse(line)
        } catch {
          throw new Error(
            `Line ${i + 1} isn't valid JSON. Use one JSON object per line.`
          )
        }
        if (typeof record?.text !== "string") {
          throw new Error(
            `Line ${i + 1} needs a “text” field containing a string.`
          )
        }
        line = record.text.trim()
      }
      if (line) examples.push(line)
    }
    if (!examples.length) throw new Error("Add some text before training.")
    return examples
  }

  function randomSource(seed) {
    // A fixed seed makes it possible to repeat a training run.
    const next = () => {
      seed ^= seed << 13
      seed ^= seed >>> 17
      seed ^= seed << 5
      return (seed >>> 0) / 4294967296
    }
    next.copy = () => randomSource(seed)
    return next
  }

  // Number each token. Each training question is a position in one long array.
  // Both the network and phrase matcher stop at the first boundary they see.
  function prepare(examples) {
    const ids = new Map()
    const words = [null],
      counts = [0],
      stream = [END],
      positions = []
    for (const example of examples) {
      const tokens = tokenize(example)
      if (!tokens.length) continue
      for (const word of tokens) {
        if (!ids.has(word)) {
          ids.set(word, words.length)
          words.push(word)
          counts.push(0)
        }
        const id = ids.get(word)
        positions.push(stream.length)
        stream.push(id)
        counts[id]++
      }
      positions.push(stream.length)
      stream.push(END)
      counts[END]++
    }
    if (!counts[END]) throw new Error("Add some text before training.")
    // Index positions by the previous word for fast phrase lookups.
    const after = words.map(() => [])
    for (const at of positions) after[stream[at - 1]].push(at)
    return {
      ids,
      words,
      counts,
      after,
      stream: Uint32Array.from(stream),
      positions: Uint32Array.from(positions),
    }
  }

  // Try longer suffixes up to the context limit. Count the start marker only once.
  function matchPhrases(data, context, contextLength = CONTEXT) {
    const { stream, after } = data
    const depth = Math.min(context.length + 1, contextLength)
    const matches = Array.from({ length: depth }, () => ({
      counts: new Map(),
      total: 0,
    }))
    for (const at of after[context.at(-1) ?? END] || []) {
      const next = stream[at]
      for (let i = 0; i < depth; i++) {
        if (stream[at - i - 1] !== (context.at(-1 - i) ?? END)) break
        const row = matches[i]
        row.counts.set(next, (row.counts.get(next) || 0) + 1)
        row.total++
        if (stream[at - i - 1] === END) break
      }
    }
    return matches
  }

  // Start with the network's guesses. Trust repeated phrases more, especially
  // when they have only a few different endings.
  function blend(
    probabilities,
    matches,
    strength = 6,
    firstStrength = strength
  ) {
    const result = probabilities.slice()
    for (let i = 0; i < matches.length; i++) {
      const { counts, total } = matches[i]
      if (!total) break
      const prior = (i === 0 ? firstStrength : strength) * counts.size
      const weight = prior / (total + prior)
      for (let id = 0; id < result.length; id++) result[id] *= weight
      for (const [id, count] of counts) result[id] += count / (total + prior)
    }
    return result
  }

  function withTemperature(probabilities, temperature) {
    if (temperature === 1) return probabilities
    if (!(temperature > 0) || !Number.isFinite(temperature))
      throw new Error("Temperature must be positive.")
    const result = probabilities.slice()
    let peak = 0,
      sum = 0
    for (const p of result) peak = Math.max(peak, p)
    for (let i = 0; i < result.length; i++) {
      result[i] = (result[i] / peak) ** (1 / temperature)
      sum += result[i]
    }
    for (let i = 0; i < result.length; i++) result[i] /= sum
    return result
  }

  // A Huffman tree turns one choice among thousands of words into a short
  // sequence of yes/no choices. Frequent words get shorter paths.
  function buildTree(counts) {
    const size = counts.length
    const weights = counts.slice()
    const leaves = counts.map((_, i) => i).sort((a, b) => counts[a] - counts[b])
    const parent = new Int32Array(2 * size - 1)
    const left = new Int32Array(size - 1),
      right = new Int32Array(size - 1)
    let leaf = 0,
      branch = size
    function takeSmallest() {
      if (
        leaf < size &&
        (branch === weights.length || counts[leaves[leaf]] <= weights[branch])
      ) {
        return leaves[leaf++]
      }
      return branch++
    }
    for (let i = 0; i < size - 1; i++) {
      const a = takeSmallest(),
        b = takeSmallest()
      left[i] = a
      right[i] = b
      parent[a] = parent[b] = size + i
      weights.push(weights[a] + weights[b])
    }
    return { left, right, parent }
  }

  const sigmoid = (x) => 1 / (1 + Math.exp(-x))

  // Quick and recurrent models use the same prompt, phrase matcher and sampling.
  class Predictor {
    combine(neural, matches) {
      return blend(neural, matches)
    }

    predict(prompt, { temperature = 1, usePhrases = this.steps > 0 } = {}) {
      const words = tokenize(prompt).slice(-this.contextLength)
      const context = words.map((word) => this.data.ids.get(word) ?? -1)
      const neural = this.neural(context)
      const matches = matchPhrases(this.data, context, this.contextLength)
      const guesses = usePhrases
        ? this.combine(neural, matches, context)
        : neural
      return {
        probabilities: withTemperature(guesses, temperature),
        neural,
        guesses,
        words,
        context,
        matches,
      }
    }
  }

  class Model extends Predictor {
    constructor(data, options = {}) {
      super()
      const { contextLength = CONTEXT, seed = 427 } =
        typeof options === "number" ? { seed: options } : options
      if (
        !Number.isInteger(contextLength) ||
        contextLength < 1 ||
        contextLength > MAX_CONTEXT
      ) {
        throw new RangeError(
          `Context length must be an integer from 1 to ${MAX_CONTEXT}.`
        )
      }
      this.data = data
      this.contextLength = contextLength
      this.order = data.positions.slice()
      this.tree = buildTree(data.counts)
      this.random = randomSource(seed)
      const size = data.words.length
      // The last two positions each get a table. All older positions share
      // a third one, with progressively less weight for more distant tokens.
      this.inputs = new Float32Array(
        Math.min(TABLES, contextLength) * size * WIDTH
      )
      this.scales = Float64Array.from(
        { length: contextLength },
        (_, k) => (k + 1) ** -0.75
      )
      this.outputs = new Float32Array((size - 1) * WIDTH)
      this.bias = new Float32Array(size - 1)
      for (const table of [this.inputs, this.outputs]) {
        for (let i = 0; i < table.length; i++)
          table[i] = (this.random() - 0.5) * 0.3
      }
      this.hidden = new Float64Array(WIDTH)
      this.gradient = new Float64Array(WIDTH)
      this.size = size
      this.steps = 0
      this.loss = 0
    }

    get parameters() {
      return this.inputs.length + this.outputs.length + this.bias.length
    }

    // Keep the last playable version intact until a new round finishes.
    fork() {
      const next = new Model(this.data, { contextLength: this.contextLength })
      for (const key of ["inputs", "outputs", "bias", "order"])
        next[key].set(this[key])
      next.random = this.random.copy()
      next.steps = this.steps
      next.loss = this.loss
      return next
    }

    // A prompt becomes 24 numbers. Unfamiliar words contribute zero.
    encode(tokens, at) {
      const { inputs, size, hidden, scales } = this
      hidden.fill(0)
      for (let k = 0; k < this.contextLength; k++) {
        const id = at > k ? tokens[at - 1 - k] : END
        if (id === -1) continue
        const offset = (Math.min(k, TABLES - 1) * size + id) * WIDTH
        for (let j = 0; j < WIDTH; j++)
          hidden[j] += scales[k] * inputs[offset + j]
        if (id === END) break
      }
      for (let j = 0; j < WIDTH; j++) hidden[j] = Math.tanh(hidden[j])
    }

    probabilityOfRight(node) {
      const { outputs, hidden, bias } = this
      let score = bias[node]
      const offset = node * WIDTH
      for (let j = 0; j < WIDTH; j++) score += outputs[offset + j] * hidden[j]
      return sigmoid(score)
    }

    // One question. Follow the correct word's path and nudge the network
    // toward the correct branch at each fork (backpropagation).
    learn(at, rate) {
      const { stream } = this.data
      const { inputs, outputs, bias, size, tree, hidden, gradient } = this
      this.encode(stream, at)
      gradient.fill(0)
      let word = stream[at],
        loss = 0
      while (tree.parent[word]) {
        const node = tree.parent[word] - size
        const target = Number(tree.right[node] === word)
        const prediction = this.probabilityOfRight(node)
        const error = target - prediction
        loss -= Math.log(Math.max(1e-30, target ? prediction : 1 - prediction))
        const offset = node * WIDTH
        for (let j = 0; j < WIDTH; j++) {
          gradient[j] += error * outputs[offset + j]
          outputs[offset + j] += rate * error * hidden[j]
        }
        bias[node] += rate * error
        word = size + node
      }
      for (let j = 0; j < WIDTH; j++) gradient[j] *= rate * (1 - hidden[j] ** 2)
      for (let k = 0; k < this.contextLength; k++) {
        const id = stream[at - 1 - k]
        const offset = (Math.min(k, TABLES - 1) * size + id) * WIDTH
        for (let j = 0; j < WIDTH; j++)
          inputs[offset + j] += this.scales[k] * gradient[j]
        if (id === END) break
      }
      return loss
    }

    // Shuffle without replacement. Small batches let the UI pause between calls.
    train(steps, rate) {
      const order = this.order
      let sum = 0
      for (let i = 0; i < steps; i++) {
        const current = this.steps % order.length
        const next =
          current + Math.floor(this.random() * (order.length - current))
        const at = order[next]
        order[next] = order[current]
        order[current] = at
        sum += this.learn(at, rate)
        this.steps++
      }
      this.loss = sum / steps
      return this.loss
    }

    // At prediction time, distribute 100% probability from the root to every leaf.
    neural(context) {
      this.encode(context, context.length)
      const { size, tree } = this
      const p = new Float64Array(2 * size - 1)
      p[p.length - 1] = 1
      for (let node = size - 2; node >= 0; node--) {
        const mass = p[size + node]
        const right = mass * this.probabilityOfRight(node)
        p[tree.left[node]] = mass - right
        p[tree.right[node]] = right
      }
      return p.subarray(0, size)
    }
  }

  // An epoch is one trip through every question. Give short texts extra
  // practice, then reduce the step size to make the last adjustments gentler.
  function trainingPlan(model) {
    const rates = [0.05, 0.035, 0.025, 0.02, 0.015, 0.01, 0.005, 0.003]
    const repeats = Math.max(1, Math.ceil(1500 / model.order.length))
    return rates.map((rate) => ({ rate, steps: model.order.length * repeats }))
  }

  function sample(probabilities, random = Math.random) {
    let r = random()
    for (let i = 0; i < probabilities.length; i++) {
      r -= probabilities[i]
      if (r < 0) return i
    }
    return probabilities.length - 1
  }

  return {
    CONTEXT,
    MAX_CONTEXT,
    WIDTH,
    END,
    readExamples,
    tokenize,
    prepare,
    Predictor,
    Model,
    trainingPlan,
    matchPhrases,
    blend,
    withTemperature,
    sample,
  }
})()

export default TinyLM
