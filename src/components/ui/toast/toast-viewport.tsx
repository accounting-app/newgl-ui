"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AlertCircle, CheckCircle2, Info } from "lucide-react";
import type { ToastItem, ToastVariant } from "@/components/ui/toast/toast-context";

const VARIANT_ICON: Record<ToastVariant, typeof CheckCircle2> = {
  success: CheckCircle2,
  error: AlertCircle,
  info: Info
};

const VARIANT_CLASSES: Record<ToastVariant, string> = {
  success: "border-[var(--color-positive-border)] text-[var(--color-positive)]",
  error: "border-[var(--color-negative-border)] text-[var(--color-negative)]",
  info: "border-[var(--color-info-border)] text-[var(--color-info)]"
};

// Error toasts need an assertive announcement (role="alert") -- success/info
// are fine as a polite "status" update that doesn't interrupt.
const VARIANT_ROLE: Record<ToastVariant, "status" | "alert"> = {
  success: "status",
  error: "alert",
  info: "status"
};

type ToastViewportProps = {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
};

export function ToastViewport({ toasts, onDismiss }: ToastViewportProps) {
  const [mounted, setMounted] = useState(false);

  // Portal target only exists client-side -- avoids an SSR/hydration mismatch.
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;

  return createPortal(
    <div className="pointer-events-none fixed left-1/2 top-2 z-[100] flex w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 flex-col gap-2">
      {toasts.map((item) => {
        const Icon = VARIANT_ICON[item.variant];
        return (
          <div
            key={item.id}
            role={VARIANT_ROLE[item.variant]}
            className={`pointer-events-auto flex items-start gap-2.5 rounded border bg-[var(--color-container-background-primary)] p-3 shadow-lg ${VARIANT_CLASSES[item.variant]}`}
          >
            <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-[var(--color-text-global)]">{item.title}</p>
              {item.description ? (
                <p className="mt-0.5 text-xs text-[var(--color-text-primary)]">{item.description}</p>
              ) : null}
            </div>
            {item.action ? (
              <button
                type="button"
                onClick={() => {
                  onDismiss(item.id);
                  item.action?.onClick();
                }}
                className="shrink-0 text-xs font-semibold text-[var(--color-link-action)] hover:underline"
              >
                {item.action.label}
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => onDismiss(item.id)}
              className="shrink-0 text-xs font-semibold text-[var(--color-link-action)] hover:underline"
            >
              Close
            </button>
          </div>
        );
      })}
    </div>,
    document.body
  );
}
