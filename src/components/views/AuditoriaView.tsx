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
    <div className="space-y-4 bg-[#FFFFFF] text-[#1D1D1F] text-[12px]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-black/[0.08] pb-3.5">
        <div>
          <h2 className="text-[16px] font-semibold text-[#1D1D1F] tracking-tight flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#1D1D1F]" strokeWidth={1.5} aria-hidden="true" />
            Libro de Auditoría Inmutable & Seguridad
          </h2>
          <p className="text-[12px] text-[#6E6E73] mt-0.5">
            Trazabilidad dual: eventos operativos y cadena criptográfica SHA-256 con quién, cuándo, tabla, acción e IP.
          </p>
        </div>

        <button
          type="button"
          onClick={() => refetch()}
          aria-label="Actualizar eventos de auditoría"
          className="bg-[#1D1D1F] hover:bg-[#323236] text-white font-medium py-2 px-3.5 rounded-md text-[12px] flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
          Actualizar Eventos
        </button>
      </div>

      {/* Filter */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-black/[0.08] pb-1">
        <div className="flex flex-col sm:flex-row sm:items-center gap-5 flex-1">
          <div
            role="group"
            aria-label="Filtrar por origen de auditoría"
            className="inline-flex items-center gap-5"
          >
            {OPCIONES_ORIGEN.map((opcion) => {
              const activo = filtroOrigen === opcion.value;
              return (
                <button
                  key={opcion.value}
                  type="button"
                  aria-pressed={activo}
                  onClick={() => setFiltroOrigen(opcion.value)}
                  className={`relative bg-transparent border-0 py-2.5 text-[12px] cursor-pointer flex items-center gap-1.5 transition-colors ${
                    activo
                      ? 'font-medium text-[#1D1D1F]'
                      : 'font-normal text-[#6E6E73] hover:text-[#1D1D1F]'
                  }`}
                >
                  {opcion.value === 'ENCADENADA' && (
                    <Link2 className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
                  )}
                  {opcion.value === 'OPERATIVA' && (
                    <Database className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
                  )}
                  {opcion.label}
                  {activo && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute left-0 right-0 bottom-0 h-[1.5px] bg-[#1D1D1F]"
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="relative min-w-[260px] flex-1 max-w-md pb-1.5 sm:pb-1">
            <Search
              className="w-3.5 h-3.5 text-[#6E6E73] absolute left-3 top-1/2 -translate-y-1/2"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <input
              type="text"
              placeholder="Filtrar por tabla, acción, usuario o hash..."
              aria-label="Buscar eventos de auditoría por tabla, acción, usuario o hash"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 bg-[#FFFFFF] border border-black/[0.10] rounded-md text-[12px] text-[#1D1D1F] placeholder-[#6E6E73] focus:outline-none focus:border-black/[0.30]"
            />
          </div>
        </div>

        <div className="text-[12px] text-[#6E6E73] shrink-0 tabular-nums pb-1.5 sm:pb-1">
          Registros mostrados: <strong className="font-medium text-[#1D1D1F]">{filtrados.length}</strong>
        </div>
      </div>

      {/* Table */}
      <div className="bg-[#FFFFFF] border border-black/[0.08] rounded-lg overflow-x-auto">
        <table className="w-full text-[12px] text-left border-collapse bg-[#FFFFFF]">
          <thead className="bg-[#FFFFFF] text-[#6E6E73] font-medium text-[11px] border-b border-black/[0.08]">
            <tr>
              <th className="py-2.5 px-3 font-medium">Fecha y Hora</th>
              <th className="py-2.5 px-3 font-medium">Origen</th>
              <th className="py-2.5 px-3 font-medium">Usuario</th>
              <th className="py-2.5 px-3 font-medium">Tabla Afectada</th>
              <th className="py-2.5 px-3 text-center font-medium">Acción</th>
              <th className="py-2.5 px-3 font-mono font-medium">IP Origen</th>
              <th className="py-2.5 px-3 text-center font-medium">Detalle</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-[#6E6E73] text-[12px]">
                  Cargando eventos de auditoría...
                </td>
              </tr>
            ) : filtrados.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-[#6E6E73] text-[12px]">
                  No hay registros de auditoría que coincidan con los filtros seleccionados.
                </td>
              </tr>
            ) : (
              filtrados.map((r) => {
                const encadenado = esOrigenEncadenado(r);
                return (
                  <tr key={r.id} className="bg-[#FFFFFF] border-b border-black/[0.06] hover:bg-black/[0.025] transition-colors text-[12px]">
                    <td className="py-2.5 px-3 font-mono text-[#6E6E73] whitespace-nowrap tabular-nums">
                      {formatearFechaHora(r.createdAt)}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      {encadenado ? (
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-black/[0.04] text-[#1D1D1F] border border-black/[0.08]"
                          title="Registro sellado en cadena criptográfica SHA-256"
                        >
                          <Link2 className="w-3 h-3 text-[#1D1D1F]" strokeWidth={1.5} aria-hidden="true" />
                          Encadenada SHA-256
                        </span>
                      ) : (
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-normal bg-transparent text-[#6E6E73] border border-black/[0.08]"
                          title="Registro operativo estándar"
                        >
                          <Database className="w-3 h-3 text-[#6E6E73]" strokeWidth={1.5} aria-hidden="true" />
                          Operativa
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-[#1D1D1F]">
                      {r.usuarioEmail || r.usuarioId || 'Sistema'}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[#1D1D1F] font-medium">
                      {r.tablaAfectada}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-medium border ${
                          r.accion === 'ANULAR'
                            ? 'bg-[#FEF2F2] border-[#EF4444]/25 text-[#B91C1C]'
                            : 'bg-black/[0.04] border-black/[0.08] text-[#1D1D1F]'
                        }`}
                      >
                        {r.accion}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[#6E6E73] tabular-nums">
                      {r.direccionIp || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <button
                        type="button"
                        onClick={() => abrirDetalle(r)}
                        aria-label={`Ver detalle de auditoría para ${r.tablaAfectada} (${r.accion})`}
                        className="p-2 rounded-md border border-transparent hover:border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] transition-colors cursor-pointer"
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
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
        >
          <div className="bg-[#FFFFFF] rounded-lg max-w-2xl w-full p-5 space-y-4 border border-black/[0.10] shadow-lg max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 border-b border-black/[0.08] pb-3">
              <div className="space-y-1">
                <h3
                  id="auditoria-modal-titulo"
                  className="font-semibold text-[#1D1D1F] text-[14px] flex items-center gap-2 flex-wrap"
                >
                  <FileCode2 className="w-4 h-4 text-[#1D1D1F]" strokeWidth={1.5} aria-hidden="true" />
                  <span>
                    Auditoría: {selectedRecord.tablaAfectada} ({selectedRecord.accion})
                  </span>
                  {selectedEsEncadenado ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium bg-black/[0.04] text-[#1D1D1F] border border-black/[0.08]">
                      <Link2 className="w-3 h-3 text-[#1D1D1F]" strokeWidth={1.5} aria-hidden="true" />
                      Encadenada SHA-256
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-normal bg-transparent text-[#6E6E73] border border-black/[0.08]">
                      <Database className="w-3 h-3 text-[#6E6E73]" strokeWidth={1.5} aria-hidden="true" />
                      Operativa
                    </span>
                  )}
                </h3>
                <p className="font-mono text-[11px] text-[#6E6E73] tabular-nums">
                  {formatearFechaHora(selectedRecord.createdAt)} · Registro: {selectedRecord.registroId || '—'}
                </p>
              </div>

              <button
                type="button"
                onClick={cerrarDetalle}
                aria-label="Cerrar detalle de auditoría"
                className="p-1.5 rounded-md text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-black/[0.04] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
              </button>
            </div>

            {tieneIntegridadSha256 && (
              <section
                aria-label="Integridad criptográfica SHA-256"
                className="rounded-lg border border-black/[0.08] bg-[#FAFAFB] p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap border-b border-black/[0.06] pb-2">
                  <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#1D1D1F]">
                    <ShieldCheck className="w-4 h-4 text-[#1D1D1F]" strokeWidth={1.5} aria-hidden="true" />
                    <span>Integridad Criptográfica SHA-256</span>
                  </div>
                  <span className="text-[11px] font-normal text-[#6E6E73]">
                    Origen encadenado verificado en libro inmutable
                  </span>
                </div>

                <div className="space-y-2.5 text-[11px]">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-medium text-[#1D1D1F] text-[11px]">
                        Hash Actual (SHA-256):
                      </span>
                      {selectedRecord.hashActual && (
                        <button
                          type="button"
                          onClick={() => handleCopyHash('actual', selectedRecord.hashActual!)}
                          aria-label="Copiar hash actual SHA-256"
                          className="inline-flex items-center gap-1 bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] font-normal py-1.5 px-2.5 rounded-md text-[11px] cursor-pointer"
                        >
                          {copiedHash === 'actual' ? (
                            <>
                              <Check className="w-3 h-3 text-[#1D1D1F]" strokeWidth={1.5} aria-hidden="true" />
                              Copiado
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3 text-[#6E6E73]" strokeWidth={1.5} aria-hidden="true" />
                              Copiar
                            </>
                          )}
                        </button>
                      )}
                    </div>
                    <code className="block w-full p-2.5 rounded-md bg-[#FFFFFF] border border-black/[0.08] font-mono text-[11px] text-[#1D1D1F] break-all select-all">
                      {selectedRecord.hashActual || '—'}
                    </code>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-medium text-[#1D1D1F] text-[11px]">
                        Hash Anterior (SHA-256):
                      </span>
                      {selectedRecord.hashAnterior && (
                        <button
                          type="button"
                          onClick={() => handleCopyHash('anterior', selectedRecord.hashAnterior!)}
                          aria-label="Copiar hash anterior SHA-256"
                          className="inline-flex items-center gap-1 bg-transparent border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] font-normal py-1.5 px-2.5 rounded-md text-[11px] cursor-pointer"
                        >
                          {copiedHash === 'anterior' ? (
                            <>
                              <Check className="w-3 h-3 text-[#1D1D1F]" strokeWidth={1.5} aria-hidden="true" />
                              Copiado
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3 text-[#6E6E73]" strokeWidth={1.5} aria-hidden="true" />
                              Copiar
                            </>
                          )}
                        </button>
                      )}
                    </div>
                    <code className="block w-full p-2.5 rounded-md bg-[#FFFFFF] border border-black/[0.08] font-mono text-[11px] text-[#6E6E73] break-all select-all">
                      {selectedRecord.hashAnterior || 'Génesis (primer eslabón de la cadena)'}
                    </code>
                  </div>
                </div>
              </section>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px]">
              <div>
                <span className="font-medium text-[#1D1D1F] block mb-1">Datos Previos:</span>
                <pre className="p-3 bg-[#FAFAFB] rounded-md border border-black/[0.08] font-mono text-[11px] text-[#1D1D1F] overflow-auto max-h-56">
                  {selectedRecord.datosAnteriores
                    ? JSON.stringify(selectedRecord.datosAnteriores, null, 2)
                    : '(Ninguno)'}
                </pre>
              </div>
              <div>
                <span className="font-medium text-[#1D1D1F] block mb-1">Datos Nuevos:</span>
                <pre className="p-3 bg-[#FAFAFB] rounded-md border border-black/[0.08] font-mono text-[11px] text-[#1D1D1F] overflow-auto max-h-56">
                  {selectedRecord.datosNuevos
                    ? JSON.stringify(selectedRecord.datosNuevos, null, 2)
                    : '(Ninguno)'}
                </pre>
              </div>
            </div>

            <div className="flex justify-end pt-3 border-t border-black/[0.08]">
              <button
                type="button"
                onClick={cerrarDetalle}
                className="bg-[#1D1D1F] hover:bg-[#323236] text-white font-medium py-2 px-3.5 rounded-md text-[12px] cursor-pointer"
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
