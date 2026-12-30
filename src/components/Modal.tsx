import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { useOverlayBackClose } from '../hooks/useAppHistory';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  maxWidthClass = 'max-w-lg',
  children,
}: ModalProps) {
  useOverlayBackClose(open, onClose, 'modal');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-[#2B1B1C]/45 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`w-full ${maxWidthClass} max-h-[90vh] overflow-y-auto rounded-2xl border border-[#E6DAC8] bg-[#FFFDF9] shadow-xl`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#EFE6D8] px-6 py-4">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-[#2B1B1C]">{title}</h2>
            {subtitle ? <p className="mt-0.5 text-sm text-[#6D5B54]">{subtitle}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="shrink-0 rounded-lg p-1.5 text-[#6D5B54] transition-colors hover:bg-[#F3EADD] hover:text-[#2B1B1C]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}
