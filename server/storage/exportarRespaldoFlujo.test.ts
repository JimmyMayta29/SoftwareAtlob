import assert from 'node:assert/strict';
import { createDecipheriv, createHash, randomBytes, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import AdmZip from 'adm-zip';
import type { PoolClient } from 'pg';
import type { ManifestBackup } from '../services/backupEmpresaService';
import { archivosEmpresaService } from './archivosEmpresa';
import { exportarRespaldoFlujo } from './exportarRespaldoFlujo';
import { guardarRespaldoEmpresa, obtenerRespaldoEmpresa } from './respaldosEmpresa';

const raiz = fs.mkdtempSync(path.join(tmpdir(), 'respaldo-flujo-'));
process.env.EMPRESA_STORAGE_ROOT = raiz;
const empresaId = randomUUID();
const empresa = { id: empresaId, ruc: '20999999901' };
const archivo = Buffer.alloc(4 * 1024 * 1024, 'Documentos de prueba\n');
const asientos = Array.from({ length: 205 }, (_, n) => ({ id: n, empresa_id: empresaId, glosa: 'Línea\n2' }));
const destino = path.join(archivosEmpresaService.obtenerRutaCarpeta(empresaId, 'temporales'), 'respaldo.tmp');
let tabla = '';
let entregadas = 0;
let lotesAsientos = 0;
const client = { async query(sql: string) {
  if (/^DECLARE/i.test(sql)) {
    tabla = sql.match(/ FROM "([^"\n]+)"/)?.[1] ?? '';
    entregadas = 0;
  } else if (/^FETCH/i.test(sql) && tabla === 'asientos') {
    const limite = Number(sql.match(/FORWARD (\d+)/i)?.[1]);
    assert(limite > 0 && limite < asientos.length);
    const rows = asientos.slice(entregadas, entregadas + limite);
    entregadas += rows.length;
    lotesAsientos++;
    return { rows };
  }
  return { rows: [] };
} } as unknown as PoolClient;

const clave = randomBytes(32);
const crearManifiesto = (archivos: ManifestBackup['archivos']): ManifestBackup => ({ archivos, ruc: empresa.ruc,
  razonSocial: 'Empresa de prueba', ejercicio: 2026, esquemaVersion: '2.0.0-faseB2-completo', fechaUtc: new Date().toISOString(),
  usuarioId: randomUUID(), origen: 'MANUAL' });
const parametros = { client, empresa, empresaId, clave, crearManifiesto, destino, limiteBytes: 5 * 1024 * 1024 };

try {
  archivosEmpresaService.guardarArchivo(empresaId, 'txt', 'reporte.txt', archivo);
  const resultado = await exportarRespaldoFlujo({ ...parametros,
    transformarFila: (tabla, fila) => tabla === 'asientos' ? { ...fila, glosa: 'Copia sin datos reservados' } : fila });
  const bytes = fs.readFileSync(destino);
  assert.equal(resultado.hashSha256, createHash('sha256').update(bytes).digest('hex'));
  assert.equal(resultado.tamanoBytes, bytes.length);
  const descifrar = createDecipheriv('aes-256-gcm', clave, bytes.subarray(0, 12));
  descifrar.setAuthTag(bytes.subarray(12, 28));
  const zip = new AdmZip(Buffer.concat([descifrar.update(bytes.subarray(28)), descifrar.final()]));
  assert.deepEqual(JSON.parse(zip.readAsText('empresa.json')), empresa);
  assert.deepEqual(zip.readFile('archivos/txt/reporte.txt'), archivo);
  assert.deepEqual(zip.readAsText('tablas/asientos.ndjson').split('\n').map(fila => JSON.parse(fila)),
    asientos.map(fila => ({ ...fila, glosa: 'Copia sin datos reservados' })));
  assert(lotesAsientos > 2);
  assert(zip.getEntry('catalogos/pcge_base.ndjson'));
  assert.deepEqual(JSON.parse(zip.readAsText('manifest.json')), resultado.manifiesto);
  for (const [nombre, informacion] of Object.entries(resultado.manifiesto.archivos)) {
    const contenido = zip.readFile(nombre)!;
    assert.equal(informacion.sha256, createHash('sha256').update(contenido).digest('hex'));
    assert.equal(informacion.bytes, contenido.length);
  }
  const incompleto = path.join(raiz, 'incompleto.zip');
  await assert.rejects(exportarRespaldoFlujo({ ...parametros, destino: incompleto, limiteBytes: 10 }), /BACKUP_DEMASIADO_GRANDE/);
  assert(!fs.existsSync(incompleto));
  await assert.rejects(exportarRespaldoFlujo(parametros), { code: 'EEXIST' });
  assert.deepEqual(fs.readFileSync(destino), bytes);
  const id = 'bkp-12345-1234567890abcdef';
  guardarRespaldoEmpresa({ id, empresaId, ruc: empresa.ruc, ejercicio: 2026, nombreArchivo: 'respaldo.zip',
    tamanoBytes: resultado.tamanoBytes, hashSha256: resultado.hashSha256, usuarioId: resultado.manifiesto.usuarioId,
    origen: resultado.manifiesto.origen, fechaCreacion: resultado.manifiesto.fechaUtc }, destino);
  assert(!fs.existsSync(destino));
  assert.deepEqual(fs.readFileSync(obtenerRespaldoEmpresa(empresaId, id)!.rutaArchivo), bytes);
  console.log('Respaldo por flujo: lotes, catálogo, archivos, huellas, GCM y limpieza comprobados.');
} finally {
  fs.rmSync(raiz, { recursive: true, force: true });
}
