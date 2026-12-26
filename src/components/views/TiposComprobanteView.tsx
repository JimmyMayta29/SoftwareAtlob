import { TABLA_10_TIPO_COMPROBANTE } from '../../data/sunatCatalogos';
import { tiposCompra, tiposVenta } from '../../data/comprobantesRegistro';
import React from 'react';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';
import { TablaDensa } from '../ui/TablaDensa';

const TABLA_10_COMPROBANTES = TABLA_10_TIPO_COMPROBANTE.map(t=>({
  ...t,
  afectaCompras:tiposCompra.some(c=>c===t.codigo),
  afectaVentas:tiposVenta.some(c=>c===t.codigo),
  prefijoSerie:({ '01':'F / E001','02':'E001','03':'B / EB01','04':'E001','07':'FC / BC','08':'FD / BD','09':'T001'} as Record<string,string>)[t.codigo]??'—'
}));

export const TiposComprobanteView: React.FC = () => {
  return (
    <div className="space-y-2">
      <BarraHerramientasLocal
        tituloModulo="Tipos de comprobante"

      />

      <TablaDensa
        datos={TABLA_10_COMPROBANTES}
        rowKey={(t) => t.codigo}
        columnas={[
          {
            key: 'codigo',
            header: 'Código SUNAT',
            width: '110px',
            align: 'center',
            render: (t) => <span className="font-mono font-bold text-[#1D4ED8]">{t.codigo}</span>
          },
          { key: 'descripcion', header: 'Denominación Oficial del Comprobante' },
          {
            key: 'prefijoSerie',
            header: 'Serie Estándar',
            width: '130px',
            align: 'center',
            render: (t) => <span className="font-mono">{t.prefijoSerie}</span>
          },
          {
            key: 'afectaCompras',
            header: 'RCE Compras (8.1/8.4)',
            width: '145px',
            align: 'center',
            render: (t) => (
              <span className={t.afectaCompras ? 'text-[#16A34A] font-bold' : 'text-[#94A3B8]'}>
                {t.afectaCompras ? 'SÍ' : 'NO'}
              </span>
            )
          },
          {
            key: 'afectaVentas',
            header: 'RVIE Ventas (14.1/14.4)',
            width: '150px',
            align: 'center',
            render: (t) => (
              <span className={t.afectaVentas ? 'text-[#16A34A] font-bold' : 'text-[#94A3B8]'}>
                {t.afectaVentas ? 'SÍ' : 'NO'}
              </span>
            )
          },
        ]}
      />
    </div>
  );
};
