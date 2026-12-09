import { useEffect, useId, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, Download, FileCheck, RotateCcw, Upload } from 'lucide-react';
import { useEmpresaPeriodo } from '../../context/EmpresaPeriodoContext';
import { useToast } from '../../context/ToastContext';
import { apiClient } from '../../api/client';
import { BannerPersistenciaTemporal } from '../common/BannerPersistenciaTemporal';
import { VentanaModal } from '../ui/VentanaModal';
import { LIMITE_ARCHIVO_RESPALDO } from '../../../server/storage/limiteCargaRespaldo';

export const TEXTOS_RESPALDO_PARCIAL = {
  titulo: 'Respaldo lógico PARCIAL (no reemplaza respaldo físico PostgreSQL)',
  referenciaDocs: 'docs/BACKUP_BASE_DATOS.md',
  noIncluye: [
    'Tablas PostgreSQL fuera de las colecciones en memoria',
    'Módulos sin datos en esas colecciones',
    'Archivos XML, CDR, PDF, TXT y adjuntos',
    'Credenciales SUNAT, usuarios, roles, sesiones y licencias',
  ],
} as const;

interface Respaldo {
  id: string;
  nombreArchivo: string;
  nombreArchivoDescarga?: string;
  origen: string;
  tamanoBytes: number;
  fechaCreacion: string;
  esParcial?: boolean;
  alcance?: { modo?: string };
}

interface HorarioRespaldo {
  hora: string;
  zona: string;
  proxima: string | null;
  ultimoResultado: 'COMPLETADO' | 'ERROR' | null;
}

type AccionRespaldo = { tipo: 'generar' | 'restaurar-archivo' } | { tipo: 'verificar' | 'restaurar' | 'descargar'; respaldo: Respaldo };
type Respuesta<T> = { data: T };

const claseCampo = 'w-full rounded-md border border-black/10 bg-white px-3 py-2 text-sm';
const boton = 'rounded-md border border-black/10 px-3 py-2 text-xs font-medium hover:bg-black/[0.04] disabled:opacity-50';
const botonPrincipal = 'rounded-md bg-[#1D1D1F] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50';
const parcial = (respaldo: Respaldo) => respaldo.esParcial === true || respaldo.alcance?.modo === 'PARCIAL_MEMORIA';
const nombre = (respaldo: Respaldo) => respaldo.nombreArchivoDescarga || respaldo.nombreArchivo;
const mensajeError = (error: unknown) => error instanceof Error ? error.message : 'No se pudo completar la operación.';
const formatoBytes = (bytes: number) => new Intl.NumberFormat('es-PE', { style: 'unit', unit: 'megabyte', maximumFractionDigits: 2 }).format(bytes / (1024 * 1024));

async function descargar(ruta: string, respaldo: Respaldo) {
  const archivo = await apiClient.get<unknown, Blob>(`${ruta}/${respaldo.id}/descargar`, { responseType: 'blob' });
  const url = URL.createObjectURL(archivo);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre(respaldo);
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Programacion({ ruta, programa, onGuardado }: {
  ruta: string; programa: HorarioRespaldo | null; onGuardado: (programa: HorarioRespaldo | null) => void;
}) {
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const { success } = useToast();

  async function guardar(configuracion: { hora: string; zona: string; clave: string } | { activa: false }) {
    setOcupado(true);
    setError('');
    try {
      const { data } = await apiClient.put<unknown, Respuesta<HorarioRespaldo | null>>(`${ruta}/programacion`, configuracion);
      onGuardado(data);
      success(data ? 'Horario de respaldo guardado.' : 'Respaldo automático desactivado.');
      return true;
    } catch (err) {
      setError(mensajeError(err));
      return false;
    } finally {
      setOcupado(false);
    }
  }

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const formulario = evento.currentTarget;
    const datos = new FormData(formulario);
    if (await guardar({ hora: String(datos.get('hora')), zona: String(datos.get('zona')).trim(), clave: String(datos.get('clave')) })) {
      const inputClave = formulario.elements.namedItem('clave') as HTMLInputElement | null;
      if (inputClave) inputClave.value = '';
    }
  }

  return (
    <details className="rounded-md border border-black/10 p-3">
      <summary className="cursor-pointer text-sm font-semibold">Respaldo diario {programa && `· ${programa.hora}`}</summary>
      <form onSubmit={enviar} className="mt-3 space-y-3">
        {programa?.proxima && <p className="text-xs text-[#52525B]">Próxima ejecución {new Date(programa.proxima).toLocaleString('es-PE', { timeZone: programa.zona })}</p>}
        {programa?.ultimoResultado && <p className="text-xs text-[#52525B]">Última ejecución {programa.ultimoResultado === 'COMPLETADO' ? 'completada' : 'con error'}</p>}
        <fieldset disabled={ocupado} className="grid gap-2 sm:grid-cols-[8rem_1fr_1fr]">
          <label className="block space-y-1"><span>Hora</span><input name="hora" type="time" defaultValue={programa?.hora ?? '02:00'} required className={claseCampo} /></label>
          <label className="block space-y-1"><span>Zona horaria</span><input name="zona" defaultValue={programa?.zona ?? 'America/Lima'} required className={claseCampo} /></label>
          <label className="block space-y-1"><span>Contraseña del respaldo</span><input name="clave" type="password" autoComplete="off" required maxLength={256} className={claseCampo} /></label>
        </fieldset>
        <div className="flex flex-wrap justify-end gap-2">
          {programa && <button type="button" disabled={ocupado} className={boton} onClick={() => void guardar({ activa: false })}>Desactivar</button>}
          <button type="submit" disabled={ocupado} className={botonPrincipal}>Guardar horario</button>
        </div>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      </form>
    </details>
  );
}

function AccionModal({ accion, ruta, ruc, claveProgramada, onClose, onCambio }: {
  accion: AccionRespaldo; ruta: string; ruc: string; claveProgramada: boolean; onClose: () => void; onCambio: () => void;
}) {
  const formulario = useId();
  const { success } = useToast();
  const [clave, setClave] = useState('');
  const [clavePrevia, setClavePrevia] = useState('');
  const [rucConfirmacion, setRucConfirmacion] = useState('');
  const [aceptoAlcanceExportar, setAceptoAlcanceExportar] = useState(false);
  const [aceptoAlcanceRestaurar, setAceptoAlcanceRestaurar] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const respaldo = 'respaldo' in accion ? accion.respaldo : undefined;
  const [archivo, setArchivo] = useState<File>();
  const desdeArchivo = accion.tipo === 'restaurar-archivo';
  const restaura = accion.tipo === 'restaurar' || desdeArchivo;
  const esParcial = respaldo ? parcial(respaldo) : false;
  const necesitaClavePrevia = restaura && !esParcial && !claveProgramada && !clave.trim();
  const acciones = {
    generar: { titulo: 'Generar respaldo', boton: 'Generar' },
    verificar: { titulo: 'Verificar respaldo', boton: 'Verificar' },
    restaurar: { titulo: esParcial ? '¿Confirmar Restauración de Copia de Seguridad Parcial?' : 'Reemplazar datos de la empresa', boton: 'Restaurar' },
    'restaurar-archivo': { titulo: 'Restaurar respaldo de la empresa', boton: 'Restaurar' },
    descargar: { titulo: 'Confirmar exportación de respaldo parcial', boton: 'Descargar' },
  };
  const disponible = accion.tipo === 'generar' ? Boolean(clave.trim())
    : accion.tipo === 'descargar' ? aceptoAlcanceExportar
    : restaura ? (!desdeArchivo || Boolean(archivo?.size)) && rucConfirmacion.trim() === ruc && (!esParcial || aceptoAlcanceRestaurar) && (!necesitaClavePrevia || Boolean(clavePrevia.trim()))
    : true;
  const cerrar = () => { if (!ocupado) onClose(); };

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (!disponible || ocupado) return;
    setOcupado(true);
    setError('');
    const passwordCifrado = clave || undefined;
    try {
      if (accion.tipo === 'generar') {
        const { data } = await apiClient.post<unknown, Respuesta<Respaldo>>(`${ruta}/generar`, { origen: 'MANUAL', passwordCifrado });
        success(parcial(data) ? 'Respaldo parcial generado.' : 'Respaldo generado.');
        onCambio();
      } else if (accion.tipo === 'verificar') {
        const { data } = await apiClient.post<unknown, Respuesta<{ valida: boolean; detalle: string }>>(`${ruta}/verificar`, { backupId: accion.respaldo.id, passwordCifrado });
        if (!data.valida) throw new Error(data.detalle || 'El respaldo no superó la verificación.');
        success('Integridad del respaldo verificada.');
      } else if (accion.tipo === 'descargar') {
        await descargar(ruta, accion.respaldo);
      } else {
        const datos = { confirmacionRuc: rucConfirmacion.trim(), passwordCifrado,
          passwordRespaldoPrevio: clavePrevia || undefined,
        };
        if (desdeArchivo && archivo) {
          const adjunto = new FormData();
          adjunto.set('archivo', archivo);
          for (const [campo, valor] of Object.entries(datos)) if (valor) adjunto.set(campo, valor);
          await apiClient.postForm(`${ruta}/restaurar`, adjunto);
        } else if (respaldo) {
          await apiClient.post(`${ruta}/restaurar`, { ...datos, backupId: respaldo.id });
        }
        success('Respaldo restaurado.');
        window.location.reload();
      }
      onClose();
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <VentanaModal isOpen titulo={acciones[accion.tipo].titulo} ancho="md" onClose={cerrar} footer={(
      <>
        <button type="button" onClick={cerrar} disabled={ocupado} className={boton}>Cancelar</button>
        <button type="submit" form={formulario} disabled={!disponible || ocupado} className={botonPrincipal}>{ocupado ? 'Procesando…' : acciones[accion.tipo].boton}</button>
      </>
    )}>
      <form id={formulario} onSubmit={enviar} className="space-y-3" aria-busy={ocupado}>
        {respaldo && <p className="break-all text-xs text-[#52525B]">{nombre(respaldo)}</p>}
        {desdeArchivo && <label className="block space-y-1">
          <span>Archivo de respaldo ZIP</span>
          <input type="file" accept=".zip" disabled={ocupado} className={claseCampo}
            onChange={evento => {
              const elegido = evento.currentTarget.files?.[0];
              if (elegido && (!elegido.size || elegido.size > LIMITE_ARCHIVO_RESPALDO)) {
                evento.currentTarget.value = '';
                setArchivo(undefined);
                setError(elegido.size ? 'El respaldo supera el límite de 257 MiB.' : 'El archivo de respaldo está vacío.');
              } else {
                setArchivo(elegido);
                setError('');
              }
            }} />
        </label>}
        {esParcial && accion.tipo !== 'verificar' && (
          <div className="space-y-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <p className="font-medium">{TEXTOS_RESPALDO_PARCIAL.titulo}</p>
            <ul className="list-disc pl-4">{TEXTOS_RESPALDO_PARCIAL.noIncluye.map(item => <li key={item}>{item}</li>)}</ul>
            <p>Consulte {TEXTOS_RESPALDO_PARCIAL.referenciaDocs}.</p>
            <label className="flex items-start gap-2">
              <input type="checkbox" disabled={ocupado} checked={accion.tipo === 'restaurar' ? aceptoAlcanceRestaurar : aceptoAlcanceExportar}
                onChange={evento => (accion.tipo === 'restaurar' ? setAceptoAlcanceRestaurar : setAceptoAlcanceExportar)(evento.target.checked)} />
              <span>Confirmo el alcance parcial.</span>
            </label>
          </div>
        )}
        {accion.tipo !== 'descargar' && (
          <label className="block space-y-1">
            <span>{accion.tipo === 'generar' ? 'Contraseña del nuevo respaldo' : 'Contraseña del ZIP, si corresponde'}</span>
            <input type="password" autoComplete="off" disabled={ocupado} value={clave} onChange={evento => setClave(evento.target.value)} className={claseCampo} />
          </label>
        )}
        {restaura && (
          <>
            {!esParcial && <p>La restauración sustituye los datos actuales. Se guardará primero un respaldo de la empresa.</p>}
            {!esParcial && <label className="block space-y-1">
              <span>Contraseña del respaldo previo{claveProgramada || clave ? ' (opcional)' : ''}</span>
              <input type="password" autoComplete="off" disabled={ocupado} value={clavePrevia} onChange={evento => setClavePrevia(evento.target.value)} className={claseCampo} />
            </label>}
            <label className="block space-y-1">
              <span>Escriba el RUC {ruc} para confirmar</span>
              <input type="text" inputMode="numeric" autoComplete="off" maxLength={11} disabled={ocupado} value={rucConfirmacion}
                onChange={evento => setRucConfirmacion(evento.target.value)} className={claseCampo} />
            </label>
          </>
        )}
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      </form>
    </VentanaModal>
  );
}

export function ModalBackupEmpresa({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const { empresaActiva, rolEnEmpresa } = useEmpresaPeriodo();
  const { error: toastError } = useToast();
  const queryClient = useQueryClient();
  const [accion, setAccion] = useState<AccionRespaldo>();
  const puedeAdministrar = rolEnEmpresa === 'ADMINISTRADOR';
  const ruta = `/empresas/${empresaActiva?.id}/backups`;
  const claveLista = ['respaldos', empresaActiva?.id];
  const claveHorario = ['respaldos', empresaActiva?.id, 'programacion'];
  const respaldos = useQuery({
    queryKey: claveLista,
    queryFn: async () => (await apiClient.get<unknown, Respuesta<Respaldo[]>>(ruta)).data,
    enabled: isOpen && Boolean(empresaActiva),
  });
  const horario = useQuery({
    queryKey: claveHorario,
    queryFn: async () => (await apiClient.get<unknown, Respuesta<HorarioRespaldo | null>>(`${ruta}/programacion`)).data,
    enabled: isOpen && puedeAdministrar && Boolean(empresaActiva),
  });
  useEffect(() => { if (!isOpen) setAccion(undefined); }, [isOpen]);

  if (!isOpen) return null;
  if (accion && empresaActiva) return <AccionModal accion={accion} ruta={ruta} ruc={empresaActiva.ruc} claveProgramada={Boolean(horario.data)}
    onClose={() => setAccion(undefined)} onCambio={() => void queryClient.invalidateQueries({ queryKey: claveLista, exact: true })} />;

  return (
    <VentanaModal isOpen titulo="Respaldo de empresa" subtitulo={empresaActiva?.razonSocial} ancho="xl" onClose={onClose}>
      {!empresaActiva ? <p>Seleccione una empresa para consultar sus respaldos.</p> : (
        <div className="space-y-3">
          {puedeAdministrar && <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className={`${boton} inline-flex items-center gap-2`} onClick={() => setAccion({ tipo: 'restaurar-archivo' })}>
              <Upload className="h-4 w-4" /> Restaurar archivo
            </button>
            <button type="button" className={`${botonPrincipal} inline-flex items-center gap-2`} onClick={() => setAccion({ tipo: 'generar' })}>
              <Archive className="h-4 w-4" /> Generar respaldo
            </button>
          </div>}
          {puedeAdministrar && (
            horario.isError ? <p role="alert" className="text-red-700">No se pudo consultar el horario de respaldo.</p>
              : horario.isSuccess && <Programacion key={`${horario.data?.hora ?? ''}/${horario.data?.zona ?? ''}`} ruta={ruta} programa={horario.data}
                onGuardado={programa => queryClient.setQueryData(claveHorario, programa)} />
          )}
          {respaldos.data?.some(parcial) && <BannerPersistenciaTemporal vistaMenuId="respaldos" />}
          {respaldos.isPending ? <p role="status">Cargando respaldos…</p> : respaldos.isError ? <p role="alert">No se pudieron cargar los respaldos.</p>
            : respaldos.data.length === 0 ? <p>Sin respaldos.</p> : (
              <div className="overflow-auto rounded-md border border-black/10">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-black/10 bg-slate-50 text-[#52525B]">
                    <tr><th scope="col" className="p-3">Archivo</th><th scope="col" className="p-3">Tamaño</th><th scope="col" className="p-3">Fecha</th><th scope="col" className="p-3 text-right">Acciones</th></tr>
                  </thead>
                  <tbody className="divide-y divide-black/10">
                    {respaldos.data.map(respaldo => (
                      <tr key={respaldo.id}>
                        <td className="p-3"><div className="break-all font-mono">{nombre(respaldo)}</div>
                          <div className="text-[#52525B]">{respaldo.origen}{parcial(respaldo) && ' · Parcial'}</div>
                        </td>
                        <td className="whitespace-nowrap p-3 tabular-nums">{formatoBytes(respaldo.tamanoBytes)}</td>
                        <td className="whitespace-nowrap p-3 tabular-nums">{new Date(respaldo.fechaCreacion).toLocaleString('es-PE')}</td>
                        <td className="p-3"><div className="flex flex-wrap justify-end gap-1.5">
                          <button type="button" className={boton} aria-label="Descargar respaldo" title="Descargar respaldo" onClick={() => {
                            if (parcial(respaldo)) setAccion({ tipo: 'descargar', respaldo });
                            else void descargar(ruta, respaldo).catch(err => toastError(mensajeError(err)));
                          }}><Download className="h-4 w-4" /></button>
                          {puedeAdministrar && <>
                            <button type="button" className={boton} aria-label="Verificar respaldo" title="Verificar respaldo" onClick={() => setAccion({ tipo: 'verificar', respaldo })}><FileCheck className="h-4 w-4" /></button>
                            <button type="button" className={`${boton} inline-flex items-center gap-1`} onClick={() => setAccion({ tipo: 'restaurar', respaldo })}><RotateCcw className="h-4 w-4" /> Restaurar</button>
                          </>}
                        </div></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
        </div>
      )}
    </VentanaModal>
  );
}
