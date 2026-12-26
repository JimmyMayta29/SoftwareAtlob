# Extrae ambos XLS sin ejecutar macros. Uso: python scripts/extraer_tablas_sunat.py CARPETA [--check]
# Requiere xlrd 2.0.2 solo para actualizar los datos de referencia.
import argparse
import hashlib
import json
from pathlib import Path
import re
import xlrd

RAIZ = Path(__file__).resolve().parents[1]
ARCHIVOS = {"PLE": "PLEAnexo3TABLASfinal.xls", "RS234": "234_tablas.xls"}


def valor(libro, hoja, i, j):
    celda = hoja.cell(i, j)
    if celda.ctype == xlrd.XL_CELL_NUMBER:
        assert celda.value.is_integer(), (hoja.name, i, j)
        fmt = libro.format_map[libro.xf_list[celda.xf_index].format_key].format_str
        ancho = len(fmt) if re.fullmatch("0+", fmt) else 0
        return str(int(celda.value)).zfill(ancho)
    assert celda.ctype in (0, 1, 6), (hoja.name, i, j)
    return " ".join(celda.value.split())


def tabla(libro, hoja, fuente, numero):
    filas = []
    for i in range(hoja.nrows):
        campos = [valor(libro, hoja, i, j) for j in range(hoja.ncols)]
        if any(campos):
            filas.append((i + 1, campos))
    titulo = re.sub(r'^TABLA\s+\d+\s*:?\s*', '', filas[0][1][0]).strip('" ')
    datos = {"titulo": titulo, "hoja": hoja.name, "columnas": filas[1][1][2:],
             "grupos": [], "notas": [], "filas": []}
    sector = formato = grupo = ""
    while datos["columnas"] and not datos["columnas"][-1]:
        datos["columnas"].pop()
    for fila, campos in filas[1 if numero == 34 else 2:]:
        codigo, descripcion, *extras = campos
        if numero == 34:
            # El identificador va en la segunda columna y puede repetirse por sector.
            descripcion, codigo = codigo, descripcion
            if not codigo:
                if re.match(r"^0[1-9]\s*-", descripcion):
                    sector, formato, grupo = descripcion, "", ""
                else:
                    grupo = descripcion
                continue
            if codigo.upper() in ("CÓDIGO", "CODIGO"):
                formato, grupo = descripcion, ""
                continue
            assert sector and formato
        if numero == 28 and not codigo:
            grupo = descripcion
            continue
        if numero == 5 and codigo == "Nota:":
            datos["notas"].append(descripcion)
            continue
        if fuente == "RS234" and numero == 10 and not codigo:
            datos["filas"][-1][1] += " " + descripcion
            continue
        assert re.fullmatch("[A-Za-z0-9]+", codigo) and descripcion, (hoja.name, fila, campos)
        contexto = " · ".join(x for x in (sector, formato, grupo) if x)
        if contexto not in datos["grupos"]:
            datos["grupos"].append(contexto)
        while extras and not extras[-1]:
            extras.pop()
        datos["filas"].append([codigo, descripcion, fila, datos["grupos"].index(contexto), *extras])
    return datos


def extraer(directorio):
    fuentes = {}
    for fuente, nombre in ARCHIVOS.items():
        raw = (directorio / nombre).read_bytes()
        libro = xlrd.open_workbook(file_contents=raw, formatting_info=True)
        tablas = {}
        for hoja in libro.sheets():
            if hoja.name == "ANEXO 3":
                continue
            numero = int(hoja.name.strip().removeprefix("TABLA_"))
            assert numero not in tablas
            tablas[numero] = tabla(libro, hoja, fuente, numero)
        fuentes[fuente] = {"archivo": nombre, "sha256": hashlib.sha256(raw).hexdigest(), "tablas": tablas}
        print(fuente, len(tablas), sum(len(t["filas"]) for t in tablas.values()))
    return fuentes


if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("directorio", type=Path)
    cli.add_argument("--check", action="store_true")
    args = cli.parse_args()
    datos = extraer(args.directorio)
    ruta = RAIZ / "shared/tablasSunat.json"
    if args.check:
        assert json.loads(ruta.read_text(encoding="utf-8")) == json.loads(json.dumps(datos))
    else:
        texto = json.dumps(datos, ensure_ascii=False, separators=(",", ":"))
        ruta.write_text(texto.replace("],[", "],\n[") + "\n", encoding="utf-8")
