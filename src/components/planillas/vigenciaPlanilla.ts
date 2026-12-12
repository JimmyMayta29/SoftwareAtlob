export function crearVigenciaPlanilla() {
 let clave='',generacion=0;
 const solicitudes=new Map<string,number>();
 return {
  establecer(nueva:string){if(nueva!==clave){clave=nueva;generacion++;}},
  identidad(){return `${generacion}:${clave}`;},
  capturar(){const actual=generacion;return ()=>actual===generacion;},
  iniciar(canal:string){const actual=generacion,numero=(solicitudes.get(canal)||0)+1;solicitudes.set(canal,numero);return ()=>actual===generacion&&solicitudes.get(canal)===numero;},
  cancelar(canal:string){solicitudes.set(canal,(solicitudes.get(canal)||0)+1);},
  cancelarTodo(){generacion++;}
 };
}
