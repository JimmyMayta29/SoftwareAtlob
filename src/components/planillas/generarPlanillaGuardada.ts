export interface ContextoExportacion {empresaId:string;mes:string;planillaId:string;version:number}
interface PlanillaGuardada {id:string;empresaId:string;mes:string;version?:number}
interface ApiExportacion {
 obtenerPlanillaPorMes:(empresaId:string,mes:string)=>Promise<PlanillaGuardada|null>;
 validarPlame:(empresaId:string,planillaId:string)=>Promise<any>;
 exportarPlame:(empresaId:string,planillaId:string,version:number)=>Promise<any>;
}
export async function generarPlanillaGuardada(api:ApiExportacion,contexto:ContextoExportacion,vigente:()=>boolean) {
 const comprobar=()=>{if(!vigente()) throw new Error('CONTEXTO_CAMBIADO');};
 comprobar();
 const planilla=await api.obtenerPlanillaPorMes(contexto.empresaId,contexto.mes);
 comprobar();
 if(!planilla||planilla.empresaId!==contexto.empresaId||planilla.mes!==contexto.mes||planilla.id!==contexto.planillaId) throw new Error('PLANILLA_CONTEXTO: Vuelva a cargar la planilla del período.');
 if(planilla.version!==contexto.version) throw new Error('PLANILLA_ACTUALIZADA: La planilla cambió. Vuelva a cargarla antes de generar.');
 const validacion=await api.validarPlame(contexto.empresaId,contexto.planillaId);
 comprobar();
 if(!validacion.valido) return {validacion,exportacion:null};
 const exportacion=await api.exportarPlame(contexto.empresaId,contexto.planillaId,contexto.version);
 comprobar();
 if(exportacion.empresaId!==contexto.empresaId||exportacion.planillaId!==contexto.planillaId||exportacion.versionPlanilla!==contexto.version) throw new Error('PLANILLA_CONTEXTO: La respuesta no corresponde a la planilla seleccionada.');
 return {validacion,exportacion};
}
