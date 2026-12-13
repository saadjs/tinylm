import { act, render, screen, within, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { createAgent } from "@ui-sdk/react/agent"
import { settle } from "@ui-sdk/core/testing"
import { beforeEach, expect, test } from "vitest"
import { Playground } from "@/components/playground"

beforeEach(() => {
  localStorage.setItem("tinylm.tourDismissed", "1")
})

const agent = createAgent()
function controls() {
  const items = agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component !== "more")
  for (const item of items) {
    if (item.component === "closed") expect(item.closed).toBeTruthy()
    else
      expect(
        item.label,
        `${item.component} ${item.ref} has no name`
      ).toBeTruthy()
  }
  return items
}
const button = (name: string | RegExp) => screen.getByRole("button", { name })
const tab = (name: string) => screen.getByRole("tab", { name })

test("the UI SDK bridge can discover the controls and change the story", async () => {
  render(<Playground />)
  await act(async () => {
    await settle()
  })
  const labels = controls().map((entry) => entry.label)
  expect(labels).toEqual(
    expect.arrayContaining([
      "Activities",
      "Surprise me",
      "New start",
      "Auto-write",
      "Undo",
      "Why these?",
      "Edit story",
      "Settings",
      "How it works",
      "Forest tales",
      "key 33%",
    ])
  )
  await act(async () => {
    const result = await agent.act({
      steps: [{ ref: "New start", action: "press" }],
    })
    expect(result.ok, result.error?.message).toBe(true)
  })
  expect(screen.getAllByText("Inside the tree was a").length).toBeGreaterThan(0)
  await act(async () => {
    const result = await agent.act({
      steps: [{ ref: "Undo", action: "press" }],
    })
    expect(result.ok, result.error?.message).toBe(true)
  })
  expect(button(/key 33%/)).toBeTruthy()
})

test("a choice changes the sentence, the explanation and the next five cards", async () => {
  const user = userEvent.setup()
  render(<Playground />)
  const key = button("key 33%")
  expect(key.getAttribute("aria-disabled")).toBeNull()
  expect(button("Undo").hasAttribute("disabled")).toBe(true)
  await user.click(button("Why these?"))
  expect(screen.getByText(/10 out of 27/)).toBeTruthy()
  await user.click(
    within(screen.getByRole("dialog")).getByRole("button", { name: "mushroom" })
  )
  expect(screen.getByText(/7 out of 27/)).toBeTruthy()
  await user.keyboard("{Escape}")
  await waitFor(() => expect(document.activeElement).toBe(button("Why these?")))
  key.focus()
  await user.keyboard("{Enter}")
  expect(screen.getByText("key").parentElement?.textContent).toBe(
    "The little fox found a key"
  )
  expect(document.activeElement).toBe(button(/^to /))
  await user.click(button("Undo"))
  expect(button(/^key /)).toBeTruthy()
})

test("the active lesson trains in the tab and keeps its text private from the agent", async () => {
  const user = userEvent.setup()
  render(<Playground />)
  await user.click(tab("Teach"))
  const input = screen.getByRole("textbox", { name: "Your examples" })
  const text = "Little bears dance.\nLittle bears dance.\nLittle bears read."
  await user.click(input)
  await user.paste(text)
  expect(JSON.stringify(controls())).not.toContain("Little bears")
  await user.click(button("Teach & play"))
  await screen.findByRole("button", { name: "My words" })
  expect(button(/^dance /)).toBeTruthy()
  await user.click(tab("Teach"))
  expect(screen.getByDisplayValue(/Little bears dance/)).toBe(input)
  await user.click(tab("Play"))
  await user.click(button("My words"))
  await user.click(button("Ocean wonders"))
  expect(button(/^shell /)).toBeTruthy()
  await user.click(button("Ocean wonders"))
  await user.click(button("My words"))
  expect(button(/^dance /)).toBeTruthy()
})

test("test scores use new examples and comparison leaves the active story alone", async () => {
  const user = userEvent.setup()
  render(<Playground />)
  await user.click(tab("Test"))
  await user.click(button("Try an example"))
  await user.click(button("Run test"))
  await screen.findByText(/guesses right/)
  await user.click(button("Replay the first line"))
  expect(screen.getByText("door")).toBeTruthy()
  await user.click(button("Next guess"))
  expect(screen.getByText(/A secret door/)).toBeTruthy()
  await user.click(button("Compare memory"))
  const table = await screen.findByRole("table", { name: "Accuracy by memory" })
  expect(within(table).getAllByRole("row")).toHaveLength(5)
  await user.click(tab("Play"))
  expect(button("key 33%")).toBeTruthy()
})
