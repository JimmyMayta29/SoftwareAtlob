import { usePaginaRegistro } from '../ui/PaginasRegistro';
import {useGuia} from '../guia/Guia';
import { TABLA_10_TIPO_COMPROBANTE } from '../../data/sunatCatalogos';
import { SelectorEmergente } from '../ui/SelectorEmergente';
import {importeComprobanteSoles} from '../../utils/importesComprobante';
import {useQuery} from '@tanstack/react-query';
import {asientosApi} from '../../api/asientosApi';
import React, { useState, useMemo, useEffect } from 'react';
import {
  FileSpreadsheet,
  Search,
  FileText,
  RefreshCw,
  Calendar,
  Eye,
  Ban,
  RotateCcw,
} from 'lucide-react';
import { EmpresaCliente } from '../../types';
import {
  useComprasList,
  useVentasList,
  useRegistroComprasLibro,
  useRegistroVentasLibro,
  useAnularCompra,
  useAnularVenta,
} from '../../hooks/useOperaciones';
import { useAsientosList, useAnularAsiento } from '../../hooks/useAsientos';
import { useHonorarios } from '../../hooks/useTesoreriaPlanilla';
import { subdiariosApi, SubdiarioItem } from '../../api/subdiariosApi';
import { obtenerRangoMesPeriodo } from '../../utils/periodoFecha';
import {
  construirDefinicionRegistroComprasEstandar,
  construirDefinicionRegistroVentasEstandar,
  construirDefinicionLibroDiarioEstandar,
  construirDefinicionVoucherContableEstandar,
  EstandarReportDefinition,
} from '../../services/reports/formato_estandar/formatoEstandarEngine';
import { VisorReporteModal } from '../modals/VisorReporteModal';
import { AvisoBanner } from '../ui/AvisoBanner';
import { PestanasTexto } from '../ui/PestanasTexto';
import { VentanaModal } from '../ui/VentanaModal';
import { useToast } from '../../context/ToastContext';

interface CentroReportesViewProps {
  empresa: EmpresaCliente;
  periodo: string;
  isPeriodoCerrado?: boolean;
}

type TipoReporte = 'COMPRAS' | 'VENTAS' | 'ASIENTOS' | 'HONORARIOS';
type AlcanceTemporal = 'MENSUAL' | 'ACUMULADO' | 'RANGO';

function formatearFechaCorta(valor?: string | null): string {
  if (!valor) return '-';
  return String(valor).slice(0, 10);
}

function normalizarPeriodoValido(periodo: string): string {
  if (/^\d{4}-(0[1-9]|1[0-2])$/.test(periodo)) return periodo;
  const anio = periodo?.split('-')?.[0] || String(new Date().getFullYear());
  return `${anio}-09`;
}

export const CentroReportesView: React.FC<CentroReportesViewProps> = ({
  empresa,
  periodo,
  isPeriodoCerrado = false,
}) => {
  const { success, error, warning } = useToast();
  const {destino}=useGuia();
  const [tipoReporte,setTipoReporte]=useState<TipoReporte>(destino==='VENTAS'||destino==='HONORARIOS'?destino:'COMPRAS');
  const [alcance, setAlcance] = useState<AlcanceTemporal>('MENSUAL');
  const [mesSeleccionado, setMesSeleccionado] = useState<string>(() => normalizarPeriodoValido(periodo));

  const rangoInicial = useMemo(() => obtenerRangoMesPeriodo(normalizarPeriodoValido(periodo)), [periodo]);
  const [fechaDesde, setFechaDesde] = useState<string>(rangoInicial.fechaInicio);
  const [fechaHasta, setFechaHasta] = useState<string>(rangoInicial.fechaFin);

  // Filtros de verificación
  const [busqueda, setBusqueda] = useState('');
  const [filtroEstado, setFiltroEstado] = useState<string>('TODOS');
  const [filtroTipoDoc, setFiltroTipoDoc] = useState<string>('TODOS');
  const [filtroSubdiario, setFiltroSubdiario] = useState<string>('TODOS');
  const [subdiarios, setSubdiarios] = useState<SubdiarioItem[]>([]);

  // Modales de visor y anulación
  const [definicionReporte, setDefinicionReporte] = useState<EstandarReportDefinition | null>(null);
  const [modalAnular, setModalAnular] = useState<{
    abierto: boolean;
    tipo: 'COMPRA' | 'VENTA';
    id: string;
    serieNumero: string;
    motivo: string;
  }>({ abierto: false, tipo: 'COMPRA', id: '', serieNumero: '', motivo: 'Error en registro de comprobante' });

  useEffect(() => {
    const mesNorm = normalizarPeriodoValido(periodo);
    setMesSeleccionado(mesNorm);
    const r = obtenerRangoMesPeriodo(mesNorm);
    setFechaDesde(r.fechaInicio);
    setFechaHasta(r.fechaFin);
  }, [periodo]);

  useEffect(() => {
    if (!empresa?.id) return;
    subdiariosApi
      .listar(empresa.id, { soloActivos: true })
      .then((res) => setSubdiarios(Array.isArray(res) ? res : []))
      .catch(() => setSubdiarios([]));
  }, [empresa?.id]);

  // Rango efectivo calculado según el alcance elegido (Mensual / Acumulado / Rango)
  const rangoEfectivo = useMemo(() => {
    const mesValido = normalizarPeriodoValido(mesSeleccionado);
    const anio = mesValido.slice(0, 4);
    const rMes = obtenerRangoMesPeriodo(mesValido);

    if (alcance === 'MENSUAL') {
      return {
        inicio: rMes.fechaInicio,
        fin: rMes.fechaFin,
        etiqueta: mesValido,
        descripcion: `Mensual (${mesValido})`,
      };
    }
    if (alcance === 'ACUMULADO') {
      return {
        inicio: `${anio}-01-01`,
        fin: rMes.fechaFin,
        etiqueta: `Acumulado ${anio}-01 a ${mesValido}`,
        descripcion: `Acumulado Ene–${mesValido.slice(5)} ${anio}`,
      };
    }
    const ini = fechaDesde || rMes.fechaInicio;
    const fin = fechaHasta || rMes.fechaFin;
    return {
      inicio: ini,
      fin,
      etiqueta: `${ini} al ${fin}`,
      descripcion: `Rango del ${ini} al ${fin}`,
    };
  }, [alcance, mesSeleccionado, fechaDesde, fechaHasta]);

  // Consultas reales al backend según la pestaña activa
  const comprasQuery = useComprasList(tipoReporte==='COMPRAS'?empresa.id:'', {
    completo:true,
    ...(alcance === 'MENSUAL'
      ? { periodoId: normalizarPeriodoValido(mesSeleccionado) }
      : { fechaDesde: rangoEfectivo.inicio, fechaHasta: rangoEfectivo.fin }),
  });

  const ventasQuery = useVentasList(tipoReporte==='VENTAS'?empresa.id:'', {
    completo:true,
    ...(alcance === 'MENSUAL'
      ? { periodoId: normalizarPeriodoValido(mesSeleccionado) }
      : { fechaDesde: rangoEfectivo.inicio, fechaHasta: rangoEfectivo.fin }),
  });

  const libroComprasCuadre = useRegistroComprasLibro(
    tipoReporte==='COMPRAS'?empresa.id:'',
    alcance === 'MENSUAL' ? normalizarPeriodoValido(mesSeleccionado) : ''
  );
  const libroVentasCuadre = useRegistroVentasLibro(
    tipoReporte==='VENTAS'?empresa.id:'',
    alcance === 'MENSUAL' ? normalizarPeriodoValido(mesSeleccionado) : ''
  );

  const asientosQuery=useQuery({enabled:tipoReporte==='ASIENTOS'&&!!empresa.id,queryKey:['asientos',empresa.id,'reporte-completo',rangoEfectivo.inicio,rangoEfectivo.fin],queryFn:async()=>{
    const meses:string[]=[];let mes=rangoEfectivo.inicio.slice(0,7);const fin=rangoEfectivo.fin.slice(0,7);
    while(mes<=fin){meses.push(mes);if(meses.length>120)throw new Error('Seleccione un rango de hasta diez años.');const [a,m]=mes.split('-').map(Number);mes=m===12?(a+1)+'-01':a+'-'+String(m+1).padStart(2,'0');}
    const items:Awaited<ReturnType<typeof asientosApi.obtenerLibroDiario>>['asientos']=[];
    for(let i=0;i<meses.length;i+=2){
      const libros=await Promise.all(meses.slice(i,i+2).map(periodo=>asientosApi.obtenerLibroDiario(empresa.id,{periodo})));
      for(const libro of libros)for(const asiento of libro.asientos)items.push(asiento);
    }
    return {items};
  }});
  const honorariosQuery = useHonorarios(tipoReporte==='HONORARIOS'?empresa.id:'');

  const anularCompraMutation = useAnularCompra(empresa.id);
  const anularVentaMutation = useAnularVenta(empresa.id);
  const anularAsientoMutation = useAnularAsiento(empresa.id);

  // Datos filtrados por rango exacto + filtros locales
  const comprasFiltradas = useMemo(() => {
    const raw: any = comprasQuery.data;
    const items = Array.isArray(raw) ? raw : Array.isArray(raw?.items) ? raw.items : [];
    return items.filter((c: any) => {
      const f = formatearFechaCorta(c.fechaContable || c.fechaEmision);
      if (alcance !== 'MENSUAL' && f !== '-' && (f < rangoEfectivo.inicio || f > rangoEfectivo.fin)) {
        return false;
      }
      if (filtroTipoDoc !== 'TODOS' && c.tipoComprobante !== filtroTipoDoc) return false;
      if (filtroEstado !== 'TODOS' && c.estado !== filtroEstado) return false;
      if (busqueda.trim()) {
        const q = busqueda.toLowerCase().trim();
        return (
          (c.proveedorNombre || '').toLowerCase().includes(q) ||
          (c.proveedorRuc || '').includes(q) ||
          `${c.serie}-${c.numero}`.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [comprasQuery.data, alcance, rangoEfectivo, filtroTipoDoc, filtroEstado, busqueda]);

  const ventasFiltradas = useMemo(() => {
    const raw: any = ventasQuery.data;
    const items = Array.isArray(raw) ? raw : Array.isArray(raw?.items) ? raw.items : [];
    return items.filter((v: any) => {
      const f = formatearFechaCorta(v.fechaContable || v.fechaEmision);
      if (alcance !== 'MENSUAL' && f !== '-' && (f < rangoEfectivo.inicio || f > rangoEfectivo.fin)) {
        return false;
      }
      if (filtroTipoDoc !== 'TODOS' && v.tipoComprobante !== filtroTipoDoc) return false;
      if (filtroEstado !== 'TODOS' && v.estado !== filtroEstado) return false;
      if (busqueda.trim()) {
        const q = busqueda.toLowerCase().trim();
        return (
          (v.clienteNombre || '').toLowerCase().includes(q) ||
          (v.clienteRuc || '').includes(q) ||
          `${v.serie}-${v.numero}`.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [ventasQuery.data, alcance, rangoEfectivo, filtroTipoDoc, filtroEstado, busqueda]);

  const asientosFiltrados = useMemo(() => {
    const raw: any = asientosQuery.data;
    const lista = Array.isArray(raw) ? raw : Array.isArray(raw?.data) ? raw.data : Array.isArray(raw?.items) ? raw.items : [];
    return lista.filter((a: any) => {
      const f = formatearFechaCorta(a.fechaContable || a.fecha);
      if (f !== '-' && (f < rangoEfectivo.inicio || f > rangoEfectivo.fin)) {
        return false;
      }
      const subCod = String(a.subdiarioCodigo || a.subdiario || a.subdiarioId || '')
        .replace(/^sub-/, '')
        .padStart(2, '0');
      if (filtroSubdiario !== 'TODOS' && subCod !== filtroSubdiario) return false;
      if (filtroEstado !== 'TODOS' && a.estado !== filtroEstado) return false;
      if (busqueda.trim()) {
        const q = busqueda.toLowerCase().trim();
        return (
          String(a.asientoNumero || a.numero || a.numeroAsiento || '').toLowerCase().includes(q) ||
          String(a.glosa || a.glosaGeneral || '').toLowerCase().includes(q) ||
          String(a.cuo || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [asientosQuery.data, rangoEfectivo, filtroSubdiario, filtroEstado, busqueda]);

  const honorariosFiltrados = useMemo(() => {
    const raw: any = honorariosQuery.data;
    const lista = Array.isArray(raw) ? raw : Array.isArray(raw?.items) ? raw.items : Array.isArray(raw?.data) ? raw.data : [];
    return lista.filter((h: any) => {
      const f = formatearFechaCorta(h.fechaEmision || h.fecha);
      if (f !== '-' && (f < rangoEfectivo.inicio || f > rangoEfectivo.fin)) {
        return false;
      }
      if (filtroEstado !== 'TODOS' && h.estado !== filtroEstado) return false;
      if (busqueda.trim()) {
        const q = busqueda.toLowerCase().trim();
        return (
          String(h.proveedorNombre || h.razonSocialEmisor || '').toLowerCase().includes(q) ||
          String(h.proveedorRuc || h.rucEmisor || '').includes(q) ||
          `${h.serie || ''}-${h.numero || ''}`.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [honorariosQuery.data, rangoEfectivo, filtroEstado, busqueda]);

  // Totales por tipo de reporte
  const totalesCompras = useMemo(() => {
    return comprasFiltradas.reduce(
      (acc: { base: number; igv: number; total: number }, c: any) => {
        if (c.estado !== 'REGISTRADO') return acc;
        acc.base += importeComprobanteSoles(c,Number(c.baseGravada || 0));
        acc.igv += importeComprobanteSoles(c,Number(c.igv || 0));
        acc.total += importeComprobanteSoles(c,Number(c.total || 0));
        return acc;
      },
      { base: 0, igv: 0, total: 0 }
    );
  }, [comprasFiltradas]);

  const totalesVentas = useMemo(() => {
    return ventasFiltradas.reduce(
      (acc: { base: number; igv: number; total: number }, v: any) => {
        if (v.estado !== 'REGISTRADO') return acc;
        acc.base += importeComprobanteSoles(v,Number(v.baseGravada || 0));
        acc.igv += importeComprobanteSoles(v,Number(v.igv || 0));
        acc.total += importeComprobanteSoles(v,Number(v.total || 0));
        return acc;
      },
      { base: 0, igv: 0, total: 0 }
    );
  }, [ventasFiltradas]);

  const totalesAsientos = useMemo(() => {
    return asientosFiltrados.reduce(
      (acc: { debe: number; haber: number }, a: any) => {
        if (a.estado === 'ANULADO') return acc;
        acc.debe += Number(a.totalDebe || 0);
        acc.haber += Number(a.totalHaber || 0);
        return acc;
      },
      { debe: 0, haber: 0 }
    );
  }, [asientosFiltrados]);

  const totalesHonorarios = useMemo(() => {
    return honorariosFiltrados.reduce(
      (acc: { bruto: number; retencion: number; neto: number }, h: any) => {
        if (h.estado === 'ANULADO') return acc;
        const bruto = Number(h.montoTotal || h.importeBruto || 0);
        const ret = Number(h.montoRetencion || h.retencion || 0);
        acc.bruto += bruto;
        acc.retencion += ret;
        acc.neto += Number(h.montoNeto || bruto - ret);
        return acc;
      },
      { bruto: 0, retencion: 0, neto: 0 }
    );
  }, [honorariosFiltrados]);

  const refrescarTodo = () => {
    if(tipoReporte==='COMPRAS'){
      void comprasQuery.refetch();
      if(alcance==='MENSUAL')void libroComprasCuadre.refetch();
    }else if(tipoReporte==='VENTAS'){
      void ventasQuery.refetch();
      if(alcance==='MENSUAL')void libroVentasCuadre.refetch();
    }else if(tipoReporte==='ASIENTOS')void asientosQuery.refetch();
    else void honorariosQuery.refetch();
  };

  const handleGenerarReporte = () => {
    if(errorLectura||cargando){error('Espere la carga completa o vuelva a consultar los datos antes de generar el reporte.');return;}
    if (tipoReporte === 'COMPRAS') {
      setDefinicionReporte(
        construirDefinicionRegistroComprasEstandar(empresa, comprasFiltradas.filter((c:any)=>c.estado==='REGISTRADO'), rangoEfectivo.etiqueta)
      );
    } else if (tipoReporte === 'VENTAS') {
      setDefinicionReporte(
        construirDefinicionRegistroVentasEstandar(empresa, ventasFiltradas.filter((v:any)=>v.estado==='REGISTRADO'), rangoEfectivo.etiqueta)
      );
    } else if (tipoReporte === 'ASIENTOS') {
      const normalizados = asientosFiltrados.map((a: any) => ({
        ...a,
        fecha: formatearFechaCorta(a.fechaContable || a.fecha),
        numeroAsiento: a.asientoNumero || a.numero || a.numeroAsiento || 'PROVISIONAL',
        glosaGeneral: a.glosa || a.glosaGeneral || '',
      }));
      setDefinicionReporte(
        construirDefinicionLibroDiarioEstandar(empresa, normalizados, rangoEfectivo.etiqueta)
      );
    } else {
      // Honorarios: reporte tabular limpio en formato estándar
      const filas = honorariosFiltrados.map((h: any) => ({
        fecha: formatearFechaCorta(h.fechaEmision || h.fecha),
        comprobante: `${h.serie || 'E001'}-${h.numero || ''}`,
        ruc: h.proveedorRuc || h.rucEmisor || '-',
        prestador: h.proveedorNombre || h.razonSocialEmisor || '-',
        bruto: Number(h.montoTotal || h.importeBruto || 0),
        retencion: Number(h.montoRetencion || h.retencion || 0),
        neto: Number(h.netoPagar ?? h.montoNeto ?? (Number(h.importeBruto||h.montoTotal||0)-Number(h.retencion||h.montoRetencion||0))),
        estado: h.estado || 'REGISTRADO',
      }));
      setDefinicionReporte({
        titulo: 'REGISTRO DE RECIBOS POR HONORARIOS (4TA CATEGORÍA)',
        orientacion: 'landscape',
        empresa: {
          razonSocial: empresa.razonSocial,
          ruc: empresa.ruc,
          direccion: empresa.direccionFiscal || '',
          periodo: rangoEfectivo.etiqueta,
        },
        moneda: 'SOLES',
        columnas: [
          { id: 'fecha', label: 'Fecha', align: 'center' },
          { id: 'comprobante', label: 'Serie-N°', align: 'center' },
          { id: 'ruc', label: 'RUC', align: 'center' },
          { id: 'prestador', label: 'Prestador del Servicio', align: 'left' },
          { id: 'bruto', label: 'Importe Bruto', align: 'right', isNumeric: true, sumar: true },
          { id: 'retencion', label: 'Retención 8%', align: 'right', isNumeric: true, sumar: true },
          { id: 'neto', label: 'Neto a Pagar', align: 'right', isNumeric: true, sumar: true },
        ],
        grupos: [
          {
            grupoId: 'honorarios-4ta',
            tituloGrupo: `Recibos por Honorarios — ${rangoEfectivo.descripcion}`,
            filas,
            totalesGrupo: {
              bruto: totalesHonorarios.bruto,
              retencion: totalesHonorarios.retencion,
              neto: totalesHonorarios.neto,
            },
          },
        ],
        totalesGenerales: {
          bruto: totalesHonorarios.bruto,
          retencion: totalesHonorarios.retencion,
          neto: totalesHonorarios.neto,
        },
      });
    }
  };

  const handleConfirmarAnularComprobante = async () => {
    if (!modalAnular.id || !modalAnular.motivo.trim()) return;
    try {
      if (modalAnular.tipo === 'COMPRA') {
        await anularCompraMutation.mutateAsync({ id: modalAnular.id, motivo: modalAnular.motivo.trim() });
        success('Comprobante de compra anulado con extorno contable.', 'Compra Anulada');
      } else {
        await anularVentaMutation.mutateAsync({ id: modalAnular.id, motivo: modalAnular.motivo.trim() });
        success('Comprobante de venta anulado con extorno contable.', 'Venta Anulada');
      }
      setModalAnular({ abierto: false, tipo: 'COMPRA', id: '', serieNumero: '', motivo: '' });
      refrescarTodo();
    } catch (err: any) {
      error(err?.response?.data?.message || err.message || 'No se pudo anular el comprobante.');
    }
  };

  const handleExtornarAsiento = async (asiento: any) => {
    if (isPeriodoCerrado) {
      warning('No se pueden extornar asientos en un período cerrado.');
      return;
    }
    const motivo = window.prompt(`Motivo de extorno para el asiento ${asiento.asientoNumero || asiento.numero || asiento.id}:`);
    if (!motivo || motivo.trim().length < 5) {
      warning('Ingrese un motivo de al menos 5 caracteres.');
      return;
    }
    try {
      await anularAsientoMutation.mutateAsync({ id: asiento.id, motivo: motivo.trim() });
      success(`Asiento ${asiento.asientoNumero || asiento.numero || ''} extornado correctamente.`);
      void asientosQuery.refetch();
    } catch (err: any) {
      error(err?.response?.data?.message || err.message || 'Error al extornar el asiento.');
    }
  };

  const filasActivas={COMPRAS:comprasFiltradas,VENTAS:ventasFiltradas,ASIENTOS:asientosFiltrados,HONORARIOS:honorariosFiltrados}[tipoReporte];
  const pagina=usePaginaRegistro(filasActivas.length,JSON.stringify([empresa.id,tipoReporte,rangoEfectivo.inicio,rangoEfectivo.fin,busqueda,filtroEstado,filtroTipoDoc,filtroSubdiario]));
  const filtrado=!!busqueda.trim()||[filtroEstado,filtroTipoDoc,filtroSubdiario].some(x=>x!=='TODOS');
  const cargando =
    (tipoReporte === 'COMPRAS' && comprasQuery.isFetching) ||
    (tipoReporte === 'VENTAS' && ventasQuery.isFetching) ||
    (tipoReporte === 'ASIENTOS' && asientosQuery.isFetching) ||
    (tipoReporte === 'HONORARIOS' && honorariosQuery.isFetching);

  const errorLectura=tipoReporte==='COMPRAS'?comprasQuery.isError:tipoReporte==='VENTAS'?ventasQuery.isError:tipoReporte==='ASIENTOS'?asientosQuery.isError:honorariosQuery.isError;
  const cuadreCompras = libroComprasCuadre.data?.cuadreLibroDiario;
  const cuadreVentas = libroVentasCuadre.data?.cuadreLibroDiario;
  const diferenciaAsientos = Math.abs(totalesAsientos.debe - totalesAsientos.haber);

  return (
    <div className="flex flex-col h-full min-h-0 space-y-3.5 bg-[#FFFFFF] text-[#1D1D1F] font-sans">
      {errorLectura&&<p role="alert" className="px-3 text-red-700">No se pudo completar la lectura. Actualice la consulta antes de generar el reporte.</p>}
      {/* 1. Cabecera y único botón primario (Generar Reporte) */}
      <div className="shrink-0 space-y-2">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-semibold text-[#1D1D1F] flex items-center gap-2 tracking-[-0.01em]">
              <FileSpreadsheet className="w-4 h-4 text-[#6E6E73]" strokeWidth={1.7} />
              Reportes y Verificación de Registros
            </h2>

          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={refrescarTodo}
              className="py-2 px-3 rounded-md border border-black/[0.10] bg-transparent hover:bg-black/[0.04] text-[#1D1D1F] text-[12px] font-normal inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#6E6E73] ${cargando ? 'animate-spin' : ''}`} strokeWidth={1.6} />
              <span>Actualizar</span>
            </button>

            <button
              type="button"
              onClick={handleGenerarReporte}
              disabled={cargando||errorLectura}
              className="py-2 px-3.5 rounded-md bg-[#1D1D1F] hover:bg-[#323236] text-white text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" strokeWidth={1.7} />
              <span>Generar Reporte</span>
            </button>
          </div>
        </div>

        {/* Pestañas de reporte en texto plano */}
        <PestanasTexto
          ariaLabel="Tipo de reporte a verificar"
          activa={tipoReporte}
          onChange={(id) => {
            setTipoReporte(id as TipoReporte);
            setFiltroEstado('TODOS');
            setFiltroTipoDoc('TODOS');
            setFiltroSubdiario('TODOS');
            setBusqueda('');
          }}
          className="px-0"
          items={[
            { id: 'COMPRAS', label: 'Registro de Compras', contador: comprasQuery.isSuccess&&!comprasQuery.isFetching?comprasFiltradas.length:undefined },
            { id: 'VENTAS', label: 'Registro de Ventas', contador: ventasQuery.isSuccess&&!ventasQuery.isFetching?ventasFiltradas.length:undefined },
            { id: 'ASIENTOS', label: 'Asientos por Subdiario', contador: asientosFiltrados.length },
            { id: 'HONORARIOS', label: 'Honorarios (4ta)', contador: honorariosFiltrados.length },
          ]}
        />
      </div>

      {/* 2. Barra de Alcance Temporal (Mensual / Acumulado / Rango de Fechas) + Filtros */}
      <div className="shrink-0 bg-[#FFFFFF] border border-black/[0.08] rounded-lg px-3.5 py-2.5 flex flex-wrap items-center gap-3">
        {/* Conmutador de alcance en texto plano */}
        <div className="flex items-center gap-3 pr-3 border-r border-black/[0.08]">
          <Calendar className="w-3.5 h-3.5 text-[#6E6E73] shrink-0" strokeWidth={1.6} />
          {(
            [
              { id: 'MENSUAL', label: 'Mensual' },
              { id: 'ACUMULADO', label: 'Acumulado' },
              { id: 'RANGO', label: 'Rango de fechas' },
            ] as const
          ).map((opt) => {
            const activo = alcance === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setAlcance(opt.id)}
                className={`py-1 text-[12px] bg-transparent border-0 border-b-2 transition-colors cursor-pointer ${
                  activo
                    ? 'border-[#1D1D1F] text-[#1D1D1F] font-medium'
                    : 'border-transparent text-[#6E6E73] font-normal hover:text-[#1D1D1F]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* Inputs según el alcance seleccionado */}
        {alcance === 'RANGO' ? (
          <div className="flex items-center gap-2 text-[12px]">
            <span className="text-[#6E6E73]">Desde:</span>
            <input
              type="date"
              value={fechaDesde}
              onChange={(e) => setFechaDesde(e.target.value)}
              className="h-8 px-2.5 text-[12px] font-mono border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-white text-[#1D1D1F] outline-none"
            />
            <span className="text-[#6E6E73]">Hasta:</span>
            <input
              type="date"
              value={fechaHasta}
              onChange={(e) => setFechaHasta(e.target.value)}
              className="h-8 px-2.5 text-[12px] font-mono border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-white text-[#1D1D1F] outline-none"
            />
          </div>
        ) : (
          <div className="flex items-center gap-2 text-[12px]">
            <span className="text-[#6E6E73]">
              {alcance === 'ACUMULADO' ? 'Hasta mes:' : 'Mes:'}
            </span>
            <input
              type="month"
              value={mesSeleccionado}
              onChange={(e) => setMesSeleccionado(e.target.value)}
              className="h-8 px-2.5 text-[12px] font-mono border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-white text-[#1D1D1F] outline-none"
            />
          </div>
        )}

        {/* Filtros contextuales según tipo de reporte */}
        {tipoReporte === 'ASIENTOS' && (
          <SelectorEmergente
            value={filtroSubdiario}
            onChange={(e) => setFiltroSubdiario(e.target.value)}
            className="h-8 px-2.5 text-[12px] border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-white text-[#1D1D1F] outline-none"
          >
            <option value="TODOS">Todos los subdiarios</option>
            {subdiarios.map((s) => (
              <option key={s.id} value={s.codigo}>
                {s.codigo} · {s.nombre}
              </option>
            ))}
          </SelectorEmergente>
        )}

        {(tipoReporte === 'COMPRAS' || tipoReporte === 'VENTAS') && (
          <SelectorEmergente
            value={filtroTipoDoc}
            onChange={(e) => setFiltroTipoDoc(e.target.value)}
            className="h-8 px-2.5 text-[12px] border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-white text-[#1D1D1F] outline-none"
          >
            <option value="TODOS">Todos los comprobantes</option>
            {TABLA_10_TIPO_COMPROBANTE.map(t=><option key={t.codigo} value={t.codigo}>{t.codigo} - {t.descripcion}</option>)}
            </SelectorEmergente>
        )}

        <SelectorEmergente
          value={filtroEstado}
          onChange={(e) => setFiltroEstado(e.target.value)}
          className="h-8 px-2.5 text-[12px] border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-white text-[#1D1D1F] outline-none"
        >
          <option value="TODOS">Todos los estados</option>
          {tipoReporte === 'ASIENTOS' ? (
            <>
              <option value="CONTABILIZADO">Contabilizados</option>
              <option value="BORRADOR">Borradores</option>
              <option value="ANULADO">Anulados</option>
            </>
          ) : (
            <>
              <option value="REGISTRADO">Registrados</option>
              <option value="BORRADOR">Borradores</option>
              <option value="ANULADO">Anulados</option>
            </>
          )}
        </SelectorEmergente>

        {/* Buscador */}
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-[#6E6E73] absolute left-2.5 top-1/2 -translate-y-1/2" strokeWidth={1.6} />
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por RUC, razón social, comprobante o glosa..."
            className="w-full h-8 pl-8 pr-2.5 text-[12px] border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-white text-[#1D1D1F] outline-none"
          />
        </div>
      </div>

      {errorLectura?null:cargando?<p role="status">Consultando el período…</p>:!filasActivas.length&&filtrado?
        <div className="guia-ruta">Ningún registro coincide con los filtros.
          <button onClick={()=>{setBusqueda('');setFiltroEstado('TODOS');setFiltroTipoDoc('TODOS');setFiltroSubdiario('TODOS');}}>Quitar filtros</button>
        </div>:<>
      {pagina.controles}
      {/* 3. Banda discreta de verificación / cuadre */}
      {tipoReporte === 'COMPRAS' && (
        <AvisoBanner
          variante={
            comprasFiltradas.length === 0
              ? 'info'
              : alcance === 'MENSUAL' && cuadreCompras?.estaCuadrado === false
                ? 'error'
                : 'exito'
          }
          className="rounded-lg border border-black/[0.06] shrink-0"
          titulo={`Registro de Compras — ${rangoEfectivo.descripcion}`}
          accion={
            <div className="flex items-center gap-3 font-mono text-[11.5px] tabular-nums">
              <span>Base: <strong>S/ {totalesCompras.base.toFixed(2)}</strong></span>
              <span className="opacity-35">|</span>
              <span>IGV: <strong>S/ {totalesCompras.igv.toFixed(2)}</strong></span>
              <span className="opacity-35">|</span>
              <span>Total: <strong>S/ {totalesCompras.total.toFixed(2)}</strong></span>
            </div>
          }
        >
          {comprasFiltradas.length === 0
            ? 'Sin comprobantes en el rango seleccionado.'
            : alcance === 'MENSUAL' && cuadreCompras?.mensaje
              ? cuadreCompras.mensaje
              : `${comprasFiltradas.length} comprobantes verificados en el alcance seleccionado.`}
        </AvisoBanner>
      )}

      {tipoReporte === 'VENTAS' && (
        <AvisoBanner
          variante={
            ventasFiltradas.length === 0
              ? 'info'
              : alcance === 'MENSUAL' && cuadreVentas?.estaCuadrado === false
                ? 'error'
                : 'exito'
          }
          className="rounded-lg border border-black/[0.06] shrink-0"
          titulo={`Registro de Ventas — ${rangoEfectivo.descripcion}`}
          accion={
            <div className="flex items-center gap-3 font-mono text-[11.5px] tabular-nums">
              <span>Base: <strong>S/ {totalesVentas.base.toFixed(2)}</strong></span>
              <span className="opacity-35">|</span>
              <span>IGV Débito: <strong>S/ {totalesVentas.igv.toFixed(2)}</strong></span>
              <span className="opacity-35">|</span>
              <span>Total: <strong>S/ {totalesVentas.total.toFixed(2)}</strong></span>
            </div>
          }
        >
          {ventasFiltradas.length === 0
            ? 'Sin comprobantes de venta en el rango seleccionado.'
            : alcance === 'MENSUAL' && cuadreVentas?.mensaje
              ? cuadreVentas.mensaje
              : `${ventasFiltradas.length} comprobantes verificados en el alcance seleccionado.`}
        </AvisoBanner>
      )}

      {tipoReporte === 'ASIENTOS' && (
        <AvisoBanner
          variante={asientosFiltrados.length === 0 ? 'info' : diferenciaAsientos < 0.01 ? 'exito' : 'error'}
          className="rounded-lg border border-black/[0.06] shrink-0"
          titulo={`Asientos Contables — ${rangoEfectivo.descripcion}`}
          accion={
            <div className="flex items-center gap-3 font-mono text-[11.5px] tabular-nums">
              <span>Debe: <strong>S/ {totalesAsientos.debe.toFixed(2)}</strong></span>
              <span className="opacity-35">|</span>
              <span>Haber: <strong>S/ {totalesAsientos.haber.toFixed(2)}</strong></span>
            </div>
          }
        >
          {asientosFiltrados.length === 0
            ? 'Sin asientos contables en el rango seleccionado.'
            : diferenciaAsientos < 0.01
              ? `Partida doble cuadrada (${asientosFiltrados.length} asientos).`
              : `Descuadre detectado de S/ ${diferenciaAsientos.toFixed(2)} en los asientos filtrados.`}
        </AvisoBanner>
      )}

      {tipoReporte === 'HONORARIOS' && (
        <AvisoBanner
          variante={honorariosFiltrados.length === 0 ? 'info' : 'exito'}
          className="rounded-lg border border-black/[0.06] shrink-0"
          titulo={`Recibos por Honorarios — ${rangoEfectivo.descripcion}`}
          accion={
            <div className="flex items-center gap-3 font-mono text-[11.5px] tabular-nums">
              <span>Bruto: <strong>S/ {totalesHonorarios.bruto.toFixed(2)}</strong></span>
              <span className="opacity-35">|</span>
              <span>Retención 8%: <strong>S/ {totalesHonorarios.retencion.toFixed(2)}</strong></span>
              <span className="opacity-35">|</span>
              <span>Neto: <strong>S/ {totalesHonorarios.neto.toFixed(2)}</strong></span>
            </div>
          }
        >
          {honorariosFiltrados.length === 0
            ? 'Sin recibos por honorarios en el rango seleccionado.'
            : `${honorariosFiltrados.length} recibos verificados en el alcance seleccionado.`}
        </AvisoBanner>
      )}

      {/* 4. Tabla de Verificación (sin líneas verticales, solo separadores horizontales) */}
      <div className="flex-1 min-h-0 bg-[#FFFFFF] border border-black/[0.08] rounded-lg overflow-hidden flex flex-col">
        <div className="flex-1 min-h-0 overflow-auto">
          {tipoReporte === 'COMPRAS' && (
            <table className="w-full text-left border-collapse text-[12px]">
              <thead className="bg-white text-[#6E6E73] text-[11px] font-medium border-b border-black/[0.08] sticky top-0 z-10">
                <tr>
                  <th className="py-2.5 px-3 font-medium">Fecha</th>
                  <th className="py-2.5 px-2.5 font-medium">Tipo</th>
                  <th className="py-2.5 px-3 font-medium">Serie-Número</th>
                  <th className="py-2.5 px-3 font-medium">RUC</th>
                  <th className="py-2.5 px-3 font-medium">Proveedor</th>
                  <th className="py-2.5 px-3 font-medium text-right">Base Gravada</th>
                  <th className="py-2.5 px-3 font-medium text-right">IGV</th>
                  <th className="py-2.5 px-3 font-medium text-right">Total</th>
                  <th className="py-2.5 px-3 font-medium text-center">Estado</th>
                  <th className="py-2.5 px-3 font-medium text-center">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.06] font-mono text-[11.5px]">
                {comprasFiltradas.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-10 text-center font-sans text-[#6E6E73]">
                      No hay compras para el alcance y filtros seleccionados.
                    </td>
                  </tr>
                ) : (
                  comprasFiltradas.slice(pagina.desde,pagina.hasta).map((c: any) => (
                    <tr
                      key={c.id}
                      className={`hover:bg-black/[0.025] transition-colors ${
                        c.estado === 'ANULADO' ? 'text-[#6E6E73] line-through' : 'text-[#1D1D1F]'
                      }`}
                    >
                      <td className="py-2.5 px-3 whitespace-nowrap text-[#6E6E73]">
                        {formatearFechaCorta(c.fechaEmision)}
                      </td>
                      <td className="py-2.5 px-2.5 font-medium">{c.tipoComprobante}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap font-medium">
                        {c.serie}-{c.numero}
                      </td>
                      <td className="py-2.5 px-3 text-[#6E6E73]">{c.proveedorRuc}</td>
                      <td className="py-2.5 px-3 font-sans truncate max-w-[220px]" title={c.proveedorNombre}>
                        {c.proveedorNombre}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums">
                        {importeComprobanteSoles(c,Number(c.baseGravada || 0)).toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums">
                        {importeComprobanteSoles(c,Number(c.igv || 0)).toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-medium tabular-nums">
                        {importeComprobanteSoles(c,Number(c.total || 0)).toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span
                          className={`px-2 py-0.5 rounded text-[10.5px] font-sans font-medium ${
                            c.estado === 'ANULADO'
                              ? 'bg-red-500/[0.08] text-red-700'
                              : 'bg-black/[0.04] text-[#1D1D1F]'
                          }`}
                        >
                          {c.estado}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        {c.estado === 'REGISTRADO' && (
                          <button
                            type="button"
                            onClick={() =>
                              setModalAnular({
                                abierto: true,
                                tipo: 'COMPRA',
                                id: c.id,
                                serieNumero: `${c.serie}-${c.numero}`,
                                motivo: 'Error en registro de comprobante',
                              })
                            }
                            title="Anular comprobante con extorno"
                            className="p-1.5 rounded-md border border-black/[0.10] text-red-700 hover:bg-red-500/[0.06] bg-transparent cursor-pointer"
                          >
                            <Ban className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tipoReporte === 'VENTAS' && (
            <table className="w-full text-left border-collapse text-[12px]">
              <thead className="bg-white text-[#6E6E73] text-[11px] font-medium border-b border-black/[0.08] sticky top-0 z-10">
                <tr>
                  <th className="py-2.5 px-3 font-medium">Fecha</th>
                  <th className="py-2.5 px-2.5 font-medium">Tipo</th>
                  <th className="py-2.5 px-3 font-medium">Serie-Número</th>
                  <th className="py-2.5 px-3 font-medium">RUC / DNI</th>
                  <th className="py-2.5 px-3 font-medium">Cliente</th>
                  <th className="py-2.5 px-3 font-medium text-right">Base Gravada</th>
                  <th className="py-2.5 px-3 font-medium text-right">IGV Débito</th>
                  <th className="py-2.5 px-3 font-medium text-right">Total</th>
                  <th className="py-2.5 px-3 font-medium text-center">Estado</th>
                  <th className="py-2.5 px-3 font-medium text-center">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.06] font-mono text-[11.5px]">
                {ventasFiltradas.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-10 text-center font-sans text-[#6E6E73]">
                      No hay ventas para el alcance y filtros seleccionados.
                    </td>
                  </tr>
                ) : (
                  ventasFiltradas.slice(pagina.desde,pagina.hasta).map((v: any) => (
                    <tr
                      key={v.id}
                      className={`hover:bg-black/[0.025] transition-colors ${
                        v.estado === 'ANULADO' ? 'text-[#6E6E73] line-through' : 'text-[#1D1D1F]'
                      }`}
                    >
                      <td className="py-2.5 px-3 whitespace-nowrap text-[#6E6E73]">
                        {formatearFechaCorta(v.fechaEmision)}
                      </td>
                      <td className="py-2.5 px-2.5 font-medium">{v.tipoComprobante}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap font-medium">
                        {v.serie}-{v.numero}
                      </td>
                      <td className="py-2.5 px-3 text-[#6E6E73]">{v.clienteRuc}</td>
                      <td className="py-2.5 px-3 font-sans truncate max-w-[220px]" title={v.clienteNombre}>
                        {v.clienteNombre}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums">
                        {importeComprobanteSoles(v,Number(v.baseGravada || 0)).toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums">
                        {importeComprobanteSoles(v,Number(v.igv || 0)).toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-medium tabular-nums">
                        {importeComprobanteSoles(v,Number(v.total || 0)).toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span
                          className={`px-2 py-0.5 rounded text-[10.5px] font-sans font-medium ${
                            v.estado === 'ANULADO'
                              ? 'bg-red-500/[0.08] text-red-700'
                              : 'bg-black/[0.04] text-[#1D1D1F]'
                          }`}
                        >
                          {v.estado}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        {v.estado === 'REGISTRADO' && (
                          <button
                            type="button"
                            onClick={() =>
                              setModalAnular({
                                abierto: true,
                                tipo: 'VENTA',
                                id: v.id,
                                serieNumero: `${v.serie}-${v.numero}`,
                                motivo: 'Anulación de venta',
                              })
                            }
                            title="Anular venta con extorno"
                            className="p-1.5 rounded-md border border-black/[0.10] text-red-700 hover:bg-red-500/[0.06] bg-transparent cursor-pointer"
                          >
                            <Ban className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tipoReporte === 'ASIENTOS' && (
            <table className="w-full text-left border-collapse text-[12px]">
              <thead className="bg-white text-[#6E6E73] text-[11px] font-medium border-b border-black/[0.08] sticky top-0 z-10">
                <tr>
                  <th className="py-2.5 px-3 font-medium">N° Voucher</th>
                  <th className="py-2.5 px-2.5 font-medium text-center">Subd.</th>
                  <th className="py-2.5 px-3 font-medium text-center">Fecha</th>
                  <th className="py-2.5 px-3 font-medium">Glosa de Operación</th>
                  <th className="py-2.5 px-3 font-medium text-right">Debe (S/)</th>
                  <th className="py-2.5 px-3 font-medium text-right">Haber (S/)</th>
                  <th className="py-2.5 px-3 font-medium text-center">Estado</th>
                  <th className="py-2.5 px-3 font-medium text-center">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.06] font-mono text-[11.5px]">
                {asientosFiltrados.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center font-sans text-[#6E6E73]">
                      No hay asientos contables en el rango y subdiario seleccionados.
                    </td>
                  </tr>
                ) : (
                  asientosFiltrados.slice(pagina.desde,pagina.hasta).map((a: any) => {
                    const subCod = String(a.subdiarioCodigo || a.subdiario || a.subdiarioId || '')
                      .replace(/^sub-/, '')
                      .padStart(2, '0');
                    return (
                      <tr key={a.id} className="hover:bg-black/[0.025] transition-colors text-[#1D1D1F]">
                        <td className="py-2.5 px-3 font-medium whitespace-nowrap">
                          {a.asientoNumero || a.numero || a.numeroAsiento || 'PROVISIONAL'}
                        </td>
                        <td className="py-2.5 px-2.5 text-center">
                          <span className="px-1.5 py-0.5 rounded bg-black/[0.04] text-[#1D1D1F] text-[10.5px] font-medium">
                            {subCod}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-center whitespace-nowrap text-[#6E6E73]">
                          {formatearFechaCorta(a.fechaContable || a.fecha)}
                        </td>
                        <td className="py-2.5 px-3 font-sans truncate max-w-[340px]" title={a.glosa || a.glosaGeneral}>
                          {a.glosa || a.glosaGeneral || '-'}
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums font-medium">
                          {Number(a.totalDebe || 0).toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums font-medium">
                          {Number(a.totalHaber || 0).toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span
                            className={`px-2 py-0.5 rounded text-[10.5px] font-sans font-medium ${
                              a.estado === 'ANULADO'
                                ? 'bg-red-500/[0.08] text-red-700'
                                : a.estado === 'CONTABILIZADO'
                                  ? 'bg-emerald-500/[0.09] text-emerald-800'
                                  : 'bg-amber-500/[0.10] text-amber-900'
                            }`}
                          >
                            {a.estado}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                if(!a.items?.length){error('El asiento no tiene detalle disponible. Actualice el reporte.');return;}
                                setDefinicionReporte(construirDefinicionVoucherContableEstandar(empresa,a));
                              }}
                              title="Ver voucher contable"
                              className="p-1.5 rounded-md border border-black/[0.10] text-[#1D1D1F] hover:bg-black/[0.04] bg-transparent cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            {a.estado === 'CONTABILIZADO' && (
                              <button
                                type="button"
                                onClick={() => void handleExtornarAsiento(a)}
                                title="Extornar asiento"
                                className="p-1.5 rounded-md border border-black/[0.10] text-red-700 hover:bg-red-500/[0.06] bg-transparent cursor-pointer"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}

          {tipoReporte === 'HONORARIOS' && (
            <table className="w-full text-left border-collapse text-[12px]">
              <thead className="bg-white text-[#6E6E73] text-[11px] font-medium border-b border-black/[0.08] sticky top-0 z-10">
                <tr>
                  <th className="py-2.5 px-3 font-medium">Fecha</th>
                  <th className="py-2.5 px-3 font-medium">Serie-Número</th>
                  <th className="py-2.5 px-3 font-medium">RUC</th>
                  <th className="py-2.5 px-3 font-medium">Prestador del Servicio</th>
                  <th className="py-2.5 px-3 font-medium text-right">Importe Bruto</th>
                  <th className="py-2.5 px-3 font-medium text-right">Retención 8%</th>
                  <th className="py-2.5 px-3 font-medium text-right">Neto a Pagar</th>
                  <th className="py-2.5 px-3 font-medium text-center">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.06] font-mono text-[11.5px]">
                {honorariosFiltrados.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center font-sans text-[#6E6E73]">
                      No hay recibos por honorarios en el rango seleccionado.
                    </td>
                  </tr>
                ) : (
                  honorariosFiltrados.slice(pagina.desde,pagina.hasta).map((h: any) => {
                    const bruto = Number(h.montoTotal || h.importeBruto || 0);
                    const ret = Number(h.montoRetencion || h.retencion || 0);
                    const neto = Number(h.montoNeto || bruto - ret);
                    return (
                      <tr key={h.id} className="hover:bg-black/[0.025] transition-colors text-[#1D1D1F]">
                        <td className="py-2.5 px-3 whitespace-nowrap text-[#6E6E73]">
                          {formatearFechaCorta(h.fechaEmision || h.fecha)}
                        </td>
                        <td className="py-2.5 px-3 font-medium whitespace-nowrap">
                          {h.serie || 'E001'}-{h.numero}
                        </td>
                        <td className="py-2.5 px-3 text-[#6E6E73]">
                          {h.proveedorRuc || h.rucEmisor || '-'}
                        </td>
                        <td className="py-2.5 px-3 font-sans truncate max-w-[260px]">
                          {h.proveedorNombre || h.razonSocialEmisor || '-'}
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums">{bruto.toFixed(2)}</td>
                        <td className="py-2.5 px-3 text-right tabular-nums">{ret.toFixed(2)}</td>
                        <td className="py-2.5 px-3 text-right tabular-nums font-medium">{neto.toFixed(2)}</td>
                        <td className="py-2.5 px-3 text-center">
                          <span className="px-2 py-0.5 rounded bg-black/[0.04] text-[#1D1D1F] text-[10.5px] font-sans font-medium">
                            {h.estado || 'REGISTRADO'}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>

      </>}
      {/* Modal Confirmación Anular Comprobante */}
      <VentanaModal
        abierto={modalAnular.abierto}
        onCerrar={() => setModalAnular((p) => ({ ...p, abierto: false }))}
        titulo={`Anular Comprobante ${modalAnular.serieNumero}`}
        ancho="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setModalAnular((p) => ({ ...p, abierto: false }))}
              className="px-3.5 py-2 rounded-md border border-black/[0.10] bg-transparent hover:bg-black/[0.04] text-[#1D1D1F] text-[12px] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => void handleConfirmarAnularComprobante()}
              className="px-4 py-2 rounded-md bg-[#1D1D1F] hover:bg-[#323236] text-white text-[12px] font-medium cursor-pointer"
            >
              Confirmar Anulación
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-[12px] text-[#6E6E73]">
            Se generará un asiento de extorno vinculado y se ajustará la cartera del comprobante{' '}
            <strong className="text-[#1D1D1F]">{modalAnular.serieNumero}</strong>.
          </p>
          <div>
            <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Motivo de Anulación</label>
            <input
              type="text"
              value={modalAnular.motivo}
              onChange={(e) => setModalAnular((p) => ({ ...p, motivo: e.target.value }))}
              className="w-full h-9 px-3 text-[12px] border border-black/[0.10] focus:border-[#1D1D1F] rounded-md bg-white text-[#1D1D1F] outline-none"
            />
          </div>
        </div>
      </VentanaModal>

      {/* Visor de Reporte en Formato Estándar (PDF / Excel / Imprimir) */}
      {definicionReporte && (
        <VisorReporteModal
          isOpen={Boolean(definicionReporte)}
          onClose={() => setDefinicionReporte(null)}
          definicion={definicionReporte}
        />
      )}
    </div>
  );
};
