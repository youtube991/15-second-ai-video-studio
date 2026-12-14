import http from "node:http";
import { randomUUID } from "node:crypto";

const PORT = Number(process.env.PORT || 3000);
const HF_SPACE = "https://lightricks-ltx-2-5.hf.space";
const ALLOWED_ORIGINS = new Set(["https://one5-second-ai-video-studio-mobile.onrender.com"]);
const jobs = new Map();
const MAX_JOB_AGE = 30 * 60 * 1000;

function send(res, status, payload) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}
function videoUrl(item) {
  if (typeof item === "string") {
    if (/^https?:\/\//i.test(item)) return item;
    return item.startsWith("/") ? HF_SPACE + item : HF_SPACE + "/gradio_api/file=" + encodeURIComponent(item);
  }
  if (!item || typeof item !== "object") return "";
  if (item.url) return item.url;
  const path = item.path || item.video?.path || "";
  if (!path) return "";
  if (/^https?:\/\//i.test(path)) return path;
  return path.startsWith("/") ? HF_SPACE + path : HF_SPACE + "/gradio_api/file=" + encodeURIComponent(path);
}
async function readBody(req) {
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 20000) throw new Error("İstek çok büyük.");
  }
  return JSON.parse(body || "{}");
}
async function runJob(job, prompt, ratio, token) {
  try {
    job.stage = "submitting";
    job.message = "İstek ücretsiz GPU kuyruğuna gönderiliyor…";
    const height = ratio === "landscape" ? 832 : 1472;
    const width = ratio === "landscape" ? 1472 : 832;
    const submit = await fetch(HF_SPACE + "/gradio_api/call/run", {
      method: "POST",
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({ data: [prompt, null, height, width, 5, Math.floor(Math.random()*2147483647), "conv", true, true, false] }),
      signal: AbortSignal.timeout(90000)
    });
    if (!submit.ok) throw new Error("Hugging Face isteği kabul etmedi (HTTP " + submit.status + "): " + (await submit.text()).slice(0, 900));
    const accepted = await submit.json();
    if (!accepted.event_id) throw new Error("Video kuyruğundan istek numarası alınamadı.");
    job.stage = "queued";
    job.message = "İstek ücretsiz GPU kuyruğuna alındı.";
    job.eventId = accepted.event_id;

    const response = await fetch(HF_SPACE + "/gradio_api/call/run/" + encodeURIComponent(accepted.event_id), {
      headers: { Authorization: "Bearer " + token, Accept: "text/event-stream" },
      signal: AbortSignal.timeout(15 * 60 * 1000)
    });
    if (!response.ok) throw new Error("Kuyruk sonucu alınamadı (HTTP " + response.status + "): " + (await response.text()).slice(0, 900));
    if (!response.body) throw new Error("Video kuyruğundan akış yanıtı alınamadı.");

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let eventName = "";
    let dataLines = [];
    let completed = null;

    const handleEvent = () => {
      if (!dataLines.length) return;
      const raw = dataLines.join("\n");
      if (eventName === "status") {
        try {
          const status = JSON.parse(raw);
          if (status.stage === "pending") {
            job.stage = "queued";
            job.message = "Ücretsiz GPU kuyruğunda bekliyor." + (Number.isInteger(status.rank) ? " Sıra: " + (status.rank + 1) : "");
          } else if (status.stage === "generating") {
            job.stage = "generating";
            job.message = "GPU videonu oluşturuyor…";
          }
        } catch {}
      } else if (eventName === "estimation") {\n        try { const estimate = JSON.parse(raw); job.stage = "queued"; job.message = "Ücretsiz GPU kuyruğunda bekliyor." + (Number.isInteger(estimate.rank) ? " Sıra: " + (estimate.rank + 1) : ""); } catch {}\n      } else if (eventName === "process_starts" || eventName === "progress") {\n        job.stage = "generating";\n        job.message = "GPU videonu oluşturuyor…";\n      } else if (eventName === "complete") {
        completed = raw;
      } else if (eventName === "error") {
        throw new Error(raw || "Hugging Face video üretim hatası.");
      }
      eventName = "";
      dataLines = [];
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || "";
      for (const line of lines) {
        if (line.startsWith("event:")) eventName = line.slice(6).trim();
        else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
        else if (line === "") handleEvent();
      }
    }
    if (buffer.startsWith("data:")) dataLines.push(buffer.slice(5).trim());
    handleEvent();
    if (completed === null) throw new Error("Video üretimi tamamlanmadı; GPU kuyruğu bağlantıyı kapattı.");
    const data = JSON.parse(completed);
    const file = videoUrl(data?.[0]);
    if (!file) throw new Error("Motor tamamlandı ancak MP4 bağlantısı bulunamadı.");
    job.stage = "complete";
    job.message = "Video hazır.";
    job.result = { videoUrl: file, duration: data?.[3] || "" };
  } catch (error) {
    job.stage = "error";
    job.message = error?.name === "TimeoutError"
      ? "Video motoru zaman aşımına uğradı. Ücretsiz GPU kuyruğu çok yoğun olabilir."
      : (error?.message || "Bilinmeyen video motoru hatası.");
  }
}

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin || "";
  if (ALLOWED_ORIGINS.has(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }

  const url = new URL(req.url || "/", "http://" + (req.headers.host || "localhost"));
  if (req.method === "GET" && url.pathname === "/health") return send(res, 200, { ok: true, service: "15-second-ai-video-proxy" });
  if (!ALLOWED_ORIGINS.has(origin)) return send(res, 403, { error: "Bu uygulama adresine izin verilmiyor." });

  if (req.method === "POST" && url.pathname === "/api/generate") {
    try {
      const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
      if (!token.startsWith("hf_")) return send(res, 401, { error: "Hugging Face Read anahtarı eksik veya geçersiz." });
      const input = await readBody(req);
      const prompt = String(input.prompt || "").trim();
      const ratio = input.ratio === "landscape" ? "landscape" : "portrait";
      if (prompt.length < 8 || prompt.length > 1800) return send(res, 400, { error: "Açıklama 8-1800 karakter arasında olmalı." });
      const id = randomUUID();
      const job = { id, stage: "starting", message: "İstek hazırlanıyor.", createdAt: Date.now(), result: null };
      jobs.set(id, job);
      runJob(job, prompt, ratio, token);
      return send(res, 202, { ok: true, jobId: id });
    } catch (error) {
      return send(res, 400, { error: error?.message || "İstek okunamadı." });
    }
  }
  const match = req.method === "GET" && url.pathname.match(/^\/api\/jobs\/([a-f0-9-]+)$/i);
  if (match) {
    const job = jobs.get(match[1]);
    if (!job || Date.now() - job.createdAt > MAX_JOB_AGE) return send(res, 404, { error: "Video isteği bulunamadı veya süresi doldu." });
    return send(res, 200, { ok: true, stage: job.stage, message: job.message, result: job.result });
  }
  return send(res, 404, { error: "Bu adres bulunamadı." });
});
setInterval(() => {
  for (const [id, job] of jobs) if (Date.now() - job.createdAt > MAX_JOB_AGE) jobs.delete(id);
}, 5 * 60 * 1000).unref();
server.listen(PORT, "0.0.0.0", () => console.log("Video proxy listening on " + PORT));
