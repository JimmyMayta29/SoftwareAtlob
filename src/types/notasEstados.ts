export interface EntradaNotaEstado {
 id?:string;version?:number;periodo:string;numero:number;titulo:string;contenido:string;
 cuentas:string[];naturaleza:'DEUDORA'|'ACREEDORA';
}
export interface NotaEstadoFinanciero extends EntradaNotaEstado {
 id:string;version:number;importeActual:number|null;importeAnterior:number|null;
 createdAt:string;updatedAt:string;
}
