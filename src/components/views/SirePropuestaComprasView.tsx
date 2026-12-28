import {useEmpresaPeriodo} from '../../context/EmpresaPeriodoContext';
import { ConsultaRuc } from '../common/ConsultaRuc';
import React, { useRef, useState } from 'react';
import { Download, RefreshCw, Upload } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useAppContext } from '../../context/AppContext';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';
import { TablaDensa, ColumnaTablaDensa } from '../ui/TablaDensa';
import { SelectorPeriodo } from '../ui/SelectorPeriodo';
import { useGenerarAnexoSire, useSirePropuestaPeriodo } from '../../hooks/useSire';
import { descargarArchivoZipBase64, sireApi } from '../../api/sireApi';

interface FilaVistaRce {
  id: string;
  carSunat: string;
  fechaEmision: string;
  tipoComp: string;
  serie: string;
  numero: string;
  rucProveedor: string;
  razonSocial: string;
  biGravada: number;
  igv: number;
  noGravada: number;
  total: number;
  moneda: string;
}

export const SirePropuestaComprasView: React.FC = () => {
  const { state, notify } = useAppContext();
  const empresaId = state.activeEmpresa;
  const {periodo,setPeriodo}=useEmpresaPeriodo();
  const [modoVista, setModoVista] = useState<'PROPUESTA' | 'ERP'>('PROPUESTA');
  const [subiendo, setSubiendo] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();

  const { data, isLoading, isError, error, refetch } = useSirePropuestaPeriodo(empresaId, 'COMPRAS', periodo);
  const generarAnexoMutation = useGenerarAnexoSire(empresaId);

  const filasPropuesta: FilaVistaRce[] = (data?.propuestaSunat?.lineas || []).map((l: any, i: number) => ({
    id: `sunat-${i}-${l.car || l.numero}`,
    carSunat: l.car || '-',
    fechaEmision: l.fechaEmision || '',
    tipoComp: l.tipoComprobante || '01',
    serie: l.serie || '',
    numero: l.numero || '',
    rucProveedor: l.rucEmisor || '',
    razonSocial: l.razonSocialEmisor || '',
    biGravada: Number(l.baseGravada || 0),
    igv: Number(l.igv || 0),
    noGravada: Number(l.baseNoGravada || 0),
    total: Number(l.total || 0),
    moneda: l.moneda || 'PEN',
  }));

  const filasErp: FilaVistaRce[] = (data?.registrosErp || []).map((c: any) => ({
    id: c.id,
    carSunat: c.car || '-',
    fechaEmision: c.fechaEmision || '',
    tipoComp: c.tipoComprobante || '01',
    serie: c.serie || '',
    numero: c.numero || '',
    rucProveedor: c.proveedorRuc || '',
    razonSocial: c.proveedorNombre || '',
    biGravada: Number(c.baseGravada || 0),
    igv: Number(c.igv || 0),
    noGravada: Number(c.baseNoGravada || 0) + Number(c.exonerado || 0),
    total: Number(c.total || 0),
    moneda: c.moneda || 'PEN',
  }));

  const filasMostrar = modoVista === 'PROPUESTA' ? filasPropuesta : filasErp;

  const totales = filasMostrar.reduce(
    (acc, r) => ({
      bi: acc.bi + r.biGravada,
      igv: acc.igv + r.igv,
      total: acc.total + r.total,
    }),
    { bi: 0, igv: 0, total: 0 }
  );

  const handleImportarArchivo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setSubiendo(true);
      const buf = await file.arrayBuffer();
      let binary = '';
      const bytes = new Uint8Array(buf);
      for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
      const base64 = btoa(binary);
      const res = await sireApi.importarPropuestaManual(empresaId, 'COMPRAS', periodo, file.name, base64);
      await queryClient.invalidateQueries({ queryKey: ['sirePropuestaPeriodo', empresaId, 'COMPRAS', periodo] });
      notify(`Propuesta RCE importada desde ${file.name} (${res.totalRegistros || 0} comprobantes)`, 'success');
    } catch (err: any) {
      notify(err.message || 'Error importando propuesta RCE', 'error');
    } finally {
      setSubiendo(false);
      e.target.value = '';
    }
  };

  const handleExportarReemplazoZip = async () => {
    try {
      const res = await generarAnexoMutation.mutateAsync({
        anexo: 'RCE_ANEXO_11',
        periodo,
        sinMovimiento: filasErp.length === 0,
      });
      descargarArchivoZipBase64(res.nombreArchivoZip, res.zipBase64);
      notify(`Reemplazo RCE Anexo 11 (${res.nombreArchivoZip}) generado con ${res.totalFilas} filas`, 'success');
    } catch (err: any) {
      notify(err.message || 'Error generando Anexo 11 RCE', 'error');
    }
  };

  const columnas: ColumnaTablaDensa<FilaVistaRce>[] = [
    { key: 'carSunat', header: 'CAR SUNAT (27 dígitos)', width: '210px', render: (r) => <span className="font-mono text-[11px] font-bold text-[#111827]">{r.carSunat}</span> },
    { key: 'fechaEmision', header: 'F. Emisión', width: '90px', render: (r) => <span className="font-mono text-[#111827]">{r.fechaEmision}</span> },
    { key: 'tipoComp', header: 'Tipo', width: '50px', align: 'center', render: (r) => <span className="font-mono text-[#111827]">{r.tipoComp}</span> },
    { key: 'serie', header: 'Serie', width: '65px', render: (r) => <span className="font-mono text-[#111827]">{r.serie}</span> },
    { key: 'numero', header: 'Número', width: '90px', render: (r) => <span className="font-mono text-[#111827]">{r.numero}</span> },
    { key: 'rucProveedor', header: 'RUC Emisor', width: '205px', render: (r) => <div className="flex items-center gap-2"><span className="font-mono text-[#111827]">{r.rucProveedor}</span><ConsultaRuc empresaId={empresaId} ruc={r.rucProveedor} tipoEntidad="PROVEEDOR" /></div> },
    { key: 'razonSocial', header: 'Razón Social Proveedor', render: (r) => <span className="text-[#111827]">{r.razonSocial}</span> },
    { key: 'moneda', header: 'Mon.', width: '50px', align: 'center', render: (r) => <span className="font-mono text-[#111827]">{r.moneda}</span> },
    { key: 'biGravada', header: 'BI Grav. DG', width: '95px', align: 'right', render: (r) => <span className="font-mono tabular-nums">{r.biGravada.toFixed(2)}</span> },
    { key: 'igv', header: 'IGV DG', width: '85px', align: 'right', render: (r) => <span className="font-mono tabular-nums">{r.igv.toFixed(2)}</span> },
    { key: 'total', header: 'Total CP', width: '95px', align: 'right', render: (r) => <span className="font-mono tabular-nums font-bold text-[#111827]">{r.total.toFixed(2)}</span> },
  ];

  return (
    <div className="flex flex-col h-full bg-[#FFFFFF] text-[#111827]">
      <input
        ref={inputRef}
        type="file"
        accept=".zip,.txt"
        onChange={handleImportarArchivo}
        className="hidden"
      />
      <BarraHerramientasLocal
        titulo="Propuesta de compras"

        acciones={[
          {
            id: 'importar-manual',
            label: subiendo ? 'Importando...' : 'Cargar ZIP/TXT Propuesta',
            icono: Upload,
            onClick: () => inputRef.current?.click(),
          },
          {
            id: 'reemplazo-zip',
            label: 'Exportar Reemplazo ZIP (Anexo 11)',
            icono: Download,
            secundaria: true,
            onClick: handleExportarReemplazoZip,
          },
          {
            id: 'refrescar',
            label: 'Actualizar',
            icono: RefreshCw,
            onClick: () => refetch(),
          },
        ]}
        derecha={<SelectorPeriodo periodo={periodo} onChange={setPeriodo} />}
      />

      <div className="px-3 py-1.5 bg-[#FFFFFF] border-b border-[#111827] flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setModoVista('PROPUESTA')}
            className={`px-2.5 py-1 border rounded-none text-[11px] font-semibold cursor-pointer transition-colors ${
              modoVista === 'PROPUESTA'
                ? 'bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border-[#111827]'
                : 'bg-[#FFFFFF] text-[#111827] border-[#111827] hover:bg-[#F3F4F6]'
            }`}
          >
            Propuesta SUNAT Importada ({filasPropuesta.length})
          </button>
          <button
            type="button"
            onClick={() => setModoVista('ERP')}
            className={`px-2.5 py-1 border rounded-none text-[11px] font-semibold cursor-pointer transition-colors ${
              modoVista === 'ERP'
                ? 'bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border-[#111827]'
                : 'bg-[#FFFFFF] text-[#111827] border-[#111827] hover:bg-[#F3F4F6]'
            }`}
          >
            Compras del ERP para Reemplazo ({filasErp.length})
          </button>
        </div>

        <div className="flex items-center gap-4 text-[11px] font-mono tabular-nums text-[#111827]">
          <span>Base: <strong>{totales.bi.toFixed(2)}</strong></span>
          <span>IGV: <strong>{totales.igv.toFixed(2)}</strong></span>
          <span>Total: <strong className="text-[#111827]">{totales.total.toFixed(2)}</strong></span>
        </div>
      </div>

      <div className="flex-1 p-3 overflow-hidden flex flex-col">
        <TablaDensa
          columnas={columnas}
          datos={filasMostrar}
          rowKey={(r) => r.id}
          cargando={isLoading}
          mensajeError={isError ? (error as any)?.message || 'Error cargando propuesta RCE' : null}
          mensajeVacio={
            modoVista === 'PROPUESTA'
              ? 'No hay propuesta SUNAT cargada para este período. Use "Cargar ZIP/TXT Propuesta" o consulte la pestaña "Compras del ERP".'
              : 'No hay compras registradas en el ERP para este período.'
          }
        />
      </div>
    </div>
  );
};
