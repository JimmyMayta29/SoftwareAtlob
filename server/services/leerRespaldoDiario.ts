import AdmZip from 'adm-zip';
import { fechaDiario, importeEnCentimos, type AsientoDiarioExterno, type DetalleDiarioExterno } from './leerDiario51';

const LIMITE_TABLA = 32 * 1024 * 1024;
const patrones = /^(?:(CCC|CCD|CCO)([A-Z0-9]{2})(\d{2})|(CAN|CPM)([A-Z0-9]{2}))\.DBF$/;
const caracteres = new TextDecoder('windows-1252');
type Registro = Record<string, string>;

function leerTabla(archivo: Buffer, requeridos: string[], opcionales: string[]) {
  const error = new Error('Tabla DBF incompleta o incompatible.');
  if (archivo.length < 33 || ![0x03, 0x83].includes(archivo[0])) throw error;
  const cantidad = archivo.readUInt32LE(4);
  const cabecera = archivo.readUInt16LE(8);
  const longitud = archivo.readUInt16LE(10);
  if (cantidad > 150000 || cabecera < 33 || longitud < 2 || cabecera + longitud * cantidad > archivo.length) throw error;
  const campos = new Map<string, { posicion: number; ancho: number }>();
  let posicion = 1;
  let descriptor = 32;
  while (descriptor < cabecera && archivo[descriptor] !== 13) {
    if (descriptor + 32 >= cabecera) throw error;
    const nombre = archivo.subarray(descriptor, descriptor + 11).toString('ascii').split('\0')[0];
    const ancho = archivo[descriptor + 16];
    if (!/^[A-Z][A-Z_0-9]*$/.test(nombre) || !ancho || campos.has(nombre)) throw error;
    campos.set(nombre, { posicion, ancho });
    descriptor += 32;
    posicion += ancho;
  }
  if (archivo[descriptor] !== 13 || posicion !== longitud || requeridos.some(campo => !campos.has(campo))) throw error;
  const criterios = [...campos].filter(([campo]) => requeridos.includes(campo) || opcionales.includes(campo));
  const registros: Registro[] = [];
  for (let i = 0; i < cantidad; i++) {
    const inicio = cabecera + i * longitud;
    if (archivo[inicio] === 42) continue;
    if (archivo[inicio] !== 32) throw error;
    registros.push(Object.fromEntries(criterios.map(([campo, { posicion, ancho }]) =>
      [campo, caracteres.decode(archivo.subarray(inicio + posicion, inicio + posicion + ancho)).trim()])));
  }
  return registros;
}

function localizarTablas(archivos: Buffer[]) {
  const tablas = new Map<string, ReturnType<AdmZip['getEntries']>[number]>();
  let contieneAccess = false;
  for (const archivo of archivos) {
    let entradas;
    try { entradas = new AdmZip(archivo).getEntries(); }
    catch { throw new Error('Uno de los archivos ZIP está dañado.'); }
    if (entradas.length > 600) throw new Error('Un ZIP supera el máximo de archivos admitidos.');
    for (const entrada of entradas) {
      if (entrada.isDirectory) continue;
      const nombre = entrada.entryName.split(/[\\/]/).at(-1)!.toUpperCase();
      if (/\.(?:MDB|ACCDB)$/.test(nombre)) contieneAccess = true;
      if (!patrones.test(nombre)) continue;
      if (tablas.has(nombre)) throw new Error('Una tabla del respaldo está duplicada.');
      if (entrada.header.size > LIMITE_TABLA || entrada.header.flags & 1) throw new Error('Una tabla es demasiado grande o está protegida por contraseña.');
      tablas.set(nombre, entrada);
    }
  }
  const cabeceras = [...tablas.keys()].filter(nombre => nombre.startsWith('CCC'));
  const detalles = [...tablas.keys()].filter(nombre => nombre.startsWith('CCD'));
  if (cabeceras.length !== 1 || detalles.length !== 1 || cabeceras[0].slice(3) !== detalles[0].slice(3)) {
    if (contieneAccess && !cabeceras.length && !detalles.length) {
      throw new Error('El ZIP contiene una base Access. Exporte el Libro Diario 5.1 en TXT para importar los movimientos.');
    }
    throw new Error('El respaldo debe incluir las tablas de cabecera y detalle de una misma empresa y ejercicio.');
  }
  const clave = cabeceras[0].slice(3, 7);
  const leer = (nombre: string, campos: string[], opcionales: string[] = []) => {
    const entrada = tablas.get(`${nombre}.DBF`);
    if (!entrada) return [];
    let buffer;
    try { buffer = entrada.getData(); }
    catch { throw new Error('No se pudo leer una tabla del respaldo.'); }
    return leerTabla(buffer, campos, opcionales);
  };
  return { clave, leer };
}

function fechaDbf(valor?: string) {
  if (!valor) return null;
  return fechaDiario(valor.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3'));
}

function importeDetalle(fila: Registro, anexo?: Registro) {
  const debe = importeEnCentimos(fila.DMNIMPOR || '0');
  const dolares = importeEnCentimos(fila.DUSIMPOR || '0');
  const documento = fila.DNUMDOC || '';
  const partes = /^([A-Z0-9]{1,10})-(\S+)$/i.exec(documento);
  const anexoNumero = anexo?.ARUC || (/^(\d{8}|\d{11})$/.test(fila.DCODANE || '') ? fila.DCODANE : '');
  const anexoTipoDoc = /^\d{11}$/.test(anexoNumero) ? '6' : /^\d{8}$/.test(anexoNumero) ? '1' : null;
  if (!['D', 'H'].includes(fila.DDH) || !fila.DCUENTA || !/^\d{1,9}$/.test(fila.DSECUE)) throw new Error('Detalle inválido.');
  const esDebe = fila.DDH === 'D';
  const detalle: DetalleDiarioExterno = {
    linea: 0, cuentaCodigo: fila.DCUENTA, centroCostoCodigo: fila.DCENCOS, docTipo: fila.DTIPDOC,
    docSerie: partes?.[1], docNumero: partes?.[2] ?? documento, fechaEmision: fechaDbf(fila.DFECDOC2),
    fechaVencimiento: fechaDbf(fila.DFECVEN2), anexoNumero, anexoTipoDoc,
    anexoNombre: anexo?.ADESANE, glosaLinea: fila.DGLOSA || fila.DXGLOSA || null,
    debe: esDebe ? Number(debe) / 100 : 0, haber: esDebe ? 0 : Number(debe) / 100,
    debeMe: esDebe ? Number(dolares) / 100 : 0, haberMe: esDebe ? 0 : Number(dolares) / 100,
    correlativoPle: `M${Number(fila.DSECUE)}`,
  };
  return { detalle, debe: esDebe ? debe : 0n, haber: esDebe ? 0n : debe };
}

export function leerRespaldoDiario(archivos: Buffer[]) {
  const { clave, leer } = localizarTablas(archivos);
  const tercero = new Map(leer(`CAN${clave.slice(0, 2)}`, ['AVANEXO', 'ACODANE', 'ARUC'], ['ADESANE']).map(f => [`${f.AVANEXO}:${f.ACODANE}`, f]));
  const catalogo = leer(`CPM${clave.slice(0, 2)}`, ['PCUENTA', 'PDESCRI']);
  const nombreOrigen = leer(`CCO${clave}`, ['ZCIA'])[0]?.ZCIA;
  const cabeceras = leer(`CCC${clave}`, ['CSUBDIA', 'CCOMPRO', 'CFECCOM2', 'CCODMON', 'CTIPCAM', 'CSITUA'], ['CGLOSA']);
  const detalles = leer(`CCD${clave}`, ['DSUBDIA', 'DCOMPRO', 'DSECUE', 'DFECCOM2', 'DCUENTA', 'DDH', 'DMNIMPOR', 'DUSIMPOR'],
    ['DVANEXO', 'DCODANE', 'DCENCOS', 'DTIPDOC', 'DNUMDOC', 'DFECDOC2', 'DFECVEN2', 'DGLOSA', 'DXGLOSA']);
  const grupos = new Map<string, Registro[]>();
  for (const detalle of detalles) {
    const id = `${detalle.DSUBDIA}:${detalle.DCOMPRO}`;
    const grupo = grupos.get(id) ?? [];
    grupo.push(detalle);
    grupos.set(id, grupo);
  }
  const periodos = new Map<string, { periodo: string; cabeceras: number; conDetalle: number; sinImporte: number; observados: number; importables: number }>();
  const vistos = new Set<string>();
  const asientos: AsientoDiarioExterno[] = [];
  for (const cabecera of cabeceras) {
    const { CSUBDIA, CCOMPRO, CCODMON, CTIPCAM, CSITUA } = cabecera;
    const id = `${CSUBDIA}:${CCOMPRO}`;
    if (!/^[A-Z0-9]{2}:\d{6}$/i.test(id) || vistos.has(id)) throw new Error('El respaldo contiene cabeceras duplicadas o inválidas.');
    vistos.add(id);
    const fecha = fechaDbf(cabecera.CFECCOM2);
    if (!fecha || fecha.slice(2, 4) !== clave.slice(2)) throw new Error('La fecha de una cabecera difiere del ejercicio del respaldo.');
    const periodo = fecha.slice(0, 7);
    const resumen = periodos.get(periodo) ?? { periodo, cabeceras: 0, conDetalle: 0, sinImporte: 0, observados: 0, importables: 0 };
    periodos.set(periodo, resumen);
    resumen.cabeceras++;
    const filas = grupos.get(id);
    if (!filas?.length) continue;
    resumen.conDetalle++;
    try {
      const moneda = CCODMON === 'US' ? 'USD' : 'PEN';
      const tipoCambio = Number(CTIPCAM) || (moneda === 'PEN' ? 1 : 0);
      if (!['F', 'P'].includes(CSITUA) || !['MN', 'US'].includes(CCODMON) || !(tipoCambio > 0 && tipoCambio < 10000)) throw new Error('Cabecera inválida.');
      const secuencias = new Set<string>();
      const lineas = filas.map(fila => {
        if (secuencias.has(fila.DSECUE) || fechaDbf(fila.DFECCOM2) !== fecha) throw new Error('Detalle inconsistente.');
        secuencias.add(fila.DSECUE);
        return importeDetalle(fila, tercero.get(`${fila.DVANEXO}:${fila.DCODANE}`));
      });
      const debe = lineas.reduce((total, linea) => total + linea.debe, 0n);
      const haber = lineas.reduce((total, linea) => total + linea.haber, 0n);
      if (debe !== haber) throw new Error('Descuadre.');
      if (!debe) { resumen.sinImporte++; continue; }
      const ordenadas = lineas.map(linea => linea.detalle).sort((a, b) => Number(a.correlativoPle!.slice(1)) - Number(b.correlativoPle!.slice(1)));
      asientos.push({ cuo: `H${fecha.slice(0, 4)}${clave.slice(0, 2)}${CSUBDIA}${CCOMPRO}`, fecha, moneda, tipoCambio, estadoOrigen: CSITUA,
        subdiarioOrigen: CSUBDIA, glosa: cabecera.CGLOSA || 'Movimiento importado',
        detalles: ordenadas.map((detalle, i) => ({ ...detalle, linea: i + 1 })) });
      resumen.importables++;
    } catch {
      resumen.observados++;
    }
  }
  if ([...grupos.keys()].some(id => !vistos.has(id))) throw new Error('Hay movimientos que no tienen cabecera en el respaldo.');
  return { nombreOrigen, cuentasOrigen: catalogo.length, anexosOrigen: tercero.size, asientos,
    periodos: [...periodos.values()].sort((a, b) => a.periodo.localeCompare(b.periodo)) };
}
