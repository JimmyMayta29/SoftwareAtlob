/**
 * Utilidad compartida para ordenamiento jerárquico de códigos PCGE (clases 10 a 99).
 * Normaliza los dígitos rellenando con ceros a la derecha hasta un largo fijo (por defecto 6),
 * evitando que códigos de 3 dígitos (ej. 424, 659, 791, 941, 951) aparezcan antes que
 * códigos de 4 o 5 dígitos de clases anteriores (ej. 1011, 4031).
 */
export function normalizarCodigoPcgeParaOrden(codigo: string, largo = 6): string {
  const limpio = String(codigo || '').trim();
  const soloDigitos = limpio.replace(/\D/g, '');
  if (!soloDigitos) return limpio;
  return soloDigitos.length >= largo ? soloDigitos : soloDigitos.padEnd(largo, '0');
}

export function compararCodigoPcge(a: string, b: string): number {
  const normA = normalizarCodigoPcgeParaOrden(a);
  const normB = normalizarCodigoPcgeParaOrden(b);
  if (normA !== normB) {
    return normA < normB ? -1 : 1;
  }
  const limpioA = String(a || '').trim();
  const limpioB = String(b || '').trim();
  if (limpioA.length !== limpioB.length) {
    return limpioA.length - limpioB.length;
  }
  return limpioA.localeCompare(limpioB);
}
