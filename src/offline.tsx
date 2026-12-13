import { createRoot } from "react-dom/client"
import { Playground } from "./components/playground"
import "./styles.css"

createRoot(document.getElementById("app")!).render(<Playground />)
