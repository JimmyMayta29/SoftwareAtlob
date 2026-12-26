// SUNAT, anexos de la R.S. 112-2021 y modificatorias. Las guías y los recibos de cuarta
// categoría se consultan en el catálogo general y no se registran como facturas.
export const tiposCompra = [
  '00',
  '01',
  '03',
  '04',
  '05',
  '06',
  '07',
  '08',
  '11',
  '12',
  '13',
  '14',
  '15',
  '16',
  '18',
  '21',
  '24',
  '25',
  '27',
  '28',
  '30',
  '32',
  '34',
  '35',
  '36',
  '37',
  '42',
  '43',
  '44',
  '45',
  '48',
  '49',
  '55',
  '56',
  '87',
  '88',
] as const;
export const tiposVenta = [
  '00',
  '01',
  '03',
  '04',
  '05',
  '06',
  '07',
  '08',
  '11',
  '12',
  '13',
  '14',
  '15',
  '16',
  '17',
  '18',
  '19',
  '21',
  '23',
  '24',
  '27',
  '28',
  '29',
  '30',
  '32',
  '34',
  '35',
  '36',
  '37',
  '42',
  '43',
  '44',
  '45',
  '48',
  '49',
  '55',
  '56',
  '64',
  '87',
  '88',
] as const;

export function especialPorFecha(fecha: string) {
  if (fecha >= '2022-09-01' && fecha < '2026-01-01') return 0.1;
  if (fecha.startsWith('2026-')) return 0.105;
  if (fecha.startsWith('2027-')) return 0.15;
  return undefined;
}

// El 14 % se conserva para reabrir datos heredados sin ofrecerlo en registros nuevos.
export const tasasRegistradas = [0.18, 0.1, 0.105, 0.15, 0.14];
export const tasaDecimal = (tasa = 0.18) => (tasa > 1 ? tasa / 100 : tasa);
export const porcentajeIgv = (tasa: number) =>
  Number((tasaDecimal(tasa) * 100).toFixed(2))
    .toString()
    .replace('.', ',') + '%';
