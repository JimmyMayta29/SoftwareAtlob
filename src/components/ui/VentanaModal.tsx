import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

export interface VentanaModalProps {
  isOpen?: boolean;
  abierto?: boolean;
  onClose?: () => void;
  onCerrar?: () => void;
  titulo: string;
  subtitulo?: string;
  ancho?: 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  children: React.ReactNode;
  footer?: React.ReactNode;
}

const ANCHO_CLASES: Record<NonNullable<VentanaModalProps['ancho']>, string> = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
  '2xl': 'max-w-6xl',
};

export const VentanaModal: React.FC<VentanaModalProps> = ({
  isOpen,
  abierto,
  onClose,
  onCerrar,
  titulo,
  subtitulo,
  ancho = 'lg',
  children,
  footer,
}) => {
  const visible = Boolean(isOpen ?? abierto);
  const handleClose = onClose || onCerrar || (() => {});

  useEffect(() => {
    if (!visible) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        handleClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [visible, handleClose]);

  if (!visible) return null;

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={titulo}
      className="ui-modal-overlay fixed inset-0 z-[100] bg-black/40 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5 select-none"
    >
      <div
        className={`w-full ${ANCHO_CLASES[ancho]} bg-[#FFFFFF] border border-black/[0.08] shadow-2xl flex flex-col max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-xl`}
      >
        {/* Barra de título sticky: siempre visible durante el scroll */}
        <div className="sticky top-0 z-20 shrink-0 flex items-center justify-between px-5 py-3.5 bg-white/95 backdrop-blur-md text-[#1D1D1F] border-b border-black/[0.08]">
          <div className="flex items-center gap-2.5 truncate min-w-0">
            <h2 className="text-[14px] font-medium tracking-[-0.01em] truncate">{titulo}</h2>
            {subtitulo && (
              <span className="text-[12px] text-[#6E6E73] font-normal truncate">
                — {subtitulo}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Cerrar ventana"
            title="Cerrar [Esc]"
            className="p-1.5 rounded-md flex items-center justify-center text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-black/[0.05] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" strokeWidth={1.6} />
          </button>
        </div>

        {/* Cuerpo de la ventana con respiro */}
        <div className="p-5 flex-1 min-h-0 text-[12.5px] text-[#1D1D1F] select-text bg-[#FFFFFF]">
          {children}
        </div>

        {/* Pie de ventana sticky opcional */}
        {footer && (
          <div className="sticky bottom-0 z-10 shrink-0 px-5 py-3 bg-white/95 backdrop-blur-md border-t border-black/[0.08] flex items-center justify-end gap-2">
            {footer}
          </div>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
