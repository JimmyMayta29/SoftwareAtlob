# Padrón de trabajadores y Diario Simplificado

## Actualizar trabajadores

1. Abrir **Planillas → Trabajadores** en la empresa correspondiente. Comprobar que esté configurado el usuario SOL del empleador y que tenga acceso al T-Registro.
2. Elegir **Sincronizar T-Registro**. El conector del servidor abre las consultas de prestadores y lee fichas individuales activas y del histórico. Requiere un navegador compatible en el servidor. Un problema de acceso o una descarga incompleta no debe sustituir el padrón existente. Se mantiene la importación manual de la constancia de alta.
3. Elegir **Revisar** y comprobar documento, nombres, fecha de nacimiento, vínculo, remuneración y régimen pensionario. En una baja, comprobar también el inicio del vínculo. Ante un reingreso, revisar el período anterior.
4. Usar **Aplicar ficha revisada**. La acción actualiza el ERP. Ninguno de estos pasos presenta altas o bajas ante SUNAT.

## Preparar un corte de auditoría

Abrir **Planillas → T-Registro** después de guardar los cambios. En **Padrón para auditoría** se pueden consultar o descargar tres TXT y un ZIP con fecha de corte y huellas SHA-256 en CONTROL.txt.

| Reporte interno | Datos | Columnas |
| --- | --- | --- |
| TR3 (IDE) | Identificación y contacto | 11 |
| TR5 (TRA) | Vínculo, régimen, contrato, remuneración y situación | 25 |
| TR6 (SSA) | Seguridad social y pensión | 21 |

El corte corresponde a las fichas persistidas de la empresa. Usa el orden de columnas de los ejemplos de ATLOB Planillas, separador de barra vertical, saltos CRLF y fechas día/mes/año. Los campos sin información y las cuentas bancarias se dejan vacíos. Los apellidos se separan cuando hay una ficha revisada coincidente. En los demás casos se conserva el valor conjunto.

Son reportes internos. Para una auditoría, conservar por separado las constancias y archivos originales obtenidos de [SUNAT](https://orientacion.sunat.gob.pe/sites/default/files/inline-files/PDF%20de%20T-Registro%20y%20PLAME.pdf#page=13). El paquete para carga masiva se muestra por separado y requiere revisión en el PVS. Restringir el acceso a los archivos de personal descargados.

## Generar los libros electrónicos

1. En **Registros Electrónicos → PLE 5.2 → Libro Diario de Formato Simplificado**, elegir empresa y mes.
2. Descargar 050200 (5.2, 21 campos). Se leen los asientos contabilizados de la empresa y se comprueba el cuadre. Revisar el aviso de borradores. Comprobar en el campo 20 la referencia de las compras y ventas individuales vinculadas según el [anexo de SUNAT](https://www.sunat.gob.pe/legislacion/superin/2022/anexo-040-2022.pdf#page=56).
3. Descargar 050400 (5.4, 8 campos) para el detalle del PCGE. Revisarlo en enero, al generar por primera vez o al cambiar de plan, según las [estructuras de los libros electrónicos](https://www.sunat.gob.pe/legislacion/superin/2013/anexo-2-379-2013.pdf#page=19).
4. En el validador elegir el código correspondiente y cargar el TXT. La revisión del ERP comprueba estructura, campos básicos y cuadre. Completar la validación con el software oficial antes de presentar. Descargar un TXT no equivale a presentarlo.

## Comprobantes e IGV

El emergente permite buscar por código o nombre. El listado depende del [registro de compras](https://cpe.sunat.gob.pe/sites/default/files/2026-10/Manual%20de%20servicios%20Web%20Api%20-%20SIRE_Compras%20v29.pdf#page=93) o del [registro de ventas](https://www.sunat.gob.pe/legislacion/superin/2021/anexo-112-2021.pdf#page=13). Seleccionar un tipo de registro no emite comprobantes.

Marcar una sola tasa. La alternativa especial depende de la emisión y requiere verificar los requisitos de la empresa y operación. El [10 % histórico](https://e-plataformaunica.sunat.gob.pe/app/recaudacion/tributaria/internet/html/archivos-ayuda/ayuda_621_igv_renta_mensual.pdf#page=4) corresponde a septiembre de 2022 hasta diciembre de 2025. Los totales con IPM son 10,5 % en 2026 y 15 % en 2027 según [SUNAT](https://orientacion.sunat.gob.pe/reduccion-del-igv-para-restaurantes-hoteles-y-alojamiento-turisticos-1).
