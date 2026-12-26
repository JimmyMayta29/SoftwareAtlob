import { SelectorEmergente } from '../ui/SelectorEmergente';
import React, { useEffect, useMemo, useState } from 'react';
import Decimal from 'decimal.js';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Upload,
  XCircle,
} from 'lucide-react';
import {
  conciliacionV2Api,
  type ConfirmarImportacionInput,
  type CuentaBancariaV2,
  type LineaPrevisualizadaV2,
  type PerfilBancoV2,
  type PrevisualizarImportacionInput,
  type ResultadoPrevisualizacionImportacionV2,
  type TipoClasificacionExtracto,
} from '../../api/conciliacionV2Api';
import { useToast } from '../../context/ToastContext';
import {
  extraerMensajeErrorConciliacion,
  useConfirmarImportacionV2,
  usePerfilesBancoV2,
  usePrevisualizarImportacionV2,
} from '../../hooks/useConciliacionV2';
import { ColumnaTablaDensa, TablaDensa } from '../ui/TablaDensa';
import { VentanaModal } from '../ui/VentanaModal';

const MAX_ARCHIVO_BYTES = 5 * 1024 * 1024;
const EXTENSIONES_PERMITIDAS = ['.xlsx', '.csv', '.txt', '.pdf'];

type PasoAsistente = 1 | 2 | 3 | 4 | 5;
type ModoMonto = 'COLUMNA_UNICA' | 'ABONO_CARGO';
type FiltroLineasPreview = 'TODAS' | 'NUEVAS' | 'DUPLICADAS';

export interface AsistenteImportacionModalProps {
  abierto: boolean;
  onCerrar: () => void;
  empresaId: string;
  cuenta: CuentaBancariaV2 | null;
  periodo: string;
  puedeImportar: boolean;
}

function formatearDecimal(valor: string | null | undefined, moneda = 'PEN'): string {
  if (valor === null || valor === undefined || valor === '') return '—';
  const dec = new Decimal(valor);
  const fijo = dec.toFixed(2);
  const neg = fijo.startsWith('-');
  const abs = neg ? fijo.slice(1) : fijo;
  const [ent, decs] = abs.split('.');
  const entComas = ent.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const sim = moneda === 'USD' ? 'US$' : 'S/';
  return `${neg ? '-' : ''}${sim} ${entComas}.${decs}`;
}

function claseBadgeClasificacion(tipo: TipoClasificacionExtracto): string {
  switch (tipo) {
    case 'ITF':
    case 'COMISION_BANCARIA':
    case 'MANTENIMIENTO':
    case 'INTERES_GASTO':
    case 'INTERES_INGRESO':
    case 'TRANSFERENCIA':
    case 'DETRACCION':
    case 'TRIBUTO_SUNAT':
    case 'AFP_ONP_ESSALUD':
    case 'PLANILLA':
      return 'bg-[#FFFFFF] text-[#1D1D1F] border-black/[0.10]';
    case 'CHEQUE':
    case 'OTRO':
    default:
      return 'bg-[#FFFFFF] text-[#6E6E73] border-black/[0.10]';
  }
}

export const AsistenteImportacionModal: React.FC<AsistenteImportacionModalProps> = ({
  abierto,
  onCerrar,
  empresaId,
  cuenta,
  periodo,
  puedeImportar,
}) => {
  const toast = useToast();
  const perfilesQuery = usePerfilesBancoV2(empresaId, abierto);
  const previsualizarMutation = usePrevisualizarImportacionV2(empresaId);
  const confirmarMutation = useConfirmarImportacionV2(empresaId);

  const [paso, setPaso] = useState<PasoAsistente>(1);

  // Paso 1: Archivo
  const [nombreArchivo, setNombreArchivo] = useState('');
  const [contentType, setContentType] = useState<string | null>(null);
  const [tamanoBytes, setTamanoBytes] = useState(0);
  const [contenidoBase64, setContenidoBase64] = useState('');
  const [errorArchivo, setErrorArchivo] = useState<string | null>(null);
  const [descargandoPlantilla, setDescargandoPlantilla] = useState(false);

  // Paso 2: Perfil y Mapeo
  const [perfilSeleccionadoKey, setPerfilSeleccionadoKey] = useState<string>('MANUAL_PLANTILLA');
  const [ajustarMapeoManual, setAjustarMapeoManual] = useState(false);
  const [filaEncabezado, setFilaEncabezado] = useState('1');
  const [delimitador, setDelimitador] = useState(',');
  const [formatoFecha, setFormatoFecha] = useState('DD/MM/YYYY');
  const [separadorDecimal, setSeparadorDecimal] = useState<'.' | ','>('.');
  const [colFecha, setColFecha] = useState('Fecha');
  const [colDescripcion, setColDescripcion] = useState('Descripcion');
  const [colReferencia, setColReferencia] = useState('Referencia');
  const [modoMonto, setModoMonto] = useState<ModoMonto>('ABONO_CARGO');
  const [colMonto, setColMonto] = useState('Monto');
  const [colAbono, setColAbono] = useState('Abono');
  const [colCargo, setColCargo] = useState('Cargo');
  const [colSaldo, setColSaldo] = useState('Saldo');
  const [signoCargoNegativo, setSignoCargoNegativo] = useState(true);
  const [saldoInicialDeclarado, setSaldoInicialDeclarado] = useState('');
  const [saldoFinalDeclarado, setSaldoFinalDeclarado] = useState('');
  const [errorMapeo, setErrorMapeo] = useState<string | null>(null);

  // Paso 3 & 4: Resultado de previsualización
  const [previsualizacion, setPrevisualizacion] =
    useState<ResultadoPrevisualizacionImportacionV2 | null>(null);
  const [ultimoPayload, setUltimoPayload] = useState<PrevisualizarImportacionInput | null>(null);
  const [filtroPreview, setFiltroPreview] = useState<FiltroLineasPreview>('TODAS');

  const perfiles = perfilesQuery.data ?? [];

  const obtenerClavePerfil = (p: PerfilBancoV2): string =>
    p.id ? `ID:${p.id}` : `COD:${p.codigo}`;

  const perfilSeleccionado = useMemo(
    () => perfiles.find((p) => obtenerClavePerfil(p) === perfilSeleccionadoKey) ?? null,
    [perfiles, perfilSeleccionadoKey]
  );

  // Reset al abrir
  useEffect(() => {
    if (!abierto) return;
    setPaso(1);
    setNombreArchivo('');
    setContentType(null);
    setTamanoBytes(0);
    setContenidoBase64('');
    setErrorArchivo(null);
    setPrevisualizacion(null);
    setUltimoPayload(null);
    setFiltroPreview('TODAS');
    setSaldoInicialDeclarado('');
    setSaldoFinalDeclarado('');
    setErrorMapeo(null);
    setAjustarMapeoManual(false);
    setPerfilSeleccionadoKey('MANUAL_PLANTILLA');
  }, [abierto]);

  // Autoseleccionar perfil coincidente con banco de la cuenta cuando carguen los perfiles
  useEffect(() => {
    if (!abierto || perfiles.length === 0 || !cuenta) return;
    if (perfilSeleccionadoKey !== 'MANUAL_PLANTILLA') return;
    const bancoCuenta = cuenta.banco.trim().toLowerCase();
    const match = perfiles.find(
      (p) => p.activo && bancoCuenta.includes(p.banco.trim().toLowerCase())
    );
    if (match) {
      aplicarPerfilEnFormulario(match);
    }
  }, [abierto, perfiles, cuenta, perfilSeleccionadoKey]);

  const aplicarPerfilEnFormulario = (perfil: PerfilBancoV2 | null) => {
    if (!perfil) {
      setPerfilSeleccionadoKey('MANUAL_PLANTILLA');
      setFilaEncabezado('1');
      setDelimitador(',');
      setFormatoFecha('DD/MM/YYYY');
      setSeparadorDecimal('.');
      setColFecha('Fecha');
      setColDescripcion('Descripcion');
      setColReferencia('Referencia');
      setModoMonto('ABONO_CARGO');
      setColMonto('Monto');
      setColAbono('Abono');
      setColCargo('Cargo');
      setColSaldo('Saldo');
      setSignoCargoNegativo(true);
      setAjustarMapeoManual(true);
      return;
    }

    setPerfilSeleccionadoKey(obtenerClavePerfil(perfil));
    setFilaEncabezado(String(perfil.filaEncabezado || 1));
    setDelimitador(perfil.delimitador ?? '');
    setFormatoFecha(perfil.formatoFecha || 'DD/MM/YYYY');
    setSeparadorDecimal(perfil.separadorDecimal || '.');
    setColFecha(String(perfil.mapeoColumnas.fecha ?? ''));
    setColDescripcion(String(perfil.mapeoColumnas.descripcion ?? ''));
    setColReferencia(
      perfil.mapeoColumnas.referencia !== null && perfil.mapeoColumnas.referencia !== undefined
        ? String(perfil.mapeoColumnas.referencia)
        : ''
    );
    const usaAbonoCargo =
      Boolean(perfil.mapeoColumnas.abono) || Boolean(perfil.mapeoColumnas.cargo);
    setModoMonto(usaAbonoCargo ? 'ABONO_CARGO' : 'COLUMNA_UNICA');
    setColMonto(
      perfil.mapeoColumnas.monto !== null && perfil.mapeoColumnas.monto !== undefined
        ? String(perfil.mapeoColumnas.monto)
        : ''
    );
    setColAbono(
      perfil.mapeoColumnas.abono !== null && perfil.mapeoColumnas.abono !== undefined
        ? String(perfil.mapeoColumnas.abono)
        : ''
    );
    setColCargo(
      perfil.mapeoColumnas.cargo !== null && perfil.mapeoColumnas.cargo !== undefined
        ? String(perfil.mapeoColumnas.cargo)
        : ''
    );
    setColSaldo(
      perfil.mapeoColumnas.saldo !== null && perfil.mapeoColumnas.saldo !== undefined
        ? String(perfil.mapeoColumnas.saldo)
        : ''
    );
    setSignoCargoNegativo(perfil.mapeoColumnas.signoCargoNegativo ?? true);
    setAjustarMapeoManual(false);
  };

  const handleSeleccionarArchivo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setErrorArchivo(null);
    setPrevisualizacion(null);
    if (!file) {
      setNombreArchivo('');
      setTamanoBytes(0);
      setContenidoBase64('');
      return;
    }

    const nombreLower = file.name.toLowerCase();
    const extensionValida = EXTENSIONES_PERMITIDAS.some((ext) => nombreLower.endsWith(ext));
    if (!extensionValida) {
      setErrorArchivo('Formato no soportado. Seleccione un archivo .xlsx, .csv, .txt o .pdf.');
      e.target.value = '';
      return;
    }

    if (file.size === 0) {
      setErrorArchivo('El archivo seleccionado está vacío (0 bytes).');
      e.target.value = '';
      return;
    }

    if (file.size > MAX_ARCHIVO_BYTES) {
      setErrorArchivo(
        `El archivo excede el límite máximo de 5 MB (${(file.size / (1024 * 1024)).toFixed(2)} MB).`
      );
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const resultado = typeof reader.result === 'string' ? reader.result : '';
      const comaIdx = resultado.indexOf(',');
      const base64 = comaIdx >= 0 ? resultado.slice(comaIdx + 1) : resultado;
      if (!base64) {
        setErrorArchivo('No se pudo codificar el contenido del archivo.');
        return;
      }
      setNombreArchivo(file.name);
      setContentType(file.type || null);
      setTamanoBytes(file.size);
      setContenidoBase64(base64);
    };
    reader.onerror = () => {
      setErrorArchivo('Error leyendo el archivo desde el disco local.');
    };
    reader.readAsDataURL(file);
  };

  const handleDescargarPlantilla = async () => {
    setDescargandoPlantilla(true);
    try {
      const blob = await conciliacionV2Api.descargarPlantillaCsv(empresaId);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'plantilla_extracto_bancario_v2.csv';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(
        extraerMensajeErrorConciliacion(err, 'No se pudo descargar la plantilla CSV.'),
        'Plantilla CSV'
      );
    } finally {
      setDescargandoPlantilla(false);
    }
  };

  const construirPayloadPrevisualizacion = (): PrevisualizarImportacionInput | null => {
    if (!cuenta) {
      setErrorMapeo('Debe seleccionar una cuenta bancaria antes de importar.');
      return null;
    }

    const filaInt = Number.parseInt(filaEncabezado, 10);
    if (!Number.isInteger(filaInt) || filaInt < 1) {
      setErrorMapeo('La fila de encabezado debe ser un entero mayor o igual a 1.');
      return null;
    }

    if (saldoInicialDeclarado.trim()) {
      try {
        new Decimal(saldoInicialDeclarado.trim());
      } catch {
        setErrorMapeo('El saldo inicial declarado debe ser un número decimal válido.');
        return null;
      }
    }
    if (saldoFinalDeclarado.trim()) {
      try {
        new Decimal(saldoFinalDeclarado.trim());
      } catch {
        setErrorMapeo('El saldo final declarado debe ser un número decimal válido.');
        return null;
      }
    }

    if (ajustarMapeoManual || !perfilSeleccionado) {
      if (!colFecha.trim() || !colDescripcion.trim()) {
        setErrorMapeo('Las columnas Fecha y Descripción son obligatorias en el mapeo.');
        return null;
      }
      if (modoMonto === 'COLUMNA_UNICA' && !colMonto.trim()) {
        setErrorMapeo('Debe indicar la columna de Monto único.');
        return null;
      }
      if (modoMonto === 'ABONO_CARGO' && !colAbono.trim() && !colCargo.trim()) {
        setErrorMapeo('Debe indicar al menos la columna Abono o Cargo.');
        return null;
      }
    }

    setErrorMapeo(null);

    const payload: PrevisualizarImportacionInput = {
      cuentaFinancieraId: cuenta.id,
      periodo,
      nombreArchivo,
      contentType,
      contenidoBase64,
      saldoInicialDeclarado: saldoInicialDeclarado.trim() || null,
      saldoFinalDeclarado: saldoFinalDeclarado.trim() || null,
    };

    if (perfilSeleccionado) {
      if (perfilSeleccionado.id) {
        payload.perfilBancoId = perfilSeleccionado.id;
      }
      payload.perfilCodigo = perfilSeleccionado.codigo;
    }

    if (ajustarMapeoManual || !perfilSeleccionado) {
      payload.mapeoPersonalizado = {
        filaEncabezado: filaInt,
        delimitador: delimitador.trim() ? delimitador : null,
        formatoFecha: formatoFecha.trim() || 'DD/MM/YYYY',
        separadorDecimal,
        fecha: colFecha.trim(),
        descripcion: colDescripcion.trim(),
        referencia: colReferencia.trim() ? colReferencia.trim() : null,
        monto: modoMonto === 'COLUMNA_UNICA' ? colMonto.trim() : null,
        abono: modoMonto === 'ABONO_CARGO' && colAbono.trim() ? colAbono.trim() : null,
        cargo: modoMonto === 'ABONO_CARGO' && colCargo.trim() ? colCargo.trim() : null,
        saldo: colSaldo.trim() ? colSaldo.trim() : null,
        signoCargoNegativo,
      };
    }

    return payload;
  };

  const handleEjecutarValidacion = async () => {
    const payload = construirPayloadPrevisualizacion();
    if (!payload) return;

    setPaso(3);
    setUltimoPayload(payload);
    try {
      const resultado = await previsualizarMutation.mutateAsync(payload);
      setPrevisualizacion(resultado);
    } catch {
      setPrevisualizacion(null);
    }
  };

  const handleConfirmarImportacion = async () => {
    if (!ultimoPayload || !previsualizacion?.valido || !puedeImportar) return;
    const payloadConfirmar: ConfirmarImportacionInput = { ...ultimoPayload };
    try {
      await confirmarMutation.mutateAsync(payloadConfirmar);
      onCerrar();
    } catch {
      // Notificado vía toast
    }
  };

  const lineasFiltradas = useMemo(() => {
    const lineas = previsualizacion?.lineas ?? [];
    if (filtroPreview === 'NUEVAS') return lineas.filter((l) => !l.esDuplicada);
    if (filtroPreview === 'DUPLICADAS') return lineas.filter((l) => l.esDuplicada);
    return lineas;
  }, [previsualizacion?.lineas, filtroPreview]);

  const moneda = cuenta?.moneda ?? 'PEN';

  const columnasPreview: ColumnaTablaDensa<LineaPrevisualizadaV2>[] = [
    {
      key: 'numFila',
      header: '#Fila',
      width: '55px',
      align: 'center',
      render: (r) => <span className="font-mono text-[#6E6E73]">{r.numFila}</span>,
    },
    {
      key: 'fecha',
      header: 'Fecha',
      width: '88px',
      render: (r) => <span className="font-mono">{r.fecha}</span>,
    },
    {
      key: 'descripcion',
      header: 'Descripción',
      render: (r) => (
        <div className="min-w-0">
          <div className="truncate">{r.descripcion}</div>
          {(r.rucExtraido || r.docExtraido || r.contraparteExtraida) && (
            <div className="text-[10px] text-[#6E6E73] font-mono truncate">
              {r.rucExtraido ? `RUC ${r.rucExtraido} ` : ''}
              {r.docExtraido ? `Doc ${r.docExtraido} ` : ''}
              {r.contraparteExtraida ? `· ${r.contraparteExtraida}` : ''}
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'referencia',
      header: 'Referencia',
      width: '100px',
      render: (r) => <span className="font-mono text-[#1D1D1F]">{r.referencia || '—'}</span>,
    },
    {
      key: 'tipoClasificacion',
      header: 'Clasificación',
      width: '135px',
      render: (r) => (
        <span
          className={`inline-block px-1.5 py-0.5 text-[10px] font-semibold border rounded-md ${claseBadgeClasificacion(
            r.tipoClasificacion
          )}`}
        >
          {r.tipoClasificacion}
        </span>
      ),
    },
    {
      key: 'monto',
      header: `Monto (${moneda})`,
      width: '110px',
      align: 'right',
      numeric: true,
      render: (r) => (
        <span className="font-mono font-bold text-[#1D1D1F] tabular-nums">
          {formatearDecimal(r.monto, moneda)}
        </span>
      ),
    },
    {
      key: 'saldo',
      header: 'Saldo',
      width: '105px',
      align: 'right',
      numeric: true,
      render: (r) => (
        <span className="font-mono text-[#1D1D1F] tabular-nums">
          {r.saldo !== null ? formatearDecimal(r.saldo, moneda) : '—'}
        </span>
      ),
    },
    {
      key: 'esDuplicada',
      header: 'Lote',
      width: '92px',
      align: 'center',
      render: (r) =>
        r.esDuplicada ? (
          <span className="inline-block px-1.5 py-0.5 text-[10px] font-semibold bg-[#FFFFFF] text-[#B91C1C] border border-[#B91C1C] rounded-md">
            DUPLICADA
          </span>
        ) : (
          <span className="inline-block px-1.5 py-0.5 text-[10px] font-semibold bg-[#FFFFFF] text-[#1D1D1F] border border-black/[0.10] rounded-md">
            NUEVA
          </span>
        ),
    },
  ];

  const pasosTitulos: Array<{ id: PasoAsistente; titulo: string }> = [
    { id: 1, titulo: '1. Archivo' },
    { id: 2, titulo: '2. Perfil y Mapeo' },
    { id: 3, titulo: '3. Validación' },
    { id: 4, titulo: '4. Vista previa' },
    { id: 5, titulo: '5. Confirmar' },
  ];

  return (
    <VentanaModal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo="Asistente de Importación de Extracto Bancario V2"
      subtitulo={
        cuenta ? `${cuenta.banco} (${cuenta.moneda}) · N° ${cuenta.numero} · Periodo ${periodo}` : undefined
      }
      ancho="2xl"
      footer={
        <div className="w-full flex items-center justify-between gap-2">
          <div>
            {paso > 1 && (
              <button
                type="button"
                disabled={previsualizarMutation.isPending || confirmarMutation.isPending}
                onClick={() => setPaso((p) => (p > 1 ? ((p - 1) as PasoAsistente) : p))}
                className="h-7 px-3 bg-[#FFFFFF] hover:bg-black/[0.04] text-[#1D1D1F] border border-black/[0.10] text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 rounded-md"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Anterior</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCerrar}
              disabled={confirmarMutation.isPending}
              className="h-7 px-3 bg-[#FFFFFF] hover:bg-black/[0.04] text-[#1D1D1F] border border-black/[0.10] text-[11px] cursor-pointer disabled:opacity-50 rounded-md"
            >
              Cancelar
            </button>

            {paso === 1 && (
              <button
                type="button"
                disabled={!contenidoBase64 || Boolean(errorArchivo) || !cuenta}
                onClick={() => setPaso(2)}
                className="h-7 px-3 bg-[#1D1D1F] hover:bg-[#323236] disabled:bg-[#E5E7EB] disabled:text-[#9CA3AF] text-[#FFFFFF] border border-[#1D1D1F] disabled:border-[#CBD5E1] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed rounded-md"
              >
                <span>Siguiente: Perfil y Mapeo</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}

            {paso === 2 && (
              <button
                type="button"
                disabled={previsualizarMutation.isPending || !contenidoBase64}
                onClick={handleEjecutarValidacion}
                className="h-7 px-3 bg-[#1D1D1F] hover:bg-[#323236] disabled:bg-[#E5E7EB] disabled:text-[#9CA3AF] text-[#FFFFFF] border border-[#1D1D1F] disabled:border-[#CBD5E1] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed rounded-md"
              >
                <span>
                  {previsualizarMutation.isPending ? 'Validando...' : 'Validar y Previsualizar'}
                </span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}

            {paso === 3 && (
              <button
                type="button"
                disabled={!previsualizacion || previsualizarMutation.isPending}
                onClick={() => setPaso(4)}
                className="h-7 px-3 bg-[#1D1D1F] hover:bg-[#323236] disabled:bg-[#E5E7EB] disabled:text-[#9CA3AF] text-[#FFFFFF] border border-[#1D1D1F] disabled:border-[#CBD5E1] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed rounded-md"
              >
                <span>Siguiente: Vista previa</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}

            {paso === 4 && (
              <button
                type="button"
                disabled={!previsualizacion}
                onClick={() => setPaso(5)}
                className="h-7 px-3 bg-[#1D1D1F] hover:bg-[#323236] disabled:bg-[#E5E7EB] disabled:text-[#9CA3AF] text-[#FFFFFF] border border-[#1D1D1F] disabled:border-[#CBD5E1] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed rounded-md"
              >
                <span>Siguiente: Confirmar</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}

            {paso === 5 && (
              <button
                type="button"
                disabled={
                  !previsualizacion?.valido ||
                  !puedeImportar ||
                  confirmarMutation.isPending
                }
                onClick={handleConfirmarImportacion}
                className="h-7 px-3 bg-[#1D1D1F] hover:bg-[#323236] disabled:bg-[#E5E7EB] disabled:text-[#9CA3AF] text-[#FFFFFF] border border-[#1D1D1F] disabled:border-[#CBD5E1] text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed rounded-md"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>
                  {confirmarMutation.isPending ? 'Importando...' : 'Confirmar Importación'}
                </span>
              </button>
            )}
          </div>
        </div>
      }
    >
      <div className="space-y-3">
        {/* Stepper horizontal */}
        <div className="grid grid-cols-5 border border-black/[0.10] bg-[#FFFFFF] rounded-md">
          {pasosTitulos.map((item) => {
            const activo = paso === item.id;
            const completado = paso > item.id;
            return (
              <div
                key={item.id}
                className={`px-2 py-1.5 text-[11px] font-semibold text-center border-r last:border-r-0 border-black/[0.08] ${
                  activo
                    ? 'bg-[#1D1D1F] text-[#FFFFFF]'
                    : completado
                    ? 'bg-[#FFFFFF] text-[#1D1D1F] font-bold'
                    : 'bg-[#FFFFFF] text-[#6E6E73]'
                }`}
              >
                {item.titulo}
              </div>
            );
          })}
        </div>

        {/* PASO 1: ARCHIVO */}
        {paso === 1 && (
          <div className="space-y-3">
            <div className="p-3 bg-[#FFFFFF] border border-black/[0.10] flex flex-wrap items-center justify-between gap-2 rounded-md">
              <div>
                <div className="font-bold text-[11.5px] text-[#1D1D1F]">
                  Seleccione el extracto bancario (.xlsx, .csv, .txt o .pdf)
                </div>
                <div className="text-[11px] text-[#6E6E73]">
                  Tamaño máximo permitido: 5 MB. Las filas repetidas se detectan automáticamente sin duplicarse.
                </div>
              </div>
              <button
                type="button"
                disabled={descargandoPlantilla}
                onClick={handleDescargarPlantilla}
                className="h-7 px-2.5 bg-[#FFFFFF] hover:bg-black/[0.04] text-[#1D1D1F] border border-black/[0.10] text-[11px] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 rounded-md"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{descargandoPlantilla ? 'Descargando...' : 'Descargar plantilla CSV'}</span>
              </button>
            </div>

            <div className="p-4 border border-dashed border-black/[0.10] bg-[#FFFFFF] text-center space-y-2 rounded-md">
              <FileSpreadsheet className="w-8 h-8 text-[#1D1D1F] mx-auto" strokeWidth={1.5} />
              <div>
                <input
                  type="file"
                  accept=".xlsx,.csv,.txt,.pdf"
                  onChange={handleSeleccionarArchivo}
                  className="text-[11px] text-[#1D1D1F] file:mr-3 file:py-1.5 file:px-3 file:border file:border-[#1D1D1F] file:bg-[#1D1D1F] file:text-[#FFFFFF] file:text-[11px] file:font-semibold file:cursor-pointer file:rounded-md"
                />
              </div>
              {nombreArchivo && !errorArchivo && (
                <div className="inline-flex items-center gap-2 px-3 py-1 bg-[#FFFFFF] border border-black/[0.10] text-[#1D1D1F] text-[11px] font-mono rounded-md">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {nombreArchivo} ({(tamanoBytes / 1024).toFixed(1)} KB)
                  </span>
                </div>
              )}
            </div>

            {errorArchivo && (
              <div className="p-2.5 bg-[#FFFFFF] border border-[#B91C1C] text-[#B91C1C] text-[11px] flex items-center gap-2 rounded-md">
                <XCircle className="w-4 h-4 shrink-0" />
                <span>{errorArchivo}</span>
              </div>
            )}
          </div>
        )}

        {/* PASO 2: PERFIL Y MAPEO */}
        {paso === 2 && (
          <div className="space-y-3">
            {errorMapeo && (
              <div className="p-2 bg-[#FFFFFF] border border-[#B91C1C] text-[#B91C1C] text-[11px] rounded-md">
                {errorMapeo}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#1D1D1F] mb-1">
                  Perfil Bancario (Predefinido o Empresa)
                </label>
                <SelectorEmergente
                  value={perfilSeleccionadoKey}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === 'MANUAL_PLANTILLA') {
                      aplicarPerfilEnFormulario(null);
                    } else {
                      const p = perfiles.find((item) => obtenerClavePerfil(item) === val) ?? null;
                      aplicarPerfilEnFormulario(p);
                    }
                  }}
                  className="w-full h-7 px-2 bg-[#FFFFFF] border border-black/[0.10] text-[11px] text-[#1D1D1F] focus:outline-none rounded-md"
                >
                  <option value="MANUAL_PLANTILLA">
                    -- Mapeo manual / Plantilla CSV estándar --
                  </option>
                  {perfiles.map((p) => {
                    const key = obtenerClavePerfil(p);
                    return (
                      <option key={key} value={key}>
                        {p.predefinido || p.esSistema ? '[Predefinido]' : '[Empresa]'} {p.banco} ·{' '}
                        {p.nombre} ({p.formato})
                      </option>
                    );
                  })}
                </SelectorEmergente>
              </div>

              <div className="flex items-end">
                <label className="inline-flex items-center gap-2 h-7 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ajustarMapeoManual || !perfilSeleccionado}
                    disabled={!perfilSeleccionado}
                    onChange={(e) => setAjustarMapeoManual(e.target.checked)}
                    className="w-4 h-4 accent-[#111827]"
                  />
                  <span className="text-[11px] font-bold text-[#1D1D1F]">
                    Ajustar columnas y parámetros manualmente
                  </span>
                </label>
              </div>
            </div>

            <div className="p-2.5 bg-[#FFFFFF] border border-black/[0.10] space-y-2.5 rounded-md">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-[#1D1D1F] mb-1">
                    Fila Encabezado
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={filaEncabezado}
                    disabled={!ajustarMapeoManual && Boolean(perfilSeleccionado)}
                    onChange={(e) => setFilaEncabezado(e.target.value)}
                    className="w-full h-7 px-2 bg-[#FFFFFF] border border-black/[0.10] text-[11px] text-[#1D1D1F] font-mono focus:outline-none disabled:bg-[#F3F4F6] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#1D1D1F] mb-1">
                    Delimitador CSV/TXT
                  </label>
                  <input
                    type="text"
                    maxLength={5}
                    value={delimitador}
                    disabled={!ajustarMapeoManual && Boolean(perfilSeleccionado)}
                    onChange={(e) => setDelimitador(e.target.value)}
                    placeholder=", o ; o |"
                    className="w-full h-7 px-2 bg-[#FFFFFF] border border-black/[0.10] text-[11px] text-[#1D1D1F] font-mono focus:outline-none disabled:bg-[#F3F4F6] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#1D1D1F] mb-1">
                    Formato de Fecha
                  </label>
                  <SelectorEmergente
                    value={formatoFecha}
                    disabled={!ajustarMapeoManual && Boolean(perfilSeleccionado)}
                    onChange={(e) => setFormatoFecha(e.target.value)}
                    className="w-full h-7 px-2 bg-[#FFFFFF] border border-black/[0.10] text-[11px] text-[#1D1D1F] font-mono focus:outline-none disabled:bg-[#F3F4F6] rounded-md"
                  >
                    <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                    <option value="DD-MM-YYYY">DD-MM-YYYY</option>
                    <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                    <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                  </SelectorEmergente>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#1D1D1F] mb-1">
                    Separador Decimal
                  </label>
                  <SelectorEmergente
                    value={separadorDecimal}
                    disabled={!ajustarMapeoManual && Boolean(perfilSeleccionado)}
                    onChange={(e) => setSeparadorDecimal(e.target.value as '.' | ',')}
                    className="w-full h-7 px-2 bg-[#FFFFFF] border border-black/[0.10] text-[11px] text-[#1D1D1F] font-mono focus:outline-none disabled:bg-[#F3F4F6] rounded-md"
                  >
                    <option value=".">Punto (.)</option>
                    <option value=",">Coma (,)</option>
                  </SelectorEmergente>
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-[#1D1D1F] mb-1">
                    Columna Fecha *
                  </label>
                  <input
                    type="text"
                    value={colFecha}
                    disabled={!ajustarMapeoManual && Boolean(perfilSeleccionado)}
                    onChange={(e) => setColFecha(e.target.value)}
                    className="w-full h-7 px-2 bg-[#FFFFFF] border border-black/[0.10] text-[11px] text-[#1D1D1F] focus:outline-none disabled:bg-[#F3F4F6] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#1D1D1F] mb-1">
                    Columna Descripción *
                  </label>
                  <input
                    type="text"
                    value={colDescripcion}
                    disabled={!ajustarMapeoManual && Boolean(perfilSeleccionado)}
                    onChange={(e) => setColDescripcion(e.target.value)}
                    className="w-full h-7 px-2 bg-[#FFFFFF] border border-black/[0.10] text-[11px] text-[#1D1D1F] focus:outline-none disabled:bg-[#F3F4F6] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#1D1D1F] mb-1">
                    Columna Referencia
                  </label>
                  <input
                    type="text"
                    value={colReferencia}
                    disabled={!ajustarMapeoManual && Boolean(perfilSeleccionado)}
                    onChange={(e) => setColReferencia(e.target.value)}
                    className="w-full h-7 px-2 bg-[#FFFFFF] border border-black/[0.10] text-[11px] text-[#1D1D1F] focus:outline-none disabled:bg-[#F3F4F6] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#1D1D1F] mb-1">
                    Columna Saldo
                  </label>
                  <input
                    type="text"
                    value={colSaldo}
                    disabled={!ajustarMapeoManual && Boolean(perfilSeleccionado)}
                    onChange={(e) => setColSaldo(e.target.value)}
                    className="w-full h-7 px-2 bg-[#FFFFFF] border border-black/[0.10] text-[11px] text-[#1D1D1F] focus:outline-none disabled:bg-[#F3F4F6] rounded-md"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-end gap-3 pt-1 border-t border-black/[0.08]">
                <div>
                  <label className="block text-[11px] font-bold text-[#1D1D1F] mb-1">
                    Modo de Importe
                  </label>
                  <SelectorEmergente
                    value={modoMonto}
                    disabled={!ajustarMapeoManual && Boolean(perfilSeleccionado)}
                    onChange={(e) => setModoMonto(e.target.value as ModoMonto)}
                    className="h-7 px-2 bg-[#FFFFFF] border border-black/[0.10] text-[11px] text-[#1D1D1F] focus:outline-none disabled:bg-[#F3F4F6] rounded-md"
                  >
                    <option value="ABONO_CARGO">Columnas Abono y Cargo</option>
                    <option value="COLUMNA_UNICA">Columna única (Monto)</option>
                  </SelectorEmergente>
                </div>

                {modoMonto === 'COLUMNA_UNICA' ? (
                  <div className="w-44">
                    <label className="block text-[11px] font-bold text-[#1D1D1F] mb-1">
                      Columna Monto *
                    </label>
                    <input
                      type="text"
                      value={colMonto}
                      disabled={!ajustarMapeoManual && Boolean(perfilSeleccionado)}
                      onChange={(e) => setColMonto(e.target.value)}
                      className="w-full h-7 px-2 bg-[#FFFFFF] border border-black/[0.10] text-[11px] text-[#1D1D1F] focus:outline-none disabled:bg-[#F3F4F6] rounded-md"
                    />
                  </div>
                ) : (
                  <>
                    <div className="w-40">
                      <label className="block text-[11px] font-bold text-[#1D1D1F] mb-1">
                        Columna Abono
                      </label>
                      <input
                        type="text"
                        value={colAbono}
                        disabled={!ajustarMapeoManual && Boolean(perfilSeleccionado)}
                        onChange={(e) => setColAbono(e.target.value)}
                        className="w-full h-7 px-2 bg-[#FFFFFF] border border-black/[0.10] text-[11px] text-[#1D1D1F] focus:outline-none disabled:bg-[#F3F4F6] rounded-md"
                      />
                    </div>
                    <div className="w-40">
                      <label className="block text-[11px] font-bold text-[#1D1D1F] mb-1">
                        Columna Cargo
                      </label>
                      <input
                        type="text"
                        value={colCargo}
                        disabled={!ajustarMapeoManual && Boolean(perfilSeleccionado)}
                        onChange={(e) => setColCargo(e.target.value)}
                        className="w-full h-7 px-2 bg-[#FFFFFF] border border-black/[0.10] text-[11px] text-[#1D1D1F] focus:outline-none disabled:bg-[#F3F4F6] rounded-md"
                      />
                    </div>
                  </>
                )}

                <label className="inline-flex items-center gap-1.5 h-7 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={signoCargoNegativo}
                    disabled={!ajustarMapeoManual && Boolean(perfilSeleccionado)}
                    onChange={(e) => setSignoCargoNegativo(e.target.checked)}
                    className="w-3.5 h-3.5 accent-[#111827]"
                  />
                  <span className="text-[11px] text-[#1D1D1F]">Cargos con signo negativo</span>
                </label>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#1D1D1F] mb-1">
                  Saldo Inicial Declarado (Opcional, para cuadre)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={saldoInicialDeclarado}
                  onChange={(e) => setSaldoInicialDeclarado(e.target.value)}
                  placeholder="Ej. 15000.00"
                  className="w-full h-7 px-2 bg-[#FFFFFF] border border-black/[0.10] text-[11px] text-[#1D1D1F] font-mono text-right tabular-nums focus:outline-none rounded-md"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#1D1D1F] mb-1">
                  Saldo Final Declarado (Opcional, para cuadre)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={saldoFinalDeclarado}
                  onChange={(e) => setSaldoFinalDeclarado(e.target.value)}
                  placeholder="Ej. 18450.25"
                  className="w-full h-7 px-2 bg-[#FFFFFF] border border-black/[0.10] text-[11px] text-[#1D1D1F] font-mono text-right tabular-nums focus:outline-none rounded-md"
                />
              </div>
            </div>
          </div>
        )}

        {/* PASO 3: VALIDACIÓN */}
        {paso === 3 && (
          <div className="space-y-3">
            {previsualizarMutation.isPending ? (
              <div className="p-6 text-center text-[11px] text-[#6E6E73] border border-black/[0.10] bg-[#FFFFFF] rounded-md">
                Validando estructura, fechas, montos y clasificación del extracto...
              </div>
            ) : previsualizarMutation.error ? (
              <div className="p-3 bg-[#FFFFFF] border border-[#B91C1C] text-[#B91C1C] text-[11px] flex items-start gap-2 rounded-md">
                <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <strong>Error en validación:</strong>{' '}
                  {extraerMensajeErrorConciliacion(
                    previsualizarMutation.error,
                    'Error al previsualizar el archivo.'
                  )}
                </div>
              </div>
            ) : previsualizacion ? (
              <>
                <div className="p-2.5 bg-[#FFFFFF] border border-black/[0.10] flex flex-wrap items-center justify-between gap-2 rounded-md">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 text-[10px] font-semibold border bg-[#FFFFFF] rounded-md ${
                        previsualizacion.valido
                          ? 'text-[#1D1D1F] border-black/[0.10]'
                          : 'text-[#B91C1C] border-[#B91C1C]'
                      }`}
                    >
                      {previsualizacion.valido ? 'VALIDACIÓN EXITOSA' : 'CON ERRORES DE VALIDACIÓN'}
                    </span>
                    <span className="font-mono text-[11px] text-[#1D1D1F]">
                      {previsualizacion.nombreArchivo} ({previsualizacion.formatoArchivo}) · Perfil:{' '}
                      {previsualizacion.perfilAplicadoCodigo || 'Manual'}
                    </span>
                  </div>
                  <div className="font-mono text-[11px] text-[#6E6E73]">
                    Rango: {previsualizacion.fechaDesde ?? '—'} a {previsualizacion.fechaHasta ?? '—'}
                  </div>
                </div>

                {/* Cuadre de saldos */}
                <div className="grid grid-cols-2 md:grid-cols-5 gap-2 text-[11px]">
                  <div className="p-2 bg-[#FFFFFF] border border-black/[0.10] rounded-md">
                    <div className="text-[10.5px] text-[#6E6E73]">Saldo Inicial</div>
                    <div className="font-mono font-bold text-[#1D1D1F] tabular-nums">
                      {formatearDecimal(previsualizacion.saldoInicial, moneda)}
                    </div>
                  </div>
                  <div className="p-2 bg-[#FFFFFF] border border-black/[0.10] rounded-md">
                    <div className="text-[10.5px] text-[#6E6E73]">(+) Total Abonos</div>
                    <div className="font-mono font-bold text-[#1D1D1F] tabular-nums">
                      {formatearDecimal(previsualizacion.totalAbonos, moneda)}
                    </div>
                  </div>
                  <div className="p-2 bg-[#FFFFFF] border border-black/[0.10] rounded-md">
                    <div className="text-[10.5px] text-[#6E6E73]">(−) Total Cargos</div>
                    <div className="font-mono font-bold text-[#1D1D1F] tabular-nums">
                      {formatearDecimal(previsualizacion.totalCargos, moneda)}
                    </div>
                  </div>
                  <div className="p-2 bg-[#FFFFFF] border border-black/[0.10] rounded-md">
                    <div className="text-[10.5px] text-[#6E6E73]">Saldo Final Calculado</div>
                    <div className="font-mono font-bold text-[#1D1D1F] tabular-nums">
                      {formatearDecimal(previsualizacion.saldoFinalCalculado, moneda)}
                    </div>
                  </div>
                  <div
                    className={`p-2 bg-[#FFFFFF] border rounded-md ${
                      previsualizacion.cuadreSaldosValido
                        ? 'border-black/[0.10]'
                        : 'border-[#B91C1C]'
                    }`}
                  >
                    <div className="text-[10.5px] text-[#6E6E73]">Saldo Final / Cuadre</div>
                    <div
                      className={`font-mono font-bold tabular-nums ${
                        previsualizacion.cuadreSaldosValido ? 'text-[#1D1D1F]' : 'text-[#B91C1C]'
                      }`}
                    >
                      {formatearDecimal(previsualizacion.saldoFinal, moneda)}
                    </div>
                    <div
                      className={`text-[10px] font-semibold ${
                        previsualizacion.cuadreSaldosValido ? 'text-[#1D1D1F]' : 'text-[#B91C1C]'
                      }`}
                    >
                      {previsualizacion.cuadreSaldosValido ? 'Cuadre exacto' : 'Descuadre'}
                    </div>
                  </div>
                </div>

                {/* Advertencias */}
                {previsualizacion.advertencias.length > 0 && (
                  <div className="space-y-1">
                    {previsualizacion.advertencias.map((adv, idx) => (
                      <div
                        key={`${adv.codigo}-${idx}`}
                        className="p-2 bg-[#FFFFFF] border border-black/[0.10] text-[#1D1D1F] text-[11px] flex items-start gap-2 rounded-md"
                      >
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#1D1D1F]" />
                        <div>
                          <strong>{adv.codigo}:</strong> {adv.mensaje}
                          {adv.saldoAnteriorEsperado && adv.saldoInicialArchivo && (
                            <span className="ml-1 font-mono tabular-nums">
                              (Esperado: {formatearDecimal(adv.saldoAnteriorEsperado, moneda)} vs
                              Archivo: {formatearDecimal(adv.saldoInicialArchivo, moneda)})
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Errores por fila */}
                {previsualizacion.errores.length > 0 && (
                  <div className="border border-[#B91C1C] bg-[#FFFFFF] rounded-md">
                    <div className="px-2.5 py-1.5 bg-[#FFFFFF] border-b border-[#B91C1C] text-[#B91C1C] font-bold text-[11px]">
                      Errores detectados ({previsualizacion.errores.length})
                    </div>
                    <div className="max-h-48 overflow-y-auto">
                      <table className="tabla-densa">
                        <thead>
                          <tr className="bg-[#FFFFFF] border-b border-black/[0.08]">
                            <th style={{ width: '70px' }} className="text-[10.5px] font-bold text-[#1D1D1F] bg-[#FFFFFF]">Fila</th>
                            <th style={{ width: '160px' }} className="text-[10.5px] font-bold text-[#1D1D1F] bg-[#FFFFFF]">Código</th>
                            <th style={{ width: '110px' }} className="text-[10.5px] font-bold text-[#1D1D1F] bg-[#FFFFFF]">Campo</th>
                            <th className="text-[10.5px] font-bold text-[#1D1D1F] bg-[#FFFFFF]">Mensaje</th>
                          </tr>
                        </thead>
                        <tbody>
                          {previsualizacion.errores.map((err, i) => (
                            <tr key={`${err.codigo}-${i}`} className="bg-[#FFFFFF] hover:bg-[#F8FAFC] border-b border-[#E5E7EB]">
                              <td className="font-mono text-center text-[11px] text-[#1D1D1F]">
                                {err.numFila ?? 'Archivo'}
                              </td>
                              <td className="font-mono text-[#B91C1C] font-bold text-[11px]">{err.codigo}</td>
                              <td className="font-mono text-[11px] text-[#1D1D1F]">{err.campo || '—'}</td>
                              <td className="text-[11px] text-[#1D1D1F]">
                                {err.mensaje}
                                {err.valor ? ` [valor: "${err.valor}"]` : ''}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </>
            ) : null}
          </div>
        )}

        {/* PASO 4: VISTA PREVIA */}
        {paso === 4 && previsualizacion && (
          <div className="space-y-2.5">
            <div className="p-2 bg-[#FFFFFF] border border-black/[0.10] flex flex-wrap items-center justify-between gap-2 text-[11px] rounded-md">
              <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] tabular-nums">
                <span className="text-[#1D1D1F]">
                  Total filas archivo: <strong>{previsualizacion.totalFilasArchivo}</strong>
                </span>
                <span className="text-[#1D1D1F]">
                  Nuevas: <strong>{previsualizacion.filasNuevas}</strong>
                </span>
                <span className="text-[#6E6E73]">
                  Duplicadas (omitidas): <strong>{previsualizacion.filasDuplicadas}</strong>
                </span>
              </div>

              <div className="flex items-center gap-1">
                {(['TODAS', 'NUEVAS', 'DUPLICADAS'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFiltroPreview(f)}
                    className={`h-8 px-2.5 text-[11px] border border-black/[0.10] cursor-pointer rounded-md ${
                      filtroPreview === f
                        ? 'bg-[#1D1D1F] text-[#FFFFFF] font-semibold'
                        : 'bg-[#FFFFFF] text-[#1D1D1F] hover:bg-black/[0.04]'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            <div className="max-h-[340px] overflow-y-auto">
              <TablaDensa
                columnas={columnasPreview}
                datos={lineasFiltradas}
                rowKey={(r) => `${r.numFila}-${r.hashLinea}`}
                mensajeVacio="No hay líneas para el filtro seleccionado."
              />
            </div>
          </div>
        )}

        {/* PASO 5: CONFIRMAR */}
        {paso === 5 && previsualizacion && (
          <div className="space-y-3">
            {!previsualizacion.valido && (
              <div className="p-2.5 bg-[#FFFFFF] border border-[#B91C1C] text-[#B91C1C] text-[11px] font-bold rounded-md">
                No es posible confirmar la importación porque existen errores de validación en el Paso 3.
              </div>
            )}

            <div className="p-3 bg-[#FFFFFF] border border-black/[0.10] space-y-2 text-[11px] rounded-md">
              <div className="font-bold text-[#1D1D1F] text-[12px]">
                Resumen final de importación
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px] text-[#1D1D1F]">
                <div>
                  <strong>Cuenta:</strong> {cuenta?.banco} · {cuenta?.numero} ({moneda})
                </div>
                <div>
                  <strong>Periodo:</strong> <span className="font-mono">{previsualizacion.periodo}</span>
                </div>
                <div>
                  <strong>Archivo:</strong> {previsualizacion.nombreArchivo} ({previsualizacion.formatoArchivo})
                </div>
                <div>
                  <strong>Rango fechas:</strong>{' '}
                  <span className="font-mono">
                    {previsualizacion.fechaDesde ?? '—'} a {previsualizacion.fechaHasta ?? '—'}
                  </span>
                </div>
                <div>
                  <strong>Total filas archivo:</strong>{' '}
                  <span className="font-mono font-bold tabular-nums">{previsualizacion.totalFilasArchivo}</span>
                </div>
                <div>
                  <strong>Resultado idempotente:</strong>{' '}
                  <span className="font-mono font-bold text-[#1D1D1F] tabular-nums">
                    {previsualizacion.filasNuevas} nuevas
                  </span>{' '}
                  /{' '}
                  <span className="font-mono font-bold text-[#6E6E73] tabular-nums">
                    {previsualizacion.filasDuplicadas} duplicadas omitidas
                  </span>
                </div>
                <div>
                  <strong>Saldo Inicial:</strong>{' '}
                  <span className="font-mono tabular-nums">
                    {formatearDecimal(previsualizacion.saldoInicial, moneda)}
                  </span>
                </div>
                <div>
                  <strong>Saldo Final:</strong>{' '}
                  <span className="font-mono font-bold tabular-nums">
                    {formatearDecimal(previsualizacion.saldoFinal, moneda)}
                  </span>
                </div>
              </div>
            </div>

            {previsualizacion.filasNuevas === 0 && previsualizacion.valido && (
              <div className="p-2.5 bg-[#FFFFFF] border border-black/[0.10] text-[#1D1D1F] text-[11px] rounded-md">
                Todas las líneas del archivo ya existen en esta cuenta ({previsualizacion.filasDuplicadas}{' '}
                duplicadas). Si confirma, el sistema registrará el intento sin duplicar partidas.
              </div>
            )}
          </div>
        )}
      </div>
    </VentanaModal>
  );
};
