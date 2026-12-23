/**
 * Hochkant-Ergebniskarte (1080×1600) & Web-Share-API für „Auf de schwäbsche Eisebahne“
 */
(function () {
  const DEFAULT_URL = "https://matthiasend.github.io/Eisabahna/";
  const IMAGE_CACHE = {};
  let embeddedPromise = null;

  // Über file:// geladene Bilder sperren das Canvas (toBlob → SecurityError).
  // Nur dann werden dieselben Bilder als Data-URLs aus share-assets.js nachgeladen.
  function loadEmbeddedImages() {
    if (!embeddedPromise) {
      embeddedPromise = new Promise((resolve) => {
        const script = document.createElement("script");
        script.onload = () => resolve(window.EisebahneShareAssets || {});
        script.onerror = () => resolve({});
        script.src = "share-assets.js";
        document.head.appendChild(script);
      });
    }
    return embeddedPromise;
  }

  async function loadImage(path) {
    if (IMAGE_CACHE[path]) return IMAGE_CACHE[path];
    let src = path;
    if (window.location.protocol === "file:") {
      src = (await loadEmbeddedImages())[path];
      if (!src) return null;
    }
    return new Promise((resolve) => {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => {
        IMAGE_CACHE[path] = img;
        resolve(img);
      };
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  function getShareUrl() {
    if (window.location && /^https?:/.test(window.location.protocol) && !/localhost|127\.0\.0\.1/.test(window.location.hostname)) {
      return window.location.origin + window.location.pathname;
    }
    return DEFAULT_URL;
  }

  function formatNumber(n) {
    try {
      return Number(n || 0).toLocaleString("de-DE");
    } catch {
      return String(n || 0);
    }
  }

  function drawCornerOrnament(ctx, x, y, sx, sy) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sx, sy);
    ctx.strokeStyle = "#5c4529";
    ctx.fillStyle = "#c69a49";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 38);
    ctx.quadraticCurveTo(0, 0, 38, 0);
    ctx.moveTo(8, 30);
    ctx.quadraticCurveTo(8, 8, 30, 8);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(10, 10, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  async function renderScoreCard(stats) {
    const W = 1080;
    const H = 1600;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");

    if (document.fonts && document.fonts.ready) {
      try {
        await document.fonts.ready;
      } catch {}
    }

    const [bannerImg, signImg, brezelImg, qrImg] = await Promise.all([
      loadImage("assets/web/ui/share_banner.webp"),
      loadImage("assets/web/ui/station_sign.webp"),
      loadImage("assets/web/brezel.webp"),
      loadImage("assets/web/ui/share_qr.png")
    ]);

    // 1. Warmer Pergament-Hintergrund
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, "#f5efdc");
    bgGrad.addColorStop(0.55, "#ede3c7");
    bgGrad.addColorStop(1, "#dfd1ad");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Dezente Papier-Körnung
    for (let i = 0; i < 1600; i++) {
      const rx = ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1;
      const ry = ((Math.sin(i * 78.233) * 43758.5453) % 1 + 1) % 1;
      ctx.fillStyle = i % 2 === 0 ? "rgba(36, 28, 21, 0.032)" : "rgba(255, 252, 240, 0.045)";
      ctx.fillRect(rx * W, ry * H, 2.5, 2.5);
    }

    // 2. Historischer Kupferstich-Doppelrahmen mit Fahrkarten-Einkerbungen
    const pad = 34;
    ctx.strokeStyle = "#241c15";
    ctx.lineWidth = 5;
    ctx.strokeRect(pad, pad, W - pad * 2, H - pad * 2);

    ctx.strokeStyle = "#9b7b42";
    ctx.lineWidth = 2.5;
    ctx.strokeRect(pad + 12, pad + 12, W - (pad + 12) * 2, H - (pad + 12) * 2);

    drawCornerOrnament(ctx, pad + 18, pad + 18, 1, 1);
    drawCornerOrnament(ctx, W - pad - 18, pad + 18, -1, 1);
    drawCornerOrnament(ctx, pad + 18, H - pad - 18, 1, -1);
    drawCornerOrnament(ctx, W - pad - 18, H - pad - 18, -1, -1);

    // 3. Schieferblaues Emailleschild oben als Titel
    const signW = 900;
    const signH = 152;
    const signX = (W - signW) * 0.5;
    const signY = 76;
    if (signImg) {
      ctx.save();
      ctx.shadowColor = "rgba(24, 17, 10, 0.28)";
      ctx.shadowBlur = 16;
      ctx.shadowOffsetY = 6;
      ctx.drawImage(signImg, signX, signY, signW, signH);
      ctx.restore();
    } else {
      ctx.fillStyle = "#2a3f4f";
      ctx.fillRect(signX, signY, signW, signH);
    }

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#2a3f4f";
    ctx.font = '800 38px "Cinzel", Georgia, serif';
    ctx.fillText("AUF DE SCHWÄBSCHE EISEBAHNE", W * 0.5, signY + signH * 0.52);

    // 4. Großes Gruppenbild aller 4 Charaktere im Kupferstich-Rahmen
    const imgW = 920;
    const imgH = 650;
    const imgX = (W - imgW) * 0.5;
    const imgY = 258;

    ctx.save();
    ctx.shadowColor = "rgba(24, 17, 10, 0.28)";
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = "#f4edd9";
    ctx.fillRect(imgX - 8, imgY - 8, imgW + 16, imgH + 16);
    ctx.restore();

    if (bannerImg) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(imgX, imgY, imgW, imgH);
      ctx.clip();
      const scale = Math.max(imgW / bannerImg.width, imgH / bannerImg.height);
      const dw = bannerImg.width * scale;
      const dh = bannerImg.height * scale;
      ctx.drawImage(bannerImg, imgX + (imgW - dw) * 0.5, imgY + (imgH - dh) * 0.5, dw, dh);
      ctx.restore();
    }

    ctx.strokeStyle = "#241c15";
    ctx.lineWidth = 4;
    ctx.strokeRect(imgX, imgY, imgW, imgH);

    // 5. Schwäbischer Spruch
    ctx.fillStyle = "#8f392c";
    ctx.font = 'italic 700 48px "EB Garamond", Georgia, serif';
    ctx.fillText("„Guck a’mol do na!“", W * 0.5, 976);

    // Feine Trennlinie mit Raute
    ctx.strokeStyle = "rgba(60, 46, 32, 0.35)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(140, 1018);
    ctx.lineTo(495, 1018);
    ctx.moveTo(585, 1018);
    ctx.lineTo(940, 1018);
    ctx.stroke();
    ctx.fillStyle = "#c69a49";
    ctx.font = '700 28px Georgia, serif';
    ctx.fillText("♦", W * 0.5, 1019);

    // 6. Großer Punktestand (Hero-Zahl)
    ctx.fillStyle = "#4a3c2f";
    ctx.font = '700 24px "Cinzel", Georgia, serif';
    ctx.fillText("PUNKTE", W * 0.5, 1068);

    ctx.fillStyle = "#241c15";
    ctx.font = '800 112px "Cinzel", Georgia, serif';
    ctx.fillText(formatNumber(stats.score), W * 0.5, 1158);

    // Optionaler roter Stempel „NEUER REKORD!“
    if (stats.isNewRecord) {
      ctx.save();
      ctx.translate(W - 210, 1098);
      ctx.rotate(-0.16);
      ctx.strokeStyle = "#9b3124";
      ctx.fillStyle = "rgba(155, 49, 36, 0.1)";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.roundRect(-142, -36, 284, 72, 8);
      ctx.fill();
      ctx.stroke();
      ctx.lineWidth = 2;
      ctx.strokeRect(-134, -28, 268, 56);
      ctx.fillStyle = "#9b3124";
      ctx.font = '800 26px "Cinzel", Georgia, serif';
      ctx.fillText("NEUER REKORD!", 0, 2);
      ctx.restore();
    }

    // 7. Drei Statistik-Kacheln (Brezeln, Station & Runde, Rekord)
    const boxY = 1214;
    const boxH = 158;
    const boxW = 286;
    const gap = 31;
    const startX = (W - (boxW * 3 + gap * 2)) * 0.5;
    const stationText = stats.lap > 1 ? `${stats.station}` : stats.station;
    const stationSub = stats.lap > 1 ? `Runde ${stats.lap}` : "Station";

    const tiles = [
      { label: "BREZELN", value: formatNumber(stats.brezels), icon: brezelImg },
      { label: stationSub.toUpperCase(), value: stationText, icon: null },
      { label: stats.retiree ? "RENTNER-REKORD" : "REKORD", value: formatNumber(stats.bestScore), icon: null }
    ];

    tiles.forEach((tile, idx) => {
      const bx = startX + idx * (boxW + gap);
      ctx.fillStyle = "rgba(255, 250, 238, 0.72)";
      ctx.strokeStyle = "#3c2e20";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(bx, boxY, boxW, boxH, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#4a3c2f";
      ctx.font = '700 22px "Cinzel", Georgia, serif';
      ctx.fillText(tile.label, bx + boxW * 0.5, boxY + 40);

      if (tile.icon) {
        ctx.drawImage(tile.icon, bx + boxW * 0.5 - 74, boxY + 70, 54, 54);
        ctx.fillStyle = "#241c15";
        ctx.font = '800 46px "Cinzel", Georgia, serif';
        ctx.textAlign = "left";
        ctx.fillText(tile.value, bx + boxW * 0.5 - 8, boxY + 101);
        ctx.textAlign = "center";
      } else {
        ctx.fillStyle = "#241c15";
        const fontSize = tile.value.length > 9 ? 32 : 42;
        ctx.font = `800 ${fontSize}px "Cinzel", Georgia, serif`;
        ctx.fillText(tile.value, bx + boxW * 0.5, boxY + 102);
      }
    });

    // 8. Fahrkarten-Fußzeile mit Spiel-URL & Sepia-QR-Code (auf iOS direkt im Bild antippbar!)
    const footerX = 80;
    const footerY = 1402;
    const footerW = W - 160;
    const footerH = 134;
    ctx.fillStyle = "#2a3f4f";
    ctx.beginPath();
    ctx.roundRect(footerX, footerY, footerW, footerH, 8);
    ctx.fill();

    const displayUrl = getShareUrl().replace(/^https?:\/\//, "").replace(/\/$/, "");
    if (qrImg) {
      const qrSize = 112;
      const qrX = footerX + footerW - qrSize - 14;
      const qrY = footerY + (footerH - qrSize) * 0.5;

      // Linker Textbereich zentriert im freien Raum neben dem QR-Code
      const textCenterX = footerX + (qrX - footerX) * 0.5;
      ctx.fillStyle = "#dfc27f";
      ctx.font = '700 21px "Cinzel", Georgia, serif';
      ctx.fillText("JETZT MITFAHRE · QR-CODE SCANNEN", textCenterX, footerY + 46);

      ctx.fillStyle = "#f4edd9";
      ctx.font = '700 28px "Cinzel", Georgia, serif';
      ctx.fillText(displayUrl, textCenterX, footerY + 88);

      // Gestochen scharfer Sepia-QR-Code rechts
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(qrX, qrY, qrSize, qrSize, 6);
      ctx.clip();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);
      ctx.restore();

      ctx.strokeStyle = "#c69a49";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(qrX, qrY, qrSize, qrSize, 6);
      ctx.stroke();
    } else {
      ctx.fillStyle = "#f4edd9";
      ctx.font = '700 26px "Cinzel", Georgia, serif';
      ctx.fillText(`JETZT MITFAHRE · ${displayUrl}`, W * 0.5, footerY + footerH * 0.5);
    }

    return canvas;
  }

  function canvasToBlob(canvas) {
    return new Promise((resolve) => {
      canvas.toBlob((blob) => resolve(blob), "image/jpeg", 0.92);
    });
  }

  let preparedKey = null;
  let preparedPromise = null;

  function statsKey(stats) {
    return `${stats.score}|${stats.brezels}|${stats.station}|${stats.lap}|${stats.bestScore}|${stats.isNewRecord ? 1 : 0}|${stats.retiree ? 1 : 0}`;
  }

  function preload() {
    loadImage("assets/web/ui/share_banner.webp");
    loadImage("assets/web/ui/station_sign.webp");
    loadImage("assets/web/brezel.webp");
    loadImage("assets/web/ui/share_qr.png");
  }

  function prepare(stats) {
    const key = statsKey(stats);
    if (preparedKey === key && preparedPromise) return preparedPromise;
    preparedKey = key;
    preparedPromise = (async () => {
      const canvas = await renderScoreCard(stats);
      const blob = await canvasToBlob(canvas);
      if (!blob) return null;
      const file = new File([blob], "eisebahne-ergebnis.jpg", { type: "image/jpeg" });
      return { blob, file };
    })();
    return preparedPromise;
  }

  async function shareResult(stats) {
    const shareUrl = getShareUrl();
    const lapText = stats.lap > 1 ? ` (Runde ${stats.lap})` : "";
    const text = `Guck a’mol do na! I han ${formatNumber(stats.score)} Punkte ond ${formatNumber(stats.brezels)} Brezeln bis ${stats.station}${lapText} auf de schwäbsche Eisebahne${stats.retiree ? " em Rentner-Modus" : ""} gschafft! 🐐🚂 ${shareUrl}`;

    const ready = await prepare(stats);
    if (!ready || !ready.blob || !ready.file) return { status: "error" };
    const { blob, file } = ready;

    // 1. Nativer Share-Dialog: IMMER nur `{ files: [file] }` teilen (kein text/title!).
    // Dadurch zeigen WhatsApp, Threema, Signal & Telegram auf iOS und Android zuverlässig das Bild mit QR-Code.
    if (navigator.share) {
      try {
        if (!navigator.canShare || navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file] });
          return { status: "shared" };
        }
      } catch (err) {
        if (err && err.name === "AbortError") {
          return { status: "cancelled" };
        }
      }
    }

    // 2. Desktop-Fallback: JPG herunterladen + Text & Link in Zwischenablage kopieren
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "eisebahne-ergebnis.jpg";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);

    let copied = false;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        copied = true;
      } catch {}
    }

    return { status: copied ? "downloaded_copied" : "downloaded" };
  }

  window.EisebahneShare = { shareResult, renderScoreCard, preload, prepare };
})();
