import { SelectorEmergente } from '../ui/SelectorEmergente';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Search,
  X,
  Building2,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Plus,
  Loader2,
  Check,
  RefreshCw,
} from 'lucide-react';
import { useAnexosList, useCrearAnexo, useConsultarRuc } from '../../hooks/useOperaciones';
import { useToast } from '../../context/ToastContext';

export interface EntidadAnexo {
  id: string;
  tipoDocumento?: string;
  numeroDocumento: string;
  razonSocial: string;
  direccion?: string;
  tipoEntidad?: string;
  estadoSunat?: string;
  condicionSunat?: string;
}

export interface SelectorEntidadModalProps {
  empresaId: string;
  value: string;
  onChange: (anexoId: string, entidad?: EntidadAnexo | null) => void;
  tipoEntidad?: 'PROVEEDOR' | 'CLIENTE' | 'AMBOS';
  anexos?: EntidadAnexo[];
  label?: string;
  placeholder?: string;
  permitirLimpiar?: boolean;
  disabled?: boolean;
  mostrarDetalleFiscal?: boolean;
  className?: string;
  valorTextoResumen?: string;
}

const TAMANO_PAGINA = 50;

export const SelectorEntidadModal: React.FC<SelectorEntidadModalProps> = ({
  empresaId,
  value,
  onChange,
  tipoEntidad = 'AMBOS',
  anexos: anexosExternos,
  label,
  placeholder,
  permitirLimpiar = true,
  disabled = false,
  mostrarDetalleFiscal = false,
  className = '',
  valorTextoResumen,
}) => {
  const { success, error } = useToast();
  const [abierto, setAbierto] = useState(false);
  const [vistaModal, setVistaModal] = useState<'BUSCAR' | 'NUEVO_RUC'>('BUSCAR');
  const [busqueda, setBusqueda] = useState('');
  const [limiteVisible, setLimiteVisible] = useState(TAMANO_PAGINA);
  const [indiceActivo, setIndiceActivo] = useState(0);
  const [seleccionadaCache, setSeleccionadaCache] = useState<EntidadAnexo | null>(null);

  // Estado Consulta RUC / Alta rápida dentro del modal
  const [docTipo, setDocTipo] = useState<'6' | '1' | '4' | '0'>('6');
  const [docNumero, setDocNumero] = useState('');
  const [razonSocial, setRazonSocial] = useState('');
  const [direccion, setDireccion] = useState('');
  const [estadoSunat, setEstadoSunat] = useState<string>('DESCONOCIDO');
  const [condicionSunat, setCondicionSunat] = useState<string>('DESCONOCIDO');
  const [resultadoRuc, setResultadoRuc] = useState<any | null>(null);
  const [errorRuc, setErrorRuc] = useState<string | null>(null);

  const secuenciaConsulta = useRef(0);
  const edicionesConsulta = useRef({ razonSocial: 0, direccion: 0 });
  const consultaActual = useRef({ empresaId, abierto, docNumero, razonSocial, direccion });
  consultaActual.current = { empresaId, abierto, docNumero, razonSocial, direccion };
  useEffect(() => { return () => { secuenciaConsulta.current++; }; }, [empresaId, abierto]);
  useEffect(() => { setSeleccionadaCache(null); setResultadoRuc(null); setDocNumero(''); setRazonSocial(''); setDireccion(''); }, [empresaId]);

  const inputBusquedaRef = useRef<HTMLInputElement>(null);
  const listaRef = useRef<HTMLDivElement>(null);

  const filtroTipoApi = tipoEntidad === 'AMBOS' ? undefined : tipoEntidad;
  const { data: anexosApi = [], isLoading: cargandoAnexos, refetch: refetchAnexos } = useAnexosList(
    empresaId,
    abierto && busqueda.trim().length >= 2 ? busqueda.trim() : undefined,
    filtroTipoApi
  );
  const crearAnexoMutation = useCrearAnexo(empresaId);
  const consultarRucMutation = useConsultarRuc(empresaId);

  const etiquetaRol =
    tipoEntidad === 'PROVEEDOR'
      ? 'Proveedor'
      : tipoEntidad === 'CLIENTE'
        ? 'Cliente'
        : 'Entidad / Anexo';

  const placeholderFinal =
    placeholder || `Buscar ${etiquetaRol.toLowerCase()} por RUC, DNI o razón social...`;

  // Catálogo combinado sin duplicados (externos + API)
  const catalogo = useMemo<EntidadAnexo[]>(() => {
    const mapa = new Map<string, EntidadAnexo>();
    for (const item of anexosExternos || []) {
      if (item?.id) mapa.set(item.id, item);
    }
    for (const item of anexosApi || []) {
      if (item?.id) mapa.set(item.id, item);
    }
    if (seleccionadaCache?.id && !mapa.has(seleccionadaCache.id)) {
      mapa.set(seleccionadaCache.id, seleccionadaCache);
    }
    return Array.from(mapa.values());
  }, [anexosExternos, anexosApi, seleccionadaCache]);

  const entidadSeleccionada = useMemo(() => {
    if (!value) return null;
    return catalogo.find((a) => a.id === value) || (seleccionadaCache?.id === value ? seleccionadaCache : null);
  }, [value, catalogo, seleccionadaCache]);

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return catalogo;
    return catalogo.filter(
      (a) =>
        (a.numeroDocumento || '').toLowerCase().includes(q) ||
        (a.razonSocial || '').toLowerCase().includes(q)
    );
  }, [catalogo, busqueda]);

  const visibles = useMemo(() => filtrados.slice(0, limiteVisible), [filtrados, limiteVisible]);

  const soloDigitosBusqueda = busqueda.replace(/\D/g, '');
  const esRucValidoEnBusqueda = soloDigitosBusqueda.length === 11;

  useEffect(() => {
    if (abierto) {
      setVistaModal('BUSCAR');
      setLimiteVisible(TAMANO_PAGINA);
      setIndiceActivo(0);
      setErrorRuc(null);
      setResultadoRuc(null);
      setTimeout(() => inputBusquedaRef.current?.focus(), 40);
    }
  }, [abierto]);

  useEffect(() => {
    setIndiceActivo(0);
    setLimiteVisible(TAMANO_PAGINA);
  }, [busqueda]);

  useEffect(() => {
    if (!abierto) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setAbierto(false);
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [abierto]);

  const seleccionarEntidad = (entidad: EntidadAnexo) => {
    setSeleccionadaCache(entidad);
    onChange(entidad.id, entidad);
    setAbierto(false);
  };

  const abrirVistaConsultaRuc = (rucInicial?: string) => {
    setVistaModal('NUEVO_RUC');
    setErrorRuc(null);
    setResultadoRuc(null);
    if ((rucInicial || soloDigitosBusqueda) !== docNumero) {
      secuenciaConsulta.current++; setRazonSocial(''); setDireccion(''); setEstadoSunat('DESCONOCIDO'); setCondicionSunat('DESCONOCIDO');
    }
    if (rucInicial) {
      setDocTipo('6');
      setDocNumero(rucInicial);
    } else if (soloDigitosBusqueda.length === 11) {
      setDocTipo('6');
      setDocNumero(soloDigitosBusqueda);
    } else if (soloDigitosBusqueda.length === 8) {
      setDocTipo('1');
      setDocNumero(soloDigitosBusqueda);
    }
  };

  const ejecutarConsultaRuc = async (rucEntrada: string, forzar = false, seleccionarAlEncontrar = false) => {
    const ruc = rucEntrada.replace(/\D/g, '');
    if (ruc.length !== 11) {
      setErrorRuc('El RUC debe tener exactamente 11 dígitos.');
      return;
    }
    const numeroConsulta = ++secuenciaConsulta.current;
    const edicionAlIniciar = { ...edicionesConsulta.current };
    const sigueVigente = () => secuenciaConsulta.current === numeroConsulta && consultaActual.current.empresaId === empresaId && consultaActual.current.abierto && consultaActual.current.docNumero === ruc;
    setErrorRuc(null);
    try {
      const res = await consultarRucMutation.mutateAsync({
        ruc,
        tipoEntidad,
        forzar,
      });
      if (!sigueVigente()) return;
      setResultadoRuc(res);
      setDocTipo('6');
      setDocNumero(res.ruc || ruc);
      if (edicionesConsulta.current.razonSocial === edicionAlIniciar.razonSocial) setRazonSocial(res.razonSocial || '');
      if (edicionesConsulta.current.direccion === edicionAlIniciar.direccion) setDireccion(res.direccion || '');
      setEstadoSunat(res.estado || 'DESCONOCIDO');
      setCondicionSunat(res.condicion || 'DESCONOCIDO');

      if (res.condicion === 'NO_HABIDO') {
        error(
          `${res.razonSocial} figura como NO HABIDO en SUNAT. Verifique validez del crédito fiscal.`,
          'Alerta Tributaria SUNAT'
        );
      } else if (res.estado && res.estado !== 'ACTIVO') {
        error(
          `${res.razonSocial} figura con estado ${res.estado} en SUNAT.`,
          'Alerta Tributaria SUNAT'
        );
      } else {
        success(
          `${res.razonSocial} (${res.origen === 'CACHE_LOCAL' ? 'Directorio local, sin verificación actual' : 'Consulta externa'})`,
          'RUC Consultado'
        );
      }

      if (res.anexoId) {
        const nuevaEntidad: EntidadAnexo = {
          id: res.anexoId,
          tipoDocumento: '6',
          numeroDocumento: res.ruc || ruc,
          razonSocial: res.razonSocial,
          direccion: res.direccion,
          tipoEntidad,
          estadoSunat: res.estado,
          condicionSunat: res.condicion,
        };
        setSeleccionadaCache(nuevaEntidad);
        void refetchAnexos();
        if (seleccionarAlEncontrar) {
          seleccionarEntidad(nuevaEntidad);
        }
      }
    } catch (err: any) {
      if (!sigueVigente()) return;
      const msg = err?.response?.data?.message || err?.message || 'No se pudo consultar el RUC.';
      setErrorRuc(msg);
      error(msg, 'Error Consulta RUC');
    }
  };

  const handleGuardarManual = async (e: React.FormEvent) => {
    e.preventDefault();
    const numLimpio = docNumero.trim();
    const razonLimpia = razonSocial.trim();
    if (!numLimpio || !razonLimpia) {
      setErrorRuc('Ingrese el número de documento y la razón social o nombre.');
      return;
    }

    const numeroGuardado = ++secuenciaConsulta.current;
    const edicionGuardada = { ...edicionesConsulta.current };
    const guardadoVigente = () => secuenciaConsulta.current === numeroGuardado && consultaActual.current.empresaId === empresaId && consultaActual.current.abierto && consultaActual.current.docNumero === numLimpio && edicionesConsulta.current.razonSocial === edicionGuardada.razonSocial && edicionesConsulta.current.direccion === edicionGuardada.direccion;
    setErrorRuc(null);
    try {
      const creado = await crearAnexoMutation.mutateAsync({
        tipoDocumento: docTipo,
        numeroDocumento: numLimpio,
        razonSocial: razonLimpia,
        direccion: direccion.trim(),
        tipoEntidad,
        estadoSunat,
        condicionSunat,
      });
      if (!guardadoVigente()) return;
      const entidadCreada: EntidadAnexo = {
        id: creado.id,
        tipoDocumento: docTipo,
        numeroDocumento: creado.numeroDocumento || numLimpio,
        razonSocial: creado.razonSocial || razonLimpia,
        direccion: creado.direccion || direccion.trim(),
        tipoEntidad,
        estadoSunat: creado.estadoSunat || estadoSunat,
        condicionSunat: creado.condicionSunat || condicionSunat,
      };
      void refetchAnexos();
      success(`${etiquetaRol} registrado y seleccionado.`, 'Catálogo de Anexos');
      seleccionarEntidad(entidadCreada);
    } catch (err: any) {
      if (!guardadoVigente()) return;
      const msg = err?.response?.data?.message || err?.message || 'Error al guardar el anexo.';
      setErrorRuc(msg);
      error(msg, 'Fallo al Guardar');
    }
  };

  const handleKeyDownBusqueda = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setIndiceActivo((prev) => Math.min(prev + 1, Math.max(visibles.length - 1, 0)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setIndiceActivo((prev) => Math.max(prev - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (visibles[indiceActivo]) {
        seleccionarEntidad(visibles[indiceActivo]);
      } else if (esRucValidoEnBusqueda) {
        abrirVistaConsultaRuc(soloDigitosBusqueda);
        void ejecutarConsultaRuc(soloDigitosBusqueda, false, false);
      }
    }
  };

  const esNoHabido = entidadSeleccionada?.condicionSunat === 'NO_HABIDO';
  const esBajaOSuspendido =
    entidadSeleccionada?.estadoSunat && entidadSeleccionada.estadoSunat !== 'ACTIVO';

  const modalNode = abierto ? (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Seleccionar ${etiquetaRol}`}
      className="ui-modal-overlay fixed inset-0 z-[110] bg-black/40 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5 select-none"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setAbierto(false);
      }}
    >
      <div className="bg-[#FFFFFF] rounded-xl border border-black/[0.08] shadow-2xl w-full max-w-2xl max-h-[calc(100dvh-2rem)] flex flex-col overflow-hidden text-[#1D1D1F] font-sans">
        {/* Cabecera sticky/fija limpia */}
        <div className="shrink-0 px-4 py-3 border-b border-black/[0.08] bg-white/95 backdrop-blur-md flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Building2 className="w-4 h-4 text-[#6E6E73] shrink-0" strokeWidth={1.6} />
            <h3 className="text-[13.5px] font-semibold text-[#1D1D1F] truncate">
              Buscar {etiquetaRol} o Consultar RUC
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setAbierto(false)}
            aria-label="Cerrar selector"
            title="Cerrar [Esc]"
            className="p-1.5 rounded-md text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-black/[0.05] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" strokeWidth={1.6} />
          </button>
        </div>

        {/* Pestañas de texto plano: Buscar en catálogo vs Consultar RUC / Nuevo */}
        <div className="shrink-0 px-4 border-b border-black/[0.08] flex items-center gap-6 bg-white">
          <button
            type="button"
            onClick={() => setVistaModal('BUSCAR')}
            className={`relative py-2.5 text-[12px] bg-transparent border-0 transition-colors cursor-pointer ${
              vistaModal === 'BUSCAR'
                ? 'text-[#1D1D1F] font-medium'
                : 'text-[#6E6E73] font-normal hover:text-[#1D1D1F]'
            }`}
          >
            Catálogo registrado ({catalogo.length})
            {vistaModal === 'BUSCAR' && (
              <span className="absolute bottom-0 left-0 right-0 h-[1.5px] bg-[#1D1D1F] rounded-full" />
            )}
          </button>
          <button
            type="button"
            onClick={() => abrirVistaConsultaRuc()}
            className={`relative py-2.5 text-[12px] bg-transparent border-0 transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
              vistaModal === 'NUEVO_RUC'
                ? 'text-[#1D1D1F] font-medium'
                : 'text-[#6E6E73] font-normal hover:text-[#1D1D1F]'
            }`}
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={1.7} />
            Consultar RUC / Registrar nuevo
            {vistaModal === 'NUEVO_RUC' && (
              <span className="absolute bottom-0 left-0 right-0 h-[1.5px] bg-[#1D1D1F] rounded-full" />
            )}
          </button>
        </div>

        {vistaModal === 'BUSCAR' ? (
          <>
            {/* Buscador instantáneo + acceso rápido Consulta RUC si digita 11 dígitos */}
            <div className="shrink-0 p-3.5 border-b border-black/[0.08] flex flex-col sm:flex-row items-stretch sm:items-center gap-2 bg-white">
              <div className="relative flex-1">
                <Search
                  className="w-4 h-4 text-[#6E6E73] absolute left-3 top-1/2 -translate-y-1/2"
                  strokeWidth={1.6}
                />
                <input
                  ref={inputBusquedaRef}
                  type="text"
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  onKeyDown={handleKeyDownBusqueda}
                  placeholder="Escriba RUC (11 dígitos), DNI o Razón Social..."
                  className="w-full h-9 pl-9 pr-8 text-[12.5px] border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-white text-[#1D1D1F] outline-none"
                />
                {busqueda && (
                  <button
                    type="button"
                    onClick={() => setBusqueda('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#6E6E73] hover:text-[#1D1D1F] cursor-pointer"
                    aria-label="Limpiar búsqueda"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <button
                type="button"
                disabled={consultarRucMutation.isPending}
                onClick={() => {
                  if (esRucValidoEnBusqueda) {
                    abrirVistaConsultaRuc(soloDigitosBusqueda);
                    void ejecutarConsultaRuc(soloDigitosBusqueda, false, false);
                  } else {
                    abrirVistaConsultaRuc();
                  }
                }}
                className={`h-9 px-3.5 rounded-md text-[12px] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
                  esRucValidoEnBusqueda
                    ? 'bg-[#1D1D1F] hover:bg-[#323236] text-white font-medium'
                    : 'bg-transparent border border-black/[0.10] hover:bg-black/[0.04] text-[#1D1D1F] font-normal'
                }`}
              >
                {consultarRucMutation.isPending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Search className="w-3.5 h-3.5" strokeWidth={1.6} />
                )}
                <span>{esRucValidoEnBusqueda ? `Consultar RUC ${soloDigitosBusqueda}` : 'Consulta RUC'}</span>
              </button>
            </div>

            {/* Cabecera de columnas */}
            <div className="shrink-0 px-4 py-2 border-b border-black/[0.08] grid grid-cols-12 text-[11px] font-medium text-[#6E6E73] uppercase tracking-wider bg-white">
              <div className="col-span-3">Documento</div>
              <div className="col-span-6">Razón Social / Nombre</div>
              <div className="col-span-3 text-right">Condición SUNAT</div>
            </div>

            {/* Lista scrolleable y paginada */}
            <div ref={listaRef} className="flex-1 min-h-0 overflow-y-auto divide-y divide-black/[0.06] bg-white">
              {cargandoAnexos && visibles.length === 0 ? (
                <div className="py-10 text-center text-[12px] text-[#6E6E73] flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Buscando en catálogo...</span>
                </div>
              ) : visibles.length === 0 ? (
                <div className="py-10 px-6 text-center space-y-2.5">
                  <p className="text-[12.5px] text-[#6E6E73]">
                    No se encontraron registros para &quot;{busqueda}&quot;.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      abrirVistaConsultaRuc(esRucValidoEnBusqueda ? soloDigitosBusqueda : undefined);
                      if (esRucValidoEnBusqueda) {
                        void ejecutarConsultaRuc(soloDigitosBusqueda, false, false);
                      }
                    }}
                    className="px-3.5 py-2 rounded-md text-[12px] font-medium bg-[#1D1D1F] hover:bg-[#323236] text-white inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>
                      {esRucValidoEnBusqueda
                        ? `Consultar RUC ${soloDigitosBusqueda} en SUNAT`
                        : `Consultar RUC o registrar nuevo ${etiquetaRol.toLowerCase()}`}
                    </span>
                  </button>
                </div>
              ) : (
                <>
                  {visibles.map((item, idx) => {
                    const esActual = item.id === value;
                    const esFoco = idx === indiceActivo;
                    const itemNoHabido = item.condicionSunat === 'NO_HABIDO';
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => seleccionarEntidad(item)}
                        onMouseEnter={() => setIndiceActivo(idx)}
                        className={`w-full text-left px-4 py-2.5 grid grid-cols-12 items-center gap-2 text-[12px] transition-colors cursor-pointer border-0 ${
                          esActual
                            ? 'bg-black/[0.06] font-medium'
                            : esFoco
                              ? 'bg-black/[0.03]'
                              : 'bg-white hover:bg-black/[0.025]'
                        }`}
                      >
                        <div className="col-span-3 font-mono text-[12px] font-medium text-[#1D1D1F] flex items-center gap-1.5 truncate">
                          {esActual && <Check className="w-3.5 h-3.5 text-[#1D1D1F] shrink-0" />}
                          <span className="truncate">{item.numeroDocumento}</span>
                        </div>
                        <div className="col-span-6 min-w-0">
                          <div className="text-[#1D1D1F] truncate">{item.razonSocial}</div>
                          {item.direccion && (
                            <div className="text-[10.5px] text-[#6E6E73] truncate">{item.direccion}</div>
                          )}
                        </div>
                        <div className="col-span-3 text-right">
                          {itemNoHabido ? (
                            <span className="px-2 py-0.5 rounded bg-red-500/[0.10] text-red-700 text-[10.5px] font-medium">
                              NO HABIDO
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-emerald-500/[0.09] text-emerald-800 text-[10.5px] font-medium">
                              {item.condicionSunat || 'DESCONOCIDO'}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}

                  {filtrados.length > limiteVisible && (
                    <div className="p-3 text-center">
                      <button
                        type="button"
                        onClick={() => setLimiteVisible((prev) => prev + TAMANO_PAGINA)}
                        className="px-3.5 py-2 rounded-md text-[12px] border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] bg-transparent cursor-pointer"
                      >
                        Mostrar {Math.min(TAMANO_PAGINA, filtrados.length - limiteVisible)} más ({filtrados.length - limiteVisible} restantes)
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Pie informativo */}
            <div className="shrink-0 px-4 py-2 border-t border-black/[0.08] bg-[#FBFBFD] flex items-center justify-end text-[11px] text-[#6E6E73]">
              <span className="tabular-nums">
                Mostrando {visibles.length} de {filtrados.length}
              </span>
            </div>
          </>
        ) : (
          /* PESTAÑA 2: CONSULTA RUC EN VIVO + REGISTRO RÁPIDO */
          <form onSubmit={handleGuardarManual} className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3.5 select-text">
            {errorRuc && (
              <div className="px-3.5 py-2.5 rounded-md bg-red-500/[0.08] text-red-900 text-[12px] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-red-700" strokeWidth={1.6} />
                <span>{errorRuc}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Tipo Doc.</label>
                <SelectorEmergente
                  value={docTipo}
                  onChange={(e) => { secuenciaConsulta.current++; setDocTipo(e.target.value as any); setDocNumero(''); setRazonSocial(''); setDireccion(''); setResultadoRuc(null); setEstadoSunat('DESCONOCIDO'); setCondicionSunat('DESCONOCIDO'); }}
                  className="w-full h-9 px-2.5 text-[12px] border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-white text-[#1D1D1F] outline-none"
                >
                  <option value="6">6 - RUC</option>
                  <option value="1">1 - DNI</option>
                  <option value="4">4 - Carnet Ext.</option>
                  <option value="0">0 - Otros</option>
                </SelectorEmergente>
              </div>

              <div className="sm:col-span-5">
                <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">
                  Número de {docTipo === '6' ? 'RUC (11 dígitos)' : 'Documento'}
                </label>
                <input
                  type="text"
                  maxLength={docTipo === '6' ? 11 : 15}
                  value={docNumero}
                  onChange={(e) => {
                    const val = docTipo === '6' ? e.target.value.replace(/\D/g, '') : e.target.value;
                    secuenciaConsulta.current++;
                    setResultadoRuc(null);
                    setRazonSocial(''); setDireccion('');
                    setEstadoSunat('DESCONOCIDO'); setCondicionSunat('DESCONOCIDO');
                    setDocNumero(val);
                    if (errorRuc) setErrorRuc(null);
                  }}
                  placeholder={docTipo === '6' ? 'Ej. 20100070970' : 'Ej. 45678901'}
                  className="w-full h-9 px-3 text-[12.5px] font-mono font-medium border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-white text-[#1D1D1F] outline-none"
                />
              </div>

              <div className="sm:col-span-4 flex gap-1.5">
                <button
                  type="button"
                  disabled={docTipo !== '6' || docNumero.length !== 11 || consultarRucMutation.isPending}
                  onClick={() => void ejecutarConsultaRuc(docNumero, false, false)}
                  className="flex-1 h-9 px-3 rounded-md text-[12px] font-medium bg-[#1D1D1F] hover:bg-[#323236] disabled:opacity-40 text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {consultarRucMutation.isPending ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Search className="w-3.5 h-3.5" />
                  )}
                  <span>Consultar SUNAT</span>
                </button>
                {resultadoRuc && (
                  <button
                    type="button"
                    title="Actualizar desde SUNAT sin caché"
                    disabled={consultarRucMutation.isPending}
                    onClick={() => void ejecutarConsultaRuc(docNumero, true, false)}
                    className="h-9 px-2.5 rounded-md border border-black/[0.10] hover:bg-black/[0.04] text-[#1D1D1F] cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {resultadoRuc && (
              <div
                className={`px-3.5 py-2.5 rounded-md text-[12px] flex flex-wrap items-center justify-between gap-2 ${
                  resultadoRuc.condicion === 'NO_HABIDO' || resultadoRuc.estado !== 'ACTIVO'
                    ? 'bg-red-500/[0.08] text-red-900'
                    : 'bg-emerald-500/[0.08] text-emerald-950'
                }`}
              >
                <div className="flex items-center gap-2">
                  {resultadoRuc.condicion === 'NO_HABIDO' || resultadoRuc.estado !== 'ACTIVO' ? (
                    <ShieldAlert className="w-4 h-4 text-red-700 shrink-0" />
                  ) : (
                    <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                  )}
                  <span>
                    Estado: <strong>{resultadoRuc.estado}</strong> · Condición:{' '}
                    <strong>{resultadoRuc.condicion}</strong>
                    {resultadoRuc.esAgenteRetencion ? ' · Agente de Retención' : ''}
                  </span>
                </div>
                <span className="text-[11px] opacity-80">
                  {resultadoRuc.origen === 'CACHE_LOCAL' ? 'Directorio local, sin verificación actual' : 'Consulta externa de RUC'}
                </span>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">
                Razón Social / Apellidos y Nombres *
              </label>
              <input
                type="text"
                value={razonSocial}
                onChange={(e) => { edicionesConsulta.current.razonSocial++; setRazonSocial(e.target.value); }}
                placeholder="Ej. COMERCIALIZADORA ANDINA S.A.C."
                className="w-full h-9 px-3 text-[12.5px] border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-white text-[#1D1D1F] outline-none"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-8">
                <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">
                  Dirección Fiscal (Opcional)
                </label>
                <input
                  type="text"
                  value={direccion}
                  onChange={(e) => { edicionesConsulta.current.direccion++; setDireccion(e.target.value); }}
                  placeholder="Dirección fiscal..."
                  className="w-full h-9 px-3 text-[12px] border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-white text-[#1D1D1F] outline-none"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">
                  Condición Domicilio
                </label>
                <SelectorEmergente
                  value={condicionSunat}
                  onChange={(e) => setCondicionSunat(e.target.value)}
                  className="w-full h-9 px-2.5 text-[12px] border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-white text-[#1D1D1F] outline-none"
                >
                  <option value="DESCONOCIDO">SIN VERIFICAR</option>
                  <option value="HABIDO">HABIDO</option>
                  <option value="NO_HABIDO">NO HABIDO</option>
                </SelectorEmergente>
              </div>
            </div>

            <div className="pt-3 border-t border-black/[0.08] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setVistaModal('BUSCAR')}
                className="px-3.5 py-2 rounded-md text-[12px] border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] bg-transparent cursor-pointer"
              >
                Volver a búsqueda
              </button>
              <button
                type="submit"
                disabled={crearAnexoMutation.isPending || !docNumero.trim() || !razonSocial.trim()}
                className="px-4 py-2 rounded-md text-[12px] font-medium bg-[#1D1D1F] hover:bg-[#323236] disabled:opacity-40 text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                {crearAnexoMutation.isPending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Check className="w-3.5 h-3.5" />
                )}
                <span>{resultadoRuc?.anexoId ? 'Usar y seleccionar' : `Guardar y seleccionar ${etiquetaRol.toLowerCase()}`}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  ) : null;

  return (
    <div className={`flex flex-col ${className}`}>
      {label && (
        <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">{label}</label>
      )}

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={disabled}
          onClick={() => setAbierto(true)}
          className={`flex-1 min-w-0 min-h-[34px] px-2.5 py-1.5 rounded-md border text-left flex items-center justify-between gap-2 transition-colors ${
            disabled
              ? 'bg-black/[0.03] border-black/[0.06] text-[#6E6E73] cursor-not-allowed'
              : 'bg-white border-black/[0.10] hover:border-black/25 text-[#1D1D1F] cursor-pointer'
          }`}
          title={`Clic para buscar ${etiquetaRol.toLowerCase()} o consultar RUC`}
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <Search className="w-3.5 h-3.5 text-[#6E6E73] shrink-0" strokeWidth={1.6} />
            {entidadSeleccionada ? (
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <span className="font-mono text-[12px] font-medium text-[#1D1D1F] shrink-0">
                  {entidadSeleccionada.numeroDocumento}
                </span>
                <span className="text-[12px] text-[#1D1D1F] truncate">
                  {entidadSeleccionada.razonSocial}
                </span>
              </div>
            ) : valorTextoResumen ? (
              <span className="text-[12px] text-[#1D1D1F] truncate">{valorTextoResumen}</span>
            ) : (
              <span className="text-[12px] text-[#86868B] truncate">{placeholderFinal}</span>
            )}
          </div>

          <span className="text-[10.5px] text-[#6E6E73] shrink-0 hidden sm:inline">
            Buscar / RUC
          </span>
        </button>

        {permitirLimpiar && (value || valorTextoResumen) && !disabled && (
          <button
            type="button"
            onClick={() => {
              setSeleccionadaCache(null);
              onChange('', null);
            }}
            aria-label={`Limpiar ${etiquetaRol.toLowerCase()}`}
            title="Quitar selección"
            className="h-[34px] w-[34px] rounded-md border border-black/[0.10] hover:bg-black/[0.04] text-[#6E6E73] hover:text-[#1D1D1F] flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" strokeWidth={1.6} />
          </button>
        )}
      </div>

      {mostrarDetalleFiscal && entidadSeleccionada && (esNoHabido || esBajaOSuspendido) && (
        <div className="mt-1.5 px-2.5 py-1.5 rounded-md bg-red-500/[0.08] text-red-900 text-[11px] flex items-center gap-1.5">
          <ShieldAlert className="w-3.5 h-3.5 text-red-700 shrink-0" strokeWidth={1.6} />
          <span>
            Alerta SUNAT: {esNoHabido ? 'Contribuyente NO HABIDO' : `Estado ${entidadSeleccionada.estadoSunat}`}. Revise validez fiscal.
          </span>
        </div>
      )}

      {modalNode && (typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode)}
    </div>
  );
};
