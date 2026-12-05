import type { InputHTMLAttributes, SelectHTMLAttributes, TextareaHTMLAttributes, ReactNode } from "react";

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  icon?: ReactNode;
}

export function Input({ icon, className = "", ...props }: InputProps) {
  if (icon) {
    return (
      <div className="relative flex-1">
        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#827A70]">
          {icon}
        </span>
        <input
          className={`echo-input w-full rounded-xl pl-10 pr-3.5 py-2.5 text-sm ${className}`}
          {...props}
        />
      </div>
    );
  }
  return <input className={`echo-input w-full rounded-xl px-3.5 py-2.5 text-sm ${className}`} {...props} />;
}

export function Textarea({ className = "", ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`echo-input w-full rounded-xl px-3.5 py-2.5 text-sm ${className}`} {...props} />;
}

export function Select({ className = "", children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={`echo-input rounded-xl px-3.5 py-2 text-sm cursor-pointer ${className}`} {...props}>
      {children}
    </select>
  );
}
