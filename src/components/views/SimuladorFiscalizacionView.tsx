import {apiClient} from '../../api/client';
import React, { useState,useEffect,useRef } from 'react';
import { ShieldAlert, Play, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useAppContext } from '../../context/AppContext';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';
import { TablaDensa, ColumnaTablaDensa } from '../ui/TablaDensa';
import { SelectorPeriodo } from '../ui/SelectorPeriodo';

interface ReglaAuditoriaFiscal {
  codigo: string;
  normaLegal: string;
  criterioCruces: string;
  severidad: 'ALTA' | 'MEDIA' | 'BAJA';
  hallazgos: number;
  diagnostico: string;
}

export const SimuladorFiscalizacionView: React.FC = () => {
  const { state, notify } = useAppContext();
  const [periodo, setPeriodo] = useState(state.activePeriodo || '2026-03');
  const [reglas,setReglas]=useState<ReglaAuditoriaFiscal[]>([]);
  const [procesando,setProcesando]=useState(false),[resultado,setResultado]=useState('');
  const version=useRef(0);
  useEffect(()=>{version.current++;setReglas([]);setResultado('');},[state.activeEmpresa,periodo]);

  const ejecutarSimulacion = async () => {
    const empresaId=state.activeEmpresa;const actual=++version.current;setProcesando(true);setReglas([]);setResultado('');
    try{
      const respuesta:any=await apiClient.get('/tributario/auditoria-preventiva',{params:{empresaId,periodo}});
      if(actual!==version.current)return;const datos=respuesta.data;
      setReglas(datos.alertas.map((a:any)=>({codigo:a.tipo,normaLegal:a.baseLegal,criterioCruces:a.descripcion,severidad:a.nivelRiesgo==='CRITICO'?'ALTA':a.nivelRiesgo==='MEDIO'?'MEDIA':'BAJA',hallazgos:1,diagnostico:a.titulo})));
      setResultado('Ejercicio '+datos.anio+': '+datos.resumenMetricas.totalComprobantesAnalizados+' comprobantes revisados; '+datos.alertas.length+' observaciones registradas.');
    }catch(err:any){if(actual===version.current){setResultado('No se pudo completar la revisión.');notify(err.message,'error');}}
    finally{if(actual===version.current)setProcesando(false);}
  };

  const columnas: ColumnaTablaDensa<ReglaAuditoriaFiscal>[] = [
    { key: 'codigo', header: 'Regla', width: '75px', render: (r) => <span className="font-mono font-bold text-[#1E3A5F]">{r.codigo}</span> },
    { key: 'normaLegal', header: 'Base Legal Tributaria', width: '250px', render: (r) => <span className="font-bold text-[#111827]">{r.normaLegal}</span> },
    { key: 'criterioCruces', header: 'Cruce Electrónico Verificado', render: (r) => r.criterioCruces },
    {
      key: 'severidad',
      header: 'Riesgo',
      width: '80px',
      align: 'center',
      render: (r) => (
        <span className={`font-bold text-[11px] ${r.severidad === 'ALTA' ? 'text-[#B91C1C]' : 'text-[#B45309]'}`}>
          {r.severidad}
        </span>
      ),
    },
    { key: 'hallazgos', header: 'Obs.', width: '55px', align: 'right', render: (r) => r.hallazgos },
    { key: 'diagnostico', header: 'Resultado de Cruce', width: '310px', render: (r) => <span className="font-medium text-[11px]">{r.diagnostico}</span> },
  ];

  return (
    <div className="flex flex-col h-full bg-[#FFFFFF]">
      <BarraHerramientasLocal
        titulo="Revisión tributaria"

        acciones={[
          {
            id: 'ejecutar',
            label: procesando?'Revisando...':'Revisar ejercicio',
            disabled: procesando,
            icono: Play,
            primario: true,
            onClick: ejecutarSimulacion,
          },
        ]}
        derecha={<SelectorPeriodo periodo={periodo} onChange={setPeriodo} />}
      />

      <div className="flex-1 p-3 overflow-hidden flex flex-col">
        <TablaDensa
          columnas={columnas}
          datos={reglas}
          rowKey={(r) => r.codigo}
        />
      </div>
    </div>
  );
};
