import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { Pool } from 'pg';

async function ejecutar() {
  const urlAdmin = process.env.TEST_ADMIN_DATABASE_URL;
  assert(urlAdmin, 'Configure TEST_ADMIN_DATABASE_URL con un clúster PostgreSQL descartable');
  const destino = new URL(urlAdmin);
  assert(['localhost', '127.0.0.1'].includes(destino.hostname) && destino.pathname === '/postgres',
    'La prueba requiere un clúster local de prueba');
  process.env.NODE_ENV = 'test';
  const { closeDatabase, conContextoEmpresa, db, initializeDatabase, setPostgresPool } = await import('../../config/database');
  const { runMigrations } = await import('../../db/migrate');
  const admin = new Pool({ connectionString: urlAdmin, connectionTimeoutMillis: 5000 });
  const prefijo = `atlob_test_${randomBytes(6).toString('hex')}`;
  const empresas = [randomUUID(), randomUUID()];
  const tenant = randomUUID();
  const actor = randomUUID();
  const bases = ['control', 'a', 'b'].map((sufijo, indice) => ({
    nombre: `${prefijo}_${sufijo}`, rol: `${prefijo}_${sufijo}_app`,
    acceso: randomBytes(24).toString('hex'), empresas: indice === 0 ? empresas : [empresas[indice - 1]]
  }));
  const url = (base: typeof bases[number]) => {
    const conexion = new URL(urlAdmin);
    conexion.username = base.rol;
    conexion.password = base.acceso;
    conexion.pathname = `/${base.nombre}`;
    return conexion.toString();
  };
  try {
    for (const base of bases) {
      await admin.query(`CREATE ROLE ${base.rol} LOGIN NOSUPERUSER NOCREATEROLE NOCREATEDB NOBYPASSRLS PASSWORD '${base.acceso}'`);
      await admin.query(`CREATE DATABASE ${base.nombre} OWNER ${base.rol}`);
      await admin.query(`REVOKE CONNECT ON DATABASE ${base.nombre} FROM PUBLIC`);
      const conexion = new Pool({ connectionString: url(base) });
      setPostgresPool(conexion);
      try {
        await runMigrations();
        await conexion.query('INSERT INTO tenants (id, nombre) VALUES ($1, $2)', [tenant, 'Estudio de prueba']);
        for (const empresa of base.empresas) {
          const numero = empresas.indexOf(empresa) + 1;
          await conexion.query(`INSERT INTO empresas (id, tenant_id, codigo_empresa, ruc, razon_social, regimen_tributario, domicilio_fiscal, moneda_principal)
            VALUES ($1, $2, $3, $4, $3, 'REGIMEN_GENERAL', 'Domicilio de prueba', 'PEN')`,
          [empresa, tenant, `Prueba ${numero}`, `2099999990${numero}`]);
          if (base !== bases[0]) {
            await db.withEmpresaTransaction(empresa, client => client.query(
              'INSERT INTO ejercicios (id, empresa_id, anio, estado) VALUES ($1, $2, 2026, $3)',
              [randomUUID(), empresa, 'ABIERTO']));
          }
        }
      } finally {
        await closeDatabase();
      }
    }
    process.env.DATABASE_URL = url(bases[0]);
    process.env.EMPRESA_DATABASE_CONFIG = JSON.stringify({ [empresas[0]]: 'EMPRESA_DATABASE_URL_A', [empresas[1]]: 'EMPRESA_DATABASE_URL_B' });
    process.env.EMPRESA_DATABASE_URL_A = url(bases[1]);
    process.env.EMPRESA_DATABASE_URL_B = url(bases[2]);

    for (let vuelta = 0; vuelta < 2; vuelta++) {
      await initializeDatabase();
      await Promise.all(empresas.map((empresa, indice) => conContextoEmpresa(empresa, actor, async () => {
        const lectura = await db.query(`SELECT empresa_id, current_database() AS base FROM ejercicios`);
        assert.deepEqual(lectura.rows, [{ empresa_id: empresa, base: bases[indice + 1].nombre }]);
        const control = await db.queryControl(`SELECT current_database() AS base, NULLIF(current_setting('app.empresa_id', true), '') AS empresa`);
        assert.deepEqual(control.rows, [{ base: bases[0].nombre, empresa: null }]);
        await assert.rejects(db.getClient(empresas[1 - indice]), /CONTEXTO_EMPRESA_INCOMPATIBLE/);
      })));
      await assert.rejects(conContextoEmpresa(randomUUID(), actor, () => db.query('SELECT 1')), /BASE_EMPRESA_NO_APROVISIONADA/);
      await closeDatabase();
    }
    const accesoCruzado = new URL(url(bases[1]));
    accesoCruzado.pathname = `/${bases[2].nombre}`;
    const poolAjeno = new Pool({ connectionString: accesoCruzado.toString(), connectionTimeoutMillis: 5000 });
    try {
      await assert.rejects(poolAjeno.connect(), { code: '42501' });
    } finally {
      await poolAjeno.end();
    }

    await admin.query(`GRANT CONNECT ON DATABASE ${bases[2].nombre} TO ${bases[1].rol}`);
    await assert.rejects(initializeDatabase(), /PERMISOS_DE_BASE_INCOMPATIBLES/);
    console.log('PostgreSQL real: control y dos empresas aislados, datos persistentes y arranque rechazado con permisos cruzados.');
  } finally {
    await closeDatabase();
    try {
      for (const base of [...bases].reverse()) {
        await admin.query(`DROP DATABASE IF EXISTS ${base.nombre} WITH (FORCE)`);
        await admin.query(`DROP ROLE IF EXISTS ${base.rol}`);
      }
    } finally {
      await admin.end();
    }
  }
}

ejecutar().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
