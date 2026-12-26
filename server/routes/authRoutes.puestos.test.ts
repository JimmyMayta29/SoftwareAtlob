import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import express from 'express';
import { authRoutes } from './authRoutes';
import { auditoriaRepository } from '../repositories/auditoriaRepository';
import { authJwtService } from '../services/authJwtService';
import { licenciaService } from '../services/licenciaService';

test('El login rechaza puestos imposibles antes de consultar credenciales y audita cada intento', async t => {
  const piloto = process.env.ATLOB_PILOTO_WEB;
  process.env.ATLOB_PILOTO_WEB = '1';
  t.after(() => {
    if (piloto === undefined) delete process.env.ATLOB_PILOTO_WEB;
    else process.env.ATLOB_PILOTO_WEB = piloto;
  });
  t.mock.method(licenciaService, 'obtenerLicencia', async () => ({ maxUsuarios: 4 }));
  const login = t.mock.method(authJwtService, 'login', async () => { throw new Error('CREDENCIALES_INVALIDAS'); });
  const auditoria = t.mock.method(auditoriaRepository, 'registrarAcceso', async () => {});
  const app = express().use(express.json()).use('/auth', authRoutes);
  const server = app.listen(0, '127.0.0.1');
  t.after(() => { server.close(); });
  await once(server, 'listening');
  const direccion = server.address();
  assert(direccion && typeof direccion !== 'string');
  const intentar = async (numero: unknown) => {
    const respuesta = await fetch(`http://127.0.0.1:${direccion.port}/auth/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ usuario: 'prueba', password: 'ejemplo', numero }),
    });
    await respuesta.text();
    assert([400, 401].includes(respuesta.status));
  };
  for (const numero of [5, 0, 1.5, null, '2']) await intentar(numero);
  assert.equal(login.mock.callCount(), 0);
  for (const numero of [1, 4]) await intentar(numero);
  assert.equal(login.mock.callCount(), 2);
  assert.equal(auditoria.mock.callCount(), 7);
});
