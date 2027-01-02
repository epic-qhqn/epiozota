"use client";
import { useEffect, useState } from "react";
import { evaluate } from "@/lib/calc";
import { Solver } from "./Solver";

const BASIC = "( ) ^ √ sin cos tan ! log ln π e 7 8 9 ÷ 4 5 6 × 1 2 3 - 0 . Ans +".split(" ");
const EXTRA = ["asin", "acos", "atan", "C"];
const COLORS = ["#1f2937", "#0f766e", "#1d4ed8", "#be185d", "#7c3aed", "#b45309"];
const KEY = "epizota-calc-skin";

export function Calculator() {
  const [expr, setExpr] = useState("");
  const [res, setRes] = useState("0");
  const [ans, setAns] = useState(0);
  const [deg, setDeg] = useState(true);
  const [adv, setAdv] = useState(false);
  const [skin, setSkin] = useState({ color: COLORS[0], image: "" });
  const [note, setNote] = useState("");

  useEffect(() => {
    try { const s = localStorage.getItem(KEY); if (s) setSkin(JSON.parse(s)); } catch {}
  }, []);
  const save = (s: typeof skin) => {
    setSkin(s);
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {}
  };
  const run = () => {
    try { const v = evaluate(expr, deg, ans); setAns(v); setRes(String(v)); }
    catch { setRes("Lỗi cú pháp hoặc phép tính"); }
  };
  const upload = (f?: File) => {
    if (!f) return;
    if (f.size > 1_500_000) return setNote("Ảnh cần nhỏ hơn 1,5 MB");
    const r = new FileReader();
    r.onload = () => { setNote(""); save({ ...skin, image: String(r.result) }); };
    r.readAsDataURL(f);
  };
  const btn = "h-10 rounded-lg bg-black/55 text-white text-sm font-medium hover:bg-black/75";

  return (
    <div className="w-full max-w-[320px]">
      <div className="rounded-3xl p-4 bg-cover bg-center shadow-lg"
        style={{ backgroundColor: skin.color, backgroundImage: skin.image ? `url(${skin.image})` : undefined }}>
        <div className="flex justify-between text-white text-xs font-semibold mb-2 [text-shadow:0_1px_2px_black]">
          <span>Epizota {adv ? "E-2 nâng cao" : "E-1 cơ bản"}</span>
          <button onClick={() => setDeg(!deg)}>{deg ? "Độ" : "Radian"}</button>
        </div>
        <div className="rounded-lg bg-[#cfdccb] text-slate-900 p-2 mb-3">
          <input aria-label="Biểu thức" value={expr} onChange={(e) => setExpr(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && run()} className="w-full bg-transparent outline-none text-sm" />
          <div className="text-right text-xl font-semibold break-all">{res}</div>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {[...(adv ? EXTRA : []), ...BASIC].map((k) => (
            <button key={k} className={btn} onClick={() => setExpr(expr + k)}>{k === "C" ? "nCr" : k}</button>
          ))}
          <button className={btn} onClick={() => setExpr(expr.slice(0, -1))}>Xóa</button>
          <button className={btn} onClick={() => { setExpr(""); setRes("0"); }}>AC</button>
          <button className="col-span-2 h-10 rounded-lg bg-orange-500 text-white font-bold" onClick={run}>=</button>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 mt-3 text-xs">
        {COLORS.map((c) => (
          <button key={c} aria-label={`Màu ${c}`} className="w-6 h-6 rounded-full border border-azota-border"
            style={{ background: c }} onClick={() => save({ color: c, image: "" })} />
        ))}
        <button className="underline" onClick={() => setAdv(!adv)}>Đổi sang bản {adv ? "cơ bản" : "nâng cao"}</button>
        <label className="underline cursor-pointer">
          Tải ảnh vỏ máy
          <input type="file" accept="image/*" hidden onChange={(e) => upload(e.target.files?.[0])} />
        </label>
        {note && <span role="alert">{note}</span>}
      </div>
      <Solver />
    </div>
  );
}
