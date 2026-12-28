import AdmZip from 'adm-zip';
import { createHash } from 'node:crypto';
import type { TrabajadorModel } from './planillaService';

const identidad = ['Tipo', 'Número', 'Apellido paterno', 'Apellido materno', 'Nombres'];
const formatos = [
  {
    codigo: 'TR3',
    tipo: 'IDE',
    titulo: 'Datos de identificación',
    columnas: [...identidad, 'Fecha de Nac.', 'Nacionalidad', 'Sexo', 'Teléfono', 'E-mail', 'Categoría'],
  },
  {
    codigo: 'TR5',
    tipo: 'TRA',
    titulo: 'Datos laborales del trabajador',
    columnas: [
      ...identidad,
      'Fec. Inicio',
      'Tipo de Trabajador',
      'Régimen Laboral',
      'Cat. Ocupacional',
      'Ocupación',
      'Nivel Educativo',
      'Discapacidad',
      'Sindicalizado',
      'Reg. Acumulativo',
      'Máxima',
      'Horario Nocturno',
      'Situación Especial',
      'Establecimiento',
      'Tipo Contrato',
      'Tipo de pago',
      'Periodicidad',
      'Entidad Financiera',
      'Nro de Cuenta',
      'Remun Bas.',
      'Situación',
    ],
  },
  {
    codigo: 'TR6',
    tipo: 'SSA',
    titulo: 'Datos de seguridad social',
    columnas: [
      ...identidad,
      'Situación',
      'Tipo de Trabajador',
      'Tipo de Régimen',
      'Fecha Inicio',
      'EPS/Serv. Propio',
      'Tipo de Régimen',
      'Fecha Inicio',
      'CUSPP',
      'Ninguno',
      'ESSALUD',
      'EPS',
      'Ninguno',
      'ONP',
      'Seg. Privado',
      'Ind. rentas LIR',
      'Conv. evit. doble imp.',
    ],
  },
];
const fecha = (iso?: string) => iso?.slice(0, 10).split('-').reverse().join('/') ?? '';
const limpiar = (v: unknown) =>
  String(v ?? '')
    .replace(/[\x00-\x1f|]/g, ' ')
    .trim();

export type FichaPadron = Pick<TrabajadorModel,'tipoDocumento'|'numeroDocumento'|'nombres'|'apellidos'|'fechaNacimiento'|'telefono'|'email'|'fechaIngreso'|'cargo'|'activo'|'bancoSueldo'|'cuspp'|'afpAdministradora'|'afiliadoEps'> & {
  sistemaPensiones:string;regimenLaboral:string;tipoContrato?:string;sueldoBase?:number;
} & { apellidosRevisados?: [string, string] };

export function combinarFichas(locales:FichaPadron[],sol:Record<string,any>[]){
 const clave=(tipo:string,numero:string)=>tipo.replace(/^0+/,'')+':'+numero;
 const resultado=new Map(locales.map(t=>[clave(t.tipoDocumento,t.numeroDocumento),t]));
 for(const d of sol){
   const id=clave(d.tip_doc,d.num_doc);
   if(resultado.has(id))continue;
   resultado.set(id,{
    tipoDocumento:d.tip_doc,numeroDocumento:d.num_doc,nombres:d.nombres,
    apellidos:[d.ape_pat,d.ape_mat].filter(Boolean).join(' '),apellidosRevisados:[d.ape_pat,d.ape_mat],
    fechaNacimiento:d.fecha_nacimiento,fechaIngreso:d.fecha_ingreso,activo:d.estado==='ACTIVO',
    cargo:d.cargo,regimenLaboral:d.regimen_laboral,tipoContrato:d.tipo_contrato,
    sistemaPensiones:d.regimen_pensionario,cuspp:d.cuspp,sueldoBase:d.sueldo_basico,
   });
 }
 return Array.from(resultado.values());
}

export function reportesPadron(trabajadores: FichaPadron[], ruc: string, ahora = new Date()) {
  if (!/^\d{11}$/.test(ruc)) throw new Error('RUC del empleador inválido.');
  const dia = new Intl.DateTimeFormat('es-PE', {
    timeZone: 'America/Lima',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
    .format(ahora)
    .replace(/\D/g, '');
  const conjunto = new AdmZip();
  const reportes = formatos.map(({ codigo, tipo, titulo, columnas }) => {
    const filas = trabajadores.map((t) => {
      const doc =
        ({ '1': 'L.E / DNI', '4': 'CARNÉ DE EXTRANJERÍA', '7': 'PASAPORTE' } as Record<string, string>)[
          String(Number(t.tipoDocumento))
        ] || t.tipoDocumento;
      // El ERP almacena los apellidos en un solo campo. No dividir apellidos compuestos por suposición.
      const comunes = [doc, t.numeroDocumento, ...(t.apellidosRevisados ?? [t.apellidos, '']), t.nombres];
      const estado = t.activo ? 'ACTIVO' : 'BAJA';
      const pension =
        t.sistemaPensiones === 'AFP' ? ('SPP ' + (t.afpAdministradora || '')).trim() : t.sistemaPensiones;
      const datos =
        tipo === 'IDE'
          ? [fecha(t.fechaNacimiento), '', '', t.telefono, t.email, 'TRABAJADOR']
          : tipo === 'TRA'
            ? [
                fecha(t.fechaIngreso),
                '',
                t.regimenLaboral,
                '',
                t.cargo,
                '',
                '',
                '',
                '',
                '',
                '',
                '',
                '',
                t.tipoContrato,
                '',
                '',
                t.bancoSueldo,
                '',
                t.sueldoBase==null?'':Number(t.sueldoBase).toFixed(2),
                estado,
              ]
            : [
                estado,
                '',
                '',
                '',
                t.afiliadoEps ? 'EPS' : '',
                pension,
                '',
                t.cuspp,
                '',
                '',
                '',
                '',
                '',
                '',
                '',
                '',
              ];
      if (comunes.length + datos.length !== columnas.length) throw new Error('Estructura de padrón inválida.');
      return [...comunes, ...datos].map(limpiar).join(' | ');
    });
    const nombreArchivo = `${ruc}_${tipo}_${dia}.txt`;
    const contenido = [
      `NRO DE RUC: ${ruc}`,
      `${codigo} - ${titulo} - REPORTE INTERNO ATLOB ERP`,
      'Documento de Identidad |',
      '----------',
      columnas.join(' | '),
      ...filas,
      '',
    ].join('\r\n');
    conjunto.addFile(nombreArchivo, Buffer.from(contenido, 'utf8'));
    return {
      codigo,
      nombreArchivo,
      estructura: titulo,
      descripcion: columnas.join(' | '),
      contenido,
      lineas: filas.length,
      sha256: createHash('sha256').update(contenido).digest('hex'),
    };
  });
  conjunto.addFile(
    'CONTROL.txt',
    Buffer.from(
      [
        'Reporte interno del ERP. No sustituye constancias ni reportes originales de SUNAT.',
        'Corte UTC ' + ahora.toISOString(),
        'RUC ' + ruc,
        'Trabajadores ' + trabajadores.length,
        'Sin una ficha revisada coincidente se conservan juntos los apellidos. Campos no registrados y cuentas bancarias se dejan vacíos.',
        ...reportes.map((r) => r.sha256 + '  ' + r.nombreArchivo),
      ].join('\r\n'),
    ),
  );
  return { reportes, zip: conjunto.toBuffer().toString('base64'), nombre: `Padron-ERP-${ruc}-${dia}.zip` };
}
