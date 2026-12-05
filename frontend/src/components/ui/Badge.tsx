import type { ReactNode } from "react";

interface BadgeProps {
  variant?: "burgundy" | "cream" | "sage" | "neutral" | "success" | "warning" | "danger";
  children: ReactNode;
  title?: string;
  className?: string;
}

export function Badge({ variant = "neutral", children, title, className = "" }: BadgeProps) {
  const styles: Record<NonNullable<BadgeProps["variant"]>, string> = {
    burgundy: "bg-[#590907]/10 text-[#590907] border-[#590907]/20",
    cream: "bg-[#E8D2B5]/65 text-[#292522] border-[#E4DACE]",
    sage: "bg-[#A5A79B]/22 text-[#292522] border-[#A5A79B]/40",
    neutral: "bg-[#F7F3EC] text-[#827A70] border-[#E4DACE]",
    success: "bg-emerald-900/8 text-emerald-900 border-emerald-800/20",
    warning: "bg-amber-900/8 text-amber-900 border-amber-800/20",
    danger: "bg-[#590907]/12 text-[#590907] border-[#590907]/25",
  };

  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border ${styles[variant]} ${className}`}
    >
      {children}
    </span>
  );
}
