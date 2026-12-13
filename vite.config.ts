import { defineConfig, normalizePath } from "vite"
import { tanstackStart } from "@tanstack/react-start/plugin/vite"
import viteReact from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"

const config = defineConfig({
  resolve: { tsconfigPaths: true },
  plugins: [
    tailwindcss(),
    tanstackStart(),
    viteReact(),
    {
      name: "relative-route-paths",
      apply: "build",
      transform(code, id) {
        if (!id.includes("tanstack-start-manifest")) return
        // Keep the build machine's home directory out of the server bundle.
        const root = normalizePath(this.environment.config.root)
        return code.replaceAll(root + "/", "")
      },
    },
  ],
})

export default config
