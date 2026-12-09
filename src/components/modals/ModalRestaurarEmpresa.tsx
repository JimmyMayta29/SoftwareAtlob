import { useId, useState, type FormEvent } from 'react';
import { apiClient } from '../../api/client';
import { VentanaModal } from '../ui/VentanaModal';

interface VistaPrevia {
  ruc: string;
  razonSocial: string;
  fecha: string;
  tablas: Record<string, number>;
  exclusiones?: string[];
  conflictoRuc: boolean;
  bases: string[];
}

interface RespaldoRevisado {
  archivoBase64: string;
  vista: VistaPrevia;
}

const ruta = '/respaldos/empresa-nueva';
const limiteArchivo = 22 * 1024 * 1024; // El Base64 y los demás campos deben caber en el límite HTTP de 30 MiB.
const campo = 'w-full rounded-md border border-black/10 bg-white px-3 py-2 text-sm text-[#1D1D1F] disabled:opacity-60';

function leerArchivo(archivo: File): Promise<string> {
  return new Promise((resolver, rechazar) => {
    const lector = new FileReader();
    lector.onerror = () => rechazar(new Error('No se pudo leer el respaldo.'));
    lector.onload = () => resolver(String(lector.result).split(',')[1]);
    lector.readAsDataURL(archivo);
  });
}

export function ModalRestaurarEmpresa({ onClose, onRestaurada }: { onClose: () => void; onRestaurada: () => void }) {
  const formulario = useId();
  const [archivo, setArchivo] = useState<File>();
  const [clave, setClave] = useState('');
  const [revisado, setRevisado] = useState<RespaldoRevisado>();
  const [alias, setAlias] = useState('');
  const [confirmacionRuc, setConfirmacionRuc] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');

  const vista = revisado?.vista;
  const cantidadRegistros = Object.entries(vista?.tablas ?? {}).reduce((total, [nombre, cantidad]) =>
    nombre.endsWith('.ndjson') ? total + cantidad : total, 0);
  const puedeRestaurar = Boolean(vista && !vista.conflictoRuc && vista.bases.includes(alias) && confirmacionRuc === vista.ruc);
  const cerrar = () => { if (!ocupado) onClose(); };

  function reiniciarRevision() {
    setRevisado(undefined);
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
      const passwordCifrado = clave || undefined;
      if (revisado) {
        await apiClient.post(ruta, { archivoBase64: revisado.archivoBase64, passwordCifrado, confirmacionRuc, alias });
        onRestaurada();
      } else {
        const archivoBase64 = await leerArchivo(archivo);
        const { data } = await apiClient.post<unknown, { data: VistaPrevia }>(`${ruta}/vista-previa`, { archivoBase64, passwordCifrado });
        setRevisado({ archivoBase64, vista: data });
        setAlias(data.bases.length === 1 ? data.bases[0] : '');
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
            if (elegido && elegido.size > limiteArchivo) {
              evento.currentTarget.value = '';
              setArchivo(undefined);
              setError('El archivo excede el límite de carga de 22 MiB.');
            } else {
              setArchivo(elegido);
            }
          }} />
        </label>
        <label className="block space-y-1 font-medium">
          <span>Contraseña del respaldo, si corresponde</span>
          <input type="password" autoComplete="off" value={clave} disabled={ocupado} className={campo} onChange={evento => {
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
              <p role="status" className="text-amber-800">Configure una base de destino vacía en la instalación.</p>
            ) : (
              <>
                <label className="block space-y-1 font-medium">
                  <span>Base de destino</span>
                  <select value={alias} disabled={ocupado} className={campo} onChange={evento => setAlias(evento.target.value)}>
                    <option value="">Seleccione una base</option>
                    {vista.bases.map(base => <option key={base} value={base}>{base.replace(/^EMPRESA_DATABASE_URL_/, '')}</option>)}
                  </select>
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
