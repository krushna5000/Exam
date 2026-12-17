import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const alertVariants = cva(
  "flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-sm",
  {
    variants: {
      variant: {
        default: "border-border bg-zinc-50 text-foreground",
        warning: "border-amber-200 bg-amber-50/80 text-amber-900",
        destructive: "border-red-200 bg-red-50/80 text-red-700",
        info: "border-blue-200 bg-blue-50/80 text-blue-800",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export function Alert({
  className,
  variant,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & VariantProps<typeof alertVariants>) {
  return <div role="alert" className={cn(alertVariants({ variant }), className)} {...props} />;
}
