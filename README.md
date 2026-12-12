# ATLOB ERP

Sistema contable de escritorio y servidor para el estudio. El [índice de documentación](docs/README.md) reúne las guías, y el [plan vigente](docs/engineering/PLAN_IMPLEMENTACION.md) establece el orden de implementación y las pruebas obligatorias.

| Carpeta o archivo | Uso |
|---|---|
| src/ | Interfaz y cliente de API |
| server/ y server.ts | API, servicios, almacenamiento, migraciones y pruebas |
| desktop/ | Aplicación de escritorio y empaquetado |
| scripts/ | Operación, instalación y verificación |
| public/ | Recursos públicos de la interfaz |
| docs/ | Guías activas, informes y archivo histórico |
| storage/ | Datos operativos, certificados y respaldos locales; conservar |
| build/, dist/ y release/ | Verificaciones, compilaciones y entregas; conservar mientras estén en uso |
| node_modules/ | Dependencias de la instalación local |
| .env y otras configuraciones locales | Conexiones y secretos privados, excluidos de Git |
| package.json y package-lock.json | Comandos y dependencias reproducibles con npm |

Para desarrollar se usan npm ci, npm run dev y npm run desktop:dev según la guía de instalación. npm run lint comprueba los tipos; npm test ejecuta las suites aisladas; npm run verify incluye PostgreSQL real y requiere un entorno de pruebas configurado. No debe apuntarse una prueba a una base de clientes.

La [organización del 11 de diciembre](docs/_archivo/organizacion-2026-12-11/README.md) conserva los materiales históricos y registra sus rutas y hashes. Los respaldos y el catálogo PCGE que permanecen en la raíz no son archivos temporales para borrar.
