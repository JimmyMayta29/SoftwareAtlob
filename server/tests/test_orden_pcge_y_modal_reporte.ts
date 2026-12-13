import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { compararCodigoPcge, normalizarCodigoPcgeParaOrden } from '../utils/pcgeOrden';
import { calcularHojaTrabajo10Columnas } from '../../src/services/reportesEngine';
import { librosEEFFService } from '../services/librosEEFFService';
import { ASIENTOS_MEMORIA } from '../services/asientoService';

async function ejecutar() {
  console.log('🧪 Verificando Bug 2 (orden PCGE normalizado 6 dígitos) y Bug 1 (header sticky en VisorReporteModal)...');

  // 1. Normalización y comparación directa de códigos PCGE (3, 4 y 5 dígitos mezclados)
  assert.equal(normalizarCodigoPcgeParaOrden('424'), '424000');
  assert.equal(normalizarCodigoPcgeParaOrden('1011'), '101100');
  assert.equal(normalizarCodigoPcgeParaOrden('10411'), '104110');

  const mezclados = ['951', '424', '659', '1011', '791', '4031', '941', '20111', '10411', '10'];
  const ordenados = [...mezclados].sort(compararCodigoPcge);
  assert.deepEqual(ordenados, [
    '10',
    '1011',
    '10411',
    '20111',
    '4031',
    '424',
    '659',
    '791',
    '941',
    '951',
  ]);

  // Desempate padre antes que hijo con mismo prefijo normalizado (ej. 10 vs 100)
  assert.deepEqual(['100', '10', '1010', '101'].sort(compararCodigoPcge), ['10', '100', '101', '1010']);

  // 2. Frontend: calcularHojaTrabajo10Columnas debe respetar clases PCGE 10..99
  const empresaMock: any = {
    id: 'emp-orden-pcge',
    ruc: '20600000001',
    razonSocial: 'EMPRESA PRUEBA ORDEN PCGE S.A.C.',
    direccionFiscal: 'Lima',
  };
  const asientosMock: any[] = [
    {
      id: 'as-orden-1',
      empresaId: 'emp-orden-pcge',
      periodo: '2026-09',
      fecha: '2026-09-15',
      subdiario: '01',
      numero: '01090001',
      glosa: 'Prueba orden clases PCGE',
      estado: 'CONTABILIZADO',
      items: [
        { linea: 1, codigoCuenta: '951', denominacionCuenta: 'Gastos de ventas', debe: 100, haber: 0 },
        { linea: 2, codigoCuenta: '941', denominacionCuenta: 'Gastos administrativos', debe: 100, haber: 0 },
        { linea: 3, codigoCuenta: '791', denominacionCuenta: 'Cargas imputables', debe: 0, haber: 200 },
        { linea: 4, codigoCuenta: '659', denominacionCuenta: 'Otros gastos de gestión', debe: 200, haber: 0 },
        { linea: 5, codigoCuenta: '424', denominacionCuenta: 'Honorarios por pagar', debe: 0, haber: 200 },
        { linea: 6, codigoCuenta: '1011', denominacionCuenta: 'Caja', debe: 500, haber: 0 },
        { linea: 7, codigoCuenta: '4031', denominacionCuenta: 'EsSalud', debe: 0, haber: 500 },
      ],
    },
  ];

  const reporteFe = calcularHojaTrabajo10Columnas(asientosMock, empresaMock, '2026-09', {
    acumuladoAlMes: true,
    incluirCierreYAjustes: true,
  });
  const codigosFe = reporteFe.filas.map((f) => f.codigoCuenta);
  assert.deepEqual(
    codigosFe,
    ['1011', '4031', '424', '659', '791', '941', '951'],
    `Orden FE incorrecto: ${codigosFe.join(', ')}`
  );

  // 3. Backend: librosEEFFService.generarHojaTrabajo10Columnas debe devolver el mismo orden 10..99
  const longitudPrevia = ASIENTOS_MEMORIA.length;
  ASIENTOS_MEMORIA.push(...asientosMock);
  try {
    const reporteBe = await librosEEFFService.generarHojaTrabajo10Columnas('emp-orden-pcge', '2026-09', {
      acumuladoAlMes: true,
      incluirCierreYAjustes: true,
    });
    const codigosBe = reporteBe.filas.map((f) => f.codigoCuenta);
    assert.deepEqual(
      codigosBe,
      ['1011', '4031', '424', '659', '791', '941', '951'],
      `Orden BE incorrecto: ${codigosBe.join(', ')}`
    );
  } finally {
    ASIENTOS_MEMORIA.length = longitudPrevia;
  }

  // 4. Bug 1: verificar que VisorReporteModal tiene header sticky top-0 con fondo propio y botón cerrar accesible
  const visorSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/modals/VisorReporteModal.tsx'),
    'utf8'
  );
  assert.ok(!visorSrc.includes('Actual (Color)'),'El visor no ofrece un formato en color redundante');
  assert.ok(visorSrc.includes('font-size:10pt')&&visorSrc.includes('Arial Narrow'),'El documento se previsualiza con Arial Narrow 10');
  assert.ok(visorSrc.includes('sticky top-0'), 'VisorReporteModal debe usar header sticky top-0');
  assert.ok(visorSrc.includes('aria-label="Cerrar reporte"'), 'VisorReporteModal debe incluir botón accesible de cierre');
  assert.ok(!visorSrc.includes('overflow-hidden">\n        {/* Barra Superior'), 'El contenedor de VisorReporteModal no debe bloquear position: sticky con overflow-hidden');

  console.log('✅ Bug 1 (header sticky en VisorReporteModal) y Bug 2 (orden jerárquico PCGE 10..99) verificados.');
}

ejecutar().catch((err) => {
  console.error('❌ Error en test_orden_pcge_y_modal_reporte:', err);
  process.exit(1);
});
