import { librosPle } from '../../shared/estructuraPle';
import { separarTxt, verificarPle } from '../../shared/registroPle';
import { codigoSunatValido, comprobantesNoDomiciliados, documentosCreditoNoDomiciliados } from '../../shared/catalogoSunat';

const tablasPlePorCampo: Record<string,number> = {
  TipoDocTercero:2, TipoDocCliente:2, TipoDocProveedor:2, EntidadFinanciera:3, Moneda:4,
  TipoComprobante:10, TipoDocModificado:10, TipoCmpCredito:10, TipoDocSustenta:10, AduanaDocModificado:11,
  Plan:17, ConvenioDobleImposicion:25, Convenio:25, Vinculo:27, ClasificacionBienes:30,
  TipoRenta:31, ModalidadServicio:32, Exoneracion:33, PaisResidencia:35, PaisBeneficiario:35,
};

export interface ErrorValidacionLinea {
  linea: number;
  columna: number;
  nombreCampo: string;
  valor: string;
  mensaje: string;
}

export interface ResultadoValidacionTxt {
  esValido: boolean;
  tipoFormato: string;
  nombreArchivo?: string;
  totalLineas: number;
  totalErrores: number;
  totalAdvertencias: number;
  errores: ErrorValidacionLinea[];
  advertencias: string[];
  resumenControl: {
    totalFilas: number;
    sumaDebe?: number;
    sumaHaber?: number;
    sumaBase?: number;
    sumaIgv?: number;
    sumaTotal?: number;
  };
}

// Catálogo de especificaciones de columnas oficiales PLE y SIRE
export const ESPECIFICACION_COLUMNAS_PLE: Record<string, { nombre: string; totalCampos: number; campos: string[] }> = {
  '050100': {
    nombre: 'Libro Diario (Formato 5.1)',
    totalCampos: 21,
    campos: [
      'Periodo', 'CUO', 'CorrelativoAsiento', 'CuentaContable', 'UnidadOperacion',
      'CentroCostos', 'Moneda', 'TipoDocTercero', 'NumDocTercero', 'TipoComprobante',
      'SerieComprobante', 'NumeroComprobante', 'FechaContable', 'FechaVencimiento',
      'FechaOperacion', 'Glosa', 'GlosaReferencial', 'Debe', 'Haber', 'LibroReferencial', 'Estado'
    ]
  },
  '050200': {
    nombre: 'Libro Diario de Formato Simplificado (Formato 5.2)',
    totalCampos: 21,
    campos: [
      'Periodo', 'CUO', 'CorrelativoAsiento', 'CuentaContable', 'UnidadOperacion',
      'CentroCostos', 'Moneda', 'TipoDocTercero', 'NumDocTercero', 'TipoComprobante',
      'SerieComprobante', 'NumeroComprobante', 'FechaContable', 'FechaVencimiento',
      'FechaOperacion', 'Glosa', 'GlosaReferencial', 'Debe', 'Haber', 'LibroReferencial', 'Estado'
    ]
  },
  '050400': {
    nombre:'Diario Simplificado · Detalle del plan contable',totalCampos:8,
    campos:['Periodo','CuentaContable','Denominacion','Plan','DescripcionPlan','CuentaEquivalente','NombreEquivalente','Estado']
  },
  '060100': {
    nombre: 'Libro Mayor (Formato 6.1)',
    totalCampos: 21,
    campos: [
      'Periodo', 'CUO', 'CorrelativoAsiento', 'CuentaContable', 'UnidadOperacion',
      'CentroCostos', 'Moneda', 'TipoDocTercero', 'NumDocTercero', 'TipoComprobante',
      'SerieComprobante', 'NumeroComprobante', 'FechaContable', 'FechaVencimiento',
      'FechaOperacion', 'Glosa', 'GlosaReferencial', 'Debe', 'Haber', 'LibroReferencial', 'Estado'
    ]
  },
  '050300': {
    nombre:'Libro Diario · Detalle del plan contable',totalCampos:8,
    campos:['Periodo','CuentaContable','Denominacion','Plan','DescripcionPlan','CuentaEquivalente','NombreEquivalente','Estado']
  },
  '080100': {
    nombre: 'Registro de Compras (Formato 8.1)',
    totalCampos: 42,
    campos: [
      'Periodo', 'CUO', 'CorrelativoAsiento', 'FechaEmision', 'FechaVencimiento',
      'TipoComprobante', 'Serie', 'AnioDua', 'Numero', 'NumeroFinal',
      'TipoDocProveedor', 'NumDocProveedor', 'RazonSocialProveedor', 'BaseGravadaDestino1',
      'IgvDestino1', 'BaseGravadaDestino2', 'IgvDestino2', 'BaseGravadaDestino3',
      'IgvDestino3', 'NoGravadas', 'ISC', 'ICBPER', 'OtrosTributos', 'ImporteTotal',
      'Moneda', 'TipoCambio', 'FechaDocModificado', 'TipoDocModificado', 'SerieDocModificado',
      'AduanaDocModificado', 'NumeroDocModificado', 'FechaDetraccion', 'NumeroDetraccion',
      'MarcaRetencion', 'ClasificacionBienes', 'ContratoProyecto', 'ErrorTipo1',
      'ErrorTipo2', 'ErrorTipo3', 'MedioPago', 'EstadoAnotacion', 'Libre'
    ]
  },
  '080200': {
    nombre: 'Registro de Compras - No Domiciliados (Formato 8.2)',
    totalCampos: 36,
    campos: [
      'Periodo', 'CUO', 'CorrelativoAsiento', 'FechaEmision', 'TipoComprobante',
      'Serie', 'Numero', 'ValorAdquisicion', 'OtrosConceptos', 'ImporteTotal',
      'TipoCmpCredito', 'SerieCmpCredito', 'AnioDua', 'NumCmpCredito', 'RetencionIgv',
      'Moneda', 'TipoCambio', 'PaisResidencia', 'RazonSocialNoDomiciliado', 'DomicilioExtranjero',
      'TIN', 'NIFBeneficiario', 'RazonBeneficiario', 'PaisBeneficiario', 'Vinculo',
      'RentaBruta', 'Deduccion', 'RentaNeta', 'TasaRetencion', 'ImpuestoRetenido',
      'ConvenioDobleImposicion', 'Exoneracion', 'TipoRenta', 'ModalidadServicio', 'AplicacionArt76', 'Estado'
    ]
  },
  '140100': {
    nombre: 'Registro de Ventas e Ingresos (Formato 14.1)',
    totalCampos: 35,
    campos: [
      'Periodo', 'CUO', 'CorrelativoAsiento', 'FechaEmision', 'FechaVencimiento',
      'TipoComprobante', 'Serie', 'Numero', 'NumeroFinal', 'TipoDocCliente',
      'NumDocCliente', 'RazonSocialCliente', 'Exportacion', 'BaseGravada', 'DescuentoBase',
      'IGV', 'DescuentoIgv', 'Exonerado', 'Inafecto', 'ISC', 'BaseIvap', 'IVAP',
      'ICBPER', 'OtrosTributos', 'Total', 'Moneda', 'TipoCambio', 'FechaDocModificado',
      'TipoDocModificado', 'SerieDocModificado', 'NumeroDocModificado', 'ContratoProyecto',
      'ErrorTipo1', 'MedioPago', 'EstadoAnotacion'
    ]
  },
  '010100': {
    nombre: 'Libro Caja y Bancos - Efectivo (Formato 1.1)',
    totalCampos: 19,
    campos: [
      'Periodo', 'CUO', 'CorrelativoAsiento', 'CuentaContable', 'UnidadOperacion',
      'CentroCostos', 'Moneda', 'TipoComprobante', 'SerieComprobante', 'NumeroComprobante',
      'FechaContable', 'FechaVencimiento', 'FechaOperacion', 'Glosa', 'GlosaReferencial', 'Debe', 'Haber', 'LibroReferencial', 'Estado'
    ]
  },
  '010200': {
    nombre: 'Libro Caja y Bancos - Cuenta Corriente (Formato 1.2)',
    totalCampos: 15,
    campos: [
      'Periodo', 'CUO', 'CorrelativoAsiento', 'EntidadFinanciera', 'CuentaCorriente',
      'FechaOperacion', 'MedioPago', 'Glosa', 'TipoDocTercero', 'NumDocTercero',
      'RazonSocialTercero', 'NumeroTransaccion', 'Debe', 'Haber', 'Estado'
    ]
  }
};

export const ESPECIFICACION_COLUMNAS_SIRE: Record<string, { nombre: string; totalCampos: number; campos: string[] }> = {
  'SIRE_RCE_REEMPLAZO': {
    nombre: 'SIRE RCE - Reemplazo de Propuesta (Anexo 11)',
    totalCampos: 41,
    campos: [
      'RucEmisor', 'RazonSocialEmisor', 'Periodo', 'CAR', 'FechaEmision', 'FechaVencimiento',
      'TipoComprobante', 'Serie', 'AnioDua', 'Numero', 'NumeroFinal',
      'TipoDocProveedor', 'NumDocProveedor', 'RazonSocialProveedor',
      'BaseGravada1', 'Igv1', 'BaseGravada2', 'Igv2', 'BaseGravada3', 'Igv3', 'NoGravadas',
      'ISC', 'ICBPER', 'OtrosTributos', 'Total', 'Moneda', 'TipoCambio', 'FechaDocModificado',
      'TipoDocModificado', 'SerieDocModificado', 'CodigoDuaModificado', 'NumeroDocModificado',
      'ClasificacionBienes', 'IdProyecto', 'PorcPart', 'IMB', 'CarModificar',
      'Detraccion', 'TipoNota', 'EstadoComp', 'Incal'
    ]
  },
  'SIRE_RVIE_REEMPLAZO': {
    nombre: 'SIRE RVIE - Reemplazo de Propuesta (Anexo 2/3)',
    totalCampos: 34,
    campos: [
      'RucEmisor', 'RazonSocialEmisor', 'Periodo', 'CAR', 'FechaEmision', 'FechaVencimiento',
      'TipoComprobante', 'Serie', 'Numero', 'NumeroFinal', 'TipoDocCliente', 'NumDocCliente', 'RazonSocialCliente',
      'Exportacion', 'BaseGravada', 'DescuentoBase', 'IGV', 'DescuentoIgv', 'Exonerado', 'Inafecto',
      'ISC', 'BaseIvap', 'IVAP', 'ICBPER', 'OtrosTributos', 'Total', 'Moneda', 'TipoCambio',
      'FechaDocModificado', 'TipoDocModificado', 'SerieDocModificado', 'NumeroDocModificado',
      'Proyecto', 'TipoNota'
    ]
  },
  'SIRE_RCE_AJUSTE': {
    nombre: 'SIRE RCE - Ajustes Posteriores (Anexo 12.1 / 13.1)',
    totalCampos: 41,
    campos: [
      'RucEmisor', 'RazonSocialEmisor', 'PeriodoAfectado', 'CAR', 'FechaEmision', 'FechaVencimiento',
      'TipoComprobante', 'Serie', 'AnioDua', 'Numero', 'NumeroFinal',
      'TipoDocProveedor', 'NumDocProveedor', 'RazonSocialProveedor',
      'BaseGravada1', 'Igv1', 'BaseGravada2', 'Igv2', 'BaseGravada3', 'Igv3', 'NoGravadas',
      'ISC', 'ICBPER', 'OtrosTributos', 'Total', 'Moneda', 'TipoCambio', 'FechaDocModificado',
      'TipoDocModificado', 'SerieDocModificado', 'CodigoDuaModificado', 'NumeroDocModificado',
      'ClasificacionBienes', 'IdProyecto', 'PorcPart', 'IMB', 'CarOriginalModificar',
      'Detraccion', 'TipoNota', 'EstadoComp', 'Incal'
    ]
  },
  'SIRE_RVIE_AJUSTE': {
    nombre: 'SIRE RVIE - Ajustes Posteriores (Anexo 4 / 5)',
    totalCampos: 35,
    campos: [
      'RucEmisor', 'RazonSocialEmisor', 'PeriodoAfectado', 'CAR', 'FechaEmision', 'FechaVencimiento',
      'TipoComprobante', 'Serie', 'Numero', 'NumeroFinal', 'TipoDocCliente', 'NumDocCliente', 'RazonSocialCliente',
      'Exportacion', 'BaseGravada', 'DescuentoBase', 'IGV', 'DescuentoIgv', 'Exonerado', 'Inafecto',
      'ISC', 'BaseIvap', 'IVAP', 'ICBPER', 'OtrosTributos', 'Total', 'Moneda', 'TipoCambio',
      'FechaDocModificado', 'TipoDocModificado', 'SerieDocModificado', 'NumeroDocModificado',
      'Proyecto', 'TipoNota', 'CarOriginalModificar'
    ]
  },
  'SIRE_RCE_NO_DOMICILIADOS': {
    nombre: 'SIRE RCE - Sujetos No Domiciliados (Anexo 9 / 12.2 / 13.2)',
    totalCampos: 35,
    campos: [
      'Periodo', 'CAR', 'FechaEmision', 'TipoComprobante', 'Serie', 'Numero',
      'ValorAdquisiciones', 'OtrosConceptos', 'ImporteTotal',
      'TipoDocSustenta', 'SerieDocSustenta', 'AnioDua', 'NumDocSustenta', 'RetencionIgv',
      'Moneda', 'TipoCambio', 'PaisResidencia', 'RazonSocialNoDomiciliado', 'DomicilioExtranjero',
      'NumIdFiscal', 'NumIdBeneficiario', 'RazonSocialBeneficiario', 'PaisBeneficiario',
      'Vinculo', 'RentaBruta', 'DeduccionCosto', 'RentaNeta', 'TasaRetencion', 'ImpuestoRetenido',
      'Convenio', 'Exoneracion', 'TipoRenta', 'ModalidadServicio', 'AplicaArt76', 'CarOriginalModificar'
    ]
  },
  'SIRE_RCE_TC': {
    nombre: 'SIRE RCE - Complemento Tipo de Cambio (Anexo 10 RCETCA)',
    totalCampos: 5,
    campos: ['Periodo', 'FechaEmision', 'Moneda', 'TipoCambio', 'CAR']
  },
  'SIRE_RCE_INEX': {
    nombre: 'SIRE RCE - Inclusión / Exclusión (Anexo 8 RCEINEX)',
    totalCampos: 3,
    campos: ['Periodo', 'CAR', 'IndicadorInclusionExclusion']
  }
};

const ALIAS_LAYOUT_SIRE: Record<string, string> = {
  RVIE_ANEXO_2: 'SIRE_RVIE_REEMPLAZO',
  RVIE_ANEXO_3: 'SIRE_RVIE_REEMPLAZO',
  RVIE_ANEXO_4: 'SIRE_RVIE_AJUSTE',
  RVIE_ANEXO_5: 'SIRE_RVIE_AJUSTE',
  RCE_ANEXO_8_CP: 'SIRE_RCE_REEMPLAZO',
  RCE_ANEXO_8_INEX: 'SIRE_RCE_INEX',
  RCE_ANEXO_9: 'SIRE_RCE_NO_DOMICILIADOS',
  RCE_ANEXO_10: 'SIRE_RCE_TC',
  RCE_ANEXO_11: 'SIRE_RCE_REEMPLAZO',
  RCE_ANEXO_12_1: 'SIRE_RCE_AJUSTE',
  RCE_ANEXO_12_2: 'SIRE_RCE_NO_DOMICILIADOS',
  RCE_ANEXO_13_1: 'SIRE_RCE_AJUSTE',
  RCE_ANEXO_13_2: 'SIRE_RCE_NO_DOMICILIADOS',
};

export const archivoValidadorService = {
  /**
   * Identifica el tipo de libro o layout a partir del nombre del archivo oficial
   */
  detectarTipoLayout(nombreArchivo: string): string {
    const nom = nombreArchivo.toUpperCase();
    if (nom.includes('-RCETCA-')) return 'SIRE_RCE_TC';
    if (nom.includes('-RCEINEX-')) return 'SIRE_RCE_INEX';
    if (nom.includes('-CP-')) return 'SIRE_RCE_REEMPLAZO';
    if (nom.includes('080500')) return 'SIRE_RCE_NO_DOMICILIADOS';
    if (nom.includes('08040003') || nom.includes('08040004') || nom.includes('08040005')) return 'SIRE_RCE_AJUSTE';
    if (nom.includes('080400')) return 'SIRE_RCE_REEMPLAZO';
    if (nom.includes('14040003') || nom.includes('14040004') || nom.includes('14040005')) return 'SIRE_RVIE_AJUSTE';
    if (nom.includes('140400')) return 'SIRE_RVIE_REEMPLAZO';
    if (nom.includes('140500')) return 'SIRE_RVIE_AJUSTE';

    if (/^LE\d{31}\.TXT$/.test(nom)) return nom.slice(21,27);
    // PLE
    for (const cod of Object.keys(ESPECIFICACION_COLUMNAS_PLE)) {
      if (nom.includes(cod)) return cod;
    }

    return 'DESCONOCIDO';
  },

  /**
   * Lee y valida un archivo TXT plano de PLE o SIRE informando errores por línea y columna
   */
  validarArchivoTxt(
    contenidoTxt: string,
    tipoLayout?: string,
    nombreArchivo?: string
  ): ResultadoValidacionTxt {
    const layoutBruto = tipoLayout || (nombreArchivo ? this.detectarTipoLayout(nombreArchivo) : '080100');
    const layout = ALIAS_LAYOUT_SIRE[layoutBruto] || layoutBruto;
    const spec = ESPECIFICACION_COLUMNAS_PLE[layout] || ESPECIFICACION_COLUMNAS_SIRE[layout];

    const errores: ErrorValidacionLinea[] = [];
    const advertencias: string[] = [];

    // Validar si el archivo es un mes sin movimiento (I = 0 en PLE o SIRE)
    const esMesSinMovimiento = nombreArchivo
      ? /00[012]0[12][12]\d*\.txt$/i.test(nombreArchivo)
      : false;

    const lineas = contenidoTxt.split(/\r?\n/).filter(l => l.trim().length > 0);

    if (esMesSinMovimiento && lineas.length === 0) {
      return {
        esValido: true,
        tipoFormato: layout,
        nombreArchivo,
        totalLineas: 0,
        totalErrores: 0,
        totalAdvertencias: 0,
        errores: [],
        advertencias: ['Archivo PLE generado correctamente para mes sin movimiento (Indicador 0).'],
        resumenControl: { totalFilas: 0 }
      };
    }

    const libro=librosPle.find(l=>l.codigo===layout && l.campos.length);
    if(!spec && libro){
      const filas=separarTxt(contenidoTxt);
      const control=verificarPle(libro,filas,undefined,contenidoTxt);
      return {...control,esValido:control.totalErrores===0,tipoFormato:layout,nombreArchivo,totalLineas:filas.length,
        totalAdvertencias:0,advertencias:[],resumenControl:{totalFilas:filas.length}};
    }
    if (!spec) {
      return {
        esValido: false,
        tipoFormato: layout,
        nombreArchivo,
        totalLineas: lineas.length,
        totalErrores: 1,
        totalAdvertencias: 0,
        errores: [{
          linea: 1,
          columna: 1,
          nombreCampo: 'FORMATO_DESCONOCIDO',
          valor: layout,
          mensaje: `No se reconoce la especificación de columnas para el layout '${layout}'.`
        }],
        advertencias: [],
        resumenControl: { totalFilas: lineas.length }
      };
    }

    let sumaDebe = 0;
    let sumaHaber = 0;
    let sumaBase = 0;
    let sumaIgv = 0;
    let sumaTotal = 0;

    const esSimplificado = layout === '050200';
    const esPlanSimplificado = layout === '050400';
    let saldoCentimos = 0n;
    const esNoDomiciliado = layout === '080200';
    const tipos = spec.campos.map(campo => {
      const nombre = campo.toLowerCase();
      return {
        tabla: campo === 'ClasificacionBienes' ? 30 : layout === '010200' && campo === 'MedioPago' ? 1 :
          ESPECIFICACION_COLUMNAS_PLE[layout] || layout === 'SIRE_RCE_NO_DOMICILIADOS' ? tablasPlePorCampo[campo] : undefined,
        fecha: nombre.includes('fecha'),
        monto: ['debe', 'haber', 'base', 'igv', 'total', 'importe', 'adquisicion', 'retencion', 'isc', 'icbper']
          .some(k => nombre.includes(k))
      };
    });
    for (let i = 0; i < lineas.length; i++) {
      const numLinea = i + 1;
      const linea = lineas[i];

      // Omitir líneas de comentario
      if (linea.startsWith('--') || linea.startsWith('//')) {
        continue;
      }

      // 1. Debe terminar con pipe '|'
      if (!linea.endsWith('|')) {
        errores.push({
          linea: numLinea,
          columna: linea.length,
          nombreCampo: 'DELIMITADOR_FINAL',
          valor: linea.slice(-1),
          mensaje: `La línea ${numLinea} debe terminar con el delimitador pleca (|).`
        });
      }

      // Dividir columnas
      const cols = linea.split('|');
      if (linea.endsWith('|')) {
        cols.pop(); // Quitar elemento vacío final
      }

      // 2. Conteo exacto de columnas
      if (cols.length !== spec.totalCampos) {
        errores.push({
          linea: numLinea,
          columna: cols.length,
          nombreCampo: 'CONTEO_COLUMNAS',
          valor: `${cols.length} columnas`,
          mensaje: `La línea ${numLinea} contiene ${cols.length} columnas pero la especificación oficial de ${spec.nombre} exige exactamente ${spec.totalCampos} columnas.`
        });
      }

      if ((esSimplificado || esPlanSimplificado) && cols.length === spec.totalCampos) {
        const revisar = (columna: number, patron: RegExp, mensaje: string) => {
          const valor = cols[columna - 1];
          if (!patron.test(valor)) errores.push({
            linea: numLinea, columna, nombreCampo: spec.campos[columna - 1], valor, mensaje
          });
        };
        revisar(1, /^\d{4}(0[1-9]|1[0-2])00$/, 'El período debe tener formato AAAAMM00.');
        revisar(spec.totalCampos, /^[189]$/, 'El estado debe ser 1, 8 o 9.');
        if (esPlanSimplificado) {
          revisar(2, /^\d{3,24}$/, 'La cuenta debe tener entre 3 y 24 dígitos.');
          revisar(3, /^.{1,100}$/, 'Falta la denominación o supera 100 caracteres.');
          revisar(4, /^\d{2}$/, 'Indique el código del plan contable.');
          if (cols[3] === '99') revisar(5, /^.{1,60}$/, 'Describa el plan contable utilizado.');
          if (cols[5]) revisar(7, /^.{1,100}$/, 'Falta el nombre de la cuenta corporativa.');
        } else {
          revisar(2, /^.{1,40}$/, 'El CUO debe tener entre 1 y 40 caracteres.');
          revisar(3, /^[AMC][A-Z0-9]{1,9}$/i, 'Correlativo de asiento inválido.');
          revisar(4, /^\d{1,24}$/, 'Código de cuenta inválido.');
          revisar(7, /^[A-Z]{3}$/, 'Falta el código de moneda.');
          revisar(10, /^\d{2}$/, 'Tipo de comprobante inválido.');
          revisar(12, /^[A-Z0-9]{1,24}$/i, 'Número de comprobante inválido.');
          revisar(15, /^\d{2}\/\d{2}\/\d{4}$/, 'La fecha de operación debe tener formato DD/MM/AAAA.');
          revisar(16, /^.{1,200}$/, 'Falta la glosa o supera 200 caracteres.');
          for (const columna of [18, 19]) {
            const importe = /^(-?)(\d{1,20})(?:\.(\d{1,2}))?$/.exec(cols[columna - 1]);
            if (importe) {
              const centimos = BigInt(importe[1] + importe[2] + (importe[3] || '').padEnd(2, '0'));
              saldoCentimos += columna === 18 ? centimos : -centimos;
            } else revisar(columna, /^-?\d{1,20}(?:\.\d{1,2})?$/, 'Revise el importe y los decimales.');
          }
          if (cols[19]) revisar(20, /^[A-Z0-9]{27}$/, 'El CAR debe tener 27 caracteres alfanuméricos.');
        }
      }

      if (esNoDomiciliado && cols.length === spec.totalCampos) {
        const exigir = (columna: number, correcto: boolean, mensaje: string) => {
          if (!correcto) errores.push({linea:numLinea,columna,nombreCampo:spec.campos[columna-1],valor:cols[columna-1],mensaje});
        };
        for (const c of [1,4,5,7,10,16,18,19,21,31,33,36]) exigir(c, !!cols[c-1].trim(), 'Campo obligatorio en el formato 8.2.');
        exigir(5, comprobantesNoDomiciliados.includes(cols[4]), 'Documento no admitido para no domiciliados.');
        if (cols[10]) exigir(11, documentosCreditoNoDomiciliados.includes(cols[10]), 'Revise el sustento del crédito.');
        if (['50','52'].includes(cols[10])) {
          exigir(12, codigoSunatValido(11,cols[11]), 'Aduana no incluida en la tabla 11.');
          exigir(13, /^\d{4}$/.test(cols[12]) && Number(cols[12]) > 1981 && Number(cols[12]) <= Number(cols[0].slice(0,4)), 'Revise el año de la declaración.');
        }
        if (cols[15] !== 'PEN') exigir(17, Number(cols[16])>0 && Number.isFinite(Number(cols[16])), 'Tipo de cambio obligatorio en moneda extranjera.');
        for (const c of [19,20,23]) exigir(c,cols[c-1].length<=100, 'Máximo 100 caracteres.');
        for (const c of [21,22]) exigir(c,cols[c-1].length<=15, 'Máximo 15 caracteres.');
        exigir(36, ['0','9'].includes(cols[35]), 'Estado de anotación inválido.');
        if (cols[35] === '9') {
          exigir(2, !!cols[1].trim(), 'Se requiere el CUO original.');
          exigir(3, /^[AMC]/.test(cols[2]), 'Revise el correlativo original.');
        }
      }

      // 3. Validar tipo de datos por columna
      for (let c = 0; c < Math.min(cols.length, spec.campos.length); c++) {
        const val = cols[c];
        const numCol = c + 1;
        const nombreCampo = spec.campos[c];
        const tabla = tipos[c].tabla;
        if (val && tabla && !codigoSunatValido(tabla,val)) {
          if ((tabla === 10 && val === '64') || (tabla === 2 && ['B','C','D','E'].includes(val))) {
            advertencias.push(`Línea ${numLinea} · Revise el código ${val} con la versión de la tabla ${tabla} aplicable al libro.`);
          } else {
            errores.push({linea:numLinea,columna:numCol,nombreCampo,valor:val,
              mensaje:`El código no figura en la tabla ${tabla} del Anexo 3 PLE.`});
          }
        }

        // Fechas
        if (tipos[c].fecha && val.trim().length > 0) {
          const esFechaOk = /^\d{2}\/\d{2}\/\d{4}$/.test(val) || /^\d{4}-\d{2}-\d{2}$/.test(val);
          if (!esFechaOk) {
            errores.push({
              linea: numLinea,
              columna: numCol,
              nombreCampo,
              valor: val,
              mensaje: `Formato de fecha inválido en línea ${numLinea}, columna ${numCol} (${nombreCampo}): '${val}'. Debe ser DD/MM/AAAA.`
            });
          }
        }

        // Montos numéricos cuantitativos
        if (tipos[c].monto && val.trim().length > 0) {
          const num = Number(val);
          if (isNaN(num)) {
            errores.push({
              linea: numLinea,
              columna: numCol,
              nombreCampo,
              valor: val,
              mensaje: `Valor numérico inválido en línea ${numLinea}, columna ${numCol} (${nombreCampo}): '${val}'.`
            });
          } else {
            // Sumas de control
            if (nombreCampo === 'Debe') sumaDebe += num;
            if (nombreCampo === 'Haber') sumaHaber += num;
            if (nombreCampo.includes('Base')) sumaBase += num;
            if (nombreCampo.includes('Igv') || nombreCampo.includes('IGV')) sumaIgv += num;
            if (nombreCampo.includes('Total') || nombreCampo.includes('ImporteTotal')) sumaTotal += num;
          }
        }
      }
    }

    if (esSimplificado && saldoCentimos !== 0n) {
      errores.push({ linea: 0, columna: 18, nombreCampo: 'Cuadre', valor: saldoCentimos.toString(),
        mensaje: 'El total del Debe no coincide con el Haber en el Diario Simplificado.' });
    }
    return {
      esValido: errores.length === 0,
      tipoFormato: layout,
      nombreArchivo,
      totalLineas: lineas.length,
      totalErrores: errores.length,
      totalAdvertencias: advertencias.length,
      errores,
      advertencias,
      resumenControl: {
        totalFilas: lineas.length,
        sumaDebe: Number(sumaDebe.toFixed(2)),
        sumaHaber: Number(sumaHaber.toFixed(2)),
        sumaBase: Number(sumaBase.toFixed(2)),
        sumaIgv: Number(sumaIgv.toFixed(2)),
        sumaTotal: Number(sumaTotal.toFixed(2))
      }
    };
  }
};

