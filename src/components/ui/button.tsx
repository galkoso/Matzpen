import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import { twMerge } from "tailwind-merge"
import { clsx } from "clsx"
import type { ComponentProps } from "react"
const styles = cva("inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 font-semibold transition-colors disabled:opacity-50", {
  variants: { variant: { default: "primary", outline: "outline-btn", ghost: "ghost" } },
  defaultVariants: { variant: "default" },
})
export function Button({ className, asChild, variant, ...props }: ComponentProps<"button"> & VariantProps<typeof styles> & { asChild?: boolean }) {
  const Component = asChild ? Slot : "button"
  return <Component className={twMerge(clsx(styles({ variant }), className))} {...props} />
}
