import React, { useState } from 'react';
import { 
  KeyRound, 
  Lock, 
  CheckCircle2, 
  AlertTriangle, 
  UploadCloud, 
  FileCode, 
  FileText, 
  Download, 
  RefreshCw, 
  AlertCircle,
  ShieldCheck,
  Building,
  Info
} from 'lucide-react';
import { EmpresaCliente } from '../../types';
import { sireApi } from '../../api/sireApi';
import { 
  useSunatConexionEstado, 
  useValidarConexionSunat,
  useComprobantesXmlList,
  useImportarComprobantesXml
} from '../../hooks/useSire';
import {
  usePleLibrosCatalogo,
  useExportarPle,
  PleLibroConfig
} from '../../hooks/usePle';
import { useToast } from '../../context/ToastContext';

interface SunatSyncViewProps {
  empresa: EmpresaCliente;
  onUpdateEmpresa?: (updated: Partial<EmpresaCliente>) => void;
  compras?: any[];
  ventas?: any[];
  onAddComprobantes?: (nuevos: any[], tipo: 'COMPRAS' | 'VENTAS') => void;
}

export const SunatSyncView: React.FC<SunatSyncViewProps> = ({ empresa }) => {
  const { success, error, warning, info } = useToast();
  const [activeTab, setActiveTab] = useState<'conexion' | 'xml' | 'ple'>('conexion');

  const [guardandoConexion, setGuardandoConexion] = useState(false);
  const [modoSimulado, setModoSimulado] = useState(true);

  // XML uploader state
  const [uploadFeedback, setUploadFeedback] = useState<string | null>(null);

  // PLE state
  const [periodoPle, setPeriodoPle] = useState('2026-09');
  const [pleModal, setPleModal] = useState<{ open: boolean; exportacion: any | null }>({ open: false, exportacion: null });

  // Queries & Mutations
  const { data: estadoConexion, isLoading: loadingEstado, refetch: refetchEstado } = useSunatConexionEstado(empresa.id);
  const validarMutation = useValidarConexionSunat(empresa.id);
  const { data: xmlList = [], refetch: refetchXml } = useComprobantesXmlList(empresa.id);
  const importarXmlMutation = useImportarComprobantesXml(empresa.id);
  const { data: pleLibros = [] } = usePleLibrosCatalogo(empresa.id);
  const exportarPleMutation = useExportarPle(empresa.id);

  const handleGuardarCredenciales = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (guardandoConexion) return;
    const formulario = e.currentTarget;
    const datos = new FormData(formulario);
    if (!datos.get('identificadorSol') || !datos.get('claveSol')) {
      warning('Debe ingresar Usuario SOL y Clave SOL para configurar el acceso.', 'Credenciales Incompletas');
      return;
    }
    formulario.reset();
    setGuardandoConexion(true);
    try {
      await sireApi.guardarConexion(empresa.id, {
        ruc: empresa.ruc,
        usuarioSol: String(datos.get('identificadorSol')),
        claveSol: String(datos.get('claveSol')),
        clientId: String(datos.get('identificadorApi') || '') || undefined,
        clientSecret: String(datos.get('secretoApi') || '') || undefined,
        modoSimulado
      });
      await refetchEstado();
      success('Credenciales cifradas con AES-256-GCM y guardadas exitosamente.', 'Seguridad SUNAT');
    } catch {
      error('No se pudieron guardar las credenciales.', 'Conexión SUNAT');
    } finally {
      setGuardandoConexion(false);
    }
  };

  const handleValidarConexion = async () => {
    try {
      const res: any = await validarMutation.mutateAsync();
      await refetchEstado();
      success(`Resultado de validación: ${res.mensaje}`, 'Conexión SUNAT');
    } catch (err: any) {
      error('Fallo en validación SUNAT: ' + (err.message || 'Error'), 'Error de Conexión');
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const payloadArchivos: Array<{ nombre: string; contenidoBase64: string }> = [];

    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      const buffer = await f.arrayBuffer();
      const base64 = btoa(
        new Uint8Array(buffer).reduce((data, byte) => data + String.fromCharCode(byte), '')
      );
      payloadArchivos.push({ nombre: f.name, contenidoBase64: base64 });
    }

    try {
      const res: any = await importarXmlMutation.mutateAsync(payloadArchivos);
      setUploadFeedback(`Importación completada: ${res.exitosos} exitoso(s), ${res.fallidos} fallido(s).`);
      await refetchXml();
      success(`Importación de XML completada: ${res.exitosos} comprobante(s) procesados.`, 'Carga UBL');
    } catch (err: any) {
      error('Error en importación XML: ' + (err.message || 'Error'), 'Fallo XML');
    }
  };

  const handleExportarPle = async (codigoLibro: string) => {
    try {
      const res: any = await exportarPleMutation.mutateAsync({
        periodo: periodoPle,
        codigoLibro,
        ruc: empresa.ruc
      });
      success('Trabajo de generación de libro PLE 5.2 encolado exitosamente.', 'PLE 5.2 Encolado');
    } catch (err: any) {
      error('Error exportando libro PLE: ' + (err.message || 'Error'), 'Error');
    }
  };

  return (
    <div className="space-y-6 bg-[#FFFFFF] text-[#1D1D1F]">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-black/[0.08] pb-4">
        <div>
          <h2 className="text-xl font-bold text-[#1D1D1F] flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-[#1D1D1F]" />
            Integración SUNAT, XML UBL y Libros Electrónicos (PLE)
          </h2>
          <p className="text-[11px] text-[#6E6E73] mt-0.5">
            Gestión criptográfica de credenciales SOL (AES-256-GCM), validador seguro anti-XXE y generación oficial PLE 5.2.
          </p>
        </div>

        {/* State Banner */}
        <div className="flex items-center gap-2">
          {estadoConexion?.modoSimulado ? (
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#FFFFFF] border border-black/[0.10] text-[#1D1D1F] text-[10px] font-semibold">
              <span className="w-2 h-2 bg-[#1D1D1F]"></span>
              <span>MODO SIMULADO (Sandbox SUNAT)</span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#FFFFFF] border border-black/[0.10] text-[#1D1D1F] text-[10px] font-semibold">
              <span className="w-2 h-2 bg-[#1D1D1F]"></span>
              <span>CONEXIÓN REAL PRODUCCIÓN</span>
            </div>
          )}
        </div>
      </div>

      {/* Navigation Subtabs */}
      <div className="flex items-center gap-2 border-b border-black/[0.08] pb-2">
        <button
          onClick={() => setActiveTab('conexion')}
          className={`px-3.5 py-1.5 text-[11px] font-semibold border rounded-md transition cursor-pointer ${
            activeTab === 'conexion'
              ? 'bg-[#1D1D1F] hover:bg-[#323236] text-[#FFFFFF] border-[#1D1D1F]'
              : 'bg-[#FFFFFF] text-[#1D1D1F] border-black/[0.10] hover:bg-black/[0.04]'
          }`}
        >
          Credenciales & Conexión SUNAT
        </button>
        <button
          onClick={() => setActiveTab('xml')}
          className={`px-3.5 py-1.5 text-[11px] font-semibold border rounded-md transition cursor-pointer ${
            activeTab === 'xml'
              ? 'bg-[#1D1D1F] hover:bg-[#323236] text-[#FFFFFF] border-[#1D1D1F]'
              : 'bg-[#FFFFFF] text-[#1D1D1F] border-black/[0.10] hover:bg-black/[0.04]'
          }`}
        >
          Importador Seguro XML / CDR
        </button>
        <button
          onClick={() => setActiveTab('ple')}
          className={`px-3.5 py-1.5 text-[11px] font-semibold border rounded-md transition cursor-pointer ${
            activeTab === 'ple'
              ? 'bg-[#1D1D1F] hover:bg-[#323236] text-[#FFFFFF] border-[#1D1D1F]'
              : 'bg-[#FFFFFF] text-[#1D1D1F] border-black/[0.10] hover:bg-black/[0.04]'
          }`}
        >
          Libros Electrónicos PLE 5.2
        </button>
      </div>

      {/* TAB 1: CREDENCIALES & CONEXIÓN */}
      {activeTab === 'conexion' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 space-y-4">
            <form key={empresa.id} autoComplete="off" onSubmit={handleGuardarCredenciales} className="bg-[#FFFFFF] border border-black/[0.10] rounded-md p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-black/[0.08] pb-3">
                <h3 className="text-sm font-bold text-[#1D1D1F] flex items-center gap-2">
                  <Lock className="w-4 h-4 text-[#1D1D1F]" />
                  Credenciales Clave SOL & API SIRE (Cifrado AES-256-GCM)
                </h3>
                <span className="text-[10px] bg-[#FFFFFF] text-[#1D1D1F] px-2 py-0.5 rounded-md font-semibold border border-black/[0.10]">
                  Solo Escritura
                </span>
              </div>

              <div className="space-y-3 text-[11px]">
                <div>
                  <label className="block text-[#6E6E73] font-semibold mb-1">RUC:</label>
                  <input
                    type="text"
                    disabled
                    value={empresa.ruc}
                    className="w-full bg-[#FFFFFF] border border-black/[0.10] rounded-md px-3 py-2 text-[#6E6E73] font-mono"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[#1D1D1F] font-semibold mb-1">Usuario SOL:</label>
                    <input
                      type="password"
                      name="identificadorSol"
                      autoComplete="new-password"
                      required
                      className="w-full bg-[#FFFFFF] border border-black/[0.10] rounded-md px-3 py-2 text-[#1D1D1F] font-mono focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[#1D1D1F] font-semibold mb-1">Clave SOL:</label>
                    <input
                      type="password"
                      name="claveSol"
                      autoComplete="new-password"
                      required
                      className="w-full bg-[#FFFFFF] border border-black/[0.10] rounded-md px-3 py-2 text-[#1D1D1F] font-mono focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[#1D1D1F] font-semibold mb-1">Client ID (Opcional):</label>
                    <input
                      type="password"
                      name="identificadorApi"
                      autoComplete="new-password"
                      className="w-full bg-[#FFFFFF] border border-black/[0.10] rounded-md px-3 py-2 text-[#1D1D1F] font-mono text-[11px] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[#1D1D1F] font-semibold mb-1">Client Secret (Opcional):</label>
                    <input
                      type="password"
                      name="secretoApi"
                      autoComplete="new-password"
                      className="w-full bg-[#FFFFFF] border border-black/[0.10] rounded-md px-3 py-2 text-[#1D1D1F] font-mono text-[11px] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="p-3 bg-[#FFFFFF] border border-black/[0.10] rounded-md space-y-2">
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      id="simuladoCheck"
                      checked={modoSimulado}
                      onChange={(e) => setModoSimulado(e.target.checked)}
                      className="rounded-md border-black/[0.10]"
                    />
                    <label htmlFor="simuladoCheck" className="text-[11px] font-bold text-[#1D1D1F] cursor-pointer">
                      Operar en MODO SIMULADO (Sandbox de prueba)
                    </label>
                  </div>
                  <p className="text-[11px] text-[#6E6E73] leading-relaxed">
                    Siguiendo la regla de control estricto, el sistema opera con el simulador determinista oficial hasta que autorices conexiones en vivo.
                  </p>
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    type="submit"
                    disabled={guardandoConexion}
                    className="flex-1 py-2 rounded-md bg-[#1D1D1F] hover:bg-[#323236] disabled:opacity-50 text-[#FFFFFF] border border-[#1D1D1F] font-semibold text-[11px] transition cursor-pointer"
                  >
                    {guardandoConexion ? 'Guardando...' : 'Guardar Credenciales Cifradas'}
                  </button>
                  <button
                    type="button"
                    onClick={handleValidarConexion}
                    disabled={validarMutation.isPending}
                    className="px-4 py-2 rounded-md bg-[#FFFFFF] hover:bg-black/[0.04] disabled:opacity-50 text-[#1D1D1F] border border-black/[0.10] font-semibold text-[11px] flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${validarMutation.isPending ? 'animate-spin' : ''}`} />
                    Validar Conexión
                  </button>
                </div>
              </div>
            </form>
          </div>

          <div className="lg:col-span-6 space-y-4">
            <div className="bg-[#FFFFFF] border border-black/[0.10] rounded-md p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#1D1D1F] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#1D1D1F]" />
                Estado Real de la Conexión
              </h3>

              <div className="p-4 bg-[#FFFFFF] border border-black/[0.10] rounded-md space-y-2 text-[11px]">
                <div className="flex justify-between">
                  <span className="text-[#6E6E73]">Configurado:</span>
                  <span className="font-bold text-[#1D1D1F]">{estadoConexion?.configurado ? 'SÍ' : 'NO'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6E6E73]">Estado de Validación:</span>
                  <span className={`font-bold ${
                    estadoConexion?.estado === 'ERROR' ? 'text-[#B91C1C]' : 'text-[#1D1D1F]'
                  }`}>
                    {estadoConexion?.estado || 'SIN CONFIGURAR'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6E6E73]">Último Chequeo:</span>
                  <span className="font-mono text-[#1D1D1F]">{estadoConexion?.ultimoChequeo ? new Date(estadoConexion.ultimoChequeo).toLocaleString() : 'Pendiente'}</span>
                </div>
                {estadoConexion?.ultimoError && (
                  <div className="p-2 bg-[#FFFFFF] border border-[#B91C1C] rounded-md text-[#B91C1C] text-[11px]">
                    {estadoConexion.ultimoError}
                  </div>
                )}
              </div>

              <div className="p-3 bg-[#FFFFFF] border border-black/[0.10] rounded-md text-[#1D1D1F] text-[11px] space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <Info className="w-4 h-4 text-[#1D1D1F]" />
                  Política de Seguridad Estricta
                </div>
                <p className="text-[11px] text-[#6E6E73]">
                  Las credenciales nunca viajan en claro al navegador en las respuestas GET. Toda comunicación externa se realiza exclusivamente desde el backend en segundo plano con límites de tasa.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: IMPORTADOR XML / CDR */}
      {activeTab === 'xml' && (
        <div className="space-y-4">
          <div className="bg-[#FFFFFF] border border-black/[0.10] rounded-md p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#1D1D1F] flex items-center gap-2">
              <UploadCloud className="w-4 h-4 text-[#1D1D1F]" />
              Importación Individual y Masiva de Comprobantes XML UBL 2.1 & CDR
            </h3>
            <p className="text-[11px] text-[#6E6E73]">
              Procesador protegido contra ataques XXE (entidades externas deshabilitadas), archivos sobredimensionados y bombas ZIP.
            </p>

            <label className="flex flex-col items-center justify-center p-6 border border-dashed border-black/[0.10] hover:bg-black/[0.04] rounded-md bg-[#FFFFFF] cursor-pointer transition">
              <FileCode className="w-8 h-8 text-[#1D1D1F] mb-2" />
              <span className="text-[11px] font-bold text-[#1D1D1F]">Seleccionar archivos XML o comprimidos ZIP</span>
              <span className="text-[10px] text-[#6E6E73] mt-1">Límites: Máx 5 MB por XML, 20 MB por ZIP, hasta 50 archivos por lote</span>
              <input
                type="file"
                multiple
                accept=".xml,.zip"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>

            {uploadFeedback && (
              <div className="p-3 rounded-md bg-[#FFFFFF] border border-black/[0.10] text-[#1D1D1F] text-[11px] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#1D1D1F] shrink-0" />
                {uploadFeedback}
              </div>
            )}
          </div>

          {/* List of XMLs */}
          <div className="bg-[#FFFFFF] border border-black/[0.10] rounded-md overflow-hidden">
            <div className="p-3 bg-[#FFFFFF] border-b border-black/[0.08] font-bold text-[11px] text-[#1D1D1F]">
              Comprobantes XML & CDRs Procesados ({xmlList.length})
            </div>
            <table className="w-full text-left border-collapse bg-[#FFFFFF]">
              <thead className="bg-[#FFFFFF] text-[#1D1D1F] uppercase text-[10.5px] font-bold border-b border-black/[0.08]">
                <tr>
                  <th className="py-2.5 px-3">Archivo</th>
                  <th className="py-2.5 px-3">Comprobante</th>
                  <th className="py-2.5 px-3">Emisión</th>
                  <th className="py-2.5 px-3">Emisor / RUC</th>
                  <th className="py-2.5 px-3 text-right">Total</th>
                  <th className="py-2.5 px-3 text-center">Estado CDR</th>
                  <th className="py-2.5 px-3 text-center">Procesamiento</th>
                </tr>
              </thead>
              <tbody className="text-[11px] text-[#1D1D1F]">
                {xmlList.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-[#6E6E73]">
                      No se han importado archivos XML en este período.
                    </td>
                  </tr>
                ) : (
                  xmlList.map((x: any) => (
                    <tr key={x.id} className="border-b border-[#E5E7EB] hover:bg-[#F8FAFC] transition">
                      <td className="py-2 px-3 font-mono font-medium text-[#1D1D1F] truncate max-w-[180px]">{x.nombreArchivo}</td>
                      <td className="py-2 px-3 font-mono font-bold text-[#1D1D1F]">{x.serie}-{x.numero}</td>
                      <td className="py-2 px-3 text-[#6E6E73] font-mono">{x.fechaEmision}</td>
                      <td className="py-2 px-3">
                        <div className="font-medium text-[#1D1D1F] truncate max-w-[200px]">{x.razonSocialEmisor}</div>
                        <span className="text-[10px] text-[#6E6E73] font-mono">{x.rucEmisor}</span>
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-[#1D1D1F]">S/ {Number(x.total).toFixed(2)}</td>
                      <td className="py-2 px-3 text-center">
                        <span className={`text-[10px] font-semibold bg-[#FFFFFF] border px-2 py-0.5 rounded-md ${
                          x.cdrEstado === 'RECHAZADO' || x.cdrEstado === 'ERROR'
                            ? 'text-[#B91C1C] border-[#B91C1C]'
                            : 'text-[#1D1D1F] border-black/[0.10]'
                        }`}>
                          {x.cdrEstado || 'ACEPTADO'}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-center">
                        <span className="text-[10px] font-semibold text-[#1D1D1F] bg-[#FFFFFF] border border-black/[0.10] px-2 py-0.5 rounded-md">
                          {x.estadoProcesamiento}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: LIBROS ELECTRÓNICOS PLE 5.2 */}
      {activeTab === 'ple' && (
        <div className="space-y-4">
          <div className="bg-[#FFFFFF] border border-black/[0.10] rounded-md p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#1D1D1F] flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#1D1D1F]" />
                  Generador de Libros Electrónicos PLE 5.2 (SUNAT)
                </h3>
                <p className="text-[11px] text-[#6E6E73] mt-0.5">
                  Generación oficial a partir de asientos y registros contabilizados con validación de semáforo previo.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[11px] text-[#6E6E73] font-semibold">Período:</span>
                <input
                  type="month"
                  value={periodoPle}
                  onChange={(e) => setPeriodoPle(e.target.value)}
                  className="px-3 py-1.5 text-[11px] font-semibold border border-black/[0.10] rounded-md bg-[#FFFFFF] text-[#1D1D1F]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
              {pleLibros.map((libro: PleLibroConfig) => (
                <div key={libro.codigoLibro} className="p-4 rounded-md border border-black/[0.10] bg-[#FFFFFF] space-y-3 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-mono text-[11px] font-bold text-[#1D1D1F]">{libro.codigoLibro}</span>
                      {libro.validadoOficial ? (
                        <span className="text-[10px] font-semibold text-[#1D1D1F] bg-[#FFFFFF] border border-black/[0.10] px-2 py-0.5 rounded-md">
                          Validado Oficial
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold text-[#6E6E73] bg-[#FFFFFF] border border-black/[0.10] px-2 py-0.5 rounded-md" title="Requiere confirmación oficial">
                          Vista Previa No Oficial
                        </span>
                      )}
                    </div>
                    <h4 className="text-xs font-bold text-[#1D1D1F]">{libro.nombreLibro}</h4>
                    <p className="text-[11px] text-[#6E6E73] mt-1 leading-relaxed">
                      {libro.especificacionNormativa}
                    </p>
                  </div>

                  <button
                    onClick={() => handleExportarPle(libro.codigoLibro)}
                    disabled={exportarPleMutation.isPending}
                    className="w-full py-2 rounded-md bg-[#1D1D1F] hover:bg-[#323236] text-[#FFFFFF] border border-[#1D1D1F] font-semibold text-[11px] flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {libro.validadoOficial ? 'Generar PLE Oficial' : 'Generar Vista Previa'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
