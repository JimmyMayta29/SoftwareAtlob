import React, { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  FileSpreadsheet,
  AlertTriangle,
  CheckCircle2,
  Info,
  Settings2,
  RefreshCw,
  X
} from 'lucide-react';
import { AsientoContable, EmpresaCliente } from '../../types';
import {
  calcularHojaTrabajo10Columnas,
  HojaTrabajo10ColumnasReporte
} from '../../services/reportesEngine';
import { useToast } from '../../context/ToastContext';
import { construirDefinicionHojaTrabajo10ColEstandar } from '../../services/reports/formato_estandar/formatoEstandarEngine';
import { VisorReporteModal } from '../modals/VisorReporteModal';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';
import { reportesApi } from '../../api/reportesApi';
import { obtenerAccessToken } from '../../api/session';

interface HojaTrabajo10ColumnasViewProps {
  asientos: AsientoContable[];
  empresa: EmpresaCliente;
  periodo: string;
  persistente?: boolean;
  onAbrirMayor?: (codigoCuenta: string) => void;
}

export const HojaTrabajo10ColumnasView: React.FC<HojaTrabajo10ColumnasViewProps> = ({
  asientos,
  empresa,
  periodo,
  persistente,
  onAbrirMayor
}) => {
  const { info } = useToast();
  const [modalEstandarOpen, setModalEstandarOpen] = useState(false);

  const usarServidor = persistente ?? Boolean(obtenerAccessToken() && empresa?.id);

  // Opciones de cálculo de la Hoja de Trabajo
  const [acumuladoAlMes, setAcumuladoAlMes] = useState<boolean>(true);
  const [correctorasEnNegativo, setCorrectorasEnNegativo] = useState<boolean>(false);
  const [incluirCierre, setIncluirCierre] = useState<boolean>(true);
  
  // Interruptores de exportación / impresión
  const [incluirFechaImpresion, setIncluirFechaImpresion] = useState<boolean>(true);
  const [incluirUsuario, setIncluirUsuario] = useState<boolean>(true);
  const [incluirNumeroPagina, setIncluirNumeroPagina] = useState<boolean>(true);

  // Mapeos configurables
  const [modalMapeoOpen, setModalMapeoOpen] = useState(false);
  const [mapeosFuncion, setMapeosFuncion] = useState<Record<string, 'COSTO_VENTAS' | 'GASTOS_ADMIN' | 'GASTOS_VENTAS' | 'GASTOS_FINANCIEROS' | 'INGRESOS' | 'EXCLUIDO'>>({
    '6911': 'COSTO_VENTAS',
    '941': 'GASTOS_ADMIN',
    '951': 'GASTOS_VENTAS',
    '971': 'GASTOS_FINANCIEROS'
  });

  const hojaQuery = useQuery({
    queryKey: [
      'reportes',
      empresa?.id,
      'hoja-trabajo-10-col',
      periodo,
      acumuladoAlMes,
      correctorasEnNegativo,
      incluirCierre,
      mapeosFuncion
    ],
    queryFn: () =>
      reportesApi.getHojaTrabajo10Columnas(empresa.id, periodo, {
        acumuladoAlMes,
        correctorasActivoEnNegativo: correctorasEnNegativo,
        incluirCierreYAjustes: incluirCierre,
        mapeoFuncionPersonalizado: mapeosFuncion
      }),
    enabled: usarServidor && Boolean(empresa?.id),
    staleTime: 0
  });

  const reporteLocal: HojaTrabajo10ColumnasReporte = useMemo(() => {
    return calcularHojaTrabajo10Columnas(asientos, empresa, periodo, {
      acumuladoAlMes,
      correctorasActivoEnNegativo: correctorasEnNegativo,
      incluirCierreYAjustes: incluirCierre,
      mapeoFuncionPersonalizado: mapeosFuncion
    });
  }, [asientos, empresa, periodo, acumuladoAlMes, correctorasEnNegativo, incluirCierre, mapeosFuncion]);

  const reporte: HojaTrabajo10ColumnasReporte = usarServidor && hojaQuery.data
    ? hojaQuery.data
    : reporteLocal;

  const { totales, filaResultado, sumasIguales, controlesCuadre } = reporte;

  const handleRowDoubleClick = (codigoCuenta: string) => {
    if (onAbrirMayor) {
      onAbrirMayor(codigoCuenta);
    } else {
      info(`Abriendo Mayor para la cuenta ${codigoCuenta}...`, 'Libro Mayor');
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#FFFFFF] text-[#111827] text-[11px] space-y-2.5">
      {/* 1. Encabezado del reporte */}
      <BarraHerramientasLocal
        titulo={reporte.titulo}
        subtitulo={`${reporte.razonSocial} · RUC: ${reporte.ruc} · Moneda: ${reporte.moneda} (Soles) · Formato estándar · PCGE 2020 / NIIF`}
        acciones={[
          ...(usarServidor
            ? [
                {
                  id: 'actualizar',
                  label: hojaQuery.isFetching ? 'Actualizando...' : 'Actualizar',
                  icono: RefreshCw,
                  disabled: hojaQuery.isFetching,
                  onClick: () => {
                    void hojaQuery.refetch();
                  }
                }
              ]
            : []),
          {
            id: 'mapeo',
            label: 'Mapeo Función',
            icono: Settings2,
            onClick: () => setModalMapeoOpen(true)
          },
          {
            id: 'reporte',
            label: 'Reporte',
            icono: FileSpreadsheet,
            primario: true,
            onClick: () => setModalEstandarOpen(true)
          }
        ]}
        derecha={
          <div className="inline-flex border border-[#111827] bg-[#FFFFFF] text-[11px]">
            <button
              type="button"
              onClick={() => setAcumuladoAlMes(true)}
              className={`px-2.5 py-0.5 font-semibold cursor-pointer ${
                acumuladoAlMes ? 'bg-[#111827] text-[#FFFFFF]' : 'bg-[#FFFFFF] text-[#111827] hover:bg-[#F3F4F6]'
              }`}
            >
              Acumulado al mes (Ene - {reporte.mesNombre})
            </button>
            <button
              type="button"
              onClick={() => setAcumuladoAlMes(false)}
              className={`px-2.5 py-0.5 font-semibold cursor-pointer ${
                !acumuladoAlMes ? 'bg-[#111827] text-[#FFFFFF]' : 'bg-[#FFFFFF] text-[#111827] hover:bg-[#F3F4F6]'
              }`}
            >
              Solo el mes ({reporte.mesNombre})
            </button>
          </div>
        }
      />

      {/* 2. Barra de Opciones de presentación contable */}
      <div className="px-3 py-1.5 bg-[#FFFFFF] border border-[#111827] flex flex-wrap items-center justify-between gap-3 text-[11px] text-[#111827] rounded-none">
        <div className="flex items-center gap-4 flex-wrap">
          <label className="flex items-center gap-1.5 text-[#111827] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={correctorasEnNegativo}
              onChange={(e) => setCorrectorasEnNegativo(e.target.checked)}
              className="accent-[#111827]"
            />
            <span title="Muestra cuentas correctoras (19, 29, 39) en Activo con signo negativo en vez de Pasivo">
              Cuentas correctoras en Activo (-)
            </span>
          </label>

          <label className="flex items-center gap-1.5 text-[#111827] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={incluirCierre}
              onChange={(e) => setIncluirCierre(e.target.checked)}
              className="accent-[#111827]"
            />
            <span>Incluir asientos de cierre / ajuste (00 y 09)</span>
          </label>
        </div>

        <div className="flex items-center gap-3 text-[11px] text-[#4B5563]">
          <label className="flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={incluirFechaImpresion}
              onChange={(e) => setIncluirFechaImpresion(e.target.checked)}
              className="accent-[#111827]"
            />
            <span>Fecha imp.</span>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={incluirUsuario}
              onChange={(e) => setIncluirUsuario(e.target.checked)}
              className="accent-[#111827]"
            />
            <span>Usuario</span>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={incluirNumeroPagina}
              onChange={(e) => setIncluirNumeroPagina(e.target.checked)}
              className="accent-[#111827]"
            />
            <span>N° pág.</span>
          </label>
        </div>
      </div>

      {/* Estado de carga o error desde PostgreSQL */}
      {usarServidor && hojaQuery.isPending && (
        <div role="status" className="p-3 rounded-none border border-[#111827] bg-[#FFFFFF] text-[#111827] text-[11px] font-medium">
          Calculando Hoja de Trabajo de 10 Columnas desde los asientos contabilizados en PostgreSQL…
        </div>
      )}
      {usarServidor && hojaQuery.isError && (
        <div role="alert" className="p-3 rounded-none border border-[#B91C1C] bg-[#FFFFFF] text-[#B91C1C] text-[11px] flex items-center justify-between gap-2">
          <span>No se pudo cargar la Hoja de Trabajo desde el servidor: {(hojaQuery.error as any)?.message || 'Error de conexión'}</span>
          <button
            type="button"
            onClick={() => void hojaQuery.refetch()}
            className="px-2.5 py-1 rounded-none border border-[#111827] bg-[#FFFFFF] text-[#B91C1C] hover:bg-[#F3F4F6] font-semibold text-[11px] cursor-pointer"
          >
            Reintentar
          </button>
        </div>
      )}

      {/* 3. Panel de Controles de Validación & Alerta Roja de Descuadre */}
      {reporte.filas.length === 0 || (totales.montosDebe === 0 && totales.montosHaber === 0) ? (
        <div className="p-3 rounded-none border border-[#111827] bg-[#FFFFFF] text-[#111827] text-[11px]">
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 text-[#111827] shrink-0" strokeWidth={1.5} />
            <div>
              <span className="font-bold text-[12px] block">
                Sin movimientos en este período
              </span>
              <span className="text-[11px] text-[#4B5563]">
                No se registran saldos acumulados en las cuentas contables del período seleccionado.
              </span>
            </div>
          </div>
        </div>
      ) : (
        <div
          className={`p-3 rounded-none border bg-[#FFFFFF] text-[11px] ${
            controlesCuadre.todoCuadrado
              ? 'border-[#111827] text-[#111827]'
              : 'border-[#B91C1C] text-[#B91C1C]'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {controlesCuadre.todoCuadrado ? (
                <CheckCircle2 className="w-4 h-4 text-[#111827] shrink-0" strokeWidth={1.5} />
              ) : (
                <AlertTriangle className="w-4 h-4 text-[#B91C1C] shrink-0" strokeWidth={1.5} />
              )}
              <div>
                <span className="font-bold text-[12px] block">
                  {controlesCuadre.todoCuadrado
                    ? 'Hoja de Trabajo 10 Columnas Cuadrada y Validada'
                    : 'ALERTA DE DESCUADRE EN HOJA DE TRABAJO'}
                </span>
                <span className={`text-[11px] ${controlesCuadre.todoCuadrado ? 'text-[#4B5563]' : 'text-[#B91C1C]'}`}>
                  {controlesCuadre.todoCuadrado
                    ? 'Las 5 verificaciones oficiales de cuadre (Montos, Saldos, Balance, Naturaleza y Función) cumplen la partida doble.'
                    : 'Se detectaron inconsistencias en las sumas o discrepancias entre Naturaleza y Función.'}
                </span>
              </div>
            </div>

            {/* Badges de las 4 verificaciones clave */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <span
                className={`px-2 py-0.5 rounded-none font-mono font-bold text-[10px] border bg-[#FFFFFF] tabular-nums ${
                  controlesCuadre.montosCuadrados
                    ? 'text-[#111827] border-[#111827]'
                    : 'text-[#B91C1C] border-[#B91C1C]'
                }`}
              >
                D = C: {controlesCuadre.montosCuadrados ? '✓ OK' : `Dif S/ ${controlesCuadre.diferenciaMontos.toFixed(2)}`}
              </span>

              <span
                className={`px-2 py-0.5 rounded-none font-mono font-bold text-[10px] border bg-[#FFFFFF] tabular-nums ${
                  controlesCuadre.saldosCuadrados
                    ? 'text-[#111827] border-[#111827]'
                    : 'text-[#B91C1C] border-[#B91C1C]'
                }`}
              >
                Deudor = Acreedor: {controlesCuadre.saldosCuadrados ? '✓ OK' : `Dif S/ ${controlesCuadre.diferenciaSaldos.toFixed(2)}`}
              </span>

              <span
                className={`px-2 py-0.5 rounded-none font-mono font-bold text-[10px] border bg-[#FFFFFF] tabular-nums ${
                  controlesCuadre.balanceCuadrado
                    ? 'text-[#111827] border-[#111827]'
                    : 'text-[#B91C1C] border-[#B91C1C]'
                }`}
              >
                Balance: {controlesCuadre.balanceCuadrado ? '✓ OK' : 'DESCUADRADO'}
              </span>

              <span
                className={`px-2 py-0.5 rounded-none font-mono font-bold text-[10px] border bg-[#FFFFFF] tabular-nums ${
                  controlesCuadre.resultadosCoinciden
                    ? 'text-[#111827] border-[#111827]'
                    : 'text-[#B91C1C] border-[#B91C1C]'
                }`}
              >
                Naturaleza = Función: {controlesCuadre.resultadosCoinciden ? '✓ OK' : `DIF: S/ ${controlesCuadre.diferenciaNaturalezaFuncion.toFixed(2)}`}
              </span>
            </div>
          </div>

          {/* Lista de alertas rojas si hubiere descuadre */}
          {!controlesCuadre.todoCuadrado && controlesCuadre.alertas.length > 0 && (
            <div className="mt-2.5 pt-2.5 border-t border-[#B91C1C] space-y-1">
              {controlesCuadre.alertas.map((al, idx) => (
                <div key={idx} className="flex items-center gap-2 font-mono text-[11px] text-[#B91C1C] font-semibold">
                  <span>•</span>
                  <span>{al}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4. Tabla de la Hoja de Trabajo de 10 Columnas */}
      <div className="bg-[#FFFFFF] border border-[#111827] rounded-none overflow-hidden">
        <div className="px-3 py-1.5 bg-[#FFFFFF] border-b border-[#111827] flex items-center justify-between text-[11px]">
          <div className="flex items-center gap-2 text-[#4B5563]">
            <span className="font-bold text-[#111827] tabular-nums">{reporte.filas.length} cuentas con movimiento</span>
            <span>•</span>
            <span className="text-[11px] text-[#4B5563] font-semibold">Doble clic en una cuenta para abrir el Libro Mayor</span>
          </div>
          <span className="text-[11px] font-mono text-[#4B5563]">Valores expresados en Soles (PEN)</span>
        </div>

        <div className="overflow-x-auto max-h-[600px]">
          <table className="w-full text-left border-collapse text-[11px] bg-[#FFFFFF]">
            {/* Cabecera de 10 Columnas (Monocromo puro con separadores finos #111827) */}
            <thead className="bg-[#FFFFFF] text-[#111827] uppercase text-[10.5px] font-bold sticky top-0 z-20 border-b border-[#111827] select-none">
              <tr>
                <th rowSpan={2} className="py-2 px-2.5 border-r border-[#111827] w-20 text-center bg-[#FFFFFF] text-[#111827]">
                  Cuenta
                </th>
                <th rowSpan={2} className="py-2 px-2.5 border-r border-[#111827] min-w-[220px] bg-[#FFFFFF] text-[#111827]">
                  Nombre de la Cuenta
                </th>
                <th colSpan={2} className="py-1 px-2 text-center border-r border-[#111827] bg-[#FFFFFF] text-[#111827]">
                  MONTOS
                </th>
                <th colSpan={2} className="py-1 px-2 text-center border-r border-[#111827] bg-[#FFFFFF] text-[#111827]">
                  SALDO
                </th>
                <th colSpan={2} className="py-1 px-2 text-center border-r border-[#111827] bg-[#FFFFFF] text-[#111827]">
                  INVENTARIO
                </th>
                <th colSpan={2} className="py-1 px-2 text-center border-r border-[#111827] bg-[#FFFFFF] text-[#111827]">
                  NATURALEZA
                </th>
                <th colSpan={2} className="py-1 px-2 text-center bg-[#FFFFFF] text-[#111827]">
                  FUNCIÓN
                </th>
              </tr>
              <tr className="border-t border-[#E5E7EB] text-[10.5px] bg-[#FFFFFF]">
                {/* Montos */}
                <th className="py-1 px-2 text-right border-r border-[#E5E7EB] bg-[#FFFFFF] text-[#111827] w-24">Débito</th>
                <th className="py-1 px-2 text-right border-r border-[#111827] bg-[#FFFFFF] text-[#111827] w-24">Crédito</th>
                {/* Saldo */}
                <th className="py-1 px-2 text-right border-r border-[#E5E7EB] bg-[#FFFFFF] text-[#111827] w-24">Deudor</th>
                <th className="py-1 px-2 text-right border-r border-[#111827] bg-[#FFFFFF] text-[#111827] w-24">Acreedor</th>
                {/* Inventario */}
                <th className="py-1 px-2 text-right border-r border-[#E5E7EB] bg-[#FFFFFF] text-[#111827] w-24">Activo</th>
                <th className="py-1 px-2 text-right border-r border-[#111827] bg-[#FFFFFF] text-[#111827] w-24">Pasivo</th>
                {/* Naturaleza */}
                <th className="py-1 px-2 text-right border-r border-[#E5E7EB] bg-[#FFFFFF] text-[#111827] w-24">Pérdida</th>
                <th className="py-1 px-2 text-right border-r border-[#111827] bg-[#FFFFFF] text-[#111827] w-24">Ganancia</th>
                {/* Función */}
                <th className="py-1 px-2 text-right border-r border-[#E5E7EB] bg-[#FFFFFF] text-[#111827] w-24">Pérdida</th>
                <th className="py-1 px-2 text-right bg-[#FFFFFF] text-[#111827] w-24">Ganancia</th>
              </tr>
            </thead>

            {/* Filas de Cuentas Contables */}
            <tbody className="divide-y divide-[#E5E7EB] text-[#111827] bg-[#FFFFFF]">
              {reporte.filas.map((fila) => (
                <tr
                  key={fila.codigoCuenta}
                  onDoubleClick={() => handleRowDoubleClick(fila.codigoCuenta)}
                  className="bg-[#FFFFFF] hover:bg-[#F8FAFC] cursor-pointer"
                  title="Doble clic para ver Libro Mayor de esta cuenta"
                >
                  {/* Cuenta y Nombre */}
                  <td className="py-1 px-2.5 font-mono font-bold text-[#111827] border-r border-[#111827] text-center">
                    {fila.codigoCuenta}
                  </td>
                  <td className="py-1 px-2.5 text-[#111827] border-r border-[#111827] truncate max-w-[240px]">
                    {fila.nombreCuenta}
                    {fila.esCorrectora && (
                      <span className="ml-1.5 text-[10px] font-bold text-[#111827] bg-[#FFFFFF] border border-[#111827] px-1 rounded-none">
                        correctora
                      </span>
                    )}
                  </td>

                  {/* 1. MONTOS */}
                  <td className="py-1 px-2 text-right font-mono tabular-nums border-r border-[#E5E7EB] text-[#111827]">
                    {fila.montosDebe > 0 ? fila.montosDebe.toFixed(2) : '-'}
                  </td>
                  <td className="py-1 px-2 text-right font-mono tabular-nums border-r border-[#111827] text-[#111827]">
                    {fila.montosHaber > 0 ? fila.montosHaber.toFixed(2) : '-'}
                  </td>

                  {/* 2. SALDO */}
                  <td className="py-1 px-2 text-right font-mono tabular-nums border-r border-[#E5E7EB] text-[#111827]">
                    {fila.saldoDeudor > 0 ? fila.saldoDeudor.toFixed(2) : '-'}
                  </td>
                  <td className="py-1 px-2 text-right font-mono tabular-nums border-r border-[#111827] text-[#111827]">
                    {fila.saldoAcreedor > 0 ? fila.saldoAcreedor.toFixed(2) : '-'}
                  </td>

                  {/* 3. INVENTARIO */}
                  <td className={`py-1 px-2 text-right font-mono tabular-nums border-r border-[#E5E7EB] text-[#111827] ${fila.inventarioActivo < 0 ? 'font-bold' : ''}`}>
                    {fila.inventarioActivo !== 0 ? fila.inventarioActivo.toFixed(2) : '-'}
                  </td>
                  <td className="py-1 px-2 text-right font-mono tabular-nums border-r border-[#111827] text-[#111827]">
                    {fila.inventarioPasivo > 0 ? fila.inventarioPasivo.toFixed(2) : '-'}
                  </td>

                  {/* 4. NATURALEZA */}
                  <td className="py-1 px-2 text-right font-mono tabular-nums border-r border-[#E5E7EB] text-[#111827]">
                    {fila.naturalezaPerdida > 0 ? fila.naturalezaPerdida.toFixed(2) : '-'}
                  </td>
                  <td className="py-1 px-2 text-right font-mono tabular-nums border-r border-[#111827] text-[#111827]">
                    {fila.naturalezaGanancia > 0 ? fila.naturalezaGanancia.toFixed(2) : '-'}
                  </td>

                  {/* 5. FUNCIÓN */}
                  <td className="py-1 px-2 text-right font-mono tabular-nums border-r border-[#E5E7EB] text-[#111827]">
                    {fila.funcionPerdida > 0 ? fila.funcionPerdida.toFixed(2) : '-'}
                  </td>
                  <td className="py-1 px-2 text-right font-mono tabular-nums text-[#111827]">
                    {fila.funcionGanancia > 0 ? fila.funcionGanancia.toFixed(2) : '-'}
                  </td>
                </tr>
              ))}
            </tbody>

            {/* Filas Finales de la Hoja de Trabajo */}
            <tfoot className="bg-[#FFFFFF] text-[#111827] font-bold select-none">
              {/* Fila 1: TOTALES (Subtotal) */}
              <tr className="bg-[#FFFFFF] text-[#111827] border-t border-b border-[#111827]">
                <td colSpan={2} className="py-1.5 px-2.5 text-right uppercase text-[11px] border-r border-[#111827]">
                  TOTALES:
                </td>
                <td className="py-1.5 px-2 text-right border-r border-[#E5E7EB] font-mono tabular-nums">
                  {totales.montosDebe.toFixed(2)}
                </td>
                <td className="py-1.5 px-2 text-right border-r border-[#111827] font-mono tabular-nums">
                  {totales.montosHaber.toFixed(2)}
                </td>
                <td className="py-1.5 px-2 text-right border-r border-[#E5E7EB] font-mono tabular-nums">
                  {totales.saldoDeudor.toFixed(2)}
                </td>
                <td className="py-1.5 px-2 text-right border-r border-[#111827] font-mono tabular-nums">
                  {totales.saldoAcreedor.toFixed(2)}
                </td>
                <td className="py-1.5 px-2 text-right border-r border-[#E5E7EB] font-mono tabular-nums">
                  {totales.inventarioActivo.toFixed(2)}
                </td>
                <td className="py-1.5 px-2 text-right border-r border-[#111827] font-mono tabular-nums">
                  {totales.inventarioPasivo.toFixed(2)}
                </td>
                <td className="py-1.5 px-2 text-right border-r border-[#E5E7EB] font-mono tabular-nums">
                  {totales.naturalezaPerdida.toFixed(2)}
                </td>
                <td className="py-1.5 px-2 text-right border-r border-[#111827] font-mono tabular-nums">
                  {totales.naturalezaGanancia.toFixed(2)}
                </td>
                <td className="py-1.5 px-2 text-right border-r border-[#E5E7EB] font-mono tabular-nums">
                  {totales.funcionPerdida.toFixed(2)}
                </td>
                <td className="py-1.5 px-2 text-right font-mono tabular-nums">
                  {totales.funcionGanancia.toFixed(2)}
                </td>
              </tr>

              {/* Fila 2: PÉRDIDA/UTILIDAD DEL EJERCICIO (Fila Equilibradora) */}
              <tr className="bg-[#FFFFFF] text-[#111827] border-b-[3px] border-double border-[#111827]">
                <td colSpan={2} className="py-1.5 px-2.5 text-right uppercase text-[11px] font-bold border-r border-[#111827]">
                  {filaResultado.etiqueta}:
                </td>
                <td colSpan={4} className="py-1.5 px-2 text-center text-[#4B5563] text-[10.5px] font-normal border-r border-[#111827]">
                  (Equilibrio de columnas)
                </td>
                {/* Inventario equilibrador */}
                <td className="py-1.5 px-2 text-right border-r border-[#E5E7EB] font-mono tabular-nums font-bold">
                  {filaResultado.inventarioActivo > 0 ? filaResultado.inventarioActivo.toFixed(2) : ''}
                </td>
                <td className="py-1.5 px-2 text-right border-r border-[#111827] font-mono tabular-nums font-bold">
                  {filaResultado.inventarioPasivo > 0 ? filaResultado.inventarioPasivo.toFixed(2) : ''}
                </td>
                {/* Naturaleza equilibrador */}
                <td className="py-1.5 px-2 text-right border-r border-[#E5E7EB] font-mono tabular-nums font-bold">
                  {filaResultado.naturalezaPerdida > 0 ? filaResultado.naturalezaPerdida.toFixed(2) : ''}
                </td>
                <td className="py-1.5 px-2 text-right border-r border-[#111827] font-mono tabular-nums font-bold">
                  {filaResultado.naturalezaGanancia > 0 ? filaResultado.naturalezaGanancia.toFixed(2) : ''}
                </td>
                {/* Función equilibrador */}
                <td className="py-1.5 px-2 text-right border-r border-[#E5E7EB] font-mono tabular-nums font-bold">
                  {filaResultado.funcionPerdida > 0 ? filaResultado.funcionPerdida.toFixed(2) : ''}
                </td>
                <td className="py-1.5 px-2 text-right font-mono tabular-nums font-bold">
                  {filaResultado.funcionGanancia > 0 ? filaResultado.funcionGanancia.toFixed(2) : ''}
                </td>
              </tr>

              {/* Fila 3: SUMAS IGUALES */}
              <tr className="bg-[#FFFFFF] text-[#111827] border-t border-[#111827] border-b-[3px] border-double border-[#111827] text-[11px]">
                <td colSpan={2} className="py-2 px-2.5 text-right uppercase font-bold border-r border-[#111827]">
                  SUMAS IGUALES:
                </td>
                <td className="py-2 px-2 text-right border-r border-[#E5E7EB] font-mono tabular-nums font-bold">
                  {sumasIguales.montosDebe.toFixed(2)}
                </td>
                <td className="py-2 px-2 text-right border-r border-[#111827] font-mono tabular-nums font-bold">
                  {sumasIguales.montosHaber.toFixed(2)}
                </td>
                <td className="py-2 px-2 text-right border-r border-[#E5E7EB] font-mono tabular-nums font-bold">
                  {sumasIguales.saldoDeudor.toFixed(2)}
                </td>
                <td className="py-2 px-2 text-right border-r border-[#111827] font-mono tabular-nums font-bold">
                  {sumasIguales.saldoAcreedor.toFixed(2)}
                </td>
                <td className="py-2 px-2 text-right border-r border-[#E5E7EB] font-mono tabular-nums font-bold">
                  {sumasIguales.inventarioActivo.toFixed(2)}
                </td>
                <td className="py-2 px-2 text-right border-r border-[#111827] font-mono tabular-nums font-bold">
                  {sumasIguales.inventarioPasivo.toFixed(2)}
                </td>
                <td className="py-2 px-2 text-right border-r border-[#E5E7EB] font-mono tabular-nums font-bold">
                  {sumasIguales.naturalezaPerdida.toFixed(2)}
                </td>
                <td className="py-2 px-2 text-right border-r border-[#111827] font-mono tabular-nums font-bold">
                  {sumasIguales.naturalezaGanancia.toFixed(2)}
                </td>
                <td className="py-2 px-2 text-right border-r border-[#E5E7EB] font-mono tabular-nums font-bold">
                  {sumasIguales.funcionPerdida.toFixed(2)}
                </td>
                <td className="py-2 px-2 text-right font-mono tabular-nums font-bold">
                  {sumasIguales.funcionGanancia.toFixed(2)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* 5. Modal de Configuración de Mapeo Cuenta -> Función */}
      {modalMapeoOpen && (
        <div className="fixed inset-0 bg-[#111827]/40 flex items-center justify-center z-50 p-4">
          <div className="bg-[#FFFFFF] rounded-none max-w-xl w-full p-5 space-y-4 border border-[#111827] text-[#111827]">
            <div className="flex items-center justify-between border-b border-[#111827] pb-3">
              <div>
                <h3 className="font-bold text-[12px] text-[#111827] flex items-center gap-2">
                  <Settings2 className="w-4 h-4 text-[#111827]" strokeWidth={1.5} />
                  Mapeo Configurable: Cuenta → Rubro de Función
                </h3>
                <p className="text-[11px] text-[#4B5563] mt-0.5">
                  Establece la asignación para la columna Función con vigencia anual (Ejercicio 2026).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalMapeoOpen(false)}
                className="text-[#111827] hover:bg-[#F3F4F6] p-1 rounded-none border border-transparent hover:border-[#111827] cursor-pointer"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            <div className="space-y-3 text-[11px] max-h-80 overflow-y-auto pr-1">
              <div className="p-2.5 rounded-none bg-[#FFFFFF] border border-[#111827] text-[#111827] text-[11px]">
                <strong>Regla general PCGE:</strong> Las cuentas 69 (Costo de ventas) y elemento 9 (94 Administración, 95 Ventas, 97 Financieros) alimentan el Estado por Función. Cuentas 70 van a Ingresos y la cuenta 79 queda neutralizada.
              </div>

              <table className="w-full text-left border-collapse text-[11px] bg-[#FFFFFF] border border-[#111827]">
                <thead className="bg-[#FFFFFF] text-[#111827] text-[10.5px] font-bold border-b border-[#111827]">
                  <tr>
                    <th className="py-1.5 px-3">Cuenta PCGE</th>
                    <th className="py-1.5 px-3">Rubro de Función Asignado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB] font-mono">
                  <tr className="hover:bg-[#F8FAFC]">
                    <td className="py-1.5 px-3 font-bold text-[#111827]">6911 (Costo de Ventas)</td>
                    <td className="py-1.5 px-3">
                      <select
                        value={mapeosFuncion['6911'] || 'COSTO_VENTAS'}
                        onChange={(e) => setMapeosFuncion(prev => ({ ...prev, '6911': e.target.value as any }))}
                        className="bg-[#FFFFFF] border border-[#111827] rounded-none px-2 py-1 text-[11px] text-[#111827]"
                      >
                        <option value="COSTO_VENTAS">COSTO DE VENTAS (Pérdida)</option>
                        <option value="EXCLUIDO">EXCLUIR DE FUNCIÓN</option>
                      </select>
                    </td>
                  </tr>
                  <tr className="hover:bg-[#F8FAFC]">
                    <td className="py-1.5 px-3 font-bold text-[#111827]">941 (Gastos de Administración)</td>
                    <td className="py-1.5 px-3">
                      <select
                        value={mapeosFuncion['941'] || 'GASTOS_ADMIN'}
                        onChange={(e) => setMapeosFuncion(prev => ({ ...prev, '941': e.target.value as any }))}
                        className="bg-[#FFFFFF] border border-[#111827] rounded-none px-2 py-1 text-[11px] text-[#111827]"
                      >
                        <option value="GASTOS_ADMIN">GASTOS DE ADMINISTRACIÓN (Pérdida)</option>
                        <option value="EXCLUIDO">EXCLUIR DE FUNCIÓN</option>
                      </select>
                    </td>
                  </tr>
                  <tr className="hover:bg-[#F8FAFC]">
                    <td className="py-1.5 px-3 font-bold text-[#111827]">951 (Gastos de Ventas)</td>
                    <td className="py-1.5 px-3">
                      <select
                        value={mapeosFuncion['951'] || 'GASTOS_VENTAS'}
                        onChange={(e) => setMapeosFuncion(prev => ({ ...prev, '951': e.target.value as any }))}
                        className="bg-[#FFFFFF] border border-[#111827] rounded-none px-2 py-1 text-[11px] text-[#111827]"
                      >
                        <option value="GASTOS_VENTAS">GASTOS DE VENTAS (Pérdida)</option>
                        <option value="EXCLUIDO">EXCLUIR DE FUNCIÓN</option>
                      </select>
                    </td>
                  </tr>
                  <tr className="hover:bg-[#F8FAFC]">
                    <td className="py-1.5 px-3 font-bold text-[#111827]">971 (Gastos Financieros)</td>
                    <td className="py-1.5 px-3">
                      <select
                        value={mapeosFuncion['971'] || 'GASTOS_FINANCIEROS'}
                        onChange={(e) => setMapeosFuncion(prev => ({ ...prev, '971': e.target.value as any }))}
                        className="bg-[#FFFFFF] border border-[#111827] rounded-none px-2 py-1 text-[11px] text-[#111827]"
                      >
                        <option value="GASTOS_FINANCIEROS">GASTOS FINANCIEROS (Pérdida)</option>
                        <option value="EXCLUIDO">EXCLUIR DE FUNCIÓN</option>
                      </select>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#111827]">
              <button
                type="button"
                onClick={() => setModalMapeoOpen(false)}
                className="px-3 py-1.5 rounded-none bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border border-[#111827] font-semibold text-[11px] cursor-pointer"
              >
                Guardar y Aplicar Mapeo
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Modal de Vista Previa Formato Estándar */}
      {modalEstandarOpen && (
        <VisorReporteModal
          isOpen={modalEstandarOpen}
          onClose={() => setModalEstandarOpen(false)}
          definicion={construirDefinicionHojaTrabajo10ColEstandar(empresa, reporte as any, periodo, {
            mostrarFechaHora: incluirFechaImpresion
          })}
        />
      )}
    </div>
  );
};
