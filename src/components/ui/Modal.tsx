"use client";

import React, { useId } from "react";
import { useDialogFocus } from "./useDialogFocus";
import { cn } from "@/lib/utils";
import { X } from "lucide-react";

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  children: React.ReactNode;
  maxWidth?: "sm" | "md" | "lg" | "xl" | "2xl";
}

export function Modal({
  isOpen,
  onClose,
  title,
  description,
  children,
  maxWidth = "md",
}: ModalProps) {
  const dialogRef = useDialogFocus(isOpen, onClose);
  const titleId = useId();
  const descriptionId = useId();

  if (!isOpen) return null;

  const maxWidthStyles = {
    sm: "max-w-sm",
    md: "max-w-md",
    lg: "max-w-lg",
    xl: "max-w-xl",
    "2xl": "max-w-2xl",
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-200">
      <div
        className="fixed inset-0 bg-black/80 backdrop-blur-md transition-opacity"
        onClick={onClose}
      />
      <div
        ref={dialogRef}
        role="dialog" aria-modal="true" tabIndex={-1}
        aria-labelledby={title ? titleId : undefined} aria-label={title ? undefined : "Janela de diálogo"}
        aria-describedby={description ? descriptionId : undefined}
        className={cn(
          "relative w-full max-h-[85dvh] overflow-y-auto bg-[#0d0d14] border border-white/15 shadow-2xl shadow-black/80 rounded-3xl p-5 sm:p-8 z-10 transform transition-all text-white",
          maxWidthStyles[maxWidth]
        )}
      >
        <div className="flex items-start justify-between mb-5">
          <div>
            {title && <h3 id={titleId} className="text-xl font-bold text-white tracking-tight">{title}</h3>}
            {description && <p id={descriptionId} className="text-xs text-zinc-400 mt-1 font-normal">{description}</p>}
          </div>
          <button
            aria-label="Fechar janela"
            onClick={onClose}
            className="text-zinc-400 hover:text-white p-1.5 rounded-xl hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div>{children}</div>
      </div>
    </div>
  );
}
