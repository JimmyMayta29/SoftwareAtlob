import React, { useState } from 'react';
import { EmpresaCliente } from '../../types';
import { useCalcularDepreciacion, useGenerarAsientoDepreciacion } from '../../hooks/useActivosKardex';
import { useEmpresaPeriodo } from '../../context/EmpresaPeriodoContext';
import { useToast } from '../../context/ToastContext';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';
import { TablaDensa } from '../ui/TablaDensa';
import { VentanaModal } from '../ui/VentanaModal';
import { AvisoBanner } from '../ui/AvisoBanner';
import { LibroInventariosBoton, botonInventario, botonPrincipalInventario, importeInventario } from './LibroInventariosBoton';

export function DepreciacionActivosView({ empresa,periodo }: {empresa: EmpresaCliente;periodo:string}) {
  const mesValido = /^\d{4}-(0[1-9]|1[0-2])$/.test(periodo);
  const consulta = useCalcularDepreciacion(empresa.id,mesValido ? periodo : '');
  const registrar = useGenerarAsientoDepreciacion(empresa.id);
  const { isPeriodoCerrado,rolEnEmpresa } = useEmpresaPeriodo();
  const { success } = useToast();
  const [revisar,setRevisar] = useState(false);
  const datos = consulta.data;
  const puedeContabilizar = !isPeriodoCerrado && rolEnEmpresa !== 'AUDITOR' && datos?.totalDepreciacionFinanciera && !datos.asientoNumero && !datos.errorContabilizacion;
  return <div className="bg-white">
    <BarraHerramientasLocal titulo="Depreciación" subtitulo={periodo} onRefrescar={mesValido ? () => void consulta.refetch() : undefined}
      acciones={puedeContabilizar ? [{id:'depreciar',label:'Revisar asiento',primario:true,onClick:()=>{registrar.reset();setRevisar(true);}}] : []}
      derecha={<LibroInventariosBoton empresaId={empresa.id} ruc={empresa.ruc} formato="7.1" periodo={periodo.slice(0,4)} />} />
    <div className="px-3 pb-3 space-y-3">
      {!mesValido && <AvisoBanner variante="info">Seleccione un mes entre enero y diciembre.</AvisoBanner>}
      {datos?.asientoNumero && <AvisoBanner variante="exito">Contabilizado en el asiento {datos.asientoNumero}.</AvisoBanner>}
      {datos?.errorContabilizacion && <AvisoBanner variante="aviso">{datos.errorContabilizacion}</AvisoBanner>}
      <TablaDensa datos={datos?.detalles || []} rowKey={d=>d.activoId} cargando={consulta.isLoading} mensajeError={consulta.error?.message}
        mensajeVacio="Sin depreciación para el período."
        totales={datos?.detalles.length ? {codigoActivo:'Totales',financiera:importeInventario(datos.totalDepreciacionFinanciera),
          tributaria:importeInventario(datos.totalDepreciacionTributaria),diferencia:importeInventario(datos.diferenciaTemporariaTotal)} : undefined}
        columnas={[
          {key:'codigoActivo',header:'Código'}, {key:'descripcion',header:'Activo'},
          {key:'financiera',header:'Contable S/',numeric:true,render:d=>importeInventario(d.depreciacionMensualFinanciera)},
          {key:'tributaria',header:'Tributaria S/',numeric:true,render:d=>importeInventario(d.depreciacionMensualTributaria)},
          {key:'diferencia',header:'Diferencia S/',numeric:true,render:d=>importeInventario(d.diferenciaTemporariaMes)}
        ]} />
    </div>
    <VentanaModal isOpen={revisar} onClose={()=>!registrar.isPending && setRevisar(false)} titulo="Contabilizar depreciación" ancho="sm">
      <div className="space-y-3 text-[12px]">
        <p>Período {periodo} · {datos?.totalActivosDepreciados} activos</p>
        <p className="font-semibold">Importe contable S/ {importeInventario(datos?.totalDepreciacionFinanciera || 0)}</p>
        {registrar.error && <AvisoBanner variante="error">{registrar.error.message}</AvisoBanner>}
        <div className="flex justify-end gap-2">
          <button type="button" className={botonInventario} disabled={registrar.isPending} onClick={()=>setRevisar(false)}>Cancelar</button>
          <button type="button" className={botonPrincipalInventario} disabled={!puedeContabilizar || registrar.isPending} onClick={async()=>{
            try { const resultado = await registrar.mutateAsync(periodo);success(resultado.mensaje);setRevisar(false); } catch { /* El error permanece visible. */ }
          }}>{registrar.isPending ? 'Contabilizando…' : 'Contabilizar'}</button>
        </div>
      </div>
    </VentanaModal>
  </div>;
}
