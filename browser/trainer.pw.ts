import { spawn } from "node:child_process"
import { once } from "node:events"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { expect, test } from "@playwright/test"

test("the local helper trains, saves, reloads and scores a 32-token model", async ({
  page,
}) => {
  const trainer = spawn(
    process.env.TINYLM_PYTHON ?? "../.venv/bin/python",
    ["../server.py", "--no-browser"],
    { stdio: ["ignore", "pipe", "inherit"] }
  )
  try {
    const entry = await Promise.race([
      once(trainer.stdout, "data").then(
        ([data]) =>
          String(data).match(/http:\/\/127\.0\.0\.1:\d+\/[^\s/]+\//)?.[0]
      ),
      once(trainer, "exit").then(() => {
        throw new Error(
          "Set TINYLM_PYTHON to a Python with the trainer dependencies."
        )
      }),
    ])
    if (!entry) throw new Error("No local URL")
    const button = (name: string | RegExp) =>
      page.getByRole("button", { name, exact: typeof name === "string" })
    const tab = (name: string) => page.getByRole("tab", { name })
    const text =
      "The cat likes rain.\nThe cat likes sunshine.\nThe cat likes rain."
    const requests = new Array<string>()
    const errors = new Array<string>()
    page.on("request", (r) => {
      if (r.method() === "POST") requests.push(r.postData() ?? "")
    })
    page.on("pageerror", (err) => errors.push(err.message))
    await page.goto(entry)
    await button("Skip tour").click()
    await tab("Teach").click()
    await expect(page.getByText("Accurate · 32-token memory")).toBeVisible()
    await page.getByLabel("Your examples").fill(text)
    await button("Teach & play").click()
    await expect(button("My words")).toBeVisible({ timeout: 20000 })
    expect(requests).toHaveLength(1)
    expect(Object.keys(JSON.parse(requests[0])).sort()).toEqual([
      "contextLength",
      "digest",
      "stream",
    ])
    expect(requests[0]).not.toContain("cat")
    await expect(button(/^rain /)).toBeVisible()
    await tab("Teach").click()
    const weights = page.waitForEvent("download")
    await button("Save model").click()
    const modelDownload = await weights
    const source = page.waitForEvent("download")
    await button("Save examples").click()
    const textDownload = await source
    const modelFile = test.info().outputPath("model.tinylm")
    const examplesFile = test.info().outputPath("examples.jsonl")
    await modelDownload.saveAs(modelFile)
    await textDownload.saveAs(examplesFile)

    await page.goto(pathToFileURL(resolve("../index.html")).href)
    await button("Skip tour").click()
    await tab("Teach").click()
    const upload = async (files: string[]) => {
      const chooser = page.waitForEvent("filechooser")
      await button("Import file").click()
      await (await chooser).setFiles(files)
    }
    await upload([modelFile])
    await expect(page.getByRole("alert")).toContainText(
      "original training text"
    )
    await page.getByLabel("Your examples").fill("different words")
    await upload([modelFile])
    await expect(page.getByRole("alert")).toContainText("different text")
    await expect(page.getByLabel("Your examples")).toHaveValue(
      "different words"
    )
    await upload([modelFile, examplesFile])
    await expect(button("My words")).toBeVisible()
    await button("Settings").click()
    await expect(button("32")).toHaveAttribute("aria-pressed", "true")
    await button("8").click()
    await button("Done").click()
    await tab("Test").click()
    await expect(page.getByText("Accurate · 8-token memory")).toBeVisible()
    await page.getByLabel("Test text").fill("The cat likes tea.")
    await button("Compare memory").click()
    await expect(page.getByRole("row")).toHaveCount(6)
    await expect(page.getByText("Accurate · 8", { exact: true })).toBeVisible()
    await tab("Teach").click()
    await expect(page.getByText("Accurate · 8 tokens")).toBeVisible()
    await page
      .getByLabel("Your examples")
      .fill("Now I am ready.\nNow I am learning.")
    await expect(button("Teach & play")).toBeEnabled()
    await button("Teach & play").click()
    await expect(button("My words")).toBeVisible()
    await expect(page.locator(".story-text")).toContainText("Now i am", {
      ignoreCase: true,
    })
    expect(requests).toHaveLength(1)
    expect(errors).toEqual([])
  } finally {
    if (trainer.exitCode === null && trainer.kill("SIGINT"))
      await once(trainer, "exit")
  }
})
