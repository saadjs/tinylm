import TinyLM from "./model.js"

// Use the same scoring routine in the browser and on the command line.
const TinyEval = (() => {
  const { END, tokenize, matchPhrases, Model, trainingPlan } = TinyLM

  function mostCommon(counts) {
    let best = -1,
      highest = -1
    for (const [id, count] of counts) {
      if (count > highest) {
        highest = count
        best = id
      }
    }
    return best
  }

  function bestGuess(probabilities) {
    let best = 0
    for (let i = 1; i < probabilities.length; i++) {
      if (probabilities[i] > probabilities[best]) best = i
    }
    return best
  }

  // Same tie order as the playground. Stop as soon as five tokens rank higher.
  function inTopFive(p, target) {
    if (target === -1) return false
    let ahead = 0
    for (let id = 0; id < p.length; id++) {
      if (p[id] > p[target] || (p[id] === p[target] && id < target)) {
        if (++ahead === 5) return false
      }
    }
    return true
  }

  // Yield after each prediction so the playground can show progress or cancel.
  function* score(model, examples, showGuess) {
    const { data, contextLength } = model
    const overall = mostCommon(data.counts.entries())
    const hits = { counts: 0, neural: 0, combined: 0 }
    const endHits = { ...hits }
    const messages = examples.map((text) =>
      tokenize(text).map((word) => data.ids.get(word) ?? -1)
    )
    const firstLine = showGuess ? tokenize(examples[0] ?? "") : []
    const total = messages.reduce((sum, ids) => sum + ids.length + 1, 0)
    const result = {
      tokens: 0,
      total,
      unknown: 0,
      endings: examples.length,
      hits,
      endHits,
      topFive: 0,
    }
    for (const ids of messages) {
      const context = []
      for (const target of [...ids, END]) {
        const neural = model.neural(context)
        const matches = matchPhrases(data, context, contextLength)
        const combined = model.combine(neural, matches, context)
        if (inTopFive(combined, target)) result.topFive++
        // The counts baseline uses the longest phrase seen in training.
        const longest = matches.findLast((row) => row.total > 0)
        const guesses = {
          counts: longest ? mostCommon(longest.counts) : overall,
          neural: bestGuess(neural),
          combined: bestGuess(combined),
        }
        if (
          showGuess &&
          result.tokens <= firstLine.length &&
          result.tokens < 32
        ) {
          showGuess({
            context: firstLine.slice(
              Math.max(0, result.tokens - contextLength),
              result.tokens
            ),
            actual: firstLine[result.tokens] ?? null,
            predicted: data.words[guesses.combined],
            probability: combined[guesses.combined],
          })
        }
        for (const [name, guess] of Object.entries(guesses)) {
          if (guess === target) {
            hits[name]++
            if (target === END) endHits[name]++
          }
        }
        result.tokens++
        if (target === -1) result.unknown++ // An unseen word is always a miss.
        context.push(target) // Use real preceding words for the next question.
        if (context.length > contextLength) context.shift()
        yield result
      }
    }
  }

  function evaluate(model, examples) {
    let result
    for (const progress of score(model, examples)) result = progress
    return result
  }

  // Start each comparison from the same seed, without touching the active model.
  function* compareContexts(data, examples, lengths) {
    for (const contextLength of lengths) {
      const model = new Model(data, { contextLength })
      const plan = trainingPlan(model)
      const steps = plan.reduce((sum, round) => sum + round.steps, 0)
      for (const { rate, steps: count } of plan) {
        for (let at = 0; at < count; at += 512) {
          model.train(Math.min(512, count - at), rate)
          yield {
            contextLength,
            stage: "Training",
            progress: model.steps / steps,
          }
        }
      }
      for (const result of score(model, examples)) {
        yield {
          contextLength,
          stage: "Testing",
          progress: result.tokens / result.total,
          result,
        }
      }
    }
  }

  return { evaluate, score, compareContexts }
})()

export default TinyEval
