import { SelectorEmergente } from '../ui/SelectorEmergente';
import React, { useState, useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import { Building2, Search, Plus, ShieldCheck, Sparkles, ArrowRight, Upload, Archive, RotateCcw } from 'lucide-react';
import { EmpresaCliente } from '../../types';
import { useEmpresaPeriodo } from '../../context/EmpresaPeriodoContext';
import { useToast } from '../../context/ToastContext';
import { ModalNuevaEmpresaBlanco } from '../modals/ModalNuevaEmpresaBlanco';
import { ModalImportacionCsv } from '../modals/ModalImportacionCsv';
import { ModalBackupEmpresa } from '../modals/ModalBackupEmpresa';
import { ModalRestaurarEmpresa } from '../modals/ModalRestaurarEmpresa';
import { EmptyStateInstructivo } from '../common/EmptyStateInstructivo';
import { ConfiguracionSunatEmpresa } from '../sire/ConfiguracionSunatEmpresa';
import { VentanaModal } from '../ui/VentanaModal';
import {BarraHerramientasLocal} from '../ui/BarraHerramientasLocal';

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
  const { entrarAEmpresa, usuario } = useEmpresaPeriodo();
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
      <BarraHerramientasLocal titulo="Empresas" subtitulo="Seleccione una empresa para trabajar."
        acciones={[{id:'nueva-empresa',label:'Nueva empresa',icono:Plus,primario:true,onClick:onCrearEmpresa ?? (()=>setIsModalBlancoOpen(true))}]}
        accionesSecundarias={[
          {id:'importar-empresas',label:'Importar empresas desde CSV',icono:Upload,onClick:()=>setIsImportModalOpen(true)},
          ...(usuario.rolGlobal==='ADMINISTRADOR'?[{id:'respaldos-empresa',label:'Copias de seguridad',icono:Archive,onClick:()=>setIsBackupModalOpen(true)},
            {id:'restaurar-empresa',label:'Restaurar empresa',icono:RotateCcw,onClick:()=>setIsRestauracionOpen(true)}]:[]),
          ...(onAbrirUsuarios&&(usuario.rolGlobal==='ADMINISTRADOR'||usuario.rolGlobal==='ADMIN_ESTUDIO')?[{id:'usuarios-empresa',label:'Usuarios y 2FA',icono:ShieldCheck,onClick:onAbrirUsuarios}]:[]),
          ...(usuario.rolGlobal==='ADMINISTRADOR'&&!empresas.some(empresa=>empresa.esDemo)?[{id:'empresa-demo',label:cargandoDemo?'Cargando empresa de prueba…':'Crear empresa de demostración',icono:Sparkles,disabled:cargandoDemo,onClick:handleCargarDemo}]:[]),
        ]}/>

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
          <SelectorEmergente
            value={filtroRegimen}
            onChange={(e) => setFiltroRegimen(e.target.value)}
            className="bg-slate-50 border border-black/10 rounded-md px-3 py-2 text-xs text-slate-700 font-semibold cursor-pointer outline-hidden"
          >
            <option value="TODOS">Todos los regímenes</option>
            <option value="MYPE_TRIBUTARIO">Régimen MYPE Tributario</option>
            <option value="REGIMEN_GENERAL">Régimen General</option>
            <option value="REGIMEN_ESPECIAL">Régimen Especial (RER)</option>
          </SelectorEmergente>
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
