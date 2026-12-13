import fs from 'node:fs';
import path from 'node:path';
import {configurarFuentesReporte,type FuentesReporte} from '../../src/services/reports/documentoReporte';
let fuentes:FuentesReporte|undefined;
export function cargarFuentesReporte():FuentesReporte{
 if(fuentes)return fuentes;
 const carpeta=process.env.REPORT_FONT_DIR||path.join(process.env.WINDIR||'C:/Windows','Fonts');
 try{
  const datos={regular:fs.readFileSync(path.join(carpeta,'ARIALN.TTF')).toString('base64'),negrita:fs.readFileSync(path.join(carpeta,'ARIALNB.TTF')).toString('base64')};
  configurarFuentesReporte(datos);fuentes=datos;return datos;
 }catch{throw new Error('ARIAL_NARROW_NO_INSTALADA: Instale la fuente Arial Narrow para generar los PDF.');}
}
