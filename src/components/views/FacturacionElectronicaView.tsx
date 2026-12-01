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
    <div className="space-y-3 max-w-7xl mx-auto p-3 bg-[#FFFFFF] text-[#111827]">
      {/* Cabecera del Módulo */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#111827] pb-2.5">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1 border border-[#111827] bg-[#FFFFFF] text-[#111827] rounded-none">
              <FileText className="w-4 h-4" />
            </span>
            <h1 className="text-sm font-bold text-[#111827]">
              Facturación Electrónica SUNAT (UBL 2.1)
            </h1>
          </div>
          <p className="text-[11px] text-[#4B5563] mt-0.5">
            Emisión y consulta de Facturas, Boletas, Notas de Crédito, Guías de Remisión y Comunicaciones de Baja con firma digital.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setSubTab('EMISION')}
            className="flex items-center gap-1.5 px-3 h-7 rounded-none bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border border-[#111827] text-[11px] font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Emitir Comprobante [F3]</span>
          </button>
        </div>
      </div>

      {/* Pestañas secundarias de navegación del módulo */}
      <div className="flex bg-[#FFFFFF] border-b border-[#E5E7EB] text-[11px] gap-1">
        <button
          onClick={() => setSubTab('COMPROBANTES')}
          className={`px-3 py-1.5 border-b-2 transition-colors cursor-pointer ${
            subTab === 'COMPROBANTES'
              ? 'border-[#111827] text-[#111827] font-bold'
              : 'border-transparent text-[#4B5563] hover:text-[#111827]'
          }`}
        >
          Consulta de Comprobantes ({listaComprobantes.length})
        </button>
        <button
          onClick={() => setSubTab('EMISION')}
          className={`px-3 py-1.5 border-b-2 transition-colors cursor-pointer ${
            subTab === 'EMISION'
              ? 'border-[#111827] text-[#111827] font-bold'
              : 'border-transparent text-[#4B5563] hover:text-[#111827]'
          }`}
        >
          Nueva Emisión (Factura / Boleta)
        </button>
        <button
          onClick={() => setSubTab('GRE')}
          className={`px-3 py-1.5 border-b-2 transition-colors cursor-pointer ${
            subTab === 'GRE'
              ? 'border-[#111827] text-[#111827] font-bold'
              : 'border-transparent text-[#4B5563] hover:text-[#111827]'
          }`}
        >
          Guías de Remisión (GRE)
        </button>
        <button
          onClick={() => setSubTab('BAJAS')}
          className={`px-3 py-1.5 border-b-2 transition-colors cursor-pointer ${
            subTab === 'BAJAS'
              ? 'border-[#111827] text-[#111827] font-bold'
              : 'border-transparent text-[#4B5563] hover:text-[#111827]'
          }`}
        >
          Comunicaciones de Baja
        </button>
        <button
          onClick={() => setSubTab('XML_UBL')}
          className={`px-3 py-1.5 border-b-2 transition-colors cursor-pointer ${
            subTab === 'XML_UBL'
              ? 'border-[#111827] text-[#111827] font-bold'
              : 'border-transparent text-[#4B5563] hover:text-[#111827]'
          }`}
        >
          Lector XML UBL / CDR
        </button>
      </div>

      {/* CONTENIDO 1: Consulta de Comprobantes */}
      {subTab === 'COMPROBANTES' && (
        <div className="space-y-3">
          {/* Barra de Filtros */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-2 bg-[#FFFFFF] p-2 rounded-none border border-[#111827] text-[11px]">
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 absolute left-2 top-1.5 text-[#4B5563]" />
                <input
                  type="text"
                  placeholder="Buscar serie, número, cliente..."
                  value={filtroTexto}
                  onChange={(e) => setFiltroTexto(e.target.value)}
                  className="w-full h-6 pl-7 pr-2 rounded-none border border-[#CBD5E1] focus:border-[#111827] bg-[#FFFFFF] text-[#111827] text-[11px] outline-none"
                />
              </div>

              <select
                value={filtroTipo}
                onChange={(e) => setFiltroTipo(e.target.value)}
                className="h-6 px-2 rounded-none border border-[#CBD5E1] focus:border-[#111827] bg-[#FFFFFF] text-[#111827] text-[11px] outline-none"
              >
                <option value="TODOS">Todos los tipos</option>
                <option value="01">01 - Factura</option>
                <option value="03">03 - Boleta</option>
                <option value="07">07 - Nota de Crédito</option>
                <option value="09">09 - Guía Remisión</option>
              </select>
            </div>

            <div className="text-[#4B5563] text-[11px]">
              Mostrando {comprobantesFiltrados.length} comprobante(s)
            </div>
          </div>

          {/* Tabla de Comprobantes */}
          <div className="border border-[#111827] rounded-none overflow-x-auto bg-[#FFFFFF]">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#FFFFFF] border-b border-[#111827] text-[10.5px] font-bold text-[#111827]">
                  <th className="py-1.5 px-2.5">Tipo</th>
                  <th className="py-1.5 px-2.5">Serie / Número</th>
                  <th className="py-1.5 px-2.5">F. Emisión</th>
                  <th className="py-1.5 px-2.5">Cliente (RUC / Razón Social)</th>
                  <th className="py-1.5 px-2.5 text-right tabular-nums">Gravado</th>
                  <th className="py-1.5 px-2.5 text-right tabular-nums">IGV</th>
                  <th className="py-1.5 px-2.5 text-right tabular-nums">Total</th>
                  <th className="py-1.5 px-2.5 text-center">Estado SUNAT</th>
                  <th className="py-1.5 px-2.5 text-center">Acciones</th>
                </tr>
              </thead>
              <tbody className="text-[11px] text-[#111827]">
                {comprobantesFiltrados.map((item) => {
                  const esAlerta = item.estadoSunat === 'ANULADO' || item.estadoSunat === 'RECHAZADO';
                  return (
                    <tr key={item.id} className="bg-[#FFFFFF] hover:bg-[#F8FAFC] border-b border-[#E5E7EB] transition-colors">
                      <td className="py-1.5 px-2.5 text-[#111827]">
                        <span className="inline-block font-mono bg-[#FFFFFF] border border-[#111827] text-[#111827] px-1.5 py-0.2 rounded-none text-[10px] font-semibold mr-1.5">
                          {item.tipo}
                        </span>
                        {item.tipoNombre}
                      </td>
                      <td className="py-1.5 px-2.5 font-mono font-bold text-[#111827] whitespace-nowrap">
                        {item.serie}-{item.numero}
                      </td>
                      <td className="py-1.5 px-2.5 font-mono text-[#4B5563] whitespace-nowrap">
                        {item.fechaEmision}
                      </td>
                      <td className="py-1.5 px-2.5">
                        <div className="font-mono text-[#4B5563] text-[10px]">
                          {item.clienteRuc}
                        </div>
                        <div className="font-semibold text-[#111827] truncate max-w-xs">
                          {item.clienteRazonSocial}
                        </div>
                      </td>
                      <td className="py-1.5 px-2.5 text-right font-mono tabular-nums text-[#111827]">
                        {item.gravado.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-1.5 px-2.5 text-right font-mono tabular-nums text-[#111827]">
                        {item.igv.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-1.5 px-2.5 text-right font-mono tabular-nums font-bold text-[#111827]">
                        {item.total.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-1.5 px-2.5 text-center">
                        <span
                          className={`inline-flex items-center px-1.5 py-0.5 rounded-none bg-[#FFFFFF] border text-[10px] font-semibold ${
                            esAlerta
                              ? 'border-[#B91C1C] text-[#B91C1C]'
                              : 'border-[#111827] text-[#111827]'
                          }`}
                        >
                          <CheckCircle2 className="w-3 h-3 mr-1" />
                          {item.estadoSunat}
                        </span>
                      </td>
                      <td className="py-1.5 px-2.5 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            onClick={() => info(`Descargando XML firmado de ${item.serie}-${item.numero}`)}
                            title="Descargar XML UBL 2.1"
                            className="p-1 bg-[#FFFFFF] border border-[#111827] text-[#111827] hover:bg-[#F3F4F6] rounded-none cursor-pointer"
                          >
                            <Download className="w-3 h-3" />
                          </button>
                          <button
                            onClick={() => info(`Visualizando CDR de ${item.serie}-${item.numero}: ${item.cdrSunat || 'Aceptado'}`)}
                            title="Ver CDR de SUNAT"
                            className="p-1 bg-[#FFFFFF] border border-[#111827] text-[#111827] hover:bg-[#F3F4F6] rounded-none cursor-pointer"
                          >
                            <FileCheck className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="bg-[#FFFFFF] text-[11px] font-bold text-[#111827]">
                <tr>
                  <td colSpan={4} className="py-1.5 px-2.5 border-t border-[#111827] border-b-[3px] border-double">
                    TOTAL ({comprobantesFiltrados.length} comprobantes)
                  </td>
                  <td className="py-1.5 px-2.5 text-right font-mono tabular-nums border-t border-[#111827] border-b-[3px] border-double">
                    {totalGravado.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="py-1.5 px-2.5 text-right font-mono tabular-nums border-t border-[#111827] border-b-[3px] border-double">
                    {totalIgv.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="py-1.5 px-2.5 text-right font-mono tabular-nums border-t border-[#111827] border-b-[3px] border-double">
                    {totalImporte.toLocaleString('es-PE', { minimumFractionDigits: 2 })}
                  </td>
                  <td colSpan={2} className="border-t border-[#111827] border-b-[3px] border-double"></td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* CONTENIDO 2: Formulario de Emisión */}
      {subTab === 'EMISION' && (
        <div className="bg-[#FFFFFF] border border-[#111827] rounded-none p-4 max-w-3xl">
          <h2 className="text-[10px] font-bold uppercase tracking-wide text-[#111827] border-b border-[#111827] pb-0.5 mb-2">
            Emisión de Comprobante de Pago Electrónico (CPE)
          </h2>

          <form onSubmit={handleEmitirComprobante} className="space-y-3 text-[11px]">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[10px] font-bold text-[#111827] mb-1">
                  Tipo de Comprobante
                </label>
                <select
                  value={tipoNuevo}
                  onChange={(e) => {
                    const t = e.target.value as '01' | '03';
                    setTipoNuevo(t);
                    setSerieNuevo(t === '01' ? 'F001' : 'B001');
                  }}
                  className="w-full h-6 px-2 rounded-none border border-[#CBD5E1] focus:border-[#111827] bg-[#FFFFFF] text-[#111827] text-[11px] outline-none"
                >
                  <option value="01">01 - Factura Electrónica</option>
                  <option value="03">03 - Boleta de Venta Electrónica</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-[#111827] mb-1">
                  Serie
                </label>
                <input
                  type="text"
                  value={serieNuevo}
                  onChange={(e) => setSerieNuevo(e.target.value.toUpperCase())}
                  className="w-full h-6 px-2 rounded-none border border-[#CBD5E1] focus:border-[#111827] bg-[#FFFFFF] text-[#111827] text-[11px] font-mono font-semibold outline-none"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-[#111827] mb-1">
                  Moneda
                </label>
                <input
                  type="text"
                  disabled
                  value="PEN - SOLES"
                  className="w-full h-6 px-2 rounded-none border border-[#CBD5E1] bg-[#FFFFFF] text-[#4B5563] text-[11px]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[10px] font-bold text-[#111827] mb-1">
                  RUC / DNI del Cliente
                </label>
                <input
                  type="text"
                  value={clienteRuc}
                  onChange={(e) => setClienteRuc(e.target.value)}
                  className="w-full h-6 px-2 rounded-none border border-[#CBD5E1] focus:border-[#111827] bg-[#FFFFFF] text-[#111827] text-[11px] font-mono outline-none"
                  required
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[10px] font-bold text-[#111827] mb-1">
                  Razón Social / Nombre Completo
                </label>
                <input
                  type="text"
                  value={clienteRazon}
                  onChange={(e) => setClienteRazon(e.target.value)}
                  className="w-full h-6 px-2 rounded-none border border-[#CBD5E1] focus:border-[#111827] bg-[#FFFFFF] text-[#111827] text-[11px] font-medium outline-none"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold text-[#111827] mb-1">
                Descripción del Bien o Servicio
              </label>
              <textarea
                rows={2}
                value={descripcionItem}
                onChange={(e) => setDescripcionItem(e.target.value)}
                className="w-full p-2 rounded-none border border-[#CBD5E1] focus:border-[#111827] bg-[#FFFFFF] text-[#111827] text-[11px] outline-none"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-[#111827]">
              <div>
                <label className="block text-[10px] font-bold text-[#111827] mb-1">
                  Base Imponible (S/)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={montoBase}
                  onChange={(e) => setMontoBase(Number(e.target.value))}
                  className="w-full h-6 px-2 rounded-none border border-[#CBD5E1] focus:border-[#111827] bg-[#FFFFFF] text-[#111827] text-[11px] font-mono tabular-nums text-right outline-none"
                  required
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-[#111827] mb-1">
                  IGV 18% (S/)
                </label>
                <input
                  type="text"
                  disabled
                  value={igvCalculado.toFixed(2)}
                  className="w-full h-6 px-2 rounded-none border border-[#CBD5E1] bg-[#FFFFFF] text-[#4B5563] text-[11px] font-mono tabular-nums text-right font-semibold"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-[#111827] mb-1">
                  Total Comprobante (S/)
                </label>
                <input
                  type="text"
                  disabled
                  value={totalCalculado.toFixed(2)}
                  className="w-full h-6 px-2 rounded-none border border-[#111827] bg-[#FFFFFF] text-[#111827] font-mono tabular-nums text-right font-bold text-[11px]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[#E5E7EB]">
              <button
                type="button"
                onClick={() => setSubTab('COMPROBANTES')}
                className="px-3 h-7 rounded-none bg-[#FFFFFF] border border-[#111827] text-[#111827] hover:bg-[#F3F4F6] text-[11px] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="flex items-center gap-1.5 px-4 h-7 rounded-none bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border border-[#111827] text-[11px] font-semibold cursor-pointer"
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
        <div className="bg-[#FFFFFF] border border-[#111827] rounded-none p-6 text-center text-[11px]">
          <Truck className="w-8 h-8 text-[#111827] mx-auto mb-2" />
          <h3 className="text-xs font-bold text-[#111827]">
            Guías de Remisión Electrónica (GRE Remitente y Transportista)
          </h3>
          <p className="text-[#4B5563] max-w-md mx-auto mt-1">
            Módulo habilitado para la emisión de GRE conforme a la R.S. 123-2022/SUNAT con código QR y validación de placa de vehículo y licencia de conducir.
          </p>
          <div className="mt-4">
            <button
              onClick={() => info('Abriendo asistente de Guía de Remisión Electrónica (GRE Remitente).')}
              className="px-3 h-7 rounded-none bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border border-[#111827] font-semibold text-[11px] cursor-pointer"
            >
              + Nueva Guía de Remisión (GRE)
            </button>
          </div>
        </div>
      )}

      {/* CONTENIDO 4: Comunicación de Baja */}
      {subTab === 'BAJAS' && (
        <div className="bg-[#FFFFFF] border border-[#111827] rounded-none p-6 text-center text-[11px]">
          <XCircle className="w-8 h-8 text-[#111827] mx-auto mb-2" />
          <h3 className="text-xs font-bold text-[#111827]">
            Comunicaciones de Baja y Anulación de Comprobantes
          </h3>
          <p className="text-[#4B5563] max-w-md mx-auto mt-1">
            Envío de resúmenes de anulación dentro del plazo máximo de 7 días calendario posteriores a la emisión del comprobante.
          </p>
        </div>
      )}

      {/* CONTENIDO 5: Lector XML UBL / CDR */}
      {subTab === 'XML_UBL' && (
        <div className="bg-[#FFFFFF] border border-[#111827] rounded-none p-6 text-[11px]">
          <div className="border border-dashed border-[#111827] rounded-none p-8 text-center bg-[#FFFFFF]">
            <Upload className="w-7 h-7 text-[#4B5563] mx-auto mb-2" />
            <h4 className="font-bold text-[#111827]">
              Arrastra aquí archivos XML o paquetes ZIP de Comprobantes o CDR
            </h4>
            <p className="text-[#4B5563] text-[10.5px] mt-1">
              Validación criptográfica de firma digital XAdES-BES y estructura estándar UBL 2.1
            </p>
            <button
              onClick={() => info('Explorador de archivos abierto para cargar XML UBL 2.1')}
              className="mt-3 px-3 h-7 rounded-none bg-[#FFFFFF] border border-[#111827] text-[#111827] hover:bg-[#F3F4F6] text-[11px] font-semibold cursor-pointer"
            >
              Seleccionar XML / CDR desde el equipo
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
