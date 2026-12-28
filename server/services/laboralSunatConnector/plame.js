(ruc,anio,ultimoMes) => {
 const norm = value => (value||'').normalize('NFD').replace(/\p{M}/gu,'').toUpperCase().replace(/\s+/g,' ').trim()
 const visible = e => !!e?.getClientRects().length && !e.disabled && getComputedStyle(e).visibility!=='hidden'
 const find = (q,root=document) => [...root.querySelectorAll(q)].filter(visible)
 const label = e => norm(e?.innerText || e?.title || e?.value)
 const text = norm(document.body?.innerText)
 if([...text.matchAll(/\bRUC\s*:?\s*(\d{11})\b/g)].some(m=>m[1]!==ruc))return 'INVALIDO'
 const ds = document.documentElement.dataset
 if(location.origin==='https://e-menu.sunat.gob.pe'){
   const levels=['nivel4_55_2_1_1_1','nivel3_55_2_1','nivel2_55_2','nivel1_55']
   const t=levels.map(id=>document.getElementById(id)).find(visible)
   if(t && !ds.plAbierto && ds.plNivel!==t.id){
     if(t.id===levels[0]){
       if(label(t)!=='CONSULTA DE DECLARACIONES Y PAGOS')return 'INVALIDO'
       ds.plAbierto='1'
     }
     ds.plNivel=t.id
     t.click()
   }
   return ''
 }
 if(location.origin!=='https://e-plataformaunica.sunat.gob.pe'||find('#modalEsperaDatos').length)return ''
 const form=document.querySelector('select#numFormulario')
 const opts=s=>[...s.options]
 if(!form||!opts(form).some(o=>/^0?601\b/.test(norm(o.text))))return ''
 if(!ds.plInicio){ds.plInicio=Date.now();return ''}
 if(Date.now()-Number(ds.plInicio)<2500)return ''
 const q=Number(ds.plQ||0)
 if(q*3>=ultimoMes)return 'FIN'
 const next=()=>{ds.plQ=q+1;delete ds.plBusqueda;return ''}
 const modals=find('.modal-content')
 if(modals.length){
   if(ds.plBusqueda&&modals.length===1&&/NO (SE )?(ENCONTRARON|EXISTEN|CUENTA CON) (DATOS|REGISTROS|INFORMACION|DECLARACIONES|RESULTADOS)/.test(label(modals[0]))){
     const ok=find('button',modals[0]).filter(b=>label(b)==='ACEPTAR')
     if(ok.length===1){ok[0].click();return next()}
   }
   return ''
 }
 const todos=find('select')
 const con=t=>todos.filter(e=>opts(e).some(o=>norm(o.text)===t))
 if(!ds.plBusqueda){
   const years=con('ANO'),months=con('MES')
   const buscar=find('button,a,input[type=button],input[type=submit]').filter(e=>label(e)==='BUSCAR')
   if(years.length!==2||months.length!==2||buscar.length!==1)return ''
   const nombres='ENERO FEBRERO MARZO ABRIL MAYO JUNIO JULIO AGOSTO SETIEMBRE OCTUBRE NOVIEMBRE DICIEMBRE'.split(' ')
   const option=(e,v)=>opts(e).find(o=>norm(o.text).replace('SEPTIEMBRE','SETIEMBRE')===v)?.value
   const forms=opts(form).filter(o=>/^0?601\b/.test(norm(o.text)))
   if(forms.length!==1)return 'INVALIDO'
   const changes=[[form,forms[0].value],[years[0],option(years[0],anio)],[years[1],option(years[1],anio)],
     [months[0],option(months[0],nombres[3*q])],[months[1],option(months[1],nombres[Math.min(ultimoMes,3*q+3)-1])]]
   const dates=find('#fechaIniPreConsultaDecla,input[name=idFecFin]')
   const change=(el,v)=>{el.value=v;for(const type of ['input','change'])el.dispatchEvent(new Event(type,{bubbles:true}))}
   if(changes.some(([,v])=>v==null))return 'INVALIDO'
   dates.forEach(e=>change(e,''))
   changes.forEach(([e,v])=>change(e,v))
   if(!changes.every(([e,v])=>e.value===v)||dates.some(e=>e.value))return 'INVALIDO'
   ds.plBusqueda=Date.now()
   buscar[0].click()
   return ''
 }
 if(Date.now()-Number(ds.plBusqueda)<1000)return ''
 const mes=r=>{
   const v=label(r.cells[1])
   if(v.endsWith('/'+anio))return Number(v.slice(0,2))
   return v.startsWith(anio)?Number(v.slice(4)):0
 }
 const rows=find('tr').filter(r=>/^0?601$/.test(label(r.cells[2]))&&mes(r)>q*3&&mes(r)<=Math.min(ultimoMes,q*3+3))
 if(!rows.length)return ''
 if(find('.pagination .next:not(.disabled),[aria-label="Siguiente"]:not([disabled]):not(.disabled)').length)return 'INVALIDO'
 const done=new Set((ds.plAnexos||'').split(',').filter(Boolean))
 for(const row of rows){
   const order=label(row.cells[4]),fecha=label(row.cells[5]).match(/^(\d{2}\/\d{2}\/\d{4})\b/)?.[1]
   if(!/^\d{7,16}$/.test(order)||!fecha)return 'INVALIDO'
   if(done.has(order))continue
   const buttons=find('button,a',row).filter(e=>norm(e.getAttribute('ng-click')).replace(/[^A-Z]/g,'')==='DESCARGARANEXASCONSTANCIA')
   if(buttons.length!==1)return 'INVALIDO'
   done.add(order)
   ds.plAnexos=[...done].join(',')
   buttons[0].click()
   return [anio+String(mes(row)).padStart(2,'0'),order,fecha].join('|')
 }
 return next()
}