import React, { useState } from 'react';
import { 
  LayoutDashboard, 
  Receipt, 
  TrendingUp, 
  Users, 
  Landmark, 
  CreditCard, 
  FileText, 
  BookOpen, 
  FileSpreadsheet, 
  Calculator, 
  ArrowRightLeft, 
  Sparkles, 
  RefreshCw, 
  Boxes, 
  BarChart3, 
  SlidersHorizontal, 
  Settings, 
  FolderTree, 
  ShieldCheck, 
  Cpu, 
  Lock, 
  ChevronDown, 
  ChevronRight,
  UserCheck,
  Network
} from 'lucide-react';
import { useEmpresaPeriodo, RolEmpresa } from '../../context/EmpresaPeriodoContext';
import { Comprobante, AsientoContable, MovimientoCajaBanco, ReciboHonorario } from '../../types';

export type TabIdNivel2 = 
  | 'dashboard'
  | 'rce_compras'
  | 'rvie_ventas'
  | 'honorarios'
  | 'planilla'
  | 'caja_bancos'
  | 'cartera_saldos'
  | 'vouchers'
  | 'diario'
  | 'mayor'
  | 'balance_comprobacion'
  | 'destinos_dc'
  | 'sire_conciliacion'
  | 'sire_sync'
  | 'ple'
  | 'pdt621'
  | 'reportes'
  | 'cierre'
  | 'mapa_sistema'
  | 'config_empresa'
  | 'maestros'
  | 'reglas'
  | 'conexion_sol'
  | 'usuarios_permisos';

interface EmpresaSidebarNivel2Props {
  activeTab: TabIdNivel2;
  onSelectTab: (tab: TabIdNivel2) => void;
  compras: Comprobante[];
  ventas: Comprobante[];
  asientos: AsientoContable[];
  movimientosBancarios: MovimientoCajaBanco[];
  honorarios: ReciboHonorario[];
  onOpenConfigModal: () => void;
}

export const EmpresaSidebarNivel2: React.FC<EmpresaSidebarNivel2Props> = ({
  activeTab,
  onSelectTab,
  compras,
  ventas,
  asientos,
  movimientosBancarios,
  honorarios,
  onOpenConfigModal
}) => {
  const { rolEnEmpresa, verificarPermiso, isPeriodoCerrado } = useEmpresaPeriodo();

  // Estados de grupos expandidos
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    operaciones: true,
    contabilidad: true,
    sunat: true,
    configuracion: false
  });

  const toggleGroup = (key: string) => {
    setOpenGroups(prev => ({ ...prev, [key]: !prev[key] }));
  };

  // CONTADORES DEL MENÚ: Muestran PENDIENTES, no totales (Requisito 3)
  const pendientesCompras = compras.filter(c => !c.asientoGenerado).length;
  const pendientesVentas = ventas.filter(v => !v.asientoGenerado).length;
  const pendientesHonorarios = honorarios.filter(h => !h.asientoGenerado).length;
  const pendientesBancos = movimientosBancarios.filter(m => !m.referenciaComprobante).length;
  const pendientesCxP = compras.filter(c => !c.asientoGenerado).length;
  const pendientesVouchers = asientos.filter(a => !a.cuadrado).length;
  const pendientesSire = compras.filter(c => c.estadoComparacionSire !== 'COINCIDE').length;

  const navItemClass = (isActive: boolean) =>
    `w-full flex items-center justify-between px-3 py-2 rounded-md text-xs transition-colors cursor-pointer ${
      isActive
        ? 'text-[#1D1D1F] font-medium bg-black/[0.04]'
        : 'text-[#6E6E73] font-normal hover:text-[#1D1D1F] hover:bg-black/[0.025]'
    }`;

  return (
    <aside className="w-64 bg-white border-r border-black/[0.08] flex flex-col justify-between shrink-0 select-none z-30">
      <div className="p-3 space-y-1.5 overflow-y-auto">
        {/* Banner de Período Cerrado en el Sidebar si aplica */}
        {isPeriodoCerrado && (
          <div className="px-3 py-2 bg-amber-500/[0.09] rounded-md mb-2 text-amber-900 text-[11px] font-medium flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 text-amber-700 shrink-0" />
            <span>Período Cerrado (Lectura)</span>
          </div>
        )}

        {/* 1. INICIO */}
        <button
          onClick={() => onSelectTab('dashboard')}
          className={navItemClass(activeTab === 'dashboard')}
        >
          <div className="flex items-center gap-2.5">
            <LayoutDashboard className="w-4 h-4 opacity-75" />
            <span>Inicio (Tablero)</span>
          </div>
        </button>

        {/* 2. OPERACIONES */}
        <div className="pt-2">
          <button
            onClick={() => toggleGroup('operaciones')}
            className="w-full flex items-center justify-between px-3 py-1.5 text-[10px] font-medium uppercase tracking-wider text-[#86868B] hover:text-[#1D1D1F] cursor-pointer"
          >
            <span>Operaciones</span>
            {openGroups.operaciones ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
          </button>

          {openGroups.operaciones && (
            <div className="space-y-0.5 mt-1">
              <button
                onClick={() => onSelectTab('rce_compras')}
                className={navItemClass(activeTab === 'rce_compras')}
              >
                <div className="flex items-center gap-2">
                  <Receipt className="w-4 h-4 opacity-70" />
                  <span>Compras (RCE)</span>
                </div>
                {pendientesCompras > 0 && (
                  <span className="px-1.5 py-0.5 bg-amber-500/[0.1] text-amber-900 text-[10px] font-medium rounded" title="Pendientes de contabilizar">
                    {pendientesCompras} pend
                  </span>
                )}
              </button>

              <button
                onClick={() => onSelectTab('rvie_ventas')}
                className={navItemClass(activeTab === 'rvie_ventas')}
              >
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 opacity-70" />
                  <span>Ventas (RVIE)</span>
                </div>
                {pendientesVentas > 0 && (
                  <span className="px-1.5 py-0.5 bg-amber-500/[0.1] text-amber-900 text-[10px] font-medium rounded" title="Pendientes de contabilizar">
                    {pendientesVentas} pend
                  </span>
                )}
              </button>

              <button
                onClick={() => onSelectTab('honorarios')}
                className={navItemClass(activeTab === 'honorarios')}
              >
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 opacity-70" />
                  <span>Honorarios (4ta)</span>
                </div>
                {pendientesHonorarios > 0 && (
                  <span className="px-1.5 py-0.5 bg-amber-500/[0.1] text-amber-900 text-[10px] font-medium rounded" title="Pendientes de provisión">
                    {pendientesHonorarios} pend
                  </span>
                )}
              </button>

              <button
                onClick={() => onSelectTab('planilla')}
                className={navItemClass(activeTab === 'planilla')}
              >
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 opacity-70" />
                  <span>Planilla (PLAME)</span>
                </div>
              </button>

              <button
                onClick={() => onSelectTab('caja_bancos')}
                className={navItemClass(activeTab === 'caja_bancos')}
              >
                <div className="flex items-center gap-2">
                  <Landmark className="w-4 h-4 opacity-70" />
                  <span>Caja y Bancos</span>
                </div>
                {pendientesBancos > 0 && (
                  <span className="px-1.5 py-0.5 bg-amber-500/[0.1] text-amber-900 text-[10px] font-medium rounded" title="Movimientos pendientes de conciliar">
                    {pendientesBancos} pend
                  </span>
                )}
              </button>

              <button
                onClick={() => onSelectTab('cartera_saldos')}
                className={navItemClass(activeTab === 'cartera_saldos')}
              >
                <div className="flex items-center gap-2">
                  <CreditCard className="w-4 h-4 opacity-70" />
                  <span>CxC y CxP (Saldos)</span>
                </div>
                {pendientesCxP > 0 && (
                  <span className="px-1.5 py-0.5 bg-black/[0.05] text-[#6E6E73] text-[10px] font-medium rounded">
                    {pendientesCxP}
                  </span>
                )}
              </button>
            </div>
          )}
        </div>

        {/* 3. CONTABILIDAD */}
        <div className="pt-2">
          <button
            onClick={() => toggleGroup('contabilidad')}
            className="w-full flex items-center justify-between px-3 py-1.5 text-[10px] font-medium uppercase tracking-wider text-[#86868B] hover:text-[#1D1D1F] cursor-pointer"
          >
            <span>Contabilidad</span>
            {openGroups.contabilidad ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
          </button>

          {openGroups.contabilidad && (
            <div className="space-y-0.5 mt-1">
              <button
                onClick={() => onSelectTab('vouchers')}
                className={navItemClass(activeTab === 'vouchers')}
              >
                <div className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4 opacity-70" />
                  <span>Vouchers</span>
                </div>
                {pendientesVouchers > 0 && (
                  <span className="px-1.5 py-0.5 bg-amber-500/[0.1] text-amber-900 text-[10px] font-medium rounded">
                    {pendientesVouchers} borrador
                  </span>
                )}
              </button>

              <button
                onClick={() => onSelectTab('diario')}
                className={navItemClass(activeTab === 'diario')}
              >
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 opacity-70" />
                  <span>Libro Diario</span>
                </div>
              </button>

              <button
                onClick={() => onSelectTab('mayor')}
                className={navItemClass(activeTab === 'mayor')}
              >
                <div className="flex items-center gap-2">
                  <Calculator className="w-4 h-4 opacity-70" />
                  <span>Libro Mayor</span>
                </div>
              </button>

              <button
                onClick={() => onSelectTab('balance_comprobacion')}
                className={navItemClass(activeTab === 'balance_comprobacion')}
              >
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 opacity-70" />
                  <span>Balance Comprobación</span>
                </div>
              </button>

              <button
                onClick={() => onSelectTab('destinos_dc')}
                className={navItemClass(activeTab === 'destinos_dc')}
              >
                <div className="flex items-center gap-2">
                  <ArrowRightLeft className="w-4 h-4 opacity-70" />
                  <span>Destinos & Dif. Cambio</span>
                </div>
              </button>
            </div>
          )}
        </div>

        {/* 4. SUNAT */}
        <div className="pt-2">
          <button
            onClick={() => toggleGroup('sunat')}
            className="w-full flex items-center justify-between px-3 py-1.5 text-[10px] font-medium uppercase tracking-wider text-[#86868B] hover:text-[#1D1D1F] cursor-pointer"
          >
            <span>SUNAT & Tributos</span>
            {openGroups.sunat ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
          </button>

          {openGroups.sunat && (
            <div className="space-y-0.5 mt-1">
              <button
                onClick={() => onSelectTab('sire_conciliacion')}
                className={navItemClass(activeTab === 'sire_conciliacion')}
              >
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 opacity-70" />
                  <span>Conciliador SIRE</span>
                </div>
                {pendientesSire > 0 && (
                  <span className="px-1.5 py-0.5 bg-black/[0.05] text-[#6E6E73] text-[10px] font-medium rounded">
                    {pendientesSire}
                  </span>
                )}
              </button>

              <button
                onClick={() => onSelectTab('sire_sync')}
                className={navItemClass(activeTab === 'sire_sync')}
              >
                <div className="flex items-center gap-2">
                  <RefreshCw className="w-4 h-4 opacity-70" />
                  <span>Descargas XML / CDR</span>
                </div>
              </button>

              <button
                onClick={() => onSelectTab('ple')}
                className={navItemClass(activeTab === 'ple')}
              >
                <div className="flex items-center gap-2">
                  <Boxes className="w-4 h-4 opacity-70" />
                  <span>Libros PLE (TXT)</span>
                </div>
              </button>

              <button
                onClick={() => onSelectTab('pdt621')}
                className={navItemClass(activeTab === 'pdt621')}
              >
                <div className="flex items-center gap-2">
                  <Calculator className="w-4 h-4 opacity-70" />
                  <span>Liquidación PDT 621</span>
                </div>
                <span className="px-1.5 py-0.5 bg-emerald-500/[0.1] text-emerald-800 text-[10px] font-medium rounded">
                  Pendiente
                </span>
              </button>
            </div>
          )}
        </div>

        {/* 5. REPORTES */}
        <div className="pt-2">
          <button
            onClick={() => onSelectTab('reportes')}
            className={navItemClass(activeTab === 'reportes')}
          >
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 opacity-70" />
              <span>Reportes & EEFF</span>
            </div>
          </button>
        </div>

        {/* 6. CIERRE & AUDITORÍA */}
        <div className="pt-1 space-y-0.5">
          <button
            onClick={() => onSelectTab('cierre')}
            className={navItemClass(activeTab === 'cierre')}
          >
            <div className="flex items-center gap-2">
              <Cpu className="w-4 h-4 opacity-70" />
              <span>Cierre & Balances</span>
            </div>
          </button>

          <button
            onClick={() => onSelectTab('mapa_sistema')}
            className={navItemClass(activeTab === 'mapa_sistema')}
          >
            <div className="flex items-center gap-2">
              <Network className="w-4 h-4 opacity-70" />
              <span>Mapa & Auditoría</span>
            </div>
            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-black/[0.05] text-[#6E6E73]">
              Audit
            </span>
          </button>
        </div>

        {/* 7. CONFIGURACIÓN (Con restricción RBAC: solo visible si tiene permiso) */}
        {verificarPermiso(['ADMINISTRADOR', 'CONTADOR']) && (
          <div className="pt-2">
            <button
              onClick={() => toggleGroup('configuracion')}
              className="w-full flex items-center justify-between px-3 py-1.5 text-[10px] font-medium uppercase tracking-wider text-[#86868B] hover:text-[#1D1D1F] cursor-pointer"
            >
              <span>Configuración</span>
              {openGroups.configuracion ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
            </button>

            {openGroups.configuracion && (
              <div className="space-y-0.5 mt-1">
                <button
                  onClick={onOpenConfigModal}
                  className={navItemClass(false)}
                >
                  <div className="flex items-center gap-2">
                    <Settings className="w-4 h-4 opacity-70" />
                    <span>Datos de Empresa</span>
                  </div>
                </button>

                <button
                  onClick={() => onSelectTab('maestros')}
                  className={navItemClass(activeTab === 'maestros')}
                >
                  <div className="flex items-center gap-2">
                    <FolderTree className="w-4 h-4 opacity-70" />
                    <span>Plan Contable PCGE</span>
                  </div>
                </button>

                <button
                  onClick={() => onSelectTab('reglas')}
                  className={navItemClass(activeTab === 'reglas')}
                >
                  <div className="flex items-center gap-2">
                    <SlidersHorizontal className="w-4 h-4 opacity-70" />
                    <span>Reglas & Destinos</span>
                  </div>
                </button>

                {verificarPermiso(['ADMINISTRADOR']) && (
                  <>
                    <button
                      onClick={onOpenConfigModal}
                      className={navItemClass(false)}
                    >
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 opacity-70" />
                        <span>Conexión Clave SOL</span>
                      </div>
                    </button>

                    <button
                      onClick={() => onSelectTab('usuarios_permisos')}
                      className={navItemClass(activeTab === 'usuarios_permisos')}
                    >
                      <div className="flex items-center gap-2">
                        <UserCheck className="w-4 h-4 opacity-70" />
                        <span>Usuarios & Roles</span>
                      </div>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer Role Indicator */}
      <div className="px-3.5 py-2.5 border-t border-black/[0.08] bg-[#FBFBFD] text-[11px] text-[#6E6E73] flex items-center justify-between">
        <div>
          <span className="block text-[10px] text-[#86868B] font-medium uppercase">Rol en Empresa</span>
          <span className="font-medium text-[#1D1D1F]">{rolEnEmpresa}</span>
        </div>
        <span className="px-2 py-0.5 rounded bg-emerald-500/[0.1] text-emerald-800 text-[10px] font-medium">
          Activo
        </span>
      </div>
    </aside>
  );
};
