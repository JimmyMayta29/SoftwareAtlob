import React, { useState } from 'react';
import { Download, CheckCircle2 } from 'lucide-react';
import { reportesApi } from '../../api/reportesApi';
import { descargarArchivoTxtUtf8 } from '../../api/sireApi';
import { useAppContext } from '../../context/AppContext';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';
import { TablaDensa, ColumnaTablaDensa } from '../ui/TablaDensa';
import { SelectorPeriodo } from '../ui/SelectorPeriodo';

interface LibroPleConfig {
  codigoLibro: string;
  denominacion: string;
  periodicidad: string;
  registrosDetectados?: number;
}

const LIBROS_PLE: LibroPleConfig[] = [
  { codigoLibro: '050100', denominacion: '5.1 Libro Diario — Formato General (PCGE)', periodicidad: 'Mensual' },
  {codigoLibro:'050200',denominacion:'5.2 Libro Diario de Formato Simplificado',periodicidad:'Mensual'},
  {codigoLibro:'050400',denominacion:'5.4 Detalle del plan contable del Diario Simplificado',periodicidad:'Mensual'},
  { codigoLibro: '050300', denominacion: '5.3 Libro Diario — Detalle del Plan Contable Utilizado', periodicidad: 'Mensual' },
  { codigoLibro: '060100', denominacion: '6.1 Libro Mayor', periodicidad: 'Mensual' },
  { codigoLibro: '080100', denominacion: '8.1 Registro de Compras (Contingencia / Períodos previos a SIRE)', periodicidad: 'Mensual' },
  { codigoLibro: '080200', denominacion: '8.2 Registro de Compras — Sujetos No Domiciliados', periodicidad: 'Mensual' },
  { codigoLibro: '140100', denominacion: '14.1 Registro de Ventas e Ingresos (Contingencia / Períodos previos a SIRE)', periodicidad: 'Mensual' },
  { codigoLibro: '010100', denominacion: '1.1 Libro Caja y Bancos — Detalle de los Movimientos del Efectivo', periodicidad: 'Mensual' },
  { codigoLibro: '010200', denominacion: '1.2 Libro Caja y Bancos — Detalle de los Movimientos de la Cuenta Corriente', periodicidad: 'Mensual' },
];

export const LibrosElectronicosView: React.FC<{simplificado?:boolean}> = ({simplificado}) => {
  const { state, notify } = useAppContext();
  const [periodo, setPeriodo] = useState(state.activePeriodo || '');
  const [resumen,guardar]=useState<Record<string,{nombre:string;filas:number}>>({});
  const [descargandoDiario, setDescargandoDiario] = useState(false);
  const puedeDescargarDiario = Boolean(state.token && state.activeEmpresaObj && !state.activeEmpresaObj.esDemo);
  const descargarLibroPle = async (libro: LibroPleConfig) => {
    const empresaId = state.activeEmpresa;
    if (!empresaId || !/^\d{4}-(0[1-9]|1[0-2])$/.test(periodo)) {
      notify('Seleccione una empresa y un período contable.', 'error');
      return;
    }
    if (['050100','050200','050400','080200'].includes(libro.codigoLibro)) {
      if (!puedeDescargarDiario || descargandoDiario) return;
      setDescargandoDiario(true);
      try {
        const archivo = await reportesApi.descargarPle51Diario(empresaId, periodo,libro.codigoLibro);
        descargarArchivoTxtUtf8(archivo.nombreArchivo, archivo.contenidoTxt);
        guardar(prev=>({...prev,[empresaId+periodo+libro.codigoLibro]:{nombre:archivo.nombreArchivo,filas:archivo.contenidoTxt.split(/\r?\n/).filter(Boolean).length}}));
        if(libro.codigoLibro==='050200' && archivo.borradores)notify(`Se excluyeron ${archivo.borradores} borradores. Revise el período antes de presentar el libro.`,'info');
        notify(`Archivo PLE generado: ${archivo.nombreArchivo}`, 'success');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'No se pudo descargar el archivo del Libro Diario.', 'error');
      } finally {
        setDescargandoDiario(false);
      }
      return;
    }
    try {
      const res = await fetch(`/api/sunat/ple/generar?periodo=${periodo}&codigoLibro=${libro.codigoLibro}${empresaId ? `&empresaId=${empresaId}` : ''}`, {
        headers: {
          ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}),
        },
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(json?.error || json?.message || 'Error al generar libro PLE');
      }
      const contenido = json?.data?.contenidoTxt;
      if (!contenido) {
        throw new Error('El servidor no devolvió contenido para el libro solicitado');
      }
      const nombreArchivo = json?.data?.nombreArchivo;
      if (!nombreArchivo) throw new Error('Falta el nombre del archivo PLE.');
      descargarArchivoTxtUtf8(nombreArchivo, contenido);
      notify(`Archivo PLE generado: ${nombreArchivo}`, 'success');
    } catch (err: any) {
      notify(`Error al descargar el archivo PLE: ${err.message || 'Fallo de conexión'}`, 'error');
    }
  };

  const columnas: ColumnaTablaDensa<LibroPleConfig>[] = [
    { key: 'codigoLibro', header: 'Cód. Libro', width: '85px', render: (r) => <span className="font-mono font-bold text-[#1D1D1F]">{r.codigoLibro}</span> },
    { key: 'denominacion', header: 'Libro o Registro Electrónico (Anexo 2 R.S. 286-2009/SUNAT)', render: (r) => <span className="font-bold text-[#1D1D1F]">{r.denominacion}</span> },
    {
      key: 'nombreArchivo',
      header: 'Nomenclatura Oficial PLE 5.2 (33 caracteres + .txt)',
      width: '320px',
      render: (r) => (
        <span className="font-mono text-[11px] text-[#1D1D1F] font-bold">
          {resumen[state.activeEmpresa+periodo+r.codigoLibro]?.nombre ?? '—'}
        </span>
      ),
    },
    { key: 'registrosDetectados', header: 'Filas', width: '65px', align: 'right', numeric: true, render: (r) => <span className="tabular-nums">{r.registrosDetectados ?? '—'}</span> },
    {
      key: 'accion',
      header: 'Exportar TXT',
      width: '120px',
      align: 'center',
      render: (r) => (
        <button
          type="button"
          onClick={() => descargarLibroPle(r)}
          disabled={['050100','050200','050400','080200'].includes(r.codigoLibro) && (!puedeDescargarDiario || descargandoDiario)}
          title={['050100','050200','050400','080200'].includes(r.codigoLibro) && !puedeDescargarDiario ? 'El TXT oficial requiere una empresa real conectada' : undefined}
          className="h-7 px-2 bg-[#1D1D1F] hover:bg-[#323236] text-[#FFFFFF] border border-[#1D1D1F] rounded-md text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Download className="w-3 h-3" strokeWidth={1.5} />
          Descargar .TXT
        </button>
      ),
    },
  ];

  return (
    <div className="flex flex-col h-full bg-[#FFFFFF] text-[#1D1D1F] text-[11px]">
      <BarraHerramientasLocal
        titulo={simplificado?"Libro Diario de Formato Simplificado":"Generación de Libros Electrónicos (PLE)"}
        derecha={<SelectorPeriodo periodo={periodo} onChange={setPeriodo} />}
      />

      {simplificado&&<p className="m-3 text-xs">Descargue el 5.2 del período y el 5.4 al iniciar el ejercicio, en la primera presentación o si modifica el plan contable. Valide los archivos con el PLE antes de presentarlos.</p>}
      <div className="flex-1 overflow-hidden flex flex-col">
        <TablaDensa
          columnas={columnas}
          datos={LIBROS_PLE.filter(l=>!simplificado||['050200','050400'].includes(l.codigoLibro)).map(l=>({...l,registrosDetectados:resumen[state.activeEmpresa+periodo+l.codigoLibro]?.filas}))}
          rowKey={(r) => r.codigoLibro}
        />
      </div>
    </div>
  );
};
