import {apiClient} from '../../api/client';
import React, { useState, useEffect, useRef } from 'react';
import { RefreshCw, Play, CheckCircle2, AlertCircle } from 'lucide-react';
import { useAppContext } from '../../context/AppContext';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';
import { TablaDensa, ColumnaTablaDensa } from '../ui/TablaDensa';
import { CampoNumerico } from '../ui/CampoNumerico';
import { SelectorPeriodo } from '../ui/SelectorPeriodo';

interface PartidaMonedaExtranjera {
  id: string;
  cuenta: string;
  denominacion: string;
  naturaleza: 'ACTIVO' | 'PASIVO';
  saldoUsd: number;
  tcOrigen: number;
  saldoPenLibros: number;
  tcCierre: number;
  saldoPenAjustado: number;
  diferenciaPen: number;
  cuentaAjuste: '676' | '776';
}

export const DiferenciaCambioView: React.FC = () => {
  const { state, notify } = useAppContext();
  const [periodo, setPeriodo] = useState(state.activePeriodo || '2026-03');
  const [tcCompraCierre,setTcCompraCierre]=useState('');
  const [tcVentaCierre,setTcVentaCierre]=useState('');
  const [procesando,setProcesando]=useState(false);
  const [vista,setVista]=useState<any>(null);
  const [error,setError]=useState('');
  const solicitud=useRef(0);
  const empresaId=typeof state.activeEmpresa==='string'?state.activeEmpresa:(state.activeEmpresa as any)?.id;
  useEffect(()=>{solicitud.current++;setVista(null);setError('');setTcCompraCierre('');setTcVentaCierre('');},[empresaId,periodo]);
  const cargar=async()=>{
    const numero=++solicitud.current;setProcesando(true);setError('');setVista(null);
    try{const respuesta:any=await apiClient.get('/operaciones/cierre/diferencia-cambio',{params:{empresaId,periodo,...(tcCompraCierre?{tcCompraCierre:Number(tcCompraCierre)}:{}),...(tcVentaCierre?{tcVentaCierre:Number(tcVentaCierre)}:{})}});
      if(numero!==solicitud.current)return;const datos=respuesta.data;setVista(datos);setTcCompraCierre(String(datos.tcCompraCierre));setTcVentaCierre(String(datos.tcVentaCierre));
    }catch(e:any){if(numero===solicitud.current)setError(e.message);}finally{if(numero===solicitud.current)setProcesando(false);}
  };
  const ejecutarAjusteDiferenciaCambio=async()=>{
    if(!vista)return;const numero=solicitud.current;setProcesando(true);
    try{const respuesta:any=await apiClient.post('/operaciones/cierre/diferencia-cambio',{empresaId,periodo,tcCompraCierre:Number(tcCompraCierre),tcVentaCierre:Number(tcVentaCierre),huella:vista.huella});
      if(numero!==solicitud.current)return;setVista({...vista,asiento:respuesta.data.asiento});notify('Asiento de diferencia de cambio registrado','success');
    }catch(e:any){if(numero===solicitud.current)setError(e.message);}finally{if(numero===solicitud.current)setProcesando(false);}
  };
  const partidas:PartidaMonedaExtranjera[]=vista?.partidas||[];
  const resultadoAsiento=vista?.asiento?{numero:vista.asiento.numero,mensaje:'Registrado'}:null;
  const columnas: ColumnaTablaDensa<PartidaMonedaExtranjera>[] = [
    { key: 'cuenta', header: 'Cuenta PCGE', width: '95px', render: (r) => <span className="font-mono font-bold text-[#1E3A5F]">{r.cuenta}</span> },
    { key: 'denominacion', header: 'Denominación de Partida Monetaria', render: (r) => r.denominacion },
    { key: 'naturaleza', header: 'Rubro', width: '80px', align: 'center', render: (r) => <span className="text-[11px] font-bold">{r.naturaleza}</span> },
    { key: 'saldoUsd', header: 'Saldo USD', width: '105px', align: 'right', render: (r) => r.saldoUsd.toFixed(2) },
    { key: 'tcOrigen', header: 'TC Libros', width: '85px', align: 'right', render: (r) => r.tcOrigen.toFixed(3) },
    { key: 'saldoPenLibros', header: 'Saldo Libros S/', width: '115px', align: 'right', render: (r) => r.saldoPenLibros.toFixed(2) },
    { key: 'tcCierre', header: 'TC cierre', width: '95px', align: 'right', render: (r) => r.tcCierre.toFixed(3) },
    { key: 'saldoPenAjustado', header: 'Saldo Cierre S/', width: '115px', align: 'right', render: (r) => r.saldoPenAjustado.toFixed(2) },
    {
      key: 'diferenciaPen',
      header: 'Ajuste S/',
      width: '105px',
      align: 'right',
      render: (r) => (
        <span className={`font-bold ${r.diferenciaPen >= 0 ? 'text-[#1E6F42]' : 'text-[#B91C1C]'}`}>
          {r.diferenciaPen >= 0 ? '+' : ''}{r.diferenciaPen.toFixed(2)}
        </span>
      ),
    },
    {
      key: 'cuentaAjuste',
      header: 'Cta. Destino',
      width: '90px',
      align: 'center',
      render: (r) => (
        <span className="font-mono text-[11px] font-bold">
          {r.cuentaAjuste === '776' ? '776 Ganancia' : '676 Pérdida'}
        </span>
      ),
    },
  ];

  const totalGanancia = partidas.filter((p) => p.diferenciaPen > 0).reduce((s, p) => s + p.diferenciaPen, 0);
  const totalPerdida = partidas.filter((p) => p.diferenciaPen < 0).reduce((s, p) => s + Math.abs(p.diferenciaPen), 0);

  return (
    <div className="flex flex-col h-full bg-[#FFFFFF]">
      <BarraHerramientasLocal
        titulo="Diferencia de cambio"

        acciones={[
          {
            id: 'ejecutar',
            label: procesando ? 'Procesando...' : !vista?'Vista previa':vista.asiento?'Actualizar':'Contabilizar ajuste',
            icono: Play,
            primario: true,
            disabled: procesando,
            onClick: !vista||vista.asiento?cargar:ejecutarAjusteDiferenciaCambio,
          },
        ]}
        derecha={<SelectorPeriodo periodo={periodo} onChange={setPeriodo} />}
      />

      <div className="px-3 py-2 bg-[#F5F7FA] border-b border-[#D1D5DB] flex items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-36">
            <CampoNumerico
              label="TC compra al cierre (Activo)"
              value={tcCompraCierre}
              onChange={v=>{setTcCompraCierre(v);setVista(null);}}
              decimales={3}
            />
          </div>
          <div className="w-36">
            <CampoNumerico
              label="TC venta al cierre (Pasivo)"
              value={tcVentaCierre}
              onChange={v=>{setTcVentaCierre(v);setVista(null);}}
              decimales={3}
            />
          </div>
          <div className="text-[11px] text-[#4B5563]">
            {vista&&<div>Fuente: {vista.fuente}{vista.fechaCotizacion?' · '+vista.fechaCotizacion:''}</div>}
            <div><strong>Criterio tributario:</strong> Art. 61° inc. d) TUO Ley del Impuesto a la Renta</div>
            <div>Activos monetarios al TC Compra vigente al cierre · Pasivos monetarios al TC Venta vigente al cierre</div>
          </div>
        </div>

        {resultadoAsiento && (
          <div className="flex items-center gap-1.5 px-2.5 py-1 bg-[#ECFDF5] border border-[#1E6F42] text-[#1E6F42] text-[12px]">
            <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.5} />
            <span><strong>Voucher {resultadoAsiento.numero}:</strong> {resultadoAsiento.mensaje}</span>
          </div>
        )}
      </div>

      <div className="flex-1 p-3 overflow-hidden flex flex-col">
        <TablaDensa
          columnas={columnas}
          datos={partidas}
          rowKey={(r) => r.id}
          totales={{
            denominacion: <span className="font-bold">RESUMEN DE AJUSTE DEL PERÍODO ({periodo})</span>,
            saldoPenLibros: <span className="text-[#1E6F42]">776: S/ {totalGanancia.toFixed(2)}</span>,
            saldoPenAjustado: <span className="text-[#B91C1C]">676: S/ {totalPerdida.toFixed(2)}</span>,
            diferenciaPen: (totalGanancia - totalPerdida).toFixed(2),
          }}
        />
      </div>
    </div>
  );
};
