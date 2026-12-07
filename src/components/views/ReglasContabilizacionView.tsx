import React, { useState } from 'react';
import { 
  SlidersHorizontal, 
  Layers, 
  CheckCircle2, 
  AlertCircle, 
  Play, 
  Save, 
  Sparkles,
  ArrowRight
} from 'lucide-react';
import { apiClient } from '../../api/client';
import { useToast } from '../../context/ToastContext';

interface ReglasContabilizacionViewProps {
  empresaId: string;
}

export const ReglasContabilizacionView: React.FC<ReglasContabilizacionViewProps> = ({ empresaId }) => {
  const { error } = useToast();
  const [operacionSeleccionada, setOperacionSeleccionada] = useState<string>('COMPRA_SERVICIO');
  const [pctAdmin, setPctAdmin] = useState<number>(60);
  const [pctVentas, setPctVentas] = useState<number>(40);
  const [montoPrueba, setMontoPrueba] = useState<number>(1180);
  const [simulacion, setSimulacion] = useState<any | null>(null);

  const ejecutarPrueba = async () => {
    try {
      const res: any = await apiClient.post(`/empresas/${empresaId}/contabilizacion/previsualizar`, {
        tipoOperacion: operacionSeleccionada,
        total: montoPrueba,
        porcentajeAdmin: pctAdmin,
        porcentajeVentas: pctVentas,
        glosa: `Prueba de regla ${operacionSeleccionada}`
      });
      setSimulacion(res.data);
    } catch (err: any) {
      error(`Error en simulación: ${err.message}`, 'Simulación Fallida');
    }
  };

  return (
    <div className="space-y-3 bg-[#FFFFFF] text-[#1D1D1F] text-[11px]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-black/[0.08] pb-3">
        <div>
          <h2 className="text-[14px] font-bold text-[#1D1D1F] flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-[#1D1D1F]" strokeWidth={1.5} />
            Reglas de Contabilización & Destinos Parametrizables
          </h2>
          <p className="text-[11px] text-[#6E6E73] mt-0.5">
            Configuración por empresa: define las cuentas predeterminadas y las proporciones de destino a gastos de administración (94) y ventas (95).
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        {/* Left: Operation Selector & Destination Proportions */}
        <div className="bg-[#FFFFFF] border border-black/[0.10] rounded-md p-3 space-y-3">
          <h3 className="font-bold text-[#1D1D1F] text-[12px] flex items-center gap-2 border-b border-[#E5E7EB] pb-1.5">
            <Layers className="w-4 h-4 text-[#1D1D1F]" strokeWidth={1.5} />
            Tipo de Operación
          </h3>

          <div className="space-y-1">
            {[
              { id: 'COMPRA_SERVICIO', label: 'Compra de Servicios (Gasto + Destino 94/95)' },
              { id: 'COMPRA_MERCADERIA', label: 'Compra de Mercadería (Destino Almacén 20/61)' },
              { id: 'VENTA', label: 'Venta de Mercaderías (12/40/70)' },
              { id: 'HONORARIO', label: 'Recibos por Honorarios (4ta categoría + 94/95)' },
              { id: 'PLANILLA', label: 'Planilla de Sueldos (PLAME + Destino 94/95)' },
              { id: 'COBRANZA', label: 'Cobranza a Clientes (1041 a 1212)' },
              { id: 'PAGO', label: 'Pago a Proveedores (4212 a 1041)' }
            ].map(op => (
              <button
                key={op.id}
                onClick={() => {
                  setOperacionSeleccionada(op.id);
                  setSimulacion(null);
                }}
                className={`w-full text-left px-2.5 py-1.5 rounded-md border text-[11px] font-semibold cursor-pointer flex items-center justify-between ${
                  operacionSeleccionada === op.id
                    ? 'bg-[#1D1D1F] hover:bg-[#323236] text-[#FFFFFF] border-[#1D1D1F]'
                    : 'bg-[#FFFFFF] hover:bg-black/[0.04] text-[#1D1D1F] border-[#E5E7EB]'
                }`}
              >
                <span>{op.label}</span>
                <ArrowRight className="w-3.5 h-3.5 opacity-70" strokeWidth={1.5} />
              </button>
            ))}
          </div>

          {/* Configuración de Porcentajes de Destino */}
          {(operacionSeleccionada === 'COMPRA_SERVICIO' || operacionSeleccionada === 'HONORARIO' || operacionSeleccionada === 'PLANILLA') && (
            <div className="pt-3 border-t border-black/[0.08] space-y-2.5">
              <h4 className="font-bold text-[11px] text-[#1D1D1F]">Distribución de Gastos por Función</h4>

              <div className="grid grid-cols-2 gap-2.5 text-[11px]">
                <div>
                  <label className="font-semibold text-[#1D1D1F] block mb-1">Cta 941 Administración (%)</label>
                  <input
                    type="number"
                    value={pctAdmin}
                    min={0}
                    max={100}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10) || 0;
                      setPctAdmin(val);
                      setPctVentas(100 - val);
                    }}
                    className="w-full p-1.5 bg-[#FFFFFF] border border-black/[0.10] rounded-md font-mono text-center font-bold text-[#1D1D1F] tabular-nums focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-semibold text-[#1D1D1F] block mb-1">Cta 951 Ventas (%)</label>
                  <input
                    type="number"
                    value={pctVentas}
                    min={0}
                    max={100}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10) || 0;
                      setPctVentas(val);
                      setPctAdmin(100 - val);
                    }}
                    className="w-full p-1.5 bg-[#FFFFFF] border border-black/[0.10] rounded-md font-mono text-center font-bold text-[#1D1D1F] tabular-nums focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-between items-center text-[11px] text-[#6E6E73] pt-1 font-mono tabular-nums">
                <span>Suma de porcentajes:</span>
                <strong className={pctAdmin + pctVentas === 100 ? 'text-[#111827] font-bold' : 'text-[#B91C1C] font-bold'}>
                  {pctAdmin + pctVentas}% {pctAdmin + pctVentas === 100 ? '(Conforme)' : '(Debe sumar 100%)'}
                </strong>
              </div>
            </div>
          )}
        </div>

        {/* Right: Live Test & Resulting Lines */}
        <div className="lg:col-span-2 bg-[#FFFFFF] border border-black/[0.10] rounded-md p-3 space-y-3">
          <div className="flex items-center justify-between border-b border-black/[0.08] pb-2.5 flex-wrap gap-2">
            <div>
              <h3 className="font-bold text-[#1D1D1F] text-[12px]">Simulador de Generación de Partida Doble</h3>
              <p className="text-[11px] text-[#6E6E73]">Prueba que la regla genere líneas cuadradas antes de aplicarla.</p>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-mono tabular-nums">
                <span className="text-[#6E6E73]">Total: S/</span>
                <input
                  type="number"
                  value={montoPrueba}
                  onChange={(e) => setMontoPrueba(parseFloat(e.target.value) || 0)}
                  className="w-24 px-2 py-1 bg-[#FFFFFF] border border-black/[0.10] rounded-md text-right font-bold text-[#1D1D1F] focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={ejecutarPrueba}
                className="px-3 py-1 bg-[#1D1D1F] hover:bg-[#323236] text-[#FFFFFF] border border-[#1D1D1F] font-semibold text-[11px] rounded-md flex items-center gap-1.5 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" strokeWidth={1.5} />
                Ejecutar Simulación
              </button>
            </div>
          </div>

          {/* Resultado de la Simulación */}
          {simulacion ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between bg-[#FFFFFF] p-2.5 rounded-md border border-black/[0.10] text-[11px]">
                <span className="font-semibold text-[#1D1D1F]">{simulacion.glosaGeneral}</span>
                <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold flex items-center gap-1 bg-[#FFFFFF] ${
                  simulacion.cuadrado ? 'border-black/[0.10] text-[#1D1D1F]' : 'border-[#B91C1C] text-[#B91C1C]'
                }`}>
                  {simulacion.cuadrado ? <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.5} /> : <AlertCircle className="w-3.5 h-3.5" strokeWidth={1.5} />}
                  {simulacion.cuadrado ? 'PARTIDA DOBLE CUADRADA' : 'DESCUADRADO'}
                </span>
              </div>

              <div className="border border-black/[0.10] rounded-md overflow-hidden">
                <table className="w-full text-[11px] text-left border-collapse bg-[#FFFFFF]">
                  <thead className="bg-[#FFFFFF] text-[#1D1D1F] font-bold text-[10.5px] border-b border-black/[0.08]">
                    <tr>
                      <th className="py-1.5 px-3">Cuenta</th>
                      <th className="py-1.5 px-3">Denominación</th>
                      <th className="py-1.5 px-3 text-right tabular-nums">Debe (S/)</th>
                      <th className="py-1.5 px-3 text-right tabular-nums">Haber (S/)</th>
                      <th className="py-1.5 px-3">Glosa Línea</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB] font-mono">
                    {simulacion.lineas.map((l: any, idx: number) => (
                      <tr key={idx} className="bg-[#FFFFFF] hover:bg-[#F8FAFC] text-[11px]">
                        <td className="py-1.5 px-3 font-bold text-[#1D1D1F]">{l.codigoCuenta}</td>
                        <td className="py-1.5 px-3 font-sans text-[#1D1D1F]">{l.denominacionCuenta}</td>
                        <td className="py-1.5 px-3 text-right font-bold text-[#1D1D1F] tabular-nums">{l.debe > 0 ? Number(l.debe).toFixed(2) : '—'}</td>
                        <td className="py-1.5 px-3 text-right font-bold text-[#1D1D1F] tabular-nums">{l.haber > 0 ? Number(l.haber).toFixed(2) : '—'}</td>
                        <td className="py-1.5 px-3 font-sans text-[#6E6E73] text-[11px]">{l.glosaLinea}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-[#FFFFFF] font-mono font-bold text-[#1D1D1F] border-t border-black/[0.08] border-b-[3px] border-double border-black/[0.08]">
                      <td colSpan={2} className="py-2 px-3 text-right font-sans">SUMAS TOTALES:</td>
                      <td className="py-2 px-3 text-right tabular-nums">S/ {Number(simulacion.totalDebe).toFixed(2)}</td>
                      <td className="py-2 px-3 text-right tabular-nums">S/ {Number(simulacion.totalHaber).toFixed(2)}</td>
                      <td></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          ) : (
            <div className="py-10 text-center text-[#6E6E73] text-[11px]">
              Haga clic en <strong>Ejecutar Simulación</strong> para ver el desglose contable generado por las reglas.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
