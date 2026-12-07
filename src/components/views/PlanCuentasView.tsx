import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search, Sparkles, Plus, Trash2, PowerOff, CheckCircle2, AlertCircle } from 'lucide-react';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';
import { TablaDensa } from '../ui/TablaDensa';
import { VentanaModal } from '../ui/VentanaModal';
import { useToast } from '../../context/ToastContext';
import { useEmpresaPeriodo } from '../../context/EmpresaPeriodoContext';
import { pcgeApi, CuentaPCGEApi } from '../../api/pcgeApi';
import { PLAN_CONTABLE_PCGE } from '../../data/pcgeAccounts';

interface PlanCuentasViewProps {
  rolUsuario?: string;
  esAdmin?: boolean;
}

export const PlanCuentasView: React.FC<PlanCuentasViewProps> = ({
  rolUsuario = 'ADMINISTRADOR',
  esAdmin = true
}) => {
  const puedeEditar = esAdmin || rolUsuario === 'ADMIN_ESTUDIO' || rolUsuario === 'ADMINISTRADOR' || rolUsuario === 'ADMIN';
  const { success, warning, error: toastError } = useToast();
  const { empresaId } = useEmpresaPeriodo();

  const [busqueda, setBusqueda] = useState('');
  const [elementoFiltro, setElementoFiltro] = useState<string>('TODOS');
  const [incluirInactivas, setIncluirInactivas] = useState(true);
  const [soloPendientes, setSoloPendientes] = useState(false);
  const [modalNuevaOpen, setModalNuevaOpen] = useState(false);
  const [isCompletando, setIsCompletando] = useState(false);

  // Formulario nueva subcuenta
  const [codigo, setCodigo] = useState('');
  const [nombre, setNombre] = useState('');
  const [naturaleza, setNaturaleza] = useState<'DEUDORA' | 'ACREEDORA' | 'MIXTA'>('DEUDORA');
  const [clasificacionEeff, setClasificacionEeff] = useState<string>('ACTIVO_CORRIENTE');
  const [errorValidacion, setErrorValidacion] = useState<string | null>(null);

  // Consulta de cuentas desde la API
  const planQuery = useQuery({
    queryKey: ['plan-cuentas', empresaId, elementoFiltro, busqueda, incluirInactivas],
    queryFn: async () => {
      if (!empresaId) {
        return { ok: true, total: PLAN_CONTABLE_PCGE.length, cuentas: PLAN_CONTABLE_PCGE as any };
      }
      return pcgeApi.obtenerPlanCuentas(empresaId, {
        busqueda,
        elemento: elementoFiltro,
        incluirInactivas
      });
    },
    enabled: true
  });

  const cuentasBase: CuentaPCGEApi[] = (planQuery.data?.cuentas || PLAN_CONTABLE_PCGE as any) || [];
  const cuentas = soloPendientes
    ? cuentasBase.filter(c => (c as any).estadoClasificacion === 'PENDIENTE_CONTADOR')
    : cuentasBase;

  const handleCompletarPlan = async () => {
    if (!puedeEditar) {
      warning('Acceso denegado: solo Administradores pueden actualizar el catálogo del plan contable.', 'Seguridad');
      return;
    }
    if (!empresaId) {
      warning('Seleccione una empresa activa para completar su plan contable.', 'Empresa Requerida');
      return;
    }

    try {
      setIsCompletando(true);
      const res = await pcgeApi.completarPlanDesdeCatalogoBase(empresaId);
      if (res.ok) {
        success(res.mensaje, 'Catálogo Base PCGE');
        planQuery.refetch();
      }
    } catch (err: any) {
      toastError(err?.response?.data?.error || err.message, 'Error al Completar Plan');
    } finally {
      setIsCompletando(false);
    }
  };

  const handleGuardarSubcuenta = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorValidacion(null);
    if (!puedeEditar) {
      warning('Acceso denegado: permiso restringido a administradores.', 'Permiso Insuficiente');
      return;
    }
    if (!codigo.trim() || !nombre.trim()) {
      setErrorValidacion('Ingrese el código y la denominación de la subcuenta.');
      return;
    }
    if (!empresaId) {
      warning('Seleccione una empresa activa.', 'Empresa');
      return;
    }

    try {
      const res = await pcgeApi.crearSubcuenta(empresaId, {
        codigo: codigo.trim(),
        nombre: nombre.trim(),
        naturalezaSaldo: naturaleza,
        clasificacionEeff,
        esRegistro: true
      });
      if (res.ok) {
        success(`Subcuenta ${res.cuenta.codigo} - ${res.cuenta.nombre} registrada correctamente.`, 'Subcuenta Creada');
        setModalNuevaOpen(false);
        setCodigo('');
        setNombre('');
        planQuery.refetch();
      }
    } catch (err: any) {
      const msg = err?.response?.data?.error || err.message;
      setErrorValidacion(msg);
    }
  };

  const handleEliminarCuenta = async (c: CuentaPCGEApi) => {
    if (!puedeEditar) {
      warning('Acceso denegado: permiso restringido.', 'Permisos');
      return;
    }
    if (!empresaId) return;

    if (!confirm(`¿Está seguro de eliminar la cuenta ${c.codigo} - ${c.nombre}? Si tiene movimientos contables será rechazada.`)) {
      return;
    }

    try {
      const res = await pcgeApi.eliminarCuenta(empresaId, c.codigo);
      if (res.ok) {
        success(res.mensaje, 'Cuenta Eliminada');
        planQuery.refetch();
      }
    } catch (err: any) {
      const msg = err?.response?.data?.error || err.message;
      warning(msg, 'No se pudo eliminar');
    }
  };

  const handleToggleInactiva = async (c: CuentaPCGEApi) => {
    if (!puedeEditar) return;
    if (!empresaId) return;

    try {
      const nuevoEstado = !c.esInactiva;
      const res = await pcgeApi.marcarInactiva(empresaId, c.codigo, nuevoEstado);
      if (res.ok) {
        success(res.mensaje, 'Estado de Cuenta');
        planQuery.refetch();
      }
    } catch (err: any) {
      toastError(err?.response?.data?.error || err.message, 'Error');
    }
  };

  return (
    <div className="space-y-2 bg-[#FFFFFF] text-[#1D1D1F] text-[11px]">
      <BarraHerramientasLocal
        tituloModulo="Plan Contable General Empresarial (PCGE)"
        subtitulo={`${cuentas.length} cuentas en catálogo — ${puedeEditar ? 'Modo Administración' : 'Solo Consulta (Contador / Auditor)'}`}
        onNuevo={puedeEditar ? () => setModalNuevaOpen(true) : undefined}
        labelNuevo={puedeEditar ? "Nueva Subcuenta" : undefined}
        accionesExtra={
          puedeEditar ? (
            <button
              type="button"
              onClick={handleCompletarPlan}
              disabled={isCompletando}
              className="h-8 px-2.5 bg-[#FFFFFF] hover:bg-black/[0.04] text-[#1D1D1F] border border-black/[0.10] rounded-md text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer"
              title="Agrega las cuentas oficiales del catálogo base PCGE que falten en el plan de la empresa"
            >
              <Sparkles className="w-3 h-3 text-[#1D1D1F]" strokeWidth={1.5} />
              <span>{isCompletando ? 'Completando...' : 'Completar plan con el catálogo base'}</span>
            </button>
          ) : undefined
        }
        onExportar={() => success('Catálogo PCGE exportado.', 'Exportación')}
      />

      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#FFFFFF] border border-black/[0.10] rounded-md px-3 py-1.5">
        <div className="relative w-full max-w-md">
          <Search className="w-3.5 h-3.5 text-[#6E6E73] absolute left-2.5 top-2" strokeWidth={1.5} />
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Filtrar por código o denominación (ej. 1041, 191, 391, 701)..."
            className="w-full pl-8 pr-2 py-1 bg-[#FFFFFF] border border-black/[0.10] rounded-md text-[11px] text-[#1D1D1F] placeholder-[#6B7280] focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-3 text-[11px] flex-wrap">
          <label className="flex items-center gap-1.5 cursor-pointer text-[#1D1D1F] select-none">
            <input
              type="checkbox"
              checked={incluirInactivas}
              onChange={(e) => setIncluirInactivas(e.target.checked)}
              className="accent-[#111827]"
            />
            <span>Mostrar cuentas inactivas</span>
          </label>

          <label className="flex items-center gap-1.5 cursor-pointer text-[#1D1D1F] select-none font-semibold">
            <input
              type="checkbox"
              checked={soloPendientes}
              onChange={(e) => setSoloPendientes(e.target.checked)}
              className="accent-[#111827]"
            />
            <span>Pendientes del plan</span>
          </label>

          <div className="flex items-center gap-1 flex-wrap">
            <span className="text-[#6E6E73]">Elemento:</span>
            {['TODOS', '1', '2', '3', '4', '5', '6', '7', '8', '9'].map((el) => (
              <button
                key={el}
                type="button"
                onClick={() => setElementoFiltro(el)}
                className={`px-2 py-0.5 border rounded-md text-[11px] cursor-pointer ${
                  elementoFiltro === el
                    ? 'bg-[#1D1D1F] hover:bg-[#323236] text-[#FFFFFF] border-[#1D1D1F] font-semibold'
                    : 'bg-[#FFFFFF] text-[#1D1D1F] border-black/[0.10] hover:bg-black/[0.04]'
                }`}
              >
                {el === 'TODOS' ? 'Todos' : `El. ${el}`}
              </button>
            ))}
          </div>
        </div>
      </div>

      <TablaDensa
        datos={cuentas}
        rowKey={(c) => c.codigo}
        columnas={[
          {
            key: 'codigo',
            header: 'Código PCGE',
            width: '110px',
            render: (c) => (
              <div className="flex items-center gap-1.5">
                <span className="font-mono font-bold text-[#1D1D1F]">{c.codigo}</span>
                {c.esInactiva && (
                  <span className="px-1 py-0.5 bg-[#FFFFFF] text-[#6E6E73] border border-black/[0.10] text-[9px] rounded-md font-bold">INACTIVA</span>
                )}
              </div>
            )
          },
          {
            key: 'nombre',
            header: 'Denominación de la Cuenta Contable',
            render: (c) => (
              <div className="flex items-center gap-2">
                <span>{c.nombre}</span>
                {c.esCorrectora && (
                  <span className="px-1.5 py-0.5 bg-[#FFFFFF] text-[#B91C1C] border border-black/[0.10] text-[10px] rounded-md font-bold" title="Cuenta correctora del Activo con signo negativo">
                    Correctora (-)
                  </span>
                )}
                {(c as any).estadoClasificacion === 'PENDIENTE_CONTADOR' && (
                  <span className="px-1.5 py-0.5 bg-[#FFFFFF] text-[#1D1D1F] border border-black/[0.10] text-[10px] rounded-md font-bold" title="Clasificación pendiente de validación por el contador">
                    Pendiente Validación
                  </span>
                )}
              </div>
            )
          },
          {
            key: 'elemento',
            header: 'Elemento',
            width: '85px',
            align: 'center',
            render: (c) => <span className="tabular-nums">Elemento {c.elemento}</span>
          },
          {
            key: 'naturalezaSaldo',
            header: 'Naturaleza',
            width: '100px',
            align: 'center',
            render: (c) => (
              <span className="px-1.5 py-0.5 text-[10px] font-bold border border-black/[0.10] bg-[#FFFFFF] text-[#1D1D1F] rounded-md">
                {c.naturalezaSaldo || 'DEUDORA'}
              </span>
            )
          },
          {
            key: 'clasificacionEeff',
            header: 'Clasificación EE.FF.',
            width: '140px',
            render: (c) => (
              <span className="text-[11px] text-[#6E6E73] font-mono">
                {c.clasificacionEeff || 'NO_APLICA'}
              </span>
            )
          },
          {
            key: 'signoEeff',
            header: 'Signo',
            width: '65px',
            align: 'center',
            render: (c) => (
              <span className={`font-mono font-bold text-[11px] tabular-nums ${c.signoEeff === -1 ? 'text-[#B91C1C]' : 'text-[#1D1D1F]'}`}>
                {c.signoEeff === -1 ? '(-1)' : '(+1)'}
              </span>
            )
          },
          {
            key: 'acciones',
            header: 'Acciones',
            width: '90px',
            align: 'center',
            render: (c) => (
              puedeEditar ? (
                <div className="flex items-center justify-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleToggleInactiva(c)}
                    className="p-1 hover:bg-black/[0.04] rounded-md border border-transparent hover:border-black/25 text-[#1D1D1F] cursor-pointer"
                    title={c.esInactiva ? "Activar cuenta" : "Marcar como inactiva"}
                  >
                    <PowerOff className={`w-3.5 h-3.5 ${c.esInactiva ? 'text-[#1D1D1F]' : 'text-[#6E6E73]'}`} strokeWidth={1.5} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleEliminarCuenta(c)}
                    className="p-1 hover:bg-[#FEF2F2] rounded-md border border-transparent hover:border-black/25 text-[#B91C1C] cursor-pointer"
                    title="Eliminar cuenta (solo si no tiene movimientos)"
                  >
                    <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                  </button>
                </div>
              ) : null
            )
          }
        ]}
      />

      <VentanaModal
        isOpen={modalNuevaOpen}
        onClose={() => setModalNuevaOpen(false)}
        titulo="Registrar Subcuenta en el Plan Contable (PCGE)"
        ancho="md"
      >
        <form onSubmit={handleGuardarSubcuenta} className="space-y-3 text-[11px]">
          {errorValidacion && (
            <div className="p-2 rounded-md bg-[#FFFFFF] border border-[#B91C1C] text-[#B91C1C] text-[11px] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-[#B91C1C] shrink-0" strokeWidth={1.5} />
              <span>{errorValidacion}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-0.5">Código de Subcuenta (ej: 10411, 63211)</label>
              <input
                type="text"
                required
                value={codigo}
                onChange={(e) => setCodigo(e.target.value)}
                placeholder="Ej: 10411"
                className="w-full px-2 py-1 bg-[#FFFFFF] border border-black/[0.10] rounded-md font-mono text-[11px] text-[#1D1D1F] focus:outline-none"
              />
              <span className="text-[10px] text-[#6E6E73]">Debe tener una cuenta padre en el plan.</span>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-0.5">Naturaleza del Saldo</label>
              <select
                value={naturaleza}
                onChange={(e) => setNaturaleza(e.target.value as any)}
                className="w-full px-2 py-1 bg-[#FFFFFF] border border-black/[0.10] rounded-md text-[11px] text-[#1D1D1F] focus:outline-none"
              >
                <option value="DEUDORA">DEUDORA (Activo / Gasto)</option>
                <option value="ACREEDORA">ACREEDORA (Pasivo / Patrimonio / Ingreso)</option>
                <option value="MIXTA">MIXTA (Liquidación / Cierre)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-0.5">Denominación Oficial</label>
            <input
              type="text"
              required
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Ej: Cuentas corrientes operativas en moneda nacional"
              className="w-full px-2 py-1 bg-[#FFFFFF] border border-black/[0.10] rounded-md text-[11px] text-[#1D1D1F] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-0.5">Clasificación Estados Financieros</label>
            <select
              value={clasificacionEeff}
              onChange={(e) => setClasificacionEeff(e.target.value)}
              className="w-full px-2 py-1 bg-[#FFFFFF] border border-black/[0.10] rounded-md text-[11px] text-[#1D1D1F] focus:outline-none"
            >
              <option value="ACTIVO_CORRIENTE">ACTIVO_CORRIENTE</option>
              <option value="ACTIVO_NO_CORRIENTE">ACTIVO_NO_CORRIENTE</option>
              <option value="PASIVO_CORRIENTE">PASIVO_CORRIENTE</option>
              <option value="PASIVO_NO_CORRIENTE">PASIVO_NO_CORRIENTE</option>
              <option value="PATRIMONIO">PATRIMONIO</option>
              <option value="GASTO">GASTO (Resultados)</option>
              <option value="COSTO">COSTO (Producción / Venta)</option>
              <option value="NO_APLICA">NO_APLICA</option>
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-black/[0.08]">
            <button
              type="button"
              onClick={() => setModalNuevaOpen(false)}
              className="px-3 py-1 bg-[#FFFFFF] hover:bg-black/[0.04] text-[#1D1D1F] border border-black/[0.10] rounded-md text-[11px] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-3 py-1 bg-[#1D1D1F] hover:bg-[#323236] text-[#FFFFFF] border border-[#1D1D1F] rounded-md text-[11px] font-semibold cursor-pointer"
            >
              Guardar Subcuenta
            </button>
          </div>
        </form>
      </VentanaModal>
    </div>
  );
};
