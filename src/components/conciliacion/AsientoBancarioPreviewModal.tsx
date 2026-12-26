import { SelectorEmergente } from '../ui/SelectorEmergente';
import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  FileSpreadsheet,
  Settings,
  ShieldAlert,
} from 'lucide-react';
import {
  TIPOS_OPERACION_PLANTILLA_V2,
  type ConfigConciliacionV2,
  type CuentaBancariaV2,
  type PartidaExtractoV2,
  type PlantillaAsientoV2,
  type PreviewAsientoConciliacionV2,
  type PrevisualizarAsientoLineaInput,
  type TipoOperacionPlantillaV2,
} from '../../api/conciliacionV2Api';
import {
  extraerMensajeErrorConciliacion,
  useCuentasContablesDisponiblesV2,
  useGenerarAsientoLineaV2,
  usePlantillasAsientoV2,
  usePrevisualizarAsientoLineaV2,
} from '../../hooks/useConciliacionV2';
import { VentanaModal } from '../ui/VentanaModal';
import { aCentavos, formatearMonedaExacta } from './conciliacionUtils';

export interface AsientoBancarioPreviewModalProps {
  abierto: boolean;
  onCerrar: () => void;
  empresaId: string;
  cuenta: CuentaBancariaV2 | null;
  periodo: string;
  linea: PartidaExtractoV2 | null;
  config?: ConfigConciliacionV2;
  puedeOperar?: boolean;
  esAdministrador: boolean;
  onAbrirConfiguracion: () => void;
}

const ETIQUETAS_TIPO_OPERACION: Record<TipoOperacionPlantillaV2, string> = {
  ITF: 'ITF (Imp. Transacciones Financieras)',
  COMISION: 'Comisión / Portes Bancarios',
  MANTENIMIENTO: 'Mantenimiento de Cuenta',
  INTERES_GASTO: 'Intereses Financieros (Gasto)',
  INTERES_INGRESO: 'Intereses Ganados (Ingreso)',
  DIFERENCIA_CAMBIO_GANANCIA: 'Diferencia de Cambio (Ganancia)',
  DIFERENCIA_CAMBIO_PERDIDA: 'Diferencia de Cambio (Pérdida)',
  OTRO: 'Otro Ajuste / Gasto / Ingreso',
};

function tipoOperacionInicialDesdeLinea(linea: PartidaExtractoV2): TipoOperacionPlantillaV2 {
  const esAbono = aCentavos(linea.monto) > 0;
  switch (linea.tipoClasificacion) {
    case 'ITF':
      return 'ITF';
    case 'COMISION_BANCARIA':
      return 'COMISION';
    case 'MANTENIMIENTO':
      return 'MANTENIMIENTO';
    case 'INTERES_GASTO':
      return 'INTERES_GASTO';
    case 'INTERES_INGRESO':
      return 'INTERES_INGRESO';
    default:
      return esAbono ? 'INTERES_INGRESO' : 'COMISION';
  }
}

function esTipoCompatibleConSentido(
  tipo: TipoOperacionPlantillaV2,
  esAbono: boolean
): boolean {
  if (tipo === 'INTERES_INGRESO' || tipo === 'DIFERENCIA_CAMBIO_GANANCIA') {
    return esAbono;
  }
  if (
    tipo === 'ITF' ||
    tipo === 'COMISION' ||
    tipo === 'MANTENIMIENTO' ||
    tipo === 'INTERES_GASTO' ||
    tipo === 'DIFERENCIA_CAMBIO_PERDIDA'
  ) {
    return !esAbono;
  }
  return true;
}

function esErrorFaltaCuentaInteresIngreso(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const anyErr = err as {
    message?: string;
    response?: { data?: { code?: string; error?: string; details?: { code?: string } } };
  };
  const code = anyErr.response?.data?.code ?? anyErr.response?.data?.details?.code;
  if (code === 'CUENTA_INTERES_INGRESO_NO_CONFIGURADA') return true;
  const msg = `${anyErr.message ?? ''} ${anyErr.response?.data?.error ?? ''}`;
  return /cuentaInteresIngresoCodigo|CUENTA_INTERES_INGRESO_NO_CONFIGURADA/i.test(msg);
}

export const AsientoBancarioPreviewModal: React.FC<AsientoBancarioPreviewModalProps> = ({
  abierto,
  onCerrar,
  empresaId,
  cuenta,
  periodo,
  linea,
  config,
  puedeOperar = true,
  esAdministrador,
  onAbrirConfiguracion,
}) => {
  const moneda = cuenta?.moneda === 'USD' ? 'USD' : 'PEN';
  const montoCentavos = linea ? aCentavos(linea.monto) : 0;
  const esAbono = montoCentavos > 0;

  const [plantillaId, setPlantillaId] = useState<string>('');
  const [tipoOperacion, setTipoOperacion] = useState<TipoOperacionPlantillaV2>('COMISION');
  const [cuentaContrapartidaCodigo, setCuentaContrapartidaCodigo] = useState<string>('');
  const [subdiarioCodigo, setSubdiarioCodigo] = useState<string>('05');
  const [glosa, setGlosa] = useState<string>('');
  const [tipoCambio, setTipoCambio] = useState<string>('');
  const [preview, setPreview] = useState<PreviewAsientoConciliacionV2 | null>(null);
  const [errorPreview, setErrorPreview] = useState<string | null>(null);
  const [faltaCuentaInteresIngreso, setFaltaCuentaInteresIngreso] = useState(false);

  const plantillasQuery = usePlantillasAsientoV2(empresaId, abierto);
  const cuentasContablesQuery = useCuentasContablesDisponiblesV2(empresaId, abierto);
  const previewMutation = usePrevisualizarAsientoLineaV2(empresaId);
  const generarMutation = useGenerarAsientoLineaV2(empresaId);

  const plantillasActivas = useMemo(
    () =>
      (plantillasQuery.data ?? []).filter(
        (p) => p.activo && esTipoCompatibleConSentido(p.tipoOperacion, esAbono)
      ),
    [plantillasQuery.data, esAbono]
  );

  // Reinicializar al abrir para una línea
  useEffect(() => {
    if (!abierto || !linea) return;
    const tipoInicial = tipoOperacionInicialDesdeLinea(linea);
    setPlantillaId('');
    setTipoOperacion(tipoInicial);
    setCuentaContrapartidaCodigo('');
    setSubdiarioCodigo('05');
    setGlosa('');
    setTipoCambio('');
    setPreview(null);
    setErrorPreview(null);
    setFaltaCuentaInteresIngreso(false);
    previewMutation.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto, linea]);

  // Seleccionar automáticamente plantilla del sistema acorde cuando cargan plantillas
  useEffect(() => {
    if (!abierto || !linea || plantillaId || plantillasActivas.length === 0) return;
    const match = plantillasActivas.find((p) => p.tipoOperacion === tipoOperacion);
    if (match) {
      setPlantillaId(match.id);
      setSubdiarioCodigo(match.subdiarioCodigo || '05');
    }
  }, [abierto, linea, plantillaId, plantillasActivas, tipoOperacion]);

  const plantillaSeleccionada: PlantillaAsientoV2 | null = useMemo(
    () => plantillasActivas.find((p) => p.id === plantillaId) ?? null,
    [plantillasActivas, plantillaId]
  );

  const cuentaConfigSugerida = useMemo(() => {
    switch (tipoOperacion) {
      case 'ITF':
        return config?.cuentaItfCodigo ?? '6412';
      case 'COMISION':
      case 'MANTENIMIENTO':
        return config?.cuentaComisionCodigo ?? '6391';
      case 'INTERES_GASTO':
        return config?.cuentaInteresGastoCodigo ?? '67311';
      case 'INTERES_INGRESO':
        return config?.cuentaInteresIngresoCodigo ?? null;
      case 'DIFERENCIA_CAMBIO_GANANCIA':
        return '776';
      case 'DIFERENCIA_CAMBIO_PERDIDA':
        return '676';
      default:
        return null;
    }
  }, [tipoOperacion, config]);

  const alertaFaltaInteresProactiva =
    tipoOperacion === 'INTERES_INGRESO' &&
    !config?.cuentaInteresIngresoCodigo &&
    !plantillaSeleccionada?.cuentaContrapartidaCodigo &&
    !cuentaContrapartidaCodigo.trim();

  const invalidarPreview = () => {
    setPreview(null);
    setErrorPreview(null);
    setFaltaCuentaInteresIngreso(false);
  };

  const handleSeleccionarPlantilla = (id: string) => {
    setPlantillaId(id);
    const pl = plantillasActivas.find((p) => p.id === id);
    if (pl) {
      setTipoOperacion(pl.tipoOperacion);
      setSubdiarioCodigo(pl.subdiarioCodigo || '05');
      setCuentaContrapartidaCodigo(pl.cuentaContrapartidaCodigo ?? '');
    }
    invalidarPreview();
  };

  const construirPayloadPreview = (): PrevisualizarAsientoLineaInput | null => {
    if (!linea || !cuenta) return null;
    let tcNum: number | undefined;
    if (tipoCambio.trim()) {
      const parsed = Number(tipoCambio.trim());
      if (!Number.isFinite(parsed) || parsed <= 0) {
        setErrorPreview('El tipo de cambio debe ser mayor a cero.');
        return null;
      }
      tcNum = parsed;
    }
    return {
      cuentaFinancieraId: cuenta.id,
      periodo,
      extractoLineaId: linea.id,
      ...(plantillaId ? { plantillaId } : {}),
      tipoOperacion,
      ...(cuentaContrapartidaCodigo.trim()
        ? { cuentaContrapartidaCodigo: cuentaContrapartidaCodigo.trim() }
        : {}),
      ...(subdiarioCodigo.trim() ? { subdiarioCodigo: subdiarioCodigo.trim() } : {}),
      ...(glosa.trim() ? { glosa: glosa.trim() } : {}),
      ...(tcNum !== undefined ? { tipoCambio: tcNum } : {}),
    };
  };

  const handlePrevisualizar = async () => {
    if (!puedeOperar) return;
    const payload = construirPayloadPreview();
    if (!payload || previewMutation.isPending) return;
    setErrorPreview(null);
    setFaltaCuentaInteresIngreso(false);

    try {
      const res = await previewMutation.mutateAsync(payload);
      setPreview(res);
    } catch (err) {
      setPreview(null);
      setFaltaCuentaInteresIngreso(esErrorFaltaCuentaInteresIngreso(err));
      setErrorPreview(
        extraerMensajeErrorConciliacion(
          err,
          'No se pudo generar la vista previa del asiento contable.'
        )
      );
    }
  };

  const handleContabilizarYConciliar = async () => {
    if (!preview || !preview.cuadrado || !puedeOperar || generarMutation.isPending) return;
    const basePayload = construirPayloadPreview();
    if (!basePayload) return;

    try {
      await generarMutation.mutateAsync({
        ...basePayload,
        confirmadoVistaPrevia: true,
        hashVistaPrevia: preview.hashVistaPrevia,
      });
      onCerrar();
    } catch {
      // Notificado por toast en useGenerarAsientoLineaV2
    }
  };

  const mostrarBannerInteresIngreso =
    alertaFaltaInteresProactiva || faltaCuentaInteresIngreso;

  const observacionPrevia = linea?.observacionConciliacion?.trim() || '';

  const puedeGenerar = Boolean(
    puedeOperar &&
      preview &&
      preview.cuadrado &&
      !previewMutation.isPending &&
      !generarMutation.isPending
  );

  return (
    <VentanaModal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo="Vista Previa y Generación de Asiento Bancario"
      subtitulo={
        linea
          ? `${linea.fecha} · ${formatearMonedaExacta(linea.monto, moneda)}`
          : undefined
      }
      ancho="xl"
      footer={
        <>
          <button
            type="button"
            onClick={onCerrar}
            disabled={generarMutation.isPending}
            className="h-7 px-3 bg-[#FFFFFF] hover:bg-black/[0.04] text-[#1D1D1F] border border-black/[0.10] text-[11px] cursor-pointer rounded-md"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => void handlePrevisualizar()}
            disabled={!puedeOperar || !linea || !cuenta || previewMutation.isPending || generarMutation.isPending}
            title={
              !puedeOperar
                ? 'Solo lectura: su rol o el estado de la conciliación no permite operar'
                : 'Generar vista previa contable del asiento'
            }
            className="h-7 px-3 bg-[#FFFFFF] hover:bg-black/[0.04] text-[#1D1D1F] border border-black/[0.10] text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed rounded-md"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>
              {previewMutation.isPending ? 'Generando Vista Previa...' : 'Previsualizar Asiento'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => void handleContabilizarYConciliar()}
            disabled={!puedeGenerar}
            title={
              !puedeOperar
                ? 'Solo lectura: no tiene permisos para contabilizar ni conciliar'
                : !preview
                ? 'Debe ejecutar Vista Previa obligatoria antes de contabilizar'
                : !preview.cuadrado
                ? 'El asiento previsualizado no está cuadrado'
                : 'Contabilizar asiento y conciliar partida'
            }
            className="h-7 px-3 bg-[#1D1D1F] hover:bg-[#323236] disabled:bg-[#E5E7EB] disabled:text-[#9CA3AF] text-[#FFFFFF] border border-[#1D1D1F] disabled:border-[#CBD5E1] text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed rounded-md"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>
              {generarMutation.isPending ? 'Contabilizando...' : 'Contabilizar y Conciliar'}
            </span>
          </button>
        </>
      }
    >
      {linea && (
        <div className="space-y-3">
          {/* Resumen de línea bancaria */}
          <div className="p-2.5 bg-[#FFFFFF] border border-black/[0.10] flex flex-wrap items-center justify-between gap-2 text-[11px] rounded-md">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="px-1.5 py-0.5 text-[10px] font-semibold border bg-[#FFFFFF] text-[#1D1D1F] border-black/[0.10] rounded-md">
                  {esAbono ? 'ABONO BANCARIO' : 'CARGO BANCARIO'}
                </span>
                <span className="font-mono text-[#6E6E73]">{linea.fecha}</span>
                {linea.tipoClasificacion && (
                  <span className="px-1.5 py-0 bg-[#FFFFFF] border border-black/[0.10] text-[10px] font-semibold text-[#1D1D1F] rounded-md">
                    {linea.tipoClasificacion}
                  </span>
                )}
                {linea.referencia && (
                  <span className="font-mono text-[#1D1D1F]">Ref: {linea.referencia}</span>
                )}
              </div>
              <div className="mt-1 font-medium text-[#1D1D1F]">{linea.descripcion}</div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-[10px] text-[#6E6E73] uppercase">Monto Extracto</div>
              <div className="font-mono font-bold text-[14px] text-[#1D1D1F] tabular-nums">
                {formatearMonedaExacta(linea.monto, moneda)}
              </div>
            </div>
          </div>

          {!puedeOperar && (
            <div className="p-2.5 bg-[#FFFFFF] border border-black/[0.10] text-[#1D1D1F] text-[11px] flex items-start gap-2 rounded-md">
              <ShieldAlert className="w-4 h-4 text-[#1D1D1F] shrink-0 mt-0.5" />
              <span>
                Modo solo lectura: no cuenta con permisos operativos o la conciliación está
                bloqueada. No es posible previsualizar ni contabilizar el asiento.
              </span>
            </div>
          )}

          {observacionPrevia && (
            <div className="p-2.5 bg-[#FFFFFF] border border-black/[0.10] text-[#1D1D1F] text-[11px] flex items-start gap-2 rounded-md">
              <AlertTriangle className="w-4 h-4 text-[#1D1D1F] shrink-0 mt-0.5" />
              <span>
                Esta partida tiene observación de conciliación previa ({observacionPrevia}).
                Verifique en Libros si ya existe un movimiento o asiento registrado antes de crear
                uno nuevo para evitar duplicados.
              </span>
            </div>
          )}

          {/* Alerta obligatoria si falta cuentaInteresIngresoCodigo */}
          {mostrarBannerInteresIngreso && (
            <div className="p-2.5 bg-[#FFFFFF] border border-[#B91C1C] text-[#1D1D1F] text-[11px] flex flex-wrap items-center justify-between gap-2 rounded-md">
              <div className="flex items-start gap-2 flex-1 min-w-[260px]">
                <ShieldAlert className="w-4 h-4 text-[#B91C1C] shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-[#B91C1C]">
                    Falta configurar la Cuenta de Interés Ganado (cuentaInteresIngresoCodigo)
                  </div>
                  <div className="text-[11px] text-[#1D1D1F]">
                    La empresa aún no tiene configurada la cuenta contable para intereses
                    bancarios ganados (sugerencia PCGE:{' '}
                    <code className="font-mono font-bold">
                      {config?.sugerenciaCuentaInteresIngreso || '7793'}
                    </code>
                    ). Configure la cuenta en Configuración V2 o ingrese una cuenta contrapartida
                    explícita abajo.
                  </div>
                </div>
              </div>
              {esAdministrador && (
                <button
                  type="button"
                  onClick={() => {
                    onCerrar();
                    onAbrirConfiguracion();
                  }}
                  className="h-7 px-2.5 bg-[#FFFFFF] hover:bg-black/[0.04] text-[#1D1D1F] border border-black/[0.10] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 rounded-md"
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span>Abrir Configuración V2</span>
                </button>
              )}
            </div>
          )}

          {/* Parámetros de asiento */}
          <div className="p-2.5 bg-[#FFFFFF] border border-black/[0.10] space-y-2.5 rounded-md">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-[#1D1D1F] mb-1">
                  Plantilla de Asiento (Opcional)
                </label>
                <SelectorEmergente
                  value={plantillaId}
                  onChange={(e) => handleSeleccionarPlantilla(e.target.value)}
                  className="w-full h-7 px-2 bg-[#FFFFFF] border border-black/[0.10] text-[11px] text-[#1D1D1F] focus:outline-none rounded-md"
                >
                  <option value="">-- Configuración manual / Por tipo operación --</option>
                  {plantillasActivas.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nombre} ({p.tipoOperacion}
                      {p.cuentaContrapartidaCodigo ? ` · PCGE ${p.cuentaContrapartidaCodigo}` : ''})
                    </option>
                  ))}
                </SelectorEmergente>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#1D1D1F] mb-1">
                  Tipo de Operación Contable *
                </label>
                <SelectorEmergente
                  value={tipoOperacion}
                  onChange={(e) => {
                    setTipoOperacion(e.target.value as TipoOperacionPlantillaV2);
                    setPlantillaId('');
                    invalidarPreview();
                  }}
                  className="w-full h-7 px-2 bg-[#FFFFFF] border border-black/[0.10] text-[11px] text-[#1D1D1F] focus:outline-none rounded-md"
                >
                  {TIPOS_OPERACION_PLANTILLA_V2.map((op) => {
                    const compatible = esTipoCompatibleConSentido(op, esAbono);
                    return (
                      <option key={op} value={op} disabled={!compatible}>
                        {ETIQUETAS_TIPO_OPERACION[op]}
                        {!compatible ? (esAbono ? ' (Solo cargos)' : ' (Solo abonos)') : ''}
                      </option>
                    );
                  })}
                </SelectorEmergente>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
              <div className="md:col-span-2">
                <label className="block text-[11px] font-bold text-[#1D1D1F] mb-1">
                  Cuenta Contrapartida PCGE{' '}
                  {cuentaConfigSugerida ? (
                    <span className="font-normal text-[#6E6E73]">
                      (Default: <code className="font-mono">{cuentaConfigSugerida}</code>)
                    </span>
                  ) : (
                    <span className="text-[#B91C1C]">*</span>
                  )}
                </label>
                <div className="flex gap-1">
                  <input
                    type="text"
                    maxLength={20}
                    value={cuentaContrapartidaCodigo}
                    onChange={(e) => {
                      setCuentaContrapartidaCodigo(e.target.value);
                      invalidarPreview();
                    }}
                    placeholder={
                      cuentaConfigSugerida
                        ? `Auto: ${cuentaConfigSugerida}`
                        : 'Ingrese código PCGE (ej. 6391)'
                    }
                    className="w-32 h-7 px-2 bg-[#FFFFFF] border border-black/[0.10] text-[11px] text-[#1D1D1F] font-mono focus:outline-none rounded-md"
                  />
                  <SelectorEmergente
                    value=""
                    onChange={(e) => {
                      if (e.target.value) {
                        setCuentaContrapartidaCodigo(e.target.value);
                        invalidarPreview();
                      }
                    }}
                    className="flex-1 h-7 px-2 bg-[#FFFFFF] border border-black/[0.10] text-[11px] text-[#1D1D1F] focus:outline-none rounded-md"
                  >
                    <option value="">
                      {cuentasContablesQuery.isLoading
                        ? 'Cargando Plan de Cuentas...'
                        : '-- Seleccionar del Plan de Cuentas --'}
                    </option>
                    {(cuentasContablesQuery.data ?? []).map((pc) => (
                      <option key={pc.id} value={pc.codigo}>
                        {pc.codigo} - {pc.nombre}
                      </option>
                    ))}
                  </SelectorEmergente>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#1D1D1F] mb-1">
                  Subdiario
                </label>
                <input
                  type="text"
                  maxLength={10}
                  value={subdiarioCodigo}
                  onChange={(e) => {
                    setSubdiarioCodigo(e.target.value);
                    invalidarPreview();
                  }}
                  placeholder="05"
                  className="w-full h-7 px-2 bg-[#FFFFFF] border border-black/[0.10] text-[11px] text-[#1D1D1F] font-mono focus:outline-none rounded-md"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#1D1D1F] mb-1">
                  Tipo de Cambio (Opc.)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={tipoCambio}
                  onChange={(e) => {
                    setTipoCambio(e.target.value);
                    invalidarPreview();
                  }}
                  placeholder={moneda === 'USD' ? 'TC SUNAT auto' : '1.000'}
                  className="w-full h-7 px-2 bg-[#FFFFFF] border border-black/[0.10] text-[11px] text-[#1D1D1F] font-mono text-right tabular-nums focus:outline-none rounded-md"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#1D1D1F] mb-1">
                Glosa del Asiento (Opcional — si se omite usa la plantilla)
              </label>
              <input
                type="text"
                maxLength={250}
                value={glosa}
                onChange={(e) => {
                  setGlosa(e.target.value);
                  invalidarPreview();
                }}
                placeholder={
                  plantillaSeleccionada?.glosaPlantilla ||
                  'Ej. Comisión / ITF bancario según extracto'
                }
                className="w-full h-7 px-2 bg-[#FFFFFF] border border-black/[0.10] text-[11px] text-[#1D1D1F] focus:outline-none rounded-md"
              />
            </div>
          </div>

          {errorPreview && (
            <div className="p-2.5 bg-[#FFFFFF] border border-[#B91C1C] text-[#B91C1C] text-[11px] flex items-start gap-2 rounded-md">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorPreview}</span>
            </div>
          )}

          {/* Vista previa obligatoria del asiento */}
          {!preview ? (
            <div className="p-4 bg-[#FFFFFF] border border-dashed border-black/[0.10] text-center text-[11px] text-[#6E6E73] rounded-md">
              Presione <strong>"Previsualizar Asiento"</strong> para validar las cuentas PCGE,
              calcular el Debe / Haber y obtener el hash de verificación antes de contabilizar.
            </div>
          ) : (
            <div className="border border-black/[0.10] bg-[#FFFFFF] rounded-md">
              <div className="px-2.5 py-1.5 bg-[#FFFFFF] text-[#1D1D1F] border-b border-black/[0.08] flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-[11.5px]">Vista Previa del Asiento</span>
                  <span className="font-mono text-[#6E6E73]">Fecha: {preview.fecha}</span>
                  <span className="font-mono text-[#6E6E73]">Subdiario: {preview.subdiarioCodigo}</span>
                  <span className="font-mono text-[#6E6E73]">Moneda: {preview.moneda}</span>
                  <span className="font-mono text-[#6E6E73]">TC: {preview.tipoCambio}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`px-1.5 py-0.5 text-[10px] font-semibold border bg-[#FFFFFF] inline-flex items-center gap-1 rounded-md ${
                      preview.cuadrado
                        ? 'text-[#1D1D1F] border-black/[0.10]'
                        : 'text-[#B91C1C] border-[#B91C1C]'
                    }`}
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    <span>{preview.cuadrado ? 'ASIENTO CUADRADO' : 'DESCUADRADO'}</span>
                  </span>
                  <span
                    title={`Hash verificación: ${preview.hashVistaPrevia}`}
                    className="px-1.5 py-0.5 bg-[#FFFFFF] border border-black/[0.10] font-mono text-[10px] text-[#6E6E73] rounded-md"
                  >
                    Hash: {preview.hashVistaPrevia.slice(0, 12)}…
                  </span>
                </div>
              </div>

              <div className="px-2.5 py-1.5 bg-[#FFFFFF] border-b border-[#E5E7EB] text-[11px] text-[#1D1D1F]">
                <strong>Glosa:</strong> {preview.glosa}
              </div>

              <table className="tabla-densa">
                <thead>
                  <tr className="bg-[#FFFFFF] border-b border-black/[0.08]">
                    <th className="w-10 text-center text-[10.5px] font-bold text-[#1D1D1F] bg-[#FFFFFF]">#</th>
                    <th className="w-24 text-left text-[10.5px] font-bold text-[#1D1D1F] bg-[#FFFFFF]">Cuenta PCGE</th>
                    <th className="text-left text-[10.5px] font-bold text-[#1D1D1F] bg-[#FFFFFF]">Nombre de Cuenta</th>
                    <th className="text-left text-[10.5px] font-bold text-[#1D1D1F] bg-[#FFFFFF]">Glosa Línea</th>
                    <th className="w-28 text-right tabular-nums text-[10.5px] font-bold text-[#1D1D1F] bg-[#FFFFFF]">Debe ({preview.moneda})</th>
                    <th className="w-28 text-right tabular-nums text-[10.5px] font-bold text-[#1D1D1F] bg-[#FFFFFF]">Haber ({preview.moneda})</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.lineas.map((lin) => (
                    <tr
                      key={lin.linea}
                      className="bg-[#FFFFFF] hover:bg-[#F8FAFC] border-b border-[#E5E7EB]"
                    >
                      <td className="text-center font-mono text-[11px] text-[#1D1D1F]">{lin.linea}</td>
                      <td className="font-mono font-bold text-[#1D1D1F] text-[11px]">
                        {lin.cuentaCodigo}
                      </td>
                      <td className="text-[11px] text-[#1D1D1F]">{lin.cuentaNombre}</td>
                      <td className="text-[11px] text-[#6E6E73]">{lin.glosaLinea}</td>
                      <td className="text-right font-mono font-bold text-[11px] text-[#1D1D1F] tabular-nums">
                        {aCentavos(lin.debe) > 0
                          ? formatearMonedaExacta(lin.debe, preview.moneda)
                          : '—'}
                      </td>
                      <td className="text-right font-mono font-bold text-[11px] text-[#1D1D1F] tabular-nums">
                        {aCentavos(lin.haber) > 0
                          ? formatearMonedaExacta(lin.haber, preview.moneda)
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-[#FFFFFF] font-bold border-t border-black/[0.08] border-b-[3px] border-double border-black/[0.08]">
                    <td colSpan={4} className="text-right text-[11px] text-[#1D1D1F] px-2 py-1.5">
                      TOTALES DEL ASIENTO
                    </td>
                    <td className="text-right font-mono text-[11px] text-[#1D1D1F] tabular-nums">
                      {formatearMonedaExacta(preview.totalDebe, preview.moneda)}
                    </td>
                    <td className="text-right font-mono text-[11px] text-[#1D1D1F] tabular-nums">
                      {formatearMonedaExacta(preview.totalHaber, preview.moneda)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      )}
    </VentanaModal>
  );
};
