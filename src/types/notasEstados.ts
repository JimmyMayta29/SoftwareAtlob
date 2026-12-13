export interface EntradaNotaEstado {
 id?:string;version?:number;periodo:string;numero:number;titulo:string;contenido:string;
 cuentas:string[];naturaleza:'DEUDORA'|'ACREEDORA';
}
export interface NotaEstadoFinanciero extends EntradaNotaEstado {
 id:string;version:number;importeActual:number|null;importeAnterior:number|null;
 createdAt:string;updatedAt:string;
 generada?:boolean;grupoPrincipal?:string;detalle?:DetalleNotaEstado[];
}
export interface DetalleNotaEstado {
 codigoCuenta:string;nombreCuenta:string;anexoDocumento:string;anexoNombre:string;
 documento:string;fecha:string;importeActual:number;importeAnterior:number;
}
