import http from "node:http";

const PORT = Number(process.env.PORT || 3000);
const HF_SPACE = "https://lightricks-ltx-2-5.hf.space";
const ALLOWED_ORIGINS = new Set([
  "https://one5-second-ai-video-studio-mobile.onrender.com"
]);

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin || "";
  if (ALLOWED_ORIGINS.has(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.setHeader("Cache-Control", "no-store");

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    return res.end();
  }

  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);

  if (req.method === "GET" && url.pathname === "/health") {
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    return res.end(JSON.stringify({ ok: true, service: "15-second-ai-video-proxy" }));
  }

  if (req.method !== "POST" || url.pathname !== "/api/generate") {
    res.writeHead(404, { "Content-Type": "application/json; charset=utf-8" });
    return res.end(JSON.stringify({ error: "Bu adres bulunamadı." }));
  }

  if (!ALLOWED_ORIGINS.has(origin)) {
    res.writeHead(403, { "Content-Type": "application/json; charset=utf-8" });
    return res.end(JSON.stringify({ error: "Bu uygulama adresine izin verilmiyor." }));
  }

  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
  if (!token.startsWith("hf_")) {
    res.writeHead(401, { "Content-Type": "application/json; charset=utf-8" });
    return res.end(JSON.stringify({ error: "Hugging Face Read anahtarı eksik veya geçersiz." }));
  }

  let body = "";
  try {
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 20_000) throw new Error("İstek çok büyük.");
    }
    const input = JSON.parse(body || "{}");
    const prompt = String(input.prompt || "").trim();
    const ratio = input.ratio === "landscape" ? "landscape" : "portrait";

    if (prompt.length < 8 || prompt.length > 1800) {
      res.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
      return res.end(JSON.stringify({ error: "Açıklama 8-1800 karakter arasında olmalı." }));
    }

    const height = ratio === "portrait" ? 896 : 512;
    const width = ratio === "portrait" ? 512 : 896;
    const headers = {
      "Authorization": `Bearer ${token}`,
      "Content-Type": "application/json"
    };

    const submit = await fetch(`${HF_SPACE}/gradio_api/call/run`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        data: [prompt, null, height, width, 5, 42, "conv", true, true, true]
      }),
      signal: AbortSignal.timeout(90_000)
    });

    if (!submit.ok) {
      const detail = (await submit.text()).slice(0, 1200);
      throw new Error(`Hugging Face isteği kabul etmedi (HTTP ${submit.status}). ${detail}`);
    }

    const submitted = await submit.json();
    if (!submitted.event_id) {
      throw new Error("Video kuyruğundan geçerli bir istek numarası alınamadı.");
    }

    const resultResponse = await fetch(
      `${HF_SPACE}/gradio_api/call/run/${encodeURIComponent(submitted.event_id)}`,
      { headers: { "Authorization": `Bearer ${token}`, "Accept": "text/event-stream" }, signal: AbortSignal.timeout(15 * 60_000) }
    );

    if (!resultResponse.ok) {
      const detail = (await resultResponse.text()).slice(0, 1200);
      throw new Error(`Video sonucu alınamadı (HTTP ${resultResponse.status}). ${detail}`);
    }

    const stream = await resultResponse.text();
    let eventName = "";
    const dataLines = [];
    let completed = null;
    for (const line of stream.split(/\r?\n/)) {
      if (line.startsWith("event:")) eventName = line.slice(6).trim();
      else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
      else if (line === "" && dataLines.length) {
        const raw = dataLines.join("\n");
        if (eventName === "complete") completed = raw;
        if (eventName === "error") throw new Error(raw || "Hugging Face video üretim hatası.");
        eventName = "";
        dataLines.length = 0;
      }
    }
    if (completed === null && dataLines.length && eventName === "complete") completed = dataLines.join("\n");
    if (completed === null) {
      const tail = stream.slice(-1600);
      throw new Error(`Video tamamlanmadı veya kuyruk yanıtı kesildi. ${tail}`);
    }

    let data;
    try { data = JSON.parse(completed); }
    catch { throw new Error("Video motorundan okunamayan bir sonuç geldi."); }

    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    return res.end(JSON.stringify({ ok: true, data }));
  } catch (error) {
    const message = error?.name === "TimeoutError"
      ? "Video motoru zaman aşımına uğradı. Ücretsiz GPU kuyruğu yoğun olabilir."
      : (error?.message || "Beklenmeyen sunucu hatası.");
    res.writeHead(502, { "Content-Type": "application/json; charset=utf-8" });
    return res.end(JSON.stringify({ error: message }));
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Video proxy listening on ${PORT}`);
});
