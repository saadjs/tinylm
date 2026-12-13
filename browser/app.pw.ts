import { expect, test, type Page } from "@playwright/test"
import { AxeBuilder } from "@axe-core/playwright"
import { pathToFileURL } from "node:url"
import { resolve } from "node:path"

const offline = pathToFileURL(resolve(".offline/offline.html")).href
const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: typeof name === "string" })
const tab = (page: Page, name: string) => page.getByRole("tab", { name })
const errors = new Array<string>()
test.beforeEach(({ page }) => {
  errors.length = 0
  page.on("pageerror", (err) => errors.push(err.message))
  page.on("console", (entry) => {
    if (entry.type() === "error") errors.push(entry.text().slice(0, 240))
  })
})
test.afterEach(() => {
  expect(errors).toEqual([])
})

test("production markup hydrates and supports keyboard play, settings and undo", async ({
  page,
}) => {
  const response = await page.goto("/")
  await button(page, "Skip tour").click()
  expect(await response?.text()).toContain("The little fox found a")
  await button(page, "Settings").click()
  const dialog = page.getByRole("dialog")
  await expect(dialog).toHaveAccessibleName("Play settings")
  await button(page, "32").click()
  const creative = page.getByRole("slider", { name: "Creativity" })
  await creative.press("ArrowRight")
  await expect(dialog).toContainText("1.1×")
  for (const name of ["Match familiar phrases", "Sound effects"]) {
    const control = page.getByRole("switch", { name })
    const checked = await control.isChecked()
    await control.press("Space")
    await expect(control).toBeChecked({ checked: !checked })
  }
  await button(page, "Done").click()
  await expect(button(page, "Settings")).toBeFocused()
  await button(page, "Why these?").click()
  await expect(dialog).toContainText("matching is off")
  await button(page, "See the numbers").click()
  await expect(dialog).toContainText("Network alone")
  await page.keyboard.press("Escape")
  await expect(button(page, "Why these?")).toBeFocused()
  await button(page, "Settings").click()
  await button(page, "Reset").click()
  await expect(button(page, "3")).toHaveAttribute("aria-pressed", "true")
  await button(page, "Done").click()
  await button(page, "key 33%").press("Enter")
  await expect(page.locator(".story-text")).toContainText("found a key")
  await expect(button(page, /^to /)).toBeFocused()
  await button(page, "Undo").click()
  await expect(button(page, "key 33%")).toBeVisible()
  await button(page, "New start").click()
  await expect(page.locator(".story-text")).toContainText("Inside the tree")
  await button(page, "Undo").click()
  await button(page, "Surprise me").click()
  await expect(button(page, "Undo")).toBeEnabled()
  await button(page, "Undo").click()
  await button(page, "Auto-write").click()
  await expect(button(page, "Undo")).toBeEnabled()
  if (await button(page, "Pause").isVisible())
    await button(page, "Pause").click()
  await expect(button(page, "Pause")).toBeHidden()
})

test("lesson, file import, feedback, correction and testing work offline", async ({
  page,
}) => {
  const external = new Array<string>()
  page.on("request", (request) => {
    if (/^https?:/.test(request.url())) external.push(request.url())
  })
  await page.goto(offline)
  await button(page, "Skip tour").click()
  await button(page, "How it works").click()
  await button(page, /\+ star/).click()
  await expect(page.getByRole("dialog")).toContainText("2 out of 4")
  await button(page, /\+ key/).click()
  await expect(page.getByRole("dialog")).toContainText("3 out of 5")
  await button(page, "Reset examples").click()
  await expect(page.getByRole("dialog")).toContainText("2 out of 3")
  await button(page, "Teach TinyLM").click()
  await expect(tab(page, "Teach")).toHaveAttribute("aria-selected", "true")
  const source = page.getByLabel("Your examples")
  await expect(button(page, "Teach & play")).toBeDisabled()
  await button(page, "Try an example").click()
  await expect(source).toHaveValue(/bananas/)
  await button(page, "Clear example").click()
  await source.fill('{"text":')
  await button(page, "Teach & play").click()
  await expect(page.getByRole("alert")).toContainText("valid JSON")
  const upload = page.waitForEvent("filechooser")
  await button(page, "Import file").click()
  const text = [
    { text: "I love apples.", ignore: "never-show" },
    { text: "I love apples." },
    { text: "I love grapes." },
  ]
  await (
    await upload
  ).setFiles({
    name: "my-examples.jsonl",
    mimeType: "application/x-ndjson",
    buffer: Buffer.from(text.map((row) => JSON.stringify(row)).join("\n")),
  })
  await expect(source).toHaveValue(text.map((row) => row.text).join("\n"))
  await button(page, "Training options").click()
  await button(page, "8").click()
  await button(page, "Teach & play").click()
  await expect(page.locator(".story-text")).toContainText("I love")
  await expect(button(page, /^apples /)).toBeVisible()
  await tab(page, "Test").click()
  await page.getByLabel("Test text").fill("I love pears.")
  await button(page, "Run test").click()
  await expect(page.getByText(/guesses right/)).toBeVisible()
  await button(page, "Replay the first line").click()
  await expect(page.locator(".guess")).toContainText("pears")
  await button(page, "Next guess").click()
  await expect(page.locator(".guess")).toContainText("I love pears")
  await button(page, "Previous guess").click()
  await expect(page.locator(".guess")).toContainText("A different answer")
  await button(page, "Look closer").click()
  await expect(page.getByText("Tokens it never saw")).toBeVisible()
  await button(page, "Compare memory").click()
  await expect(page.getByRole("row")).toHaveCount(5)
  await tab(page, "Play").click()
  await button(page, "My words").click()
  await button(page, "Space explorers").click()
  await expect(button(page, /^planet /)).toBeVisible()
  await button(page, "Space explorers").click()
  await button(page, "Ocean wonders").click()
  await expect(button(page, /^shell /)).toBeVisible()
  await button(page, "Ocean wonders").click()
  await button(page, "My words").click()
  await expect(page.locator(".story-text")).toContainText("I love")
  await button(page, "Settings").click()
  await button(page, "Change in Teach").click()
  await expect(button(page, "8")).toHaveAttribute("aria-pressed", "true")
  expect(external).toEqual([])
})

test("editing preserves undo and prevents markup from running", async ({
  page,
}) => {
  await page.goto("/")
  await button(page, "Skip tour").click()
  await button(page, "Edit story").click()
  const draft = page.getByRole("textbox", { name: "Your story" })
  await button(page, "Clear").click()
  await expect(draft).toHaveValue("")
  await draft.fill("A single word <script>never()</script>")
  await button(page, "Play").click()
  await expect(page.locator(".story-text")).toContainText("<script>")
  await button(page, "Undo").click()
  await expect(page.locator(".story-text")).toContainText(
    "The little fox found a"
  )
  await button(page, "Edit story").click()
  await draft.fill("A different start")
  await page.keyboard.press("Escape")
  await expect(button(page, "Edit story")).toBeFocused()
  await expect(page.locator(".story-text")).toContainText(
    "The little fox found a"
  )
})

test("narrow screens show all choices and keep dialogs usable", async ({
  page,
}) => {
  await page.goto("/")
  await button(page, "Skip tour").click()
  for (const width of [
    320, 360, 390, 420, 540, 680, 690, 768, 820, 960, 1024, 1440,
  ]) {
    await page.setViewportSize({ width, height: 844 })
    await page.evaluate(
      () =>
        new Promise((done) =>
          requestAnimationFrame(() => requestAnimationFrame(done))
        )
    )
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      String(width)
    ).toBeLessThanOrEqual(width)
    await expect(page.locator(".choices button")).toHaveCount(5)
    const outside = await page.locator(".board").evaluate((board) => {
      const bounds = board.getBoundingClientRect()
      return Array.from(board.querySelectorAll("button"))
        .filter((element) => {
          const { left, right } = element.getBoundingClientRect()
          return left < bounds.left - 1 || right > bounds.right + 1
        })
        .map((node) => node.textContent)
    })
    expect(outside, String(width)).toEqual([])
  }
  await page.setViewportSize({ width: 320, height: 568 })
  await button(page, "Forest tales").click()
  await button(page, "Space explorers").click()
  await button(page, "Settings").click()
  await button(page, "32").click()
  await button(page, "Done").click()
  await tab(page, "Teach").click()
  await button(page, "Training options").click()
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(320)
})

test("activities and dialogs have accessible names and readable contrast", async ({
  page,
}) => {
  await page.goto("/")
  await button(page, "Skip tour").click()
  async function check(area: string) {
    await page.evaluate(() => document.fonts.ready)
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze()
    expect
      .soft(
        violations.map((v) => ({
          rule: v.id,
          issue: v.nodes.slice(0, 2).map((n) => [n.target, n.failureSummary]),
        })),
        area
      )
      .toEqual([])
  }
  await check("Play")
  for (const name of [
    "Settings",
    "How it works",
    "Edit story",
    "Why these?",
    "Forest tales",
  ]) {
    await button(page, name).click()
    await expect(page.getByRole("dialog")).toBeVisible()
    await check(name)
    await button(page, "Close").click()
  }
  await tab(page, "Teach").click()
  await button(page, "Training options").click()
  await check("Teach")
  await tab(page, "Test").click()
  await button(page, "Try an example").click()
  await button(page, "Run test").click()
  await expect(page.getByText(/guesses right/)).toBeVisible()
  await button(page, "Replay the first line").click()
  await check("Test")
})

test("finish, save, continue and undo keep the whole story", async ({
  page,
}) => {
  await page.goto("/")
  await button(page, "Skip tour").click()
  await tab(page, "Teach").click()
  await button(page, "Try an example").click()
  await button(page, "Teach & play").click()
  await button(page, /^apples /).click()
  await button(page, /^Period /).click()
  await button(page, /^Finish /).press("Enter")
  await expect(button(page, "Start another story")).toBeFocused()
  const file = page.waitForEvent("download")
  await button(page, "Save story").click()
  const download = await file
  expect(download.suggestedFilename()).toBe("my-story.txt")
  const chunks: Buffer[] = []
  for await (const chunk of await download.createReadStream())
    chunks.push(chunk)
  expect(Buffer.concat(chunks).toString()).toBe("I like apples.")
  await button(page, "Keep writing").click()
  await button(page, /^I /).click()
  await expect(page.locator(".story-text")).toContainText("I like apples. I")
  await button(page, "Undo").click()
  await button(page, "Undo").click()
  await button(page, "Start another story").click()
  await expect(button(page, "Save story")).toBeHidden()
  await button(page, "Edit story").click()
  const draft = page.getByRole("textbox", { name: "Your story" })
  const long = "My story is long. ".repeat(15) + "A new line.\n"
  await draft.fill(long)
  await button(page, "Play").click()
  await expect(page.locator(".story-text")).toContainText("A new line.")
  await expect(page.locator(".missing")).toBeVisible()
  await button(page, "Read & edit").click()
  await expect(draft).toHaveValue(long)
  await button(page, "Copy").click()
  await expect(page.getByText(/Copied!|Text selected/)).toBeVisible()
  await button(page, "Close").click()
})

test("Quick training and comparisons can be paused or stopped without losing text", async ({
  page,
}) => {
  await page.goto("/")
  await button(page, "Skip tour").click()
  await tab(page, "Teach").click()
  const source = page.getByLabel("Your examples")
  const corpus = "One clear morning the little cat saw a tree.\n".repeat(5500)
  const picker = page.waitForEvent("filechooser")
  await button(page, "Import file").click()
  await (
    await picker
  ).setFiles({
    name: "large.txt",
    mimeType: "text/plain",
    buffer: Buffer.from(corpus),
  })
  await button(page, "Teach & play").click()
  await button(page, "Pause").click()
  await expect(button(page, "Resume")).toBeVisible()
  await expect(source).toBeDisabled()
  await button(page, "Resume").click()
  await button(page, "Stop").click()
  await expect(source).toBeEnabled()
  await expect(source).toHaveValue(corpus.trim())
  await tab(page, "Play").click()
  await expect(button(page, "key 33%")).toBeVisible()
  await tab(page, "Test").click()
  await page.getByLabel("Test text").fill(corpus.slice(0, 10000))
  await button(page, "Compare memory").click()
  await button(page, "Stop").click()
  await expect(button(page, "Run test")).toBeEnabled()
})

test("dropping a file targets the correct activity and keeps the draft", async ({
  page,
}) => {
  await page.goto("/")
  await button(page, "Skip tour").click()
  async function drop(text: string, label: string) {
    const file = await page.evaluateHandle((words) => {
      const transfer = new DataTransfer()
      transfer.items.add(new File([words], "text.txt", { type: "text/plain" }))
      return transfer
    }, text)
    await page
      .locator("main")
      .dispatchEvent("dragenter", { dataTransfer: file })
    await page.locator("main").dispatchEvent("dragover", { dataTransfer: file })
    await expect(page.getByText(label)).toBeVisible()
    await page.locator("main").dispatchEvent("drop", { dataTransfer: file })
    await expect(page.getByText(label)).toBeHidden()
    await file.dispose()
  }
  await drop("The moon is pale.", "Drop your examples or saved model")
  await expect(tab(page, "Teach")).toHaveAttribute("aria-selected", "true")
  await expect(page.getByLabel("Your examples")).toHaveValue(
    "The moon is pale."
  )
  await tab(page, "Test").click()
  await drop("The moon is blue.", "Drop your test text")
  await expect(page.getByLabel("Test text")).toHaveValue("The moon is blue.")
  await tab(page, "Teach").click()
  await expect(page.getByLabel("Your examples")).toHaveValue(
    "The moon is pale."
  )
})

test("tour previews guesses, teaches and replays without changing the story", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto("/")
  const tour = page.getByRole("dialog")
  await expect(tour).toContainText("1 of 3")
  await page.reload()
  await expect(tour).toContainText("1 of 3")
  await tour.getByRole("button", { name: /key 33%/ }).press("Enter")
  await expect(tour).toContainText("top guess is “to”")
  await button(page, "Try again").click()
  await button(page, "Next").click()
  await expect(tour).toContainText("2 of 3")
  await button(page, "Remove one apple example").click()
  await expect(tour).toContainText("1 of 2")
  await button(page, "Next").click()
  await expect(tour).toContainText("3 of 3")
  expect(
    await tour.evaluate((el) => el.scrollWidth - el.clientWidth)
  ).toBeLessThanOrEqual(1)
  await button(page, "Back").click()
  await button(page, "Next").click()
  await button(page, "Start playing").click()
  await expect(tour).toBeHidden()
  await button(page, "key 33%").click()
  await button(page, "How it works").click()
  await button(page, "Replay tour").click()
  await expect(tour).toContainText("1 of 3")
  await page.keyboard.press("Escape")
  await expect(tour).toBeHidden()
  await expect(page.locator(".story-text")).toContainText("found a key")
  await page.reload()
  await button(page, "Settings").click()
  await button(page, "Done").click()
  await expect(tour).toBeHidden()
})

test("skipping the tour on the first visit persists", async ({ page }) => {
  await page.goto("/")
  await button(page, "Skip tour").click()
  await page.reload()
  await button(page, "How it works").click()
  await button(page, "Got it").click()
  await expect(button(page, "Skip tour")).toBeHidden()
})

for (const url of ["/", offline]) {
  test(`Accurate trains, saves and reloads on ${url === "/" ? "the website" : "the offline page"} without a server request`, async ({
    page,
  }, info) => {
    await page.goto(url)
    await button(page, "Skip tour").click()
    await tab(page, "Teach").click()
    await button(page, "Training options").click()
    await button(page, "Accurate").click()
    await expect(button(page, "32")).toHaveAttribute("aria-pressed", "true")
    const requests: string[] = []
    page.on("request", (request) => {
      if (/^https?:/.test(request.url())) requests.push(request.url())
    })
    const input = page.getByLabel("Your examples")
    await input.fill("The blue robot collects shells.\n".repeat(200))
    await button(page, "Teach & play").click()
    await button(page, "Stop").click()
    await expect(input).toBeEditable()
    const examples =
      "The blue robot collects shells.\nThe red robot collects stars.\nThe blue robot collects shells."
    await input.fill(examples)
    await button(page, "3").click()
    await button(page, "Teach & play").click()
    await expect(
      button(page, "My words").or(page.getByRole("alert"))
    ).toBeVisible({ timeout: 12000 })
    await expect(page.getByRole("alert")).toHaveCount(0)
    await button(page, /^collects /).click()
    await expect(button(page, /^shells /)).toBeVisible()
    await tab(page, "Teach").click()
    const download = page.waitForEvent("download")
    await button(page, "Save model").click()
    const path = info.outputPath("browser.tinylm")
    await (await download).saveAs(path)
    const { readFile } = await import("node:fs/promises")
    const file = await readFile(path)
    expect(file.subarray(0, 8).toString()).toBe("TINYLM01")
    const header = JSON.parse(
      file.subarray(12, 12 + file.readUInt32LE(8)).toString()
    )
    expect(header.losses.at(-1)).toBeLessThan(header.losses[0] * 0.5)
    expect(header.contextLength).toBe(3)
    expect(header.members).toEqual([{ type: "gru", width: 64 }])
    await input.fill("different")
    await input.fill(examples)
    const chooser = page.waitForEvent("filechooser")
    await button(page, "Import file").click()
    await (await chooser).setFiles(path)
    await expect(button(page, "My words")).toBeVisible()
    await tab(page, "Test").click()
    await expect(page.getByText("Accurate · 3-token memory")).toBeVisible()
    expect(requests).toEqual([])
  })
}
