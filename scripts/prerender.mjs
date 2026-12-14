import { writeFile } from "node:fs/promises"
import app from "../dist/server/server.js"

const response = await app.fetch(new Request("https://tinylm.saad.sh/"))
if (
  response.status !== 200 ||
  !response.headers.get("content-type")?.includes("text/html")
) {
  throw new Error(`Failed to render the playground (HTTP ${response.status})`)
}
await writeFile(
  new URL("../dist/client/index.html", import.meta.url),
  await response.text()
)
