const API_BASE = "https://one5-second-ai-video-proxy.onrender.com";
const HF_SPACE = "https://lightricks-ltx-2-5.hf.space";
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

promptEl.addEventListener("input", () => { countEl.textContent = promptEl.value.length + " / 1800"; });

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
function setVideoUrl(path) {
  if (typeof path !== "string" || !path) return "";
  if (/^https?:\/\//i.test(path)) return path;
  if (path.startsWith("/")) return HF_SPACE + path;
  return HF_SPACE + "/gradio_api/file=" + encodeURIComponent(path);
}
async function wait(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }

generateBtn.addEventListener("click", async () => {
  const prompt = promptEl.value.trim();
  if (prompt.length < 8) return showStatus("Biraz daha ayrıntı gerekli", "Lütfen videonu en az birkaç kelimeyle anlat.", false);
  const token = tokenEl.value.trim();
  if (!token.startsWith("hf_")) return showStatus("Erişim anahtarı gerekli", "Hugging Face Read anahtarını gir. Anahtarını bu sohbetle paylaşma.", false);

  generateBtn.disabled = true;
  buttonLabel.textContent = "Video hazırlanıyor…";
  resetResult();
  showStatus("Video sunucusu uyandırılıyor", "Ücretsiz sunucu ilk açılışta biraz zaman alabilir…");

  try {
    const health = await fetch(API_BASE + "/health", { cache: "no-store", signal: AbortSignal.timeout(120000) });
    if (!health.ok) throw new Error("Video sunucusu yanıt vermedi (HTTP " + health.status + "). Biraz sonra yeniden dene.");
    showStatus("İstek gönderiliyor", "Açıklaman video motoruna iletiliyor…");
    const start = await fetch(API_BASE + "/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": "Bearer " + token },
      body: JSON.stringify({ prompt, ratio: ratioEl.value }),
      signal: AbortSignal.timeout(120000)
    });
    const started = await start.json().catch(() => ({}));
    if (!start.ok || !started.jobId) throw new Error(started.error || "Video isteği başlatılamadı (HTTP " + start.status + ").");

    showStatus("Ücretsiz GPU kuyruğunda", "İsteğin kabul edildi. Üretim sırası kontrol ediliyor…");
    const deadline = Date.now() + 16 * 60 * 1000;
    while (Date.now() < deadline) {
      await wait(4000);
      const response = await fetch(API_BASE + "/api/jobs/" + encodeURIComponent(started.jobId), {
        cache: "no-store", signal: AbortSignal.timeout(30000)
      });
      const state = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(state.error || "Üretim durumu alınamadı.");
      if (state.stage === "starting" || state.stage === "submitting") {
        showStatus("Ücretsiz video motoruna bağlanılıyor", state.message || "Video isteği gönderiliyor…");
      } else if (state.stage === "queued") {
        showStatus("Ücretsiz GPU kuyruğunda", state.message || "Sıranın gelmesi bekleniyor…");
      } else if (state.stage === "generating") {
        showStatus("Video oluşturuluyor", state.message || "GPU videonu oluşturuyor…");
      } else if (state.stage === "error") {
        throw new Error(state.message || "Video üretimi başarısız oldu.");
      } else if (state.stage === "complete") {
        const videoUrl = setVideoUrl(state.result?.videoUrl);
        if (!videoUrl) throw new Error("Video tamamlandı ancak MP4 adresi alınamadı.");
        resultVideo.src = videoUrl;
        downloadLink.href = videoUrl;
        if (actualLength) actualLength.textContent = state.result?.duration || "Süre bilgisi alınamadı.";
        resultPanel.hidden = false;
        statusPanel.hidden = true;
        resultVideo.load();
        return;
      }
    }
    throw new Error("Video üretimi 16 dakika içinde tamamlanmadı. Ücretsiz GPU kuyruğu çok yoğun olabilir.");
  } catch (error) {
    console.error("Video generation failed:", error);
    showStatus("Video üretilemedi", error?.message || "Bilinmeyen bağlantı hatası.", false);
  } finally {
    generateBtn.disabled = false;
    buttonLabel.textContent = "Videomu oluştur";
  }
});
