"""Genera el Word editable desde la fuente Markdown del manual.

El PDF se exporta desde Word para conservar la paginación del documento final.
No consulta bases de empresas ni modifica el programa.
"""
from pathlib import Path
import re
from docx import Document
from docx.shared import Mm, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.style import WD_STYLE_TYPE
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.opc.constants import RELATIONSHIP_TYPE as RT

ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / "MANUAL_USO.md"
TARGET = ROOT / "MANUAL_USO.docx"
FONT = "Arial Narrow"


def font(style, size, bold=False):
    style.font.name = FONT
    style.font.size = Pt(size)
    style.font.bold = bold
    style.font.color.rgb = RGBColor(0, 0, 0)
    rf = style.element.get_or_add_rPr().get_or_add_rFonts()
    for k in ("ascii", "hAnsi", "eastAsia", "cs"):
        rf.set(qn("w:" + k), FONT)
    for k in ("asciiTheme", "hAnsiTheme", "eastAsiaTheme", "cstheme"):
        rf.attrib.pop(qn("w:" + k), None)


def field(p, instruction, placeholder=""):
    r = p.add_run()
    a = OxmlElement("w:fldChar")
    a.set(qn("w:fldCharType"), "begin")
    b = OxmlElement("w:instrText")
    b.set(qn("xml:space"), "preserve")
    b.text = " " + instruction + " "
    c = OxmlElement("w:fldChar")
    c.set(qn("w:fldCharType"), "separate")
    t = OxmlElement("w:t")
    t.text = placeholder
    d = OxmlElement("w:fldChar")
    d.set(qn("w:fldCharType"), "end")
    for el in (a, b, c, t, d):
        r._r.append(el)


def hyperlink(p, label, target):
    h = OxmlElement("w:hyperlink")
    h.set(qn("r:id"), p.part.relate_to(target, RT.HYPERLINK, is_external=True))
    r = OxmlElement("w:r")
    props = OxmlElement("w:rPr")
    fonts = OxmlElement("w:rFonts")
    fonts.set(qn("w:ascii"), FONT)
    fonts.set(qn("w:hAnsi"), FONT)
    props.append(fonts)
    underline = OxmlElement("w:u")
    underline.set(qn("w:val"), "single")
    props.append(underline)
    color = OxmlElement("w:color")
    color.set(qn("w:val"), "000000")
    props.append(color)
    r.append(props)
    t = OxmlElement("w:t")
    t.text = label
    r.append(t)
    h.append(r)
    p._p.append(h)


def inline(p, text):
    pattern = r"(\[[^\]]+\]\(https?://[^)]+\)|\*\*[^*]+\*\*|`[^`]+`)"
    for token in re.split(pattern, text):
        m = re.fullmatch(r"\[([^\]]+)\]\((https?://[^)]+)\)", token)
        if m:
            hyperlink(p, m.group(1), m.group(2))
        elif token.startswith("**") and token.endswith("**"):
            p.add_run(token[2:-2]).bold = True
        elif token.startswith("`") and token.endswith("`"):
            p.add_run(token[1:-1]).bold = True
        else:
            p.add_run(token)


def restart_number(doc):
    numbering = doc.part.numbering_part.element
    ids = [int(n.get(qn("w:abstractNumId"))) for n in numbering.findall(qn("w:abstractNum"))]
    aid = max(ids, default=0) + 1
    abstract = OxmlElement("w:abstractNum")
    abstract.set(qn("w:abstractNumId"), str(aid))
    lvl = OxmlElement("w:lvl")
    lvl.set(qn("w:ilvl"), "0")
    for tag, val in (("start", "1"), ("numFmt", "decimal"), ("lvlText", "%1."), ("lvlJc", "left")):
        x = OxmlElement("w:" + tag)
        x.set(qn("w:val"), val)
        lvl.append(x)
    abstract.append(lvl)
    first_num = numbering.find(qn("w:num"))
    if first_num is None:
        numbering.append(abstract)
    else:
        first_num.addprevious(abstract)
    num = numbering.add_num(aid)
    override = OxmlElement("w:lvlOverride")
    override.set(qn("w:ilvl"), "0")
    start = OxmlElement("w:startOverride")
    start.set(qn("w:val"), "1")
    override.append(start)
    num.append(override)
    return num.numId


def set_num(p, num_id):
    props = p._p.get_or_add_pPr().get_or_add_numPr()
    props.get_or_add_ilvl().val = 0
    props.get_or_add_numId().val = num_id


def table(doc, lines):
    rows = [[c.strip() for c in line.strip().strip("|").split("|")] for line in lines]
    rows = [r for r in rows if not all(re.fullmatch(r":?-+:?", c.replace(" ", "")) for c in r)]
    n = len(rows[0])
    t = doc.add_table(rows=0, cols=n)
    t.autofit = False
    widths = [80, 20, 74] if n == 3 else [58, 116] if n == 2 else [174 / n] * n
    for col, width in zip(t.columns, widths):
        col.width = Mm(width)
    borders = OxmlElement("w:tblBorders")
    for name in ("top", "left", "bottom", "right", "insideH", "insideV"):
        edge = OxmlElement("w:" + name)
        edge.set(qn("w:val"), "nil")
        borders.append(edge)
    t._tbl.tblPr.append(borders)
    for i, data in enumerate(rows):
        row = t.add_row()
        prop = row._tr.get_or_add_trPr()
        prop.append(OxmlElement("w:cantSplit"))
        if i == 0:
            prop.append(OxmlElement("w:tblHeader"))
        for cell, value, width in zip(row.cells, data, widths):
            cell.width = Mm(width)
            p = cell.paragraphs[0]
            p.paragraph_format.space_after = Pt(4)
            p.paragraph_format.space_before = Pt(3)
            p.paragraph_format.keep_with_next = i == 0
            inline(p, value)
            if i == 0:
                for run in p.runs:
                    run.bold = True
                cb = OxmlElement("w:tcBorders")
                edge = OxmlElement("w:bottom")
                for key, val in (("val", "single"), ("sz", "6"), ("color", "000000")):
                    edge.set(qn("w:" + key), val)
                cb.append(edge)
                cell._tc.get_or_add_tcPr().append(cb)
    doc.add_paragraph().paragraph_format.space_after = Pt(0)


def main():
    doc = Document()
    section = doc.sections[0]
    section.page_width, section.page_height = Mm(210), Mm(297)
    section.left_margin = section.right_margin = Mm(18)
    section.top_margin = Mm(18)
    section.bottom_margin = Mm(17)
    section.header_distance = section.footer_distance = Mm(8)
    section.different_first_page_header_footer = True
    for name in ("Normal", "Body Text", "List Number", "List Bullet", "Caption", "Header", "Footer"):
        font(doc.styles[name], 10)
    normal = doc.styles["Normal"].paragraph_format
    normal.line_spacing = 1.06
    normal.space_after = Pt(5)
    normal.widow_control = True
    for name, size in (("Title", 19), ("Heading 1", 14), ("Heading 2", 11.5), ("Heading 3", 10.5)):
        st = doc.styles[name]
        font(st, size, True)
        st.paragraph_format.keep_with_next = True
        st.paragraph_format.space_before = Pt(10)
        st.paragraph_format.space_after = Pt(6)
    for name in ("TOC 1", "TOC 2"):
        st = doc.styles[name] if name in doc.styles else doc.styles.add_style(name, WD_STYLE_TYPE.PARAGRAPH)
        st.base_style = doc.styles["Normal"]
        font(st, 10, name == "TOC 1")
        st.paragraph_format.space_after = Pt(2)
        st.paragraph_format.keep_with_next = False
    for name in ("Hyperlink", "FollowedHyperlink"):
        st = doc.styles[name] if name in doc.styles else doc.styles.add_style(name, WD_STYLE_TYPE.CHARACTER)
        font(st, 10)
    doc.styles["Heading 1"].paragraph_format.page_break_before = True
    for name in ("List Number", "List Bullet"):
        doc.styles[name].paragraph_format.left_indent = Mm(6)
        doc.styles[name].paragraph_format.first_line_indent = Mm(-5)
        doc.styles[name].paragraph_format.space_after = Pt(3)
    for border in doc.styles["Title"].element.xpath("./w:pPr/w:pBdr/w:bottom"):
        border.set(qn("w:val"), "nil")
    for name in ("Header", "Footer"):
        font(doc.styles[name], 8)
    header = section.header.paragraphs[0]
    header.text = "Manual de uso del sistema, versión 2.0.3"
    footer = section.footer.paragraphs[0]
    footer.alignment = WD_ALIGN_PARAGRAPH.CENTER
    footer.add_run("Página ")
    field(footer, "PAGE")
    footer.add_run(" de ")
    field(footer, "NUMPAGES")
    settings = doc.settings.element
    update = OxmlElement("w:updateFields")
    update.set(qn("w:val"), "true")
    settings.append(update)
    doc.core_properties.title = "Manual de uso del sistema"
    doc.core_properties.subject = "Operación de la versión 2.0.3"
    doc.core_properties.author = "Equipo del sistema"
    doc.core_properties.keywords = "manual, contabilidad, planilla, reportes, recuperación"
    lines = SOURCE.read_text(encoding="utf-8").splitlines()
    i = 0
    toc_done = False
    num_id = None
    previous_list = False
    while i < len(lines):
        line = lines[i].strip()
        if not line or line.startswith("<!--"):
            if not line:
                previous_list = False
            i += 1
            continue
        if line.startswith("|"):
            block = []
            while i < len(lines) and lines[i].strip().startswith("|"):
                block.append(lines[i])
                i += 1
            table(doc, block)
            previous_list = False
            continue
        if line.startswith("# "):
            p = doc.add_paragraph(line[2:], "Title")
            p.paragraph_format.space_before = Pt(60)
        elif line.startswith("## "):
            if not toc_done:
                p = doc.add_paragraph("Contenido", "Title")
                p.paragraph_format.page_break_before = True
                field(doc.add_paragraph(), 'TOC \\o "1-2" \\h \\z \\u', "Actualizar el índice en Word.")
                toc_done = True
            doc.add_paragraph(line[3:], "Heading 1")
        elif line.startswith("### "):
            doc.add_paragraph(line[4:], "Heading 2")
        elif re.match(r"\d+\. ", line):
            p = doc.add_paragraph(style="List Number")
            if not previous_list:
                num_id = restart_number(doc)
            set_num(p, num_id)
            inline(p, re.sub(r"^\d+\. ", "", line))
            previous_list = True
            i += 1
            continue
        elif line.startswith("- "):
            inline(doc.add_paragraph(style="List Bullet"), line[2:])
        else:
            inline(doc.add_paragraph(), line)
        previous_list = False
        i += 1
    doc.save(TARGET)
    print(TARGET)


if __name__ == "__main__":
    main()
