import { librosPle, type CampoPle, type LibroPle } from './estructuraPle';

export const conTxtERP = new Set([
  '010100',
  '010200',
  '050100',
  '050200',
  '050300',
  '050400',
  '060100',
  '080100',
  '080200',
  '140100',
]);
export const complementarios = new Set([
  '030800',
  '031400',
  '031601',
  '031602',
  '032400',
  '040100',
  '070300',
  '070400',
  '090100',
  '090200',
  '100100',
  '100200',
  '100300',
]);
export const anual = (codigo: string) => /^(07|10)/.test(codigo);
export const periodoLibro = (codigo: string, periodo: string) =>
  anual(codigo) ? periodo.slice(0, 4) + '-12' : periodo;
export function fechaLibro(codigo: string, periodo: string) {
  if (anual(codigo)) return periodo.slice(0, 4) + '0000';
  const [y, m] = periodo.split('-').map(Number);
  return periodo.replace('-', '') + (codigo.startsWith('03') ? new Date(Date.UTC(y, m, 0)).getUTCDate() : '00');
}
export function nombrePle(ruc: string, periodo: string, codigo: string, datos: boolean) {
  const oportunidad = codigo.startsWith('03') ? (periodo.endsWith('-12') ? '01' : '07') : '00';
  return (
    'LE' +
    ruc +
    fechaLibro(codigo, periodo) +
    codigo +
    oportunidad +
    '1' +
    Number(datos) +
    '11.' +
    (codigo === '032300' ? 'pdf' : 'txt')
  );
}
export function libroPle(codigo: string) {
  const libro = librosPle.find((l) => l.codigo === codigo);
  if (!libro) throw Error('Libro electrónico desconocido.');
  return libro;
}

export interface ReportePle {
  codigo: string;
  periodo: string;
  ruc: string;
  empresa: string;
  nombre: string;
  fuente: string;
  filas: string[][];
  avisos: string[];
  errores: ErrorPle[];
  totalErrores: number;
  rubros?: Record<string, string>;
}
export interface ErrorPle {
  linea: number;
  columna: number;
  nombreCampo: string;
  mensaje: string;
  valor: string;
}

export function columnasPle(libro: LibroPle, cantidad: number) {
  if (libro.codigo === '032300')
    return ['Nota', 'Título', 'Contenido', 'Cuentas'].map((n): CampoPle => [n, '', 'Texto', false, false, '']);
  const campos = libro.campos.slice();
  while (campos.length < Math.min(cantidad, libro.maximo))
    campos.push(['Libre ' + (campos.length + 1), 'Hasta 200', 'Texto', false, false, '']);
  return campos;
}
export function separarTxt(txt: string) {
  return txt
    ? txt
        .replace(/\r?\n$/, '')
        .split(/\r?\n/)
        .map((l) => l.replace(/\|$/, '').split('|'))
    : [];
}
function fechaValida(y: number, m: number, d: number) {
  const fecha = new Date(Date.UTC(y, m - 1, d));
  return fecha.getUTCFullYear() === y && fecha.getUTCMonth() === m - 1 && fecha.getUTCDate() === d;
}
function reglaCampo([, longitud, tipo, obligatorio]: CampoPle) {
  const [a, b] = longitud.match(/\d+/g)?.map(Number) ?? [];
  const decimal = longitud.includes('decimal');
  const min = longitud.startsWith('De ') ? a : longitud.startsWith('Hasta') ? 1 : a;
  const max = b ?? a;
  const patron = decimal ? new RegExp('^-?\\d{1,' + a + '}(?:\\.\\d{1,' + b + '})?$') : /^\d+$/;
  return (valor: string) => {
    if (!valor.trim()) return obligatorio ? 'Falta el dato obligatorio.' : '';
    if (/[|\r\n]/.test(valor)) return 'Contiene un separador de campo o de línea.';
    if (tipo === 'DD/MM/AAAA') {
      const [d, m, y] = valor.split('/').map(Number);
      if (!/^\d{2}\/\d{2}\/\d{4}$/.test(valor) || !fechaValida(y, m, d)) return 'Fecha inválida. Use DD/MM/AAAA.';
    }
    if (!decimal && (valor.length < min || valor.length > max)) return 'Longitud esperada · ' + longitud;
    if (tipo === 'Numérico' && !patron.test(valor)) return 'Número inválido · ' + longitud;
    return '';
  };
}

export function verificarPle(libro: LibroPle, filas: string[][], periodo?: string, txt?: string) {
  const errores: ErrorPle[] = [];
  let totalErrores = 0;
  const campos = libro.campos;
  const reglas = campos.map(reglaCampo);
  const llave = campos.flatMap((c, i) => (c[4] ? [i] : []));
  const vistas = new Map<string, number>();
  const lineas = txt?.split(/\r?\n/);
  const corte = periodo && fechaLibro(libro.codigo, periodo);
  const mensualAnual = ['070100', '100200'].includes(libro.codigo);
  filas.forEach((fila, i) => {
    const error = (j: number, mensaje: string) => {
      totalErrores++;
      if (errores.length < 100)
        errores.push({
          linea: i + 1,
          columna: j + 1,
          nombreCampo: campos[j]?.[0] ?? 'Registro',
          valor: fila[j] ?? '',
          mensaje,
        });
    };
    if (libro.codigo === '032300') {
      for (const j of [0, 1, 2]) if (!fila[j]?.trim()) error(j, 'Falta el número, título o contenido de la nota.');
      if (vistas.has(fila[0])) error(0, 'Número de nota duplicado.');
      vistas.set(fila[0], i + 1);
      return;
    }
    if (lineas && !lineas[i]?.endsWith('|')) error(fila.length, 'Falta el delimitador final |.');
    if (fila.length < campos.length || fila.length > libro.maximo)
      error(fila.length, 'Se esperaban de ' + campos.length + ' a ' + libro.maximo + ' campos.');
    reglas.forEach((validar, j) => {
      const motivo = validar(fila[j] ?? '');
      if (motivo) error(j, motivo);
    });
    for (let j = campos.length; j < fila.length; j++)
      if (fila[j].length > 200) error(j, 'El campo libre supera los 200 caracteres.');
    const estado = fila[campos.length - 1];
    if (estado && !/^(08|14)/.test(libro.codigo) && !['1', '8', '9'].includes(estado))
      error(campos.length - 1, 'Revise el estado de la operación.');
    const p = fila[0] ?? '';
    const y = +p.slice(0, 4),
      m = +p.slice(4, 6),
      d = +p.slice(6);
    const valido = libro.codigo.startsWith('03')
      ? fechaValida(y, m, d)
      : anual(libro.codigo) && !mensualAnual
        ? m === 0 && d === 0
        : m >= 1 && m <= 12 && (d === 0 || (['050300', '050400'].includes(libro.codigo) && fechaValida(y, m, d)));
    if (!valido || y < 2010 || (corte && p.slice(0, mensualAnual ? 4 : 6) > corte.slice(0, mensualAnual ? 4 : 6)))
      error(0, 'Revise el período de la fila y el corte seleccionado.');
    if (corte && estado === '1' && !/^(08|14)/.test(libro.codigo)) {
      const precision = mensualAnual ? 4 : 6;
      if (p.slice(0, precision) < corte.slice(0, precision))
        error(0, 'El estado 1 requiere el período informado.');
    }
    if (!llave.length) return;
    const clave = JSON.stringify(llave.map((j) => fila[j]));
    if (vistas.has(clave)) error(llave[0], 'Clave duplicada con la fila ' + vistas.get(clave) + '.');
    else vistas.set(clave, i + 1);
  });
  return { errores, totalErrores };
}
