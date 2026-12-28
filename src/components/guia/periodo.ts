export function fechaLima(ahora=new Date()){
  return new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Lima'}).format(ahora);
}
export function fechaEnPeriodo(fecha:string,periodo:string){
  if(!/^20\d{2}-(0[1-9]|1[0-2])$/.test(periodo)||!/^\d{4}-\d{2}-\d{2}$/.test(fecha)||!fecha.startsWith(periodo+'-'))return false;
  const d=new Date(fecha);
  return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===fecha;
}
