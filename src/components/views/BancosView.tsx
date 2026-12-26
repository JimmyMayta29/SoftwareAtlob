import { tablaSunat } from '../../../shared/catalogoSunat';
import React from 'react';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';
import { TablaDensa } from '../ui/TablaDensa';

interface EntidadFinancieraSunat {
  codigoSunat: string;
  nombre: string;
  sigla: string;
  codigoSwift: string;
  tipoEntidad: string;
}

const bancosConDetalle: EntidadFinancieraSunat[] = [
  { codigoSunat: '02', nombre: 'Banco de Crédito del Perú', sigla: 'BCP', codigoSwift: 'BCPLPEPL', tipoEntidad: 'Banca Múltiple' },
  { codigoSunat: '03', nombre: 'Banco Internacional del Perú', sigla: 'INTERBANK', codigoSwift: 'BINPPEPL', tipoEntidad: 'Banca Múltiple' },
  { codigoSunat: '09', nombre: 'Scotiabank Perú S.A.A.', sigla: 'SCOTIABANK', codigoSwift: 'BSUDPEPL', tipoEntidad: 'Banca Múltiple' },
  { codigoSunat: '11', nombre: 'BBVA Perú', sigla: 'BBVA', codigoSwift: 'BCONPEPL', tipoEntidad: 'Banca Múltiple' },
  { codigoSunat: '18', nombre: 'Banco de la Nación (Cuentas de Detracciones SPOT)', sigla: 'BN', codigoSwift: 'BANCPEPL', tipoEntidad: 'Entidad Estatal' },
  { codigoSunat: '38', nombre: 'Banco Interamericano de Finanzas', sigla: 'BANBIF', codigoSwift: 'BIFSPEPL', tipoEntidad: 'Banca Múltiple' },
  { codigoSunat: '35', nombre: 'Banco Pichincha', sigla: 'PICHINCHA', codigoSwift: 'FINAPEPL', tipoEntidad: 'Banca Múltiple' }
];

const TABLA_03_BANCOS = tablaSunat(3).map(({ codigo, descripcion }) => {
  const detalle = bancosConDetalle.find(b => b.codigoSunat === codigo);
  return { codigoSunat: codigo, nombre: detalle?.nombre ?? descripcion, sigla: detalle?.sigla ?? '—',
    codigoSwift: detalle?.codigoSwift ?? '—', tipoEntidad: detalle?.tipoEntidad ?? '—', denominacion: descripcion };
});

export const BancosView: React.FC = () => {
  return (
    <div className="space-y-2">
      <BarraHerramientasLocal
        tituloModulo="Bancos"

      />

      <TablaDensa
        datos={TABLA_03_BANCOS}
        rowKey={(b) => b.codigoSunat}
        columnas={[
          {
            key: 'codigoSunat',
            header: 'Cód. Tabla 03',
            width: '110px',
            align: 'center',
            render: (b) => <span className="font-mono font-bold text-[#1D4ED8]">{b.codigoSunat}</span>
          },
          {
            key: 'sigla',
            header: 'Sigla',
            width: '120px',
            render: (b) => <span className="font-bold">{b.sigla}</span>
          },
          { key: 'denominacion', header: 'Denominación en tabla 3' },
          { key: 'nombre', header: 'Nombre de referencia' },
          {
            key: 'codigoSwift',
            header: 'BIC / SWIFT',
            width: '130px',
            align: 'center',
            render: (b) => <span className="font-mono">{b.codigoSwift}</span>
          },
          { key: 'tipoEntidad', header: 'Clasificación SBS', width: '160px' }
        ]}
      />
    </div>
  );
};
