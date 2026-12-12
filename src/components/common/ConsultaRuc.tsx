import React, { useEffect, useRef, useState } from 'react';
import { operacionesApi } from '../../api/operacionesApi';
import { VentanaModal } from '../ui/VentanaModal';
import { useToast } from '../../context/ToastContext';
interface Props { empresaId?: string; ruc: string; tipoEntidad?: 'CLIENTE' | 'PROVEEDOR' | 'AMBOS'; onResultado?: (datos: any) => void; }
/** Consulta informativa: no modifica la propuesta ni guarda anexos. */
export const ConsultaRuc: React.FC<Props> = ({ empresaId, ruc, tipoEntidad = 'AMBOS', onResultado }) => {
  const { error } = useToast();
  const [consultando, setConsultando] = useState(false);
  const [datos, setDatos] = useState<any>(null);
  const secuencia = useRef(0);
  const contexto = `${empresaId || 'alta'}:${ruc}`;
  const vigente = useRef(contexto);
  vigente.current = contexto;
  useEffect(() => { setDatos(null); setConsultando(false); return () => { secuencia.current++; }; }, [contexto]);
  const consultar = async () => {
    const numero = ++secuencia.current;
    const sigueVigente = () => secuencia.current === numero && vigente.current === contexto;
    setConsultando(true);
    try {
      const resultado = empresaId ? await operacionesApi.consultarRuc(empresaId, ruc, tipoEntidad, true, false) : await operacionesApi.consultarRucNuevaEmpresa(ruc);
      if (!sigueVigente()) return;
      setDatos(resultado); onResultado?.(resultado);
    } catch (err: any) { if (sigueVigente()) error(err.message || 'No se pudo consultar el RUC.'); }
    finally { if (sigueVigente()) setConsultando(false); }
  };
  return <>
    <button type="button" onClick={() => void consultar()} disabled={consultando || !/^\d{11}$/.test(ruc)}
      className="px-2 py-1 border border-black/15 rounded-md text-[11px] disabled:opacity-40 whitespace-nowrap" title={`Consultar ficha del RUC ${ruc}`}>
      {consultando ? 'Consultando…' : 'Consultar RUC'}
    </button>
    <VentanaModal isOpen={!!datos} onClose={() => setDatos(null)} titulo="Ficha del contribuyente" ancho="sm">
      {datos && <dl className="space-y-2 text-[12px]">
        <div><dt className="text-[#6E6E73]">RUC</dt><dd className="font-mono">{datos.ruc}</dd></div>
        <div><dt className="text-[#6E6E73]">Razón social</dt><dd>{datos.razonSocial}</dd></div>
        <div><dt className="text-[#6E6E73]">Dirección fiscal</dt><dd>{datos.direccion || 'No informada'}</dd></div>
        <div><dt className="text-[#6E6E73]">Estado / Condición</dt><dd>{datos.estado} / {datos.condicion}</dd></div>
        <p className="text-[#6E6E73]">Consulta externa. Esta ficha no modifica documentos ni importes.</p>
        {datos.advertenciaFiscal && <p className="text-amber-800">{datos.advertenciaFiscal}</p>}
      </dl>}
    </VentanaModal>
  </>;
};
