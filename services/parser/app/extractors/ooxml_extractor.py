"""Deep OOXML (.docx) extractor producing a style-preserving Canonical IR.

Handles real-world Vietnamese exam quirks observed in fixtures:
- Both DrawingML (<w:drawing><a:blip>) and legacy VML (<w:pict><v:imagedata>) images
- Embedded OLE objects (MathType Equation.DSMT4, ChemDraw) paired with preview images
- Inline Word OMML equations (<m:oMath>) converted to LaTeX
- Exact DOM order of text runs, <w:tab/>, <w:br/>, images, and equations
- Highlight, shading, color, underline, bold, italic, superscript, subscript
- Borderless option tables, 5x3 True/False tables, layout tables, data tables
"""
from __future__ import annotations

import base64
import hashlib
import mimetypes
import os
import posixpath
import unicodedata
import zipfile
from collections import Counter
from typing import Optional

from lxml import etree

from .omml_to_latex import omml_to_latex
from ..schemas import BlockIR, ContentSegment, MediaAsset, TableCellIR, TableIR

W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
M_NS = "http://schemas.openxmlformats.org/officeDocument/2006/math"
A_NS = "http://schemas.openxmlformats.org/drawingml/2006/main"
R_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
V_NS = "urn:schemas-microsoft-com:vml"
O_NS = "urn:schemas-microsoft-com:office:office"
PKG_REL_NS = "http://schemas.openxmlformats.org/package/2006/relationships"


def _local(tag: str) -> str:
    return tag.split("}", 1)[-1] if "}" in tag else tag


def _w(attr: str) -> str:
    return f"{{{W_NS}}}{attr}"


def _r(attr: str) -> str:
    return f"{{{R_NS}}}{attr}"


def _is_truthy_toggle(el: Optional[etree._Element]) -> bool:
    if el is None:
        return False
    val = el.attrib.get(_w("val"))
    if val is None:
        return True
    return val.lower() not in ("0", "false", "off", "none")


def _extract_run_style(rpr: Optional[etree._Element]) -> dict:
    style = {
        "bold": False,
        "italic": False,
        "underline": False,
        "highlight": None,
        "color": None,
        "shading": None,
        "superscript": False,
        "subscript": False,
    }
    if rpr is None:
        return style

    style["bold"] = _is_truthy_toggle(rpr.find(f"{{{W_NS}}}b"))
    style["italic"] = _is_truthy_toggle(rpr.find(f"{{{W_NS}}}i"))

    u_el = rpr.find(f"{{{W_NS}}}u")
    if u_el is not None:
        uv = (u_el.attrib.get(_w("val")) or "single").lower()
        if uv != "none":
            style["underline"] = True

    hl_el = rpr.find(f"{{{W_NS}}}highlight")
    if hl_el is not None:
        hv = (hl_el.attrib.get(_w("val")) or "").lower()
        if hv and hv != "none":
            style["highlight"] = hv

    col_el = rpr.find(f"{{{W_NS}}}color")
    if col_el is not None:
        cv = (col_el.attrib.get(_w("val")) or "").upper()
        if cv and cv not in ("AUTO", "000000", "NONE"):
            style["color"] = cv

    shd_el = rpr.find(f"{{{W_NS}}}shd")
    if shd_el is not None:
        fv = (shd_el.attrib.get(_w("fill")) or "").upper()
        if fv and fv not in ("AUTO", "FFFFFF", "NONE", "000000"):
            style["shading"] = fv

    va_el = rpr.find(f"{{{W_NS}}}vertAlign")
    if va_el is not None:
        vv = (va_el.attrib.get(_w("val")) or "").lower()
        if vv == "superscript":
            style["superscript"] = True
        elif vv == "subscript":
            style["subscript"] = True

    return style


def _load_rels(z: zipfile.ZipFile) -> dict[str, dict[str, str]]:
    rels: dict[str, dict[str, str]] = {}
    rels_path = "word/_rels/document.xml.rels"
    if rels_path not in z.namelist():
        return rels
    root = etree.fromstring(z.read(rels_path))
    for rel in root.findall(f"{{{PKG_REL_NS}}}Relationship"):
        rid = rel.attrib.get("Id", "")
        target = rel.attrib.get("Target", "")
        rtype = rel.attrib.get("Type", "")
        if rid and target:
            norm = target.lstrip("/")
            if not norm.startswith("word/"):
                norm = posixpath.normpath(posixpath.join("word", norm))
            rels[rid] = {"target": norm, "type": rtype}
    return rels


def _is_red_color(hex_color: Optional[str]) -> bool:
    if not hex_color or len(hex_color) != 6:
        return False
    try:
        r = int(hex_color[0:2], 16)
        g = int(hex_color[2:4], 16)
        b = int(hex_color[4:6], 16)
        return r >= 150 and g <= 100 and b <= 100 and (r - max(g, b)) >= 60
    except ValueError:
        return False


import re

_INLINE_LATEX_RE = re.compile(
    r"(\$\$(.+?)\$\$|\\\[(.+?)\\\]|\\\((.+?)\\\)|(?<!\\)\$([^\s$](?:[^$\n]*?[^\s$])?)\$)",
    re.DOTALL,
)


def _split_inline_latex_segments(segs: list[ContentSegment]) -> list[ContentSegment]:
    """Convert raw LaTeX delimiters ($...$, $$...$$, \\(...\\), \\[...\\]) inside text runs into math segments."""
    out: list[ContentSegment] = []
    for seg in segs:
        if seg.kind != "text" or ("$" not in seg.text and "\\(" not in seg.text and "\\[" not in seg.text):
            out.append(seg)
            continue
        pos = 0
        txt = seg.text
        matched_any = False
        for m in _INLINE_LATEX_RE.finditer(txt):
            latex = (m.group(2) or m.group(3) or m.group(4) or m.group(5) or "").strip()
            if not latex:
                continue
            # Avoid false positives on currency like "$5 and $10"
            if m.group(5) is not None and re.fullmatch(r"\d+(?:[.,]\d+)?", latex):
                continue
            matched_any = True
            if m.start() > pos:
                c = seg.model_copy()
                c.text = txt[pos : m.start()]
                out.append(c)
            out.append(ContentSegment(kind="math", text=latex, latex=latex))
            pos = m.end()
        if not matched_any:
            out.append(seg)
        elif pos < len(txt):
            c = seg.model_copy()
            c.text = txt[pos:]
            out.append(c)
    return out


def _dedupe_adjacent_images(segs: list[ContentSegment]) -> list[ContentSegment]:
    """Remove duplicate consecutive image nodes pointing to the exact same image_id
    (observed in real Word docs e.g. ÔN TẬP TIN Câu 5 where rId12 is embedded twice in a row).
    """
    out: list[ContentSegment] = []
    for seg in segs:
        if (
            seg.kind == "image"
            and seg.image_id
            and out
            and out[-1].kind == "image"
            and out[-1].image_id == seg.image_id
        ):
            continue
        out.append(seg)
    return out


def _merge_adjacent_text_segments(segs: list[ContentSegment]) -> list[ContentSegment]:
    if not segs:
        return segs
    out: list[ContentSegment] = []
    for seg in segs:
        if (
            out
            and seg.kind == "text"
            and out[-1].kind == "text"
            and out[-1].bold == seg.bold
            and out[-1].italic == seg.italic
            and out[-1].underline == seg.underline
            and out[-1].highlight == seg.highlight
            and out[-1].color == seg.color
            and out[-1].shading == seg.shading
            and out[-1].superscript == seg.superscript
            and out[-1].subscript == seg.subscript
        ):
            out[-1].text += seg.text
        else:
            out.append(seg)
    return _dedupe_adjacent_images(_split_inline_latex_segments(out))


class DocxExtractor:
    def __init__(
        self,
        file_bytes: bytes,
        media_out_dir: Optional[str] = None,
        media_url_prefix: Optional[str] = None,
        embed_small_png_data_url: bool = False,
    ):
        self.file_bytes = file_bytes
        self.file_hash = hashlib.sha256(file_bytes).hexdigest()
        self.media_out_dir = media_out_dir
        self.media_url_prefix = media_url_prefix
        self.embed_small_png_data_url = embed_small_png_data_url
        self.rels: dict[str, dict[str, str]] = {}
        self.media_by_zip_path: dict[str, MediaAsset] = {}
        self.media_assets: list[MediaAsset] = []
        self.ole_summary: Counter[str] = Counter()
        self._img_counter = 0
        self._block_counter = 0

    def _next_block_id(self) -> str:
        self._block_counter += 1
        return f"b_{self._block_counter:04d}"

    def _register_media(self, z: zipfile.ZipFile, rel_id: str, ole_prog_id: Optional[str] = None) -> Optional[MediaAsset]:
        info = self.rels.get(rel_id)
        if not info:
            return None
        zip_path = info["target"]
        if zip_path not in z.namelist():
            return None
        if zip_path in self.media_by_zip_path:
            asset = self.media_by_zip_path[zip_path]
            if ole_prog_id and not asset.ole_prog_id:
                asset.ole_prog_id = ole_prog_id
            return asset

        self._img_counter += 1
        image_id = f"img_{self._img_counter:03d}"
        ext = os.path.splitext(zip_path)[1].lower() or ".bin"
        filename = f"{image_id}{ext}"
        mime, _ = mimetypes.guess_type(filename)
        if ext == ".wmf":
            mime = "image/x-wmf"
        elif ext == ".emf":
            mime = "image/x-emf"
        mime = mime or "application/octet-stream"

        raw = z.read(zip_path)
        if self.media_out_dir:
            os.makedirs(self.media_out_dir, exist_ok=True)
            out_path = os.path.join(self.media_out_dir, filename)
            with open(out_path, "wb") as f:
                f.write(raw)

        is_legacy = ext in (".wmf", ".emf")
        data_url = None
        if self.embed_small_png_data_url and not is_legacy and len(raw) <= 250_000:
            data_url = f"data:{mime};base64,{base64.b64encode(raw).decode('ascii')}"

        asset = MediaAsset(
            image_id=image_id,
            filename=filename,
            ext=ext,
            mime_type=mime,
            rel_path=filename,
            is_vector_legacy=is_legacy,
            ole_prog_id=ole_prog_id,
            needs_conversion=is_legacy,
            data_url=data_url,
        )
        self.media_by_zip_path[zip_path] = asset
        self.media_assets.append(asset)
        return asset

    def _image_url_for(self, asset: MediaAsset) -> Optional[str]:
        if self.media_url_prefix:
            return f"{self.media_url_prefix.rstrip('/')}/{asset.filename}"
        return asset.data_url

    def _extract_inline_from_element(
        self,
        el: etree._Element,
        z: zipfile.ZipFile,
        inherited_style: Optional[dict] = None,
    ) -> list[ContentSegment]:
        segs: list[ContentSegment] = []
        tag = _local(el.tag)

        if tag in ("pPr", "rPr", "sectPr", "bookmarkStart", "bookmarkEnd", "proofErr", "lastRenderedPageBreak"):
            return segs

        if tag in ("oMath", "oMathPara"):
            latex = omml_to_latex(el)
            if latex:
                segs.append(ContentSegment(kind="math", text=latex, latex=latex))
            return segs

        if tag == "hyperlink" or tag == "smartTag" or tag == "sdtContent" or tag == "ins":
            for child in el:
                segs.extend(self._extract_inline_from_element(child, z, inherited_style))
            return segs

        if tag == "del":
            return segs

        if tag == "r":
            rpr = el.find(f"{{{W_NS}}}rPr")
            style = _extract_run_style(rpr)
            for child in el:
                ctag = _local(child.tag)
                if ctag == "rPr":
                    continue
                elif ctag == "t" and child.text:
                    segs.append(ContentSegment(kind="text", text=unicodedata.normalize("NFC", child.text), **style))
                elif ctag == "tab":
                    segs.append(ContentSegment(kind="tab", text="\t", **style))
                elif ctag in ("br", "cr"):
                    segs.append(ContentSegment(kind="br", text="\n", **style))
                elif ctag == "drawing":
                    for blip in child.findall(f".//{{{A_NS}}}blip"):
                        rid = blip.attrib.get(_r("embed")) or blip.attrib.get(_r("link"))
                        if rid:
                            asset = self._register_media(z, rid)
                            if asset:
                                segs.append(
                                    ContentSegment(
                                        kind="image",
                                        image_id=asset.image_id,
                                        image_url=self._image_url_for(asset),
                                        **style,
                                    )
                                )
                elif ctag == "pict":
                    for imd in child.findall(f".//{{{V_NS}}}imagedata"):
                        rid = imd.attrib.get(_r("id")) or imd.attrib.get(_r("href"))
                        if rid:
                            asset = self._register_media(z, rid)
                            if asset:
                                segs.append(
                                    ContentSegment(
                                        kind="image",
                                        image_id=asset.image_id,
                                        image_url=self._image_url_for(asset),
                                        **style,
                                    )
                                )
                elif ctag == "object":
                    ole_el = child.find(f".//{{{O_NS}}}OLEObject")
                    prog_id = ole_el.attrib.get("ProgID", "") if ole_el is not None else ""
                    if prog_id:
                        self.ole_summary[prog_id] += 1
                    imds = child.findall(f".//{{{V_NS}}}imagedata")
                    added = False
                    for imd in imds:
                        rid = imd.attrib.get(_r("id"))
                        if rid:
                            asset = self._register_media(z, rid, ole_prog_id=prog_id or None)
                            if asset:
                                segs.append(
                                    ContentSegment(
                                        kind="image",
                                        image_id=asset.image_id,
                                        image_url=self._image_url_for(asset),
                                        is_ole=bool(ole_el is not None),
                                        ole_prog_id=prog_id or None,
                                        **style,
                                    )
                                )
                                added = True
                    if not added and ole_el is not None:
                        segs.append(
                            ContentSegment(
                                kind="image",
                                text=f"[OLE:{prog_id or 'Equation'}]",
                                is_ole=True,
                                ole_prog_id=prog_id or None,
                                **style,
                            )
                        )
                elif ctag in ("oMath", "oMathPara"):
                    latex = omml_to_latex(child)
                    if latex:
                        segs.append(ContentSegment(kind="math", text=latex, latex=latex))
            return segs

        if tag == "object":
            ole_el = el.find(f".//{{{O_NS}}}OLEObject")
            prog_id = ole_el.attrib.get("ProgID", "") if ole_el is not None else ""
            if prog_id:
                self.ole_summary[prog_id] += 1
            for imd in el.findall(f".//{{{V_NS}}}imagedata"):
                rid = imd.attrib.get(_r("id"))
                if rid:
                    asset = self._register_media(z, rid, ole_prog_id=prog_id or None)
                    if asset:
                        segs.append(
                            ContentSegment(
                                kind="image",
                                image_id=asset.image_id,
                                image_url=self._image_url_for(asset),
                                is_ole=True,
                                ole_prog_id=prog_id or None,
                            )
                        )
            return segs

        # Fallback for unexpected wrapper elements (e.g., sdt, alternateContent Choice)
        if tag == "AlternateContent":
            choice = el.find("{http://schemas.openxmlformats.org/markup-compatibility/2006}Choice")
            fallback = el.find("{http://schemas.openxmlformats.org/markup-compatibility/2006}Fallback")
            target = choice if choice is not None else fallback
            if target is not None:
                for child in target:
                    segs.extend(self._extract_inline_from_element(child, z, inherited_style))
            return segs

        for child in el:
            segs.extend(self._extract_inline_from_element(child, z, inherited_style))
        return segs

    def _extract_paragraph_segments(self, p_el: etree._Element, z: zipfile.ZipFile) -> tuple[list[ContentSegment], dict]:
        ppr = p_el.find(f"{{{W_NS}}}pPr")
        meta = {
            "has_numpr": False,
            "num_id": None,
            "ilvl": None,
            "para_shading": None,
        }
        if ppr is not None:
            numpr = ppr.find(f"{{{W_NS}}}numPr")
            if numpr is not None:
                meta["has_numpr"] = True
                nid = numpr.find(f"{{{W_NS}}}numId")
                ilv = numpr.find(f"{{{W_NS}}}ilvl")
                meta["num_id"] = nid.attrib.get(_w("val")) if nid is not None else None
                meta["ilvl"] = ilv.attrib.get(_w("val")) if ilv is not None else None
            shd = ppr.find(f"{{{W_NS}}}shd")
            if shd is not None:
                fv = (shd.attrib.get(_w("fill")) or "").upper()
                if fv and fv not in ("AUTO", "FFFFFF", "NONE"):
                    meta["para_shading"] = fv

        segs: list[ContentSegment] = []
        for child in p_el:
            segs.extend(self._extract_inline_from_element(child, z))
        segs = _merge_adjacent_text_segments(segs)
        return segs, meta

    @staticmethod
    def _segments_to_plain_text(segs: list[ContentSegment]) -> str:
        parts = []
        for s in segs:
            if s.kind == "text":
                parts.append(s.text)
            elif s.kind == "tab":
                parts.append("\t")
            elif s.kind == "br":
                parts.append("\n")
            elif s.kind == "math":
                parts.append(f"${s.latex}$")
        return "".join(parts)

    def _extract_table(self, tbl_el: etree._Element, z: zipfile.ZipFile) -> TableIR:
        block_id = self._next_block_id()
        rows_ir: list[list[TableCellIR]] = []
        max_cols = 0

        for tr in tbl_el.findall(f"{{{W_NS}}}tr"):
            row_cells: list[TableCellIR] = []
            for tc in tr.findall(f"{{{W_NS}}}tc"):
                tcpr = tc.find(f"{{{W_NS}}}tcPr")
                colspan = 1
                rowspan = 1
                cell_shd = None
                if tcpr is not None:
                    gs = tcpr.find(f"{{{W_NS}}}gridSpan")
                    if gs is not None:
                        try:
                            colspan = max(1, int(gs.attrib.get(_w("val"), "1")))
                        except ValueError:
                            colspan = 1
                    shd = tcpr.find(f"{{{W_NS}}}shd")
                    if shd is not None:
                        fv = (shd.attrib.get(_w("fill")) or "").upper()
                        if fv and fv not in ("AUTO", "FFFFFF", "NONE"):
                            cell_shd = fv

                p_segs_list: list[list[ContentSegment]] = []
                all_segs: list[ContentSegment] = []
                p_texts: list[str] = []
                for p in tc.findall(f"{{{W_NS}}}p"):
                    psegs, _ = self._extract_paragraph_segments(p, z)
                    ptxt = self._segments_to_plain_text(psegs).strip()
                    has_img = any(s.kind == "image" for s in psegs)
                    if ptxt or has_img:
                        p_segs_list.append(psegs)
                        if all_segs:
                            all_segs.append(ContentSegment(kind="br", text="\n"))
                        all_segs.extend(psegs)
                        p_texts.append(ptxt)

                hl_vals = [s.highlight for s in all_segs if s.highlight]
                cell_hl = hl_vals[0] if hl_vals else None
                has_u = any(s.underline for s in all_segs if s.text.strip())
                has_red = any(_is_red_color(s.color) for s in all_segs if s.text.strip())
                has_img = any(s.kind == "image" for s in all_segs)

                row_cells.append(
                    TableCellIR(
                        text="\n".join(p_texts).strip(),
                        segments=all_segs,
                        paragraphs=p_segs_list,
                        colspan=colspan,
                        rowspan=rowspan,
                        highlight=cell_hl,
                        shading=cell_shd,
                        has_underline=has_u,
                        has_red_color=has_red,
                        has_image=has_img,
                    )
                )
            max_cols = max(max_cols, sum(c.colspan for c in row_cells))
            rows_ir.append(row_cells)

        return TableIR(
            block_id=block_id,
            rows=rows_ir,
            num_rows=len(rows_ir),
            num_cols=max_cols,
        )

    def extract(self) -> tuple[list[BlockIR], list[MediaAsset], dict[str, int]]:
        import io

        blocks: list[BlockIR] = []
        with zipfile.ZipFile(io.BytesIO(self.file_bytes), "r") as z:
            self.rels = _load_rels(z)
            doc_bytes = z.read("word/document.xml")
            root = etree.fromstring(doc_bytes)
            body = root.find(f"{{{W_NS}}}body")
            if body is None:
                return blocks, self.media_assets, dict(self.ole_summary)

            for child in body:
                tag = _local(child.tag)
                if tag == "p":
                    segs, meta = self._extract_paragraph_segments(child, z)
                    text = self._segments_to_plain_text(segs)
                    has_media = any(s.kind in ("image", "math") for s in segs)
                    if not text.strip() and not has_media:
                        continue
                    blocks.append(
                        BlockIR(
                            block_id=self._next_block_id(),
                            kind="paragraph",
                            text=text,
                            segments=segs,
                            **meta,
                        )
                    )
                elif tag == "tbl":
                    tbl = self._extract_table(child, z)
                    blocks.append(
                        BlockIR(
                            block_id=tbl.block_id,
                            kind="table",
                            text="",
                            table=tbl,
                        )
                    )

        return blocks, self.media_assets, dict(self.ole_summary)
