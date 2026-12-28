import { SelectorEmergente } from '../ui/SelectorEmergente';
import React, { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  FileSpreadsheet,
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
import { AvisoBanner } from '../ui/AvisoBanner';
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

  const reporteLocal: HojaTrabajo10ColumnasReporte | null = useMemo(() => {
    if (usarServidor) return null;
    return calcularHojaTrabajo10Columnas(asientos, empresa, periodo, {
      acumuladoAlMes,
      correctorasActivoEnNegativo: correctorasEnNegativo,
      incluirCierreYAjustes: incluirCierre,
      mapeoFuncionPersonalizado: mapeosFuncion
    });
  }, [usarServidor, asientos, empresa, periodo, acumuladoAlMes, correctorasEnNegativo, incluirCierre, mapeosFuncion]);

  const reporte: HojaTrabajo10ColumnasReporte | null | undefined = usarServidor ? hojaQuery.data : reporteLocal;

  if (!reporte || (usarServidor && (hojaQuery.isFetching || hojaQuery.isError))) {
    return <div className="flex flex-col h-full bg-white text-[12px]">
      <BarraHerramientasLocal titulo="Hoja de Trabajo 10 Columnas" subtitulo={`${empresa.razonSocial} · ${periodo}`} acciones={[
        {id:'actualizar',label:hojaQuery.isFetching?'Actualizando…':'Actualizar',disabled:hojaQuery.isFetching,onClick:()=>{void hojaQuery.refetch();}},
        {id:'reporte',label:'Reporte',primario:true,disabled:true,onClick:()=>{}}
      ]}/>
      <div className="p-4"><AvisoBanner variante={hojaQuery.isError?'error':'info'} role={hojaQuery.isError?'alert':'status'}>
        {hojaQuery.isError?`No se pudo cargar la Hoja de Trabajo desde el servidor: ${(hojaQuery.error as Error)?.message || 'Error de conexión'}`:'Calculando Hoja de Trabajo de 10 Columnas desde los asientos contabilizados…'}
      </AvisoBanner></div>
    </div>;
  }

  const { totales, filaResultado, sumasIguales, controlesCuadre } = reporte;

  const handleRowDoubleClick = (codigoCuenta: string) => {
    if (onAbrirMayor) {
      onAbrirMayor(codigoCuenta);
    } else {
      info(`Abriendo Mayor para la cuenta ${codigoCuenta}...`, 'Libro Mayor');
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#FFFFFF] text-[#1D1D1F] text-[12px] space-y-3">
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
          <div className="inline-flex items-center gap-4 text-[12px]">
            <button
              type="button"
              onClick={() => setAcumuladoAlMes(true)}
              className={`pb-1 bg-transparent border-0 border-b-2 transition-colors cursor-pointer ${
                acumuladoAlMes
                  ? 'border-[#1D1D1F] text-[#1D1D1F] font-medium'
                  : 'border-transparent text-[#6E6E73] font-normal hover:text-[#1D1D1F]'
              }`}
            >
              Acumulado al mes (Ene - {reporte.mesNombre})
            </button>
            <button
              type="button"
              onClick={() => setAcumuladoAlMes(false)}
              className={`pb-1 bg-transparent border-0 border-b-2 transition-colors cursor-pointer ${
                !acumuladoAlMes
                  ? 'border-[#1D1D1F] text-[#1D1D1F] font-medium'
                  : 'border-transparent text-[#6E6E73] font-normal hover:text-[#1D1D1F]'
              }`}
            >
              Solo el mes ({reporte.mesNombre})
            </button>
          </div>
        }
      />

      {/* 2. Barra de Opciones de presentación contable */}
      <div className="px-4 py-2.5 bg-[#FFFFFF] border border-black/[0.08] rounded-lg flex flex-wrap items-center justify-between gap-3 text-[12px] text-[#1D1D1F]">
        <div className="flex items-center gap-5 flex-wrap">
          <label className="flex items-center gap-2 text-[#1D1D1F] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={correctorasEnNegativo}
              onChange={(e) => setCorrectorasEnNegativo(e.target.checked)}
              className="accent-[#1D1D1F] rounded"
            />
            <span title="Muestra cuentas correctoras (19, 29, 39) en Activo con signo negativo en vez de Pasivo">
              Cuentas correctoras en Activo (-)
            </span>
          </label>

          <label className="flex items-center gap-2 text-[#1D1D1F] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={incluirCierre}
              onChange={(e) => setIncluirCierre(e.target.checked)}
              className="accent-[#1D1D1F] rounded"
            />
            <span>Incluir asientos de cierre / ajuste (00 y 09)</span>
          </label>
        </div>

        <div className="flex items-center gap-4 text-[11.5px] text-[#6E6E73]">
          <label className="flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={incluirFechaImpresion}
              onChange={(e) => setIncluirFechaImpresion(e.target.checked)}
              className="accent-[#1D1D1F] rounded"
            />
            <span>Fecha imp.</span>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={incluirUsuario}
              onChange={(e) => setIncluirUsuario(e.target.checked)}
              className="accent-[#1D1D1F] rounded"
            />
            <span>Usuario</span>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={incluirNumeroPagina}
              onChange={(e) => setIncluirNumeroPagina(e.target.checked)}
              className="accent-[#1D1D1F] rounded"
            />
            <span>N° pág.</span>
          </label>
        </div>
      </div>

      {/* 3. Panel de Controles de Validación & Alerta de Descuadre */}
      {reporte.filas.length === 0 || (totales.montosDebe === 0 && totales.montosHaber === 0) ? (
        <AvisoBanner variante="info" titulo="Sin movimientos en este período" className="rounded-lg">
          No se registran saldos acumulados en las cuentas contables del período seleccionado.
        </AvisoBanner>
      ) : (
        <div className="space-y-1.5">
          <AvisoBanner
            variante={controlesCuadre.todoCuadrado ? 'exito' : 'error'}
            titulo={
              controlesCuadre.todoCuadrado
                ? 'Hoja de Trabajo 10 Columnas Cuadrada y Validada'
                : 'ALERTA DE DESCUADRE EN HOJA DE TRABAJO'
            }
            className="rounded-lg"
            accion={
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className={`px-2 py-0.5 rounded-md font-mono text-[11px] tabular-nums border ${
                    controlesCuadre.montosCuadrados
                      ? 'bg-white/70 text-[#1D1D1F] border-black/[0.08]'
                      : 'bg-white/80 text-red-800 border-red-300 font-medium'
                  }`}
                >
                  Sumas: {controlesCuadre.montosCuadrados ? 'Cuadrado' : `Dif S/ ${controlesCuadre.diferenciaMontos.toFixed(2)}`}
                </span>

                <span
                  className={`px-2 py-0.5 rounded-md font-mono text-[11px] tabular-nums border ${
                    controlesCuadre.saldosCuadrados
                      ? 'bg-white/70 text-[#1D1D1F] border-black/[0.08]'
                      : 'bg-white/80 text-red-800 border-red-300 font-medium'
                  }`}
                >
                  Saldos: {controlesCuadre.saldosCuadrados ? 'Cuadrado' : `Dif S/ ${controlesCuadre.diferenciaSaldos.toFixed(2)}`}
                </span>

                <span
                  className={`px-2 py-0.5 rounded-md font-mono text-[11px] tabular-nums border ${
                    controlesCuadre.balanceCuadrado
                      ? 'bg-white/70 text-[#1D1D1F] border-black/[0.08]'
                      : 'bg-white/80 text-red-800 border-red-300 font-medium'
                  }`}
                >
                  Balance: {controlesCuadre.balanceCuadrado ? 'Cuadrado' : 'Descuadrado'}
                </span>

                <span
                  className={`px-2 py-0.5 rounded-md font-mono text-[11px] tabular-nums border ${
                    controlesCuadre.resultadosCoinciden
                      ? 'bg-white/70 text-[#1D1D1F] border-black/[0.08]'
                      : 'bg-white/80 text-red-800 border-red-300 font-medium'
                  }`}
                >
                  Resultados: {controlesCuadre.resultadosCoinciden ? 'Cuadrado' : `Dif S/ ${controlesCuadre.diferenciaNaturalezaFuncion.toFixed(2)}`}
                </span>
              </div>
            }
          >
            {controlesCuadre.todoCuadrado
              ? 'Las 5 verificaciones oficiales de cuadre (Montos, Saldos, Balance, Naturaleza y Función) cumplen la partida doble.'
              : 'Se detectaron inconsistencias en las sumas o discrepancias entre Naturaleza y Función.'}
          </AvisoBanner>

          {controlesCuadre.diferenciaNaturalezaFuncion>0.005&&(
            <details className="my-2 border border-black/15 rounded p-2 text-xs">
              <summary className="cursor-pointer">Diferencia por cuenta · Función menos naturaleza</summary>
              <table className="w-full mt-2">
                <thead><tr><th>Cuenta</th><th>Denominación</th><th>Importe S/</th></tr></thead>
                <tbody>{reporte.filas.map(f=>{
                  const diferencia=Math.round(100*(f.funcionGanancia-f.funcionPerdida-f.naturalezaGanancia+f.naturalezaPerdida));
                  return diferencia!==0&&<tr key={f.codigoCuenta}>
                    <td><button className="underline" onClick={()=>handleRowDoubleClick(f.codigoCuenta)}>{f.codigoCuenta}</button></td>
                    <td>{f.nombreCuenta}</td><td className="text-right tabular-nums">{(diferencia/100).toFixed(2)}</td>
                  </tr>
                })}</tbody>
              </table>
            </details>
          )}
          {/* Lista de alertas si hubiere descuadre */}
          {!controlesCuadre.todoCuadrado && controlesCuadre.alertas.length > 0 && (
            <div className="px-4 py-2.5 rounded-lg bg-red-500/[0.05] border border-red-500/[0.15] space-y-1">
              {controlesCuadre.alertas.map((al, idx) => (
                <div key={idx} className="flex items-center gap-2 font-mono text-[11.5px] text-red-800 font-medium">
                  <span>•</span>
                  <span>{al}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4. Tabla de la Hoja de Trabajo de 10 Columnas */}
      <div className="bg-[#FFFFFF] border border-black/[0.08] rounded-lg overflow-hidden">
        <div className="px-4 py-2.5 bg-[#FFFFFF] border-b border-black/[0.08] flex items-center justify-between text-[11.5px]">
          <div className="flex items-center gap-2 text-[#6E6E73]">
            <span className="font-medium text-[#1D1D1F] tabular-nums">{reporte.filas.length} cuentas con movimiento</span>
            <span>•</span>
            <span>Doble clic en una cuenta para abrir el Libro Mayor</span>
          </div>
          <span className="text-[11px] font-mono text-[#6E6E73]">Valores expresados en Soles (PEN)</span>
        </div>

        <div className="overflow-x-auto max-h-[600px]">
          <table className="w-full text-left border-collapse text-[12px] bg-[#FFFFFF]">
            {/* Cabecera de 10 Columnas (Sin líneas verticales) */}
            <thead className="bg-[#FFFFFF] text-[#6E6E73] uppercase text-[10.5px] font-medium sticky top-0 z-20 border-b border-black/[0.10] select-none">
              <tr>
                <th rowSpan={2} className="py-2.5 px-3 w-20 text-left bg-[#FFFFFF] text-[#6E6E73] font-medium">
                  Cuenta
                </th>
                <th rowSpan={2} className="py-2.5 px-3 min-w-[220px] bg-[#FFFFFF] text-[#6E6E73] font-medium">
                  Nombre de la Cuenta
                </th>
                <th colSpan={2} className="py-2 px-2.5 text-center bg-[#FFFFFF] text-[#6E6E73] font-medium">
                  MONTOS
                </th>
                <th colSpan={2} className="py-2 px-2.5 text-center bg-[#FFFFFF] text-[#6E6E73] font-medium">
                  SALDO
                </th>
                <th colSpan={2} className="py-2 px-2.5 text-center bg-[#FFFFFF] text-[#6E6E73] font-medium">
                  INVENTARIO
                </th>
                <th colSpan={2} className="py-2 px-2.5 text-center bg-[#FFFFFF] text-[#6E6E73] font-medium">
                  NATURALEZA
                </th>
                <th colSpan={2} className="py-2 px-2.5 text-center bg-[#FFFFFF] text-[#6E6E73] font-medium">
                  FUNCIÓN
                </th>
              </tr>
              <tr className="border-t border-black/[0.06] text-[10.5px] bg-[#FFFFFF]">
                {/* Montos */}
                <th className="py-2 px-2.5 text-right bg-[#FFFFFF] text-[#6E6E73] font-medium w-24">Débito</th>
                <th className="py-2 px-2.5 text-right bg-[#FFFFFF] text-[#6E6E73] font-medium w-24">Crédito</th>
                {/* Saldo */}
                <th className="py-2 px-2.5 text-right bg-[#FFFFFF] text-[#6E6E73] font-medium w-24">Deudor</th>
                <th className="py-2 px-2.5 text-right bg-[#FFFFFF] text-[#6E6E73] font-medium w-24">Acreedor</th>
                {/* Inventario */}
                <th className="py-2 px-2.5 text-right bg-[#FFFFFF] text-[#6E6E73] font-medium w-24">Activo</th>
                <th className="py-2 px-2.5 text-right bg-[#FFFFFF] text-[#6E6E73] font-medium w-24">Pasivo</th>
                {/* Naturaleza */}
                <th className="py-2 px-2.5 text-right bg-[#FFFFFF] text-[#6E6E73] font-medium w-24">Pérdida</th>
                <th className="py-2 px-2.5 text-right bg-[#FFFFFF] text-[#6E6E73] font-medium w-24">Ganancia</th>
                {/* Función */}
                <th className="py-2 px-2.5 text-right bg-[#FFFFFF] text-[#6E6E73] font-medium w-24">Pérdida</th>
                <th className="py-2 px-2.5 text-right bg-[#FFFFFF] text-[#6E6E73] font-medium w-24">Ganancia</th>
              </tr>
            </thead>

            {/* Filas de Cuentas Contables */}
            <tbody className="text-[#1D1D1F] bg-[#FFFFFF]">
              {reporte.filas.map((fila) => (
                <tr
                  key={fila.codigoCuenta}
                  onDoubleClick={() => handleRowDoubleClick(fila.codigoCuenta)}
                  className="bg-[#FFFFFF] hover:bg-black/[0.025] border-b border-black/[0.06] cursor-pointer transition-colors"
                  title="Doble clic para ver Libro Mayor de esta cuenta"
                >
                  {/* Cuenta y Nombre */}
                  <td className="py-2.5 px-3 font-mono font-medium text-[#1D1D1F]">
                    {fila.codigoCuenta}
                  </td>
                  <td className="py-2.5 px-3 text-[#1D1D1F] truncate max-w-[240px]">
                    {fila.nombreCuenta}
                    {fila.esCorrectora && (
                      <span className="ml-1.5 text-[10px] font-medium text-[#6E6E73] bg-black/[0.04] border border-black/[0.08] px-1.5 py-0.5 rounded-md">
                        correctora
                      </span>
                    )}
                  </td>

                  {/* 1. MONTOS */}
                  <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-[#1D1D1F]">
                    {fila.montosDebe > 0 ? fila.montosDebe.toFixed(2) : '-'}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-[#1D1D1F]">
                    {fila.montosHaber > 0 ? fila.montosHaber.toFixed(2) : '-'}
                  </td>

                  {/* 2. SALDO */}
                  <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-[#1D1D1F]">
                    {fila.saldoDeudor > 0 ? fila.saldoDeudor.toFixed(2) : '-'}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-[#1D1D1F]">
                    {fila.saldoAcreedor > 0 ? fila.saldoAcreedor.toFixed(2) : '-'}
                  </td>

                  {/* 3. INVENTARIO */}
                  <td className={`py-2.5 px-2.5 text-right font-mono tabular-nums text-[#1D1D1F] ${fila.inventarioActivo < 0 ? 'font-semibold' : ''}`}>
                    {fila.inventarioActivo !== 0 ? fila.inventarioActivo.toFixed(2) : '-'}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-[#1D1D1F]">
                    {fila.inventarioPasivo > 0 ? fila.inventarioPasivo.toFixed(2) : '-'}
                  </td>

                  {/* 4. NATURALEZA */}
                  <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-[#1D1D1F]">
                    {fila.naturalezaPerdida > 0 ? fila.naturalezaPerdida.toFixed(2) : '-'}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-[#1D1D1F]">
                    {fila.naturalezaGanancia > 0 ? fila.naturalezaGanancia.toFixed(2) : '-'}
                  </td>

                  {/* 5. FUNCIÓN */}
                  <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-[#1D1D1F]">
                    {fila.funcionPerdida > 0 ? fila.funcionPerdida.toFixed(2) : '-'}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-[#1D1D1F]">
                    {fila.funcionGanancia > 0 ? fila.funcionGanancia.toFixed(2) : '-'}
                  </td>
                </tr>
              ))}
            </tbody>

            {/* Filas Finales de la Hoja de Trabajo */}
            <tfoot className="bg-[#FFFFFF] text-[#1D1D1F] font-semibold select-none">
              {/* Fila 1: TOTALES (Subtotal) */}
              <tr className="bg-[#FFFFFF] text-[#1D1D1F] border-t border-b border-black/[0.16]">
                <td colSpan={2} className="py-2.5 px-3 text-right uppercase text-[11px] font-medium text-[#6E6E73]">
                  TOTALES:
                </td>
                <td className="py-2.5 px-2.5 text-right font-mono tabular-nums">
                  {totales.montosDebe.toFixed(2)}
                </td>
                <td className="py-2.5 px-2.5 text-right font-mono tabular-nums">
                  {totales.montosHaber.toFixed(2)}
                </td>
                <td className="py-2.5 px-2.5 text-right font-mono tabular-nums">
                  {totales.saldoDeudor.toFixed(2)}
                </td>
                <td className="py-2.5 px-2.5 text-right font-mono tabular-nums">
                  {totales.saldoAcreedor.toFixed(2)}
                </td>
                <td className="py-2.5 px-2.5 text-right font-mono tabular-nums">
                  {totales.inventarioActivo.toFixed(2)}
                </td>
                <td className="py-2.5 px-2.5 text-right font-mono tabular-nums">
                  {totales.inventarioPasivo.toFixed(2)}
                </td>
                <td className="py-2.5 px-2.5 text-right font-mono tabular-nums">
                  {totales.naturalezaPerdida.toFixed(2)}
                </td>
                <td className="py-2.5 px-2.5 text-right font-mono tabular-nums">
                  {totales.naturalezaGanancia.toFixed(2)}
                </td>
                <td className="py-2.5 px-2.5 text-right font-mono tabular-nums">
                  {totales.funcionPerdida.toFixed(2)}
                </td>
                <td className="py-2.5 px-2.5 text-right font-mono tabular-nums">
                  {totales.funcionGanancia.toFixed(2)}
                </td>
              </tr>

              {/* Fila 2: PÉRDIDA/UTILIDAD DEL EJERCICIO (Fila Equilibradora) */}
              <tr className="bg-[#FFFFFF] text-[#1D1D1F] border-b border-black/[0.14]">
                <td colSpan={2} className="py-2.5 px-3 text-right uppercase text-[11px] font-semibold">
                  {filaResultado.etiqueta}:
                </td>
                <td colSpan={4} className="py-2.5 px-2.5 text-center text-[#6E6E73] text-[11px] font-normal">
                  (Equilibrio de columnas)
                </td>
                {/* Inventario equilibrador */}
                <td className="py-2.5 px-2.5 text-right font-mono tabular-nums font-semibold">
                  {filaResultado.inventarioActivo > 0 ? filaResultado.inventarioActivo.toFixed(2) : ''}
                </td>
                <td className="py-2.5 px-2.5 text-right font-mono tabular-nums font-semibold">
                  {filaResultado.inventarioPasivo > 0 ? filaResultado.inventarioPasivo.toFixed(2) : ''}
                </td>
                {/* Naturaleza equilibrador */}
                <td className="py-2.5 px-2.5 text-right font-mono tabular-nums font-semibold">
                  {filaResultado.naturalezaPerdida > 0 ? filaResultado.naturalezaPerdida.toFixed(2) : ''}
                </td>
                <td className="py-2.5 px-2.5 text-right font-mono tabular-nums font-semibold">
                  {filaResultado.naturalezaGanancia > 0 ? filaResultado.naturalezaGanancia.toFixed(2) : ''}
                </td>
                {/* Función equilibrador */}
                <td className="py-2.5 px-2.5 text-right font-mono tabular-nums font-semibold">
                  {filaResultado.funcionPerdida > 0 ? filaResultado.funcionPerdida.toFixed(2) : ''}
                </td>
                <td className="py-2.5 px-2.5 text-right font-mono tabular-nums font-semibold">
                  {filaResultado.funcionGanancia > 0 ? filaResultado.funcionGanancia.toFixed(2) : ''}
                </td>
              </tr>

              {/* Fila 3: SUMAS IGUALES */}
              <tr className="bg-[#FFFFFF] text-[#1D1D1F] border-t border-black/[0.18] border-b-[3px] border-double border-black/[0.22] text-[12px]">
                <td colSpan={2} className="py-2.5 px-3 text-right uppercase font-semibold">
                  SUMAS IGUALES:
                </td>
                <td className="py-2.5 px-2.5 text-right font-mono tabular-nums font-semibold">
                  {sumasIguales.montosDebe.toFixed(2)}
                </td>
                <td className="py-2.5 px-2.5 text-right font-mono tabular-nums font-semibold">
                  {sumasIguales.montosHaber.toFixed(2)}
                </td>
                <td className="py-2.5 px-2.5 text-right font-mono tabular-nums font-semibold">
                  {sumasIguales.saldoDeudor.toFixed(2)}
                </td>
                <td className="py-2.5 px-2.5 text-right font-mono tabular-nums font-semibold">
                  {sumasIguales.saldoAcreedor.toFixed(2)}
                </td>
                <td className="py-2.5 px-2.5 text-right font-mono tabular-nums font-semibold">
                  {sumasIguales.inventarioActivo.toFixed(2)}
                </td>
                <td className="py-2.5 px-2.5 text-right font-mono tabular-nums font-semibold">
                  {sumasIguales.inventarioPasivo.toFixed(2)}
                </td>
                <td className="py-2.5 px-2.5 text-right font-mono tabular-nums font-semibold">
                  {sumasIguales.naturalezaPerdida.toFixed(2)}
                </td>
                <td className="py-2.5 px-2.5 text-right font-mono tabular-nums font-semibold">
                  {sumasIguales.naturalezaGanancia.toFixed(2)}
                </td>
                <td className="py-2.5 px-2.5 text-right font-mono tabular-nums font-semibold">
                  {sumasIguales.funcionPerdida.toFixed(2)}
                </td>
                <td className="py-2.5 px-2.5 text-right font-mono tabular-nums font-semibold">
                  {sumasIguales.funcionGanancia.toFixed(2)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* 5. Modal de Configuración de Mapeo Cuenta -> Función */}
      {modalMapeoOpen && (
        <div className="ui-modal-overlay fixed inset-0 bg-black/35 flex items-center justify-center z-50 p-4">
          <div className="bg-[#FFFFFF] rounded-lg max-w-xl w-full p-5 space-y-4 border border-black/[0.10] shadow-lg text-[#1D1D1F]">
            <div className="flex items-center justify-between border-b border-black/[0.08] pb-3">
              <div>
                <h3 className="font-medium text-[13px] text-[#1D1D1F] flex items-center gap-2">
                  <Settings2 className="w-4 h-4 text-[#6E6E73]" strokeWidth={1.6} />
                  Mapeo Configurable: Cuenta → Rubro de Función
                </h3>

              </div>
              <button
                type="button"
                onClick={() => setModalMapeoOpen(false)}
                className="text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-black/[0.04] p-1.5 rounded-md cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" strokeWidth={1.6} />
              </button>
            </div>

            <div className="space-y-3 text-[12px] max-h-80 overflow-y-auto pr-1">
              <AvisoBanner variante="info" titulo="Regla general PCGE" className="rounded-md">
                Las cuentas 69 (Costo de ventas) y elemento 9 (94 Administración, 95 Ventas, 97 Financieros) alimentan el Estado por Función. Cuentas 70 van a Ingresos y la cuenta 79 queda neutralizada.
              </AvisoBanner>

              <table className="w-full text-left border-collapse text-[12px] bg-[#FFFFFF] border border-black/[0.08] rounded-md overflow-hidden">
                <thead className="bg-[#FFFFFF] text-[#6E6E73] text-[11px] font-medium border-b border-black/[0.10]">
                  <tr>
                    <th className="py-2.5 px-3 font-medium">Cuenta PCGE</th>
                    <th className="py-2.5 px-3 font-medium">Rubro de Función Asignado</th>
                  </tr>
                </thead>
                <tbody className="font-mono">
                  <tr className="hover:bg-black/[0.025] border-b border-black/[0.06]">
                    <td className="py-2.5 px-3 font-medium text-[#1D1D1F]">6911 (Costo de Ventas)</td>
                    <td className="py-2.5 px-3">
                      <SelectorEmergente
                        value={mapeosFuncion['6911'] || 'COSTO_VENTAS'}
                        onChange={(e) => setMapeosFuncion(prev => ({ ...prev, '6911': e.target.value as any }))}
                        className="bg-[#FFFFFF] border border-black/[0.10] rounded-md px-2.5 py-1.5 text-[11.5px] text-[#1D1D1F]"
                      >
                        <option value="COSTO_VENTAS">COSTO DE VENTAS (Pérdida)</option>
                        <option value="EXCLUIDO">EXCLUIR DE FUNCIÓN</option>
                      </SelectorEmergente>
                    </td>
                  </tr>
                  <tr className="hover:bg-black/[0.025] border-b border-black/[0.06]">
                    <td className="py-2.5 px-3 font-medium text-[#1D1D1F]">941 (Gastos de Administración)</td>
                    <td className="py-2.5 px-3">
                      <SelectorEmergente
                        value={mapeosFuncion['941'] || 'GASTOS_ADMIN'}
                        onChange={(e) => setMapeosFuncion(prev => ({ ...prev, '941': e.target.value as any }))}
                        className="bg-[#FFFFFF] border border-black/[0.10] rounded-md px-2.5 py-1.5 text-[11.5px] text-[#1D1D1F]"
                      >
                        <option value="GASTOS_ADMIN">GASTOS DE ADMINISTRACIÓN (Pérdida)</option>
                        <option value="EXCLUIDO">EXCLUIR DE FUNCIÓN</option>
                      </SelectorEmergente>
                    </td>
                  </tr>
                  <tr className="hover:bg-black/[0.025] border-b border-black/[0.06]">
                    <td className="py-2.5 px-3 font-medium text-[#1D1D1F]">951 (Gastos de Ventas)</td>
                    <td className="py-2.5 px-3">
                      <SelectorEmergente
                        value={mapeosFuncion['951'] || 'GASTOS_VENTAS'}
                        onChange={(e) => setMapeosFuncion(prev => ({ ...prev, '951': e.target.value as any }))}
                        className="bg-[#FFFFFF] border border-black/[0.10] rounded-md px-2.5 py-1.5 text-[11.5px] text-[#1D1D1F]"
                      >
                        <option value="GASTOS_VENTAS">GASTOS DE VENTAS (Pérdida)</option>
                        <option value="EXCLUIDO">EXCLUIR DE FUNCIÓN</option>
                      </SelectorEmergente>
                    </td>
                  </tr>
                  <tr className="hover:bg-black/[0.025]">
                    <td className="py-2.5 px-3 font-medium text-[#1D1D1F]">971 (Gastos Financieros)</td>
                    <td className="py-2.5 px-3">
                      <SelectorEmergente
                        value={mapeosFuncion['971'] || 'GASTOS_FINANCIEROS'}
                        onChange={(e) => setMapeosFuncion(prev => ({ ...prev, '971': e.target.value as any }))}
                        className="bg-[#FFFFFF] border border-black/[0.10] rounded-md px-2.5 py-1.5 text-[11.5px] text-[#1D1D1F]"
                      >
                        <option value="GASTOS_FINANCIEROS">GASTOS FINANCIEROS (Pérdida)</option>
                        <option value="EXCLUIDO">EXCLUIR DE FUNCIÓN</option>
                      </SelectorEmergente>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-black/[0.08]">
              <button
                type="button"
                onClick={() => setModalMapeoOpen(false)}
                className="bg-[#1D1D1F] hover:bg-[#323236] text-white font-medium py-2 px-3.5 rounded-md text-[12px] cursor-pointer transition-colors"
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
