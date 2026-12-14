import { Client } from "https://cdn.jsdelivr.net/npm/@gradio/client@1.15.0/dist/index.min.js";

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
  return item.url || item.video?.url || item.path || item.video || "";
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
  showStatus("Video motoruna bağlanılıyor", "İstek LTX-2.5 ücretsiz ortak GPU kuyruğuna gönderiliyor. Model 15 saniyeye kadar bir süre seçecek; üretim süresi ve kota tüketimi değişebilir.");

  try {
    const client = await Client.connect("Lightricks/LTX-2.5", { token });
    showStatus("Üretim kuyruğunda", "İstek kabul edildi. Ücretsiz GPU sırasına göre bekleme olabilir.");

    const portrait = ratioEl.value === "portrait";
    const height = portrait ? 896 : 512;
    const width = portrait ? 512 : 896;

    // Space API order: prompt, image, height, width, duration_s, seed,
    // decoder, auto_len, randomize_seed, do_enhance.
    // auto_len is required for the Space's up-to-15-second mode.
    const result = await client.predict("/run", [
      prompt,
      null,
      height,
      width,
      5,
      42,
      "conv",
      true,
      true,
      true
    ]);

    const videoUrl = getVideoUrl(result?.data?.[0]);
    if (!videoUrl) {
      throw new Error("Video motoru yanıt verdi ancak MP4 bağlantısı alınamadı.");
    }

    resultVideo.src = videoUrl;
    downloadLink.href = videoUrl;
    if (actualLength) {
      actualLength.textContent = result?.data?.[3] || "Süre bilgisi alınamadı.";
    }
    resultPanel.hidden = false;
    statusPanel.hidden = true;
    resultVideo.load();
  } catch (error) {
    console.error(error);
    const message = error?.message || "Bilinmeyen bağlantı hatası.";
    showStatus("Video üretilemedi", message + " Ücretsiz GPU kuyruğu dolu, kota bitmiş veya Space geçici olarak erişilemiyor olabilir. Bu durumda tekrar denemeden önce hata mesajını kontrol et.", false);
  } finally {
    generateBtn.disabled = false;
    buttonLabel.textContent = "Videomu oluştur";
  }
});
