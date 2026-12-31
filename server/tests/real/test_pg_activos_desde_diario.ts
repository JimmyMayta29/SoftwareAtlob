import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import ExcelJS from 'exceljs';

const url = process.env.TEST_DATABASE_URL;
assert(url,'TEST_DATABASE_URL_REQUERIDA');
const destino = new URL(url);
assert.equal(destino.pathname,'/atlob_test');
assert(['localhost','127.0.0.1','[::1]'].includes(destino.hostname));
process.env.NODE_ENV='test';process.env.DATABASE_URL='';process.env.DOTENV_CONFIG_PATH='';
delete process.env.EMPRESA_DATABASE_CONFIG;delete process.env.EMPRESA_DATABASE_PROVISION_URL;
for (const clave of ['JWT_SECRET','JWT_REFRESH_SECRET','SUNAT_ENCRYPTION_KEY','BACKUP_ENCRYPTION_KEY','MFA_SEED_SECRET']) process.env[clave]=randomBytes(32).toString('hex');
const { db,setPostgresPool,conContextoEmpresa } = await import('../../config/database');
const { runMigrations } = await import('../../db/migrate');
const { empresaRepository } = await import('../../repositories/empresaRepository');
const { asientoService } = await import('../../services/asientoService');
const { activosFijosService: activos } = await import('../../services/activosFijosService');
const { consultarRegistroActivosDiario: leer } = await import('../../services/registroActivosDiarioService');
const { generarLibroInventariosActivos } = await import('../../services/librosInventariosActivos');
const { activoInput } = await import('../../routes/activosKardexRoutes');
let pool = new Pool({connectionString:url,max:5,connectionTimeoutMillis:5000});
setPostgresPool(pool);
const ruc = (base:string) => base+((11-[5,4,3,2,7,6,5,4,3,2].reduce((s,p,i)=>s+p*Number(base[i]),0)%11)%10);
try {
  await runMigrations();
  const actor=randomUUID(),tenant=randomUUID();
  await pool.query("INSERT INTO tenants(id,nombre) VALUES($1,'Prueba de activos desde el Diario')",[tenant]);
  await pool.query("INSERT INTO usuarios_estudio(id,email,password_hash,nombre,rol_global) VALUES($1,$2,'fixture','Prueba','ADMINISTRADOR')",[actor,actor+'@example.invalid']);
  const empresas: Array<{id:string;ruc:string;razonSocial:string}> = [];
  for (const n of [1,2]) empresas.push(await empresaRepository.crear({tenantId:tenant,usuarioId:actor,codigoEmpresa:randomUUID().slice(0,8),ruc:ruc('209912250'+n),razonSocial:'Empresa de activos '+n,regimenTributario:'REGIMEN_GENERAL',domicilioFiscal:'Prueba',monedaPrincipal:'PEN',ejercicio:2026,metodoInventario:'PERIODICO'}));
  const [a,b] = empresas;
  await conContextoEmpresa(b.id,actor,async()=>{
    await asientoService.crearAsiento(b.id,{periodoId:'2026-01',subdiarioId:'05',fecha:'2026-01-01',glosa:'Activo de otra empresa',moneda:'PEN',origen:'MANUAL',detalles:[{cuentaId:'33311',debe:99999,haber:0},{cuentaId:'1041',debe:0,haber:99999}]},actor);
  });
  await conContextoEmpresa(a.id,actor,async()=>{
    const crear = (periodo:string, detalles:Array<{cuentaId:string;debe:number;haber:number}>, borrador=false) =>
      asientoService[borrador?'crearBorrador':'crearAsiento'](a.id,{periodoId:periodo,subdiarioId:periodo.endsWith('-00')?'00':'05',fecha:periodo.slice(0,4)+'-'+(periodo.endsWith('-00')?'01':periodo.slice(5))+'-01',glosa:'Movimiento de activo de prueba',moneda:'PEN',origen:'MANUAL',detalles:detalles.map((d,i)=>({...d,linea:i+1}))},actor);
    await crear('2026-00',[{cuentaId:'33311',debe:12000,haber:0},{cuentaId:'39513',debe:0,haber:2400},{cuentaId:'5011',debe:0,haber:9600}]);
    await crear('2026-03',[{cuentaId:'33311',debe:6000,haber:0},{cuentaId:'1041',debe:0,haber:6000}]);
    await crear('2026-03',[{cuentaId:'68413',debe:600,haber:0},{cuentaId:'39513',debe:0,haber:600}]);
    await crear('2026-03',[{cuentaId:'33311',debe:777,haber:0},{cuentaId:'1041',debe:0,haber:777}],true);
    const extorno = await crear('2026-03',[{cuentaId:'33311',debe:500,haber:0},{cuentaId:'1041',debe:0,haber:500}]);
    await asientoService.anular(extorno.id,'Prueba de extorno',actor,a.id);
    assert.equal((await leer(a.id,'2026-02')).totales.costo,12000);
    const inicial = await leer(a.id,'2026-03');
    assert.deepEqual(inicial.totales,{costo:18000,depreciacion:3000,neto:15000});
    assert.equal(inicial.cuentas[0].cantidadFichas,0);
    assert.equal(inicial.cuentas[0].cuentasDepreciacion[0].codigo,'39513');
    await leer(a.id,'2026-03');
    assert.equal((await db.query('SELECT count(*)::int n FROM activos_fijos WHERE empresa_id=$1',[a.id])).rows[0].n,0,'Consultar no crea fichas');
    const entrada = {codigoActivo:'AF-001',descripcion:'Máquina configurada desde el Diario',categoria:'MAQUINARIA' as const,
      fechaAdquisicion:'2025-01-01',fechaInicioUso:'2025-01-01',moneda:'PEN' as const,valorAdquisicion:18000,
      cuentaActivoPCGE:'33311',cuentaDepreciacionPCGE:'39513',vidaUtilMesesFinanciera:120,
      depreciacionInicialFinanciera:3000,depreciacionInicialTributaria:2500,fechaCorteDepreciacionInicial:'2026-03-31',seriePlaca:'MAQ-ORIGINAL'};
    const ficha = await activos.registrarActivo(a.id,entrada);
    const sinDetalles = activoInput.parse({...entrada,marca:null,modelo:'',seriePlaca:'   ',centroCosto:null});
    assert.equal(sinDetalles.marca,undefined);
    assert.equal(sinDetalles.modelo,undefined);
    assert.equal(sinDetalles.seriePlaca,undefined);
    assert.equal(sinDetalles.centroCosto,undefined);
    assert(!activoInput.safeParse({...entrada,modelo:123}).success,'Un detalle no textual sigue rechazándose');
    assert.equal((await leer(a.id,'2026-03')).cuentas[0].diferenciaCosto,0);
    assert.equal((await activos.calcularDepreciacionPeriodo(a.id,'2026-03')).totalDepreciacionFinanciera,0,'No se duplica la depreciación inicial');
    assert.equal((await activos.calcularDepreciacionPeriodo(a.id,'2026-04')).totalDepreciacionFinanciera,150);
    const editada = await activos.actualizarActivo(a.id,ficha.id,{...entrada,seriePlaca:'MAQ-EDITADA',marca:'Marca de prueba'},ficha.version!,actor);
    assert.equal(editada.seriePlaca,'MAQ-EDITADA');
    await assert.rejects(()=>activos.actualizarActivo(a.id,ficha.id,entrada,ficha.version!,actor),/VERSION_DESACTUALIZADA/);
    const versiones = await Promise.allSettled([1,2].map(n=>activos.actualizarActivo(a.id,ficha.id,{...entrada,descripcion:'Edición concurrente '+n},editada.version!,actor)));
    assert.equal(versiones.filter(r=>r.status==='fulfilled').length,1);
    await activos.generarAsientoDepreciacion(a.id,'2026-04',actor);
    const guardada = (await activos.listarActivos(a.id))[0];
    assert.equal(guardada.depreciacionAcumuladaFinanciera,3150);
    assert.equal(guardada.depreciacionInicialFinanciera,3000);
    await activos.actualizarActivo(a.id,ficha.id,{...entrada,marca:'Después de depreciar'},guardada.version!,actor);
    const ultima=(await activos.listarActivos(a.id))[0];
    await assert.rejects(()=>activos.actualizarActivo(a.id,ficha.id,{...entrada,valorAdquisicion:20000},ultima.version!,actor),/depreciaciones registradas/);
    await assert.rejects(()=>activos.actualizarActivo(a.id,randomUUID(),entrada,1,actor),/no pertenece/);
    await assert.rejects(()=>leer(b.id,'2026-03'),/CONTEXTO_EMPRESA_INCOMPATIBLE/);
    assert.deepEqual((await leer(a.id,'2026-03')).totales,{costo:18000,depreciacion:3000,neto:15000},'El corte histórico conserva los saldos tras depreciar abril');
    const excel = await generarLibroInventariosActivos({id:a.id,ruc:a.ruc,razonSocial:a.razonSocial},'7.1','2026');
    const libro = new ExcelJS.Workbook();await libro.xlsx.load(new Uint8Array(excel.contenido).buffer);
    assert(libro.getWorksheet('Control por cuenta'));
    assert.equal(libro.getWorksheet('Control por cuenta')!.getCell('D5').value,18000);
    const noDepreciable=await activos.registrarActivo(a.id,{...entrada,codigoActivo:'AF-TERRENO',descripcion:'Terreno',cuentaActivoPCGE:'33111',cuentaDepreciacionPCGE:'399999999',valorAdquisicion:10000,depreciable:false,depreciacionInicialFinanciera:0,depreciacionInicialTributaria:0,fechaCorteDepreciacionInicial:null});
    assert.equal(noDepreciable.depreciable,false);
    await assert.rejects(()=>activos.actualizarActivo(a.id,noDepreciable.id,{...noDepreciable,depreciable:true},noDepreciable.version!,actor),/activa y permitir/,'Activar el cálculo exige configurar una cuenta válida');
    assert.equal((await leer(a.id,'2026-04')).cuentas.find(c=>c.grupo==='333')!.depreciacionContable,3150,'Un terreno sin depreciación no comparte una cuenta de depreciación ficticia');
    assert(!(await activos.calcularDepreciacionPeriodo(a.id,'2026-05')).detalles.some(d=>d.activoId===noDepreciable.id));
    await assert.rejects(()=>activos.registrarActivo(a.id,{...entrada,codigoActivo:'FALLO',cuentaActivoPCGE:'339999999'}),/activa y permitir/);
    await assert.rejects(()=>activos.registrarActivo(a.id,{...entrada,codigoActivo:'FALLO',depreciacionInicialFinanciera:18001}),/entre cero y el costo/);
    await activos.registrarActivo(a.id,{...entrada,codigoActivo:'CUENTA-COMPARTIDA',descripcion:'Activo con cuenta compartida',cuentaActivoPCGE:'33411',depreciacionInicialFinanciera:0,depreciacionInicialTributaria:0,fechaCorteDepreciacionInicial:null});
    const compartido=await leer(a.id,'2026-04');
    assert.equal(compartido.totales.depreciacion,3150,'La depreciación compartida no duplica el total');
    assert(compartido.cuentas.filter(c=>['333','334'].includes(c.grupo)).every(c=>c.depreciacionCompartida&&c.depreciacionContable===null));
    const {leerFilasEmpresa}=await import('../../storage/filasRespaldoEmpresa');
    const {REGISTRO_DATOS_EMPRESA}=await import('../../storage/registroDatosEmpresa');
    const copia=await db.withEmpresaTransaction(a.id,c=>leerFilasEmpresa(c,a.id,REGISTRO_DATOS_EMPRESA.filter(t=>t.tabla==='activos_fijos')));
    const fila=copia.get('activos_fijos')!.find(f=>f.id===ficha.id)!;
    assert.equal(String(fila.fecha_corte_depreciacion_inicial instanceof Date?fila.fecha_corte_depreciacion_inicial.toISOString():fila.fecha_corte_depreciacion_inicial).slice(0,10),'2026-03-31');
    assert.equal(fila.depreciable,true);
    assert.equal(copia.get('activos_fijos')!.find(f=>f.id===noDepreciable.id)!.depreciable,false);
  });
  setPostgresPool(null,false);await pool.end();
  pool=new Pool({connectionString:url,max:5,connectionTimeoutMillis:5000});setPostgresPool(pool);
  await conContextoEmpresa(a.id,actor,async()=>{
    const guardada=(await activos.listarActivos(a.id)).find(f=>f.codigoActivo==='AF-001')!;
    assert.equal(guardada.marca,'Después de depreciar');
    assert.equal(guardada.fechaCorteDepreciacionInicial,'2026-03-31');
    assert.equal(guardada.depreciacionInicialFinanciera,3000);
    assert.equal(guardada.depreciacionAcumuladaFinanciera,3150);
  });
  await conContextoEmpresa(b.id,actor,async()=>assert.equal((await leer(b.id,'2026-03')).totales.costo,99999));
  const c=await empresaRepository.crear({tenantId:tenant,usuarioId:actor,codigoEmpresa:randomUUID().slice(0,8),ruc:ruc('2099122503'),razonSocial:'Empresa de codificación de activos',regimenTributario:'REGIMEN_GENERAL',domicilioFiscal:'Prueba',monedaPrincipal:'PEN',ejercicio:2026,metodoInventario:'PERIODICO'});
  await conContextoEmpresa(c.id,actor,async()=>{
    for(const [codigo,nombre] of [['33211','Edificación'],['33311','Maquinaria'],['33411','Vehículo'],['39521','Saldo acumulado'],['39524','Saldo acumulado'],['39133','Transporte'],['39599','Saldo por revisar'],['5011','Capital']]) {
      await db.query(`INSERT INTO plan_cuentas(empresa_id,codigo,nombre,nivel,tipo_cuenta,permite_movimiento,is_active)
        VALUES($1,$2,$3,5,'ACTIVO',true,true) ON CONFLICT(empresa_id,codigo) DO UPDATE SET nombre=EXCLUDED.nombre,permite_movimiento=true,is_active=true,es_inactiva=false`,[c.id,codigo,nombre]);
    }
    await asientoService.crearAsiento(c.id,{periodoId:'2026-00',subdiarioId:'00',fecha:'2026-01-01',glosa:'Cuentas de activos de prueba',moneda:'PEN',origen:'MANUAL',detalles:[
      {cuentaId:'33211',debe:20000,haber:0},{cuentaId:'33311',debe:10000,haber:0},{cuentaId:'33411',debe:5000,haber:0},
      {cuentaId:'39521',debe:0,haber:2000},{cuentaId:'39524',debe:0,haber:1000},{cuentaId:'39133',debe:0,haber:500},
      {cuentaId:'39599',debe:0,haber:100},{cuentaId:'5011',debe:0,haber:31400},
    ]},actor);
    const r=await leer(c.id,'2026-03');
    assert.equal(r.cuentas.find(g=>g.grupo==='332')!.depreciacionContable,2000,'39521 corresponde al edificio en la codificación de costo');
    assert.equal(r.cuentas.find(g=>g.grupo==='333')!.depreciacionContable,1000,'39524 corresponde a maquinaria');
    assert.equal(r.cuentas.find(g=>g.grupo==='334')!.depreciacionContable,500,'La denominación de la empresa resuelve la codificación anterior');
    assert.deepEqual(r.depreciacionesSinAsignar.map(x=>x.codigo),['39599']);
    assert.deepEqual(r.totales,{costo:35000,depreciacion:3600,neto:31400});
  });
  await conContextoEmpresa(b.id,actor,async()=>assert.equal((await leer(b.id,'2026-03')).totales.costo,99999));
  await pool.query('SELECT 1');
  console.log('ACTIVOS_DESDE_DIARIO_PG=APROBADO: cuentas, depreciación, apertura, extorno, corte, fichas, concurrencia, aislamiento y Excel.');
} finally {setPostgresPool(null,false);await pool.end();}
