import React, { useState } from 'react';
import { Search } from 'lucide-react';
import { CATALOGO_ENTIDADES_DEMO } from '../../data/maestros';
import { EntidadCatalogo } from '../../types';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';
import { TablaDensa } from '../ui/TablaDensa';
import { VentanaModal } from '../ui/VentanaModal';
import { useToast } from '../../context/ToastContext';

export const ClientesProveedoresView: React.FC = () => {
  const { success, error } = useToast();
  const [entidades, setEntidades] = useState<EntidadCatalogo[]>(CATALOGO_ENTIDADES_DEMO);
  const [busqueda, setBusqueda] = useState('');
  const [tipoFiltro, setTipoFiltro] = useState<'TODOS' | 'CLIENTE' | 'PROVEEDOR'>('TODOS');
  const [modalOpen, setModalOpen] = useState(false);

  const [ruc, setRuc] = useState('');
  const [razonSocial, setRazonSocial] = useState('');
  const [tipoEntidad, setTipoEntidad] = useState<'CLIENTE' | 'PROVEEDOR'>('PROVEEDOR');
  const [direccion, setDireccion] = useState('');

  const filtradas = entidades.filter((e) => {
    const matchTipo = tipoFiltro === 'TODOS' || e.tipoEntidad === tipoFiltro;
    const matchTexto =
      e.numeroDocumento.includes(busqueda.trim()) ||
      e.razonSocial.toLowerCase().includes(busqueda.trim().toLowerCase());
    return matchTipo && matchTexto;
  });

  const handleGuardar = (ev: React.FormEvent) => {
    ev.preventDefault();
    if (ruc.trim().length !== 11 && ruc.trim().length !== 8) {
      error('El RUC debe tener 11 dígitos o el DNI 8 dígitos.', 'Validación SUNAT');
      return;
    }
    const nueva: EntidadCatalogo = {
      id: `ent-${Date.now()}`,
      tipoDocumento: ruc.trim().length === 11 ? '6' : '1',
      numeroDocumento: ruc.trim(),
      razonSocial: razonSocial.trim().toUpperCase(),
      tipoEntidad,
      condicionSunat: 'HABIDO',
      estadoSunat: 'ACTIVO',
      direccion: direccion.trim() || 'LIMA - PERÚ'
    };
    setEntidades([nueva, ...entidades]);
    setModalOpen(false);
    setRuc('');
    setRazonSocial('');
    setDireccion('');
    success(`Anexo ${nueva.numeroDocumento} - ${nueva.razonSocial} registrado.`, 'Padrón de Anexos');
  };

  return (
    <div className="space-y-2 bg-[#FFFFFF] text-[#111827] text-[11px]">
      <BarraHerramientasLocal
        tituloModulo="Padrón Maestro de Clientes y Proveedores (Anexos)"
        subtitulo={`${filtradas.length} terceros con condición SUNAT verificada`}
        onNuevo={() => setModalOpen(true)}
        labelNuevo="Nuevo Anexo (RUC/DNI)"
      />

      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#FFFFFF] border border-[#111827] rounded-none px-3 py-1.5">
        <div className="relative w-full max-w-md">
          <Search className="w-3.5 h-3.5 text-[#4B5563] absolute left-2.5 top-2" strokeWidth={1.5} />
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por RUC, DNI o Razón Social..."
            className="w-full pl-8 pr-2 py-1 bg-[#FFFFFF] border border-[#111827] rounded-none text-[11px] text-[#111827] placeholder-[#6B7280] focus:outline-none"
          />
        </div>
        <div className="flex items-center gap-1 text-[11px]">
          {(['TODOS', 'CLIENTE', 'PROVEEDOR'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTipoFiltro(t)}
              className={`px-2.5 py-0.5 border rounded-none cursor-pointer ${
                tipoFiltro === t
                  ? 'bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border-[#111827] font-semibold'
                  : 'bg-[#FFFFFF] text-[#111827] border-[#111827] hover:bg-[#F3F4F6]'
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
            key: 'tipoDocumento',
            header: 'Cat. 06',
            width: '70px',
            align: 'center',
            render: (e) => <span className="font-mono">{e.tipoDocumento === '6' ? '6-RUC' : '1-DNI'}</span>
          },
          {
            key: 'numeroDocumento',
            header: 'N° Documento',
            width: '120px',
            render: (e) => <span className="font-mono font-bold text-[#111827] tabular-nums">{e.numeroDocumento}</span>
          },
          { key: 'razonSocial', header: 'Razón Social / Apellidos y Nombres' },
          {
            key: 'tipoEntidad',
            header: 'Relación Comercial',
            width: '130px',
            align: 'center',
            render: (e) => (
              <span className="px-1.5 py-0.5 text-[10px] font-bold border bg-[#FFFFFF] border-[#111827] text-[#111827] rounded-none">
                {e.tipoEntidad}
              </span>
            )
          },
          { key: 'direccion', header: 'Domicilio Fiscal' },
          {
            key: 'condicionSunat',
            header: 'Condición SUNAT',
            width: '120px',
            align: 'center',
            render: (e) => (
              <span className="px-1.5 py-0.5 text-[10px] font-bold bg-[#FFFFFF] text-[#111827] border border-[#111827] rounded-none">
                {e.estadoSunat} · {e.condicionSunat}
              </span>
            )
          }
        ]}
      />

      <VentanaModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        titulo="Alta de Cliente / Proveedor en Padrón de Anexos"
        ancho="md"
      >
        <form onSubmit={handleGuardar} className="space-y-3 text-[11px]">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-[#111827] mb-0.5">RUC (11 dígitos) o DNI (8 dígitos)</label>
              <input
                type="text"
                required
                maxLength={11}
                value={ruc}
                onChange={(e) => setRuc(e.target.value)}
                placeholder="20601234567"
                className="w-full px-2 py-1 bg-[#FFFFFF] border border-[#111827] rounded-none font-mono text-[11px] text-[#111827] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#111827] mb-0.5">Tipo de Tercero</label>
              <select
                value={tipoEntidad}
                onChange={(e) => setTipoEntidad(e.target.value as any)}
                className="w-full px-2 py-1 bg-[#FFFFFF] border border-[#111827] rounded-none text-[11px] text-[#111827] focus:outline-none"
              >
                <option value="PROVEEDOR">PROVEEDOR</option>
                <option value="CLIENTE">CLIENTE</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#111827] mb-0.5">Razón Social o Nombre Completo</label>
            <input
              type="text"
              required
              value={razonSocial}
              onChange={(e) => setRazonSocial(e.target.value)}
              placeholder="CORPORACIÓN PERUANA DE SUMINISTROS S.A.C."
              className="w-full px-2 py-1 bg-[#FFFFFF] border border-[#111827] rounded-none text-[11px] text-[#111827] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#111827] mb-0.5">Domicilio Fiscal</label>
            <input
              type="text"
              value={direccion}
              onChange={(e) => setDireccion(e.target.value)}
              placeholder="Av. República de Panamá 3420, San Isidro"
              className="w-full px-2 py-1 bg-[#FFFFFF] border border-[#111827] rounded-none text-[11px] text-[#111827] focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#111827]">
            <button type="button" onClick={() => setModalOpen(false)} className="px-3 py-1 bg-[#FFFFFF] hover:bg-[#F3F4F6] text-[#111827] border border-[#111827] rounded-none text-[11px] cursor-pointer">
              Cancelar
            </button>
            <button type="submit" className="px-3 py-1 bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border border-[#111827] rounded-none text-[11px] font-semibold cursor-pointer">
              Guardar Anexo
            </button>
          </div>
        </form>
      </VentanaModal>
    </div>
  );
};
