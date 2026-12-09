import type { jsPDF } from "jspdf";
import { isVideo, type Material, type Media, type Step } from "./service";

/* ------------------------------------------------------------------ */
/* shared                                                              */
/* ------------------------------------------------------------------ */

export interface ExportLabels {
  instruction: string; steps: string; minutes: string; materials: string; done: string; video: string; scan: string;
  doneBy: string; date: string; checkedBy: string; page: string; stepOf: string; noSteps: string;
}
export interface ExportInput { name: string; category: string | null; minutes: number | null; description: string | null; steps: Step[]; materials: Material[]; studio: string }

const ACCENT = "#8cff00";

/** Loads a picture (also a frame of a video) as a JPEG data URL, cropped to w:h and at most `max` px wide. */
async function picture(src: string, ratio: number, max = 1000): Promise<string | null> {
  try {
    const el = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = bad; i.src = src; });
    const w = Math.min(max, el.naturalWidth), h = Math.round(w / ratio);
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    cover(c.getContext("2d")!, el, el.naturalWidth, el.naturalHeight, 0, 0, w, h);
    return c.toDataURL("image/jpeg", 0.82);
  } catch { return null; }
}

function cover(ctx: CanvasRenderingContext2D, src: CanvasImageSource, sw: number, sh: number, x: number, y: number, w: number, h: number, zoom = 1) {
  if (!sw || !sh) return;
  const k = Math.max(w / sw, h / sh) * zoom;
  const dw = sw * k, dh = sh * k;
  ctx.drawImage(src, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

/* ------------------------------------------------------------------ */
/* PDF: printable instruction for the team                             */
/* ------------------------------------------------------------------ */

async function fontB64(url: string) {
  const buf = await (await fetch(url)).arrayBuffer();
  let s = ""; const b = new Uint8Array(buf);
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Adds Noto Sans (Latin + Cyrillic) to a jsPDF document so Russian, Ukrainian and German print correctly. */
export async function addUnicodeFont(doc: jsPDF) {
  const base = `${import.meta.env.BASE_URL}fonts/`;
  const [r, b] = await Promise.all([fontB64(`${base}NotoSans-400Regular.ttf`), fontB64(`${base}NotoSans-700Bold.ttf`)]);
  doc.addFileToVFS("NotoSans-Regular.ttf", r); doc.addFont("NotoSans-Regular.ttf", "Noto", "normal");
  doc.addFileToVFS("NotoSans-Bold.ttf", b); doc.addFont("NotoSans-Bold.ttf", "Noto", "bold");
  doc.setFont("Noto", "normal");
}

/** A4 instruction: title, materials checklist, every step with its photos, QR codes for videos and a tick box, sign-off at the end. */
export async function servicePdf(s: ExportInput, L: ExportLabels) {
  const [{ jsPDF }, QR] = await Promise.all([import("jspdf"), import("qrcode")]);
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  await addUnicodeFont(doc);
  const W = 210, H = 297, M = 16, CW = W - 2 * M;
  let y = M;

  const font = (size: number, bold = false, color = "#111111") => { doc.setFont("Noto", bold ? "bold" : "normal"); doc.setFontSize(size); doc.setTextColor(color); };
  const lines = (text: string, width: number) => doc.splitTextToSize(text, width) as string[];
  const lh = (size: number) => size * 0.42;
  const room = (need: number) => { if (y + need > H - 18) { doc.addPage(); y = M; } };

  // header
  doc.setFillColor(ACCENT); doc.rect(M, y, 18, 1.6, "F");
  y += 6;
  font(8.5, true, "#6b6b6b"); doc.text(`${L.instruction.toUpperCase()} · ${s.studio}`.trim(), M, y);
  y += 8;
  font(21, true);
  for (const l of lines(s.name, CW)) { doc.text(l, M, y); y += lh(21) + 1; }
  font(10, false, "#555555");
  doc.text([s.category, s.minutes ? `${s.minutes} ${L.minutes}` : null, `${s.steps.length} ${L.steps}`].filter(Boolean).join("  ·  "), M, y + 1);
  y += 8;
  if (s.description?.trim()) {
    font(10.5, false, "#222222");
    for (const l of lines(s.description.trim(), CW)) { room(6); doc.text(l, M, y); y += lh(10.5) + 1.2; }
    y += 3;
  }

  // materials checklist
  const mats = s.materials.filter((m) => m.name?.trim());
  if (mats.length) {
    const rows = Math.ceil(mats.length / 2);
    const boxH = 11 + rows * 6.2;
    room(boxH + 4);
    doc.setDrawColor("#dddddd"); doc.setFillColor("#f6f6f4"); doc.roundedRect(M, y, CW, boxH, 3, 3, "FD");
    font(9, true, "#333333"); doc.text(L.materials.toUpperCase(), M + 5, y + 6.5);
    mats.forEach((m, i) => {
      const cx = M + 5 + (i % 2) * (CW / 2), cy = y + 12.5 + Math.floor(i / 2) * 6.2;
      doc.setDrawColor("#888888"); doc.rect(cx, cy - 3, 3.2, 3.2);
      font(9.5, false, "#222222");
      const label = `${m.name}${m.quantity ? ` — ${m.quantity}` : ""}`;
      doc.text(lines(label, CW / 2 - 12)[0], cx + 5.5, cy - 0.2);
    });
    y += boxH + 7;
  }

  if (!s.steps.length) { font(11, false, "#777777"); doc.text(L.noSteps, M, y + 4); }

  // steps
  for (let i = 0; i < s.steps.length; i++) {
    const st = s.steps[i];
    const pics = st.media.filter((m) => !isVideo(m)).slice(0, 3);
    const vids = st.media.filter(isVideo).slice(0, 3);
    font(13, true); const tl = lines(st.title || `${i + 1}`, CW - 30);
    font(10.5); const bl = st.text?.trim() ? lines(st.text.trim(), CW - 14) : [];
    const picH = pics.length ? (pics.length === 1 ? 58 : pics.length === 2 ? 46 : 36) : 0;
    const vidH = vids.length ? 26 : 0;
    const need = 4 + tl.length * (lh(13) + 1) + bl.length * (lh(10.5) + 1.2) + (picH ? picH + 4 : 0) + (vidH ? vidH + 4 : 0) + 8;
    room(Math.min(need, H - 2 * M - 10));

    const top = y;
    doc.setFillColor("#111111"); doc.circle(M + 4.5, y + 1.8, 4.5, "F");
    font(10.5, true, "#ffffff"); doc.text(String(i + 1), M + 4.5, y + 3.3, { align: "center" });
    // tick box
    doc.setDrawColor("#999999"); doc.roundedRect(W - M - 5, y - 2, 5, 5, 1, 1);
    font(7, false, "#999999"); doc.text(L.done, W - M - 7, y + 1.6, { align: "right" });

    font(13, true);
    for (const l of tl) { doc.text(l, M + 14, y + 3.2); y += lh(13) + 1; }
    y += 2.5;
    font(10.5, false, "#333333");
    for (const l of bl) { room(6); doc.text(l, M + 14, y); y += lh(10.5) + 1.2; }

    if (pics.length) {
      y += 2; room(picH + 2);
      const gap = 3, w = pics.length === 1 ? Math.min(CW - 14, 103) : (CW - 14 - gap * (pics.length - 1)) / pics.length;
      const imgs = await Promise.all(pics.map((p) => picture(p.url, w / picH)));
      imgs.forEach((d, k) => {
        const x = M + 14 + k * (w + gap);
        if (d) doc.addImage(d, "JPEG", x, y, w, picH, undefined, "FAST");
        else { doc.setFillColor("#eeeeee"); doc.rect(x, y, w, picH, "F"); }
      });
      y += picH + 3;
    }
    if (vids.length) {
      room(vidH + 2);
      let x = M + 14;
      for (const v of vids) {
        const qr = await QR.toDataURL(v.url, { margin: 0, width: 300 });
        doc.addImage(qr, "PNG", x, y, 22, 22);
        font(8.5, true, "#111111"); doc.text(L.video, x + 25, y + 6);
        font(8, false, "#666666"); doc.text(lines(L.scan, 30), x + 25, y + 11);
        x += 58;
      }
      y += vidH;
    }
    // divider
    y += 3;
    if (i < s.steps.length - 1) { doc.setDrawColor("#e6e6e6"); doc.line(M + 14, y, W - M, y); y += 6; }
    if (y < top) y = top + 10;
  }

  // sign-off
  room(26); y += 8;
  doc.setDrawColor("#bbbbbb");
  const col = CW / 3;
  [L.doneBy, L.date, L.checkedBy].forEach((label, k) => {
    const x = M + k * col;
    doc.line(x, y + 8, x + col - 8, y + 8);
    font(8, false, "#777777"); doc.text(label, x, y + 12.5);
  });

  // footer on every page
  const n = doc.getNumberOfPages();
  for (let p = 1; p <= n; p++) {
    doc.setPage(p);
    font(7.5, false, "#999999");
    doc.text(`Rekordo · ${s.name}`, M, H - 9);
    doc.text(L.page.replace("{{n}}", String(p)).replace("{{total}}", String(n)), W - M, H - 9, { align: "right" });
  }
  doc.save(`${s.name.replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_|_$/g, "") || "service"}.pdf`);
}

/* ------------------------------------------------------------------ */
/* Video: the steps as a short film for training                        */
/* ------------------------------------------------------------------ */

export function videoSupported() {
  return typeof MediaRecorder !== "undefined" && typeof HTMLCanvasElement !== "undefined" && "captureStream" in HTMLCanvasElement.prototype;
}
function pickMime() {
  const opts = ["video/mp4;codecs=avc1.42E01E", "video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
  return opts.find((m) => MediaRecorder.isTypeSupported(m)) ?? "";
}

type Loaded = { kind: "img"; el: HTMLImageElement } | { kind: "video"; el: HTMLVideoElement } | null;
async function load(m: Media): Promise<Loaded> {
  try {
    if (isVideo(m)) {
      const v = document.createElement("video");
      v.crossOrigin = "anonymous"; v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = m.url;
      await new Promise<void>((ok, bad) => { v.onloadeddata = () => ok(); v.onerror = () => bad(new Error("video")); setTimeout(() => bad(new Error("timeout")), 20000); });
      return { kind: "video", el: v };
    }
    const i = new Image(); i.crossOrigin = "anonymous"; i.src = m.url;
    await i.decode();
    return { kind: "img", el: i };
  } catch { return null; }
}

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number, maxLines: number) {
  const words = text.split(/\s+/); const out: string[] = []; let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > max && line) { out.push(line); line = w; if (out.length === maxLines) break; } else line = test;
  }
  if (out.length < maxLines && line) out.push(line);
  if (out.length === maxLines && words.join(" ").length > out.join(" ").length) out[maxLines - 1] = out[maxLines - 1].replace(/\s*\S*$/, "…");
  return out;
}

/**
 * Plays the steps on a canvas and records them: a title card, every step with its photo (slow zoom) or video clip
 * and the step title and text over it, and an end card. Runs in real time; returns the file.
 */
export async function serviceVideo(s: ExportInput, L: ExportLabels, onProgress: (p: number) => void, signal: AbortSignal): Promise<{ blob: Blob; ext: string }> {
  const Wv = 1280, Hv = 720, FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  const c = document.createElement("canvas"); c.width = Wv; c.height = Hv;
  const ctx = c.getContext("2d")!;

  // what to show for each step: its first video, else its photos (up to 3, shown one after another)
  const plan: { step: number; media: Loaded; dur: number }[] = [];
  for (let i = 0; i < s.steps.length; i++) {
    const st = s.steps[i];
    const vid = st.media.find(isVideo);
    const pics = st.media.filter((m) => !isVideo(m)).slice(0, 3);
    const readTime = Math.min(9, 3.2 + (st.title.length + st.text.length) / 28);
    if (vid) {
      const v = await load(vid);
      if (v?.kind === "video") { plan.push({ step: i, media: v, dur: Math.max(readTime, Math.min(14, v.el.duration || 8)) }); continue; }
    }
    if (pics.length) {
      const loaded = (await Promise.all(pics.map(load))).filter(Boolean) as Loaded[];
      if (loaded.length) { loaded.forEach((m) => plan.push({ step: i, media: m, dur: Math.max(3, readTime / loaded.length + 1) })); continue; }
    }
    plan.push({ step: i, media: null, dur: readTime });
    if (signal.aborted) throw new DOMException("aborted", "AbortError");
  }
  const INTRO = 3.2, OUTRO = 2.4;
  const total = INTRO + plan.reduce((a, p) => a + p.dur, 0) + OUTRO;

  const mime = pickMime();
  const stream = c.captureStream(30);
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 6_000_000 } : undefined);
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const done = new Promise<void>((ok) => { rec.onstop = () => ok(); });

  const bg = () => { ctx.fillStyle = "#0b0b0c"; ctx.fillRect(0, 0, Wv, Hv); };
  const text = (t: string, x: number, y: number, size: number, weight = 600, color = "#ffffff", align: CanvasTextAlign = "left") => {
    ctx.font = `${weight} ${size}px ${FONT}`; ctx.fillStyle = color; ctx.textAlign = align; ctx.fillText(t, x, y);
  };
  const fade = (local: number, dur: number) => Math.min(1, local / 0.35, (dur - local) / 0.35);

  const drawIntro = (local: number) => {
    bg();
    ctx.globalAlpha = fade(local, INTRO);
    ctx.fillStyle = ACCENT; ctx.fillRect(96, 250, 72, 6);
    text(`${L.instruction.toUpperCase()}${s.studio ? ` · ${s.studio.toUpperCase()}` : ""}`, 96, 300, 22, 600, "#9a9a9a");
    ctx.font = `700 64px ${FONT}`;
    wrap(ctx, s.name, Wv - 192, 2).forEach((l, k) => text(l, 96, 380 + k * 74, 64, 700));
    text([s.category, s.minutes ? `${s.minutes} ${L.minutes}` : null, `${s.steps.length} ${L.steps}`].filter(Boolean).join("  ·  "), 96, s.name.length > 30 ? 540 : 470, 26, 500, "#bdbdbd");
    ctx.globalAlpha = 1;
  };
  const drawOutro = (local: number) => {
    bg(); ctx.globalAlpha = fade(local, OUTRO);
    text(s.name, Wv / 2, Hv / 2 - 10, 40, 700, "#ffffff", "center");
    text(`Rekordo${s.studio ? ` · ${s.studio}` : ""}`, Wv / 2, Hv / 2 + 40, 22, 500, ACCENT, "center");
    ctx.globalAlpha = 1;
  };
  const drawStep = (p: (typeof plan)[number], local: number) => {
    bg();
    const st = s.steps[p.step];
    const m = p.media;
    if (m?.kind === "img") cover(ctx, m.el, m.el.naturalWidth, m.el.naturalHeight, 0, 0, Wv, Hv, 1.02 + 0.06 * (local / p.dur));
    else if (m?.kind === "video") cover(ctx, m.el, m.el.videoWidth, m.el.videoHeight, 0, 0, Wv, Hv);
    else { ctx.font = `800 420px ${FONT}`; ctx.fillStyle = "rgba(255,255,255,.05)"; ctx.textAlign = "right"; ctx.fillText(String(p.step + 1), Wv - 60, Hv - 80); }
    // shade under the text
    const g = ctx.createLinearGradient(0, Hv * 0.35, 0, Hv);
    g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, m ? "rgba(0,0,0,.88)" : "rgba(0,0,0,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, Wv, Hv);
    ctx.globalAlpha = Math.min(1, local / 0.4);
    // step pill
    const pill = L.stepOf.replace("{{n}}", String(p.step + 1)).replace("{{total}}", String(s.steps.length));
    ctx.font = `700 22px ${FONT}`;
    const pw = ctx.measureText(pill).width + 36;
    ctx.fillStyle = ACCENT; ctx.beginPath(); ctx.roundRect(72, Hv - 290, pw, 44, 22); ctx.fill();
    text(pill, 90, Hv - 260, 22, 700, "#0b0b0c");
    ctx.font = `700 48px ${FONT}`;
    const tl = wrap(ctx, st.title || "", Wv - 144, 2);
    tl.forEach((l, k) => text(l, 72, Hv - 195 + k * 56, 48, 700));
    ctx.font = `400 26px ${FONT}`;
    wrap(ctx, st.text || "", Wv - 144, tl.length > 1 ? 1 : 2).forEach((l, k) => text(l, 72, Hv - 195 + tl.length * 56 + k * 36, 26, 400, "#e4e4e4"));
    ctx.globalAlpha = 1;
    // progress bar
    ctx.fillStyle = "rgba(255,255,255,.18)"; ctx.fillRect(0, Hv - 6, Wv, 6);
  };

  rec.start(500);
  const t0 = performance.now();
  let cur = -1;
  await new Promise<void>((resolve, reject) => {
    const tick = () => {
      if (signal.aborted) { reject(new DOMException("aborted", "AbortError")); return; }
      const t = (performance.now() - t0) / 1000;
      onProgress(Math.min(1, t / total));
      if (t >= total) { resolve(); return; }
      if (t < INTRO) drawIntro(t);
      else {
        let acc = INTRO, idx = -1;
        for (let k = 0; k < plan.length; k++) { if (t < acc + plan[k].dur) { idx = k; break; } acc += plan[k].dur; }
        if (idx === -1) drawOutro(t - acc);
        else {
          const p = plan[idx];
          if (idx !== cur) {
            if (cur >= 0) { const prev = plan[cur].media; if (prev?.kind === "video") prev.el.pause(); }
            cur = idx;
            if (p.media?.kind === "video") { p.media.el.currentTime = 0; p.media.el.play().catch(() => undefined); }
          }
          drawStep(p, t - acc);
          ctx.fillStyle = ACCENT; ctx.fillRect(0, Hv - 6, Wv * (t / total), 6);
        }
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }).finally(() => {
    plan.forEach((p) => { if (p.media?.kind === "video") p.media.el.pause(); });
    if (rec.state !== "inactive") rec.stop();
  });
  await done;
  const type = rec.mimeType || mime || "video/webm";
  return { blob: new Blob(chunks, { type }), ext: type.includes("mp4") ? "mp4" : "webm" };
}
