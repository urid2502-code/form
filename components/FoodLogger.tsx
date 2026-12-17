"use client";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "./I18n";
import { IconBarcode, IconCamera, IconMic, IconType } from "./icons";

/**
 * Food logging sheet: Scan meal · Scan barcode · Speak · Type.
 * All nutrition numbers are recalculated here from per-100 g values whenever grams change;
 * the server repeats the same calculation when the meal is saved.
 */

type Per100 = { kcal_100: number; protein_100: number; carbs_100: number; fat_100: number };
type FoodRef = Per100 & { id: number; name_en: string | null; name_he: string | null; source: string; verified?: boolean; serving_g?: number | null; brand?: string | null };
type Item = { key: string; name: string; food: FoodRef | null; grams: number; low?: number; high?: number; hidden?: boolean; estimated: boolean };
type Mode = "menu" | "photo" | "barcode" | "voice" | "type" | "review" | "label";
type Method = "photo" | "barcode" | "label" | "voice" | "text" | "search" | "saved";
type Slot = "breakfast" | "lunch" | "dinner" | "snacks";

const QUEUE_KEY = "form_log_queue";
const RECENT_KEY = "form_recent_foods";

function slotForNow(): Slot {
  const h = new Date().getHours();
  return h < 11 ? "breakfast" : h < 16 ? "lunch" : h < 21 ? "dinner" : "snacks";
}
const nutr = (f: Per100 | null, g: number) => f ? { kcal: Math.round((f.kcal_100 * g) / 100), p: (f.protein_100 * g) / 100, c: (f.carbs_100 * g) / 100, fat: (f.fat_100 * g) / 100 } : null;

async function downscale(file: File, max = 1280): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((res) => c.toBlob((b) => res(b!), "image/jpeg", 0.85));
}

async function flushQueue() {
  let q: unknown[] = [];
  try { q = JSON.parse(localStorage.getItem(QUEUE_KEY) ?? "[]"); } catch { q = []; }
  const left: unknown[] = [];
  for (const body of q) {
    try {
      const r = await fetch("/api/food/log", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      if (!r.ok && r.status >= 500) left.push(body);
    } catch { left.push(body); }
  }
  try { localStorage.setItem(QUEUE_KEY, JSON.stringify(left)); } catch { /* storage unavailable */ }
  return q.length - left.length;
}

export default function FoodLogger({ onClose }: { onClose: () => void }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("menu");
  const [items, setItems] = useState<Item[]>([]);
  const [method, setMethod] = useState<Method>("text");
  const [slot, setSlot] = useState<Slot>(slotForNow());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [notes, setNotes] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [labelBarcode, setLabelBarcode] = useState<string | null>(null);

  useEffect(() => {
    const on = () => { setOffline(false); void flushQueue().then((n) => n && router.refresh()); };
    const off = () => setOffline(true);
    setOffline(!navigator.onLine);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    if (navigator.onLine) void flushQueue();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); window.removeEventListener("keydown", esc); };
  }, [onClose, router]);

  const foodName = (f: FoodRef) => (locale === "he" ? f.name_he ?? f.name_en : f.name_en ?? f.name_he) ?? "?";
  const sourceLabel = (s: string) => ({ reference: t("sourceRef"), openfoodfacts: t("sourceOff"), usda: t("sourceUsda"), label: t("sourceLabel"), user: t("sourceUser") } as Record<string, string>)[s] ?? s;

  function addFood(f: FoodRef, grams?: number, m: Method = "search") {
    setItems((xs) => [...xs, { key: crypto.randomUUID(), name: foodName(f), food: f, grams: Math.round(grams ?? f.serving_g ?? 100), estimated: !grams }]);
    setMethod((cur) => (items.length ? cur : m));
    setMode("review");
    try {
      const recent: FoodRef[] = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
      localStorage.setItem(RECENT_KEY, JSON.stringify([f, ...recent.filter((r) => r.id !== f.id)].slice(0, 20)));
    } catch { /* ignore */ }
  }

  function loadResolved(list: { name: string; food: FoodRef | null; grams: number; gramsLow?: number; gramsHigh?: number; hidden?: boolean; estimated: boolean }[], m: Method) {
    setItems((xs) => [...xs, ...list.map((r) => ({ key: crypto.randomUUID(), name: r.food ? foodName(r.food) : r.name, food: r.food, grams: Math.round(r.grams), low: r.gramsLow, high: r.gramsHigh, hidden: r.hidden, estimated: r.estimated }))]);
    setMethod(m);
    setMode("review");
  }

  const totals = useMemo(() => items.reduce((a, it) => {
    const n = nutr(it.food, it.grams);
    return n ? { kcal: a.kcal + n.kcal, p: a.p + n.p, c: a.c + n.c, fat: a.fat + n.fat } : a;
  }, { kcal: 0, p: 0, c: 0, fat: 0 }), [items]);

  async function confirm() {
    const valid = items.filter((i) => i.food && i.grams > 0);
    if (!valid.length) return;
    const body = { meal: slot, method, items: valid.map((i) => ({ foodId: i.food!.id, grams: i.grams, estimated: i.estimated })) };
    setBusy(true);
    try {
      const r = await fetch("/api/food/log", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      if (!r.ok) throw new Error(String(r.status));
      if ("vibrate" in navigator) navigator.vibrate?.(12);
      router.refresh();
      onClose();
    } catch (e) {
      if (!navigator.onLine || e instanceof TypeError) {
        try {
          const q = JSON.parse(localStorage.getItem(QUEUE_KEY) ?? "[]");
          localStorage.setItem(QUEUE_KEY, JSON.stringify([...q, { ...body, date: new Date().toLocaleDateString("en-CA") }]));
          setMsg(t("queued"));
          setTimeout(onClose, 900);
        } catch { setMsg(t("error")); }
      } else setMsg(t("error"));
    } finally { setBusy(false); }
  }

  async function saveTemplate() {
    const name = window.prompt(t("saveAsMeal"), items.map((i) => i.name).slice(0, 3).join(", "));
    if (!name) return;
    await fetch("/api/food/saved", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, items: items.filter((i) => i.food).map((i) => ({ foodId: i.food!.id, grams: i.grams, name: i.name })) }) });
    setMsg(t("saved2"));
  }

  return (
    <>
      <div className="sheet-backdrop" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true" aria-label={t("logFood")}>
        <div className="grab" />
        <div className="row between" style={{ marginBlockEnd: 14 }}>
          {mode !== "menu" ? <button className="linkbtn" onClick={() => setMode(items.length && mode !== "review" ? "review" : "menu")}>‹ {t("back")}</button> : <b>{t("logFood")}</b>}
          <button className="linkbtn" onClick={onClose}>{t("close")}</button>
        </div>
        {offline && <div className="banner info" style={{ marginBlockEnd: 12 }}><span className="small">{t("offline")}</span></div>}
        {msg && <div className="banner info" style={{ marginBlockEnd: 12 }}><span className="small">{msg}</span></div>}

        {mode === "menu" && (
          <div className="stack">
            <div className="log-options">
              <button className="log-option" onClick={() => setMode("photo")}><IconCamera />{t("scanMeal")}</button>
              <button className="log-option" onClick={() => setMode("barcode")}><IconBarcode />{t("scanBarcode")}</button>
              <button className="log-option" onClick={() => setMode("voice")}><IconMic />{t("speak")}</button>
              <button className="log-option" onClick={() => setMode("type")}><IconType />{t("type")}</button>
            </div>
            <SearchPanel onPick={(f) => addFood(f)} onSaved={async (id) => {
              const r = await fetch("/api/food/saved");
              const j = await r.json();
              const meal = j.saved.find((m: { id: number }) => m.id === id);
              if (!meal) return;
              setBusy(true);
              const res = await fetch("/api/food/log", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ meal: slot, method: "saved", items: meal.items.map((i: { foodId: number; grams: number }) => ({ foodId: i.foodId, grams: i.grams })) }) });
              setBusy(false);
              if (res.ok) { router.refresh(); onClose(); } else setMsg(t("error"));
            }} compact />
          </div>
        )}

        {mode === "photo" && <PhotoPanel busy={busy} setBusy={setBusy} onResult={(list, n) => { setNotes(n); loadResolved(list, "photo"); }} onError={setMsg} />}
        {mode === "barcode" && <BarcodePanel onFound={(f) => addFood(f, f.serving_g ?? 100, "barcode")} onNotFound={(code) => { setLabelBarcode(code); setMode("label"); }} onError={setMsg} />}
        {mode === "label" && <LabelPanel barcode={labelBarcode} onSaved={(f) => addFood(f, f.serving_g ?? 100, "label")} onError={setMsg} />}
        {mode === "voice" && <VoicePanel onText={async (text) => { const r = await parseText(text); if (r) loadResolved(r, "voice"); else setMsg(t("error")); }} />}
        {mode === "type" && (
          <div className="stack">
            <TypePanel onText={async (text) => { setBusy(true); const r = await parseText(text); setBusy(false); if (r) loadResolved(r, "text"); else setMsg(t("error")); }} busy={busy} />
            <SearchPanel onPick={(f) => addFood(f)} />
          </div>
        )}

        {mode === "review" && (
          <div className="stack">
            {method === "photo" && <p className="xs muted" style={{ margin: 0 }}>{t("estimateNote")}{notes ? ` ${notes}` : ""}</p>}
            <div className="card tight">
              {items.map((it) => {
                const n = nutr(it.food, it.grams);
                return (
                  <div className="item-row" key={it.key}>
                    <div>
                      <div style={{ fontWeight: 600 }}>{it.name}</div>
                      <div className="xs muted">
                        {it.food ? `${sourceLabel(it.food.source)}` : <span style={{ color: "var(--warn)" }}>{t("unmatched")}</span>}
                        {it.hidden ? ` · ${t("hiddenIngredient")}` : ""}
                        {it.low !== undefined && it.high !== undefined ? ` · ${t("range", { a: it.low, b: it.high })}` : ""}
                      </div>
                      {n && <div style={{ marginBlockStart: 2 }}><span className="xs num ltr">{n.kcal} kcal · P {n.p.toFixed(0)} · C {n.c.toFixed(0)} · F {n.fat.toFixed(0)}</span></div>}
                    </div>
                    <div className="stack" style={{ gap: 6, alignItems: "flex-end" }}>
                      <div className="stepper" dir="ltr">
                        <button aria-label="-" onClick={() => setItems((xs) => xs.map((x) => x.key === it.key ? { ...x, grams: Math.max(0, x.grams - (x.grams > 100 ? 10 : 5)), estimated: false } : x))}>−</button>
                        <input inputMode="numeric" aria-label={t("grams")} value={it.grams} onChange={(e) => { const v = Number(e.target.value.replace(/\D/g, "")); setItems((xs) => xs.map((x) => x.key === it.key ? { ...x, grams: v, estimated: false } : x)); }} />
                        <button aria-label="+" onClick={() => setItems((xs) => xs.map((x) => x.key === it.key ? { ...x, grams: x.grams + (x.grams >= 100 ? 10 : 5), estimated: false } : x))}>+</button>
                      </div>
                      <button className="linkbtn xs" style={{ color: "var(--bad)" }} onClick={() => setItems((xs) => xs.filter((x) => x.key !== it.key))}>{t("delete")}</button>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="row between">
              <b>{t("total")}</b>
              <span className="num ltr">{totals.kcal} kcal · P {totals.p.toFixed(0)} · C {totals.c.toFixed(0)} · F {totals.fat.toFixed(0)}</span>
            </div>
            <div className="row wrap" role="radiogroup" aria-label={t("mealSlot")}>
              {(["breakfast", "lunch", "dinner", "snacks"] as Slot[]).map((s) => (
                <button key={s} className="chip" aria-pressed={slot === s} onClick={() => setSlot(s)}>{t(`meal_${s}`)}</button>
              ))}
            </div>
            <button className="btn block" onClick={confirm} disabled={busy || !items.some((i) => i.food && i.grams > 0)}>{busy ? t("saving") : t("confirm")}</button>
            <div className="row between">
              <button className="linkbtn" onClick={() => setMode("type")}>+ {t("addItem")}</button>
              <button className="linkbtn" onClick={saveTemplate} disabled={!items.some((i) => i.food)}>{t("saveAsMeal")}</button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

async function parseText(text: string) {
  const r = await fetch("/api/food/parse", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) });
  if (!r.ok) return null;
  const j = await r.json();
  return j.items as { name: string; food: FoodRef | null; grams: number; estimated: boolean }[];
}

function TypePanel({ onText, busy }: { onText: (t: string) => void; busy: boolean }) {
  const { t } = useI18n();
  const [text, setText] = useState("");
  return (
    <div className="stack">
      <textarea className="input" placeholder={t("typeHint")} value={text} onChange={(e) => setText(e.target.value)} maxLength={600} autoFocus />
      <button className="btn" disabled={!text.trim() || busy} onClick={() => onText(text)}>{busy ? t("analysing") : t("parse")}</button>
    </div>
  );
}

function SearchPanel({ onPick, onSaved, compact }: { onPick: (f: FoodRef) => void; onSaved?: (id: number) => void; compact?: boolean }) {
  const { t, locale } = useI18n();
  const [q, setQ] = useState("");
  const [res, setRes] = useState<{ local: FoodRef[]; usda: (Per100 & { name_en: string; source: string })[]; saved: { id: number; name: string }[] }>({ local: [], usda: [], saved: [] });
  useEffect(() => {
    const ctrl = new AbortController();
    const id = setTimeout(async () => {
      try {
        const r = await fetch(`/api/food/search?q=${encodeURIComponent(q)}`, { signal: ctrl.signal });
        if (r.ok) setRes(await r.json());
      } catch {
        // Offline: recent foods from this device.
        try {
          const recent: FoodRef[] = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
          setRes({ local: recent.filter((f) => !q || `${f.name_en} ${f.name_he}`.toLowerCase().includes(q.toLowerCase())), usda: [], saved: [] });
        } catch { /* ignore */ }
      }
    }, 200);
    return () => { clearTimeout(id); ctrl.abort(); };
  }, [q]);
  const name = (f: { name_en: string | null; name_he?: string | null }) => (locale === "he" ? f.name_he ?? f.name_en : f.name_en ?? f.name_he) ?? "";
  return (
    <div className="stack">
      <input className="input" placeholder={t("search")} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t("search")} />
      {!q && onSaved && res.saved.length > 0 && (
        <div>
          <div className="label-s">{t("saved")}</div>
          <div className="row wrap" style={{ marginBlockStart: 6 }}>
            {res.saved.slice(0, 6).map((m) => <button key={m.id} className="chip" onClick={() => onSaved(m.id)}>{m.name}</button>)}
          </div>
        </div>
      )}
      {!q && res.local.length > 0 && <div className="label-s">{t("recent")}</div>}
      <div className="result-list" style={compact ? { maxHeight: 220 } : undefined}>
        {res.local.map((f) => (
          <button className="result" key={f.id} onClick={() => onPick(f)}>
            <span><span>{name(f)}</span>{f.brand ? <span className="xs muted"> · {f.brand}</span> : null}</span>
            <span className="xs muted num">{Math.round(f.kcal_100)} kcal/100g</span>
          </button>
        ))}
        {res.usda.map((f, i) => (
          <button className="result" key={`u${i}`} onClick={async () => {
            const r = await fetch("/api/food/product", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: f.name_en, kcal_100: f.kcal_100, protein_100: f.protein_100, carbs_100: f.carbs_100, fat_100: f.fat_100, serving_g: 100, source: "user" }) });
            if (r.ok) onPick((await r.json()).food);
          }}>
            <span>{f.name_en} <span className="xs muted">· USDA</span></span>
            <span className="xs muted num">{Math.round(f.kcal_100)} kcal/100g</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function PhotoPanel({ busy, setBusy, onResult, onError }: { busy: boolean; setBusy: (b: boolean) => void; onResult: (items: { name: string; food: FoodRef | null; grams: number; gramsLow?: number; gramsHigh?: number; hidden?: boolean; estimated: boolean }[], notes: string) => void; onError: (m: string) => void }) {
  const { t } = useI18n();
  const [preview, setPreview] = useState<string | null>(null);
  return (
    <div className="stack">
      <label className="btn block" style={{ cursor: "pointer" }}>
        <IconCamera /> {busy ? t("analysing") : t("takePhoto")}
        <input type="file" accept="image/*" capture="environment" className="sr-only" disabled={busy} onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          setPreview(URL.createObjectURL(f));
          setBusy(true);
          try {
            const fd = new FormData();
            fd.append("image", await downscale(f), "meal.jpg");
            const r = await fetch("/api/food/photo", { method: "POST", body: fd });
            const j = await r.json();
            if (r.status === 409) onError(t(`aiOff_${String(j.error).replace("ai_", "")}`));
            else if (!r.ok) onError(t("error"));
            else onResult(j.items, j.notes);
          } catch { onError(t("error")); } finally { setBusy(false); }
        }} />
      </label>
      {preview && <img src={preview} alt="" style={{ width: "100%", borderRadius: 14, maxHeight: 280, objectFit: "cover" }} />}
    </div>
  );
}

function BarcodePanel({ onFound, onNotFound, onError }: { onFound: (f: FoodRef) => void; onNotFound: (code: string) => void; onError: (m: string) => void }) {
  const { t } = useI18n();
  const video = useRef<HTMLVideoElement>(null);
  const [code, setCode] = useState("");
  const [looking, setLooking] = useState(false);
  const done = useRef(false);

  async function lookup(c: string) {
    if (done.current) return;
    done.current = true;
    setLooking(true);
    try {
      const r = await fetch(`/api/food/barcode?code=${c}`);
      const j = await r.json();
      if (j.food) onFound(j.food);
      else onNotFound(c);
    } catch { onError(t("error")); done.current = false; } finally { setLooking(false); }
  }

  useEffect(() => {
    let controls: { stop: () => void } | null = null;
    let cancelled = false;
    (async () => {
      try {
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        const reader = new BrowserMultiFormatReader();
        if (cancelled || !video.current) return;
        controls = await reader.decodeFromConstraints({ video: { facingMode: "environment" } }, video.current, (res) => {
          const text = res?.getText();
          if (text && /^\d{6,14}$/.test(text)) { controls?.stop(); void lookup(text); }
        });
      } catch { /* camera denied or unavailable: manual entry below */ }
    })();
    return () => { cancelled = true; controls?.stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="stack">
      <div className="camera"><video ref={video} muted playsInline /><div className="frame" /></div>
      <p className="small muted" style={{ margin: 0, textAlign: "center" }}>{looking ? t("analysing") : t("pointCamera")}</p>
      <div className="row">
        <input className="input grow" inputMode="numeric" placeholder={t("orEnterCode")} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
        <button className="btn" disabled={code.length < 6 || looking} onClick={() => { done.current = false; void lookup(code); }}>{t("lookup")}</button>
      </div>
    </div>
  );
}

function LabelPanel({ barcode, onSaved, onError }: { barcode: string | null; onSaved: (f: FoodRef) => void; onError: (m: string) => void }) {
  const { t } = useI18n();
  const [stage, setStage] = useState<"photo" | "reading" | "edit">("photo");
  const [file, setFile] = useState<File | null>(null);
  const [form, setForm] = useState({ name: "", kcal_100: "", protein_100: "", carbs_100: "", fat_100: "", sugar_100: "", sodium_mg_100: "", serving_g: "" });
  const [warn, setWarn] = useState<string[]>([]);

  async function ocr(f: File) {
    setStage("reading");
    try {
      const { default: Tesseract } = await import("tesseract.js");
      const { data } = await Tesseract.recognize(f, "heb+eng");
      const r = await fetch("/api/food/label", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ocrText: data.text }) });
      const j = await r.json();
      fill(j);
    } catch { setStage("edit"); setWarn(["ocr_failed"]); }
  }

  async function aiRead() {
    if (!file) return;
    setStage("reading");
    const fd = new FormData();
    fd.append("image", await downscale(file, 1600), "label.jpg");
    const r = await fetch("/api/food/label", { method: "POST", body: fd });
    const j = await r.json();
    if (r.status === 409) { onError(t(`aiOff_${String(j.error).replace("ai_", "")}`)); setStage("edit"); return; }
    fill(j);
  }

  function fill(j: { per100: Record<string, number | null> | null; servingG: number | null; warnings: string[]; productName?: string | null }) {
    const p = j.per100 ?? {};
    const s = (v: number | null | undefined) => (v === null || v === undefined ? "" : String(Math.round(v * 10) / 10));
    setForm((f) => ({ ...f, name: j.productName ?? f.name, kcal_100: s(p.kcal_100), protein_100: s(p.protein_100), carbs_100: s(p.carbs_100), fat_100: s(p.fat_100), sugar_100: s(p.sugar_100), sodium_mg_100: s(p.sodium_mg_100), serving_g: s(j.servingG) }));
    setWarn(j.warnings ?? []);
    setStage("edit");
  }

  async function save() {
    const num = (v: string) => (v.trim() === "" ? null : Number(v));
    const body = { name: form.name || barcode || "Product", barcode, kcal_100: num(form.kcal_100), protein_100: num(form.protein_100), carbs_100: num(form.carbs_100), fat_100: num(form.fat_100), sugar_100: num(form.sugar_100), sodium_mg_100: num(form.sodium_mg_100), serving_g: num(form.serving_g), source: "label" };
    const r = await fetch("/api/food/product", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (!r.ok) { const j = await r.json().catch(() => ({})); onError(`${t("error")}: ${j.error ?? r.status}`); return; }
    onSaved((await r.json()).food);
  }

  if (stage === "photo") return (
    <div className="stack">
      {barcode && <p className="small muted" style={{ margin: 0 }}>{t("notFound")}</p>}
      <label className="btn block" style={{ cursor: "pointer" }}>
        <IconCamera /> {t("photographLabel")}
        <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) { setFile(f); void ocr(f); } }} />
      </label>
      <button className="linkbtn" onClick={() => setStage("edit")}>{t("type")}</button>
    </div>
  );
  if (stage === "reading") return <p className="small muted">{t("readingLabel")}</p>;
  const field = (k: keyof typeof form, label: string) => (
    <div className="field"><label>{label}</label><input className="input" inputMode={k === "name" ? "text" : "decimal"} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} /></div>
  );
  return (
    <div className="stack">
      <div className="label-s">{t("labelCheck")}</div>
      {warn.length > 0 && <div className="banner error"><span className="xs">{warn.join(", ")}</span>{file && <button className="btn small secondary" onClick={aiRead}>AI</button>}</div>}
      {field("name", t("productName"))}
      <div className="grid2">
        {field("kcal_100", t("calories"))}
        {field("protein_100", t("protein"))}
        {field("carbs_100", t("carbs"))}
        {field("fat_100", t("fat"))}
        {field("sugar_100", "Sugar / סוכרים")}
        {field("sodium_mg_100", "Sodium mg / נתרן")}
        {field("serving_g", t("servingG"))}
      </div>
      <button className="btn block" onClick={save} disabled={!form.kcal_100 || !form.protein_100 || !form.carbs_100 || !form.fat_100}>{t("saveProduct")}</button>
    </div>
  );
}

type SpeechRec = { lang: string; interimResults: boolean; continuous: boolean; start: () => void; stop: () => void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };

function VoicePanel({ onText }: { onText: (t: string) => void }) {
  const { t, locale } = useI18n();
  const [on, setOn] = useState(false);
  const [text, setText] = useState("");
  const rec = useRef<SpeechRec | null>(null);
  const Ctor = typeof window !== "undefined" ? ((window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec }).SpeechRecognition ?? (window as unknown as { webkitSpeechRecognition?: new () => SpeechRec }).webkitSpeechRecognition) : undefined;
  if (!Ctor) return <p className="small muted">{t("speechUnsupported")}</p>;
  return (
    <div className="stack" style={{ alignItems: "center" }}>
      <button className={`mic ${on ? "on" : ""}`} aria-pressed={on} aria-label={t("speak")} onClick={() => {
        if (on) { rec.current?.stop(); return; }
        const r = new Ctor();
        r.lang = locale === "he" ? "he-IL" : "en-US";
        r.interimResults = true;
        r.continuous = false;
        let finalText = "";
        r.onresult = (e) => { finalText = Array.from(e.results).map((x) => x[0].transcript).join(" "); setText(finalText); };
        r.onend = () => { setOn(false); if (finalText.trim()) onText(finalText); };
        r.onerror = () => setOn(false);
        rec.current = r;
        setText("");
        setOn(true);
        r.start();
      }}><IconMic size={34} /></button>
      <p className="small muted" style={{ margin: 0 }}>{on ? t("listening") : t("tapToSpeak")}</p>
      {text && <p style={{ textAlign: "center" }}>{text}</p>}
    </div>
  );
}
