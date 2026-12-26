import { SelectorEmergente } from '../ui/SelectorEmergente';
import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Search, Sparkles } from 'lucide-react';
import { useEmpresaPeriodo } from '../../context/EmpresaPeriodoContext';
import { useAnexosList, useCrearAnexo } from '../../hooks/useOperaciones';
import { operacionesApi } from '../../api/operacionesApi';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';
import { TablaDensa } from '../ui/TablaDensa';
import { VentanaModal } from '../ui/VentanaModal';
import { useToast } from '../../context/ToastContext';

interface AnexoTablaItem {
  id: string;
  tipoDocumento: string;
  numeroDocumento: string;
  razonSocial: string;
  tipoEntidad: 'CLIENTE' | 'PROVEEDOR' | 'AMBOS' | 'EMPLEADO' | 'OTRO';
  direccion?: string;
  estadoSunat?: string;
  condicionSunat?: string;
}

export const ClientesProveedoresView: React.FC = () => {
  const { success, error, info } = useToast();
  const { empresaId } = useEmpresaPeriodo();

  const { data: anexosRaw = [], isLoading, refetch } = useAnexosList(empresaId || '');
  const crearAnexoMutation = useCrearAnexo(empresaId || '');

  const [busqueda, setBusqueda] = useState('');
  const [tipoFiltro, setTipoFiltro] = useState<'TODOS' | 'CLIENTE' | 'PROVEEDOR'>('TODOS');
  const [modalOpen, setModalOpen] = useState(false);

  const [ruc, setRuc] = useState('');
  const [razonSocial, setRazonSocial] = useState('');
  const [tipoEntidad, setTipoEntidad] = useState<'CLIENTE' | 'PROVEEDOR' | 'AMBOS'>('PROVEEDOR');
  const [direccion, setDireccion] = useState('');
  const [consultandoRuc, setConsultandoRuc] = useState(false);
  const [fichaRuc, setFichaRuc] = useState<any>(null);
  const consultaActual = useRef({ empresaId, ruc, modalOpen, razonSocial, direccion });
  consultaActual.current = { empresaId, ruc, modalOpen, razonSocial, direccion };
  const secuencia = useRef(0);
  useEffect(() => { setConsultandoRuc(false); setFichaRuc(null); return () => { secuencia.current++; }; }, [empresaId, modalOpen, ruc]);

  useEffect(() => { setRuc(''); setRazonSocial(''); setDireccion(''); }, [empresaId]);

  const entidades: AnexoTablaItem[] = useMemo(() => {
    const lista = Array.isArray(anexosRaw) ? anexosRaw : [];
    return lista.map((a: any) => ({
      id: String(a.id),
      tipoDocumento: String(a.tipoDocumento || a.tipo_documento || (String(a.numeroDocumento || a.ruc || '').length === 11 ? '6' : '1')),
      numeroDocumento: String(a.numeroDocumento || a.numero_documento || a.ruc || ''),
      razonSocial: String(a.razonSocial || a.razon_social || a.nombre || ''),
      tipoEntidad: (a.tipo || a.tipoEntidad || 'PROVEEDOR') as AnexoTablaItem['tipoEntidad'],
      direccion: a.direccion || a.direccionFiscal || '',
      estadoSunat: a.estadoSunat || a.estado_sunat || 'DESCONOCIDO',
      condicionSunat: a.condicionSunat || a.condicion_sunat || 'DESCONOCIDO',
    }));
  }, [anexosRaw]);

  const filtradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return entidades.filter((e) => {
      const matchTipo =
        tipoFiltro === 'TODOS' ||
        e.tipoEntidad === tipoFiltro ||
        e.tipoEntidad === 'AMBOS';
      const matchTexto =
        !q ||
        e.numeroDocumento.toLowerCase().includes(q) ||
        e.razonSocial.toLowerCase().includes(q);
      return matchTipo && matchTexto;
    });
  }, [entidades, tipoFiltro, busqueda]);

  const handleConsultarSunat = async () => {
    const doc = ruc.replace(/\D/g, '');
    if (doc.length !== 11) {
      error('Ingrese un RUC válido de 11 dígitos para consultar en SUNAT.', 'Consulta RUC');
      return;
    }
    if (!empresaId) return;
    const numero = ++secuencia.current;
    const sigueVigente = () => secuencia.current === numero && consultaActual.current.empresaId === empresaId && consultaActual.current.ruc === ruc && consultaActual.current.modalOpen;
    setConsultandoRuc(true);
    try {
      const res: any = await operacionesApi.consultarRuc(empresaId, doc, tipoEntidad, true, false);
      if (!sigueVigente()) return;
      const data = res?.data || res;
      if (data?.razonSocial || data?.nombre) {
        setFichaRuc(data);
        if (consultaActual.current.razonSocial === razonSocial) setRazonSocial(String(data.razonSocial || data.nombre).toUpperCase());
        if (data.direccion || data.domicilioFiscal) {
          if (consultaActual.current.direccion === direccion) setDireccion(String(data.direccion || data.domicilioFiscal));
        }
        success(`RUC ${doc} consultado. Estado: ${data.estado}; condición: ${data.condicion}.`, 'Consulta RUC');
      } else {
        info('No se encontró razón social para el RUC consultado. Puede ingresarla manualmente.');
      }
    } catch (err: any) {
      if (sigueVigente()) error(err?.response?.data?.error || err?.message || 'Error consultando RUC.');
    } finally {
      if (sigueVigente()) setConsultandoRuc(false);
    }
  };

  const handleGuardar = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const doc = ruc.trim();
    if (doc.length !== 11 && doc.length !== 8) {
      error('El RUC debe tener 11 dígitos o el DNI 8 dígitos.', 'Validación SUNAT');
      return;
    }
    if (!razonSocial.trim()) {
      error('Ingrese la razón social o nombre completo.');
      return;
    }
    const numeroGuardado = ++secuencia.current;
    const guardadoVigente = () => secuencia.current === numeroGuardado && consultaActual.current.empresaId === empresaId && consultaActual.current.ruc === ruc && consultaActual.current.modalOpen;
    try {
      await crearAnexoMutation.mutateAsync({
        tipoDocumento: doc.length === 11 ? '6' : '1',
        numeroDocumento: doc,
        razonSocial: razonSocial.trim().toUpperCase(),
        tipoEntidad,
        estadoSunat: fichaRuc?.estado || 'DESCONOCIDO',
        condicionSunat: fichaRuc?.condicion || 'DESCONOCIDO',
        direccion: direccion.trim(),
      });
      if (!guardadoVigente()) return;
      setModalOpen(false);
      setRuc('');
      setRazonSocial('');
      setDireccion('');
      success(`Anexo ${doc} guardado.`, 'Padrón de Anexos');
    } catch (err: any) {
      if (guardadoVigente()) error(err?.response?.data?.error || err?.message || 'No se pudo guardar el anexo.');
    }
  };

  return (
    <div className="space-y-3 bg-[#FFFFFF] text-[#1D1D1F] text-[12px]">
      <BarraHerramientasLocal
        tituloModulo="Clientes y proveedores"
        subtitulo={
          isLoading
            ? 'Cargando padrón…'
            : `${filtradas.length} terceros registrados`
        }
        onNuevo={() => setModalOpen(true)}
        labelNuevo="Nuevo Anexo (RUC/DNI)"
        onRefrescar={() => {
          void refetch();
        }}
      />

      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-black/[0.08]">
        <div className="relative w-full max-w-md">
          <Search className="w-3.5 h-3.5 text-[#6E6E73] absolute left-2.5 top-2.5" strokeWidth={1.6} />
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por RUC, DNI o Razón Social…"
            className="w-full pl-8 pr-3 py-1.5 bg-white border border-black/[0.12] rounded-lg text-[12px] text-[#1D1D1F] placeholder-[#6E6E73] focus:outline-none focus:border-[#1D1D1F]"
          />
        </div>
        <div className="flex items-center gap-1.5 text-[12px]">
          {(['TODOS', 'CLIENTE', 'PROVEEDOR'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTipoFiltro(t)}
              className={`px-3 py-1.5 rounded-lg border transition-colors cursor-pointer ${
                tipoFiltro === t
                  ? 'bg-[#1D1D1F] text-white border-[#1D1D1F] font-medium'
                  : 'bg-white text-[#1D1D1F] border-black/[0.10] hover:bg-black/[0.04]'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <TablaDensa
        datos={filtradas}
        rowKey={(e) => e.id}
        columnas={[
          {
            key: 'numeroDocumento',
            header: 'RUC / DNI',
            width: '130px',
            render: (e) => <span className="font-mono font-medium">{e.numeroDocumento}</span>,
          },
          {
            key: 'razonSocial',
            header: 'Razón Social / Nombre',
            render: (e) => <span className="font-medium text-[#1D1D1F]">{e.razonSocial}</span>,
          },
          {
            key: 'tipoEntidad',
            header: 'Tipo',
            width: '120px',
            render: (e) => <span className="text-[11px] font-medium text-[#6E6E73]">{e.tipoEntidad}</span>,
          },
          {
            key: 'condicionSunat',
            header: 'SUNAT',
            width: '140px',
            render: (e) => (
              <span className="text-[11px] text-[#6E6E73]">
                {e.estadoSunat} / {e.condicionSunat}
              </span>
            ),
          },
          {
            key: 'direccion',
            header: 'Dirección Fiscal',
            render: (e) => <span className="text-[#6E6E73] truncate block max-w-xs">{e.direccion || '—'}</span>,
          },
        ]}
      />

      <VentanaModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        titulo="Registrar Cliente o Proveedor"
        ancho="md"
      >
        <form onSubmit={handleGuardar} className="space-y-3 text-[12px]">
          <div>
            <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">RUC (11) o DNI (8)</label>
            <div className="flex gap-2">
              <input
                type="text"
                required
                maxLength={11}
                value={ruc}
                onChange={(e) => { secuencia.current++; setFichaRuc(null); setRazonSocial(''); setDireccion(''); setRuc(e.target.value.replace(/\D/g, '')); }}
                placeholder="20601234567"
                className="flex-1 px-3 py-2 border border-black/[0.12] rounded-lg font-mono text-[#1D1D1F] focus:outline-none focus:border-[#1D1D1F]"
              />
              <button
                type="button"
                onClick={handleConsultarSunat}
                disabled={consultandoRuc || ruc.length !== 11}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-black/[0.12] bg-white hover:bg-black/[0.04] text-[#1D1D1F] text-[12px] disabled:opacity-40 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {consultandoRuc ? 'Consultando…' : 'Consultar SUNAT'}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Razón Social / Apellidos y Nombres</label>
            <input
              type="text"
              required
              value={razonSocial}
              onChange={(e) => setRazonSocial(e.target.value)}
              placeholder="EMPRESA EJEMPLO S.A.C."
              className="w-full px-3 py-2 border border-black/[0.12] rounded-lg text-[#1D1D1F] focus:outline-none focus:border-[#1D1D1F]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Tipo de Anexo</label>
            <SelectorEmergente
              value={tipoEntidad}
              onChange={(e) => setTipoEntidad(e.target.value as 'CLIENTE' | 'PROVEEDOR' | 'AMBOS')}
              className="w-full px-3 py-2 border border-black/[0.12] rounded-lg bg-white text-[#1D1D1F]"
            >
              <option value="PROVEEDOR">PROVEEDOR</option>
              <option value="CLIENTE">CLIENTE</option>
              <option value="AMBOS">AMBOS (Cliente y Proveedor)</option>
            </SelectorEmergente>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Dirección Fiscal</label>
            <input
              type="text"
              value={direccion}
              onChange={(e) => setDireccion(e.target.value)}
              placeholder="Av. Principal 123 - Lima"
              className="w-full px-3 py-2 border border-black/[0.12] rounded-lg text-[#1D1D1F] focus:outline-none focus:border-[#1D1D1F]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-black/[0.08]">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-3.5 py-2 rounded-lg border border-black/[0.12] bg-white hover:bg-black/[0.04] text-[#1D1D1F] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={crearAnexoMutation.isPending}
              className="px-4 py-2 rounded-lg bg-[#1D1D1F] hover:bg-[#323236] text-white font-medium disabled:opacity-50 cursor-pointer"
            >
              {crearAnexoMutation.isPending ? 'Guardando…' : 'Guardar Anexo'}
            </button>
          </div>
        </form>
      </VentanaModal>
    </div>
  );
};
