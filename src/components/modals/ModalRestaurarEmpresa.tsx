import { SelectorEmergente } from '../ui/SelectorEmergente';
import { useId, useState, type FormEvent } from 'react';
import { apiClient } from '../../api/client';
import { VentanaModal } from '../ui/VentanaModal';
import { LIMITE_ARCHIVO_RESPALDO } from '../../../server/storage/limiteCargaRespaldo';

interface VistaPrevia {
  ruc: string;
  razonSocial: string;
  fecha: string;
  tablas: Record<string, number>;
  exclusiones?: string[];
  conflictoRuc: boolean;
  bases: string[];
}

const ruta = '/respaldos/empresa-nueva';
const campo = 'w-full rounded-md border border-black/10 bg-white px-3 py-2 text-sm text-[#1D1D1F] disabled:opacity-60';

export function ModalRestaurarEmpresa({ onClose, onRestaurada }: { onClose: () => void; onRestaurada: () => void }) {
  const formulario = useId();
  const [archivo, setArchivo] = useState<File>();
  const [clave, setClave] = useState('');
  const [vista, setVista] = useState<VistaPrevia>();
  const [alias, setAlias] = useState('');
  const [confirmacionRuc, setConfirmacionRuc] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');

  const cantidadRegistros = Object.entries(vista?.tablas ?? {}).reduce((total, [nombre, cantidad]) =>
    nombre.endsWith('.ndjson') ? total + cantidad : total, 0);
  const puedeRestaurar = Boolean(vista && !vista.conflictoRuc && vista.bases.includes(alias) && confirmacionRuc === vista.ruc);
  const cerrar = () => { if (!ocupado) onClose(); };

  function reiniciarRevision() {
    setVista(undefined);
    setAlias('');
    setConfirmacionRuc('');
    setError('');
  }

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (!archivo || ocupado || (vista && !puedeRestaurar)) return;
    setError('');
    setOcupado(true);
    try {
      const datos = new FormData();
      datos.set('archivo', archivo);
      if (clave) datos.set('passwordCifrado', clave);
      if (vista) {
        datos.set('confirmacionRuc', confirmacionRuc);
        datos.set('alias', alias);
        await apiClient.postForm(ruta, datos);
        onRestaurada();
      } else {
        const { data } = await apiClient.postForm<unknown, { data: VistaPrevia }>(`${ruta}/vista-previa`, datos);
        setVista(data);
        setAlias(data.bases.includes('AUTOMATICA') ? 'AUTOMATICA' : data.bases.length === 1 ? data.bases[0] : '');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ocurrió un error al procesar el respaldo.');
    } finally {
      setOcupado(false);
    }
  }

  return (
    <VentanaModal isOpen onClose={cerrar} titulo="Restaurar como empresa nueva" ancho="md" footer={(
      <>
        <button type="button" onClick={cerrar} disabled={ocupado} className="rounded-md border border-black/10 px-3 py-2 text-xs disabled:opacity-50">Cerrar</button>
        <button type="submit" form={formulario} disabled={!archivo || ocupado || Boolean(vista && !puedeRestaurar)}
          className="rounded-md bg-[#1D1D1F] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">
          {vista ? (ocupado ? 'Restaurando…' : 'Restaurar empresa') : (ocupado ? 'Revisando…' : 'Revisar respaldo')}
        </button>
      </>
    )}>
      <form id={formulario} onSubmit={enviar} className="space-y-3" aria-busy={ocupado}>
        <label className="block space-y-1 font-medium">
          <span>Archivo de respaldo ZIP</span>
          <input type="file" accept=".zip" autoFocus disabled={ocupado} className={campo} onChange={evento => {
            const elegido = evento.currentTarget.files?.[0];
            reiniciarRevision();
            if (elegido && (!elegido.size || elegido.size > LIMITE_ARCHIVO_RESPALDO)) {
              evento.currentTarget.value = '';
              setArchivo(undefined);
              setError(elegido.size ? 'El respaldo supera el límite de 257 MiB.' : 'El archivo de respaldo está vacío.');
            } else {
              setArchivo(elegido);
            }
          }} />
        </label>
        <label className="block space-y-1 font-medium">
          <span>Contraseña del respaldo, si corresponde</span>
          <input type="password" autoComplete="off" maxLength={256} value={clave} disabled={ocupado} className={campo} onChange={evento => {
            setClave(evento.target.value);
            reiniciarRevision();
          }} />
        </label>
        {vista && (
          <div className="space-y-3 border-t border-black/10 pt-3">
            <div aria-live="polite">
              <div className="text-sm font-semibold">{vista.razonSocial}</div>
              <div className="text-xs text-[#6E6E73]">RUC {vista.ruc} · {new Date(vista.fecha).toLocaleDateString('es-PE')}</div>
              <div className="text-xs text-[#6E6E73]">{cantidadRegistros.toLocaleString('es-PE')} registros en el respaldo</div>
            </div>
            {vista.exclusiones && vista.exclusiones.length > 0 && (
              <details className="text-xs text-[#52525B]">
                <summary className="cursor-pointer">Exclusiones del respaldo</summary>
                <ul className="mt-1 list-disc space-y-1 pl-4">
                  {vista.exclusiones.map(exclusion => <li key={exclusion}>{exclusion}</li>)}
                </ul>
              </details>
            )}
            {vista.conflictoRuc ? (
              <p role="status" className="text-amber-800">Ya existe una empresa con este RUC en el estudio.</p>
            ) : vista.bases.length === 0 ? (
              <p role="status" className="text-amber-800">Configure el aprovisionamiento automático o un destino disponible en la instalación.</p>
            ) : (
              <>
                <label className="block space-y-1 font-medium">
                  <span>Base de destino</span>
                  <SelectorEmergente value={alias} disabled={ocupado} className={campo} onChange={evento => setAlias(evento.target.value)}>
                    <option value="">Seleccione una base</option>
                    {vista.bases.map(base => <option key={base} value={base}>{base === 'AUTOMATICA' ? 'Crear base automáticamente' : base.replace(/^EMPRESA_DATABASE_URL_/, '')}</option>)}
                  </SelectorEmergente>
                </label>
                <label className="block space-y-1 font-medium">
                  <span>Escriba el RUC para confirmar</span>
                  <input type="text" inputMode="numeric" autoComplete="off" maxLength={11} value={confirmacionRuc} disabled={ocupado}
                    className={campo} onChange={evento => setConfirmacionRuc(evento.target.value)} />
                </label>
              </>
            )}
          </div>
        )}
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      </form>
    </VentanaModal>
  );
}
