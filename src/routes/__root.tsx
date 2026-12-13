import { HeadContent, Scripts, createRootRoute } from "@tanstack/react-router"
import appCss from "../styles.css?url"
import icon from "../assets/mark.svg?inline"

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "TinyLM · What comes next?" },
      {
        name: "description",
        content:
          "Build a story one word at a time, teach a tiny language model, and see what it guesses next.",
      },
    ],
    links: [
      { rel: "icon", type: "image/svg+xml", href: icon },
      { rel: "stylesheet", href: appCss },
    ],
  }),
  notFoundComponent: () => (
    <main className="not-found">
      <h1>We lost the page.</h1>
      <a href="/">Back to the story</a>
    </main>
  ),
  shellComponent: RootDocument,
})

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  )
}
