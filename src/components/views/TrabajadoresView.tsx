import { useDestinoPendiente } from '../../hooks/useDestinoPendiente';
import { RefreshCw as ActualizarPadron } from 'lucide-react';
import { SelectorEmergente } from '../ui/SelectorEmergente';
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import { PaginacionLaboral, RegistroLaboralSunat } from '../planillas/SincronizacionLaboralSunat';
import { Upload, Edit3, UserX, Settings } from 'lucide-react';
import { useAppContext } from '../../context/AppContext';
import { useEmpresaPeriodo } from '../../context/EmpresaPeriodoContext';
import {
  useTrabajadores,
  useActualizarTrabajador,
  useParametrosLaborales,
  useGuardarParametroLaboral
} from '../../hooks/useTesoreriaPlanilla';
import { BarraHerramientasLocal } from '../ui/BarraHerramientasLocal';
import { TablaDensa, ColumnaTablaDensa } from '../ui/TablaDensa';
import { VentanaModal } from '../ui/VentanaModal';
import { CampoNumerico } from '../ui/CampoNumerico';
import { unirTrabajadores } from '../planillas/registrosLaborales';

const CODIGOS_PARAMETROS_LABORALES = [
  'RMV',
  'UIT',
  'ASIGNACION_FAMILIAR',
  'TASA_ONP',
  'TASA_ESSALUD',
  'TASA_BONIF_EXTRA_ESSALUD',
  'TASA_BONIF_EXTRA_EPS',
  'TASA_HORA_EXTRA_25',
  'TASA_HORA_EXTRA_35',
  'DEDUCCION_5TA_UIT',
  'AFP_APORTE_OBLIGATORIO',
  'AFP_PRIMA_SEGURO',
  'TOPE_PRIMA_SEGURO_AFP',
  'AFP_INTEGRA_COMISION_FLUJO',
  'AFP_INTEGRA_COMISION_MIXTA',
  'AFP_PRIMA_COMISION_FLUJO',
  'AFP_PRIMA_COMISION_MIXTA',
  'AFP_PROFUTURO_COMISION_FLUJO',
  'AFP_PROFUTURO_COMISION_MIXTA',
  'AFP_HABITAT_COMISION_FLUJO',
  'AFP_HABITAT_COMISION_MIXTA'
];

export const TrabajadoresView: React.FC = () => {
  const { notify } = useAppContext();
  const { empresaActiva } = useEmpresaPeriodo();
  const empresaId = empresaActiva?.id || '00000000-0000-0000-0000-000000000001';

  const admitePendiente=useDestinoPendiente(empresaId);
  const { data: trabajadores = [], isLoading, isError } = useTrabajadores(empresaId);
  const constancias=useQuery({
    queryKey:['laboralSunat',empresaId,'TREGISTRO',''],
    enabled:Boolean(empresaActiva?.id),
    queryFn:async()=>{
      const r:any=await apiClient.get(`/empresas/${empresaId}/laboral-sunat/TREGISTRO`);
      return r.data as {registros:RegistroLaboralSunat[]; consulta?:{estado:string; esperar_ms:number}};
    },
    refetchInterval:q=>q.state.data?.consulta?.estado==='CONSULTANDO' && Number(q.state.data.consulta.esperar_ms)>0 ? 4000 : false
  });
  const estadoPadron=constancias.data?.consulta;
  const consultando=estadoPadron?.estado==='CONSULTANDO' && Number(estadoPadron.esperar_ms)>0;
  const filas=unirTrabajadores(trabajadores,constancias.data?.registros ?? []);
  const actualizarMutation = useActualizarTrabajador(empresaId);
  const queryClient=useQueryClient();
  const [revisionSunat,setRevisionSunat]=useState<RegistroLaboralSunat | null>(null);
  const archivoConstancia=useRef<HTMLInputElement>(null);
  const empresaActualRef=useRef(empresaId);empresaActualRef.current=empresaId;
  const sincronizarPadron=useMutation({
    mutationFn:async (id:string)=>{
      const r:any=await apiClient.post(`/empresas/${id}/laboral-sunat/TREGISTRO/sincronizar`,{},{timeout:260000});
      return r.data.consulta;
    },
    onSuccess:(consulta,id)=>{
      queryClient.invalidateQueries({queryKey:['laboralSunat',id]});
      if(id!==empresaActualRef.current)return;
      if(consulta?.estado==='COMPLETADO')notify(`Padrón SOL · ${consulta.total} fichas. Revise los datos antes de aplicarlos.`,'success');
      else notify('La consulta está en curso o en pausa. Revise el estado antes de reintentar.','info');
    },
    onError:(e:any,id)=>{
      queryClient.invalidateQueries({queryKey:['laboralSunat',id]});
      if(id!==empresaActualRef.current)return;
      if([502,504,524].includes(e.response?.status)||e.code==='ECONNABORTED'){
        notify('Se interrumpió la espera. Verifique el estado de la consulta antes de volver a solicitarla.','info');
        return;
      }
      notify(e.response?.data?.error||e.message||'No se pudo consultar el padrón SOL.','error');
    }
  });
  const importarPdf=useMutation({mutationFn:async(file:File)=>{
    if(file.size>5*1024*1024) throw new Error('La constancia PDF no debe superar 5 MB.');
    const pdfBase64=await new Promise<string>((resolve,reject)=>{
      const lector=new FileReader();lector.onerror=()=>reject(new Error('No se pudo leer el archivo.'));
      lector.onload=()=>resolve(String(lector.result).split(',')[1]);lector.readAsDataURL(file);
    });
    const r:any=await apiClient.post(`/empresas/${empresaId}/laboral-sunat/constancia-alta`,{pdfBase64});
    return {registro:r.data as RegistroLaboralSunat,empresaOrigen:empresaId};
  },onSuccess:({registro,empresaOrigen})=>{
    queryClient.invalidateQueries({queryKey:['laboralSunat',empresaOrigen]});
    if(empresaOrigen!==empresaActualRef.current) return;
    revisarDesdeSunat(registro);
    notify('Constancia leída. Revise los datos antes de aplicar la ficha al padrón.','success');
  },onError:(e:Error)=>notify(e.message,'error')});
  const aplicarSunat=useMutation({mutationFn:async(datos:any)=>{
    if(!revisionSunat) throw new Error('Seleccione la constancia importada.');
    return apiClient.post(`/empresas/${empresaId}/laboral-sunat/registros/${revisionSunat.id}/aplicar`,{hash:revisionSunat.hash,datos});
  },onSuccess:()=>{
    queryClient.invalidateQueries({queryKey:['trabajadores',empresaId]});
    queryClient.invalidateQueries({queryKey:['laboralSunat',empresaId]});
  }});

  const { data: todosParametros = [] } = useParametrosLaborales();
  const guardarParametroMutation = useGuardarParametroLaboral();

  const parametrosLaborales = useMemo(() => {
    const filtrados = todosParametros.filter(
      (p: any) =>
        CODIGOS_PARAMETROS_LABORALES.includes(p.codigoParametro) ||
        String(p.codigoParametro).startsWith('TASA_5TA_') ||
        String(p.codigoParametro).startsWith('AFP_')
    );
    return filtrados;
  }, [todosParametros]);

  const rmvActual = useMemo(() => {
    const rmvItem = parametrosLaborales.find((p: any) => p.codigoParametro === 'RMV');
    return rmvItem ? Number(rmvItem.valorNumerico) : 1130;
  }, [parametrosLaborales]);

  const [modalAbierto, setModalAbierto] = useState(false);
  useEffect(()=>{setModalAbierto(false);setRevisionSunat(null);},[empresaId]);
  const [modoEdicionId, setModoEdicionId] = useState<string | null>(null);
  const [modalBajaAbierto, setModalBajaAbierto] = useState(false);
  const [trabajadorBaja, setTrabajadorBaja] = useState<any | null>(null);
  const [modalParametrosAbierto, setModalParametrosAbierto] = useState(false);

  // Campos del formulario de trabajador (Tarea 1)
  const [tipoDocumento, setTipoDocumento] = useState('1');
  const [numeroDocumento, setNumeroDocumento] = useState('');
  const [nombres, setNombres] = useState('');
  const [apellidos, setApellidos] = useState('');
  const [cargo, setCargo] = useState('ANALISTA CONTABLE');
  const [tipoContrato, setTipoContrato] = useState<'INDETERMINADO' | 'PLAZO_FIJO' | 'TIEMPO_PARCIAL' | 'SUJETO_MODALIDAD'>('INDETERMINADO');
  const [fechaNacimiento, setFechaNacimiento] = useState('');
  const [fechaIngreso, setFechaIngreso] = useState('2026-01-01');
  const [fechaFinContrato, setFechaFinContrato] = useState('');
  const [regimenLaboral, setRegimenLaboral] = useState<'GENERAL' | 'MYPE_PEQUENA' | 'MYPE_MICRO' | 'CONSTRUCCION'>('GENERAL');
  const [sueldoBase, setSueldoBase] = useState('2500.00');
  const [cargasFamiliares, setCargasFamiliares] = useState('0');
  const [tieneAsignacionFamiliar, setTieneAsignacionFamiliar] = useState(false);
  const [sistemaPensiones, setSistemaPensiones] = useState<'ONP' | 'AFP'>('ONP');
  const [afpAdministradora, setAfpAdministradora] = useState<'INTEGRA' | 'PRIMA' | 'PROFUTURO' | 'HABITAT'>('INTEGRA');
  const [afpTipoComision, setAfpTipoComision] = useState<'FLUJO' | 'MIXTA'>('FLUJO');
  const [cuspp, setCuspp] = useState('');
  const [bancoSueldo, setBancoSueldo] = useState('BCP');
  const [cuentaBancoSueldo, setCuentaBancoSueldo] = useState('');
  const [cciSueldo, setCciSueldo] = useState('');
  const [centroCosto, setCentroCosto] = useState('ADMINISTRACION');
  const [afiliadoEps, setAfiliadoEps] = useState(false);
  const [categoriaCc, setCategoriaCc] = useState<'OPERARIO' | 'OFICIAL' | 'PEON'>('PEON');
  const [regimenGenericoAfp, setRegimenGenericoAfp] = useState(true);
  const [sctrSaludProveedor, setSctrSaludProveedor] = useState<'ESSALUD' | 'EPS'>('ESSALUD');
  const [sctrPensionProveedor, setSctrPensionProveedor] = useState<'ONP' | 'SEGURO'>('ONP');
  const [hijosEscolaridad, setHijosEscolaridad] = useState('0');
  const [sctrSaludPct, setSctrSaludPct] = useState('');
  const [sctrPensionPct, setSctrPensionPct] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('TODOS');
  const hoy = () => new Date().toLocaleDateString('en-CA');

  // Campos de baja
  const [fechaCese, setFechaCese] = useState('2026-09-15');
  const [motivoCese, setMotivoCese] = useState('RENUNCIA VOLUNTARIA');

  // Campos de edición de parámetro laboral (Tarea 6)
  const [paramCodigo, setParamCodigo] = useState('RMV');
  const [paramDesc, setParamDesc] = useState('Remuneración Mínima Vital Vigente');
  const [paramValor, setParamValor] = useState('1130');
  const [paramTipo, setParamTipo] = useState('MONEDA');
  const [paramDesde, setParamDesde] = useState('2026-01-01');
  const [paramHasta, setParamHasta] = useState('');

  const abrirNuevo = () => {
    setRevisionSunat(null);
    setModoEdicionId(null);
    setTipoDocumento('1');
    setNumeroDocumento('');
    setNombres('');
    setApellidos('');
    setCargo('');
    setTipoContrato('INDETERMINADO');
    setFechaNacimiento('');
    setFechaIngreso(hoy());
    setFechaFinContrato('');
    setRegimenLaboral('GENERAL');
    setSueldoBase(String(rmvActual.toFixed(2)));
    setCargasFamiliares('0');
    setTieneAsignacionFamiliar(false);
    setSistemaPensiones('ONP');
    setAfpAdministradora('INTEGRA');
    setAfpTipoComision('FLUJO');
    setCuspp('');
    setBancoSueldo('BCP');
    setCuentaBancoSueldo('');
    setCciSueldo('');
    setCentroCosto(admitePendiente === false ? 'ADMINISTRACION' : 'PENDIENTE');
    setAfiliadoEps(false);
    setRegimenGenericoAfp(true); setSctrSaludProveedor('ESSALUD'); setSctrPensionProveedor('ONP');
    setCategoriaCc('PEON'); setHijosEscolaridad('0'); setSctrSaludPct(''); setSctrPensionPct('');
    setModalAbierto(true);
  };

  const abrirEdicion = (t: any) => {
    setRevisionSunat(null);
    setModoEdicionId(t.id);
    setTipoDocumento(t.tipoDocumento || '1');
    setNumeroDocumento(t.numeroDocumento || '');
    setNombres(t.nombres || '');
    setApellidos(t.apellidos || '');
    setCargo(t.cargo || '');
    setTipoContrato(t.tipoContrato || 'INDETERMINADO');
    setFechaNacimiento(t.fechaNacimiento || '');
    setFechaIngreso(t.fechaIngreso || '');
    setFechaFinContrato(t.fechaFinContrato || '');
    setRegimenLaboral(t.regimenLaboral || 'GENERAL');
    setSueldoBase(String(Number(t.sueldoBase || rmvActual).toFixed(2)));
    setCargasFamiliares(String(t.cargasFamiliares ?? (t.tieneAsignacionFamiliar ? 1 : 0)));
    setTieneAsignacionFamiliar(Boolean(t.tieneAsignacionFamiliar));
    setSistemaPensiones(t.sistemaPensiones || 'ONP');
    setAfpAdministradora(t.afpAdministradora || 'INTEGRA');
    setAfpTipoComision(t.afpTipoComision || 'FLUJO');
    setCuspp(t.cuspp || '');
    setBancoSueldo(t.bancoSueldo || 'BCP');
    setCuentaBancoSueldo(t.cuentaBancoSueldo || '');
    setCciSueldo(t.cciSueldo || '');
    setCentroCosto(t.centroCosto || 'ADMINISTRACION');
    setAfiliadoEps(Boolean(t.afiliadoEps));
    setCategoriaCc(t.construccion?.categoria || 'PEON');
    setRegimenGenericoAfp(t.construccion?.regimenGenericoAfp !== false);
    setSctrSaludProveedor(t.construccion?.sctrSaludProveedor || 'ESSALUD');
    setSctrPensionProveedor(t.construccion?.sctrPensionProveedor || 'ONP');
    setHijosEscolaridad(String(t.construccion?.hijosEscolaridad || 0));
    setSctrSaludPct(String(t.construccion?.sctrSaludPct ?? ''));
    setSctrPensionPct(String(t.construccion?.sctrPensionPct ?? ''));
    setModalAbierto(true);
  };

  const revisarDesdeSunat = (r: RegistroLaboralSunat) => {
    const d=r.datos;
    const local=filas.find(t=>t.descargaSunat?.id===r.id && !t.soloDescarga);
    const existente=trabajadores.find(t=>t.id===local?.id);
    if(existente) abrirEdicion(existente); else abrirNuevo();
    setRevisionSunat(r);
    setTipoDocumento(d.tip_doc==='01'?'1':d.tip_doc==='04'?'4':'7');
    setNumeroDocumento(d.num_doc); setNombres(d.nombres); setApellidos(`${d.ape_pat} ${d.ape_mat}`.trim());
    setFechaNacimiento(existente?.fechaNacimiento || d.fecha_nacimiento || '');
    setFechaIngreso(d.fecha_ingreso || existente?.fechaIngreso || '');
    if(d.cargo) setCargo(d.cargo);
    if(!existente) {
      setSueldoBase(d.sueldo_basico>0?String(d.sueldo_basico):'');
      const regimen=String(d.regimen_laboral || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase();
      if(regimen.includes('PEQUENA')) setRegimenLaboral('MYPE_PEQUENA');
      else if(regimen.includes('MICRO')) setRegimenLaboral('MYPE_MICRO');
      else if(regimen.includes('CONSTRUCCION')) setRegimenLaboral('CONSTRUCCION');
      if(d.tipo_contrato) setTipoContrato(d.tipo_contrato);
      if(['INTEGRA','PRIMA','PROFUTURO','HABITAT'].includes(d.regimen_pensionario)) {
        setSistemaPensiones('AFP'); setAfpAdministradora(d.regimen_pensionario); setCuspp(d.cuspp);
      }
    }
  };

  const guardarTrabajador = async () => {
    if (!fechaIngreso || (fechaNacimiento && fechaNacimiento >= fechaIngreso)) {
      notify('Revise las fechas de nacimiento e ingreso del trabajador.', 'warning');
      return;
    }
    if (!(Number(sueldoBase)>0)) { notify('Confirme la remuneración del trabajador antes de guardar.','warning'); return; }
    if (!numeroDocumento.trim() || !nombres.trim() || !apellidos.trim()) {
      notify('Complete Número de documento, Nombres y Apellidos del trabajador', 'warning');
      return;
    }

    if (regimenLaboral === 'CONSTRUCCION' && (!sctrSaludPct || !sctrPensionPct)) {
      notify('Indique las tasas SCTR de la póliza de construcción civil.', 'warning'); return;
    }
    const numCargas = Math.max(0, parseInt(cargasFamiliares, 10) || 0);
    const payload = {
      tipoDocumento,
      numeroDocumento: numeroDocumento.includes('*') ? undefined : numeroDocumento.trim(),
      nombres: nombres.trim().toUpperCase(),
      apellidos: apellidos.trim().toUpperCase(),
      cargo: cargo.trim().toUpperCase() || 'COLABORADOR',
      tipoContrato,
      fechaIngreso,
      fechaNacimiento,
      fechaInicioContrato: fechaIngreso,
      fechaFinContrato: fechaFinContrato.trim() || undefined,
      regimenLaboral,
      construccion: regimenLaboral === 'CONSTRUCCION' ? { categoria: categoriaCc, regimenGenericoAfp, sctrSaludProveedor, sctrPensionProveedor, hijosEscolaridad: Number(hijosEscolaridad), sctrSaludPct: Number(sctrSaludPct), sctrPensionPct: Number(sctrPensionPct) } : undefined,
      sueldoBase: Number(sueldoBase),
      cargasFamiliares: numCargas,
      tieneAsignacionFamiliar: tieneAsignacionFamiliar || numCargas > 0,
      sistemaPensiones,
      afpAdministradora: sistemaPensiones === 'AFP' ? afpAdministradora : undefined,
      afpTipoComision: sistemaPensiones === 'AFP' ? afpTipoComision : 'FLUJO',
      cuspp: sistemaPensiones === 'AFP' ? cuspp.trim() || undefined : undefined,
      bancoSueldo: bancoSueldo.trim() || undefined,
      cuentaBancoSueldo: cuentaBancoSueldo.includes('*') ? undefined : cuentaBancoSueldo.trim() || undefined,
      cciSueldo: cciSueldo.includes('*') ? undefined : cciSueldo.trim() || undefined,
      centroCosto,
      afiliadoEps,
      activo: modoEdicionId ? trabajadores.find(t => t.id === modoEdicionId)?.activo ?? true : true
    };

    try {
      if (revisionSunat) {
        await aplicarSunat.mutateAsync(payload);
        notify('Ficha SUNAT revisada y aplicada al padrón. Las planillas históricas se conservan.','success');
        setRevisionSunat(null);
      } else if (modoEdicionId) {
        await actualizarMutation.mutateAsync({ trabajadorId: modoEdicionId, datos: payload });
        notify(`Ficha de ${payload.apellidos}, ${payload.nombres} actualizada en el padrón local`, 'success');
      } else {
        notify('Importe la constancia de alta PDF para incorporar al trabajador.','warning');
        return;
      }
      setModalAbierto(false);
    } catch (err: any) {
      notify(err?.response?.data?.error || err.message || 'Error al guardar trabajador', 'error');
    }
  };

  const confirmarBaja = async () => {
    if (!trabajadorBaja) return;
    try {
      await actualizarMutation.mutateAsync({
        trabajadorId: trabajadorBaja.id,
        datos: {
          fechaCese,
          motivoCese,
          activo: false
        }
      });
      notify(`Baja de ${trabajadorBaja.apellidos}, ${trabajadorBaja.nombres} registrada con fecha ${fechaCese}`, 'info');
      setModalBajaAbierto(false);
      setTrabajadorBaja(null);
    } catch (err: any) {
      notify(err?.response?.data?.error || err.message || 'Error al registrar baja', 'error');
    }
  };

  const guardarParametro = async () => {
    const val = parseFloat(paramValor);
    if (isNaN(val) || val < 0) {
      notify('Ingrese un valor numérico válido', 'warning');
      return;
    }
    try {
      await guardarParametroMutation.mutateAsync({
        codigoParametro: paramCodigo.trim().toUpperCase(),
        descripcion: paramDesc.trim(),
        valorNumerico: val,
        tipoDato: paramTipo,
        vigenteDesde: paramDesde,
        vigenteHasta: paramHasta.trim() ? paramHasta.trim() : null
      });
      notify(`Parámetro ${paramCodigo} actualizado con vigencia desde ${paramDesde}`, 'success');
    } catch (err: any) {
      notify(err?.response?.data?.error || err.message || 'Error al actualizar parámetro', 'error');
    }
  };

  const [pagina,setPagina]=useState(0);
  useEffect(()=>setPagina(0),[empresaId,busqueda,filtroEstado]);
  const filtrados=filas.filter(t => (filtroEstado === 'TODOS' || (filtroEstado === 'ACTIVOS' ? t.activo : !t.activo)) && `${t.apellidos} ${t.nombres} ${t.numeroDocumento}`.toLowerCase().includes(busqueda.toLowerCase()));
  const paginaActual=Math.min(pagina,Math.max(0,Math.ceil(filtrados.length/50)-1));

  const columnas: ColumnaTablaDensa<any>[] = [
    {
      key: 'numeroDocumento',
      header: 'Doc. Identidad',
      width: '90px',
      render: (r) => <span className="font-mono font-bold text-[#111827]">{r.numeroDocumento}</span>
    },
    {
      key: 'nombreCompleto',
      header: 'Apellidos y Nombres',
      render: (r) => (
        <div>
          <span className="font-bold text-[#111827]">{r.apellidos}, {r.nombres}</span>
          <span className="block text-[10px] text-[#4B5563]">{r.cargo} — C.C.: {r.centroCosto || 'ADMINISTRACION'}</span>
        </div>
      )
    },
    {
      key: 'contrato',
      header: 'Contrato / Ingreso',
      width: '135px',
      render: (r) => (
        <div className="text-[11px]">
          <span className="font-semibold text-[#111827]">{r.tipoContrato || (r.soloDescarga?'Sin confirmar':'INDETERMINADO')}</span>
          <span className="block font-mono text-[10px] text-[#4B5563]">Ing: {r.fechaIngreso || '-'}</span>
        </div>
      )
    },
    {
      key: 'regimenLaboral',
      header: 'Régimen Laboral',
      width: '115px',
      render: (r) => <span className="font-mono text-[11px] font-bold text-[#111827]">{r.regimenLaboral}</span>
    },
    {
      key: 'sistemaPensiones',
      header: 'Sistema Pensión / Comisión',
      width: '165px',
      render: (r) => (
        <div className="text-[11px]">
          <span className="font-mono font-bold text-[#111827]">
            {r.sistemaPensiones === 'AFP' ? `AFP ${r.afpAdministradora || ''}` : r.sistemaPensiones==='ONP' ? 'ONP (13%)' : r.sistemaPensiones}
          </span>
          {r.sistemaPensiones === 'AFP' && (
            <span className="block text-[10px] text-[#4B5563]">
              Com.: {r.afpTipoComision || 'FLUJO'} | CUSPP: {r.cuspp || '-'}
            </span>
          )}
        </div>
      )
    },
    {
      key: 'sueldoBase',
      header: 'Rem. Básica S/',
      width: '100px',
      align: 'right',
      numeric: true,
      render: (r) => <span className="font-mono font-bold tabular-nums text-[#111827]">{r.sueldoBase ? Number(r.sueldoBase).toFixed(2) : 'Sin confirmar'}</span>
    },
    {
      key: 'asignacionFamiliar',
      header: 'Cargas / Asig. Fam.',
      width: '115px',
      align: 'center',
      render: (r) =>
        r.soloDescarga ? <span>Sin confirmar</span> : r.tieneAsignacionFamiliar || (r.cargasFamiliares || 0) > 0 ? (
          <span className="text-[#111827] font-bold text-[11px] tabular-nums">
            SÍ ({r.cargasFamiliares || 1}) S/ {(rmvActual * 0.1).toFixed(2)}
          </span>
        ) : (
          <span className="text-[#4B5563] text-[11px] tabular-nums">NO (0)</span>
        )
    },
    {
      key: 'banco',
      header: 'Cuenta Abono Haberes',
      width: '150px',
      render: (r) => (
        <div className="text-[10px] font-mono">
          <span className="font-bold text-[#111827]">{r.bancoSueldo || '-'}</span>
          <span className="block text-[#4B5563]">{r.cuentaBancoSueldo || r.cciSueldo || 'Sin cuenta'}</span>
        </div>
      )
    },
    {
      key: 'estado',
      header: 'Estado',
      width: '85px',
      align: 'center',
      render: (r) =>
        r.descargaSunat && !r.descargaSunat.revisado ? (
          <span className="text-[11px] text-amber-800">{r.descargaSunat.presente?'Pendiente de revisión':'Sin confirmar en SUNAT'}</span>
        ) : r.activo ? (
          <span className="px-2 py-0.5 bg-[#ECFDF5] text-[#065F46] font-semibold text-[10.5px] border border-[#A7F3D0] rounded-md">
            ACTIVO
          </span>
        ) : (
          <span
            className="px-2 py-0.5 bg-black/[0.04] text-[#6E6E73] font-medium text-[10.5px] border border-black/[0.08] rounded-md"
            title={`Cese: ${r.fechaCese || ''} - ${r.motivoCese || ''}`}
          >
            CESADO ({r.fechaCese || ''})
          </span>
        )
    },
    {
      key: 'acciones',
      header: 'Acciones',
      width: '155px',
      align: 'right',
      render: (r) => (
        <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
          {r.descargaSunat && !r.descargaSunat.revisado ? <button type="button" disabled={!r.descargaSunat.presente || isError} onClick={()=>revisarDesdeSunat(r.descargaSunat)} className="py-1.5 px-2.5 text-[11.5px] border border-black/10 rounded-md hover:bg-black/[0.04] disabled:opacity-40">Revisar</button> : !r.soloDescarga && <>
          <button
            type="button"
            onClick={() => abrirEdicion(r)}
            className="py-1.5 px-2.5 text-[11.5px] font-normal border border-black/[0.10] bg-transparent text-[#1D1D1F] hover:bg-black/[0.04] rounded-md inline-flex items-center gap-1 whitespace-nowrap transition-colors cursor-pointer"
            title="Editar datos personales, contrato, pensión o cuenta bancaria"
          >
            <Edit3 className="w-3.5 h-3.5 text-[#6E6E73]" strokeWidth={1.6} />
            <span>Editar</span>
          </button>
          {r.activo && (
            <button
              type="button"
              onClick={() => {
                setTrabajadorBaja(r);
                setFechaCese(hoy());
                setMotivoCese('RENUNCIA VOLUNTARIA');
                setModalBajaAbierto(true);
              }}
              className="py-1.5 px-2.5 text-[11.5px] font-normal border border-black/[0.10] bg-transparent text-red-700 hover:bg-red-500/[0.06] rounded-md inline-flex items-center gap-1 whitespace-nowrap transition-colors cursor-pointer"
              title="Registrar baja / cese del trabajador"
            >
              <UserX className="w-3.5 h-3.5" strokeWidth={1.6} />
              <span>Baja</span>
            </button>
          )}
          </>}
        </div>
      )
    }
  ];

  return (
    <div className="flex flex-col h-full bg-[#FFFFFF]">
      <input ref={archivoConstancia} type="file" accept="application/pdf,.pdf" className="hidden" aria-label="Importar constancia de alta T-Registro en PDF" disabled={importarPdf.isPending} onChange={e=>{
        const file=e.target.files?.[0];e.target.value='';if(file) importarPdf.mutate(file);
      }}/>
      <BarraHerramientasLocal
        titulo="Trabajadores"
        acciones={[
          {
            id: 'parametros-laborales',
            label: 'Parámetros Laborales',
            secundaria: true,
            icono: Settings,
            onClick: () => setModalParametrosAbierto(true)
          },
          {
            id:'sincronizar-padron',
            label:sincronizarPadron.isPending||consultando?'Consultando SOL…':'Sincronizar T-Registro',
            icono:ActualizarPadron, disabled:sincronizarPadron.isPending||consultando||!empresaActiva?.id||importarPdf.isPending,
            onClick:()=>sincronizarPadron.mutate(empresaId)
          },
          {
            id: 'importar-constancia',
            label: importarPdf.isPending ? 'Leyendo constancia…' : 'Importar constancia de alta (PDF)',
            icono: Upload,
            primario: true,
            onClick: () => { if(!importarPdf.isPending) archivoConstancia.current?.click(); }
          }
        ]}
      />

      {constancias.isError && <p role="alert" className="px-4 py-2 text-[12px] text-amber-800">No se pudo cargar el padrón de SUNAT.</p>}
      {isError && <p role="alert" className="px-4 py-2 text-[12px] text-red-700">No se pudo consultar el padrón local.</p>}

      <div className="px-4 py-2 flex flex-wrap gap-3 text-[12px]">
        <label className="flex-1">Buscar trabajador<input aria-label="Buscar trabajador" value={busqueda} onChange={e => setBusqueda(e.target.value)} placeholder="Documento, apellidos o nombres" className="w-full mt-1 px-3 py-2 border border-black/15 rounded-md" /></label>
        <label>Estado<SelectorEmergente value={filtroEstado} onChange={e => setFiltroEstado(e.target.value)} className="block mt-1 px-3 py-2 border border-black/15 rounded-md"><option value="TODOS">Todos</option><option value="ACTIVOS">Activos</option><option value="CESADOS">Cesados</option></SelectorEmergente></label>
      </div>
      <div className="flex-1 p-3 overflow-hidden flex flex-col">
        {isLoading ? (
          <div className="p-6 text-center text-[12px] text-[#6E6E73]">Cargando padrón de trabajadores…</div>
        ) : (
          <TablaDensa columnas={columnas} datos={filtrados.slice(paginaActual*50,paginaActual*50+50)} rowKey={(r) => r.id} />
        )}
        <PaginacionLaboral total={filtrados.length} pagina={paginaActual} onChange={setPagina}/>
      </div>

      {/* MODAL ALTA / EDICIÓN DE TRABAJADOR */}
      <VentanaModal
        abierto={modalAbierto}
        onCerrar={() => setModalAbierto(false)}
        titulo={revisionSunat ? 'Revisar trabajador' : 'Editar trabajador'}
        ancho="lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setModalAbierto(false)}
              className="py-2 px-3.5 text-[12px] font-normal border border-black/[0.10] bg-transparent text-[#1D1D1F] hover:bg-black/[0.04] rounded-md transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={guardarTrabajador}
              disabled={actualizarMutation.isPending || aplicarSunat.isPending}
              className="py-2 px-4 text-[12px] font-medium bg-[#1D1D1F] hover:bg-[#323236] text-[#FFFFFF] rounded-md transition-colors cursor-pointer disabled:opacity-40"
            >
              {aplicarSunat.isPending ? 'Guardando…' : revisionSunat ? 'Aplicar ficha revisada' : modoEdicionId ? 'Guardar Cambios' : 'Registrar Alta'}
            </button>
          </>
        }
      >
        {revisionSunat && <div className="mb-4 p-3 bg-black/[0.03] text-[12px] rounded-md">
          Estado informado por SUNAT: {revisionSunat.datos.estado} {revisionSunat.datos.fecha_cese && `· Cese ${revisionSunat.datos.fecha_cese}`}.
          Confirme remuneración, régimen y pensión.
          Pensión informada: {revisionSunat.datos.regimen_pensionario || 'Sin dato'} · CUSPP: {revisionSunat.datos.cuspp || 'Sin dato'}.
          {revisionSunat.datos.fuente==='CONSTANCIA_PDF' && <p className="mt-2">Constancia de alta PDF. Remuneración inicial informada: S/ {Number(revisionSunat.datos.sueldo_basico).toFixed(2)}; si la ficha ya existe se conserva la remuneración local para su revisión.</p>}
          {revisionSunat.datos.advertencias?.map((a:string)=><p key={a} className="mt-1">{a}</p>)}
        </div>}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-3.5 gap-y-3 text-[12px] text-[#1D1D1F]">
          <div>
            <label className="block text-[11px] font-medium text-[#6E6E73] mb-1 truncate">Tipo Doc. (Tabla 03)</label>
            <SelectorEmergente
              value={tipoDocumento}
              onChange={(e) => setTipoDocumento(e.target.value)}
              className="w-full h-9 px-2.5 border border-black/[0.10] focus:border-[#1D1D1F] bg-[#FFFFFF] text-[#1D1D1F] rounded-md outline-none transition-colors"
            >
              <option value="1">01 - DNI</option>
              <option value="4">04 - Carnet de Extranjería</option>
              <option value="7">07 - Pasaporte</option>
            </SelectorEmergente>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#6E6E73] mb-1 truncate">N° Documento</label>
            <input
              type="text"
              value={numeroDocumento}
              onChange={(e) => setNumeroDocumento(e.target.value)}
              placeholder="44556677"
              className="w-full h-9 px-2.5 font-mono border border-black/[0.10] focus:border-[#1D1D1F] bg-[#FFFFFF] text-[#1D1D1F] rounded-md outline-none transition-colors"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#6E6E73] mb-1 truncate">Centro de costos</label>
            <SelectorEmergente
              value={centroCosto}
              onChange={(e) => setCentroCosto(e.target.value)}
              className="w-full h-9 px-2.5 border border-black/[0.10] focus:border-[#1D1D1F] bg-[#FFFFFF] text-[#1D1D1F] rounded-md outline-none transition-colors"
            >
              {(admitePendiente || centroCosto === 'PENDIENTE') && <option value="PENDIENTE">Pendiente de distribución (911)</option>}
              <option value="ADMINISTRACION">ADMINISTRACION (Cta. 941)</option>
              <option value="VENTAS">VENTAS / COMERCIAL (Cta. 951)</option>
              <option value="COBRANZAS">COBRANZAS / RECUPERACIÓN DE CARTERA</option>
              <option value="PRODUCCION">OPERACIONES / PRODUCCIÓN (Cta. 921)</option>
            </SelectorEmergente>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#6E6E73] mb-1 truncate">Apellidos Completos</label>
            <input
              type="text"
              value={apellidos}
              onChange={(e) => setApellidos(e.target.value)}
              placeholder="QUISPE MENDOZA"
              className="w-full h-9 px-2.5 border border-black/[0.10] focus:border-[#1D1D1F] bg-[#FFFFFF] text-[#1D1D1F] rounded-md outline-none transition-colors"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#6E6E73] mb-1 truncate">Nombres Completos</label>
            <input
              type="text"
              value={nombres}
              onChange={(e) => setNombres(e.target.value)}
              placeholder="CARLOS ALBERTO"
              className="w-full h-9 px-2.5 border border-black/[0.10] focus:border-[#1D1D1F] bg-[#FFFFFF] text-[#1D1D1F] rounded-md outline-none transition-colors"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#6E6E73] mb-1 truncate">Cargo / Ocupación</label>
            <input
              type="text"
              value={cargo}
              onChange={(e) => setCargo(e.target.value)}
              className="w-full h-9 px-2.5 border border-black/[0.10] focus:border-[#1D1D1F] bg-[#FFFFFF] text-[#1D1D1F] rounded-md outline-none transition-colors"
            />
          </div>

          {/* Contrato y Régimen Laboral */}
          <div>
            <label className="block text-[11px] font-medium text-[#6E6E73] mb-1 truncate">Tipo de Contrato (Tabla 12)</label>
            <SelectorEmergente
              value={tipoContrato}
              onChange={(e) => setTipoContrato(e.target.value as any)}
              className="w-full h-9 px-2.5 border border-black/[0.10] focus:border-[#1D1D1F] bg-[#FFFFFF] text-[#1D1D1F] rounded-md outline-none transition-colors"
            >
              <option value="INDETERMINADO">Plazo Indeterminado (D.L. 728)</option>
              <option value="SUJETO_MODALIDAD">Sujeto a modalidad</option>
              <option value="PLAZO_FIJO">Sujeto a Modalidad / Plazo Fijo</option>
              <option value="TIEMPO_PARCIAL">Tiempo Parcial (&lt; 4 hrs diarias)</option>
            </SelectorEmergente>
          </div>
          <label className="block text-[11px] font-medium text-[#6E6E73]">
            Fecha de nacimiento
            <input type="date" value={fechaNacimiento} onChange={e => setFechaNacimiento(e.target.value)}
              className="mt-1 w-full h-9 px-2.5 font-mono border border-black/[0.10] text-[#1D1D1F] rounded-md" />
          </label>
          <div>
            <label className="block text-[11px] font-medium text-[#6E6E73] mb-1 truncate">Fecha de Ingreso / Inicio</label>
            <input
              type="date"
              value={fechaIngreso}
              onChange={(e) => setFechaIngreso(e.target.value)}
              className="w-full h-9 px-2.5 font-mono border border-black/[0.10] focus:border-[#1D1D1F] bg-[#FFFFFF] text-[#1D1D1F] rounded-md outline-none transition-colors"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#6E6E73] mb-1 truncate">Fecha Fin Contrato (Opcional)</label>
            <input
              type="date"
              value={fechaFinContrato}
              onChange={(e) => setFechaFinContrato(e.target.value)}
              className="w-full h-9 px-2.5 font-mono border border-black/[0.10] focus:border-[#1D1D1F] bg-[#FFFFFF] text-[#1D1D1F] rounded-md outline-none transition-colors"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#6E6E73] mb-1 truncate">Régimen Laboral</label>
            <SelectorEmergente
              value={regimenLaboral}
              onChange={(e) => { setRegimenLaboral(e.target.value as any); if (e.target.value === 'CONSTRUCCION') setSueldoBase('62.80'); }}
              className="w-full h-9 px-2.5 border border-black/[0.10] focus:border-[#1D1D1F] bg-[#FFFFFF] text-[#1D1D1F] rounded-md outline-none transition-colors"
            >
              <option value="CONSTRUCCION">CONSTRUCCIÓN CIVIL — Jornal diario</option>
              <option value="GENERAL">GENERAL — D.L. 728 (100% Grati / CTS / 30d Vac.)</option>
              <option value="MYPE_PEQUENA">MYPE PEQUEÑA EMPRESA (50% Grati / 50% CTS / 15d Vac.)</option>
              <option value="MYPE_MICRO">MYPE MICROEMPRESA (Sin Grati / Sin CTS / 15d Vac.)</option>
            </SelectorEmergente>
          </div>
          {regimenLaboral === 'CONSTRUCCION' && <div className="col-span-full p-3 border border-black/10 rounded-md grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label>Categoría<SelectorEmergente value={categoriaCc} onChange={e => { setCategoriaCc(e.target.value as any); setSueldoBase(String({ OPERARIO: 89.30, OFICIAL: 69.75, PEON: 62.80 }[e.target.value])); }} className="block w-full p-2 border border-black/15 rounded-md"><option value="PEON">Peón</option><option value="OFICIAL">Oficial</option><option value="OPERARIO">Operario</option></SelectorEmergente></label>
            <CampoNumerico label="Hijos con escolaridad acreditada" value={hijosEscolaridad} onChange={setHijosEscolaridad} />
            <label>Entidad SCTR Salud<SelectorEmergente value={sctrSaludProveedor} onChange={e => setSctrSaludProveedor(e.target.value as any)} className="block w-full p-2 border border-black/15 rounded-md"><option value="ESSALUD">EsSalud</option><option value="EPS">EPS</option></SelectorEmergente></label>
            <label>Entidad SCTR Pensión<SelectorEmergente value={sctrPensionProveedor} onChange={e => setSctrPensionProveedor(e.target.value as any)} className="block w-full p-2 border border-black/15 rounded-md"><option value="ONP">ONP</option><option value="SEGURO">Compañía de seguros</option></SelectorEmergente></label>
            {sistemaPensiones === 'AFP' && <label className="col-span-full"><input type="checkbox" checked={regimenGenericoAfp} onChange={e => setRegimenGenericoAfp(e.target.checked)} /> Régimen genérico Ley 27252: aporte complementario AFP 1% trabajador + 1% empleador</label>}
            <CampoNumerico label="SCTR Salud % según póliza" value={sctrSaludPct} onChange={setSctrSaludPct} />
            <CampoNumerico label="SCTR Pensión % según póliza" value={sctrPensionPct} onChange={setSctrPensionPct} />
            <p className="col-span-full text-[#6E6E73]">Convenio 2026. Jornales mínimos: operario 89.30, oficial 69.75, peón 62.80. Escolaridad exige sustento. Registre los días efectivos en la planilla mensual.</p>
          </div>}
          <div>
            <CampoNumerico label={regimenLaboral === 'CONSTRUCCION' ? 'Jornal básico diario S/' : 'Remuneración Básica Mensual S/'} value={sueldoBase} onChange={setSueldoBase} />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#6E6E73] mb-1 truncate">Cargas Familiares (Hijos &lt; 18)</label>
            <input
              type="number"
              min={0}
              max={15}
              value={cargasFamiliares}
              onChange={(e) => {
                const v = e.target.value;
                setCargasFamiliares(v);
                if (parseInt(v, 10) > 0) setTieneAsignacionFamiliar(true);
              }}
              className="w-full h-9 px-2.5 font-mono border border-black/[0.10] focus:border-[#1D1D1F] bg-[#FFFFFF] text-[#1D1D1F] rounded-md outline-none transition-colors"
            />
          </div>

          {/* Sistema Pensionario */}
          <div>
            <label className="block text-[11px] font-medium text-[#6E6E73] mb-1 truncate">Sistema Pensionario</label>
            <SelectorEmergente
              value={sistemaPensiones}
              onChange={(e) => setSistemaPensiones(e.target.value as 'ONP' | 'AFP')}
              className="w-full h-9 px-2.5 border border-black/[0.10] focus:border-[#1D1D1F] bg-[#FFFFFF] text-[#1D1D1F] rounded-md outline-none transition-colors"
            >
              <option value="ONP">ONP — SNP D.L. 19990 (13%)</option>
              <option value="AFP">SPP — AFP (Aporte 10% + Seguro + Comisión)</option>
            </SelectorEmergente>
          </div>
          {sistemaPensiones === 'AFP' ? (
            <>
              <div>
                <label className="block text-[11px] font-medium text-[#6E6E73] mb-1 truncate">Administradora AFP</label>
                <SelectorEmergente
                  value={afpAdministradora}
                  onChange={(e) => setAfpAdministradora(e.target.value as any)}
                  className="w-full h-9 px-2.5 border border-black/[0.10] focus:border-[#1D1D1F] bg-[#FFFFFF] text-[#1D1D1F] rounded-md outline-none transition-colors"
                >
                  <option value="INTEGRA">AFP Integra</option>
                  <option value="PRIMA">AFP Prima</option>
                  <option value="PROFUTURO">AFP Profuturo</option>
                  <option value="HABITAT">AFP Habitat</option>
                </SelectorEmergente>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#6E6E73] mb-1 truncate">Tipo de Comisión AFP</label>
                <SelectorEmergente
                  value={afpTipoComision}
                  onChange={(e) => setAfpTipoComision(e.target.value as 'FLUJO' | 'MIXTA')}
                  className="w-full h-9 px-2.5 border border-black/[0.10] focus:border-[#1D1D1F] bg-[#FFFFFF] text-[#1D1D1F] rounded-md outline-none transition-colors"
                >
                  <option value="FLUJO">Comisión sobre Flujo (Remuneración)</option>
                  <option value="MIXTA">Comisión Mixta (Saldo / Flujo Reducido)</option>
                </SelectorEmergente>
              </div>
            </>
          ) : (
            <div className="sm:col-span-2 flex items-end pb-2 text-[11.5px] text-[#6E6E73]">
              Aporte íntegro al fondo solidario ONP (13% sobre remuneración afecta).
            </div>
          )}

          {/* Cuenta bancaria y CUSPP */}
          <div>
            <label className="block text-[11px] font-medium text-[#6E6E73] mb-1 truncate">CUSPP (Afiliados AFP)</label>
            <input
              type="text"
              value={cuspp}
              onChange={(e) => setCuspp(e.target.value)}
              disabled={sistemaPensiones === 'ONP'}
              placeholder="598411CQMEN0"
              className="w-full h-9 px-2.5 font-mono border border-black/[0.10] focus:border-[#1D1D1F] bg-[#FFFFFF] text-[#1D1D1F] rounded-md outline-none transition-colors disabled:bg-black/[0.03] disabled:text-[#6E6E73]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#6E6E73] mb-1 truncate">Banco Haberes / CTS</label>
            <SelectorEmergente
              value={bancoSueldo}
              onChange={(e) => setBancoSueldo(e.target.value)}
              className="w-full h-9 px-2.5 border border-black/[0.10] focus:border-[#1D1D1F] bg-[#FFFFFF] text-[#1D1D1F] rounded-md outline-none transition-colors"
            >
              <option value="BCP">BCP - Banco de Crédito</option>
              <option value="BBVA">BBVA Perú</option>
              <option value="INTERBANK">Interbank</option>
              <option value="SCOTIABANK">Scotiabank</option>
              <option value="BANBIF">BanBif</option>
            </SelectorEmergente>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#6E6E73] mb-1 truncate">N° Cuenta / CCI Haberes</label>
            <input
              type="text"
              value={cuentaBancoSueldo}
              onChange={(e) => setCuentaBancoSueldo(e.target.value)}
              placeholder="191-98765432-0-12"
              className="w-full h-9 px-2.5 font-mono border border-black/[0.10] focus:border-[#1D1D1F] bg-[#FFFFFF] text-[#1D1D1F] rounded-md outline-none transition-colors"
            />
          </div>

          <div className="sm:col-span-3 flex flex-wrap items-center gap-6 pt-3 border-t border-black/[0.08]">
            <label className="flex items-center gap-2 text-[12px] text-[#1D1D1F] cursor-pointer">
              <input
                type="checkbox"
                checked={tieneAsignacionFamiliar}
                onChange={(e) => setTieneAsignacionFamiliar(e.target.checked)}
                className="accent-[#1D1D1F] rounded"
              />
              <span>Percibe Asignación Familiar (10% RMV = S/ {(rmvActual * 0.1).toFixed(2)})</span>
            </label>
            <label className="flex items-center gap-2 text-[12px] text-[#1D1D1F] cursor-pointer">
              <input
                type="checkbox"
                checked={afiliadoEps}
                onChange={(e) => setAfiliadoEps(e.target.checked)}
                className="accent-[#1D1D1F] rounded"
              />
              <span>Afiliado a EPS (Bonif. Extraordinaria 6.75%)</span>
            </label>
          </div>
        </div>
      </VentanaModal>

      {/* MODAL BAJA / CESE DE TRABAJADOR */}
      <VentanaModal
        abierto={modalBajaAbierto}
        onCerrar={() => setModalBajaAbierto(false)}
        titulo="Registro de Baja / Cese en T-Registro"
        ancho="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setModalBajaAbierto(false)}
              className="py-2 px-3.5 text-[12px] font-normal border border-black/[0.10] bg-transparent text-[#1D1D1F] hover:bg-black/[0.04] rounded-md transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={confirmarBaja}
              className="py-2 px-4 text-[12px] font-medium bg-red-600 hover:bg-red-700 text-[#FFFFFF] rounded-md transition-colors cursor-pointer"
            >
              Confirmar Baja
            </button>
          </>
        }
      >
        {trabajadorBaja && (
          <div className="space-y-3.5 text-[12px] text-[#1D1D1F]">
            <div className="p-3 bg-red-500/[0.06] text-[#1D1D1F] rounded-lg">
              <strong className="text-red-800 font-medium">Trabajador:</strong> {trabajadorBaja.apellidos}, {trabajadorBaja.nombres} (Doc: {trabajadorBaja.numeroDocumento})
              <span className="block text-[11.5px] text-[#6E6E73] mt-1">
                Si el cese ocurre a mitad de mes, la Planilla Mensual calculará los días efectivamente laborados y habilitará la Liquidación de Beneficios Sociales.
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Fecha de Cese Efectivo</label>
                <input
                  type="date"
                  value={fechaCese}
                  onChange={(e) => setFechaCese(e.target.value)}
                  className="w-full h-9 px-2.5 font-mono border border-black/[0.10] focus:border-[#1D1D1F] bg-[#FFFFFF] text-[#1D1D1F] rounded-md outline-none transition-colors"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Motivo de Baja (Tabla 17 PLAME)</label>
                <SelectorEmergente
                  value={motivoCese}
                  onChange={(e) => setMotivoCese(e.target.value)}
                  className="w-full h-9 px-2.5 border border-black/[0.10] focus:border-[#1D1D1F] bg-[#FFFFFF] text-[#1D1D1F] rounded-md outline-none transition-colors"
                >
                  <option value="RENUNCIA VOLUNTARIA">01 - Renuncia Voluntaria</option>
                  <option value="TERMINO DE CONTRATO">07 - Término de Contrato / Vencimiento</option>
                  <option value="MUTUO DISENSO">04 - Mutuo Disenso</option>
                  <option value="DESPIDO CAUSADO">06 - Despido por Causa Justa</option>
                </SelectorEmergente>
              </div>
            </div>
          </div>
        )}
      </VentanaModal>

      {/* MODAL PARÁMETROS LABORALES EDITABLES CON VIGENCIA (TAREA 6) */}
      <VentanaModal
        abierto={modalParametrosAbierto}
        onCerrar={() => setModalParametrosAbierto(false)}
        titulo="Parámetros laborales"
        ancho="xl"
        footer={
          <button
            type="button"
            onClick={() => setModalParametrosAbierto(false)}
            className="py-2 px-3.5 text-[12px] font-normal border border-black/[0.10] bg-transparent text-[#1D1D1F] hover:bg-black/[0.04] rounded-md transition-colors cursor-pointer"
          >
            Cerrar
          </button>
        }
      >
        <div className="space-y-3.5 text-[12px] text-[#1D1D1F]">
          <div className="p-3 bg-black/[0.02] border border-black/[0.08] grid grid-cols-6 gap-2.5 items-end rounded-lg">
            <div>
              <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Código</label>
              <SelectorEmergente
                value={paramCodigo}
                onChange={(e) => {
                  const code = e.target.value;
                  setParamCodigo(code);
                  const existente = parametrosLaborales.find((p: any) => p.codigoParametro === code);
                  if (existente) {
                    setParamDesc(existente.descripcion);
                    setParamValor(String(existente.valorNumerico));
                    setParamTipo(existente.tipoDato || 'MONEDA');
                    setParamDesde(existente.vigenteDesde || '2026-01-01');
                  }
                }}
                className="w-full h-9 px-2 font-mono text-[11.5px] border border-black/[0.10] focus:border-[#1D1D1F] bg-[#FFFFFF] text-[#1D1D1F] rounded-md outline-none"
              >
                {CODIGOS_PARAMETROS_LABORALES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </SelectorEmergente>
            </div>
            <div className="col-span-2">
              <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Descripción Oficial / Base Legal</label>
              <input
                type="text"
                value={paramDesc}
                onChange={(e) => setParamDesc(e.target.value)}
                className="w-full h-9 px-2.5 text-[12px] border border-black/[0.10] focus:border-[#1D1D1F] bg-[#FFFFFF] text-[#1D1D1F] rounded-md outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Valor</label>
              <input
                type="number"
                step="0.0001"
                value={paramValor}
                onChange={(e) => setParamValor(e.target.value)}
                className="w-full h-9 px-2.5 font-mono text-[12px] border border-black/[0.10] focus:border-[#1D1D1F] bg-[#FFFFFF] text-[#1D1D1F] rounded-md outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#6E6E73] mb-1">Vigente Desde</label>
              <input
                type="date"
                value={paramDesde}
                onChange={(e) => setParamDesde(e.target.value)}
                className="w-full h-9 px-2 font-mono text-[11.5px] border border-black/[0.10] focus:border-[#1D1D1F] bg-[#FFFFFF] text-[#1D1D1F] rounded-md outline-none"
              />
            </div>
            <div>
              <button
                type="button"
                onClick={guardarParametro}
                disabled={guardarParametroMutation.isPending}
                className="w-full h-9 px-3 bg-[#1D1D1F] hover:bg-[#323236] text-[#FFFFFF] font-medium text-[12px] rounded-md transition-colors cursor-pointer disabled:opacity-40"
              >
                Guardar
              </button>
            </div>
          </div>

          <div className="max-h-72 overflow-auto border border-black/[0.08] bg-[#FFFFFF] rounded-lg">
            <table className="w-full text-left text-[12px] border-collapse bg-[#FFFFFF]">
              <thead className="bg-black/[0.02] text-[#6E6E73] text-[11px] font-medium border-b border-black/[0.08] sticky top-0">
                <tr>
                  <th className="py-2 px-3">Código</th>
                  <th className="py-2 px-3">Descripción</th>
                  <th className="py-2 px-3 text-right">Valor</th>
                  <th className="py-2 px-3 text-center">Tipo</th>
                  <th className="py-2 px-3 text-center">Vigente Desde</th>
                  <th className="py-2 px-3 text-center">Vigente Hasta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.06]">
                {parametrosLaborales.map((p: any, idx: number) => (
                  <tr
                    key={`${p.codigoParametro}-${p.vigenteDesde}-${idx}`}
                    className="bg-[#FFFFFF] hover:bg-black/[0.025] cursor-pointer transition-colors"
                    onClick={() => {
                      setParamCodigo(p.codigoParametro);
                      setParamDesc(p.descripcion);
                      setParamValor(String(p.valorNumerico));
                      setParamTipo(p.tipoDato || 'DECIMAL');
                      setParamDesde(p.vigenteDesde || '2026-01-01');
                      setParamHasta(p.vigenteHasta || '');
                    }}
                  >
                    <td className="py-2 px-3 font-mono font-medium text-[#1D1D1F]">
                      {p.codigoParametro}
                    </td>
                    <td className="py-2 px-3 text-[#1D1D1F]">{p.descripcion}</td>
                    <td className="py-2 px-3 font-mono font-semibold tabular-nums text-right text-[#1D1D1F]">
                      {p.tipoDato === 'PORCENTAJE'
                        ? `${(Number(p.valorNumerico) * 100).toFixed(2)}% (${p.valorNumerico})`
                        : Number(p.valorNumerico).toFixed(2)}
                    </td>
                    <td className="py-2 px-3 text-center font-mono text-[11px] text-[#6E6E73]">
                      {p.tipoDato}
                    </td>
                    <td className="py-2 px-3 text-center font-mono text-[#1D1D1F]">{p.vigenteDesde}</td>
                    <td className="py-2 px-3 text-center font-mono text-[#6E6E73]">{p.vigenteHasta || 'VIGENTE'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </VentanaModal>
    </div>
  );
};
