import { test, expect } from "@playwright/test"

test("Accurate trains and scores a 32-token model by touch", async ({
  page,
}) => {
  const tap = async (name: string, role: "button" | "tab" = "button") => {
    const control = page.getByRole(role, { name, exact: true })
    await control.tap()
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      ),
      name
    ).toBe(true)
  }

  await page.goto("/")
  await tap("Skip tour")
  await tap("Teach", "tab")
  await tap("Training options")
  await tap("Accurate")
  await tap("Use Forest tales examples")
  await tap("Teach & play")
  await expect(page.getByRole("button", { name: "My words" })).toBeVisible({
    timeout: 15000,
  })
  await expect(page.getByRole("button", { name: /^found / })).toBeVisible()
  await tap("Test", "tab")
  await expect(page.getByText("Accurate · 32-token memory")).toBeVisible()
  await page.getByLabel("Test text").fill("The little fox found a map.")
  await tap("Run test")
  await expect(page.getByText(/guesses right/)).toBeVisible()
  await tap("Teach", "tab")
  await tap("See the learning curve")
  await expect(page.getByText("Learned numbers")).toBeVisible()
  await expect(page.getByRole("button", { name: "Save model" })).toBeEnabled()
  await tap("Play with my words")
})
