"""Lightweight pure-Python converter from OOXML Math (<m:oMath>) to LaTeX."""
from __future__ import annotations

from lxml import etree

M_NS = "http://schemas.openxmlformats.org/officeDocument/2006/math"
W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"


def _local(tag: str) -> str:
    return tag.split("}", 1)[-1] if "}" in tag else tag


def _get_val(el: etree._Element | None) -> str:
    if el is None:
        return ""
    return el.attrib.get(f"{{{M_NS}}}val") or el.attrib.get(f"{{{W_NS}}}val") or ""


def _escape_text(s: str) -> str:
    return (
        s.replace("\\", r"\textbackslash ")
        .replace("{", r"\{")
        .replace("}", r"\}")
        .replace("_", r"\_")
        .replace("%", r"\%")
        .replace("#", r"\#")
    )


_SYMBOL_MAP = {
    "×": r"\times ",
    "÷": r"\div ",
    "±": r"\pm ",
    "∓": r"\mp ",
    "≤": r"\le ",
    "≥": r"\ge ",
    "≠": r"\ne ",
    "≈": r"\approx ",
    "≡": r"\equiv ",
    "∞": r"\infty ",
    "→": r"\to ",
    "⇒": r"\Rightarrow ",
    "⇔": r"\Leftrightarrow ",
    "∈": r"\in ",
    "∉": r"\notin ",
    "⊂": r"\subset ",
    "∪": r"\cup ",
    "∩": r"\cap ",
    "∅": r"\emptyset ",
    "°": r"^\circ ",
    "·": r"\cdot ",
    "•": r"\cdot ",
    "∑": r"\sum ",
    "∏": r"\prod ",
    "∫": r"\int ",
    "√": r"\sqrt ",
    "α": r"\alpha ",
    "β": r"\beta ",
    "γ": r"\gamma ",
    "δ": r"\delta ",
    "Δ": r"\Delta ",
    "ε": r"\varepsilon ",
    "θ": r"\theta ",
    "λ": r"\lambda ",
    "μ": r"\mu ",
    "π": r"\pi ",
    "ρ": r"\rho ",
    "σ": r"\sigma ",
    "φ": r"\varphi ",
    "ω": r"\omega ",
    "Ω": r"\Omega ",
}


def _map_chars(text: str) -> str:
    out: list[str] = []
    for ch in text:
        out.append(_SYMBOL_MAP.get(ch, ch))
    return "".join(out)


def _children_latex(el: etree._Element) -> str:
    return "".join(_node_to_latex(c) for c in el)


def _node_to_latex(el: etree._Element | None) -> str:
    if el is None:
        return ""
    tag = _local(el.tag)

    if tag in ("oMath", "oMathPara", "e", "num", "den", "sub", "sup", "deg", "lim"):
        return _children_latex(el)

    if tag == "r":
        t = el.find(f"{{{M_NS}}}t")
        if t is None:
            t = el.find(f"{{{W_NS}}}t")
        if t is None or not t.text:
            return ""
        # Check if normal text style
        rpr = el.find(f"{{{M_NS}}}rPr")
        is_normal = rpr is not None and rpr.find(f"{{{M_NS}}}nor") is not None
        if is_normal:
            return r"\text{" + _escape_text(t.text) + "}"
        return _map_chars(t.text)

    if tag == "f":
        num = _node_to_latex(el.find(f"{{{M_NS}}}num"))
        den = _node_to_latex(el.find(f"{{{M_NS}}}den"))
        return rf"\frac{{{num}}}{{{den}}}"

    if tag == "sSup":
        base = _node_to_latex(el.find(f"{{{M_NS}}}e"))
        sup = _node_to_latex(el.find(f"{{{M_NS}}}sup"))
        return f"{{{base}}}^{{{sup}}}"

    if tag == "sSub":
        base = _node_to_latex(el.find(f"{{{M_NS}}}e"))
        sub = _node_to_latex(el.find(f"{{{M_NS}}}sub"))
        return f"{{{base}}}_{{{sub}}}"

    if tag == "sSubSup":
        base = _node_to_latex(el.find(f"{{{M_NS}}}e"))
        sub = _node_to_latex(el.find(f"{{{M_NS}}}sub"))
        sup = _node_to_latex(el.find(f"{{{M_NS}}}sup"))
        return f"{{{base}}}_{{{sub}}}^{{{sup}}}"

    if tag == "rad":
        deg = _node_to_latex(el.find(f"{{{M_NS}}}deg")).strip()
        body = _node_to_latex(el.find(f"{{{M_NS}}}e"))
        if deg:
            return rf"\sqrt[{deg}]{{{body}}}"
        return rf"\sqrt{{{body}}}"

    if tag == "d":
        dpr = el.find(f"{{{M_NS}}}dPr")
        beg = _get_val(dpr.find(f"{{{M_NS}}}begChr")) if dpr is not None else "("
        end = _get_val(dpr.find(f"{{{M_NS}}}endChr")) if dpr is not None else ")"
        if beg == "":
            beg = "."
        if end == "":
            end = "."
        beg_tex = r"\{" if beg == "{" else beg
        end_tex = r"\}" if end == "}" else end
        elems = [_node_to_latex(e) for e in el.findall(f"{{{M_NS}}}e")]
        sep = _get_val(dpr.find(f"{{{M_NS}}}sepChr")) if dpr is not None else ","
        inner = (sep or ",").join(elems)
        return rf"\left{beg_tex}{inner}\right{end_tex}"

    if tag == "nary":
        npr = el.find(f"{{{M_NS}}}naryPr")
        chr_val = _get_val(npr.find(f"{{{M_NS}}}chr")) if npr is not None else "∑"
        op_map = {"∑": r"\sum", "∏": r"\prod", "∫": r"\int", "∮": r"\oint", "∬": r"\iint"}
        op = op_map.get(chr_val, _map_chars(chr_val) or r"\int")
        sub = _node_to_latex(el.find(f"{{{M_NS}}}sub")).strip()
        sup = _node_to_latex(el.find(f"{{{M_NS}}}sup")).strip()
        body = _node_to_latex(el.find(f"{{{M_NS}}}e"))
        parts = [op]
        if sub:
            parts.append(f"_{{{sub}}}")
        if sup:
            parts.append(f"^{{{sup}}}")
        parts.append(f" {body}")
        return "".join(parts)

    if tag == "acc":
        apr = el.find(f"{{{M_NS}}}accPr")
        ch = _get_val(apr.find(f"{{{M_NS}}}chr")) if apr is not None else ""
        body = _node_to_latex(el.find(f"{{{M_NS}}}e"))
        acc_map = {"\u20d7": r"\vec", "\u0302": r"\hat", "\u0304": r"\bar", "\u0305": r"\overline", "\u0303": r"\tilde", "\u0307": r"\dot"}
        cmd = acc_map.get(ch, r"\bar" if ch in ("¯", "‾") else r"\vec")
        return rf"{cmd}{{{body}}}"

    if tag == "bar":
        body = _node_to_latex(el.find(f"{{{M_NS}}}e"))
        return rf"\overline{{{body}}}"

    if tag == "func":
        fname = _node_to_latex(el.find(f"{{{M_NS}}}fName")).strip()
        body = _node_to_latex(el.find(f"{{{M_NS}}}e"))
        return rf"\{fname} {body}" if fname in ("sin", "cos", "tan", "cot", "log", "ln", "lim", "max", "min") else f"{fname}({body})"

    if tag == "m":
        rows = []
        for mr in el.findall(f"{{{M_NS}}}mr"):
            cells = [_node_to_latex(e) for e in mr.findall(f"{{{M_NS}}}e")]
            rows.append(" & ".join(cells))
        return r"\begin{pmatrix}" + r" \\ ".join(rows) + r"\end{pmatrix}"

    if tag == "eqArr":
        rows = [_node_to_latex(e) for e in el.findall(f"{{{M_NS}}}e")]
        return r"\begin{cases}" + r" \\ ".join(rows) + r"\end{cases}"

    if tag == "limLow":
        base = _node_to_latex(el.find(f"{{{M_NS}}}e"))
        lim = _node_to_latex(el.find(f"{{{M_NS}}}lim"))
        return f"{{{base}}}_{{{lim}}}"

    if tag == "limUpp":
        base = _node_to_latex(el.find(f"{{{M_NS}}}e"))
        lim = _node_to_latex(el.find(f"{{{M_NS}}}lim"))
        return f"{{{base}}}^{{{lim}}}"

    if tag in ("fPr", "rPr", "dPr", "naryPr", "accPr", "sSubPr", "sSupPr", "sSubSupPr", "radPr", "mPr", "barPr", "ctrlPr"):
        return ""

    return _children_latex(el)


def omml_to_latex(omath_el: etree._Element) -> str:
    return _node_to_latex(omath_el).strip()
