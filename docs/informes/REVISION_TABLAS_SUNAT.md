# Revisión de las tablas SUNAT

Se incorporaron las 40 hojas de los dos archivos entregados, con 2.785 filas de referencia. La cuenta incluye las repeticiones por grupo y los códigos que aparecen en ambos anexos. El visor está en **Herramientas → Tablas maestras → Tablas SUNAT**. Permite buscar por código o texto y consultar la fuente, la hoja y la fila de origen.

La matriz indica el uso de cada tabla en esta actualización. **Consulta** significa que se puede revisar el catálogo completo y que este cambio no añade un motor de cálculo, un nuevo libro ni validaciones operativas para esa tabla. Cada libro mantiene sus restricciones. La comparación documental de estos archivos no equivale a la validación de una declaración ante SUNAT.

## Diferencias que afectan el registro

- En la tabla 6 de la R.S. 234 el código 06 corresponde a gramos y 08 a litros. En el PLE la unidad litro se expresa con LTR. El catálogo mantiene las dos codificaciones separadas.
- Se incorporan los códigos 89 y 96 de la tabla 10 del PLE. Las listas de compra y venta conservan los filtros de SIRE. El 64 del RVIE se distingue de los códigos de este anexo. El 99 de la R.S. 234 y el identificador interno 99 tienen significados distintos y este último queda fuera de los comprobantes PLE.
- La clasificación de compras de la tabla 30 se elige independientemente del destino del crédito fiscal. Los documentos anteriores sin clasificación se mantienen sin valor. Se evita informar la categoría 1 de forma automática.
- Los registros 8.1 y 14.1 consultan la empresa y el período en PostgreSQL. Toman el tipo de documento del tercero y, para notas vinculadas, la referencia del documento original. Al exportar notas de crédito se resta el importe una sola vez.
- El formato 8.2 utiliza la ficha persistida de cada operación con no domiciliados. La validación verifica códigos y campos requeridos. Los ajustes que necesitan el CUO original quedan bloqueados si solo se tiene la referencia SIRE. Revisar los registros históricos ingresados con etiquetas antiguas, en particular país, convenio y renta. La tabla 31 identifica los servicios digitales con 18 y la asistencia técnica con 19.
- Los textos originales de las hojas se conservan en el catálogo. La presentación corrige los caracteres ilegibles de Ascensión, Campione d’Italia y España. La tabla 34 conserva la agrupación por sector y estado financiero para distinguir los códigos repetidos.

## Anexo 3 del PLE

`PLEAnexo3TABLASfinal.xls` contiene 28 hojas y 2538 filas de referencia.

| Tabla | Denominación | Filas | Uso incorporado |
|---:|---|---:|---|
| 1 | TIPO DE MEDIO DE PAGO | 22 | Tesorería y validación del 1.2 |
| 2 | TIPO DE DOCUMENTO DE IDENTIDAD | 6 | Validación de identidad en archivos PLE |
| 3 | ENTIDAD FINANCIERA | 38 | Bancos y validación del 1.2 |
| 4 | TIPO DE MONEDA | 178 | Catálogo y validación de moneda. Operaciones en PEN y USD |
| 5 | TIPO DE EXISTENCIA | 19 | Artículos, Kárdex e importación |
| 6 | CÓDIGO DE LA UNIDAD DE MEDIDA | 62 | Artículos, Kárdex e importación |
| 10 | TIPO DE COMPROBANTE DE PAGO O DOCUMENTO | 61 | Comprobantes, documentos de Kárdex y validación PLE |
| 11 | CÓDIGO DE LA ADUANA | 30 | Documentos aduaneros en no domiciliados y validación de archivos |
| 12 | TIPO DE OPERACIÓN | 47 | Kárdex muestra los códigos de los movimientos admitidos |
| 13 | CATÁLOGO DE EXISTENCIAS | 3 | Consulta |
| 14 | MÉTODO DE VALUACIÓN | 6 | Consulta |
| 15 | TIPO DE TÍTULO | 11 | Consulta |
| 16 | TIPO DE ACCIONES O PARTICIPACIONES | 4 | Consulta |
| 17 | PLAN DE CUENTAS | 8 | Validación del plan en archivos PLE |
| 18 | TIPO DE ACTIVO FIJO | 2 | Consulta |
| 19 | ESTADO DEL ACTIVO FIJO | 3 | Consulta |
| 20 | MÉTODO DE DEPRECIACIÓN | 3 | Consulta |
| 21 | CÓDIGO DE AGRUPAMIENTO DEL COSTO DE PRODUCCIÓN VALORIZADO ANUAL | 5 | Consulta |
| 22 | CATÁLOGO DE ESTADOS FINANCIEROS | 9 | Consulta |
| 25 | CONVENIOS PARA EVITAR LA DOBLE TRIBUTACIÓN | 10 | No domiciliados y validación de archivos |
| 27 | TIPO DE VINCULACION ECONOMICA | 13 | No domiciliados y validación de archivos |
| 28 | PATRIMONIO NETO | 39 | Consulta |
| 30 | CLASIFICACIÓN DE LOS BIENES Y SERVICIOS ADQUIRIDOS | 5 | Compras, importación y conciliación SIRE, PLE 8.1 y RCE |
| 31 | TIPO DE RENTA | 44 | No domiciliados y validación de archivos |
| 32 | MODALIDAD DEL SERVICIO PRESTADO POR EL SUJETO NO DOMICILIADO | 3 | No domiciliados y validación de archivos |
| 33 | EXONERACIONES DE OPERACIONES DE NO DOMICILIADOS (ART. 19 DE LA LEY DEL IMPUESTO A LA RENTA) | 6 | No domiciliados y validación de archivos |
| 34 | CÓDIGO DE LOS RUBROS DE LOS ESTADOS FINANCIEROS | 1628 | Consulta |
| 35 | PAISES | 273 | No domiciliados y validación de archivos |

## R.S. 234

`234_tablas.xls` contiene 12 hojas y 247 filas de referencia.

| Tabla | Denominación | Filas | Uso incorporado |
|---:|---|---:|---|
| 1 | TIPO DE MEDIO DE PAGO | 20 | Consulta |
| 2 | TIPO DE DOCUMENTO DE IDENTIDAD | 5 | Consulta |
| 3 | ENTIDAD FINANCIERA | 33 | Consulta |
| 4 | TIPO DE MONEDA | 3 | Consulta |
| 5 | TIPO DE EXISTENCIA | 6 | Consulta |
| 6 | CÓDIGO DE LA UNIDAD DE MEDIDA | 16 | Consulta y comparación en Unidades de medida |
| 7 | TIPO DE INTANGIBLE | 3 | Consulta |
| 8 | CÓDIGO DEL LIBRO O REGISTRO | 31 | Consulta |
| 9 | CÓDIGO DE LA CUENTA CONTABLE | 35 | Consulta |
| 10 | TIPO DE COMPROBANTE DE PAGO O DOCUMENTO | 48 | Consulta |
| 11 | CÓDIGO DE LA ADUANA | 30 | Consulta |
| 12 | TIPO DE OPERACIÓN | 17 | Consulta |

## Verificación y puesta en producción

1. Con Python y `xlrd==2.0.2`, ejecutar `python scripts/extraer_tablas_sunat.py "<carpeta de los dos XLS>" --check`. El archivo `shared/tablasSunat.json` incluye la huella SHA-256 de cada fuente. Revisar las diferencias y las restricciones de cada libro antes de reemplazarlo con una edición posterior.
2. Ejecutar `node --import tsx server/tests/test_tablas_sunat.ts`. Las pruebas de PostgreSQL para matriz contable, reportes, normativa y bases por empresa requieren bases de prueba aisladas. Las pruebas del visor y los selectores usan Chromium.
3. Actualizar juntos el servidor y el cliente. Aplicar la migración registrada `schema_clasificacion_compras.sql` a las bases de empresa mediante el migrador del sistema. Agrega una columna opcional sin reclasificar documentos existentes.
4. Antes de presentar, revisar los documentos previos y contrastar los archivos de cada período con el validador oficial vigente. No se ha realizado una presentación a SUNAT.

## Referencias de contraste

- [R.S. 234-2006/SUNAT](https://www.sunat.gob.pe/legislacion/superin/2006/234.htm)
- [Anexo 3 del PLE](https://www.sunat.gob.pe/legislacion/superin/2015/anexo3-rs169-2015.pdf)
- [Estructura del formato 8.2](https://www.sunat.gob.pe/legislacion/superin/2015/anexo2-361-2015.pdf#page=3)
- [Códigos de países](https://www.sunat.gob.pe/pdt/pdtModulos/independientes/p695/CodPais.htm)
- [Anexos de SIRE](https://www.sunat.gob.pe/legislacion/superin/2021/anexo-112-2021.pdf#page=13)
