export interface ConceptoConciliacionTributaria {
  id: string;
  codigo: string;
  descripcion: string;
  baseLegal: string;
  monto: number;
}

export interface TramoCalculoRentaAnual {
  tramo: string;
  topeUit: number | null;
  topeSoles: number | null;
  baseAfecta: number;
  tasaPorcentaje: number;
  impuestoTramo: number;
}

export interface CalculoDjAnualRenta {
  id?: string;
  empresaId: string;
  anio: number;
  regimenTributario: 'REGIMEN_GENERAL' | 'MYPE_TRIBUTARIO';
  uitAplicable: number;
  ingresosBrutosAnuales: number;
  costoGastoContableAnual: number;
  utilidadContableAntesImpuestos: number;
  totalAdiciones: number;
  adicionesDetalle: ConceptoConciliacionTributaria[];
  totalDeducciones: number;
  deduccionesDetalle: ConceptoConciliacionTributaria[];
  rentaNetaAntesPerdidas: number;
  sistemaCompensacionPerdidas: 'SISTEMA_A' | 'SISTEMA_B';
  perdidaArrastrableDeclarada: number;
  perdidaCompensadaEjercicio: number;
  saldoPerdidaArrastrableSiguienteAnio: number;
  rentaNetaImponible: number;
  tramosCalculo: TramoCalculoRentaAnual[];
  impuestoRentaCalculado: number;
  tasaEfectiva: number; // Porcentaje
  totalCreditos: number;
  creditosDetalle: {
    pagosACuentaMensuales: number;
    saldoAFavorAnterior: number;
    itanPagado: number;
  };
  saldoPorRegularizar: number; // Si > 0 por pagar a SUNAT; si < 0 saldo a favor contribuyente
  saldoAFavorContribuyente: number;
  estadoDeclaracion: 'POR_PAGAR_SUNAT' | 'SALDO_A_FAVOR';
  updatedAt: string;
}

export interface ParametrosCalculoDjAnual {
  regimen?: 'REGIMEN_GENERAL' | 'MYPE_TRIBUTARIO';
  utilidadContableOverride?: number;
  adicionesManuales?: ConceptoConciliacionTributaria[];
  reemplazarAdicionesBase?: boolean;
  deduccionesManuales?: ConceptoConciliacionTributaria[];
  reemplazarDeduccionesBase?: boolean;
  sistemaCompensacionPerdidas?: 'SISTEMA_A' | 'SISTEMA_B';
  perdidaArrastrableDeclarada?: number;
  pagosACuentaMensualesOverride?: number;
  saldoAFavorAnterior?: number;
  itanPagado?: number;
}
