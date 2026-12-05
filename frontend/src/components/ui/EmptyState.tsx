import type { ReactNode } from "react";

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="echo-card p-10 sm:p-12 text-center flex flex-col items-center justify-center space-y-3">
      <div className="h-11 w-11 rounded-2xl bg-[#E8D2B5]/55 border border-[#E4DACE] text-[#590907] flex items-center justify-center">
        {icon}
      </div>
      <div className="max-w-md space-y-1">
        <p className="text-sm font-semibold text-[#292522]">{title}</p>
        <p className="text-xs text-[#827A70] leading-relaxed">{description}</p>
      </div>
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}
