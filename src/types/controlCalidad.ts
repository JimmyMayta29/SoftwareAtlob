export type EstadoControlCalidad = 'CONFORME' | 'PENDIENTE' | 'OBSERVADO' | 'SIN_DATOS';
export interface ControlCalidad {
  id: string;
  titulo: string;
  estado: EstadoControlCalidad;
  detalle: string;
  modulo: string;
}
export interface ResultadoControlCalidad {
  empresaId: string;
  periodo: string;
  consultadoEn: string;
  controles: ControlCalidad[];
}
