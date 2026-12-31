export type EstadoMenuItem = 'activo' | 'proximamente';

export type RolSistema = 'ADMIN_ESTUDIO' | 'ADMINISTRADOR' | 'CONTADOR' | 'ASISTENTE' | 'AUDITOR';

export interface MenuItem {
  id: string;
  label: string;
  shortcut?: string;
  separator?: boolean;
  estado?: EstadoMenuItem;
  vista?: string;
  rolesPermitidos?: RolSistema[];
  children?: MenuItem[];
}

export interface MenuGroup {
  id: string;
  label: string;
  items: MenuItem[];
}

export interface MenuLeafResolved {
  id: string;
  label: string;
  rutaCompleta: string;
  grupoId: string;
  grupoLabel: string;
  shortcut?: string;
  estado: EstadoMenuItem;
  vista: string;
  rolesPermitidos?: RolSistema[];
}

const CATALOGO_MENU: MenuGroup[] = [
  {
    id: 'archivo',
    label: 'Archivo',
    items: [
      {
        id: 'nueva-empresa',
        label: 'Nueva empresa',
        estado: 'activo',
        vista: 'ModalNuevaEmpresaBlanco',
        rolesPermitidos: ['ADMIN_ESTUDIO', 'ADMINISTRADOR']
      },
      {
        id: 'abrir-empresa',
        label: 'Abrir empresa…',
        shortcut: 'Ctrl+K',
        estado: 'activo',
        vista: 'SearchEmpresasModal'
      },
      {
        id: 'periodo-trabajo',
        label: 'Período de trabajo',
        estado: 'activo',
        vista: 'PeriodosView'
      },
      {
        id: 'datos-empresa',
        label: 'Datos de la empresa',
        estado: 'activo',
        vista: 'ConfigEmpresaModal',
        rolesPermitidos: ['ADMIN_ESTUDIO', 'ADMINISTRADOR', 'CONTADOR']
      },
      { id: 'sep-archivo-1', label: '—', separator: true },
      {
        id: 'importar-csv',
        label: 'Importar datos (CSV)',
        estado: 'activo',
        vista: 'ModalImportacionCsv',
        rolesPermitidos: ['ADMIN_ESTUDIO', 'ADMINISTRADOR', 'CONTADOR', 'ASISTENTE']
      },
      { id: 'sep-archivo-2', label: '—', separator: true },
      {
        id: 'cerrar-sesion',
        label: 'Cerrar sesión',
        estado: 'activo',
        vista: 'AccionCerrarSesion'
      },
      {
        id: 'salir-app',
        label: 'Salir',
        estado: 'activo',
        vista: 'AccionSalirSistema'
      }
    ]
  },
  {
    id: 'contabilidad',
    label: 'Contabilidad',
    items: [
      {
        id: 'subdiarios-registro',
        label: 'Registro por subdiario',
        estado: 'activo',
        vista: 'SubdiariosView'
      },
      {
        id: 'reg-compras',
        label: 'Registro de compras',
        estado: 'activo',
        vista: 'RegistroComprasView'
      },
      {
        id: 'reg-ventas',
        label: 'Registro de ventas',
        estado: 'activo',
        vista: 'RegistroVentasView'
      },
      {
        id: 'asientos',
        label: 'Asiento manual rápido',
        shortcut: 'F2',
        estado: 'activo',
        vista: 'VouchersView'
      },
      { id: 'sep-contab-1', label: '—', separator: true },
      {
        id: 'administrar-subdiarios',
        label: 'Administrar subdiarios',
        estado: 'activo',
        vista: 'AdministrarSubdiariosView',
        rolesPermitidos: ['ADMIN_ESTUDIO', 'ADMINISTRADOR']
      },
      {
        id: 'plan-cuentas',
        label: 'Plan de cuentas',
        estado: 'activo',
        vista: 'PlanCuentasView'
      },
      {
        id: 'centros-costo',
        label: 'Centros de costo',
        estado: 'activo',
        vista: 'CentrosCostoView'
      },
      { id: 'sep-contab-2', label: '—', separator: true },
      {
        id: 'ajustes-cierres',
        label: 'Ajustes y cierres',
        children: [
          {
            id: 'consolidar-mes',
            label: 'Registrar consolidación en el Diario',
            estado: 'activo',
            vista: 'ConsolidarMesView',
            rolesPermitidos: ['ADMIN_ESTUDIO', 'ADMINISTRADOR', 'CONTADOR']
          },
          {
            id: 'dif-cambio',
            label: 'Diferencia de cambio',
            estado: 'activo',
            vista: 'DiferenciaCambioView',
            rolesPermitidos: ['ADMIN_ESTUDIO', 'ADMINISTRADOR', 'CONTADOR']
          },
          {
            id: 'cierre-mensual',
            label: 'Cerrar y bloquear período',
            estado: 'activo',
            vista: 'CierreMensualView',
            rolesPermitidos: ['ADMIN_ESTUDIO', 'ADMINISTRADOR', 'CONTADOR']
          },
          {
            id: 'cierre-anual',
            label: 'Cierre anual',
            estado: 'activo',
            vista: 'CierreAnualView',
            rolesPermitidos: ['ADMIN_ESTUDIO', 'ADMINISTRADOR', 'CONTADOR']
          }
        ]
      }
    ]
  },
  {
    id: 'reportes',
    label: 'Reportes',
    items: [
      {
        id: 'centro-reportes',
        label: 'Verificación de registros y reportes',
        estado: 'activo',
        vista: 'CentroReportesView'
      },
      { id:'reportes-ple', label:'Libros electrónicos (PLE)', estado:'activo', vista:'ReportesPleView' },
      { id:'reportes-centros-costo', label:'Reportes por centro de costos', estado:'activo', vista:'ReporteCentrosCostoView' },
      { id: 'sep-rep-1', label: '—', separator: true },
      {
        id: 'libro-diario',
        label: 'Libro Diario',
        estado: 'activo',
        vista: 'LibroDiarioView'
      },
      {
        id: 'libro-mayor',
        label: 'Libro Mayor',
        estado: 'activo',
        vista: 'LibroMayorView'
      },
      {
        id: 'caja-bancos',
        label: 'Libro Caja y Bancos',
        estado: 'activo',
        vista: 'LibroCajaBancosReporteView'
      }
    ]
  },
  {
    id: 'facturacion',
    label: 'Facturación',
    items: [
      {
        id: 'emitir-cp',
        label: 'Emitir factura o boleta',
        estado: 'proximamente',
        vista: 'EmitirComprobanteView',
        rolesPermitidos: ['ADMIN_ESTUDIO', 'ADMINISTRADOR', 'CONTADOR', 'ASISTENTE']
      },
      {
        id: 'notas-cd',
        label: 'Notas de crédito y débito',
        estado: 'proximamente',
        vista: 'NotasCreditoDebitoView',
        rolesPermitidos: ['ADMIN_ESTUDIO', 'ADMINISTRADOR', 'CONTADOR', 'ASISTENTE']
      },
      {
        id: 'guias-remision',
        label: 'Guías de remisión',
        estado: 'proximamente',
        vista: 'GuiasRemisionView'
      },
      { id: 'sep-fact-1', label: '—', separator: true },
      {
        id: 'resumen-bajas',
        label: 'Resumen diario y bajas',
        estado: 'proximamente',
        vista: 'ResumenBajasView'
      },
      {
        id: 'consulta-cp',
        label: 'Consulta de comprobantes',
        estado: 'proximamente',
        vista: 'ConsultaComprobantesView'
      },
      {
        id: 'lector-xml-cdr',
        label: 'Lector de XML y CDR',
        estado: 'proximamente',
        vista: 'LectorXmlCdrView'
      },
      { id: 'sep-fact-2', label: '—', separator: true },
      {
        id: 'series-certificado',
        label: 'Series y certificado digital',
        estado: 'proximamente',
        vista: 'SeriesCertificadoView'
      }
    ]
  },
  {
    id: 'tributos',
    label: 'Tributos',
    items: [
      {
        id: 'declaracion-igv-renta',
        label: 'Declaración mensual IGV-Renta',
        estado: 'activo',
        vista: 'LiquidacionTributariaView'
      },
      {
        id: 'prorrata-igv',
        label: 'Prorrata del IGV',
        estado: 'activo',
        vista: 'ProrrataIgvView'
      },
      {
        id: 'detracciones-retenciones',
        label: 'Detracciones y retenciones',
        estado: 'activo',
        vista: 'DetraccionesRetencionesView'
      },
      { id: 'sep-trib-1', label: '—', separator: true },
      {
        id: 'declaracion-renta-anual',
        label: 'Declaración anual de Renta',
        estado: 'activo',
        vista: 'DeclaracionRentaAnualView'
      },
      {
        id: 'daot',
        label: 'Operaciones con terceros (DAOT)',
        estado: 'activo',
        vista: 'DaotView'
      },
      { id: 'sep-trib-2', label: '—', separator: true },
      {
        id: 'cronograma-vencimientos',
        label: 'Cronograma de vencimientos',
        estado: 'activo',
        vista: 'CronogramaVencimientosView'
      },
      {
        id: 'parametros-tributarios',
        label: 'Parámetros tributarios',
        estado: 'activo',
        vista: 'ParametrosTributariosView',
        rolesPermitidos: ['ADMIN_ESTUDIO', 'ADMINISTRADOR']
      },
      {
        id: 'simulador-fiscalizacion',
        label: 'Simulador de fiscalización SUNAT',
        estado: 'activo',
        vista: 'SimuladorFiscalizacionView'
      }
    ]
  },
  {
    id: 'planillas',
    label: 'Planillas',
    items: [
      {id:'consultar-plame',label:'Consultar PLAME presentada',vista:'AccionConsultarPlame',rolesPermitidos:['ADMIN_ESTUDIO','ADMINISTRADOR','CONTADOR']},
      {
        id: 'trabajadores',
        label: 'Trabajadores',
        estado: 'activo',
        vista: 'TrabajadoresView'
      },
      {
        id: 'planilla-mensual',
        label: 'Planilla mensual',
        estado: 'activo',
        vista: 'PlanillaPlameView'
      },
      {
        id: 'recibos-honorarios',
        label: 'Recibos por honorarios (4ta)',
        estado: 'activo',
        vista: 'HonorariosView'
      },
      { id: 'sep-plan-1', label: '—', separator: true },
      {
        id: 'boletas-pago',
        label: 'Boletas de pago',
        estado: 'activo',
        vista: 'BoletasPagoView'
      },
      {
        id: 'gratificaciones-cts',
        label: 'Gratificaciones y CTS',
        estado: 'activo',
        vista: 'GratificacionesCtsView'
      },
      { id: 'sep-plan-2', label: '—', separator: true },
      {
        id: 'exportar-plame',
        label: 'Exportar PLAME',
        estado: 'activo',
        vista: 'ExportarPlameView'
      },
      {
        id: 't-registro',
        label: 'T-Registro',
        estado: 'activo',
        vista: 'TRegistroView'
      }
    ]
  },
  {
    id: 'registros-electronicos',
    label: 'Registros Electrónicos',
    items: [
      {id:'centro-sunat',label:'Centro de sincronización SUNAT',vista:'CentroSunat'},
      {
        id: 'sire-menu',
        label: 'SIRE',
        children: [
          {
            id: 'sire-prop-compras',
            label: 'Propuesta de compras RCE',
            estado: 'activo',
            vista: 'SirePropuestaComprasView'
          },
          {
            id: 'sire-prop-ventas',
            label: 'Propuesta de ventas RVIE',
            estado: 'activo',
            vista: 'SirePropuestaVentasView'
          },
          {
            id: 'sire-conciliador',
            label: 'Conciliador SIRE vs registro',
            estado: 'activo',
            vista: 'SireConciliadorView'
          },
          {
            id: 'sire-no-domiciliados',
            label: 'Compras No Domiciliados (080500)',
            estado: 'activo',
            vista: 'SireNoDomiciliadosView'
          },
          {
            id: 'sire-complementos-tc',
            label: 'Complementos y Tipo de Cambio (Anexos 2, 8, 10)',
            estado: 'activo',
            vista: 'SireComplementosTcView'
          },
          {
            id: 'sire-txt-ajustes',
            label: 'Ajustes y reemplazo TXT',
            estado: 'activo',
            vista: 'SireAjustesReemplazoView'
          }
        ]
      },
      {
        id: 'ple-menu',
        label: 'PLE 5.2',
        children: [
          {
            id: 'diario-simplificado',
            label: 'Libro Diario de Formato Simplificado',
            estado: 'activo',
            vista: 'DiarioSimplificadoView'
          },
          {
            id: 'libros-electronicos',
            label: 'Generar libros electrónicos',
            estado: 'activo',
            vista: 'LibrosElectronicosView'
          },
          {
            id: 'validar-libros-electronicos',
            label: 'Validar estructura TXT',
            estado: 'activo',
            vista: 'ValidarLibrosElectronicosView'
          }
        ]
      }
    ]
  },
  {
    id: 'tesoreria',
    label: 'Tesorería',
    items: [
      {
        id: 'conciliacion-bancaria',
        label: 'Conciliación bancaria',
        estado: 'activo',
        vista: 'ConciliacionBancariaView'
      },
      {
        id: 'flujo-caja-proyectado',
        label: 'Flujo de caja proyectado',
        estado: 'activo',
        vista: 'FlujoCajaProyectadoView'
      },
      { id: 'sep-tes-1', label: '—', separator: true },
      {
        id: 'cxc',
        label: 'Cuentas por cobrar',
        estado: 'activo',
        vista: 'CuentasPorCobrarView'
      },
      {
        id: 'cxp',
        label: 'Cuentas por pagar',
        estado: 'activo',
        vista: 'CuentasPorPagarView'
      },
      {
        id: 'letras-pagares',
        label: 'Letras y pagarés',
        estado: 'proximamente',
        vista: 'LetrasPagaresView'
      },
      { id: 'sep-tes-2', label: '—', separator: true },
      {
        id: 'caja-chica',
        label: 'Caja chica (Fondo fijo)',
        estado: 'activo',
        vista: 'CajaChicaGestionView'
      }
    ]
  },
  {
    id: 'inventarios-activos',
    label: 'Inventarios y Activos',
    items: [
      {
        id: 'activos-fijos',
        label: 'Activos fijos',
        estado: 'activo',
        vista: 'ActivosFijosView'
      },
      {
        id: 'depreciacion-activos',
        label: 'Depreciación',
        estado: 'activo',
        vista: 'DepreciacionActivosView'
      },
      {
        id: 'inventario-kardex',
        label: 'Inventarios y Kardex',
        estado: 'activo',
        vista: 'InventarioKardexView'
      }
    ]
  },
  {
    id: 'estados-financieros',
    label: 'Estados Financieros',
    items: [
      {
        id: 'hoja-trabajo',
        label: 'Hoja de trabajo (10 columnas)',
        estado: 'activo',
        vista: 'HojaTrabajo10ColumnasView'
      },
      {
        id: 'estado-situacion',
        label: 'Estado de situación financiera',
        estado: 'activo',
        vista: 'BalanceGeneralView'
      },
      {
        id: 'estado-resultados',
        label: 'Estado de resultados',
        estado: 'activo',
        vista: 'EstadoResultadosView'
      },
      {id:'estado-cambios-patrimonio',label:'Estado de cambios en el patrimonio neto',estado:'activo',vista:'CambiosPatrimonioView'},
      {
        id: 'flujo-efectivo',
        label: 'Estado de flujo de efectivo',
        estado: 'activo',
        vista: 'FlujoEfectivoView'
      },
      {
        id:'notas-estados-financieros',label:'Notas a los estados financieros',estado:'activo',vista:'NotasEstadosFinancierosView'
      },
      {
        id: 'analisis-cuentas',
        label: 'Análisis de cuentas',
        estado: 'activo',
        vista: 'AnalisisCuentasView'
      }
    ]
  },
  {
    id: 'estudio',
    label: 'Estudio',
    items: [
      {
        id: 'cartera-empresas',
        label: 'Cartera de empresas',
        estado: 'activo',
        vista: 'MisEmpresasNivel1View'
      },
      {
        id: 'indicadores-estudio',
        label: 'Indicadores del estudio',
        estado: 'activo',
        vista: 'DashboardView'
      },
      {
        id: 'control-calidad',
        label: 'Control de calidad',
        estado: 'activo',
        vista: 'ControlCalidadEstudioView'
      },
      {
        id: 'biblioteca-plantillas',
        label: 'Biblioteca de plantillas',
        estado: 'activo',
        vista: 'BibliotecaPlantillasView'
      },
      {
        id: 'portal-cliente',
        label: 'Portal del cliente',
        estado: 'proximamente',
        vista: 'PortalClienteView'
      }
    ]
  },
  {
    id: 'herramientas',
    label: 'Herramientas',
    items: [
      {
        id: 'calculadora',
        label: 'Calculadora tributaria',
        estado: 'activo',
        vista: 'CalculadoraContableModal'
      },
      {
        id: 'tablas-maestras',
        label: 'Tablas maestras',
        children: [
          {
            id: 'tbl-clientes-prov',
            label: 'Clientes y proveedores',
            estado: 'activo',
            vista: 'ClientesProveedoresView'
          },
          {
            id: 'tbl-sunat',
            label: 'Tablas SUNAT',
            estado: 'activo',
            vista: 'TablasSunatView'
          },
          {
            id: 'tbl-tipos-cp',
            label: 'Tipos de comprobante',
            estado: 'activo',
            vista: 'TiposComprobanteView'
          },
          {
            id: 'tbl-tipo-cambio',
            label: 'Tipo de cambio SBS',
            estado: 'activo',
            vista: 'TipoCambioView'
          },
          {
            id: 'tbl-bancos',
            label: 'Bancos',
            estado: 'activo',
            vista: 'BancosView'
          },
          {
            id: 'tbl-unidades-medida',
            label: 'Unidades de medida',
            estado: 'activo',
            vista: 'UnidadesMedidaView'
          }
        ]
      },
      { id: 'sep-herr-1', label: '—', separator: true },
      {
        id: 'respaldos',
        label: 'Respaldos',
        estado: 'activo',
        vista: 'ModalBackupEmpresa',
        rolesPermitidos: ['ADMIN_ESTUDIO', 'ADMINISTRADOR']
      },
      {
        id: 'restaurar-demo',
        label: 'Restaurar datos de demostración',
        estado: 'activo',
        vista: 'AccionRestaurarDemo',
        rolesPermitidos: ['ADMIN_ESTUDIO', 'ADMINISTRADOR']
      },
      { id: 'sep-herr-2', label: '—', separator: true },
      {
        id: 'reglas-contabilizacion',
        label: 'Reglas de contabilización',
        estado: 'activo',
        vista: 'ReglasContabilizacionView',
        rolesPermitidos: ['ADMIN_ESTUDIO', 'ADMINISTRADOR']
      },
      {
        id: 'usuarios-permisos',
        label: 'Usuarios y permisos',
        estado: 'activo',
        vista: 'UsuariosPermisosView',
        rolesPermitidos: ['ADMIN_ESTUDIO', 'ADMINISTRADOR']
      },
      {
        id: 'auditoria-sistema',
        label: 'Auditoría del sistema',
        estado: 'activo',
        vista: 'MapaAuditoriaSistemaView'
      },
      {
        id: 'estilo-reporte',
        label: 'Estilo de reporte',
        children: [
          {
            id: 'formato-estandar',
            label: 'Formato estándar Atlob',
            estado: 'activo',
            vista: 'AccionFormatoEstandar'
          },
          {
            id: 'formato-corporativo',
            label: 'Formato corporativo',
            estado: 'activo',
            vista: 'AccionFormatoCorporativo'
          }
        ]
      }
    ]
  },
  {
    id: 'ayuda',
    label: 'Ayuda',
    items: [
      { id: 'manual-uso', label: 'Manual de uso', estado: 'activo', vista: 'ManualUsoView' },
      {
        id: 'guia-rapida',
        label: 'Guía rápida y atajos',
        estado: 'activo',
        vista: 'GuiaRapidaAtajosView'
      },
      {
        id: 'estado-conexion-sunat',
        label: 'Estado de conexión SUNAT',
        estado: 'activo',
        vista: 'SunatSyncView'
      },
      { id: 'sep-ayuda-1', label: '—', separator: true },
      {
        id: 'acerca-de',
        label: 'Acerca de Atlob Consultores ERP',
        estado: 'activo',
        vista: 'AcercaDeModal'
      }
    ]
  }
];

export function facturacionEnDesarrollo(id: string) {
  return ['facturacion','notas-credito-debito','consulta-comprobantes'].includes(id)
    || CATALOGO_MENU.find(g => g.id === 'facturacion')?.items.some(item => item.id === id);
}

const EXCLUIDAS_CONTABLE = new Set(['emitir-cp', 'consulta-cp', 'consulta-comprobantes', 'restaurar-demo']);

function opcionesPublicadas(items: MenuItem[]): MenuItem[] {
  const resultado: MenuItem[] = [];
  for (const item of items) {
    if (EXCLUIDAS_CONTABLE.has(item.id) || item.estado === 'proximamente') continue;
    const children = item.children ? opcionesPublicadas(item.children) : undefined;
    if (item.children && !children?.length) continue;
    if (item.separator && (!resultado.length || resultado.at(-1)?.separator)) continue;
    resultado.push({ ...item, ...(children ? { children } : {}) });
  }
  if (resultado.at(-1)?.separator) resultado.pop();
  return resultado;
}

/** Menú de la distribución contable, sin accesos a operaciones no disponibles. */
export const MENU_DATA: MenuGroup[] = CATALOGO_MENU.map(grupo => ({ ...grupo, items: opcionesPublicadas(grupo.items) }));

export function esOpcionFueraAlcanceContable(id: string): boolean {
  return facturacionEnDesarrollo(id) || EXCLUIDAS_CONTABLE.has(id)
    || obtenerItemsHojaMenu(CATALOGO_MENU).some(item => item.id === id && item.estado !== 'activo');
}

/** Devuelve las opciones publicadas con su ruta jerárquica y metadatos. */
export function obtenerItemsHojaMenu(grupos: MenuGroup[] = MENU_DATA): MenuLeafResolved[] {
  const resultado: MenuLeafResolved[] = [];

  for (const grupo of grupos) {
    for (const item of grupo.items) {
      if (item.separator) continue;
      if (item.children && item.children.length > 0) {
        for (const sub of item.children) {
          if (sub.separator) continue;
          resultado.push({
            id: sub.id,
            label: sub.label,
            rutaCompleta: `${grupo.label} › ${item.label} › ${sub.label}`,
            grupoId: grupo.id,
            grupoLabel: grupo.label,
            shortcut: sub.shortcut,
            estado: sub.estado || 'activo',
            vista: sub.vista || '',
            rolesPermitidos: sub.rolesPermitidos
          });
        }
      } else {
        resultado.push({
          id: item.id,
          label: item.label,
          rutaCompleta: `${grupo.label} › ${item.label}`,
          grupoId: grupo.id,
          grupoLabel: grupo.label,
          shortcut: item.shortcut,
          estado: item.estado || 'activo',
          vista: item.vista || '',
          rolesPermitidos: item.rolesPermitidos
        });
      }
    }
  }

  return resultado;
}

/**
 * Evalúa si el rol actual tiene permiso sobre un ítem del menú.
 */
export function tienePermisoMenu(item: { rolesPermitidos?: RolSistema[] }, rolActual: string): boolean {
  if (!item.rolesPermitidos || item.rolesPermitidos.length === 0) return true;
  const upper = (rolActual || '').toUpperCase();
  const normalizado: RolSistema =
    upper.includes('ADMIN')
      ? 'ADMIN_ESTUDIO'
      : upper.includes('CONTADOR')
      ? 'CONTADOR'
      : upper.includes('ASISTENTE')
      ? 'ASISTENTE'
      : 'AUDITOR';
  return item.rolesPermitidos.includes(normalizado);
}
