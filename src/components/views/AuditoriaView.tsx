import React, { useState } from 'react';
import {
  ShieldCheck,
  Search,
  RefreshCw,
  Eye,
  Database,
  FileCode2,
  Link2,
  Copy,
  Check,
  X,
} from 'lucide-react';
import { useAuditoriaList } from '../../hooks/useAsientos';
import type { FiltroOrigenAuditoria, RegistroAuditoriaDto } from '../../api/asientosApi';

interface AuditoriaViewProps {
  empresaId: string;
}

const OPCIONES_ORIGEN: { value: FiltroOrigenAuditoria; label: string }[] = [
  { value: 'TODOS', label: 'Todos' },
  { value: 'ENCADENADA', label: 'Encadenada SHA-256' },
  { value: 'OPERATIVA', label: 'Operativa' },
];

function esOrigenEncadenado(registro: RegistroAuditoriaDto): boolean {
  if (registro.origen === 'ENCADENADA') return true;
  if (registro.origen === 'OPERATIVA') return false;
  return Boolean(registro.hashActual);
}

function formatearFechaHora(valor?: string): string {
  if (!valor) return '—';
  return String(valor).replace('T', ' ').substring(0, 19);
}

export const AuditoriaView: React.FC<AuditoriaViewProps> = ({ empresaId }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [filtroOrigen, setFiltroOrigen] = useState<FiltroOrigenAuditoria>('TODOS');
  const [selectedRecord, setSelectedRecord] = useState<RegistroAuditoriaDto | null>(null);
  const [copiedHash, setCopiedHash] = useState<'actual' | 'anterior' | null>(null);

  const { data: registros = [], isLoading, refetch } = useAuditoriaList(empresaId, filtroOrigen);

  const filtrados = registros.filter((r) => {
    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase().trim();
    return (
      (r.tablaAfectada || '').toLowerCase().includes(term) ||
      (r.accion || '').toLowerCase().includes(term) ||
      (r.usuarioEmail || '').toLowerCase().includes(term) ||
      (r.registroId || '').toLowerCase().includes(term) ||
      (r.hashActual || '').toLowerCase().includes(term)
    );
  });

  const handleCopyHash = async (tipo: 'actual' | 'anterior', valor: string) => {
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(valor);
        setCopiedHash(tipo);
        setTimeout(() => {
          setCopiedHash((prev) => (prev === tipo ? null : prev));
        }, 1800);
      }
    } catch {
      // Clipboard no disponible en el contexto actual
    }
  };

  const abrirDetalle = (registro: RegistroAuditoriaDto) => {
    setCopiedHash(null);
    setSelectedRecord(registro);
  };

  const cerrarDetalle = () => {
    setCopiedHash(null);
    setSelectedRecord(null);
  };

  const selectedEsEncadenado = selectedRecord ? esOrigenEncadenado(selectedRecord) : false;
  const tieneIntegridadSha256 = Boolean(
    selectedRecord && (selectedRecord.hashActual || selectedRecord.hashAnterior)
  );

  return (
    <div className="space-y-3 bg-[#FFFFFF] text-[#111827] text-[11px]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#111827] pb-3">
        <div>
          <h2 className="text-[14px] font-bold text-[#111827] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#111827]" strokeWidth={1.5} aria-hidden="true" />
            Libro de Auditoría Inmutable & Seguridad
          </h2>
          <p className="text-[11px] text-[#4B5563] mt-0.5">
            Trazabilidad dual: eventos operativos y cadena criptográfica SHA-256 con quién, cuándo, tabla, acción e IP.
          </p>
        </div>

        <button
          type="button"
          onClick={() => refetch()}
          aria-label="Actualizar eventos de auditoría"
          className="px-2.5 py-1 rounded-none bg-[#FFFFFF] border border-[#111827] hover:bg-[#F3F4F6] text-[#111827] text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5 text-[#111827]" strokeWidth={1.5} aria-hidden="true" />
          Actualizar Eventos
        </button>
      </div>

      {/* Filter */}
      <div className="bg-[#FFFFFF] border border-[#111827] rounded-none p-2.5 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
          <div className="relative min-w-[260px] flex-1 max-w-md">
            <Search
              className="w-3.5 h-3.5 text-[#4B5563] absolute left-2.5 top-1/2 -translate-y-1/2"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <input
              type="text"
              placeholder="Filtrar por tabla, acción, usuario o hash..."
              aria-label="Buscar eventos de auditoría por tabla, acción, usuario o hash"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-8 pr-2.5 py-1 bg-[#FFFFFF] border border-[#111827] rounded-none text-[11px] text-[#111827] placeholder-[#6B7280] focus:outline-none"
            />
          </div>

          <div
            role="group"
            aria-label="Filtrar por origen de auditoría"
            className="inline-flex items-center p-0.5 bg-[#FFFFFF] border border-[#111827] rounded-none gap-1"
          >
            {OPCIONES_ORIGEN.map((opcion) => {
              const activo = filtroOrigen === opcion.value;
              return (
                <button
                  key={opcion.value}
                  type="button"
                  aria-pressed={activo}
                  onClick={() => setFiltroOrigen(opcion.value)}
                  className={`px-2.5 py-1 rounded-none text-[11px] font-semibold cursor-pointer flex items-center gap-1.5 border ${
                    activo
                      ? 'bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border-[#111827]'
                      : 'bg-[#FFFFFF] text-[#111827] border-transparent hover:bg-[#F3F4F6]'
                  }`}
                >
                  {opcion.value === 'ENCADENADA' && (
                    <Link2 className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
                  )}
                  {opcion.value === 'OPERATIVA' && (
                    <Database className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
                  )}
                  {opcion.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="text-[11px] text-[#4B5563] shrink-0 tabular-nums">
          Registros mostrados: <strong className="text-[#111827]">{filtrados.length}</strong>
        </div>
      </div>

      {/* Table */}
      <div className="bg-[#FFFFFF] border border-[#111827] rounded-none overflow-x-auto">
        <table className="w-full text-[11px] text-left border-collapse bg-[#FFFFFF]">
          <thead className="bg-[#FFFFFF] text-[#111827] font-bold text-[10.5px] border-b border-[#111827]">
            <tr>
              <th className="py-1.5 px-3">Fecha y Hora</th>
              <th className="py-1.5 px-3">Origen</th>
              <th className="py-1.5 px-3">Usuario</th>
              <th className="py-1.5 px-3">Tabla Afectada</th>
              <th className="py-1.5 px-3 text-center">Acción</th>
              <th className="py-1.5 px-3 font-mono">IP Origen</th>
              <th className="py-1.5 px-3 text-center">Detalle</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E7EB]">
            {isLoading ? (
              <tr>
                <td colSpan={7} className="py-6 text-center text-[#4B5563] text-[11px]">
                  Cargando eventos de auditoría...
                </td>
              </tr>
            ) : filtrados.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-6 text-center text-[#4B5563] text-[11px]">
                  No hay registros de auditoría que coincidan con los filtros seleccionados.
                </td>
              </tr>
            ) : (
              filtrados.map((r) => {
                const encadenado = esOrigenEncadenado(r);
                return (
                  <tr key={r.id} className="bg-[#FFFFFF] hover:bg-[#F8FAFC] text-[11px]">
                    <td className="py-1.5 px-3 font-mono text-[#4B5563] whitespace-nowrap tabular-nums">
                      {formatearFechaHora(r.createdAt)}
                    </td>
                    <td className="py-1.5 px-3 whitespace-nowrap">
                      {encadenado ? (
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-none text-[10px] font-bold bg-[#FFFFFF] text-[#111827] border border-[#111827]"
                          title="Registro sellado en cadena criptográfica SHA-256"
                        >
                          <Link2 className="w-3 h-3 text-[#111827]" strokeWidth={1.5} aria-hidden="true" />
                          Encadenada SHA-256
                        </span>
                      ) : (
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-none text-[10px] font-semibold bg-[#FFFFFF] text-[#4B5563] border border-[#111827]"
                          title="Registro operativo estándar"
                        >
                          <Database className="w-3 h-3 text-[#4B5563]" strokeWidth={1.5} aria-hidden="true" />
                          Operativa
                        </span>
                      )}
                    </td>
                    <td className="py-1.5 px-3 font-semibold text-[#111827]">
                      {r.usuarioEmail || r.usuarioId || 'Sistema'}
                    </td>
                    <td className="py-1.5 px-3 font-mono text-[#111827] font-bold">
                      {r.tablaAfectada}
                    </td>
                    <td className="py-1.5 px-3 text-center">
                      <span
                        className={`px-2 py-0.5 rounded-none text-[10px] font-bold bg-[#FFFFFF] border ${
                          r.accion === 'ANULAR'
                            ? 'border-[#111827] text-[#B91C1C]'
                            : 'border-[#111827] text-[#111827]'
                        }`}
                      >
                        {r.accion}
                      </span>
                    </td>
                    <td className="py-1.5 px-3 font-mono text-[#4B5563] tabular-nums">
                      {r.direccionIp || '—'}
                    </td>
                    <td className="py-1.5 px-3 text-center">
                      <button
                        type="button"
                        onClick={() => abrirDetalle(r)}
                        aria-label={`Ver detalle de auditoría para ${r.tablaAfectada} (${r.accion})`}
                        className="p-1 rounded-none border border-transparent hover:border-[#111827] text-[#111827] hover:bg-[#F3F4F6] cursor-pointer"
                        title="Ver comparación de datos e integridad"
                      >
                        <Eye className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Modal Detalle JSON */}
      {selectedRecord && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="auditoria-modal-titulo"
          className="fixed inset-0 z-50 bg-[#111827]/50 flex items-center justify-center p-4"
        >
          <div className="bg-[#FFFFFF] rounded-none max-w-2xl w-full p-4 space-y-3 border border-[#111827] max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 border-b border-[#111827] pb-2.5">
              <div className="space-y-1">
                <h3
                  id="auditoria-modal-titulo"
                  className="font-bold text-[#111827] text-[12px] flex items-center gap-2 flex-wrap"
                >
                  <FileCode2 className="w-4 h-4 text-[#111827]" strokeWidth={1.5} aria-hidden="true" />
                  <span>
                    Auditoría: {selectedRecord.tablaAfectada} ({selectedRecord.accion})
                  </span>
                  {selectedEsEncadenado ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-none text-[10px] font-bold bg-[#FFFFFF] text-[#111827] border border-[#111827]">
                      <Link2 className="w-3 h-3 text-[#111827]" strokeWidth={1.5} aria-hidden="true" />
                      Encadenada SHA-256
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-none text-[10px] font-semibold bg-[#FFFFFF] text-[#4B5563] border border-[#111827]">
                      <Database className="w-3 h-3 text-[#4B5563]" strokeWidth={1.5} aria-hidden="true" />
                      Operativa
                    </span>
                  )}
                </h3>
                <p className="font-mono text-[10.5px] text-[#4B5563] tabular-nums">
                  {formatearFechaHora(selectedRecord.createdAt)} · Registro: {selectedRecord.registroId || '—'}
                </p>
              </div>

              <button
                type="button"
                onClick={cerrarDetalle}
                aria-label="Cerrar detalle de auditoría"
                className="p-1 rounded-none text-[#111827] hover:bg-[#F3F4F6] border border-transparent hover:border-[#111827] cursor-pointer"
              >
                <X className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
              </button>
            </div>

            {tieneIntegridadSha256 && (
              <section
                aria-label="Integridad criptográfica SHA-256"
                className="rounded-none border border-[#111827] bg-[#FFFFFF] p-3 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap border-b border-[#E5E7EB] pb-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#111827]">
                    <ShieldCheck className="w-4 h-4 text-[#111827]" strokeWidth={1.5} aria-hidden="true" />
                    <span>Integridad Criptográfica SHA-256</span>
                  </div>
                  <span className="text-[10.5px] font-medium text-[#4B5563]">
                    Origen encadenado verificado en libro inmutable
                  </span>
                </div>

                <div className="space-y-2 text-[11px]">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-semibold text-[#111827] text-[10.5px]">
                        Hash Actual (SHA-256):
                      </span>
                      {selectedRecord.hashActual && (
                        <button
                          type="button"
                          onClick={() => handleCopyHash('actual', selectedRecord.hashActual!)}
                          aria-label="Copiar hash actual SHA-256"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-none text-[10px] font-semibold bg-[#FFFFFF] border border-[#111827] text-[#111827] hover:bg-[#F3F4F6] cursor-pointer"
                        >
                          {copiedHash === 'actual' ? (
                            <>
                              <Check className="w-3 h-3 text-[#111827]" strokeWidth={1.5} aria-hidden="true" />
                              Copiado
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3 text-[#111827]" strokeWidth={1.5} aria-hidden="true" />
                              Copiar
                            </>
                          )}
                        </button>
                      )}
                    </div>
                    <code className="block w-full p-2 rounded-none bg-[#FFFFFF] border border-[#111827] font-mono text-[11px] text-[#111827] break-all select-all">
                      {selectedRecord.hashActual || '—'}
                    </code>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-semibold text-[#111827] text-[10.5px]">
                        Hash Anterior (SHA-256):
                      </span>
                      {selectedRecord.hashAnterior && (
                        <button
                          type="button"
                          onClick={() => handleCopyHash('anterior', selectedRecord.hashAnterior!)}
                          aria-label="Copiar hash anterior SHA-256"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-none text-[10px] font-semibold bg-[#FFFFFF] border border-[#111827] text-[#111827] hover:bg-[#F3F4F6] cursor-pointer"
                        >
                          {copiedHash === 'anterior' ? (
                            <>
                              <Check className="w-3 h-3 text-[#111827]" strokeWidth={1.5} aria-hidden="true" />
                              Copiado
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3 text-[#111827]" strokeWidth={1.5} aria-hidden="true" />
                              Copiar
                            </>
                          )}
                        </button>
                      )}
                    </div>
                    <code className="block w-full p-2 rounded-none bg-[#FFFFFF] border border-[#111827] font-mono text-[11px] text-[#4B5563] break-all select-all">
                      {selectedRecord.hashAnterior || 'Génesis (primer eslabón de la cadena)'}
                    </code>
                  </div>
                </div>
              </section>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px]">
              <div>
                <span className="font-bold text-[#111827] block mb-1">Datos Previos:</span>
                <pre className="p-2.5 bg-[#FFFFFF] rounded-none border border-[#111827] font-mono text-[11px] text-[#111827] overflow-auto max-h-56">
                  {selectedRecord.datosAnteriores
                    ? JSON.stringify(selectedRecord.datosAnteriores, null, 2)
                    : '(Ninguno)'}
                </pre>
              </div>
              <div>
                <span className="font-bold text-[#111827] block mb-1">Datos Nuevos:</span>
                <pre className="p-2.5 bg-[#FFFFFF] rounded-none border border-[#111827] font-mono text-[11px] text-[#111827] overflow-auto max-h-56">
                  {selectedRecord.datosNuevos
                    ? JSON.stringify(selectedRecord.datosNuevos, null, 2)
                    : '(Ninguno)'}
                </pre>
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-[#111827]">
              <button
                type="button"
                onClick={cerrarDetalle}
                className="px-3 py-1 bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF] border border-[#111827] font-semibold text-[11px] rounded-none cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
