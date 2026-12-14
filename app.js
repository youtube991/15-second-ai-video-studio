import { Client } from "https://esm.sh/@gradio/client@1.15.0";

const promptEl = document.querySelector("#prompt");
const ratioEl = document.querySelector("#ratio");\nconst tokenEl = document.querySelector("#hf-token");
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
}
function getVideoUrl(item) {
  if (typeof item === "string") return item;
  if (item && typeof item === "object") return item.url || item.video || item.path || "";
  return "";
}

generateBtn.addEventListener("click", async () => {
  const prompt = promptEl.value.trim();
  if (prompt.length < 8) {
    showStatus("Biraz daha ayrıntı gerekli", "Lütfen videoda görmek istediklerini en az birkaç kelimeyle anlat.", false);
    return;
  }

  generateBtn.disabled = true;
  buttonLabel.textContent = "Video hazırlanıyor…";
  resetResult();
  showStatus("Video motoruna bağlanılıyor", "15 saniyelik üretim isteği ücretsiz ortak GPU kuyruğuna gönderiliyor. Token olmadan günlük anonim kota yetersiz kalabilir. Bu işlem birkaç dakika sürebilir.");

  try {
    const token = tokenEl.value.trim();\n    if (!token.startsWith("hf_")) {\n      showStatus("Ücretsiz erişim anahtarı gerekli", "15 saniyelik üretim için Hugging Face hesabından ücretsiz Read token oluşturup buraya gir. Anahtar yalnızca doğrudan Hugging Face’e gönderilir.", false);\n      generateBtn.disabled = false;\n      buttonLabel.textContent = "Videomu oluştur";\n      return;\n    }\n    const client = await Client.connect("Lightricks/LTX-2.5", { token });
    showStatus("Üretim kuyruğunda", "İsteğin video motoruna iletildi. Kuyruk yoğunluğuna göre bekleme süresi değişebilir.");
    const portrait = ratioEl.value === "portrait";
    const height = portrait ? 896 : 512;
    const width = portrait ? 512 : 896;
    const result = await client.predict("/run", [
      prompt,
      null,
      height,
      width,
      15,
      42,
      "conv",
      false,
      true,
      true
    ]);

    const videoUrl = getVideoUrl(result?.data?.[0]);
    if (!videoUrl) {
      throw new Error("Motor yanıt verdi ancak MP4 bağlantısı alınamadı. Lütfen tekrar dene.");
    }

    resultVideo.src = videoUrl;
    downloadLink.href = videoUrl;
    resultPanel.hidden = false;
    statusPanel.hidden = true;
    resultVideo.load();
  } catch (error) {
    console.error(error);
    const message = error?.message || "Bilinmeyen bağlantı hatası.";
    showStatus("Video üretilemedi", message + " Ücretsiz GPU sırası dolu veya hizmet geçici olarak erişilemez olabilir. Bir süre sonra tekrar deneyebilirsin.", false);
  } finally {
    generateBtn.disabled = false;
    buttonLabel.textContent = "Videomu oluştur";
  }
});