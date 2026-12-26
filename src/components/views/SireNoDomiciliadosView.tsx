import { tablaSunat, textoTabla, validarCodigosNoDomiciliados, documentosCreditoNoDomiciliados } from '../../../shared/catalogoSunat';
import { SelectorEmergente } from '../ui/SelectorEmergente';
import React, { useState } from 'react';
import { Plus, Download, Edit3, Trash2, FileText, Eye, CheckCircle2, X } from 'lucide-react';
import { useAppContext } from '../../context/AppContext';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';
import { TablaDensa, ColumnaTablaDensa } from '../ui/TablaDensa';
import { SelectorPeriodo } from '../ui/SelectorPeriodo';
import {
  useSireNoDomiciliados,
  useCrearNoDomiciliado,
  useActualizarNoDomiciliado,
  useEliminarNoDomiciliado,
  useGenerarAnexoSire,
} from '../../hooks/useSire';
import {
  SireNoDomiciliado,
  ResultadoPaqueteSire,
  descargarArchivoZipBase64,
  descargarArchivoTxtUtf8,
} from '../../api/sireApi';

const opciones = (tabla: number, codigos?: string[]) =>
  tablaSunat(tabla).filter(t=>!codigos || codigos.includes(t.codigo)).map(t =>
    <option key={t.codigo} value={t.codigo}>{t.codigo} · {textoTabla(tabla,t)}</option>
  );

const estadoInicialForm = (periodo: string): Omit<SireNoDomiciliado, 'id' | 'empresaId'> => ({
  periodo,
  carSunat: '',
  fechaEmision: `${periodo}-15`,
  tipoComprobante: '91',
  serie: 'INV',
  numero: '',
  valorAdquisiciones: 0,
  otrosConceptos: 0,
  importeTotal: 0,
  tipoDocSustentaCredito: '',
  serieDocSustentaCredito: '',
  anioDua: '',
  numeroDocSustentaCredito: '',
  retencionIgv: 0,
  moneda: 'USD',
  tipoCambio: 0,
  paisResidencia: '',
  razonSocialNoDomiciliado: '',
  domicilioExtranjero: '',
  numIdFiscal: '',
  numIdBeneficiario: '',
  razonSocialBeneficiario: '',
  paisBeneficiario: '',
  vinculoContribuyente: '00',
  rentaBruta: 0,
  deduccionCosto: 0,
  rentaNeta: 0,
  tasaRetencion: 0,
  impuestoRetenido: 0,
  convenioDobleImposicion: '00',
  exoneracionAplicada: '',
  tipoRenta: '',
  modalidadServicio: '',
  aplicaArt76: false,
  carCpModificar: '',
  estado: 'REGISTRADO',
});

export const SireNoDomiciliadosView: React.FC = () => {
  const { state, notify } = useAppContext();
  const empresaId = state.activeEmpresa;
  const [periodo, setPeriodo] = useState(state.activePeriodo || '2026-09');
  const [modalOpen, setModalOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState(() => estadoInicialForm(periodo));
  const [preview, setPreview] = useState<ResultadoPaqueteSire | null>(null);

  const { data: registros = [], isLoading, isError, error } = useSireNoDomiciliados(empresaId, periodo);
  const crearMut = useCrearNoDomiciliado(empresaId);
  const actualizarMut = useActualizarNoDomiciliado(empresaId);
  const eliminarMut = useEliminarNoDomiciliado(empresaId);
  const generarMut = useGenerarAnexoSire(empresaId);

  const abrirNuevo = () => {
    setEditId(null);
    setForm(estadoInicialForm(periodo));
    setModalOpen(true);
  };

  const abrirEditar = (r: SireNoDomiciliado) => {
    setEditId(r.id);
    setForm({
      periodo: r.periodo,
      carSunat: r.carSunat || '',
      fechaEmision: r.fechaEmision,
      tipoComprobante: r.tipoComprobante,
      serie: r.serie || '',
      numero: r.numero,
      valorAdquisiciones: r.valorAdquisiciones,
      otrosConceptos: r.otrosConceptos,
      importeTotal: r.importeTotal,
      tipoDocSustentaCredito: r.tipoDocSustentaCredito || '',
      serieDocSustentaCredito: r.serieDocSustentaCredito || '',
      anioDua: r.anioDua || '',
      numeroDocSustentaCredito: r.numeroDocSustentaCredito || '',
      retencionIgv: r.retencionIgv,
      moneda: r.moneda,
      tipoCambio: r.tipoCambio,
      paisResidencia: r.paisResidencia,
      razonSocialNoDomiciliado: r.razonSocialNoDomiciliado,
      domicilioExtranjero: r.domicilioExtranjero || '',
      numIdFiscal: r.numIdFiscal || '',
      numIdBeneficiario: r.numIdBeneficiario || '',
      razonSocialBeneficiario: r.razonSocialBeneficiario || '',
      paisBeneficiario: r.paisBeneficiario || '',
      vinculoContribuyente: r.vinculoContribuyente,
      rentaBruta: r.rentaBruta,
      deduccionCosto: r.deduccionCosto,
      rentaNeta: r.rentaNeta,
      tasaRetencion: r.tasaRetencion,
      impuestoRetenido: r.impuestoRetenido,
      convenioDobleImposicion: r.convenioDobleImposicion,
      exoneracionAplicada: r.exoneracionAplicada || '',
      tipoRenta: r.tipoRenta,
      modalidadServicio: r.modalidadServicio || '',
      aplicaArt76: r.aplicaArt76,
      carCpModificar: r.carCpModificar || '',
      estado: r.estado,
    });
    setModalOpen(true);
  };

  const recalcularTotales = (patch: Partial<typeof form>) => {
    const next = { ...form, ...patch };
    const total = Number((Number(next.valorAdquisiciones || 0) + Number(next.otrosConceptos || 0)).toFixed(2));
    const rentaBruta = patch.valorAdquisiciones !== undefined ? Number(next.valorAdquisiciones || 0) : Number(next.rentaBruta || 0);
    const rentaNeta = Number(Math.max(0, rentaBruta - Number(next.deduccionCosto || 0)).toFixed(2));
    const impuestoRetenido = Number(((rentaNeta * Number(next.tasaRetencion || 0)) / 100).toFixed(2));
    setForm({ ...next, importeTotal: total, rentaBruta, rentaNeta, impuestoRetenido });
  };

  const handleGuardar = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (!form.paisResidencia || !form.tipoRenta) throw new Error('Seleccione país de residencia y tipo de renta.');
      validarCodigosNoDomiciliados(form);
      if (editId) {
        await actualizarMut.mutateAsync({ registroId: editId, datos: { ...form, periodo } });
        notify('Registro No Domiciliado actualizado', 'success');
      } else {
        await crearMut.mutateAsync({ ...form, periodo });
        notify('Comprobante No Domiciliado registrado', 'success');
      }
      setModalOpen(false);
    } catch (err: any) {
      notify(err.message || 'Error guardando registro No Domiciliado', 'error');
    }
  };

  const handleEliminar = async (id: string) => {
    try {
      await eliminarMut.mutateAsync(id);
      notify('Registro eliminado', 'info');
    } catch (err: any) {
      notify(err.message || 'Error eliminando registro', 'error');
    }
  };

  const generarAnexo9 = async (modo: 'ZIP' | 'TXT' | 'PREVIEW', sinMovimiento = false) => {
    try {
      const res = await generarMut.mutateAsync({
        anexo: 'RCE_ANEXO_9',
        periodo,
        sinMovimiento,
      });
      setPreview(res);
      if (modo === 'ZIP') {
        descargarArchivoZipBase64(res.nombreArchivoZip, res.zipBase64);
        notify(`Archivo ${res.nombreArchivoZip} (Anexo 9 — 080500) descargado`, 'success');
      } else if (modo === 'TXT') {
        descargarArchivoTxtUtf8(res.nombreArchivoTxt, res.contenidoTxt);
        notify(`Archivo ${res.nombreArchivoTxt} descargado`, 'success');
      } else {
        notify(`Validación Anexo 9: ${res.totalFilas} fila(s), ${res.totalCampos} campos`, res.validacion.esValido ? 'success' : 'warning');
      }
    } catch (err: any) {
      notify(err.message || 'Error generando Anexo 9 (080500)', 'error');
    }
  };

  const totales = registros.reduce(
    (acc, r) => ({
      total: acc.total + Number(r.importeTotal || 0),
      renta: acc.renta + Number(r.impuestoRetenido || 0),
    }),
    { total: 0, renta: 0 }
  );

  const columnas: ColumnaTablaDensa<SireNoDomiciliado>[] = [
    { key: 'fechaEmision', header: 'F. Emisión', width: '90px', render: (r) => <span className="font-mono text-[#1D1D1F]">{r.fechaEmision}</span> },
    { key: 'tipoComprobante', header: 'Tipo', width: '50px', align: 'center', render: (r) => <span className="font-mono text-[#1D1D1F]">{r.tipoComprobante}</span> },
    { key: 'doc', header: 'Serie-Nro', width: '125px', render: (r) => <span className="font-mono text-[#1D1D1F]">{r.serie ? `${r.serie}-${r.numero}` : r.numero}</span> },
    { key: 'paisResidencia', header: 'País', width: '65px', align: 'center', render: (r) => <span className="font-mono text-[#1D1D1F]">{r.paisResidencia}</span> },
    { key: 'razonSocialNoDomiciliado', header: 'Sujeto No Domiciliado', render: (r) => <span className="font-bold text-[#1D1D1F]">{r.razonSocialNoDomiciliado}</span> },
    { key: 'numIdFiscal', header: 'ID Fiscal / TIN', width: '105px', render: (r) => <span className="font-mono text-[#1D1D1F]">{r.numIdFiscal || '-'}</span> },
    { key: 'moneda', header: 'Mon.', width: '50px', align: 'center', render: (r) => <span className="font-mono text-[#1D1D1F]">{r.moneda}</span> },
    { key: 'importeTotal', header: 'Importe Total', width: '95px', align: 'right', render: (r) => <span className="font-mono tabular-nums">{r.importeTotal.toFixed(2)}</span> },
    { key: 'impuestoRetenido', header: 'Ret. IR', width: '85px', align: 'right', render: (r) => <span className="font-mono tabular-nums">{r.impuestoRetenido.toFixed(2)}</span> },
    {
      key: 'acciones',
      header: 'Acciones',
      width: '90px',
      align: 'center',
      render: (r) => (
        <div className="inline-flex items-center gap-1">
          <button type="button" onClick={() => abrirEditar(r)} title="Editar" className="p-1 bg-[#FFFFFF] border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] rounded-md cursor-pointer">
            <Edit3 className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => handleEliminar(r.id)} title="Eliminar" className="p-1 bg-[#FFFFFF] border border-black/[0.10] text-[#B91C1C] hover:bg-black/[0.04] rounded-md cursor-pointer">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col h-full bg-[#FFFFFF] text-[#1D1D1F]">
      <BarraHerramientasLocal
        titulo="Compras a no domiciliados"
        acciones={[
          { id: 'nuevo', label: 'Nuevo No Domiciliado', icono: Plus, primario: true, onClick: abrirNuevo },
          { id: 'zip', label: 'Exportar .ZIP (080500)', icono: Download, onClick: () => generarAnexo9('ZIP', false) },
          { id: 'sinmov', label: 'Sin Movimiento (I=0)', icono: FileText, onClick: () => generarAnexo9('ZIP', true) },
          { id: 'preview', label: 'Previsualizar / Validar', icono: Eye, onClick: () => generarAnexo9('PREVIEW', registros.length === 0) },
        ]}
        derecha={<SelectorPeriodo periodo={periodo} onChange={setPeriodo} />}
      />

      <div className="px-3 py-1.5 bg-[#FFFFFF] border-b border-black/[0.08] flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span>
          Nomenclatura oficial: <strong className="font-mono text-[#1D1D1F]">LE{state.activeEmpresaRuc}{periodo.replace('-', '')}00080500021{registros.length > 0 ? '1' : '0'}22.zip</strong>
        </span>
        <div className="flex items-center gap-4 font-mono tabular-nums text-[#1D1D1F]">
          <span>Registros: <strong>{registros.length}</strong></span>
          <span>Importe Adquisiciones: <strong>{totales.total.toFixed(2)}</strong></span>
          <span>Impuesto Retenido IR: <strong className="text-[#1D1D1F]">{totales.renta.toFixed(2)}</strong></span>
        </div>
      </div>

      <div className="flex-1 p-3 overflow-auto flex flex-col gap-3">
        <TablaDensa
          columnas={columnas}
          datos={registros}
          rowKey={(r) => r.id}
          cargando={isLoading}
          mensajeError={isError ? (error as any)?.message || 'Error cargando No Domiciliados' : null}
          mensajeVacio="No hay operaciones con sujetos no domiciliados en este período. Use 'Nuevo No Domiciliado' o 'Sin Movimiento (I=0)'."
        />

        {preview && (
          <div className="border border-black/[0.10] bg-[#FFFFFF] rounded-md p-2.5 text-[11px]">
            <div className="flex items-center justify-between mb-1.5">
              <div className="flex items-center gap-2 font-bold text-[#1D1D1F]">
                <CheckCircle2 className={`w-4 h-4 ${preview.validacion.esValido ? 'text-[#1D1D1F]' : 'text-[#B91C1C]'}`} />
                <span>{preview.nombreArchivoTxt} — {preview.totalFilas} fila(s), {preview.totalCampos} campos</span>
              </div>
              <button
                type="button"
                onClick={() => descargarArchivoTxtUtf8(preview.nombreArchivoTxt, preview.contenidoTxt)}
                className="px-2 py-0.5 bg-[#1D1D1F] hover:bg-[#323236] text-[#FFFFFF] border border-[#1D1D1F] rounded-md text-[11px] font-semibold cursor-pointer"
              >
                Descargar .TXT
              </button>
            </div>
            <pre className="bg-[#FFFFFF] border border-black/[0.10] rounded-md p-2 font-mono text-[10px] text-[#1D1D1F] overflow-x-auto max-h-36">
              {preview.contenidoTxt || '(Archivo vacío válido para período sin movimiento I=0)'}
            </pre>
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="ui-modal-overlay fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form onSubmit={handleGuardar} className="bg-[#FFFFFF] border border-black/[0.10] rounded-xl w-full max-w-4xl max-h-[90vh] flex flex-col">
            <div className="px-3 py-2 bg-[#FFFFFF] border-b border-black/[0.08] text-[#1D1D1F] flex items-center justify-between">
              <span className="text-[12px] font-bold">
                {editId ? 'Editar Operación No Domiciliado (Anexo 9)' : 'Nueva Operación con Sujeto No Domiciliado (Anexo 9 — 080500)'}
              </span>
              <button type="button" onClick={() => setModalOpen(false)} className="p-0.5 text-[#1D1D1F] hover:bg-black/[0.04] border border-black/[0.10] rounded-md cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-3 overflow-y-auto grid grid-cols-3 gap-2.5 text-[11px]">
              {editId && <p className="col-span-3 rounded bg-amber-50 p-2 text-amber-900">Revise el país, el tipo de renta y el convenio. Se actualizaron las denominaciones de las tablas SUNAT. Los códigos guardados se conservan hasta su revisión.</p>}
              <div>
                <label className="block font-bold text-[#1D1D1F] mb-0.5">Tipo Comprobante (Tabla 10)</label>
                <SelectorEmergente value={form.tipoComprobante} onChange={(e) => setForm({ ...form, tipoComprobante: e.target.value })} className="w-full h-7 px-2 border border-black/[0.10] rounded-md bg-[#FFFFFF] text-[#1D1D1F]">
                  <option value="91">91 - Comprobante No Domiciliado</option>
                  <option value="97">97 - Nota de Crédito No Domiciliado</option>
                  <option value="98">98 - Nota de Débito No Domiciliado</option>
                  <option value="00">00 - Otros documentos autorizados</option>
                </SelectorEmergente>
              </div>
              <div>
                <label className="block font-bold text-[#1D1D1F] mb-0.5">Serie / Prefijo</label>
                <input type="text" value={form.serie} onChange={(e) => setForm({ ...form, serie: e.target.value })} className="w-full h-7 px-2 border border-black/[0.10] rounded-md bg-[#FFFFFF] text-[#1D1D1F]" />
              </div>
              <div>
                <label className="block font-bold text-[#1D1D1F] mb-0.5">Número *</label>
                <input type="text" required value={form.numero} onChange={(e) => setForm({ ...form, numero: e.target.value })} className="w-full h-7 px-2 border border-black/[0.10] rounded-md bg-[#FFFFFF] text-[#1D1D1F]" />
              </div>

              <div>
                <label className="block font-bold text-[#1D1D1F] mb-0.5">Fecha Emisión *</label>
                <input type="date" required value={form.fechaEmision} onChange={(e) => setForm({ ...form, fechaEmision: e.target.value })} className="w-full h-7 px-2 border border-black/[0.10] rounded-md bg-[#FFFFFF] text-[#1D1D1F]" />
              </div>
              <div>
                <label className="block font-bold text-[#1D1D1F] mb-0.5">Moneda / Tipo Cambio</label>
                <div className="flex gap-1">
                  <SelectorEmergente value={form.moneda} onChange={(e) => setForm({ ...form, moneda: e.target.value as 'PEN' | 'USD', tipoCambio:e.target.value==='PEN'?1:0 })} className="w-20 h-7 px-1 border border-black/[0.10] rounded-md bg-[#FFFFFF] text-[#1D1D1F]">
                    <option value="USD">USD</option>
                    <option value="PEN">PEN</option>
                  </SelectorEmergente>
                  <input type="number" min="0.001" required step="0.001" value={form.tipoCambio} onChange={(e) => setForm({ ...form, tipoCambio: Number(e.target.value) })} className="flex-1 h-7 px-2 border border-black/[0.10] rounded-md bg-[#FFFFFF] text-[#1D1D1F] text-right font-mono tabular-nums" />
                </div>
              </div>
              <div>
                <label className="block font-bold text-[#1D1D1F] mb-0.5">País Residencia (Tabla 35)</label>
                <SelectorEmergente value={form.paisResidencia} onChange={(e) => setForm({ ...form, paisResidencia: e.target.value })} className="w-full h-7 px-2 border border-black/[0.10] rounded-md bg-[#FFFFFF] text-[#1D1D1F]">
                  <option value="">Seleccione país</option>{opciones(35)}
                </SelectorEmergente>
              </div>

              <div className="col-span-2">
                <label className="block font-bold text-[#1D1D1F] mb-0.5">Razón Social / Nombre del Sujeto No Domiciliado *</label>
                <input type="text" required value={form.razonSocialNoDomiciliado} onChange={(e) => setForm({ ...form, razonSocialNoDomiciliado: e.target.value })} className="w-full h-7 px-2 border border-black/[0.10] rounded-md bg-[#FFFFFF] text-[#1D1D1F]" />
              </div>
              <div>
                <label className="block font-bold text-[#1D1D1F] mb-0.5">ID Fiscal / TIN Extranjero</label>
                <input type="text" value={form.numIdFiscal} onChange={(e) => setForm({ ...form, numIdFiscal: e.target.value })} className="w-full h-7 px-2 border border-black/[0.10] rounded-md bg-[#FFFFFF] text-[#1D1D1F]" />
              </div>

              <div className="col-span-3">
                <label className="block font-bold text-[#1D1D1F] mb-0.5">Domicilio en el Extranjero</label>
                <input type="text" value={form.domicilioExtranjero} onChange={(e) => setForm({ ...form, domicilioExtranjero: e.target.value })} className="w-full h-7 px-2 border border-black/[0.10] rounded-md bg-[#FFFFFF] text-[#1D1D1F]" />
              </div>

              <div>
                <label className="block font-bold text-[#1D1D1F] mb-0.5">Valor Adquisiciones *</label>
                <input type="number" step="0.01" required value={form.valorAdquisiciones} onChange={(e) => recalcularTotales({ valorAdquisiciones: Number(e.target.value) })} className="w-full h-7 px-2 border border-black/[0.10] rounded-md bg-[#FFFFFF] text-[#1D1D1F] text-right font-mono tabular-nums" />
              </div>
              <div>
                <label className="block font-bold text-[#1D1D1F] mb-0.5">Otros Conceptos</label>
                <input type="number" step="0.01" value={form.otrosConceptos} onChange={(e) => recalcularTotales({ otrosConceptos: Number(e.target.value) })} className="w-full h-7 px-2 border border-black/[0.10] rounded-md bg-[#FFFFFF] text-[#1D1D1F] text-right font-mono tabular-nums" />
              </div>
              <div>
                <label className="block font-bold text-[#1D1D1F] mb-0.5">Importe Total</label>
                <input type="number" step="0.01" value={form.importeTotal} onChange={(e) => setForm({ ...form, importeTotal: Number(e.target.value) })} className="w-full h-7 px-2 border border-black/[0.10] rounded-md bg-[#FFFFFF] text-[#1D1D1F] font-bold text-right font-mono tabular-nums" />
              </div>

              <div>
                <label className="block font-bold text-[#1D1D1F] mb-0.5">Documento que sustenta el crédito</label>
                <SelectorEmergente className="w-full h-7 px-2 rounded-md border" value={form.tipoDocSustentaCredito}
                  onChange={e=>setForm({...form,tipoDocSustentaCredito:e.target.value,serieDocSustentaCredito:'',anioDua:'',numeroDocSustentaCredito:''})}>
                  <option value="">Sin sustento</option>{opciones(10,documentosCreditoNoDomiciliados)}
                </SelectorEmergente>
              </div>
              <div>
                <label className="block font-bold text-[#1D1D1F] mb-0.5">Serie / Año DUA / Nro Sustento</label>
                <div className="flex gap-1">
                  {['50','52'].includes(form.tipoDocSustentaCredito || '') ?
                    <SelectorEmergente aria-label="Aduana · Tabla 11" className="w-1/3 h-7 px-1 border rounded-md" value={form.serieDocSustentaCredito}
                      onChange={e=>setForm({...form,serieDocSustentaCredito:e.target.value})}>
                      <option value="">Aduana</option>{opciones(11)}
                    </SelectorEmergente> :
                  <input type="text" value={form.serieDocSustentaCredito} onChange={(e) => setForm({ ...form, serieDocSustentaCredito: e.target.value })} placeholder="Serie" className="w-1/3 h-7 px-1 border border-black/[0.10] rounded-md bg-[#FFFFFF] text-[#1D1D1F]" />}
                  <input type="text" value={form.anioDua} onChange={(e) => setForm({ ...form, anioDua: e.target.value })} placeholder="Año" className="w-1/3 h-7 px-1 border border-black/[0.10] rounded-md bg-[#FFFFFF] text-[#1D1D1F]" />
                  <input type="text" value={form.numeroDocSustentaCredito} onChange={(e) => setForm({ ...form, numeroDocSustentaCredito: e.target.value })} placeholder="Nro" className="w-1/3 h-7 px-1 border border-black/[0.10] rounded-md bg-[#FFFFFF] text-[#1D1D1F]" />
                </div>
              </div>
              <div>
                <label className="block font-bold text-[#1D1D1F] mb-0.5">Retención IGV (No Domiciliado)</label>
                <input type="number" step="0.01" value={form.retencionIgv} onChange={(e) => setForm({ ...form, retencionIgv: Number(e.target.value) })} className="w-full h-7 px-2 border border-black/[0.10] rounded-md bg-[#FFFFFF] text-[#1D1D1F] text-right font-mono tabular-nums" />
              </div>

              <label>Vinculación económica · Tabla 27
                <SelectorEmergente className="mt-1 h-7 w-full rounded-md border px-2" value={form.vinculoContribuyente} onChange={e=>setForm({...form,vinculoContribuyente:e.target.value})}>{opciones(27)}</SelectorEmergente>
              </label>
              <label>Exoneración · Tabla 33
                <SelectorEmergente className="mt-1 h-7 w-full rounded-md border px-2" value={form.exoneracionAplicada} onChange={e=>setForm({...form,exoneracionAplicada:e.target.value})}>
                  <option value="">No aplica</option>{opciones(33)}
                </SelectorEmergente>
              </label>
              <label>País del beneficiario · Tabla 35
                <SelectorEmergente className="mt-1 h-7 w-full rounded-md border px-2" value={form.paisBeneficiario} onChange={e=>setForm({...form,paisBeneficiario:e.target.value})}>
                  <option value="">No aplica</option>{opciones(35)}
                </SelectorEmergente>
              </label>
              <label>Identificación del beneficiario
                <input type="text" className="mt-1 w-full h-7 rounded-md border px-2" value={form.numIdBeneficiario} onChange={e=>setForm({...form,numIdBeneficiario:e.target.value})}/>
              </label>
              <label className="col-span-2">Nombre del beneficiario
                <input type="text" className="mt-1 w-full h-7 rounded-md border px-2" value={form.razonSocialBeneficiario} onChange={e=>setForm({...form,razonSocialBeneficiario:e.target.value})}/>
              </label>
              <div>
                <label className="block font-bold text-[#1D1D1F] mb-0.5">Tipo de Renta (Tabla 31)</label>
                <SelectorEmergente value={form.tipoRenta} onChange={(e) => setForm({ ...form, tipoRenta: e.target.value })} className="w-full h-7 px-2 border border-black/[0.10] rounded-md bg-[#FFFFFF] text-[#1D1D1F]">
                  <option value="">Seleccione la renta</option>{opciones(31)}
                </SelectorEmergente>
              </div>
              <div>
                <label className="block font-bold text-[#1D1D1F] mb-0.5">Convenio Doble Imposición (Tabla 25)</label>
                <SelectorEmergente value={form.convenioDobleImposicion} onChange={(e) => setForm({ ...form, convenioDobleImposicion: e.target.value })} className="w-full h-7 px-2 border border-black/[0.10] rounded-md bg-[#FFFFFF] text-[#1D1D1F]">
                  {opciones(25)}
                </SelectorEmergente>
              </div>
              <div>
                <label className="block font-bold text-[#1D1D1F] mb-0.5">Modalidad Servicio (Tabla 32)</label>
                <SelectorEmergente value={form.modalidadServicio} onChange={(e) => setForm({ ...form, modalidadServicio: e.target.value })} className="w-full h-7 px-2 border border-black/[0.10] rounded-md bg-[#FFFFFF] text-[#1D1D1F]">
                  <option value="">No aplica</option>{opciones(32)}
                </SelectorEmergente>
              </div>

              <div>
                <label className="block font-bold text-[#1D1D1F] mb-0.5">Renta Bruta / Deducción</label>
                <div className="flex gap-1">
                  <input type="number" step="0.01" value={form.rentaBruta} onChange={(e) => recalcularTotales({ rentaBruta: Number(e.target.value) })} className="w-1/2 h-7 px-2 border border-black/[0.10] rounded-md bg-[#FFFFFF] text-[#1D1D1F] text-right font-mono tabular-nums" />
                  <input type="number" step="0.01" value={form.deduccionCosto} onChange={(e) => recalcularTotales({ deduccionCosto: Number(e.target.value) })} className="w-1/2 h-7 px-2 border border-black/[0.10] rounded-md bg-[#FFFFFF] text-[#1D1D1F] text-right font-mono tabular-nums" />
                </div>
              </div>
              <div>
                <label className="block font-bold text-[#1D1D1F] mb-0.5">Tasa Ret. (%) / Impuesto Retenido</label>
                <div className="flex gap-1">
                  <input type="number" step="0.01" value={form.tasaRetencion} onChange={(e) => recalcularTotales({ tasaRetencion: Number(e.target.value) })} className="w-20 h-7 px-2 border border-black/[0.10] rounded-md bg-[#FFFFFF] text-[#1D1D1F] text-right font-mono tabular-nums" />
                  <input type="number" step="0.01" value={form.impuestoRetenido} onChange={(e) => setForm({ ...form, impuestoRetenido: Number(e.target.value) })} className="flex-1 h-7 px-2 border border-black/[0.10] rounded-md bg-[#FFFFFF] text-[#1D1D1F] font-bold text-right font-mono tabular-nums" />
                </div>
              </div>
              <div className="flex items-end pb-1">
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-[#1D1D1F]">
                  <input type="checkbox" checked={form.aplicaArt76} onChange={(e) => setForm({ ...form, aplicaArt76: e.target.checked })} />
                  <span>Aplica Art. 76° último párrafo LIR</span>
                </label>
              </div>
            </div>
            <div className="px-3 py-2 bg-[#FFFFFF] border-t border-black/[0.08] flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="px-3 py-1 border border-black/[0.10] bg-[#FFFFFF] hover:bg-black/[0.04] text-[#1D1D1F] rounded-md text-[11px] font-semibold cursor-pointer">Cancelar</button>
              <button type="submit" disabled={crearMut.isPending || actualizarMut.isPending} className="px-4 py-1 bg-[#1D1D1F] hover:bg-[#323236] text-[#FFFFFF] border border-[#1D1D1F] rounded-md text-[11px] font-semibold cursor-pointer">
                {editId ? 'Guardar Cambios' : 'Registrar Comprobante'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
