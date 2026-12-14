import assert from 'node:assert/strict';
import { resolverEstadoConsultaReporte } from '../../src/components/ui/EstadoConsultaReporte';
const correcta = { data: {}, isSuccess: true, isFetching: false, isError: false, error: null };
assert(resolverEstadoConsultaReporte('empresa', correcta, correcta).listo);
for (const cambio of [{ isFetching: true }, { isSuccess: false, data: undefined }, { isError: true, error: Error('lectura fallida') }]) {
  assert(!resolverEstadoConsultaReporte('empresa', { ...correcta, ...cambio }, correcta).listo);
  assert(!resolverEstadoConsultaReporte('empresa', correcta, { ...correcta, ...cambio }).listo);
}
assert(!resolverEstadoConsultaReporte('', correcta, correcta).listo);
const comparativo = resolverEstadoConsultaReporte('empresa', correcta, { ...correcta, isError: true, error: Error('comparativo no disponible') });
assert(comparativo.comparativoFallido);
assert(comparativo.error);
console.log('Consulta de reportes: carga, actualización, fallo y comparativo no permiten generar cifras incompletas.');
