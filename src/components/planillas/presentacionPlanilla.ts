import {columnasPlanilla, type ColumnaPlanilla, type LineaPlanilla} from './columnasPlanilla';

export const formatoValorPlanilla=(valor:number|null,unidad:string)=>valor===null?'—':!Number.isFinite(valor)?'Inválido':valor.toLocaleString('es-PE',{minimumFractionDigits:unidad==='días'||unidad==='min'?0:2,maximumFractionDigits:2});

export function anchosColumnasPlanilla(lineas:LineaPlanilla[],totales:Record<string,number|null>):Record<string,number> {
  return Object.fromEntries(columnasPlanilla.map(c=>{
    const minimo=c.unidad==='S/'?84:c.unidad==='horas'?64:54;
    const longitud=Math.max(formatoValorPlanilla(totales[c.id]??null,c.unidad).length,...lineas.map(l=>formatoValorPlanilla(c.valor(l),c.unidad).length));
    // Reserva para cifras monoespaciadas a 11px, relleno y bordes del editor.
    return [c.id,Math.max(minimo,longitud*7+24)];
  }));
}

const etiquetas:Record<string,string>={diasBase:'Base',diasLaborados:'Lab.',faltasDias:'Faltas',licenciaDias:'Lic. s/goce',vacacionesDias:'Vacac.',subsidioEnfermedadDias:'Subs. incap.',subsidioMaternidadDias:'Subs. matern.',descansoDias:'Desc. CC',feriadosDias:'Fer. CC',horasOrdinarias:'Ord.',horas25:'25%/60%',horas35:'35%/100%',he25:'H.E. 25%/60%',he35:'H.E. 35%/100%',afpComplementaria:'AFP compl.',afpComplementariaEmpleador:'AFP compl.'};
export const tituloColumnaPlanilla=(columna:ColumnaPlanilla)=>etiquetas[columna.id]??columna.titulo;

export function documentoTrabajadorPlanilla(l:LineaPlanilla):string {
  const tipo=String(l.detalleCalculo?.trabajador?.tipoDocumento??'').trim();
  const etiqueta=({'1':'DNI','01':'DNI','4':'CE','04':'CE','7':'Pasaporte','07':'Pasaporte'} as Record<string,string>)[tipo]||(tipo?`Tipo ${tipo}`:'Tipo no registrado');
  return `${etiqueta} ${l.trabajadorDocumento}`;
}
