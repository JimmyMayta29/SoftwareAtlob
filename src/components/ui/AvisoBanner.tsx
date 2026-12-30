import React from 'react';
import { mensajeUsuario } from '../../utils/mensajeUsuario';
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react';

export type VarianteAvisoBanner = 'info' | 'aviso' | 'error' | 'exito';

export interface AvisoBannerProps {
  variante?: VarianteAvisoBanner;
  titulo?: string;
  children: React.ReactNode;
  accion?: React.ReactNode;
  className?: string;
  role?: 'status' | 'alert';
}

const ESTILOS_VARIANTE: Record<VarianteAvisoBanner, { fondo: string; texto: string; icono: React.ComponentType<any> }> = {
  info: {
    fondo: 'bg-black/[0.03]',
    texto: 'text-[#1D1D1F]',
    icono: Info,
  },
  aviso: {
    fondo: 'bg-amber-500/[0.09]',
    texto: 'text-amber-950',
    icono: AlertTriangle,
  },
  error: {
    fondo: 'bg-red-500/[0.08]',
    texto: 'text-red-900',
    icono: AlertCircle,
  },
  exito: {
    fondo: 'bg-emerald-500/[0.08]',
    texto: 'text-emerald-950',
    icono: CheckCircle2,
  },
};

export const AvisoBanner: React.FC<AvisoBannerProps> = ({
  variante = 'info',
  titulo,
  children,
  accion,
  className = '',
  role,
}) => {
  const { fondo, texto, icono: Icono } = ESTILOS_VARIANTE[variante];
  const rolFinal = role ?? (variante === 'error' ? 'alert' : 'status');

  return (
    <div
      role={rolFinal}
      className={`w-full px-4 py-2.5 ${fondo} ${texto} border-b border-black/[0.06] flex flex-wrap items-center justify-between gap-3 text-[12px] leading-relaxed ${className}`}
    >
      <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
        <Icono className="w-4 h-4 shrink-0 opacity-80 mt-0.5 sm:mt-0" strokeWidth={1.7} />
        <div className="min-w-0">
          {titulo && <span className="font-medium mr-1.5">{mensajeUsuario(titulo)}</span>}
          <span className="font-normal">{React.Children.map(children, child => typeof child === 'string' ? mensajeUsuario(child) : child)}</span>
        </div>
      </div>
      {accion && <div className="shrink-0 flex items-center gap-2">{accion}</div>}
    </div>
  );
};
