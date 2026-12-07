import React, { useState } from 'react';
import { 
  Network, 
  Database, 
  ShieldCheck, 
  FileCheck2, 
  Cpu, 
  Server, 
  Code2, 
  Download, 
  Printer, 
  RefreshCw, 
  AlertTriangle, 
  CheckCircle2, 
  XCircle, 
  Building2, 
  Lock, 
  ChevronRight, 
  ChevronDown, 
  FileText, 
  ExternalLink, 
  Layers, 
  Search,
  BookOpen,
  Boxes,
  HelpCircle,
  Copy,
  Check
} from 'lucide-react';
import { useSistemaMapa, useSistemaDiagnostico } from '../../hooks/useSistemaAudit';
import { useAuditoriaList } from '../../hooks/useAsientos';
import type { FiltroOrigenAuditoria, RegistroAuditoriaDto } from '../../api/asientosApi';
import { EmpresaCliente } from '../../types';
import { useToast } from '../../context/ToastContext';

interface MapaAuditoriaSistemaViewProps {
  empresa: EmpresaCliente;
}

type TabAudit = 'arquitectura' | 'base_datos' | 'normativa_sunat' | 'diagnostico' | 'seguridad_rbac' | 'eventos_sha256' | 'dossier_export';

export const MapaAuditoriaSistemaView: React.FC<MapaAuditoriaSistemaViewProps> = ({ empresa }) => {
  const { success, info } = useToast();
  const [activeTab, setActiveTab] = useState<TabAudit>('arquitectura');
  const [tablaSeleccionada, setTablaSeleccionada] = useState<string>('empresas_clientes');
  const [filtroTabla, setFiltroTabla] = useState('');
  const [copied, setCopied] = useState(false);

  // Libro de Auditoría Inmutable SHA-256 (fusionado desde AuditoriaView)
  const [filtroOrigenAudit, setFiltroOrigenAudit] = useState<FiltroOrigenAuditoria>('TODOS');
  const [busquedaAudit, setBusquedaAudit] = useState('');
  const [registroAuditDetalle, setRegistroAuditDetalle] = useState<RegistroAuditoriaDto | null>(null);
  const [hashCopiado, setHashCopiado] = useState<'actual' | 'anterior' | null>(null);

  // Queries
  const { data: mapa, isLoading: isMapaLoading, refetch: refetchMapa } = useSistemaMapa();
  const {
    data: registrosAuditoria = [],
    isLoading: isAuditoriaLoading,
    refetch: refetchAuditoria,
  } = useAuditoriaList(empresa.id, filtroOrigenAudit);
  const { 
    data: diagnostico, 
    isDiagnosticoLoading, 
    ejecutarDiagnostico 
  } = useSistemaDiagnostico(empresa.id);

  const registrosAuditFiltrados = (Array.isArray(registrosAuditoria) ? registrosAuditoria : []).filter((r) => {
    if (!busquedaAudit.trim()) return true;
    const term = busquedaAudit.toLowerCase().trim();
    return (
      (r.tablaAfectada || '').toLowerCase().includes(term) ||
      (r.accion || '').toLowerCase().includes(term) ||
      (r.usuarioEmail || '').toLowerCase().includes(term) ||
      (r.registroId || '').toLowerCase().includes(term) ||
      (r.hashActual || '').toLowerCase().includes(term)
    );
  });

  const handleCopiarHashAudit = async (tipo: 'actual' | 'anterior', valor: string) => {
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(valor);
        setHashCopiado(tipo);
        setTimeout(() => setHashCopiado((prev) => (prev === tipo ? null : prev)), 1800);
      }
    } catch {
      // Clipboard no disponible
    }
  };

  const handleCopiarDossier = () => {
    if (!mapa) return;
    const jsonStr = JSON.stringify({ mapa, diagnostico }, null, 2);
    navigator.clipboard.writeText(jsonStr);
    setCopied(true);
    success('Dossier técnico copiado al portapapeles en formato JSON.', 'Copiado');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDescargarJson = () => {
    if (!mapa) return;
    const dataToExport = {
      empresaAuditada: {
        id: empresa.id,
        ruc: empresa.ruc,
        razonSocial: empresa.razonSocial,
        regimen: empresa.regimenTributario
      },
      mapaSistema: mapa,
      diagnosticoIntegridad: diagnostico,
      fechaExportacion: new Date().toISOString()
    };
    const blob = new Blob([JSON.stringify(dataToExport, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Atlob_Dossier_Auditoria_${empresa.ruc}_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
    success('Dossier de auditoría descargado exitosamente.', 'Exportación Completa');
  };

  const handleImprimir = () => {
    window.print();
  };

  const tablasFiltradas = (mapa?.esquemaBaseDatos || []).filter(t => 
    t.tabla.toLowerCase().includes(filtroTabla.toLowerCase()) ||
    t.descripcion.toLowerCase().includes(filtroTabla.toLowerCase())
  );

  return (
    <div className="space-y-3 max-w-7xl mx-auto pb-8 bg-[#FFFFFF] text-[#1D1D1F] text-[11px]">
      {/* Header & Meta Barra */}
      <div className="bg-[#FFFFFF] border border-black/[0.10] rounded-md p-3 flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-md bg-[#1D1D1F] text-[#FFFFFF] border border-[#1D1D1F]">
              <Network className="w-4 h-4" strokeWidth={1.5} />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-[14px] font-bold text-[#1D1D1F] tracking-tight">
                  Mapa del Sistema & Auditoría Integral
                </h1>
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#FFFFFF] text-[#1D1D1F] border border-black/[0.10]">
                  v1.7.0 Enterprise
                </span>
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#FFFFFF] text-[#1D1D1F] border border-black/[0.10] flex items-center gap-1">
                  {mapa?.sistema.estadoMotorDatos || 'MOTOR ACTIVO'}
                </span>
              </div>
              <p className="text-[11px] text-[#6E6E73] mt-0.5">
                Dossier técnico para auditoría externa: topología de módulos, diccionario de datos, reglas tributarias SUNAT y verificación de integridad criptográfica.
              </p>
            </div>
          </div>
        </div>

        {/* Acciones Globales */}
        <div className="flex items-center flex-wrap gap-1.5 w-full md:w-auto">
          <button
            onClick={() => ejecutarDiagnostico()}
            disabled={isDiagnosticoLoading}
            className="px-2.5 py-1 rounded-md bg-[#FFFFFF] border border-black/[0.10] hover:bg-black/[0.04] text-[#1D1D1F] text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            title="Ejecutar comprobación de integridad en vivo"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#1D1D1F] ${isDiagnosticoLoading ? 'animate-spin' : ''}`} strokeWidth={1.5} />
            <span>Ejecutar Diagnóstico</span>
          </button>

          <button
            onClick={handleDescargarJson}
            className="px-2.5 py-1 rounded-md bg-[#FFFFFF] border border-black/[0.10] hover:bg-black/[0.04] text-[#1D1D1F] text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#1D1D1F]" strokeWidth={1.5} />
            <span>Exportar JSON</span>
          </button>

          <button
            onClick={handleImprimir}
            className="px-2.5 py-1 rounded-md bg-[#1D1D1F] hover:bg-[#323236] text-[#FFFFFF] border border-[#1D1D1F] text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>Imprimir Dossier</span>
          </button>
        </div>
      </div>

      {/* Navegación por Pestañas */}
      <div className="flex items-center gap-1 border-b border-black/[0.08] overflow-x-auto pb-1">
        {[
          { id: 'arquitectura', label: 'Topología & Arquitectura', icon: Layers },
          { id: 'base_datos', label: 'Diccionario de Datos (Schema)', icon: Database },
          { id: 'normativa_sunat', label: 'Normativa & Reglas SUNAT', icon: FileCheck2 },
          { id: 'diagnostico', label: 'Diagnóstico en Vivo', icon: ShieldCheck, badge: diagnostico?.dictamen === 'CONFORME_SIN_OBSERVACIONES' ? '100% OK' : 'Atención' },
          { id: 'seguridad_rbac', label: 'Seguridad & Hash Chain', icon: Lock },
          { id: 'eventos_sha256', label: 'Eventos Inmutables (SHA-256)', icon: ShieldCheck, badge: String(registrosAuditFiltrados.length) },
          { id: 'dossier_export', label: 'Dossier de Auditoría', icon: FileText }
        ].map(tab => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as TabAudit)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                isActive 
                  ? 'bg-[#1D1D1F] hover:bg-[#323236] text-[#FFFFFF] border-[#1D1D1F]' 
                  : 'bg-[#FFFFFF] text-[#1D1D1F] border-black/[0.10] hover:bg-black/[0.04]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>{tab.label}</span>
              {tab.badge && (
                <span className={`text-[10px] px-1.5 py-0.5 rounded-md border font-bold ${
                  isActive ? 'bg-[#FFFFFF] text-[#1D1D1F] border-[#FFFFFF]' : 'bg-[#FFFFFF] text-[#1D1D1F] border-black/[0.10]'
                }`}>
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* PESTAÑA 1: ARQUITECTURA & TOPOLOGÍA */}
      {activeTab === 'arquitectura' && (
        <div className="space-y-3">
          {/* Tarjetas de Capas */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="bg-[#FFFFFF] border border-black/[0.10] rounded-md p-3">
              <div className="flex items-center gap-2 text-[#1D1D1F] font-bold text-[12px] mb-2 border-b border-[#E5E7EB] pb-1.5">
                <Code2 className="w-4 h-4 text-[#1D1D1F]" strokeWidth={1.5} />
                <span>1. Capa Frontend (Cliente SPA)</span>
              </div>
              <ul className="text-[11px] text-[#6E6E73] space-y-1.5">
                <li><strong className="text-[#1D1D1F]">Framework:</strong> React 19.x con Vite Bundler</li>
                <li><strong className="text-[#1D1D1F]">Tipado:</strong> TypeScript 5.x estricto</li>
                <li><strong className="text-[#1D1D1F]">Estilos:</strong> Tailwind CSS v4 con diseño modular</li>
                <li><strong className="text-[#1D1D1F]">Estado de Servidor:</strong> TanStack React Query v5</li>
                <li><strong className="text-[#1D1D1F]">Validaciones UI:</strong> Algoritmo Módulo 11 en tiempo real</li>
              </ul>
            </div>

            <div className="bg-[#FFFFFF] border border-black/[0.10] rounded-md p-3">
              <div className="flex items-center gap-2 text-[#1D1D1F] font-bold text-[12px] mb-2 border-b border-[#E5E7EB] pb-1.5">
                <Server className="w-4 h-4 text-[#1D1D1F]" strokeWidth={1.5} />
                <span>2. Capa Backend & API REST</span>
              </div>
              <ul className="text-[11px] text-[#6E6E73] space-y-1.5">
                <li><strong className="text-[#1D1D1F]">Servidor:</strong> Node.js con Express 4.21</li>
                <li><strong className="text-[#1D1D1F]">Seguridad:</strong> JWT, RBAC por empresa, Helmet, CORS</li>
                <li><strong className="text-[#1D1D1F]">Validación Payload:</strong> Zod en mutaciones</li>
                <li><strong className="text-[#1D1D1F]">Controles Transaccionales:</strong> Reversión atómica</li>
                <li><strong className="text-[#1D1D1F]">Inmutabilidad:</strong> SHA-256 Hash Chaining</li>
              </ul>
            </div>

            <div className="bg-[#FFFFFF] border border-black/[0.10] rounded-md p-3">
              <div className="flex items-center gap-2 text-[#1D1D1F] font-bold text-[12px] mb-2 border-b border-[#E5E7EB] pb-1.5">
                <Database className="w-4 h-4 text-[#1D1D1F]" strokeWidth={1.5} />
                <span>3. Capa de Persistencia & SUNAT</span>
              </div>
              <ul className="text-[11px] text-[#6E6E73] space-y-1.5">
                <li><strong className="text-[#1D1D1F]">Motor Primario:</strong> Cloud SQL (PostgreSQL 15+)</li>
                <li><strong className="text-[#1D1D1F]">ORM / Esquema:</strong> Drizzle ORM</li>
                <li><strong className="text-[#1D1D1F]">Resiliencia:</strong> Fallback In-Memory tolerante a fallos</li>
                <li><strong className="text-[#1D1D1F]">Aislamiento:</strong> Tenant & Empresa ID forzosos</li>
                <li><strong className="text-[#1D1D1F]">Integración SUNAT:</strong> RCE, RVIE, PLE 5.1/6.1, RUC API</li>
              </ul>
            </div>
          </div>

          {/* Matriz de Módulos del Sistema */}
          <div className="bg-[#FFFFFF] border border-black/[0.10] rounded-md overflow-hidden">
            <div className="p-3 border-b border-black/[0.08] bg-[#FFFFFF] flex items-center justify-between">
              <div>
                <h3 className="text-[12px] font-bold text-[#1D1D1F]">Módulos Funcionales y Rutas del Sistema</h3>
                <p className="text-[11px] text-[#6E6E73]">Mapeo entre interfaz de usuario, endpoints de API REST y tablas de base de datos afectadas.</p>
              </div>
              <span className="text-[10.5px] font-bold text-[#1D1D1F] bg-[#FFFFFF] px-2 py-0.5 rounded-md border border-black/[0.10] tabular-nums">
                {mapa?.topologiaModulos.length || 8} Módulos Registrados
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-[11px] border-collapse bg-[#FFFFFF]">
                <thead className="bg-[#FFFFFF] text-[#1D1D1F] font-bold text-[10.5px] border-b border-black/[0.08]">
                  <tr>
                    <th className="py-1.5 px-3">Módulo Funcional</th>
                    <th className="py-1.5 px-3">Vistas UI</th>
                    <th className="py-1.5 px-3">Endpoints REST</th>
                    <th className="py-1.5 px-3">Tablas Afectadas</th>
                    <th className="py-1.5 px-3">Políticas de Control</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {mapa?.topologiaModulos.map((mod, i) => (
                    <tr key={i} className="bg-[#FFFFFF] hover:bg-[#F8FAFC] text-[11px]">
                      <td className="py-2 px-3 font-bold text-[#1D1D1F]">
                        {mod.modulo}
                      </td>
                      <td className="py-2 px-3 text-[#6E6E73] font-mono text-[11px]">
                        {mod.rutaUI}
                      </td>
                      <td className="py-2 px-3">
                        <div className="flex flex-col gap-1">
                          {mod.endpoints.map((ep, j) => (
                            <span key={j} className="text-[10px] font-mono bg-[#FFFFFF] px-1.5 py-0.5 rounded-xl border border-black/[0.10] text-[#1D1D1F] max-w-fit">
                              {ep}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="py-2 px-3">
                        <div className="flex flex-wrap gap-1">
                          {mod.tablasAfectadas.map((tb, k) => (
                            <span key={k} className="text-[10px] font-mono bg-[#FFFFFF] text-[#1D1D1F] px-1.5 py-0.5 rounded-md border border-black/[0.10]">
                              {tb}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-[#6E6E73] text-[11px]">
                        {mod.seguridad}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* PESTAÑA 2: BASE DE DATOS & DICCIONARIO */}
      {activeTab === 'base_datos' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          {/* Selector de Tablas */}
          <div className="bg-[#FFFFFF] border border-black/[0.10] rounded-md p-3 lg:col-span-1 space-y-2.5">
            <div className="flex items-center justify-between pb-2 border-b border-black/[0.08]">
              <h3 className="text-[10.5px] font-bold uppercase tracking-wider text-[#1D1D1F]">
                Tablas del Esquema ({mapa?.esquemaBaseDatos.length || 0})
              </h3>
              <Database className="w-4 h-4 text-[#1D1D1F]" strokeWidth={1.5} />
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#6E6E73] absolute left-2.5 top-1/2 -translate-y-1/2" strokeWidth={1.5} />
              <input
                type="text"
                placeholder="Buscar tabla o campo..."
                value={filtroTabla}
                onChange={(e) => setFiltroTabla(e.target.value)}
                className="w-full pl-8 pr-2.5 py-1 bg-[#FFFFFF] border border-black/[0.10] rounded-md text-[11px] text-[#1D1D1F] placeholder-[#6B7280] focus:outline-none"
              />
            </div>

            <div className="space-y-1 max-h-[500px] overflow-y-auto pr-1">
              {tablasFiltradas.map((tb) => {
                const isSelected = tablaSeleccionada === tb.tabla;
                return (
                  <button
                    key={tb.tabla}
                    onClick={() => setTablaSeleccionada(tb.tabla)}
                    className={`w-full text-left px-2.5 py-1.5 rounded-md border text-[11px] cursor-pointer flex items-center justify-between ${
                      isSelected
                        ? 'bg-[#1D1D1F] text-[#FFFFFF] border-[#1D1D1F] font-bold'
                        : 'bg-[#FFFFFF] text-[#1D1D1F] border-[#E5E7EB] hover:bg-black/[0.04]'
                    }`}
                  >
                    <div className="truncate">
                      <p className="font-mono">{tb.tabla}</p>
                      <p className={`text-[10px] truncate ${isSelected ? 'text-[#E5E7EB]' : 'text-[#6E6E73]'}`}>
                        {tb.descripcion}
                      </p>
                    </div>
                    <ChevronRight className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-[#FFFFFF]' : 'text-[#6E6E73]'}`} strokeWidth={1.5} />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Detalle de la Tabla Seleccionada */}
          <div className="bg-[#FFFFFF] border border-black/[0.10] rounded-md p-4 lg:col-span-2 space-y-4">
            {(() => {
              const tb = (mapa?.esquemaBaseDatos || []).find(t => t.tabla === tablaSeleccionada) || (mapa?.esquemaBaseDatos?.[0]);
              if (!tb) return <p className="text-[11px] text-[#6E6E73]">Selecciona una tabla.</p>;

              return (
                <>
                  <div className="border-b border-black/[0.08] pb-3">
                    <div className="flex items-center gap-2">
                      <span className="px-1.5 py-0.5 rounded-md bg-[#1D1D1F] text-[#FFFFFF] border border-[#1D1D1F] font-mono text-[10px] font-bold">
                        TABLE
                      </span>
                      <h2 className="text-[14px] font-mono font-bold text-[#1D1D1F]">{tb.tabla}</h2>
                    </div>
                    <p className="text-[11px] text-[#6E6E73] mt-1">{tb.descripcion}</p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="p-2.5 bg-[#FFFFFF] rounded-md border border-black/[0.10]">
                      <span className="text-[10px] font-bold uppercase text-[#6E6E73] block mb-1">Clave Primaria (PK)</span>
                      <code className="text-[11px] font-mono font-bold text-[#1D1D1F]">{tb.clavePrimaria}</code>
                    </div>

                    <div className="p-2.5 bg-[#FFFFFF] rounded-md border border-black/[0.10]">
                      <span className="text-[10px] font-bold uppercase text-[#6E6E73] block mb-1">Aislamiento Multitenant</span>
                      <span className="text-[11px] font-semibold text-[#1D1D1F] flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#1D1D1F]" strokeWidth={1.5} />
                        Garantizado por <code className="text-[10.5px] bg-[#FFFFFF] px-1 py-0.5 rounded-md border border-black/[0.10]">empresa_id</code>
                      </span>
                    </div>
                  </div>

                  {/* Índices */}
                  <div>
                    <h4 className="text-[10.5px] font-bold uppercase tracking-wider text-[#6E6E73] mb-2">Índices Configurados</h4>
                    <div className="flex flex-wrap gap-1.5">
                      {tb.indices.map((idx, i) => (
                        <span key={i} className="text-[11px] font-mono bg-[#FFFFFF] text-[#1D1D1F] px-2 py-0.5 rounded-md border border-black/[0.10]">
                          {idx}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Campos Clave */}
                  <div>
                    <h4 className="text-[10.5px] font-bold uppercase tracking-wider text-[#6E6E73] mb-2">Campos Principales del Esquema</h4>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {tb.camposClave.map((campo, i) => (
                        <div key={i} className="p-2 bg-[#FFFFFF] rounded-md border border-black/[0.10] text-[11px] font-mono text-[#1D1D1F]">
                          {campo}
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* PESTAÑA 3: NORMATIVA & REGLAS SUNAT */}
      {activeTab === 'normativa_sunat' && (
        <div className="space-y-3">
          {/* IGV y Crédito Fiscal */}
          <div className="bg-[#FFFFFF] border border-black/[0.10] rounded-md p-4 space-y-3">
            <div className="flex items-center gap-2 border-b border-black/[0.08] pb-2.5">
              <FileCheck2 className="w-4 h-4 text-[#1D1D1F]" strokeWidth={1.5} />
              <div>
                <h3 className="text-[12px] font-bold text-[#1D1D1F]">Impuesto General a las Ventas (IGV) & Crédito Fiscal</h3>
                <p className="text-[11px] text-[#6E6E73]">Reglas de cálculo conforme al TUO de la Ley del IGV (Decreto Supremo Nº 055-99-EF)</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="p-2.5 bg-[#FFFFFF] rounded-md border border-black/[0.10]">
                <span className="text-[10px] font-bold uppercase text-[#6E6E73] block mb-1">Tasa Nominal</span>
                <p className="text-[13px] font-bold text-[#1D1D1F] tabular-nums">{mapa?.reglasTributariasSunat.igv.tasaNominal}</p>
                <p className="text-[10.5px] text-[#6E6E73] mt-0.5">16% IGV + 2% IPM</p>
              </div>

              <div className="p-2.5 bg-[#FFFFFF] rounded-md border border-black/[0.10]">
                <span className="text-[10px] font-bold uppercase text-[#6E6E73] block mb-1">Fórmula Base</span>
                <code className="text-[11px] font-mono font-bold text-[#1D1D1F]">{mapa?.reglasTributariasSunat.igv.formulaBase}</code>
                <p className="text-[10.5px] text-[#6E6E73] mt-0.5">Aplica sobre operaciones gravadas locales</p>
              </div>

              <div className="p-2.5 bg-[#FFFFFF] rounded-md border border-black/[0.10]">
                <span className="text-[10px] font-bold uppercase text-[#6E6E73] block mb-1">Criterio de Redondeo</span>
                <p className="text-[11px] font-bold text-[#1D1D1F]">{mapa?.reglasTributariasSunat.igv.redondeo}</p>
                <p className="text-[10.5px] text-[#6E6E73] mt-0.5">Redondeo aritmético a 2 decimales</p>
              </div>
            </div>

            <div>
              <h4 className="text-[10.5px] font-bold uppercase tracking-wider text-[#6E6E73] mb-1.5">Requisitos Sustanciales para el Crédito Fiscal (Art. 18 y 19 LIGV)</h4>
              <ul className="text-[11px] text-[#1D1D1F] space-y-1 list-disc pl-5">
                {mapa?.reglasTributariasSunat.igv.creditoFiscalRequisitos.map((req, i) => (
                  <li key={i}>{req}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* Regímenes de Renta */}
          <div className="bg-[#FFFFFF] border border-black/[0.10] rounded-md p-4 space-y-3">
            <h3 className="text-[12px] font-bold text-[#1D1D1F] border-b border-black/[0.08] pb-2">Regímenes Tributarios del Impuesto a la Renta</h3>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="p-3 bg-[#FFFFFF] rounded-md border border-black/[0.10] space-y-1.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-[11px] font-bold text-[#1D1D1F]">Régimen MYPE Tributario (RMT)</h4>
                  <span className="px-1.5 py-0.5 rounded-md border border-black/[0.10] text-[10px] font-bold bg-[#FFFFFF] text-[#1D1D1F]">D.L. 1269</span>
                </div>
                <p className="text-[11px] text-[#6E6E73]"><strong className="text-[#1D1D1F]">Tasas Anuales:</strong> Primeras 15 UIT: 10% | Exceso: 29.5%</p>
                <p className="text-[11px] text-[#6E6E73]"><strong className="text-[#1D1D1F]">Pagos a Cuenta:</strong> 1.0% mensual (hasta 300 UIT) o coeficiente</p>
                <p className="text-[11px] text-[#6E6E73]"><strong className="text-[#1D1D1F]">Tope de Ingresos:</strong> Hasta 1,700 UIT anuales</p>
              </div>

              <div className="p-3 bg-[#FFFFFF] rounded-md border border-black/[0.10] space-y-1.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-[11px] font-bold text-[#1D1D1F]">Régimen Especial de Renta (RER)</h4>
                  <span className="px-1.5 py-0.5 rounded-md border border-black/[0.10] text-[10px] font-bold bg-[#FFFFFF] text-[#1D1D1F]">Definitivo</span>
                </div>
                <p className="text-[11px] text-[#6E6E73]"><strong className="text-[#1D1D1F]">Cuota Mensual:</strong> 1.5% sobre ingresos netos mensuales</p>
                <p className="text-[11px] text-[#6E6E73]"><strong className="text-[#1D1D1F]">Sin DJ Anual:</strong> Los pagos mensuales tienen carácter cancelatorio</p>
                <p className="text-[11px] text-[#6E6E73]"><strong className="text-[#1D1D1F]">Límite:</strong> Hasta S/ 525,000 de ingresos o compras anuales</p>
              </div>

              <div className="p-3 bg-[#FFFFFF] rounded-md border border-black/[0.10] space-y-1.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-[11px] font-bold text-[#1D1D1F]">Régimen General (RG)</h4>
                  <span className="px-1.5 py-0.5 rounded-md border border-black/[0.10] text-[10px] font-bold bg-[#FFFFFF] text-[#1D1D1F]">Art. 55 LIR</span>
                </div>
                <p className="text-[11px] text-[#6E6E73]"><strong className="text-[#1D1D1F]">Tasa Anual:</strong> 29.5% sobre la renta neta imponible</p>
                <p className="text-[11px] text-[#6E6E73]"><strong className="text-[#1D1D1F]">Pagos a Cuenta:</strong> Sistema de coeficiente o 1.5% mensual</p>
                <p className="text-[11px] text-[#6E6E73]"><strong className="text-[#1D1D1F]">Libros:</strong> Contabilidad completa si supera 1,700 UIT</p>
              </div>

              <div className="p-3 bg-[#FFFFFF] rounded-md border border-black/[0.10] space-y-1.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-[11px] font-bold text-[#1D1D1F]">Detracciones SPOT (D.L. 940)</h4>
                  <span className="px-1.5 py-0.5 rounded-md border border-black/[0.10] text-[10px] font-bold bg-[#FFFFFF] text-[#1D1D1F] tabular-nums">Monto Min. S/ 700</span>
                </div>
                <p className="text-[11px] text-[#6E6E73]"><strong className="text-[#1D1D1F]">Servicios Frecuentes:</strong> 12% (Otros serv. empresariales), 10% (Alquileres), 4% (Construcción)</p>
                <p className="text-[11px] text-[#6E6E73]"><strong className="text-[#1D1D1F]">Condición de Crédito:</strong> El depósito debe efectuarse antes del día 5 hábil del mes siguiente</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PESTAÑA 4: DIAGNÓSTICO EN VIVO */}
      {activeTab === 'diagnostico' && (
        <div className="space-y-3">
          {/* Banner de Dictamen */}
          <div className={`p-3 rounded-md border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-[#FFFFFF] ${
            diagnostico?.dictamen === 'CONFORME_SIN_OBSERVACIONES'
              ? 'border-black/[0.10] text-[#1D1D1F]'
              : diagnostico?.dictamen === 'CONFORME_CON_OBSERVACIONES_PREVENTIVAS'
              ? 'border-black/[0.10] text-[#1D1D1F]'
              : 'border-[#B91C1C] text-[#B91C1C]'
          }`}>
            <div className="flex items-center gap-3">
              {diagnostico?.dictamen === 'CONFORME_SIN_OBSERVACIONES' ? (
                <div className="p-2 bg-[#1D1D1F] text-[#FFFFFF] rounded-md border border-[#1D1D1F]">
                  <CheckCircle2 className="w-5 h-5" strokeWidth={1.5} />
                </div>
              ) : (
                <div className="p-2 bg-[#FFFFFF] text-[#B91C1C] rounded-md border border-black/[0.10]">
                  <AlertTriangle className="w-5 h-5" strokeWidth={1.5} />
                </div>
              )}
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#6E6E73]">
                  Dictamen de Auditoría en Tiempo Real
                </span>
                <h3 className="text-[14px] font-bold">
                  {diagnostico?.dictamen === 'CONFORME_SIN_OBSERVACIONES'
                    ? 'CONFORME: SIN OBSERVACIONES'
                    : diagnostico?.dictamen === 'CONFORME_CON_OBSERVACIONES_PREVENTIVAS'
                    ? 'CONFORME CON ALERTAS PREVENTIVAS'
                    : 'NO CONFORME - REQUIERE SUBSANACIÓN'}
                </h3>
                <p className="text-[11px] text-[#6E6E73] mt-0.5 tabular-nums">
                  Empresa Auditada: <strong className="font-bold text-[#1D1D1F]">{empresa.razonSocial}</strong> (RUC: {empresa.ruc}) | Evaluado: {diagnostico?.fechaDiagnostico ? new Date(diagnostico.fechaDiagnostico).toLocaleString() : 'En proceso...'}
                </p>
              </div>
            </div>

            <button
              onClick={() => ejecutarDiagnostico()}
              disabled={isDiagnosticoLoading}
              className="px-3 py-1 bg-[#FFFFFF] rounded-md border border-black/[0.10] text-[#1D1D1F] text-[11px] font-semibold hover:bg-black/[0.04] cursor-pointer flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isDiagnosticoLoading ? 'animate-spin' : ''}`} strokeWidth={1.5} />
              Re-evaluar
            </button>
          </div>

          {/* Métricas Clave del Diagnóstico */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-[#FFFFFF] border border-black/[0.10] rounded-md p-2.5">
              <span className="text-[10.5px] font-semibold uppercase text-[#6E6E73] block">Cuadre Debe vs Haber</span>
              <p className="text-[15px] font-mono font-bold text-[#1D1D1F] mt-0.5 tabular-nums">
                S/ {diagnostico?.resumen.diferenciaGlobal.toFixed(2) || '0.00'}
              </p>
              <span className="text-[10.5px] font-semibold text-[#1D1D1F] flex items-center gap-1 mt-0.5">
                <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                {diagnostico?.resumen.asientosDescuadradosCount === 0 ? 'Balance 100% Cuadrado' : `${diagnostico?.resumen.asientosDescuadradosCount} Descuadres`}
              </span>
            </div>

            <div className="bg-[#FFFFFF] border border-black/[0.10] rounded-md p-2.5">
              <span className="text-[10.5px] font-semibold uppercase text-[#6E6E73] block">Cadena Hash Criptográfica</span>
              <p className="text-[15px] font-bold text-[#1D1D1F] mt-0.5">
                {diagnostico?.resumen.cadenaAuditoriaValida ? 'Inalterada' : 'Alterada'}
              </p>
              <span className="text-[10.5px] font-semibold text-[#6E6E73] flex items-center gap-1 mt-0.5 tabular-nums">
                <Lock className="w-3.5 h-3.5 text-[#1D1D1F]" strokeWidth={1.5} />
                {diagnostico?.resumen.eventosAuditoriaRegistrados || 0} Bloques SHA-256
              </span>
            </div>

            <div className="bg-[#FFFFFF] border border-black/[0.10] rounded-md p-2.5">
              <span className="text-[10.5px] font-semibold uppercase text-[#6E6E73] block">Comprobantes RCE/RVIE</span>
              <p className="text-[15px] font-mono font-bold text-[#1D1D1F] mt-0.5 tabular-nums">
                {(diagnostico?.resumen.totalCompras || 0) + (diagnostico?.resumen.totalVentas || 0)}
              </p>
              <span className="text-[10.5px] font-semibold text-[#6E6E73] mt-0.5 block tabular-nums">
                {diagnostico?.resumen.totalCompras || 0} Compras | {diagnostico?.resumen.totalVentas || 0} Ventas
              </span>
            </div>

            <div className="bg-[#FFFFFF] border border-black/[0.10] rounded-md p-2.5">
              <span className="text-[10.5px] font-semibold uppercase text-[#6E6E73] block">Padrón RUC Anexos</span>
              <p className="text-[15px] font-mono font-bold text-[#1D1D1F] mt-0.5 tabular-nums">
                {diagnostico?.resumen.totalAnexos || 0} Anexos
              </p>
              <span className={`text-[10.5px] font-semibold mt-0.5 flex items-center gap-1 tabular-nums ${
                (diagnostico?.resumen.anexosNoHabidos || 0) > 0 ? 'text-[#B91C1C]' : 'text-[#1D1D1F]'
              }`}>
                {(diagnostico?.resumen.anexosNoHabidos || 0) > 0 
                  ? `${diagnostico?.resumen.anexosNoHabidos} No Habidos` 
                  : '100% Habidos & Activos'}
              </span>
            </div>
          </div>

          {/* Hallazgos y Observaciones */}
          <div className="bg-[#FFFFFF] border border-black/[0.10] rounded-md p-3 space-y-3">
            <h3 className="text-[12px] font-bold text-[#1D1D1F] border-b border-black/[0.08] pb-1.5">Detalle de Hallazgos y Alertas de Auditoría</h3>
            
            {diagnostico?.hallazgosCriticos && diagnostico.hallazgosCriticos.length > 0 && (
              <div className="p-3 bg-[#FFFFFF] border border-[#B91C1C] rounded-md space-y-1.5">
                <span className="text-[11px] font-bold text-[#B91C1C] flex items-center gap-1.5">
                  <XCircle className="w-4 h-4 text-[#B91C1C]" strokeWidth={1.5} />
                  Hallazgos Críticos ({diagnostico.hallazgosCriticos.length})
                </span>
                <ul className="text-[11px] text-[#B91C1C] space-y-1 list-disc pl-5">
                  {diagnostico.hallazgosCriticos.map((h, i) => (
                    <li key={i}>{h}</li>
                  ))}
                </ul>
              </div>
            )}

            {diagnostico?.observaciones && diagnostico.observaciones.length > 0 ? (
              <div className="p-3 bg-[#FFFFFF] border border-black/[0.10] rounded-md space-y-1.5">
                <span className="text-[11px] font-bold text-[#1D1D1F] flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-[#1D1D1F]" strokeWidth={1.5} />
                  Alertas Preventivas ({diagnostico.observaciones.length})
                </span>
                <ul className="text-[11px] text-[#6E6E73] space-y-1 list-disc pl-5">
                  {diagnostico.observaciones.map((obs, i) => (
                    <li key={i}>{obs}</li>
                  ))}
                </ul>
              </div>
            ) : (
              <div className="p-3 bg-[#FFFFFF] border border-black/[0.10] rounded-md flex items-center gap-2 text-[11px] text-[#1D1D1F] font-semibold">
                <CheckCircle2 className="w-4 h-4 text-[#1D1D1F] shrink-0" strokeWidth={1.5} />
                <span>No se registraron observaciones normativas ni inconsistencias contables en la empresa.</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* PESTAÑA 5: SEGURIDAD, RBAC & HASH CHAIN */}
      {activeTab === 'seguridad_rbac' && (
        <div className="space-y-3">
          {/* Matriz RBAC */}
          <div className="bg-[#FFFFFF] border border-black/[0.10] rounded-md overflow-hidden">
            <div className="p-3 border-b border-black/[0.08] bg-[#FFFFFF]">
              <h3 className="text-[12px] font-bold text-[#1D1D1F]">Matriz de Roles y Permisos (RBAC)</h3>
              <p className="text-[11px] text-[#6E6E73]">Control granular de operaciones por perfil en cada empresa cliente.</p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-[11px] border-collapse bg-[#FFFFFF]">
                <thead className="bg-[#FFFFFF] text-[#1D1D1F] font-bold text-[10.5px] border-b border-black/[0.08]">
                  <tr>
                    <th className="py-1.5 px-3">Operación / Módulo</th>
                    <th className="py-1.5 px-3 text-center">Superadmin Estudio</th>
                    <th className="py-1.5 px-3 text-center">Contador General</th>
                    <th className="py-1.5 px-3 text-center">Asistente Contable</th>
                    <th className="py-1.5 px-3 text-center">Auditor Externo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {[
                    { op: 'Crear / Anular Asientos Contables', sa: true, cg: true, ac: true, ae: false },
                    { op: 'Cierre Mensual de Periodos & Bloqueo', sa: true, cg: true, ac: false, ae: false },
                    { op: 'Reapertura de Periodo Cerrado (Con justificación)', sa: true, cg: true, ac: false, ae: false },
                    { op: 'Consulta y Validación RUC SUNAT', sa: true, cg: true, ac: true, ae: true },
                    { op: 'Generación TXT SIRE & Libros PLE', sa: true, cg: true, ac: true, ae: true },
                    { op: 'Generación y Modificación de Reglas Contables', sa: true, cg: true, ac: false, ae: false },
                    { op: 'Acceso al Libro de Auditoría Criptográfica', sa: true, cg: true, ac: false, ae: true },
                    { op: 'Descarga de Copia de Seguridad SQL', sa: true, cg: true, ac: false, ae: true }
                  ].map((row, i) => (
                    <tr key={i} className="bg-[#FFFFFF] hover:bg-[#F8FAFC] text-[11px]">
                      <td className="py-1.5 px-3 font-semibold text-[#1D1D1F]">{row.op}</td>
                      <td className="py-1.5 px-3 text-center">{row.sa ? <Check className="w-3.5 h-3.5 text-[#1D1D1F] mx-auto" strokeWidth={1.5} /> : <XCircle className="w-3.5 h-3.5 text-[#9CA3AF] mx-auto" strokeWidth={1.5} />}</td>
                      <td className="py-1.5 px-3 text-center">{row.cg ? <Check className="w-3.5 h-3.5 text-[#1D1D1F] mx-auto" strokeWidth={1.5} /> : <XCircle className="w-3.5 h-3.5 text-[#9CA3AF] mx-auto" strokeWidth={1.5} />}</td>
                      <td className="py-1.5 px-3 text-center">{row.ac ? <Check className="w-3.5 h-3.5 text-[#1D1D1F] mx-auto" strokeWidth={1.5} /> : <XCircle className="w-3.5 h-3.5 text-[#9CA3AF] mx-auto" strokeWidth={1.5} />}</td>
                      <td className="py-1.5 px-3 text-center">{row.ae ? <Check className="w-3.5 h-3.5 text-[#1D1D1F] mx-auto" strokeWidth={1.5} /> : <XCircle className="w-3.5 h-3.5 text-[#9CA3AF] mx-auto" strokeWidth={1.5} />}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Criptografía Inmutable SHA-256 */}
          <div className="bg-[#FFFFFF] border border-black/[0.10] rounded-md p-3 space-y-2.5">
            <div className="flex items-center gap-2 border-b border-black/[0.08] pb-2">
              <Lock className="w-4 h-4 text-[#1D1D1F]" strokeWidth={1.5} />
              <div>
                <h3 className="text-[12px] font-bold text-[#1D1D1F]">Cadena de Auditoría Inmutable (SHA-256 Hash Chaining)</h3>
                <p className="text-[11px] text-[#6E6E73]">Mecanismo de no repudio criptográfico para cumplimiento de la Ley 29733 y normas contables</p>
              </div>
            </div>

            <div className="p-3 bg-[#FFFFFF] text-[#1D1D1F] border border-black/[0.10] rounded-md font-mono text-[11px] space-y-1.5">
              <p className="font-bold text-[#1D1D1F]">// Algoritmo de Encadenamiento Criptográfico (auditoriaChainService):</p>
              <p className="text-[#1D1D1F] break-all">
                Hash Actual = SHA256( id + &quot;|&quot; + empresaId + &quot;|&quot; + usuarioId + &quot;|&quot; + tabla + &quot;|&quot; + registroId + &quot;|&quot; + accion + &quot;|&quot; + JSON(datos) + &quot;|&quot; + Hash Previo )
              </p>
              <p className="text-[#6E6E73] text-[10.5px] pt-1">
                Cualquier manipulación de un registro histórico en la base de datos invalida automáticamente la cadena posterior, evidenciando de inmediato la vulneración.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* PESTAÑA 5B: EVENTOS INMUTABLES SHA-256 (FUSIONADO DESDE AUDITORIA DUAL) */}
      {activeTab === 'eventos_sha256' && (
        <div className="bg-[#FFFFFF] border border-black/[0.08] rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/[0.08] pb-3">
            <div>
              <h3 className="text-[13px] font-semibold text-[#1D1D1F]">
                Libro de Auditoría Inmutable (Trazabilidad Dual SHA-256)
              </h3>
              <p className="text-[11px] text-[#6E6E73]">
                Registro cronológico de eventos operativos y cadena criptográfica SHA-256 con usuario, tabla, acción, IP y detalle de cambios.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {(['TODOS', 'ENCADENADA', 'OPERATIVA'] as FiltroOrigenAuditoria[]).map((orig) => (
                <button
                  key={orig}
                  type="button"
                  onClick={() => setFiltroOrigenAudit(orig)}
                  className={`px-2.5 py-1 text-[11px] rounded-md border transition-colors cursor-pointer ${
                    filtroOrigenAudit === orig
                      ? 'bg-[#1D1D1F] text-white border-[#1D1D1F] font-medium'
                      : 'bg-white text-[#1D1D1F] border-black/[0.12] hover:bg-black/[0.03]'
                  }`}
                >
                  {orig === 'TODOS' ? 'Todos' : orig === 'ENCADENADA' ? 'Encadenada SHA-256' : 'Operativa'}
                </button>
              ))}
              <button
                type="button"
                onClick={() => refetchAuditoria()}
                className="px-2.5 py-1 text-[11px] rounded-md border border-black/[0.12] bg-white hover:bg-black/[0.03] text-[#1D1D1F] flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isAuditoriaLoading ? 'animate-spin' : ''}`} />
                Actualizar
              </button>
            </div>
          </div>

          <div className="relative max-w-md">
            <Search className="w-3.5 h-3.5 text-[#6E6E73] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={busquedaAudit}
              onChange={(e) => setBusquedaAudit(e.target.value)}
              placeholder="Filtrar por tabla, acción, usuario, registro o hash…"
              className="w-full pl-8 pr-3 py-1.5 text-[11.5px] rounded-lg border border-black/[0.12] bg-white text-[#1D1D1F]"
            />
          </div>

          <div className="overflow-x-auto border border-black/[0.08] rounded-lg max-h-[420px]">
            <table className="w-full text-left border-collapse text-[11px]">
              <thead className="sticky top-0 bg-slate-50 border-b border-black/[0.08] text-[#6E6E73]">
                <tr>
                  <th className="py-2 px-3 font-medium">Fecha / Hora</th>
                  <th className="py-2 px-3 font-medium">Origen</th>
                  <th className="py-2 px-3 font-medium">Tabla</th>
                  <th className="py-2 px-3 font-medium">Acción</th>
                  <th className="py-2 px-3 font-medium">Usuario</th>
                  <th className="py-2 px-3 font-medium">Hash SHA-256</th>
                  <th className="py-2 px-3 font-medium text-right">Detalle</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.06]">
                {isAuditoriaLoading ? (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-[#6E6E73]">Cargando eventos de auditoría…</td>
                  </tr>
                ) : registrosAuditFiltrados.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-[#6E6E73]">Sin eventos registrados para el filtro seleccionado.</td>
                  </tr>
                ) : (
                  registrosAuditFiltrados.map((reg) => (
                    <tr key={reg.id} className="hover:bg-slate-50/70">
                      <td className="py-2 px-3 font-mono whitespace-nowrap">{String(reg.createdAt || '').replace('T', ' ').slice(0, 19) || '—'}</td>
                      <td className="py-2 px-3 whitespace-nowrap">{reg.origen || (reg.hashActual ? 'ENCADENADA' : 'OPERATIVA')}</td>
                      <td className="py-2 px-3 font-mono">{reg.tablaAfectada || '—'}</td>
                      <td className="py-2 px-3 font-medium">{reg.accion || '—'}</td>
                      <td className="py-2 px-3">{reg.usuarioEmail || 'Sistema'}</td>
                      <td className="py-2 px-3 font-mono text-[10px] text-[#6E6E73]">
                        {reg.hashActual ? `${reg.hashActual.slice(0, 16)}…` : '—'}
                      </td>
                      <td className="py-2 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => setRegistroAuditDetalle(reg)}
                          className="px-2 py-1 text-[11px] rounded border border-black/[0.12] hover:bg-black/[0.04] cursor-pointer"
                        >
                          Ver JSON
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {registroAuditDetalle && (
            <div className="p-3 rounded-lg border border-black/[0.10] bg-slate-50/60 space-y-2">
              <div className="flex items-center justify-between">
                <div className="text-[12px] font-semibold text-[#1D1D1F]">
                  Detalle Evento: {registroAuditDetalle.tablaAfectada} › {registroAuditDetalle.accion}
                </div>
                <button
                  type="button"
                  onClick={() => setRegistroAuditDetalle(null)}
                  className="px-2 py-0.5 text-[11px] rounded border border-black/[0.12] bg-white hover:bg-black/[0.04] cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
              {registroAuditDetalle.hashActual && (
                <div className="flex flex-wrap items-center gap-2 text-[10.5px] font-mono">
                  <span className="text-[#6E6E73]">Hash actual:</span>
                  <span className="break-all">{registroAuditDetalle.hashActual}</span>
                  <button
                    type="button"
                    onClick={() => handleCopiarHashAudit('actual', registroAuditDetalle.hashActual || '')}
                    className="px-1.5 py-0.5 rounded border border-black/[0.12] bg-white cursor-pointer"
                  >
                    {hashCopiado === 'actual' ? 'Copiado' : 'Copiar'}
                  </button>
                </div>
              )}
              {registroAuditDetalle.hashAnterior && (
                <div className="flex flex-wrap items-center gap-2 text-[10.5px] font-mono">
                  <span className="text-[#6E6E73]">Hash anterior:</span>
                  <span className="break-all">{registroAuditDetalle.hashAnterior}</span>
                  <button
                    type="button"
                    onClick={() => handleCopiarHashAudit('anterior', registroAuditDetalle.hashAnterior || '')}
                    className="px-1.5 py-0.5 rounded border border-black/[0.12] bg-white cursor-pointer"
                  >
                    {hashCopiado === 'anterior' ? 'Copiado' : 'Copiar'}
                  </button>
                </div>
              )}
              <pre className="p-2.5 bg-white border border-black/[0.08] rounded text-[10.5px] font-mono overflow-x-auto max-h-56">
                {JSON.stringify(
                  {
                    id: registroAuditDetalle.id,
                    registroId: registroAuditDetalle.registroId,
                    direccionIp: registroAuditDetalle.direccionIp,
                    datosAnteriores: registroAuditDetalle.datosAnteriores,
                    datosNuevos: registroAuditDetalle.datosNuevos,
                  },
                  null,
                  2
                )}
              </pre>
            </div>
          )}
        </div>
      )}

      {/* PESTAÑA 6: DOSSIER DE AUDITORÍA & EXPORTACIÓN */}
      {activeTab === 'dossier_export' && (
        <div className="bg-[#FFFFFF] border border-black/[0.10] rounded-md p-3 space-y-3">
          <div className="flex items-center justify-between border-b border-black/[0.08] pb-2.5">
            <div>
              <h3 className="text-[12px] font-bold text-[#1D1D1F]">Dossier Técnico Estructurado para Auditores</h3>
              <p className="text-[11px] text-[#6E6E73]">Documento unificado listo para revisión técnica, auditoría contable y cumplimiento fiscal.</p>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={handleCopiarDossier}
                className="px-2.5 py-1 rounded-md border border-black/[0.10] bg-[#FFFFFF] hover:bg-black/[0.04] text-[#1D1D1F] text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#1D1D1F]" strokeWidth={1.5} /> : <Copy className="w-3.5 h-3.5 text-[#1D1D1F]" strokeWidth={1.5} />}
                <span>{copied ? 'Copiado' : 'Copiar JSON'}</span>
              </button>

              <button
                onClick={handleDescargarJson}
                className="px-2.5 py-1 rounded-md bg-[#1D1D1F] hover:bg-[#323236] text-[#FFFFFF] border border-[#1D1D1F] text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>Descargar Archivo</span>
              </button>
            </div>
          </div>

          <div className="bg-[#FFFFFF] text-[#1D1D1F] border border-black/[0.10] rounded-md p-3 overflow-x-auto max-h-[500px] text-[11px] font-mono">
            <pre>
              {JSON.stringify({
                titulo: 'DOSSIER OFICIAL DE AUDITORIA TECNICA Y TRIBUTARIA',
                fechaEmision: new Date().toISOString(),
                empresaAuditada: {
                  id: empresa.id,
                  ruc: empresa.ruc,
                  razonSocial: empresa.razonSocial,
                  regimenTributario: empresa.regimenTributario
                },
                dictamenGlobal: diagnostico?.dictamen || 'EVALUACION_PENDIENTE',
                metricasIntegridad: diagnostico?.resumen,
                topologiaCapas: mapa?.stack,
                modulosYEndpoints: mapa?.topologiaModulos,
                esquemaBaseDatos: mapa?.esquemaBaseDatos,
                reglasFiscalesSunat: mapa?.reglasTributariasSunat
              }, null, 2)}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
};
