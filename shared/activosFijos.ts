export type CategoriaActivo = 'EDIFICIOS' | 'VEHICULOS' | 'MAQUINARIA' | 'EQUIPOS_COMPUTO' | 'MUEBLES_ENSERES' | 'OTROS';

export const CUENTAS_ACTIVO_CATEGORIA: Record<CategoriaActivo, { activo: string; gasto: string; acumulada: string; anterior: string }> = {
  EDIFICIOS: { activo: '33211', gasto: '68412', acumulada: '39512', anterior: '39132' },
  VEHICULOS: { activo: '33411', gasto: '68414', acumulada: '39514', anterior: '39134' },
  MAQUINARIA: { activo: '33311', gasto: '68413', acumulada: '39513', anterior: '39133' },
  EQUIPOS_COMPUTO: { activo: '33611', gasto: '68416', acumulada: '39516', anterior: '39136' },
  MUEBLES_ENSERES: { activo: '33511', gasto: '68415', acumulada: '39515', anterior: '39135' },
  OTROS: { activo: '33691', gasto: '68416', acumulada: '39516', anterior: '39135' },
};

export function categoriaPorCuentaActivo(codigo: string): CategoriaActivo {
  if (codigo.startsWith('332')) return 'EDIFICIOS';
  if (codigo.startsWith('333')) return 'MAQUINARIA';
  if (codigo.startsWith('334')) return 'VEHICULOS';
  if (codigo.startsWith('335')) return 'MUEBLES_ENSERES';
  if (codigo.startsWith('3361')) return 'EQUIPOS_COMPUTO';
  return 'OTROS';
}

export function cuentaNormalmenteDepreciable(codigo: string) {
  return /^33[0234567]/.test(codigo);
}

export interface DatosFichaActivo {
  codigoActivo: string;
  descripcion: string;
  categoria: CategoriaActivo;
  fechaAdquisicion: string;
  fechaInicioUso: string;
  moneda?: 'PEN' | 'USD';
  valorAdquisicion: number;
  tipoCambio?: number;
  vidaUtilMesesFinanciera?: number;
  tasaDepreciacionTributariaAnual?: number;
  cuentaActivoPCGE?: string;
  cuentaDepreciacionPCGE?: string;
  centroCosto?: string;
  marca?: string;
  modelo?: string;
  seriePlaca?: string;
  depreciable?: boolean;
  depreciacionInicialFinanciera?: number;
  depreciacionInicialTributaria?: number;
  fechaCorteDepreciacionInicial?: string | null;
}

export interface CuentaSaldoActivo {
  codigo: string;
  nombre: string;
  saldo: number;
  primeraFecha?: string;
}

export interface CuentaRegistroActivo {
  grupo: string;
  nombre: string;
  cuentasActivo: CuentaSaldoActivo[];
  cuentasDepreciacion: CuentaSaldoActivo[];
  costoContable: number;
  depreciacionContable: number | null;
  netoContable: number | null;
  depreciacionCompartida: boolean;
  costoEnFichas: number;
  depreciacionEnFichas: number;
  cantidadFichas: number;
  diferenciaCosto: number;
}

export interface RegistroActivosDesdeDiario {
  empresaId: string;
  periodo: string;
  cuentas: CuentaRegistroActivo[];
  cuentasDisponibles: Array<{ codigo: string; nombre: string }>;
  depreciacionesSinAsignar: CuentaSaldoActivo[];
  totales: { costo: number; depreciacion: number; neto: number };
}
