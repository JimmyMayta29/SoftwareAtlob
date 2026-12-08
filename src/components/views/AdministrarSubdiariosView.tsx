import React, { useState, useEffect } from 'react';
import { 
  FolderPlus, 
  Settings2, 
  CheckCircle2, 
  XCircle, 
  Lock, 
  Trash2, 
  Edit3, 
  ShieldCheck, 
  AlertCircle, 
  RefreshCw,
  Building2,
  Landmark,
  BookOpen,
  X
} from 'lucide-react';
import { subdiariosApi, SubdiarioItem, TipoOperacionSubdiario } from '../../api/subdiariosApi';
import { useToast } from '../../context/ToastContext';

interface AdministrarSubdiariosViewProps {
  empresaId: string;
  usuarioRol?: string;
}

export const AdministrarSubdiariosView: React.FC<AdministrarSubdiariosViewProps> = ({
  empresaId,
  usuarioRol = 'ADMIN_ESTUDIO'
}) => {
  const { success, error, warning } = useToast();
  const [subdiarios, setSubdiarios] = useState<SubdiarioItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Modal Crear
  const [modalCrearOpen, setModalCrearOpen] = useState(false);
  const [nuevoCodigo, setNuevoCodigo] = useState('');
  const [nuevoNombre, setNuevoNombre] = useState('');
  const [nuevoTipo, setNuevoTipo] = useState<TipoOperacionSubdiario>('DIARIO');
  const [permiteManual, setPermiteManual] = useState(true);

  // Modal Editar
  const [subdiarioEditando, setSubdiarioEditando] = useState<SubdiarioItem | null>(null);
  const [editNombre, setEditNombre] = useState('');
  const [editActivo, setEditActivo] = useState(true);

  const esAdmin = usuarioRol === 'ADMIN_ESTUDIO' || usuarioRol === 'ADMINISTRADOR';

  const cargarSubdiarios = async () => {
    try {
      setLoading(true);
      const data = await subdiariosApi.listar(empresaId);
      setSubdiarios(data);
    } catch (err: any) {
      error(err.message || 'Error al cargar subdiarios');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    cargarSubdiarios();
  }, [empresaId]);

  const handleCrear = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!esAdmin) {
      error('Permiso denegado: solo el Administrador puede crear subdiarios.');
      return;
    }

    try {
      await subdiariosApi.crear(empresaId, {
        codigo: nuevoCodigo,
        nombre: nuevoNombre,
        tipoOperacion: nuevoTipo,
        permiteAsientoManual: permiteManual
      });
      success(`Subdiario ${nuevoCodigo} - ${nuevoNombre} creado exitosamente.`);
      setModalCrearOpen(false);
      setNuevoCodigo('');
      setNuevoNombre('');
      cargarSubdiarios();
    } catch (err: any) {
      error(err.message || 'Error al crear el subdiario.');
    }
  };

  const handleActualizar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subdiarioEditando) return;

    try {
      await subdiariosApi.actualizar(empresaId, subdiarioEditando.id, {
        nombre: editNombre,
        activo: editActivo
      });
      success(`Subdiario ${subdiarioEditando.codigo} actualizado con éxito.`);
      setSubdiarioEditando(null);
      cargarSubdiarios();
    } catch (err: any) {
      error(err.message || 'Error al actualizar subdiario.');
    }
  };

  const handleEliminar = async (sub: SubdiarioItem) => {
    if (sub.esSistema) {
      warning('Los subdiarios base del sistema no pueden ser eliminados.');
      return;
    }

    if (!window.confirm(`¿Está seguro de eliminar el subdiario ${sub.codigo} - ${sub.nombre}? Esta acción solo procederá si no tiene asientos contables registrados.`)) {
      return;
    }

    try {
      await subdiariosApi.eliminar(empresaId, sub.id);
      success(`Subdiario ${sub.codigo} eliminado correctamente.`);
      cargarSubdiarios();
    } catch (err: any) {
      error(err.message || 'No se pudo eliminar el subdiario.');
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#FFFFFF] text-[#1D1D1F] text-[11px]">
      {/* Cabecera */}
      <div className="bg-[#FFFFFF] border-b border-black/[0.08] p-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Settings2 className="w-4 h-4 text-[#1D1D1F]" strokeWidth={1.5} />
          <div>
            <h1 className="font-bold text-[#1D1D1F] text-[14px] tracking-tight">Administración de Subdiarios Contables</h1>
            <p className="text-[11px] text-[#6E6E73]">
              Catálogo oficial de libros auxiliares y subdiarios de la empresa conforme a normativa
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={cargarSubdiarios}
            className="px-2.5 py-1 bg-[#FFFFFF] border border-black/[0.10] hover:bg-black/[0.04] text-[#1D1D1F] font-semibold text-[11px] rounded-md flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#1D1D1F]" strokeWidth={1.5} />
            <span>Actualizar</span>
          </button>

          {esAdmin && (
            <button
              onClick={() => {
                // Sugerir siguiente código disponible >= 12
                const existentes = new Set(subdiarios.map(s => s.codigo));
                let sug = 12;
                while (existentes.has(String(sug).padStart(2, '0')) && sug < 99) sug++;
                setNuevoCodigo(String(sug).padStart(2, '0'));
                setModalCrearOpen(true);
              }}
              className="px-3 py-1 bg-[#1D1D1F] hover:bg-[#323236] text-[#FFFFFF] border border-[#1D1D1F] font-semibold text-[11px] rounded-md flex items-center gap-1.5 cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>Nuevo Subdiario</span>
            </button>
          )}
        </div>
      </div>

      {/* Tabla de Subdiarios */}
      <div className="flex-1 overflow-auto p-3">
        <div className="bg-[#FFFFFF] border border-black/[0.10] rounded-md overflow-hidden">
          <table className="w-full text-left border-collapse bg-[#FFFFFF]">
            <thead>
              <tr className="bg-[#FFFFFF] text-[#1D1D1F] text-[10.5px] font-bold border-b border-black/[0.08]">
                <th className="py-1.5 px-2.5 w-16 text-center">Código</th>
                <th className="py-1.5 px-2.5">Nombre del Subdiario</th>
                <th className="py-1.5 px-2.5 w-36">Tipo Operación</th>
                <th className="py-1.5 px-2.5 w-28 text-center">Asiento Manual</th>
                <th className="py-1.5 px-2.5 w-24 text-center">Origen</th>
                <th className="py-1.5 px-2.5 w-24 text-center">Estado</th>
                <th className="py-1.5 px-2.5 w-28 text-center">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB] text-[11px]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="text-center p-6 text-[#6E6E73]">
                    Cargando subdiarios contables...
                  </td>
                </tr>
              ) : subdiarios.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center p-6 text-[#6E6E73]">
                    No se encontraron subdiarios configurados.
                  </td>
                </tr>
              ) : (
                subdiarios.map((sub) => (
                  <tr key={sub.id} className="bg-[#FFFFFF] hover:bg-[#F8FAFC]">
                    <td className="py-1.5 px-2.5 font-mono font-bold text-center text-[#1D1D1F] tabular-nums">
                      {sub.codigo}
                    </td>
                    <td className="py-1.5 px-2.5 font-bold text-[#1D1D1F]">
                      {sub.nombre}
                    </td>
                    <td className="py-1.5 px-2.5">
                      <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-[#FFFFFF] text-[#1D1D1F] border border-black/[0.10]">
                        {sub.tipoOperacion}
                      </span>
                    </td>
                    <td className="py-1.5 px-2.5 text-center">
                      {sub.permiteAsientoManual ? (
                        <span className="inline-flex items-center gap-1 text-[#1D1D1F] font-bold">
                          <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.5} /> Sí
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[#6E6E73]">
                          <XCircle className="w-3.5 h-3.5" strokeWidth={1.5} /> No (Auto)
                        </span>
                      )}
                    </td>
                    <td className="py-1.5 px-2.5 text-center">
                      {sub.esSistema ? (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-[#FFFFFF] text-[#1D1D1F] border border-black/[0.10]">
                          <Lock className="w-3 h-3" strokeWidth={1.5} /> Sistema
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-[#FFFFFF] text-[#1D1D1F] border border-black/[0.10]">
                          Personalizado
                        </span>
                      )}
                    </td>
                    <td className="py-1.5 px-2.5 text-center">
                      {sub.activo ? (
                        <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-[#FFFFFF] text-[#1D1D1F] border border-black/[0.10]">
                          Activo
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-[#FFFFFF] text-[#6E6E73] border border-black/[0.10]">
                          Inactivo
                        </span>
                      )}
                    </td>
                    <td className="py-1.5 px-2.5 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        {esAdmin && (
                          <button
                            onClick={() => {
                              setSubdiarioEditando(sub);
                              setEditNombre(sub.nombre);
                              setEditActivo(sub.activo);
                            }}
                            className="p-1 bg-[#FFFFFF] hover:bg-black/[0.04] border border-black/[0.10] rounded-md text-[#1D1D1F] cursor-pointer"
                            title="Editar subdiario"
                          >
                            <Edit3 className="w-3.5 h-3.5" strokeWidth={1.5} />
                          </button>
                        )}
                        {esAdmin && !sub.esSistema && (
                          <button
                            onClick={() => handleEliminar(sub)}
                            className="p-1 bg-[#FFFFFF] hover:bg-[#FEF2F2] border border-black/[0.10] rounded-md text-[#B91C1C] cursor-pointer"
                            title="Eliminar (solo si no tiene asientos)"
                          >
                            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Crear Subdiario */}
      {modalCrearOpen && (
        <div className="ui-modal-overlay fixed inset-0 bg-black/35 backdrop-blur-[2px] flex items-center justify-center z-50 p-4">
          <div className="bg-[#FFFFFF] rounded-xl w-full max-w-md border border-black/[0.10] overflow-hidden">
            <div className="bg-[#FFFFFF] text-[#1D1D1F] border-b border-black/[0.08] px-3 py-2 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FolderPlus className="w-4 h-4 text-[#1D1D1F]" strokeWidth={1.5} />
                <h3 className="font-bold text-[12px]">Nuevo Subdiario Personalizado</h3>
              </div>
              <button
                onClick={() => setModalCrearOpen(false)}
                aria-label="Cerrar"
                className="text-[#1D1D1F] hover:bg-black/[0.04] p-1 rounded cursor-pointer"
              >
                <X className="w-4 h-4" strokeWidth={1.6} />
              </button>
            </div>

            <form onSubmit={handleCrear} className="p-3 space-y-3 text-[11px]">
              <div>
                <label className="block text-[11px] font-bold text-[#1D1D1F] mb-1">
                  Código de Subdiario (2 dígitos, 10 a 99) *
                </label>
                <input
                  type="text"
                  maxLength={2}
                  required
                  value={nuevoCodigo}
                  onChange={(e) => setNuevoCodigo(e.target.value.replace(/\D/g, ''))}
                  className="w-full font-mono text-[12px] font-bold bg-[#FFFFFF] border border-black/[0.10] rounded-md px-2.5 py-1 text-[#1D1D1F] focus:outline-none"
                  placeholder="12"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#1D1D1F] mb-1">
                  Nombre descriptivo del Subdiario *
                </label>
                <input
                  type="text"
                  required
                  value={nuevoNombre}
                  onChange={(e) => setNuevoNombre(e.target.value)}
                  className="w-full text-[11px] bg-[#FFFFFF] border border-black/[0.10] rounded-md px-2.5 py-1 text-[#1D1D1F] focus:outline-none"
                  placeholder="Ej: Banco BCP Cuenta Corriente MN"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#1D1D1F] mb-1">
                  Tipo de Operación *
                </label>
                <select
                  value={nuevoTipo}
                  onChange={(e) => {
                    const t = e.target.value as TipoOperacionSubdiario;
                    setNuevoTipo(t);
                    if (t === 'DIARIO' || t === 'PROVISIONES' || t === 'AJUSTES') {
                      setPermiteManual(true);
                    }
                  }}
                  className="w-full text-[11px] border border-black/[0.10] rounded-md px-2.5 py-1 text-[#1D1D1F] focus:outline-none bg-[#FFFFFF]"
                >
                  <option value="BANCO">BANCO (Cuentas corrientes / transferencias)</option>
                  <option value="CAJA">CAJA (Caja chica / ingresos / egresos)</option>
                  <option value="DIARIO">DIARIO (Asientos manuales libres)</option>
                  <option value="PROVISIONES">PROVISIONES (Provisiones varias)</option>
                  <option value="AJUSTES">AJUSTES (Ajustes de cierre / balance)</option>
                </select>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="chkManual"
                  checked={permiteManual}
                  onChange={(e) => setPermiteManual(e.target.checked)}
                  className="accent-[#111827]"
                />
                <label htmlFor="chkManual" className="text-[11px] text-[#1D1D1F] font-medium cursor-pointer">
                  Permite registro manual / voucher libre
                </label>
              </div>

              <div className="pt-2.5 border-t border-black/[0.08] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalCrearOpen(false)}
                  className="px-3 py-1 bg-[#FFFFFF] hover:bg-black/[0.04] text-[#1D1D1F] border border-black/[0.10] rounded-md text-[11px] font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-3 py-1 bg-[#1D1D1F] hover:bg-[#323236] text-[#FFFFFF] border border-[#1D1D1F] rounded-md text-[11px] font-semibold cursor-pointer"
                >
                  Crear Subdiario
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Editar Subdiario */}
      {subdiarioEditando && (
        <div className="ui-modal-overlay fixed inset-0 bg-black/35 backdrop-blur-[2px] flex items-center justify-center z-50 p-4">
          <div className="bg-[#FFFFFF] rounded-xl w-full max-w-md border border-black/[0.10] overflow-hidden">
            <div className="bg-[#FFFFFF] text-[#1D1D1F] border-b border-black/[0.08] px-3 py-2 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-[#1D1D1F]" strokeWidth={1.5} />
                <h3 className="font-bold text-[12px]">
                  Editar Subdiario {subdiarioEditando.codigo}
                </h3>
              </div>
              <button
                onClick={() => setSubdiarioEditando(null)}
                aria-label="Cerrar"
                className="text-[#1D1D1F] hover:bg-black/[0.04] p-1 rounded cursor-pointer"
              >
                <X className="w-4 h-4" strokeWidth={1.6} />
              </button>
            </div>

            <form onSubmit={handleActualizar} className="p-3 space-y-3 text-[11px]">
              <div>
                <label className="block text-[11px] font-bold text-[#1D1D1F] mb-1">
                  Código (Inmutable)
                </label>
                <input
                  type="text"
                  disabled
                  value={subdiarioEditando.codigo}
                  className="w-full font-mono text-[12px] font-bold bg-[#FFFFFF] border border-[#CBD5E1] rounded-md px-2.5 py-1 text-[#6E6E73] cursor-not-allowed"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#1D1D1F] mb-1">
                  Nombre descriptivo *
                </label>
                <input
                  type="text"
                  required
                  value={editNombre}
                  onChange={(e) => setEditNombre(e.target.value)}
                  className="w-full text-[11px] bg-[#FFFFFF] border border-black/[0.10] rounded-md px-2.5 py-1 text-[#1D1D1F] focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="chkActivo"
                  checked={editActivo}
                  onChange={(e) => setEditActivo(e.target.checked)}
                  className="accent-[#111827]"
                />
                <label htmlFor="chkActivo" className="text-[11px] text-[#1D1D1F] font-medium cursor-pointer">
                  Subdiario activo (permite operaciones en este período)
                </label>
              </div>

              <div className="pt-2.5 border-t border-black/[0.08] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSubdiarioEditando(null)}
                  className="px-3 py-1 bg-[#FFFFFF] hover:bg-black/[0.04] text-[#1D1D1F] border border-black/[0.10] rounded-md text-[11px] font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-3 py-1 bg-[#1D1D1F] hover:bg-[#323236] text-[#FFFFFF] border border-[#1D1D1F] rounded-md text-[11px] font-semibold cursor-pointer"
                >
                  Guardar Cambios
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

