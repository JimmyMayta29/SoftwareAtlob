import { LibrosElectronicosView } from './LibrosElectronicosView';

export function ReportesPleView({ puedeImportar }: { puedeImportar: boolean }) {
  return <LibrosElectronicosView puedeImportar={puedeImportar} />;
}
