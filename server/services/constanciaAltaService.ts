import { PdfTextoNativoAdapter } from './conciliacion/importacion/pdfTextoAdapter';

const normalizar = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
function fechaIso(s: string) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s);
  const iso = m ? `${m[3]}-${m[2]}-${m[1]}` : '';
  if (!iso || isNaN(Date.parse(iso)) || new Date(iso).toISOString().slice(0, 10) !== iso) throw new Error('CONSTANCIA_FECHA_INVALIDA');
  return iso;
}
function separarNombre(nombre: string) {
  const partes = nombre.split(/\s+/);
  const particulas = new Set(['DE','DEL','LA','LAS','LOS','SAN','SANTA','VAN','VON','MC','MAC','DA','DOS']);
  const apellido = () => {
    const salida: string[] = [];
    while (partes.length) { const p = partes.shift()!; salida.push(p); if (!particulas.has(normalizar(p))) break; }
    return salida.join(' ');
  };
  const ape_pat = apellido(), ape_mat = apellido(), nombres = partes.join(' ');
  if (!ape_pat || !ape_mat || !nombres) throw new Error('CONSTANCIA_NOMBRE_INCOMPLETO');
  return {ape_pat, ape_mat, nombres};
}

export function analizarConstanciaAlta(buffer:Buffer, rucEmpresa:string) {
  return leerConstancia(buffer,rucEmpresa);
}

// Las fichas de modificación y baja solo se reciben del conector de lectura SOL.
function leerConstancia(buffer: Buffer, rucEmpresa: string, origen?:'ACTIVO'|'BAJA') {
  if (!Buffer.isBuffer(buffer) || buffer.length > 5 * 1024 * 1024 || !buffer.subarray(0, 5).equals(Buffer.from('%PDF-'))) throw new Error('CONSTANCIA_PDF_INVALIDO: Seleccione una constancia PDF de hasta 5 MB.');
  const lineas = new PdfTextoNativoAdapter().extraerLineasTexto(buffer);
  const buscar = (patron: RegExp) => lineas.find(l => patron.test(normalizar(l))) || '';
  const contenido = normalizar(lineas.join('\n'));
  if (!origen && (!contenido.includes('CONSTANCIA DE ALTA DEL TRABAJADOR') || !contenido.includes('FORMULARIO 1604-1') || contenido.includes('CONSTANCIA DE BAJA') || contenido.includes('CONSTANCIA DE MODIFICACION'))) throw new Error('CONSTANCIA_SOLO_ALTA: Se admite únicamente la constancia de alta, formulario 1604-1.');
  const ruc = buscar(/^NUMERO DE RUC:/).match(/\b\d{11}\b/)?.[0];
  if (!ruc || ruc !== rucEmpresa) throw new Error('CONSTANCIA_OTRA_EMPRESA: El empleador del documento no corresponde a la empresa seleccionada.');
  const documentos = lineas.filter(l => /^TIPO Y NUMERO DE DOCUMENTO:/.test(normalizar(l)));
  if (documentos.length !== 1) throw new Error('CONSTANCIA_UN_TRABAJADOR: El PDF debe contener la constancia de un solo trabajador.');
  const nacimiento = contenido.match(/FECHA DE NACIMIENTO\s*:\s*(\d{2}\/\d{2}\/\d{4})/);
  const fecha_nacimiento = nacimiento ? fechaIso(nacimiento[1]) : undefined;
  const doc = documentos[0].split(':').slice(1).join(':').split(/Fecha de nacimiento/i)[0].trim();
  const tip_doc = /DNI/.test(normalizar(doc)) ? '01' : /EXTRANJER|\bCE\b|\bCARNE\s+EXT\b/.test(normalizar(doc)) ? '04' : /PASAPORTE/.test(normalizar(doc)) ? '07' : '';
  const num_doc = doc.match(/-\s*([A-Z0-9]{8,15})\s*$/i)?.[1].toUpperCase();
  if (!tip_doc || !num_doc) throw new Error('CONSTANCIA_DOCUMENTO_INVALIDO');
  const nombre_completo = buscar(/^APELLIDOS Y NOMBRES:/).replace(/^[^:]+:\s*/, '').trim();
  if(origen==='BAJA'){
    const baja=contenido.match(/FECHA DE BAJA\s*:\s*(\d{2}\/\d{2}\/\d{4})/);
    if(!baja||!/CONSTANCIA DE BAJA DE(L)? TRABAJADOR/.test(contenido))throw new Error('PADRON_INCOMPLETO');
    return {tip_doc:tip_doc as '01'|'04'|'07',num_doc,fecha_nacimiento,...separarNombre(nombre_completo),nombre_completo,
      fecha_ingreso:'',fecha_cese:fechaIso(baja[1]),estado:'CESADO' as const,cargo:'',regimen_laboral:'',
      regimen_pensionario:'',cuspp:'',sueldo_basico:0,fuente:'SOL' as const,
      advertencias:['Baja del histórico SOL. Verifique el ingreso y el vínculo antes de aplicar.']};
  }
  if(origen && !/CONSTANCIA DE (ALTA|MODIFICACION)/.test(contenido))throw new Error('PADRON_INCOMPLETO');
  const inicio = lineas.findIndex(l => /^PERIODOS LABORALES:/.test(normalizar(l)));
  const fin = lineas.findIndex((l, i) => i > inicio && /^TIPOS DE TRABAJADOR:/.test(normalizar(l)));
  if (inicio < 0 || fin <= inicio) throw new Error('CONSTANCIA_PERIODO_NO_ENCONTRADO');
  const periodos = lineas.slice(inicio + 1, fin).filter(l => /^\d{2}\/\d{2}\/\d{4}\b/.test(l)).map(l => {
    const fechas = l.match(/\d{2}\/\d{2}\/\d{4}/g)!;
    return {inicio: fechaIso(fechas[0]), fin: fechas[1] ? fechaIso(fechas[1]) : ''};
  });
  const activos = periodos.filter(p => !p.fin);
  if (activos.length > 1 || !periodos.length) throw new Error('CONSTANCIA_PERIODO_AMBIGUO');
  const periodo = activos[0] || periodos.sort((a, b) => b.inicio.localeCompare(a.inicio))[0];
  if (periodo.fin && periodo.fin < periodo.inicio) throw new Error('CONSTANCIA_FECHA_INVALIDA');
  const pensionInicio = lineas.findIndex(l => /^REGIMEN PENSIONARIO:/.test(normalizar(l)));
  const pensionFin = lineas.findIndex((l, i) => i > pensionInicio && /^APORTE AL SCTR:/.test(normalizar(l)));
  const pensiones = lineas.slice(pensionInicio + 1, pensionFin < 0 ? undefined : pensionFin).flatMap(l => {
    const n = normalizar(l);
    const fechas = l.match(/\d{2}\/\d{2}\/\d{4}/g);
    const regimen = n.match(/INTEGRA|PRIMA|HABITAT|PROFUTURO|ONP|19990|SISTEMA NACIONAL/);
    if (!fechas || !regimen) return [];
    return [{regimen: /ONP|19990|NACIONAL/.test(regimen[0]) ? 'ONP' : regimen[0], inicio: fechaIso(fechas[0]), fin: fechas[1] ? fechaIso(fechas[1]) : '', cuspp: l.match(/\b(?=[A-Z0-9]{12}\b)(?=[A-Z0-9]*[A-Z])(?=[A-Z0-9]*\d)[A-Z0-9]{12}\b/i)?.[0].toUpperCase() || ''}];
  });
  if (!pensiones.length) throw new Error('CONSTANCIA_PENSION_NO_ENCONTRADA');
  const pension = pensiones.filter(p => !p.fin).sort((a, b) => b.inicio.localeCompare(a.inicio))[0] || pensiones.sort((a, b) => b.inicio.localeCompare(a.inicio))[0];
  const historico = pensiones.find(p => p.regimen === pension.regimen && p.cuspp);
  const advertencias = ['Verifique la separación de apellidos y nombres antes de aplicar la ficha.'];
  if (!pension.cuspp && pension.regimen !== 'ONP' && historico) advertencias.push('El CUSPP se propone desde un período anterior de la misma AFP; confirme su vigencia.');
  const regimen_laboral = normalizar(buscar(/^REGIMEN LABORAL:/).split(/Categoria ocupacional/i)[0].replace(/^[^:]+:\s*/, '').trim());
  const cargo = buscar(/^OCUPACION:/).split(/Tipo de contrato/i)[0].replace(/^[^:]+:\s*/, '').trim();
  const contrato = normalizar(buscar(/^OCUPACION:/).split(/Tipo de contrato:\s*/i)[1] || '');
  const sueldo = buscar(/REMUNERACION BASICA INICIAL:/).match(/inicial:\s*([\d,.]+)\s*$/i)?.[1];
  const sueldo_basico = sueldo ? Number(sueldo.replaceAll(',', '')) : 0;
  if (!sueldo_basico) advertencias.push('La constancia no informa remuneración inicial; complétela antes de aplicar.');
  const aporte_sctr = /APORTE AL SCTR:\s*SI/.test(contenido);
  if (aporte_sctr) advertencias.push('El documento informa SCTR. Confirme los datos de la póliza y sus tasas; no se deducen del PDF.');
  return {
    tip_doc: tip_doc as '01' | '04' | '07', num_doc, fecha_nacimiento, ...separarNombre(nombre_completo), nombre_completo,
    fecha_ingreso: periodo.inicio, fecha_cese: periodo.fin, estado: periodo.fin ? 'CESADO' as const : 'ACTIVO' as const,
    cargo, regimen_laboral, regimen_pensionario: pension.regimen, cuspp: pension.cuspp || historico?.cuspp || '', sueldo_basico,
    tipo_contrato: /NECES|MODALIDAD|MERCADO|INICIO O INCREM/.test(contrato) ? 'SUJETO_MODALIDAD' : /INDETERMINADO/.test(contrato) ? 'INDETERMINADO' : undefined,
    aporte_sctr, fuente: origen?'SOL' as const:'CONSTANCIA_PDF' as const, advertencias
  };
}

export function analizarPadronSol(registros:unknown,ruc:string){
  if(!Array.isArray(registros)||!registros.length||registros.length>30000)throw new Error('PADRON_INCOMPLETO');
  const unicos=new Map<string,ReturnType<typeof leerConstancia>>();
  let total=0;
  for(const archivo of registros){
    const m=/^(ACTIVO|BAJA)_([A-Z0-9]{8,15})\.pdf$/.exec(archivo?.name);
    if(!m||typeof archivo.base64!=='string')throw new Error('PADRON_INCOMPLETO');
    const pdf=Buffer.from(archivo.base64,'base64');
    total+=pdf.length;
    if(total>10*1024*1024)throw new Error('PADRON_INCOMPLETO');
    const dato=leerConstancia(pdf,ruc,m[1] as 'ACTIVO'|'BAJA');
    if(dato.num_doc!==m[2]|| (m[1]==='ACTIVO' && dato.estado!=='ACTIVO')) throw new Error('PADRON_INCOMPLETO');
    const id=dato.tip_doc+':'+dato.num_doc;
    const otro=unicos.get(id);
    if(otro){
      const alta=dato.estado==='ACTIVO'?dato:otro;
      const baja=dato.estado==='CESADO'?dato:otro;
      if(otro.estado===dato.estado || baja.fecha_cese>=alta.fecha_ingreso)throw new Error('PADRON_INCOMPLETO');
      alta.advertencias.push('Existe una baja anterior al reingreso. Revise los períodos laborales.');
      unicos.set(id,alta);
    }else unicos.set(id,dato);
  }
  return [...unicos.values()];
}
