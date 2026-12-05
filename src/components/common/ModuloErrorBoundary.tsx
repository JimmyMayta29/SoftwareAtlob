import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ModuloErrorBoundaryProps {
  moduloTitulo?: string;
  children: React.ReactNode;
}

interface ModuloErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

/**
 * Límite de error por módulo para evitar pantallas en blanco en el escritorio
 * cuando una vista encuentre una excepción inesperada de renderizado.
 */
export class ModuloErrorBoundary extends React.Component<
  ModuloErrorBoundaryProps,
  ModuloErrorBoundaryState
> {
  constructor(props: ModuloErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: unknown): ModuloErrorBoundaryState {
    const msg =
      error instanceof Error
        ? error.message
        : typeof error === 'string'
        ? error
        : 'Error inesperado al renderizar el módulo.';
    return { hasError: true, errorMessage: msg };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[ModuloErrorBoundary]', this.props.moduloTitulo || 'Módulo', error, info.componentStack);
  }

  handleReintentar = (): void => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="h-full w-full flex items-center justify-center p-6 bg-slate-50/40">
          <div className="max-w-lg w-full bg-white rounded-xl border border-slate-200/80 shadow-sm p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-amber-500/10 text-amber-700 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-slate-900">
                  No se pudo mostrar {this.props.moduloTitulo || 'este módulo'}
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Se interceptó un error de visualización para evitar cerrar la ventana. Puede reintentar o seleccionar otro módulo desde la barra superior.
                </p>
              </div>
            </div>

            {this.state.errorMessage && (
              <div className="rounded-lg bg-slate-50 border border-slate-200/70 px-3 py-2 text-[11px] font-mono text-slate-600 break-words">
                {this.state.errorMessage}
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={this.handleReintentar}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reintentar vista
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
