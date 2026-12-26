import { SelectorEmergente } from '../ui/SelectorEmergente';
import React, { useState } from 'react';
import { FileCheck2, Upload, ShieldCheck } from 'lucide-react';
import { apiClient } from '../../api/client';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';
import { AvisoBanner } from '../ui/AvisoBanner';
import { TablaDensa } from '../ui/TablaDensa';
import { useToast } from '../../context/ToastContext';

interface HallazgoPle {
  linea?: number;
  columna?: number;
  severidad?: string;
  mensaje: string;
}

interface ResultadoValidacionPle {
  esValido: boolean;
  tipoFormato?: string;
  totalLineas?: number;
  errores?: HallazgoPle[];
  advertencias?: HallazgoPle[];
  resumen?: string;
}

export const ValidarLibrosElectronicosView: React.FC = () => {
  const { success, error } = useToast();
  const [codigoLibro, setCodigoLibro] = useState<string>('050100');
  const [nombreArchivo, setNombreArchivo] = useState<string>('');
  const [contenidoTxt, setContenidoTxt] = useState<string>('');
  const [validando, setValidando] = useState(false);
  const [resultado, setResultado] = useState<ResultadoValidacionPle | null>(null);

  const handleArchivo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setNombreArchivo(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      setContenidoTxt(String(reader.result || ''));
      setResultado(null);
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleValidar = async () => {
    if (!contenidoTxt.trim()) {
      error('Cargue o pegue el contenido del archivo TXT PLE para validar.');
      return;
    }
    setValidando(true);
    try {
      const res: any = await apiClient.post('/ple/validar-txt', {
        contenidoTxt,
        codigoLibro: codigoLibro || undefined,
        nombreArchivo: nombreArchivo || undefined,
      });
      const data = res?.data ?? res;
      setResultado(data);
      if (data?.esValido) {
        success('La estructura pasó la revisión interna del ERP.');
      } else {
        error(`Se detectaron ${(data?.errores || []).length} observación(es) en el archivo TXT.`);
      }
    } catch (err: any) {
      error(err?.message || 'Error ejecutando validador PLE en backend.');
    } finally {
      setValidando(false);
    }
  };

  const filasHallazgos: HallazgoPle[] = [
    ...(Array.isArray(resultado?.errores)
      ? resultado!.errores.map((e: any) =>
          typeof e === 'string'
            ? { severidad: 'ERROR', mensaje: e }
            : { ...e, severidad: e.severidad || 'ERROR' }
        )
      : []),
    ...(Array.isArray(resultado?.advertencias)
      ? resultado!.advertencias.map((w: any) =>
          typeof w === 'string'
            ? { severidad: 'ADVERTENCIA', mensaje: w }
            : { ...w, severidad: w.severidad || 'ADVERTENCIA' }
        )
      : []),
  ];

  return (
    <div className="space-y-4 bg-white text-[#1D1D1F] text-[12px]">
      <BarraHerramientasLocal
        tituloModulo="Validar libros electrónicos"

        acciones={[
          {
            id: 'validar-ple-btn',
            label: validando ? 'Validando…' : 'Validar Estructura TXT',
            icono: ShieldCheck,
            primario: true,
            disabled: validando || !contenidoTxt.trim(),
            onClick: handleValidar,
          },
        ]}
        derecha={
          <SelectorEmergente
            value={codigoLibro}
            onChange={(e) => { setCodigoLibro(e.target.value); setResultado(null); }}
            className="px-2.5 py-1.5 text-xs rounded-lg border border-black/[0.12] bg-white"
          >
            <option value="010100">010100 — Caja y Bancos Efectivo (1.1)</option>
            <option value="010200">010200 — Caja y Bancos Cta. Cte. (1.2)</option>
            <option value="050100">050100 — Libro Diario (5.1)</option>
            <option value="050200">050200 — Libro Diario de Formato Simplificado (5.2)</option>
            <option value="050400">050400 — Detalle del Plan Contable del Diario Simplificado (5.4)</option>
            <option value="060100">060100 — Libro Mayor (6.1)</option>
            <option value="080100">080100 — Registro de Compras (8.1)</option>
            <option value="080200">080200 — Compras a sujetos no domiciliados (8.2)</option>
            <option value="140100">140100 — Registro de Ventas (14.1)</option>
          </SelectorEmergente>
        }
      />

      <div className="p-4 rounded-xl border border-black/[0.08] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-black/[0.12] bg-white hover:bg-black/[0.03] text-xs font-medium cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            <span>Cargar archivo .TXT</span>
            <input type="file" accept=".txt" onChange={handleArchivo} className="hidden" />
          </label>
          {nombreArchivo && (
            <span className="text-xs font-mono text-[#6E6E73] flex items-center gap-1.5">
              <FileCheck2 className="w-3.5 h-3.5" /> {nombreArchivo}
            </span>
          )}
        </div>

        <textarea
          rows={7}
          value={contenidoTxt}
          onChange={(e) => { setContenidoTxt(e.target.value); setResultado(null); }}
          placeholder="Pegue aquí las líneas separadas por pipe (|) del libro electrónico o cargue un archivo .txt…"
          className="w-full p-3 border border-black/[0.12] rounded-lg font-mono text-[11px] bg-slate-50/40 text-[#1D1D1F] focus:outline-none focus:border-[#1D1D1F]"
        />
      </div>

      {resultado && (
        <div className="space-y-3">
          <AvisoBanner variante={resultado.esValido ? 'exito' : 'error'}>
            {resultado.esValido
              ? `REVISIÓN INTERNA CONFORME — ${resultado.totalLineas ?? 0} línea(s) verificadas para libro ${resultado.tipoFormato || codigoLibro}.`
              : `VALIDACIÓN CON OBSERVACIONES — ${(resultado.errores || []).length} error(es) en ${resultado.totalLineas ?? 0} línea(s).`}
          </AvisoBanner>

          {filasHallazgos.length > 0 && (
            <TablaDensa
              datos={filasHallazgos}
              rowKey={(_, idx) => String(idx)}
              columnas={[
                {
                  key: 'severidad',
                  header: 'Severidad',
                  width: '120px',
                  render: (h) => (
                    <span className={`font-medium text-[11px] ${h.severidad === 'ERROR' ? 'text-rose-700' : 'text-amber-700'}`}>
                      {h.severidad}
                    </span>
                  ),
                },
                {
                  key: 'linea',
                  header: 'Línea',
                  width: '80px',
                  align: 'right',
                  numeric: true,
                  render: (h) => <span className="font-mono">{h.linea ?? '—'}</span>,
                },
                {
                  key: 'columna',
                  header: 'Campo',
                  width: '80px',
                  align: 'right',
                  numeric: true,
                  render: (h) => <span className="font-mono">{h.columna ?? '—'}</span>,
                },
                {
                  key: 'mensaje',
                  header: 'Detalle de Observación Normativa',
                  render: (h) => <span>{h.mensaje}</span>,
                },
              ]}
            />
          )}
        </div>
      )}
    </div>
  );
};
