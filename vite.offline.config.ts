import { createHash } from "node:crypto"
import { existsSync } from "node:fs"
import { readFile, writeFile } from "node:fs/promises"
import { defineConfig } from "vite"
import viteReact from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"
import { viteSingleFile } from "vite-plugin-singlefile"

export default defineConfig({
  resolve: { tsconfigPaths: true },
  publicDir: false,
  build: {
    outDir: ".offline",
    modulePreload: false,
    rolldownOptions: { input: "offline.html" },
  },
  plugins: [
    tailwindcss(),
    viteReact(),
    viteSingleFile(),
    {
      name: "tinylm-offline-page",
      async writeBundle() {
        const html = (await readFile(".offline/offline.html", "utf8")).replace(
          /\r\n?/g,
          "\n"
        )
        const scripts = [
          ...html.matchAll(/<script\b[^>]*>([\s\S]+?)<\/script>/g),
        ]
        if (
          scripts.length !== 1 ||
          !html.includes("APP_SCRIPT_DIGEST") ||
          /<(?:script|link)\b[^>]*(?:src|href)="(?!data:)/.test(html)
        ) {
          throw new Error(
            "Expected one self-contained script and embedded assets."
          )
        }
        const digest = createHash("sha256")
          .update(scripts[0][1])
          .digest("base64")
        const page = html.replace("APP_SCRIPT_DIGEST", digest)
        await writeFile(".offline/offline.html", page)
        if (existsSync("../server.py") && existsSync("../Run TinyLM.command")) {
          await writeFile("../index.html", page)
        }
      },
    },
  ],
})
