import { SelectorEmergente } from '../ui/SelectorEmergente';
import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import { subdiariosApi } from '../../api/subdiariosApi';
import { VentanaModal } from '../ui/VentanaModal';
import type { importarDiario } from '../../../server/services/importarDiarioService';

type Resultado = Awaited<ReturnType<typeof importarDiario>>;
type Archivo = { nombre: string; base64: string };
const campo = 'w-full rounded-md border border-black/10 bg-white px-3 py-2 text-sm disabled:opacity-60';

function leerArchivo(archivo: File) {
  return new Promise<Archivo>((resolver, rechazar) => {
    const lector = new FileReader();
    lector.onerror = () => rechazar(new Error('No se pudo leer el archivo.'));
    lector.onload = () => resolver({ nombre: archivo.name, base64: String(lector.result).split(',')[1] });
    lector.readAsDataURL(archivo);
  });
}

export function ModalImportarDiario({ empresaId, ruc, onClose }: { empresaId: string; ruc: string; onClose: () => void }) {
  const ruta = `/empresas/${empresaId}/libro-diario/importacion`;
  const queryClient = useQueryClient();
  const subdiarios = useQuery({ queryKey: ['subdiarios', empresaId, 'diario-externo'],
    queryFn: () => subdiariosApi.listar(empresaId, { soloActivos: true, permiteManual: true }) });
  const [archivos, setArchivos] = useState<File[]>([]);
  const [codificados, setCodificados] = useState<Archivo[]>([]);
  const [resultado, setResultado] = useState<Resultado>();
  const [periodo, setPeriodo] = useState('');
  const [subdiarioId, setSubdiarioId] = useState('');
  const [confirmacionRuc, setConfirmacionRuc] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');
  const vista = resultado?.vista;
  const mes = resultado?.periodos.find(item => item.periodo === periodo);
  const inconsistencias = [
    { nombre: 'Cuentas no disponibles', valores: vista?.faltanCuentas },
    { nombre: 'Centros de costo no disponibles', valores: vista?.faltanCentros },
    { nombre: 'Datos requeridos por el plan contable', valores: vista?.requeridos },
    { nombre: 'CUO en conflicto', valores: vista?.conflictos },
  ];

  function limpiarVista() {
    setResultado(anterior => anterior && { ...anterior, vista: null });
    setConfirmacionRuc('');
    setError('');
    setMensaje('');
  }

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (ocupado) return;
    setOcupado(true);
    setError('');
    setMensaje('');
    try {
      if (!resultado) {
        const leidos = await Promise.all(archivos.map(leerArchivo));
        const { data } = await apiClient.post<unknown, { data: Resultado }>(`${ruta}/analizar`, { archivos: leidos });
        setCodificados(leidos);
        setResultado(data);
        if (data.periodos.length === 1) setPeriodo(data.periodos[0].periodo);
      } else if (!vista) {
        const { data } = await apiClient.post<unknown, { data: Resultado }>(`${ruta}/analizar`, { archivos: codificados, periodo, subdiarioId });
        setResultado(data);
      } else {
        if (vista.bloqueado || confirmacionRuc !== ruc || !vista.nuevos) return;
        const { data } = await apiClient.post<unknown, { data: { guardados: number } }>(`${ruta}/confirmar`,
          { archivos: codificados, periodo, subdiarioId, confirmacionRuc, huella: vista.huella });
        limpiarVista();
        setMensaje(data.guardados === 1 ? `1 asiento guardado como borrador en ${periodo}.`
          : `${data.guardados} asientos guardados como borradores en ${periodo}.`);
        void queryClient.invalidateQueries({ queryKey: ['asientos', empresaId] });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo procesar el archivo.');
    } finally {
      setOcupado(false);
    }
  }

  const deshabilitado = ocupado || !archivos.length || (resultado && (!periodo || !subdiarioId))
    || (vista && (vista.bloqueado || !vista.nuevos || confirmacionRuc !== ruc));
  return (
    <VentanaModal isOpen titulo="Importar movimientos contables" ancho="lg" onClose={() => { if (!ocupado) onClose(); }} footer={(
      <button type="submit" form="importar-diario" disabled={Boolean(deshabilitado)}
        className="rounded-md bg-[#1D1D1F] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">
        {ocupado ? 'Procesando…' : vista ? 'Guardar borradores' : resultado ? 'Validar período' : 'Analizar archivos'}
      </button>
    )}>
      <form id="importar-diario" onSubmit={enviar} className="space-y-3 text-sm" aria-busy={ocupado}>
        <label className="block space-y-1">
          <span>ZIP con tablas DBF o Libro Diario 5.1 en TXT</span>
          <input type="file" accept=".zip,.txt" multiple className={campo} disabled={ocupado} onChange={e => {
            const elegidos = [...(e.currentTarget.files ?? [])];
            setResultado(undefined);
            setCodificados([]);
            setPeriodo('');
            setConfirmacionRuc('');
            setMensaje('');
            setError('');
            if (elegidos.length > 4 || elegidos.reduce((total, archivo) => total + archivo.size, 0) > 12 * 1024 * 1024) {
              e.currentTarget.value = '';
              setArchivos([]);
              setError('Adjunte hasta cuatro archivos y un máximo de 12 MiB en conjunto.');
            } else setArchivos(elegidos);
          }} />
        </label>
        {resultado && (
          <>
            {resultado.formato === 'ZIP' && <p className="text-[#6E6E73]">{resultado.nombreOrigen && `${resultado.nombreOrigen} · `}
              {resultado.periodos.length} períodos · {resultado.cuentasOrigen} cuentas y {resultado.anexosOrigen} anexos identificados en el respaldo.</p>}
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1"><span>Período</span>
                <SelectorEmergente className={campo} value={periodo} disabled={ocupado} onChange={e => { setPeriodo(e.target.value); limpiarVista(); }}>
                  <option value="">Seleccione</option>
                  {resultado.periodos.map(p => <option key={p.periodo} value={p.periodo}>{p.periodo} · {p.importables} asientos</option>)}
                </SelectorEmergente>
              </label>
              <label className="block space-y-1"><span>Subdiario de destino</span>
                <SelectorEmergente className={campo} value={subdiarioId} disabled={ocupado} onChange={e => { setSubdiarioId(e.target.value); limpiarVista(); }}>
                  <option value="">Seleccione</option>
                  {subdiarios.data?.filter(s => s.tipoOperacion !== 'APERTURA' && s.tipoOperacion !== 'CIERRE').map(s =>
                    <option key={s.id} value={s.id}>{s.codigo} · {s.nombre}</option>)}
                </SelectorEmergente>
              </label>
            </div>
            {subdiarios.isError && <p role="alert" className="text-red-700">No se pudieron cargar los subdiarios.</p>}
            {mes && <p className="text-[#6E6E73]">{mes.cabeceras} asientos · {mes.cabeceras - mes.conDetalle} sin detalle · {mes.sinImporte} sin importe · {mes.observados} observados</p>}
          </>
        )}
        {vista && (
          <div className="space-y-2 rounded-md border border-black/10 p-3">
            <p>{vista.nuevos} nuevos · {vista.repetidos} ya importados</p>
            {vista.pendientesOrigen > 0 && <p className="text-[#6E6E73]">{vista.pendientesOrigen} pendientes en el respaldo de origen.</p>}
            <p className="tabular-nums">Debe S/ {vista.totalDebe} · Haber S/ {vista.totalHaber}</p>
            {inconsistencias.map(({ nombre, valores }) => Boolean(valores?.length) && <details key={nombre}>
              <summary className="cursor-pointer text-amber-800">{nombre} ({valores!.length})</summary>
              <p className="max-h-28 overflow-y-auto break-words text-xs">{valores!.join(', ')}</p>
            </details>)}
            {vista.bloqueado ? <p role="alert" className="text-amber-800">Corrija los faltantes o conflictos para importar el período.</p>
              : vista.nuevos > 0 && <label className="block space-y-1"><span>Confirme el RUC de destino ({ruc})</span>
                <input className={campo} inputMode="numeric" autoComplete="off" maxLength={11} value={confirmacionRuc}
                  disabled={ocupado} onChange={e => setConfirmacionRuc(e.target.value)} />
              </label>}
          </div>
        )}
        {error && <p role="alert" className="text-red-700">{error}</p>}
        {mensaje && <p role="status" className="text-emerald-800">{mensaje}</p>}
      </form>
    </VentanaModal>
  );
}
