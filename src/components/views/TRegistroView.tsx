import {apiClient} from '../../api/client';
const originales = [
  ['IDE','Identificación'],['DIR','Direcciones'],['TRA','Datos laborales'],['SSA','Seguridad social'],
  ['PEN','Pensionistas'],['PFL','Personal en formación'],['TER','Personal de terceros'],
  ['SEP','Educación pendiente'],['SET','Situación educativa'],['RPI','Inconsistencias de pensiones']
] as const;
import React, { useState, useEffect } from 'react';
import { Download, FileArchive, Eye, RefreshCw } from 'lucide-react';
import { useEmpresaPeriodo } from '../../context/EmpresaPeriodoContext';
import { useToast } from '../../context/ToastContext';
import { useExportarTRegistro } from '../../hooks/useTesoreriaPlanilla';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';
import { TablaDensa, ColumnaTablaDensa } from '../ui/TablaDensa';
import { VentanaModal } from '../ui/VentanaModal';

interface ArchivoTRegistroItem {
  codigo: string;
  nombreArchivo: string;
  estructura: string;
  descripcion: string;
  contenido: string;
  lineas: number;
}

export const TRegistroView: React.FC = () => {
  const { empresaActiva } = useEmpresaPeriodo();
  const empresaId = empresaActiva?.id || '';
  const ruc = empresaActiva?.ruc || '';
  const { success, error } = useToast();

  const exportarMutation = useExportarTRegistro(empresaId);
  const [datosTRegistro, setDatosTRegistro] = useState<any | null>(null);
  const [previewItem, setPreviewItem] = useState<ArchivoTRegistroItem | null>(null);

  const solicitud=React.useRef(0);
  const cargarTRegistro = async () => {
    const actual=++solicitud.current;
    setDatosTRegistro(null);
    setPreviewItem(null);
    if(!empresaId)return;
    try {
      const res = await exportarMutation.mutateAsync();
      if(actual!==solicitud.current)return;
      if(res?.ruc!==ruc)throw new Error('Verifique la empresa activa.');
      setDatosTRegistro(res);
    } catch (err: any) {
      error(err?.response?.data?.error || err.message || 'Error al generar estructuras T-Registro', 'Error');
    }
  };

  useEffect(() => {
    cargarTRegistro();
    return ()=>{solicitud.current++};
  }, [empresaId]);

  const contarLineas = (txt: string) =>
    (txt || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean).length;

  const archivos: ArchivoTRegistroItem[] = [
    {
      codigo: 'EST-04',
      nombreArchivo: `RP_${ruc}.ide`,
      estructura: 'Estructura 04 — Datos de Identificación del Trabajador (.ide)',
      descripcion:
        'Tipo Doc | N° Doc | País Emisor (604) | Fecha Nacimiento | Ap. Paterno | Ap. Materno | Nombres | Sexo | Nacionalidad | Teléfono | Correo |',
      contenido: datosTRegistro?.archivos?.ide || '',
      lineas: contarLineas(datosTRegistro?.archivos?.ide || '')
    },
    {
      codigo: 'EST-05',
      nombreArchivo: `RP_${ruc}.tra`,
      estructura: 'Estructura 05 — Datos Laborales del Trabajador (.tra)',
      descripcion:
        'Tipo Doc | N° Doc | País | Régimen Laboral | Nivel Educativo | Ocupación | Discapacidad | CUSPP | Tipo Contrato | Periodicidad | Sueldo Básico | Situación |',
      contenido: datosTRegistro?.archivos?.tra || '',
      lineas: contarLineas(datosTRegistro?.archivos?.tra || '')
    },
    {
      codigo: 'EST-11',
      nombreArchivo: `RP_${ruc}.per`,
      estructura: 'Estructura 11 — Períodos Laborales: Altas y Bajas (.per)',
      descripcion:
        'Tipo Doc | N° Doc | País | Categoría (1=Trabajador) | Tipo Registro (1=Alta, 2=Baja) | Fecha Inicio | Fecha Fin (Cese) | Motivo Baja |',
      contenido: datosTRegistro?.archivos?.per || '',
      lineas: contarLineas(datosTRegistro?.archivos?.per || '')
    },
    {
      codigo: 'EST-17',
      nombreArchivo: `RP_${ruc}.est`,
      estructura: 'Estructura 17 — Establecimientos donde Labora el Trabajador (.est)',
      descripcion:
        'Tipo Doc | N° Doc | RUC Empleador | Código Establecimiento SUNAT (0000=Domicilio Fiscal) |',
      contenido: datosTRegistro?.archivos?.est || '',
      lineas: contarLineas(datosTRegistro?.archivos?.est || '')
    }
  ];

  const descargarTxt = (item: ArchivoTRegistroItem) => {
    const blob = new Blob([item.contenido], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = item.nombreArchivo;
    a.click();
    URL.revokeObjectURL(url);
    success(`Archivo T-Registro ${item.nombreArchivo} descargado.`, 'T-Registro');
  };

  const [enCurso,consultar]=useState('');
  const descargarOriginal=async (tipo:string)=>{
    if(enCurso)return;
    const secuencia=solicitud.current;
    consultar(tipo);
    try{
      const res=await apiClient.post('/empresas/'+empresaId+'/planillas/original-tr/'+tipo,{}, {timeout:260000});
      if(secuencia!==solicitud.current)return;
      if(res.data?.ruc!==ruc||!res.data.zip)throw Error('Archivo no disponible.');
      guardarZip(res.data.zip,res.data.nombre);
    }catch(e:any){
      if(secuencia===solicitud.current)error(e.response?.data?.error||e.message,'T-Registro');
    }finally{consultar('')}
  };
  const descargarZip=(auditoria=false)=>{
    if(!datosTRegistro)return;
    if(auditoria)guardarZip(datosTRegistro.auditoria.zip,datosTRegistro.auditoria.nombre);
    else if(datosTRegistro.validacion?.esValido)guardarZip(datosTRegistro.zipBase64,datosTRegistro.nombreArchivoZip);
  };
  const guardarZip=(base64:string,nombre:string)=>{
    const byteChars=atob(base64);
    const byteNums = new Array(byteChars.length);
    for (let i = 0; i < byteChars.length; i++) {
      byteNums[i] = byteChars.charCodeAt(i);
    }
    const blob = new Blob([new Uint8Array(byteNums)], { type: 'application/zip' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download=nombre;
    a.click();
    URL.revokeObjectURL(url);
    success(`Paquete ${a.download} descargado.`, 'T-Registro');
  };

  const columnasArchivos: ColumnaTablaDensa<ArchivoTRegistroItem>[] = [
    { key: 'codigo', header: 'Cód.', width: '75px', align: 'center', render: (r) => <span className="font-mono font-bold text-[#1D1D1F]">{r.codigo}</span> },
    { key: 'estructura', header: 'Reporte', width: '320px', render: (r) => <span className="font-bold text-[#1D1D1F]">{r.estructura}</span> },
    { key: 'lineas', header: 'Filas', width: '65px', align: 'center', render: (r) => <span className="font-mono font-bold tabular-nums text-[#1D1D1F]">{r.lineas}</span> },
    { key: 'nombreArchivo', header: 'Archivo', width: '195px', render: (r) => <span className="font-mono font-bold text-[#1D1D1F]">{r.nombreArchivo}</span> },
    {
      key: 'acciones',
      header: 'Exportar',
      width: '150px',
      align: 'center',
      render: (r) => (
        <div className="flex items-center justify-center gap-1">
          <button
            type="button"
            disabled={!r.lineas} onClick={() => setPreviewItem(r)}
            className="h-7 px-2 text-[11px] font-semibold border border-black/[0.10] bg-[#FFFFFF] text-[#1D1D1F] hover:bg-black/[0.04] rounded-md inline-flex items-center gap-0.5 cursor-pointer"
          >
            <Eye className="w-3 h-3 text-[#1D1D1F]" strokeWidth={1.5} />
            Ver
          </button>
          <button
            type="button"
            disabled={!r.lineas} onClick={() => descargarTxt(r)}
            className="h-7 px-2 bg-[#1D1D1F] hover:bg-[#323236] text-[#FFFFFF] border border-[#1D1D1F] text-[11px] font-semibold rounded-md inline-flex items-center gap-1 cursor-pointer"
          >
            <Download className="w-3 h-3" strokeWidth={1.5} />
            Descargar
          </button>
        </div>
      )
    }
  ];

  const movimientos = datosTRegistro?.movimientos || [];

  return (
    <div className="flex flex-col h-full bg-[#FFFFFF]">
      <BarraHerramientasLocal
        titulo="Exportar T-Registro"
        acciones={[
          {
            id: 'refrescar-treg',
            label: 'Actualizar', disabled:!!enCurso||exportarMutation.isPending,
            icono: RefreshCw,
            onClick: cargarTRegistro
          },
          {
            id: 'zip-treg',
            label: `Descargar Paquete RP_${ruc}.zip`,
            icono: FileArchive,
            primario: true,
            disabled: !datosTRegistro?.zipBase64||!datosTRegistro.validacion?.esValido,
            onClick: ()=>descargarZip()
          }
        ]}
      />

      <div className="flex-1 p-3 overflow-auto space-y-3">
        <section>
          <h2 className="font-semibold text-sm mb-2">Reportes originales de SUNAT · ZIP</h2>
          <div className="grid gap-1 sm:grid-cols-2 xl:grid-cols-5">
            {originales.map(([tipo,label],i)=><button type="button" key={tipo}
              disabled={!empresaId||!!enCurso||exportarMutation.isPending}
              onClick={()=>descargarOriginal(tipo)}
              className="text-left flex gap-2 items-center text-xs border border-black/15 rounded px-2 py-2 hover:bg-black/5 disabled:opacity-50">
              <strong>TR{i+3}</strong><span className="grow">{enCurso===tipo?'Consultando…':label}</span><Download size={13}/>
            </button>)}
          </div>
        </section>
        {datosTRegistro?.auditoria&&<section className="space-y-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h2 className="font-semibold text-sm">Padrón interno · {datosTRegistro.auditoria.locales} locales · {datosTRegistro.auditoria.pendientes} solo en SUNAT</h2>
            <button type="button" disabled={!datosTRegistro.auditoria.reportes.some((r:ArchivoTRegistroItem)=>r.lineas)} className="rounded-md bg-black text-white px-3 py-2 text-xs" onClick={()=>descargarZip(true)}>Descargar TR3, TR5 y TR6 en ZIP</button>
          </div>
          <TablaDensa columnas={columnasArchivos} datos={datosTRegistro.auditoria.reportes} rowKey={(r:ArchivoTRegistroItem)=>r.codigo}/>
        </section>}
        <h2 className="font-semibold text-sm">Carga masiva · PVS</h2>
        {!datosTRegistro?.validacion?.esValido&&datosTRegistro&&<p role="status" className="text-xs">{datosTRegistro.validacion.observaciones[0]}</p>}
        {!!datosTRegistro?.auditoria?.locales&&<TablaDensa columnas={columnasArchivos} datos={archivos} rowKey={(r) => r.codigo} />}

        {/* Bitácora de Movimientos de Altas, Bajas y Modificaciones */}
        <div className="border border-black/[0.10] bg-[#FFFFFF] rounded-md">
          <div className="px-3 py-1.5 bg-[#FFFFFF] border-b border-black/[0.08] font-bold text-[11px] text-[#1D1D1F]">
            Bitácora de Movimientos T-Registro (Altas, Bajas y Modificaciones Registradas: {movimientos.length})
          </div>
          <div className="max-h-48 overflow-auto">
            <table className="w-full text-left text-[11px] border-collapse bg-[#FFFFFF]">
              <thead className="bg-[#FFFFFF] border-b border-black/[0.08] text-[10.5px] font-bold text-[#1D1D1F]">
                <tr>
                  <th className="py-1 px-2">Tipo Mov.</th>
                  <th className="py-1 px-2">Fecha Efectiva</th>
                  <th className="py-1 px-2">Motivo / Detalle</th>
                  <th className="py-1 px-2">Línea Estructura Generada</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {movimientos.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="p-3 text-center text-[#6E6E73]">
                      Sin movimientos.
                    </td>
                  </tr>
                ) : (
                  movimientos.map((m: any) => (
                    <tr key={m.id} className="bg-[#FFFFFF] hover:bg-[#F8FAFC]">
                      <td className="py-1 px-2 font-mono font-bold">
                        <span className="px-1.5 py-0.5 text-[10px] font-bold border border-black/[0.10] bg-[#FFFFFF] text-[#1D1D1F] rounded-md">
                          {m.tipoMovimiento}
                        </span>
                      </td>
                      <td className="py-1 px-2 font-mono text-[#1D1D1F]">{m.fechaEfectiva}</td>
                      <td className="py-1 px-2 text-[#1D1D1F]">{m.motivo}</td>
                      <td className="py-1 px-2 font-mono text-[10.5px] text-[#6E6E73]">{m.lineaExportacion}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <VentanaModal
        abierto={Boolean(previewItem)}
        onCerrar={() => setPreviewItem(null)}
        titulo={`Vista Previa — ${previewItem?.nombreArchivo || ''}`}
        ancho="lg"
        footer={
          <button
            type="button"
            onClick={() => setPreviewItem(null)}
            className="h-8 px-2.5 text-[11px] font-semibold border border-black/[0.10] bg-[#FFFFFF] text-[#1D1D1F] hover:bg-black/[0.04] rounded-md cursor-pointer"
          >
            Cerrar
          </button>
        }
      >
        {previewItem && (
          <pre className="p-3 bg-[#FFFFFF] border border-black/[0.10] text-[#1D1D1F] font-mono text-[11px] overflow-auto max-h-80 rounded-md">
            {previewItem.contenido || '(Sin registros para este tipo de movimiento)'}
          </pre>
        )}
      </VentanaModal>
    </div>
  );
};
