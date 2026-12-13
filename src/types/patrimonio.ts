export const COMPONENTES_PATRIMONIO=[
 {id:'capital',nombre:'Capital',cuentas:['50']},{id:'acciones',nombre:'Acciones de inversión',cuentas:['51']},
 {id:'adicional',nombre:'Capital adicional',cuentas:['52']},{id:'otros',nombre:'Otros componentes',cuentas:['53','54','55']},
 {id:'noRealizados',nombre:'Resultados no realizados',cuentas:['56']},{id:'revaluacion',nombre:'Excedente de revaluación',cuentas:['57']},
 {id:'reservas',nombre:'Reservas',cuentas:['58']},{id:'acumulados',nombre:'Resultados acumulados',cuentas:['59']},
 {id:'resultado',nombre:'Resultado del ejercicio',cuentas:[]}
] as const;
export type ComponentePatrimonio=typeof COMPONENTES_PATRIMONIO[number]['id'];
export type ImportesPatrimonio=Record<ComponentePatrimonio|'total',number>;
export interface MovimientoPatrimonio {id:string;fecha:string;cuo:string;glosa:string;importes:ImportesPatrimonio}
export interface EstadoCambiosPatrimonio {empresaId:string;periodo:string;saldoInicial:ImportesPatrimonio;movimientos:MovimientoPatrimonio[];resultadoDelEjercicio:number;saldoFinal:ImportesPatrimonio;totalSegunDiario:number;diferenciaConciliacion:number;asientosConsultados:number}
