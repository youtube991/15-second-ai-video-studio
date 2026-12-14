# 15 Saniye AI Video Stüdyosu

Telefon tarayıcısında çalışan, mobil öncelikli metinden video arayüzü.

## Mevcut yapı
- Dikey ve yatay format seçimi.
- Türkçe metin promptu.
- LTX-2.5 Gradio API bağlantısı.
- MP4 önizleme ve indirme alanı.
- Video isteği doğrudan tarayıcıdan Hugging Face'e gider; bu uygulamanın sunucusunda Hugging Face anahtarı tutulmaz.

## Ücretsiz kullanım sınırı
LTX-2.5 Space, paylaşımlı ZeroGPU xlarge altyapısı kullanır. Hugging Face'in ücretsiz hesap kotası günlük 5 GPU dakikasıdır; xlarge kullanımı kotayı iki kat hızlı tüketir. 15 saniyelik, seçilen çözünürlükteki bir üretim bu kotanın neredeyse tamamını kullanabilir. Ücretsiz ve sınırsız üretim garanti edilemez.

## Dağıtım
Render Static Site: https://one5-second-ai-video-studio.onrender.com

## Durum
Mobil arayüz ve API istemcisi depoya eklendi. Gerçek MP4 üretimi, canlı ortamda kullanıcı hesabıyla uçtan uca test edilmeden tamamlandı sayılmaz.
