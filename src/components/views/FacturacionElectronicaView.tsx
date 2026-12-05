import React, { useState } from 'react';
import { 
  FileText, 
  Send, 
  FileCheck, 
  Truck, 
  XCircle, 
  Search, 
  Download, 
  Upload, 
  Plus, 
  CheckCircle2, 
  Clock, 
  AlertCircle,
  Eye,
  FileSpreadsheet
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { PestanasTexto } from '../ui/PestanasTexto';
import { SelectorEntidadModal } from '../common/SelectorEntidadModal';
import { useAppContext } from '../../context/AppContext';

interface ComprobanteEmitido {
  id: string;
  tipo: '01' | '03' | '07' | '08' | '09';
  tipoNombre: string;
  serie: string;
  numero: string;
  fechaEmision: string;
  clienteRuc: string;
  clienteRazonSocial: string;
  moneda: 'PEN' | 'USD';
  gravado: number;
  igv: number;
  total: number;
  estadoSunat: 'ACEPTADO' | 'PENDIENTE' | 'RECHAZADO' | 'ANULADO';
  cdrSunat?: string;
}

const FACTURAS_DEMO: ComprobanteEmitido[] = [
  {
    id: 'cpe-001',
    tipo: '01',
    tipoNombre: 'Factura Electrónica',
    serie: 'F001',
    numero: '00001420',
    fechaEmision: '2026-01-28',
    clienteRuc: '20100035392',
    clienteRazonSocial: 'DISTRIBUIDORA INDUSTRIAL FERRETERA S.A.C.',
    moneda: 'PEN',
    gravado: 12500.00,
    igv: 2250.00,
    total: 14750.00,
    estadoSunat: 'ACEPTADO',
    cdrSunat: 'La Factura F001-00001420 ha sido aceptada con éxito por SUNAT.'
  },
  {
    id: 'cpe-002',
    tipo: '01',
    tipoNombre: 'Factura Electrónica',
    serie: 'F001',
    numero: '00001421',
    fechaEmision: '2026-01-29',
    clienteRuc: '20556789123',
    clienteRazonSocial: 'TRANSPORTES & CARGA PESADA DEL SUR S.A.C.',
    moneda: 'PEN',
    gravado: 8400.00,
    igv: 1512.00,
    total: 9912.00,
    estadoSunat: 'ACEPTADO',
    cdrSunat: 'La Factura F001-00001421 ha sido aceptada.'
  },
  {
    id: 'cpe-003',
    tipo: '03',
    tipoNombre: 'Boleta de Venta Electrónica',
    serie: 'B001',
    numero: '00000854',
    fechaEmision: '2026-01-29',
    clienteRuc: '10458921345',
    clienteRazonSocial: 'MENDOZA ALVAREZ CARLOS ALBERTO',
    moneda: 'PEN',
    gravado: 450.00,
    igv: 81.00,
    total: 531.00,
    estadoSunat: 'ACEPTADO'
  },
  {
    id: 'cpe-004',
    tipo: '07',
    tipoNombre: 'Nota de Crédito Electrónica',
    serie: 'FC01',
    numero: '00000112',
    fechaEmision: '2026-01-30',
    clienteRuc: '20100035392',
    clienteRazonSocial: 'DISTRIBUIDORA INDUSTRIAL FERRETERA S.A.C.',
    moneda: 'PEN',
    gravado: -1200.00,
    igv: -216.00,
    total: -1416.00,
    estadoSunat: 'ACEPTADO',
    cdrSunat: 'Nota de crédito aplicada a Factura F001-00001420.'
  },
  {
    id: 'cpe-005',
    tipo: '09',
    tipoNombre: 'Guía de Remisión Remitente (GRE)',
    serie: 'T001',
    numero: '00000318',
    fechaEmision: '2026-01-30',
    clienteRuc: '20556789123',
    clienteRazonSocial: 'TRANSPORTES & CARGA PESADA DEL SUR S.A.C.',
    moneda: 'PEN',
    gravado: 0,
    igv: 0,
    total: 0,
    estadoSunat: 'ACEPTADO'
  }
];

export const FacturacionElectronicaView: React.FC = () => {
  const { success, info } = useToast();
  const { state } = useAppContext();
  const empresaIdActual = typeof state.activeEmpresa === 'string' ? state.activeEmpresa : (state.activeEmpresa as any)?.id || '';
  const [subTab, setSubTab] = useState<'EMISION' | 'COMPROBANTES' | 'GRE' | 'BAJAS' | 'XML_UBL'>('COMPROBANTES');
  const [filtroTexto, setFiltroTexto] = useState('');
  const [filtroTipo, setFiltroTipo] = useState<string>('TODOS');
  const [listaComprobantes, setListaComprobantes] = useState<ComprobanteEmitido[]>(FACTURAS_DEMO);

  // Formulario de emisión rápida
  const [tipoNuevo, setTipoNuevo] = useState<'01' | '03'>('01');
  const [serieNuevo, setSerieNuevo] = useState('F001');
  const [clienteRuc, setClienteRuc] = useState('20601234567');
  const [clienteRazon, setClienteRazon] = useState('INVERSIONES & SERVICIOS GRAFICOS S.A.C.');
  const [descripcionItem, setDescripcionItem] = useState('Servicio de asesoría contable y tributaria mensual');
  const [montoBase, setMontoBase] = useState<number>(3500);

  const igvCalculado = Number((montoBase * 0.18).toFixed(2));
  const totalCalculado = Number((montoBase + igvCalculado).toFixed(2));

  const handleEmitirComprobante = (e: React.FormEvent) => {
    e.preventDefault();
    const nuevoNumero = (listaComprobantes.length + 1422).toString().padStart(8, '0');
    const nuevo: ComprobanteEmitido = {
      id: `cpe-${Date.now()}`,
      tipo: tipoNuevo,
      tipoNombre: tipoNuevo === '01' ? 'Factura Electrónica' : 'Boleta de Venta Electrónica',
      serie: serieNuevo,
      numero: nuevoNumero,
      fechaEmision: new Date().toISOString().split('T')[0],
      clienteRuc,
      clienteRazonSocial: clienteRazon,
      moneda: 'PEN',
      gravado: montoBase,
      igv: igvCalculado,
      total: totalCalculado,
      estadoSunat: 'ACEPTADO',
      cdrSunat: `Comprobante ${serieNuevo}-${nuevoNumero} aceptado en línea por SUNAT.`
    };

    setListaComprobantes([nuevo, ...listaComprobantes]);
    success(`Comprobante ${serieNuevo}-${nuevoNumero} emitido y enviado a SUNAT con éxito.`, 'Emisión Exitosa');
    setSubTab('COMPROBANTES');
  };

  const comprobantesFiltrados = listaComprobantes.filter((c) => {
    const matchTipo = filtroTipo === 'TODOS' || c.tipo === filtroTipo;
    const matchTexto =
      c.serie.toLowerCase().includes(filtroTexto.toLowerCase()) ||
      c.numero.includes(filtroTexto) ||
      c.clienteRazonSocial.toLowerCase().includes(filtroTexto.toLowerCase()) ||
      c.clienteRuc.includes(filtroTexto);
    return matchTipo && matchTexto;
  });

  const totalGravado = comprobantesFiltrados.reduce((acc, c) => acc + c.gravado, 0);
  const totalIgv = comprobantesFiltrados.reduce((acc, c) => acc + c.igv, 0);
  const totalImporte = comprobantesFiltrados.reduce((acc, c) => acc + c.total, 0);

  return (
    <div className="space-y-4 max-w-7xl mx-auto p-3 bg-[#FFFFFF] text-[#1D1D1F]">
      {/* Cabecera del Módulo */}
      <div className="space-y-2">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#6E6E73]" strokeWidth={1.7} />
              <h1 className="text-[15px] font-semibold text-[#1D1D1F] tracking-[-0.01em]">
                Facturación Electrónica SUNAT (UBL 2.1)
              </h1>
            </div>
            <p className="text-[12px] text-[#6E6E73] mt-0.5">
              Emisión y consulta de Facturas, Boletas, Notas de Crédito, Guías de Remisión y Comunicaciones de Baja con firma digital.
            </p>
          </div>
        </div>

        <PestanasTexto
          ariaLabel="Secciones de Facturación Electrónica"
          activa={subTab}
          onChange={setSubTab}
          className="px-0"
          items={[
            { id: 'COMPROBANTES', label: 'Consulta de Comprobantes', contador: listaComprobantes.length },
            { id: 'EMISION', label: 'Nueva Emisión (Factura / Boleta)' },
            { id: 'GRE', label: 'Guías de Remisión (GRE)' },
            { id: 'BAJAS', label: 'Comunicaciones de Baja' },
            { id: 'XML_UBL', label: 'Lector XML UBL / CDR' },
          ]}
          derecha={
            <button
              type="button"
              onClick={() => setSubTab('EMISION')}
              className={
                subTab === 'EMISION' || subTab === 'GRE'
                  ? 'flex items-center gap-1.5 bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] font-normal py-2 px-3 rounded-md text-[12px] cursor-pointer transition'
                  : 'flex items-center gap-1.5 bg-[#1D1D1F] hover:bg-[#323236] text-white font-medium py-2 px-3.5 rounded-md text-[12px] cursor-pointer transition'
              }
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Emitir Comprobante [F3]</span>
            </button>
          }
        />
      </div>

      {/* CONTENIDO 1: Consulta de Comprobantes */}
      {subTab === 'COMPROBANTES' && (
        <div className="space-y-3">
          {/* Barra de Filtros */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-2 bg-[#FFFFFF] p-3 rounded-lg border border-black/[0.08] text-[12px]">
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#6E6E73]" />
                <input
                  type="text"
                  placeholder="Buscar serie, número, cliente..."
                  value={filtroTexto}
                  onChange={(e) => setFiltroTexto(e.target.value)}
                  className="w-full h-8 pl-8 pr-2.5 rounded-md border border-black/[0.10] focus:border-[#1D1D1F] bg-[#FFFFFF] text-[#1D1D1F] text-[12px] outline-none"
                />
              </div>

              <select
                value={filtroTipo}
                onChange={(e) => setFiltroTipo(e.target.value)}
                className="h-8 px-2.5 rounded-md border border-black/[0.10] focus:border-[#1D1D1F] bg-[#FFFFFF] text-[#1D1D1F] text-[12px] outline-none"
              >
                <option value="TODOS">Todos los tipos</option>
                <option value="01">01 - Factura</option>
                <option value="03">03 - Boleta</option>
                <option value="07">07 - Nota de Crédito</option>
                <option value="09">09 - Guía Remisión</option>
              </select>
            </div>

            <div className="text-[#6E6E73] text-[11.5px]">
              Mostrando {comprobantesFiltrados.length} comprobante(s)
            </div>
          </div>

          {/* Tabla de Comprobantes */}
          <div className="border border-black/[0.08] rounded-lg overflow-x-auto bg-[#FFFFFF]">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#FFFFFF] border-b border-black/[0.08] text-[11px] font-medium text-[#6E6E73]">
                  <th className="py-2.5 px-3 font-medium">Tipo</th>
                  <th className="py-2.5 px-3 font-medium">Serie / Número</th>
                  <th className="py-2.5 px-3 font-medium">F. Emisión</th>
                  <th className="py-2.5 px-3 font-medium">Cliente (RUC / Razón Social)</th>
                  <th className="py-2.5 px-3 text-right tabular-nums font-medium">Gravado</th>
                  <th className="py-2.5 px-3 text-right tabular-nums font-medium">IGV</th>
                  <th className="py-2.5 px-3 text-right tabular-nums font-medium">Total</th>
                  <th className="py-2.5 px-3 text-center font-medium">Estado SUNAT</th>
                  <th className="py-2.5 px-3 text-center font-medium">Acciones</th>
                </tr>
              </thead>
              <tbody className="text-[12px] text-[#1D1D1F]">
                {comprobantesFiltrados.map((item) => {
                  const esAlerta = item.estadoSunat === 'ANULADO' || item.estadoSunat === 'RECHAZADO';
                  return (
                    <tr key={item.id} className="bg-[#FFFFFF] hover:bg-black/[0.025] border-b border-black/[0.06] transition-colors">
                      <td className="py-2.5 px-3 text-[#1D1D1F]">
                        <span className="inline-block font-mono bg-black/[0.03] border border-black/[0.08] text-[#1D1D1F] px-1.5 py-0.5 rounded text-[10.5px] font-medium mr-1.5">
                          {item.tipo}
                        </span>
                        {item.tipoNombre}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-medium text-[#1D1D1F] whitespace-nowrap">
                        {item.serie}-{item.numero}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[#6E6E73] whitespace-nowrap">
                        {item.fechaEmision}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-mono text-[#6E6E73] text-[10.5px]">
                          {item.clienteRuc}
                        </div>
                        <div className="font-medium text-[#1D1D1F] truncate max-w-xs">
                          {item.clienteRazonSocial}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#1D1D1F]">
                        {item.gravado.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#1D1D1F]">
                        {item.igv.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-[#1D1D1F]">
                        {item.total.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10.5px] font-medium ${
                            esAlerta
                              ? 'border-red-300 text-red-700 bg-red-500/[0.06]'
                              : 'border-black/[0.08] text-[#1D1D1F] bg-black/[0.02]'
                          }`}
                        >
                          <CheckCircle2 className="w-3 h-3 mr-1" />
                          {item.estadoSunat}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => info(`Descargando XML firmado de ${item.serie}-${item.numero}`)}
                            title="Descargar XML UBL 2.1"
                            className="p-2 bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] rounded-md cursor-pointer transition"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => info(`Visualizando CDR de ${item.serie}-${item.numero}: ${item.cdrSunat || 'Aceptado'}`)}
                            title="Ver CDR de SUNAT"
                            className="p-2 bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] rounded-md cursor-pointer transition"
                          >
                            <FileCheck className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="bg-black/[0.02] text-[12px] font-medium text-[#1D1D1F]">
                <tr className="border-t border-black/[0.10]">
                  <td colSpan={4} className="py-2.5 px-3">
                    TOTAL ({comprobantesFiltrados.length} comprobantes)
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                    {totalGravado.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                    {totalIgv.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold">
                    {totalImporte.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
                  </td>
                  <td colSpan={2}></td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* CONTENIDO 2: Formulario de Emisión */}
      {subTab === 'EMISION' && (
        <div className="bg-[#FFFFFF] border border-black/[0.08] rounded-lg p-5 max-w-3xl">
          <h2 className="text-[12px] font-medium uppercase tracking-wide text-[#6E6E73] border-b border-black/[0.08] pb-2 mb-4">
            Emisión de Comprobante de Pago Electrónico (CPE)
          </h2>

          <form onSubmit={handleEmitirComprobante} className="space-y-3.5 text-[12px]">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">
                  Tipo de Comprobante
                </label>
                <select
                  value={tipoNuevo}
                  onChange={(e) => {
                    const t = e.target.value as '01' | '03';
                    setTipoNuevo(t);
                    setSerieNuevo(t === '01' ? 'F001' : 'B001');
                  }}
                  className="w-full h-8 px-2.5 rounded-md border border-black/[0.10] focus:border-[#1D1D1F] bg-[#FFFFFF] text-[#1D1D1F] text-[12px] outline-none"
                >
                  <option value="01">01 - Factura Electrónica</option>
                  <option value="03">03 - Boleta de Venta Electrónica</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">
                  Serie
                </label>
                <input
                  type="text"
                  value={serieNuevo}
                  onChange={(e) => setSerieNuevo(e.target.value.toUpperCase())}
                  className="w-full h-8 px-2.5 rounded-md border border-black/[0.10] focus:border-[#1D1D1F] bg-[#FFFFFF] text-[#1D1D1F] text-[12px] font-mono font-medium outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">
                  Moneda
                </label>
                <input
                  type="text"
                  disabled
                  value="PEN - SOLES"
                  className="w-full h-8 px-2.5 rounded-md border border-black/[0.08] bg-black/[0.02] text-[#6E6E73] text-[12px]"
                />
              </div>
            </div>

            <SelectorEntidadModal
              empresaId={empresaIdActual}
              value=""
              valorTextoResumen={clienteRuc ? `${clienteRuc} — ${clienteRazon}` : ''}
              onChange={(_id, entidad) => {
                if (entidad) {
                  setClienteRuc(entidad.numeroDocumento);
                  setClienteRazon(entidad.razonSocial);
                } else {
                  setClienteRuc('');
                  setClienteRazon('');
                }
              }}
              tipoEntidad="CLIENTE"
              label="Seleccionar Cliente o Consultar RUC SUNAT"
              placeholder="Clic para buscar cliente o consultar RUC..."
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">
                  RUC / DNI del Cliente
                </label>
                <input
                  type="text"
                  value={clienteRuc}
                  onChange={(e) => setClienteRuc(e.target.value)}
                  className="w-full h-8 px-2.5 rounded-md border border-black/[0.10] focus:border-[#1D1D1F] bg-[#FFFFFF] text-[#1D1D1F] text-[12px] font-mono outline-none"
                  required
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">
                  Razón Social / Nombre Completo
                </label>
                <input
                  type="text"
                  value={clienteRazon}
                  onChange={(e) => setClienteRazon(e.target.value)}
                  className="w-full h-8 px-2.5 rounded-md border border-black/[0.10] focus:border-[#1D1D1F] bg-[#FFFFFF] text-[#1D1D1F] text-[12px] outline-none"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">
                Descripción del Bien o Servicio
              </label>
              <textarea
                rows={2}
                value={descripcionItem}
                onChange={(e) => setDescripcionItem(e.target.value)}
                className="w-full p-2.5 rounded-md border border-black/[0.10] focus:border-[#1D1D1F] bg-[#FFFFFF] text-[#1D1D1F] text-[12px] outline-none"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-black/[0.08]">
              <div>
                <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">
                  Base Imponible (S/)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={montoBase}
                  onChange={(e) => setMontoBase(Number(e.target.value))}
                  className="w-full h-8 px-2.5 rounded-md border border-black/[0.10] focus:border-[#1D1D1F] bg-[#FFFFFF] text-[#1D1D1F] text-[12px] font-mono tabular-nums text-right outline-none"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">
                  IGV 18% (S/)
                </label>
                <input
                  type="text"
                  disabled
                  value={igvCalculado.toFixed(2)}
                  className="w-full h-8 px-2.5 rounded-md border border-black/[0.08] bg-black/[0.02] text-[#6E6E73] text-[12px] font-mono tabular-nums text-right font-medium"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#1D1D1F] mb-1">
                  Total Comprobante (S/)
                </label>
                <input
                  type="text"
                  disabled
                  value={totalCalculado.toFixed(2)}
                  className="w-full h-8 px-2.5 rounded-md border border-black/[0.14] bg-black/[0.02] text-[#1D1D1F] font-mono tabular-nums text-right font-semibold text-[12px]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-black/[0.08]">
              <button
                type="button"
                onClick={() => setSubTab('COMPROBANTES')}
                className="bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] font-normal py-2 px-3 rounded-md text-[12px] cursor-pointer transition"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="flex items-center gap-1.5 bg-[#1D1D1F] hover:bg-[#323236] text-white font-medium py-2 px-3.5 rounded-md text-[12px] cursor-pointer transition"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Emitir y Firmar Electrónicamente</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CONTENIDO 3: Guías de Remisión Electrónica */}
      {subTab === 'GRE' && (
        <div className="bg-[#FFFFFF] border border-black/[0.08] rounded-lg p-6 text-center text-[12px]">
          <Truck className="w-8 h-8 text-[#6E6E73] mx-auto mb-2" strokeWidth={1.5} />
          <h3 className="text-[13px] font-semibold text-[#1D1D1F]">
            Guías de Remisión Electrónica (GRE Remitente y Transportista)
          </h3>
          <p className="text-[#6E6E73] max-w-md mx-auto mt-1">
            Módulo habilitado para la emisión de GRE conforme a la R.S. 123-2022/SUNAT con código QR y validación de placa de vehículo y licencia de conducir.
          </p>
          <div className="mt-4">
            <button
              type="button"
              onClick={() => info('Abriendo asistente de Guía de Remisión Electrónica (GRE Remitente).')}
              className="bg-[#1D1D1F] hover:bg-[#323236] text-white font-medium py-2 px-3.5 rounded-md text-[12px] cursor-pointer transition"
            >
              + Nueva Guía de Remisión (GRE)
            </button>
          </div>
        </div>
      )}

      {/* CONTENIDO 4: Comunicación de Baja */}
      {subTab === 'BAJAS' && (
        <div className="bg-[#FFFFFF] border border-black/[0.08] rounded-lg p-6 text-center text-[12px]">
          <XCircle className="w-8 h-8 text-[#6E6E73] mx-auto mb-2" strokeWidth={1.5} />
          <h3 className="text-[13px] font-semibold text-[#1D1D1F]">
            Comunicaciones de Baja y Anulación de Comprobantes
          </h3>
          <p className="text-[#6E6E73] max-w-md mx-auto mt-1">
            Envío de resúmenes de anulación dentro del plazo máximo de 7 días calendario posteriores a la emisión del comprobante.
          </p>
        </div>
      )}

      {/* CONTENIDO 5: Lector XML UBL / CDR */}
      {subTab === 'XML_UBL' && (
        <div className="bg-[#FFFFFF] border border-black/[0.08] rounded-lg p-6 text-[12px]">
          <div className="border border-dashed border-black/[0.14] rounded-lg p-8 text-center bg-black/[0.01]">
            <Upload className="w-7 h-7 text-[#6E6E73] mx-auto mb-2" strokeWidth={1.5} />
            <h4 className="font-medium text-[#1D1D1F]">
              Arrastra aquí archivos XML o paquetes ZIP de Comprobantes o CDR
            </h4>
            <p className="text-[#6E6E73] text-[11.5px] mt-1">
              Validación criptográfica de firma digital XAdES-BES y estructura estándar UBL 2.1
            </p>
            <button
              type="button"
              onClick={() => info('Explorador de archivos abierto para cargar XML UBL 2.1')}
              className="mt-4 bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] font-normal py-2 px-3 rounded-md text-[12px] cursor-pointer transition"
            >
              Seleccionar XML / CDR desde el equipo
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
