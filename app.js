import { Client } from "https://cdn.jsdelivr.net/npm/@gradio/client@2.8.0/dist/index.min.js";

const SPACE = "Lightricks/LTX-2.5";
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
  if (typeof item === "string") {
    if (/^https?:\/\//i.test(item)) return item;
    if (item.startsWith("/")) return `https://lightricks-ltx-2-5.hf.space${item}`;
    return `https://lightricks-ltx-2-5.hf.space/gradio_api/file=${encodeURIComponent(item)}`;
  }
  if (!item || typeof item !== "object") return "";
  if (item.url) return item.url;
  const path = item.path || item.video?.path || "";
  if (!path) return "";
  if (/^https?:\/\//i.test(path)) return path;
  if (path.startsWith("/")) return `https://lightricks-ltx-2-5.hf.space${path}`;
  return `https://lightricks-ltx-2-5.hf.space/gradio_api/file=${encodeURIComponent(path)}`;
}

function describeStatus(status) {
  if (!status) return;
  if (status.stage === "pending") {
    const position = Number.isInteger(status.position) ? ` Sıradaki konumun: ${status.position + 1}.` : "";
    const eta = Number.isFinite(status.eta) ? ` Tahmini bekleme: yaklaşık ${Math.max(1, Math.ceil(status.eta / 60))} dk.` : "";
    showStatus("Ücretsiz GPU kuyruğunda", `İsteğin kabul edildi, üretim sırası bekleniyor.${position}${eta}`);
  } else if (status.stage === "generating") {
    showStatus("Video oluşturuluyor", "GPU isteğini işliyor. Bu aşamada sayfayı kapatma.");
  } else if (status.stage === "complete") {
    showStatus("Üretim tamamlandı", "Video dosyası hazırlanıyor…", false);
  } else if (status.stage === "error") {
    throw new Error(status.message || "Ücretsiz video motoru isteği tamamlayamadı.");
  }
}

generateBtn.addEventListener("click", async () => {
  const prompt = promptEl.value.trim();
  if (prompt.length < 8) {
    showStatus("Biraz daha ayrıntı gerekli", "Lütfen videoda görmek istediklerini en az birkaç kelimeyle anlat.", false);
    return;
  }

  const token = tokenEl.value.trim();
  if (!token.startsWith("hf_")) {
    showStatus("Ücretsiz erişim anahtarı gerekli", "Hugging Face Read anahtarını buraya gir. Anahtarı bu sohbetle paylaşma.", false);
    return;
  }

  generateBtn.disabled = true;
  buttonLabel.textContent = "Video hazırlanıyor…";
  resetResult();
  showStatus("Hugging Face'e bağlanılıyor", "Ücretsiz GPU hizmetiyle doğrudan güvenli bağlantı kuruluyor…");

  try {
    const client = await Client.connect(SPACE, {
      token,
      events: ["data", "status"],
      space_status: (spaceStatus) => {
        if (spaceStatus?.status === "sleeping") {
          showStatus("Video motoru uyandırılıyor", "Hugging Face ücretsiz sunucusu açılıyor. Biraz sürebilir.");
        } else if (spaceStatus?.status === "building") {
          showStatus("Video motoru hazırlanıyor", "Hugging Face hizmeti başlatılıyor.");
        } else if (spaceStatus?.status === "error" || spaceStatus?.status === "space_error") {
          showStatus("Video motoru şu anda erişilemiyor", spaceStatus.message || "Hugging Face hizmeti hata verdi.", false);
        } else if (spaceStatus?.status === "running") {
          showStatus("Bağlantı kuruldu", "İsteğin ücretsiz GPU kuyruğuna gönderiliyor…");
        }
      }
    });

    showStatus("Bağlantı kuruldu", "Video isteği ücretsiz GPU kuyruğuna gönderiliyor…");
    const isPortrait = ratioEl.value !== "landscape";
    const height = isPortrait ? 1472 : 832;
    const width = isPortrait ? 832 : 1472;
    const submission = client.submit("/run", [
      prompt,
      null,
      height,
      width,
      5,
      Math.floor(Math.random() * 2147483647),
      "conv",
      true,
      true,
      false
    ]);

    let finalData = null;
    for await (const message of submission) {
      if (message.type === "status") {
        describeStatus(message);
      } else if (message.type === "data") {
        finalData = message.data;
      }
    }

    if (!finalData || !Array.isArray(finalData) || !finalData[0]) {
      throw new Error("GPU isteği sona erdi ancak video dosyası dönmedi. Ücretsiz kuyruk hatası olabilir.");
    }

    const videoUrl = getVideoUrl(finalData[0]);
    if (!videoUrl) {
      throw new Error("Video üretildi ancak MP4 dosya bağlantısı alınamadı.");
    }

    resultVideo.src = videoUrl;
    downloadLink.href = videoUrl;
    if (actualLength) actualLength.textContent = finalData[3] || "Süre bilgisi alınamadı.";
    resultPanel.hidden = false;
    statusPanel.hidden = true;
    resultVideo.load();
  } catch (error) {
    console.error("Video generation failed:", error);
    showStatus("Video üretilemedi", error?.message || "Bilinmeyen bağlantı hatası.", false);
  } finally {
    generateBtn.disabled = false;
    buttonLabel.textContent = "Videomu oluştur";
  }
});
