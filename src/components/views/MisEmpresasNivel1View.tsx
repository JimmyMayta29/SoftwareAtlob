import React, { useState, useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import { Building2, Search, Plus, ShieldCheck, Sparkles, ArrowRight, Upload, Archive, RotateCcw } from 'lucide-react';
import { EmpresaCliente } from '../../types';
import { useEmpresaPeriodo } from '../../context/EmpresaPeriodoContext';
import { useToast } from '../../context/ToastContext';
import atlobIsotipo from '../../assets/brand/atlob_isotipo.webp';
import { ModalNuevaEmpresaBlanco } from '../modals/ModalNuevaEmpresaBlanco';
import { ModalImportacionCsv } from '../modals/ModalImportacionCsv';
import { ModalBackupEmpresa } from '../modals/ModalBackupEmpresa';
import { ModalRestaurarEmpresa } from '../modals/ModalRestaurarEmpresa';
import { EmptyStateInstructivo } from '../common/EmptyStateInstructivo';
import { ConfiguracionSunatEmpresa } from '../sire/ConfiguracionSunatEmpresa';
import { VentanaModal } from '../ui/VentanaModal';

interface MisEmpresasNivel1ViewProps {
  empresas: EmpresaCliente[];
  onRecargarEmpresas: () => Promise<EmpresaCliente[]>;
  onCrearEmpresa?: () => void;
  onAbrirUsuarios?: () => void;
}

export const MisEmpresasNivel1View: React.FC<MisEmpresasNivel1ViewProps> = ({
  empresas,
  onRecargarEmpresas,
  onCrearEmpresa,
  onAbrirUsuarios
}) => {
  const { entrarAEmpresa, usuario, setIsSearchModalOpen } = useEmpresaPeriodo();
  const { success, error: toastError } = useToast();
  const queryClient = useQueryClient();

  const [searchTerm, setSearchTerm] = useState('');
  const [filtroRegimen, setFiltroRegimen] = useState<string>('TODOS');
  const [isModalBlancoOpen, setIsModalBlancoOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isBackupModalOpen, setIsBackupModalOpen] = useState(false);
  const [isRestauracionOpen, setIsRestauracionOpen] = useState(false);
  const [cargandoDemo, setCargandoDemo] = useState(false);
  const [empresaConfiguracion, setEmpresaConfiguracion] = useState<EmpresaCliente | null>(null);

  const handleCargarDemo = async () => {
    if (cargandoDemo) return;
    setCargandoDemo(true);
    try {
      const data: any = await apiClient.post('/empresas/demo/restablecer');
      if (!data.success) {
        throw new Error(data.error || 'No se pudo cargar la Empresa Demo.');
      }
      success('Empresa Demo S.A.C. disponible.');
      window.location.reload();
    } catch (err: any) {
      toastError(err.message || 'No se pudo cargar la Empresa Demo.');
    } finally {
      setCargandoDemo(false);
    }
  };

  const filteredEmpresas = useMemo(() => {
    return empresas.filter(e => {
      const q = searchTerm.toLowerCase();
      const matchesSearch = 
        e.razonSocial.toLowerCase().includes(q) ||
        e.ruc.includes(q) ||
        e.contactoNombre?.toLowerCase().includes(q);

      if (!matchesSearch) return false;
      if (filtroRegimen !== 'TODOS' && e.regimenTributario !== filtroRegimen) return false;
      return true;
    });
  }, [empresas, searchTerm, filtroRegimen]);

  return (
    <div className="flex-1 overflow-y-auto bg-[#F7F7F8] p-4 space-y-4">
      {/* Header Banner - Nivel 1 Estudio */}
      <div className="bg-white border border-black/10 rounded-lg p-4 text-[#1D1D1F] relative">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-black/[0.03] border border-black/10 text-[#6E6E73] text-xs font-semibold">
              <img
                src={atlobIsotipo}
                alt="ATLOB ERP"
                className="w-3.5 h-3.5 object-contain"
                width={14}
                height={14}
              />
              Estudio contable
            </div>
            <h1 className="text-xl font-semibold tracking-tight">
              Empresas
            </h1>
            <p className="text-[12px] text-[#6E6E73] max-w-2xl leading-relaxed">
              Seleccione una empresa para trabajar.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              onClick={() => setIsSearchModalOpen(true)}
              title="Buscar empresa (Ctrl+K)"
              className="px-3.5 py-2 rounded-md bg-white hover:bg-black/[0.04] text-[#1D1D1F] font-semibold text-xs border border-black/10 flex items-center gap-1.5 transition cursor-pointer"
            >
              <Search className="w-3.5 h-3.5 text-[#6E6E73]" strokeWidth={1.6} />
              <span>Buscar</span>
            </button>

            <button
              onClick={() => setIsImportModalOpen(true)}
              className="px-3.5 py-2 rounded-md bg-white hover:bg-black/[0.04] text-[#1D1D1F] font-semibold text-xs border border-black/10 flex items-center gap-1.5 transition cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-[#6E6E73]" />
              <span>Importar CSV</span>
            </button>

            <button
              onClick={() => setIsBackupModalOpen(true)}
              className="px-3.5 py-2 rounded-md bg-white hover:bg-black/[0.04] text-[#1D1D1F] font-semibold text-xs border border-black/10 flex items-center gap-1.5 transition cursor-pointer"
            >
              <Archive className="w-3.5 h-3.5 text-[#6E6E73]" />
              <span>Copias de seguridad</span>
            </button>

            {usuario.rolGlobal === 'ADMINISTRADOR' && (
              <button
                onClick={() => setIsRestauracionOpen(true)}
                className="px-3.5 py-2 rounded-md bg-white hover:bg-black/[0.04] text-[#1D1D1F] font-semibold text-xs border border-black/10 flex items-center gap-1.5 transition cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#6E6E73]" />
                <span>Restaurar empresa</span>
              </button>
            )}

            {onAbrirUsuarios && (usuario.rolGlobal === 'ADMINISTRADOR' || usuario.rolGlobal === 'ADMIN_ESTUDIO') && (
              <button
                id="btn-nivel1-usuarios-2fa"
                onClick={onAbrirUsuarios}
                className="px-3.5 py-2 rounded-md bg-white hover:bg-black/[0.04] text-[#1D1D1F] font-semibold text-xs border border-black/10 flex items-center gap-1.5 transition cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#6E6E73]" />
                <span>Usuarios y 2FA</span>
              </button>
            )}

            {usuario.rolGlobal === 'ADMINISTRADOR' && !empresas.some(empresa => empresa.esDemo) && <button
              onClick={handleCargarDemo}
              disabled={cargandoDemo}
              className="px-3.5 py-2 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer shadow-sm"
              title="Cargar una empresa con operaciones de demostración"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{cargandoDemo ? 'Cargando…' : 'Empresa Demo'}</span>
            </button>}

            <button
              onClick={onCrearEmpresa ?? (() => setIsModalBlancoOpen(true))}
              className="px-4 py-2 rounded-md bg-[#1D1D1F] hover:bg-[#323236] text-white font-semibold text-xs  flex items-center gap-1.5 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Nueva Empresa</span>
            </button>
          </div>
        </div>
      </div>

      <p className="text-[12px] text-[#6E6E73]">{filteredEmpresas.length} de {empresas.length} empresas</p>
      {/* Search and Filters Header */}
      <div className="bg-white border border-black/10 rounded-lg p-4 shadow-xs flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="relative w-full md:w-96">
          <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar por RUC, razón social o contacto..."
            className="w-full bg-slate-50 border border-black/10 focus:border-[#1D1D1F] focus:bg-white rounded-md pl-9 pr-3 py-2 text-xs text-slate-800 placeholder-slate-400 outline-hidden transition font-medium"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto text-xs">
          <select
            value={filtroRegimen}
            onChange={(e) => setFiltroRegimen(e.target.value)}
            className="bg-slate-50 border border-black/10 rounded-md px-3 py-2 text-xs text-slate-700 font-semibold cursor-pointer outline-hidden"
          >
            <option value="TODOS">Todos los regímenes</option>
            <option value="MYPE_TRIBUTARIO">Régimen MYPE Tributario</option>
            <option value="REGIMEN_GENERAL">Régimen General</option>
            <option value="REGIMEN_ESPECIAL">Régimen Especial (RER)</option>
          </select>
        </div>
      </div>

      {/* Grid of Company Cards or Empty State */}
      {filteredEmpresas.length === 0 ? (
        <EmptyStateInstructivo
          moduloNombre="Cartera de Empresas"
          titulo="No se encontraron empresas registradas"
          descripcion="Registre una empresa o importe el listado."
          checklist={[
            { titulo: 'Identificación de RUC y Razón Social', cumplido: false, descripcion: 'Validación automática bajo algoritmo Módulo 11 de SUNAT' },
            { titulo: 'Asignación de Régimen Tributario', cumplido: false, descripcion: 'MYPE Tributario, Régimen General, Régimen Especial o NRUS' },
            { titulo: 'Inicialización de Catálogos PCGE', cumplido: true, descripcion: 'Plan Contable General Empresarial 2019/2020 y subdiarios estándar predefinidos' }
          ]}
          onRegistrarNuevo={onCrearEmpresa ?? (() => setIsModalBlancoOpen(true))}
          textoRegistrar="Registrar Empresa en Blanco"
          onCargarPlantilla={usuario.rolGlobal === 'ADMINISTRADOR' && !empresas.some(empresa => empresa.esDemo) && !cargandoDemo ? handleCargarDemo : undefined}
          textoPlantilla="Cargar Empresa Demo S.A.C."
          onImportarCsv={() => setIsImportModalOpen(true)}
          textoImportar="Importar desde CSV / hoja de cálculo"
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredEmpresas.map((empresa) => {
            const esDemo = empresa.esDemo === true;

            return (
              <div
                key={empresa.id}
                className="bg-white border border-black/10 hover:border-black/20 rounded-lg p-5 shadow-xs hover:shadow-sm transition-all duration-200 flex flex-col justify-between group"
              >
                <div className="space-y-4">
                  {/* Header: Avatar, Name, RUC & Regime */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-lg bg-[#F5F5F7] text-[#1D1D1F] font-semibold text-sm flex items-center justify-center shadow-sm shrink-0">
                        <Building2 className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h3 className="font-semibold text-slate-900 text-sm leading-snug group-hover:text-[#1D1D1F] transition">
                            {empresa.razonSocial}
                          </h3>
                          {esDemo && (
                            <span className="px-2 py-0.5 bg-amber-100 text-amber-900 border border-amber-300 rounded-md text-[9px] font-black uppercase tracking-wider shrink-0">
                              DEMO EDUCATIVA
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-0.5">
                          <span className="font-mono font-bold text-slate-700">RUC {empresa.ruc}</span>
                          <span>•</span>
                          <span className="text-[10px] bg-slate-100 px-1.5 py-0.5 rounded font-semibold text-slate-600">
                            {empresa.regimenTributario.replace('_', ' ')}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                </div>

                {/* Action Button: Entrar a la empresa */}
                <div className="pt-4 mt-4 border-t border-black/[0.08] flex items-center justify-between gap-3">
                  <div className="text-[11px] text-slate-500 truncate">
                    {empresa.contactoNombre || 'Sin contacto'}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {!esDemo && usuario?.rolGlobal === 'ADMINISTRADOR' && <button
                      type="button"
                      onClick={() => setEmpresaConfiguracion(empresa)}
                      className="px-2.5 py-2 rounded-md border border-black/10 text-xs font-semibold hover:bg-slate-50"
                    >Configurar SUNAT</button>}
                    <button
                      onClick={() => entrarAEmpresa(empresa)}
                      className="px-4 py-2 rounded-md bg-slate-900 group-hover:bg-[#323236] text-white font-semibold text-xs flex items-center gap-1.5 transition-colors shadow-sm cursor-pointer"
                    >
                      <span>Ingresar</span>
                      <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal: Registrar Empresa en Blanco (Asistente Completo) */}
      <VentanaModal isOpen={Boolean(empresaConfiguracion)} onClose={() => setEmpresaConfiguracion(null)} titulo="Configuración SUNAT de la empresa">
        {empresaConfiguracion && <ConfiguracionSunatEmpresa key={empresaConfiguracion.id} empresa={empresaConfiguracion} />}
      </VentanaModal>
      <ModalNuevaEmpresaBlanco
        isOpen={isModalBlancoOpen}
        onClose={() => setIsModalBlancoOpen(false)}
        onEmpresaCreada={() => {
          void queryClient.invalidateQueries({ queryKey: ['empresas'] });
        }}
      />

      {/* Modal: Importación CSV / hoja de cálculo */}
      <ModalImportacionCsv
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onImportExitoso={() => {
          window.location.reload();
        }}
      />

      {/* Modal: Copias de seguridad por empresa */}
      <ModalBackupEmpresa
        isOpen={isBackupModalOpen}
        onClose={() => setIsBackupModalOpen(false)}
      />
      {isRestauracionOpen && <ModalRestaurarEmpresa onClose={() => setIsRestauracionOpen(false)} onRestaurada={() => {
        setIsRestauracionOpen(false);
        void queryClient.invalidateQueries({ queryKey: ['empresas'] });
        void onRecargarEmpresas().then(
          () => success('Empresa restaurada.'),
          () => toastError('Empresa restaurada. Recargue la aplicación para actualizar la lista.')
        );
      }} />}
    </div>
  );
};
