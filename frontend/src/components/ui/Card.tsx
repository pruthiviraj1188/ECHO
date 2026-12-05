import type { HTMLAttributes, ReactNode } from "react";

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
  tone?: "default" | "cream" | "sage";
  padding?: "none" | "sm" | "md" | "lg";
  children: ReactNode;
}

export function Card({
  interactive = false,
  tone = "default",
  padding = "md",
  className = "",
  children,
  ...props
}: CardProps) {
  const tones = {
    default: "",
    cream: "!bg-[#E8D2B5]/30 !border-[#E4DACE]",
    sage: "!bg-[#A5A79B]/14 !border-[#A5A79B]/35",
  };
  const paddings = {
    none: "",
    sm: "p-4",
    md: "p-6",
    lg: "p-8",
  };
  return (
    <div
      className={`${interactive ? "echo-card-interactive" : "echo-card"} ${tones[tone]} ${paddings[padding]} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  icon,
  title,
  subtitle,
  action,
}: {
  icon?: ReactNode;
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2.5">
        {icon && (
          <div className="h-8 w-8 rounded-xl bg-[#590907]/8 text-[#590907] flex items-center justify-center shrink-0">
            {icon}
          </div>
        )}
        <div>
          <h2 className="text-base font-semibold text-[#292522] tracking-tight">{title}</h2>
          {subtitle && <p className="text-xs text-[#827A70] mt-0.5">{subtitle}</p>}
        </div>
      </div>
      {action && <div>{action}</div>}
    </div>
  );
}
