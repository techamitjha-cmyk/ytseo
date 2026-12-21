import * as React from "react";
import { cn } from "@/lib/utils";

export interface LabelProps extends React.LabelHTMLAttributes<HTMLLabelElement> {}

const Label = React.forwardRef<HTMLLabelElement, LabelProps>(
  ({ className, ...props }, ref) => (
    <label
      ref={ref}
      className={cn(
        "studio-muted block text-xs font-medium uppercase tracking-wider",
        className
      )}
      {...props}
    />
  )
);
Label.displayName = "Label";

export { Label };
