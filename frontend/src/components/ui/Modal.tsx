import { useEffect, type ReactNode } from "react";
import { X, AlertTriangle } from "lucide-react";
import { Button } from "./Button";

interface SideDrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  eyebrow?: string;
  maxWidthClass?: string;
  children: ReactNode;
}

export function SideDrawer({
  open,
  onClose,
  title,
  subtitle,
  eyebrow,
  maxWidthClass = "max-w-xl",
  children,
}: SideDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={title}>
      <div
        className="fixed inset-0 bg-[#292522]/30 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
      />
      <div
        className={`relative w-full ${maxWidthClass} bg-[#FCF9F4] border-l border-[#E4DACE] h-full overflow-y-auto p-6 sm:p-7 space-y-6 z-10 animate-drawer-enter`}
        style={{ boxShadow: "var(--shadow-modal)" }}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#E4DACE] pb-4">
          <div className="min-w-0">
            {eyebrow && (
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#590907]">
                {eyebrow}
              </span>
            )}
            <h2 className="font-display text-xl text-[#292522] mt-0.5 leading-snug">{title}</h2>
            {subtitle && <p className="text-xs text-[#827A70] mt-1">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="p-2 rounded-xl text-[#827A70] hover:text-[#292522] hover:bg-[#E8D2B5]/40 transition-colors cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div
        className="fixed inset-0 bg-[#292522]/35 backdrop-blur-[2px]"
        onClick={onCancel}
      />
      <div
        className="relative w-full max-w-md bg-[#FCF9F4] border border-[#E4DACE] rounded-2xl p-6 space-y-5 z-10 animate-modal-enter"
        style={{ boxShadow: "var(--shadow-modal)" }}
      >
        <div className="flex items-start gap-3.5">
          <div className="h-10 w-10 rounded-xl bg-[#590907]/10 text-[#590907] flex items-center justify-center shrink-0">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-semibold text-[#292522]">{title}</h3>
            <p className="text-sm text-[#827A70] leading-relaxed">{description}</p>
          </div>
        </div>
        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#E4DACE]">
          <Button type="button" variant="secondary" size="sm" onClick={onCancel} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button type="button" variant="primary" size="sm" onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
