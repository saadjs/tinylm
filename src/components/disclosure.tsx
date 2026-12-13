import type { ReactNode } from "react"
import { ChevronDown } from "lucide-react"
import { cn } from "cn"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "./ui/collapsible"

interface DisclosureProps {
  title: string
  children: ReactNode
  lined?: boolean
  open?: boolean
  onOpenChange?: (open: boolean) => void
}
export function Disclosure({
  title,
  children,
  lined = false,
  ...state
}: DisclosureProps) {
  return (
    <Collapsible {...state} className={cn("disclosure", lined && "options")}>
      <CollapsibleTrigger>
        {title}
        <ChevronDown aria-hidden />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="reveal">{children}</div>
      </CollapsibleContent>
    </Collapsible>
  )
}
