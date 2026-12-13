export interface CasillaEstadoAnual {
  casilla: string;
  concepto: string;
  seccion: 'ACTIVO' | 'PASIVO' | 'PATRIMONIO' | 'RESULTADOS';
  importeContable: number;
  importeDeclaracion: number;
  total?: boolean;
}
export interface EstadosRentaAnual {
  empresaId: string;
  anio: number;
  situacion: CasillaEstadoAnual[];
  resultados: CasillaEstadoAnual[];
  ingresosBrutos: number;
  costosGastos: number;
  utilidadAntesImpuestos: number;
  controles: {
    diferenciaBalance: number;
    diferenciaRedondeo: number;
    cuentasSinClasificar: string[];
    gastosPorRevisar: number;
    asientosConsultados: number;
  };
}
