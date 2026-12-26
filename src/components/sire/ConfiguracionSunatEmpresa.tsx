import { SelectorEmergente } from '../ui/SelectorEmergente';
import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { sireApi } from '../../api/sireApi';
import { useSireConexionEstado } from '../../hooks/useSire';
import { useToast } from '../../context/ToastContext';

/** Configuración única compartida por el alta, la cartera y la conexión SUNAT. */
export function ConfiguracionSunatEmpresa({ empresa, onGuardado }: {
  empresa: { id: string; ruc: string; razonSocial: string };
  onGuardado?: () => void;
}) {
  const { data: estado, isLoading, isError } = useSireConexionEstado(empresa.id);
  const queryClient = useQueryClient();
  const { success, error } = useToast();
  const [guardando, setGuardando] = useState(false);
  const inputClass = 'w-full mt-1 px-3 py-2 border border-black/[0.15] rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-black/25';

  async function guardar(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (guardando) return;
    const formulario = event.currentTarget;
    const datos = new FormData(formulario);
    const clientId = String(datos.get('identificadorApi') || '') || undefined;
    const clientSecret = String(datos.get('secretoApi') || '') || undefined;
    if (Boolean(clientId) !== Boolean(clientSecret)) {
      error('Ingrese juntos el identificador y el secreto de la API SIRE.');
      return;
    }
    setGuardando(true);
    try {
      await sireApi.guardarConexion(empresa.id, {
        ruc: empresa.ruc,
        usuarioSol: String(datos.get('identificadorSol') || ''),
        claveSol: String(datos.get('claveSol') || ''),
        clientId, clientSecret,
        modoSimulado: datos.get('modo') === 'SIMULADO',
      });
      formulario.reset();
      await queryClient.invalidateQueries({ queryKey: ['sireConexionEstado', empresa.id] });
      await queryClient.invalidateQueries({ queryKey: ['sunatConexionEstado', empresa.id] });
      success('Configuración SUNAT guardada para esta empresa.');
      onGuardado?.();
    } catch {
      error('No se pudo guardar la configuración SUNAT. Inténtelo nuevamente.');
    } finally {
      setGuardando(false);
    }
  }

  return <form key={empresa.id} autoComplete="off" onSubmit={guardar} className="space-y-4 text-[12px] text-[#1D1D1F]">
    <div>
      <p className="font-medium">{empresa.razonSocial} · RUC {empresa.ruc}</p>
      <p className="text-[#6E6E73] mt-1">{isLoading ? 'Consultando configuración…' : isError ? 'No se pudo consultar el estado de la conexión.' : estado?.configurado ? `Configuración guardada · ${estado.modoSimulado ? 'Simulado' : 'Real'}` : 'Conexión SUNAT sin configurar'}</p>
    </div>
    <p className="text-[#6E6E73]">Las credenciales se guardan cifradas y se comparten con la importación asistida SIRE de compras y ventas. No se incluyen en respaldos ni se muestran nuevamente.</p>
    <fieldset disabled={guardando || isLoading || isError} className="space-y-4 disabled:opacity-60">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label>Usuario SOL<input className={inputClass} name="identificadorSol" type="password" autoComplete="new-password" minLength={2} required /></label>
        <label>Clave SOL<input className={inputClass} name="claveSol" type="password" autoComplete="new-password" minLength={4} required /></label>
        <label>Client ID SIRE (opcional)<input className={inputClass} name="identificadorApi" type="password" autoComplete="new-password" /></label>
        <label>Client Secret SIRE (opcional)<input className={inputClass} name="secretoApi" type="password" autoComplete="new-password" /></label>
      </div>
      <p className="text-[#6E6E73]">Deje ambos campos de API vacíos para conservar los ya guardados. La descarga asistida usa el conector local y el acceso SOL.</p>
      <label className="block">Modo de conexión
        <SelectorEmergente key={String(estado?.modoSimulado)} name="modo" defaultValue={estado?.configurado && estado.modoSimulado ? 'SIMULADO' : 'REAL'} className={inputClass}>
          <option value="REAL">Real — credenciales de esta empresa</option>
          <option value="SIMULADO">Simulado — datos de demostración</option>
        </SelectorEmergente>
      </label>
      <p className="text-[#6E6E73]">Guardar no descarga ni contabiliza registros. Use «Sincronizar desde SUNAT» en la importación asistida y revise la propuesta antes de confirmar.</p>
      <button type="submit" disabled={guardando} className="px-4 py-2 rounded-md bg-[#1D1D1F] text-white disabled:opacity-50">{guardando ? 'Guardando…' : 'Guardar configuración SUNAT'}</button>
    </fieldset>
  </form>;
}
