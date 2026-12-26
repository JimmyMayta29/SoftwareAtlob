import assert from 'node:assert/strict';
import test from 'node:test';
import { db } from '../config/database';
import { compraService } from './compraService';

test('Las compras de una empresa conservan el turno tras un fallo y otra empresa puede avanzar', async t => {
  const piloto = process.env.ATLOB_PILOTO_WEB;
  process.env.ATLOB_PILOTO_WEB = '1';
  t.after(() => {
    if (piloto === undefined) delete process.env.ATLOB_PILOTO_WEB;
    else process.env.ATLOB_PILOTO_WEB = piloto;
  });
  let continuar!: () => void;
  const espera = new Promise<void>(resolve => { continuar = resolve; });
  const iniciadas: string[] = [];
  t.mock.method(db, 'isPostgresConnected', () => true);
  t.mock.method(db, 'withTenantAndEmpresa', async (usuario: string) => {
    iniciadas.push(usuario);
    if (usuario === 'primero') {
      await espera;
      throw new Error('OPERACION_RECHAZADA');
    }
    return { id: usuario };
  });
  const registrar = (empresa: string, usuario: string) => compraService.registrar(empresa, 'borrador', usuario);
  const primera = assert.rejects(registrar('a', 'primero'), /OPERACION_RECHAZADA/);
  const segunda = registrar('a', 'segundo');
  const tercera = registrar('a', 'tercero');
  try {
    assert.equal((await registrar('b', 'independiente')).id, 'independiente');
    assert.deepEqual(iniciadas, ['primero', 'independiente']);
  } finally {
    continuar();
  }
  await primera;
  assert.equal((await segunda).id, 'segundo');
  assert.equal((await tercera).id, 'tercero');
  assert.deepEqual(iniciadas, ['primero', 'independiente', 'segundo', 'tercero']);
});
