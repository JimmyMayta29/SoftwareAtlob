"""Comprueba cobertura del menú y estructura de la edición documental."""
from pathlib import Path
import hashlib
import json
import re
import subprocess
import unicodedata
import zipfile
from docx import Document
from docx.oxml.ns import qn
from pypdf import PdfReader
from pypdf.generic import ContentStream

BASE = Path(__file__).resolve().parent
PROJECT = BASE.parents[1]


def normalize(text):
    return re.sub(r"\s+", " ", unicodedata.normalize("NFKC", text)).strip()


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest().upper()


def main():
    result = subprocess.run(
        ["node", "--import", "tsx", "--input-type=module", "-e",
         "import {obtenerItemsHojaMenu} from './src/types/menu.ts';process.stdout.write(JSON.stringify(obtenerItemsHojaMenu()));"],
        cwd=PROJECT, check=True, capture_output=True, encoding="utf-8")
    menu = json.loads(result.stdout)
    source = (BASE / "MANUAL_USO.md").read_text(encoding="utf-8")
    groups = re.findall(r"<!-- opciones: (.*?) -->", source)
    covered = [x for group in groups for x in group.split(",")]
    assert len(covered) == len(set(covered)), "Opciones documentadas más de una vez"
    assert set(covered) == {x["id"] for x in menu}, "Cobertura incompleta o desactualizada"
    assert all("| " + x["rutaCompleta"] + " |" in source for x in menu), "Matriz incompleta"
    word = Document(BASE / "MANUAL_USO.docx")
    xml = word.element.xml
    assert 'TOC ' in xml, "Falta índice nativo"
    assert xml.count("<w:numPr>") > 100, "Faltan listas numeradas nativas"
    assert xml.count("<w:tblHeader") >= 5, "Faltan encabezados repetibles de tablas"
    numbering = word.part.numbering_part.element
    definitions = {int(n.get(qn("w:numId"))): n for n in numbering.findall(qn("w:num"))}
    abstractas = {int(n.get(qn("w:abstractNumId"))): n for n in numbering.findall(qn("w:abstractNum"))}
    lists = [p for p in word.paragraphs if p.style.name == "List Number"]
    list_ids = {p._p.pPr.numPr.numId.val for p in lists}
    for list_id in list_ids:
        start = definitions[list_id].find(qn("w:lvlOverride") + "/" + qn("w:startOverride"))
        if start is None:
            abstract_id = int(definitions[list_id].find(qn("w:abstractNumId")).get(qn("w:val")))
            nivel = abstractas[abstract_id].find(qn("w:lvl") + "[@" + qn("w:ilvl") + "='0']")
            start = nivel.find(qn("w:start")) if nivel is not None else None
        assert start is not None and start.get(qn("w:val")) == "1", "Lista sin inicio definido en 1"
    iniciadas, anterior = set(), None
    for parrafo in word.paragraphs:
        actual = parrafo._p.pPr.numPr.numId.val if parrafo.style.name == "List Number" else None
        if actual is not None and actual != anterior:
            assert actual not in iniciadas, "Dos procedimientos comparten numeración sin reiniciar"
            iniciadas.add(actual)
        anterior = actual
    assert "Actualizar el índice en Word." not in " ".join(p.text for p in word.paragraphs), "Índice sin actualizar"
    urls = set(re.findall(r"\]\((https?://[^)]+)\)", source))
    word_urls = {rel.target_ref for rel in word.part.rels.values() if rel.reltype.endswith("/hyperlink")}
    assert urls <= word_urls, "Vínculos externos ausentes en Word"
    with zipfile.ZipFile(BASE / "MANUAL_USO.docx") as z:
        assert not any("vbaProject" in n for n in z.namelist()), "No se permiten macros"
    pdf = PdfReader(BASE / "MANUAL_USO.pdf")
    text = normalize(" ".join(p.extract_text() or "" for p in pdf.pages))
    headings = [l.lstrip("# ").strip() for l in source.splitlines() if l.startswith(("## ", "### "))]
    for heading in headings:
        assert normalize(heading) in text, "Título ausente en PDF: " + heading
    assert all(len((p.extract_text() or "").strip()) > 100 for p in pdf.pages), "Página vacía o casi vacía"
    assert "Actualizar el índice en Word." not in text, "Índice PDF sin actualizar"
    pdf_urls = set()
    for page in pdf.pages:
        for ref in page.get("/Annots", []):
            action = ref.get_object().get("/A")
            if action and action.get_object().get("/URI"):
                pdf_urls.add(str(action.get_object()["/URI"]))
    assert urls <= pdf_urls, "Vínculos externos ausentes en PDF"
    fonts, colors = set(), set()
    for p in pdf.pages:
        def visible_font(value, cm, tm, font, size):
            if value.strip():
                fonts.add(str((font or {}).get("/BaseFont", "")))
        p.extract_text(visitor_text=visible_font)
        stream = ContentStream(p.get_contents(), pdf)
        for args, op in stream.operations:
            if op in (b"rg", b"RG"):
                color = tuple(round(float(x), 4) for x in args)
                colors.add(color)
                assert len(set(color)) <= 1, "Color no monocromo: " + str(color)
    assert all("ArialNarrow" in name or "Symbol" in name for name in fonts), "Fuente inesperada: " + str(fonts)
    output = {
        "fecha": "2026-12-31", "versionAplicacion": "1.0.0", "opcionesMenu": len(menu),
        "opcionesDocumentadas": len(covered), "proximas": sum(x["estado"] == "proximamente" for x in menu),
        "paginasPdf": len(pdf.pages), "titulosComprobados": len(headings), "fuentes": sorted(fonts),
        "coloresMonocromos": sorted(colors), "indiceNativo": True, "listasNativas": True,
        "bloquesNumerados": len(list_ids), "reiniciosDeNumeracion": True,
        "vinculosExternosComprobados": len(urls),
        "archivos": {name: {"sha256": sha(BASE / name), "bytes": (BASE / name).stat().st_size}
                     for name in ("MANUAL_USO.md", "MANUAL_USO.docx", "MANUAL_USO.pdf")},
        "alcance": "Verificación documental; la revisión visual se registra por separado. No certifica el despliegue del producto."
    }
    (BASE / "CONTROL_EDICION.json").write_text(json.dumps(output, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(output, ensure_ascii=False))


if __name__ == "__main__":
    main()
