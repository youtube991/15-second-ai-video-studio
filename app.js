const API_BASE = "https://one5-second-ai-video-proxy.onrender.com";

const promptEl = document.querySelector("#prompt");
const ratioEl = document.querySelector("#ratio");
const tokenEl = document.querySelector("#hf-token");
const generateBtn = document.querySelector("#generate");
const buttonLabel = document.querySelector("#button-label");
const countEl = document.querySelector("#char-count");
const statusPanel = document.querySelector("#status-panel");
const statusTitle = document.querySelector("#status-title");
const statusText = document.querySelector("#status-text");
const spinner = document.querySelector("#spinner");
const resultPanel = document.querySelector("#result-panel");
const resultVideo = document.querySelector("#result-video");
const downloadLink = document.querySelector("#download-link");
const actualLength = document.querySelector("#actual-length");

promptEl.addEventListener("input", () => {
  countEl.textContent = promptEl.value.length + " / 1800";
});

function showStatus(title, message, loading = true) {
  statusPanel.hidden = false;
  statusTitle.textContent = title;
  statusText.textContent = message;
  spinner.hidden = !loading;
}

function resetResult() {
  resultPanel.hidden = true;
  resultVideo.pause();
  resultVideo.removeAttribute("src");
  downloadLink.removeAttribute("href");
  if (actualLength) actualLength.textContent = "";
}

function getVideoUrl(item) {
  if (typeof item === "string") return item;
  if (!item || typeof item !== "object") return "";
  const value = item.url || item.video?.url || item.path || item.video || "";
  if (typeof value !== "string") return "";
  if (/^https?:\\/\\//i.test(value)) return value;
  if (value.startsWith("/")) return `https://lightricks-ltx-2-5.hf.space${value}`;
  return `https://lightricks-ltx-2-5.hf.space/gradio_api/file=${encodeURIComponent(value)}`;
}

generateBtn.addEventListener("click", async () => {
  const prompt = promptEl.value.trim();
  if (prompt.length < 8) {
    showStatus("Biraz daha ayrıntı gerekli", "Lütfen videoda görmek istediklerini en az birkaç kelimeyle anlat.", false);
    return;
  }

  const token = tokenEl.value.trim();
  if (!token.startsWith("hf_")) {
    showStatus("Ücretsiz erişim anahtarı gerekli", "Hugging Face hesabından ücretsiz Read token oluşturup buraya gir. Anahtarı bu sohbetle paylaşma; yalnızca uygulamadaki kutuya yaz.", false);
    return;
  }

  generateBtn.disabled = true;
  buttonLabel.textContent = "Video hazırlanıyor…";
  resetResult();
  showStatus("Güvenli bağlantı kuruluyor", "İstek video sunucusuna iletiliyor. Sunucu ilk açılışta ücretsiz planda kısa süre uyanma bekleyebilir.");

  try {
    const response = await fetch(`${API_BASE}/api/generate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify({ prompt, ratio: ratioEl.value })
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.ok) {
      throw new Error(payload.error || `Video sunucusu hata verdi (HTTP ${response.status}).`);
    }

    showStatus("Video hazırlandı", "MP4 bağlantısı kontrol ediliyor…", false);
    const videoUrl = getVideoUrl(payload.data?.[0]);
    if (!videoUrl) {
      throw new Error("Video motoru yanıt verdi ancak MP4 bağlantısı alınamadı.");
    }

    resultVideo.src = videoUrl;
    downloadLink.href = videoUrl;
    if (actualLength) actualLength.textContent = payload.data?.[3] || "Süre bilgisi alınamadı.";
    resultPanel.hidden = false;
    statusPanel.hidden = true;
    resultVideo.load();
  } catch (error) {
    console.error("Video generation failed:", error);
    const message = error?.message || "Bilinmeyen bağlantı hatası.";
    showStatus("Video üretilemedi", message, false);
  } finally {
    generateBtn.disabled = false;
    buttonLabel.textContent = "Videomu oluştur";
  }
});
