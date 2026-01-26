import React, {
  useState,
  useEffect,
  useRef,
  useCallback,
} from "react";
import QRCode from "qrcode";
import jsPDF from "jspdf";

// ===== helper: build vCard =====
function buildVCard(form) {
  const lines = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `N:${form.lastName};${form.firstName};;;`,
    `FN:${form.firstName} ${form.lastName}`.trim(),
    form.company && `ORG:${form.company}`,
    form.title && `TITLE:${form.title}`,
    form.phone && `TEL;TYPE=CELL,VOICE:${form.phone}`,
    form.email && `EMAIL;TYPE=INTERNET:${form.email}`,
    form.website && `URL:${form.website}`,
    (form.city || form.country) &&
      `ADR;TYPE=WORK:;;${form.city || ""};;;${
        form.country || ""
      };`,
    form.note && `NOTE:${form.note.replace(/\n/g, "\\n")}`,
    "END:VCARD",
  ].filter(Boolean);
  return lines.join("\n");
}

// ===== helper: load image from dataURL or URL =====
function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}



// ===== print & size helpers =====
function mmToPx(mm, dpi = 300) {
  return Math.round((mm / 25.4) * dpi);
}

const TEMPLATE_OPTIONS = [
  { id: "web", label: "Web (1200×630)", w: 1200, h: 630, kind: "px" },
  { id: "85x55", label: "85×55 mm", w: 85, h: 55, kind: "mm" },
  { id: "90x50", label: "90×50 mm", w: 90, h: 50, kind: "mm" },
  { id: "square", label: "Square (65×65 mm)", w: 65, h: 65, kind: "mm" },];

export default function QRBusinessCardStudio() {
  // ===== contact form =====
  const [form, setForm] = useState({
    firstName: "Illia",
    lastName: "Zhovneruk",
    title: "Product Designer",
    company: "Studio",
    phone: "+48 736 532 767",
    email: "illia@example.com",
    website: "https://example.com",
    city: "Wroclaw",
    country: "Poland",
    note: "",
  });

  // ===== style & layout =====
  const [gradientFrom, setGradientFrom] = useState("#0ea5e9");
  const [gradientTo, setGradientTo] = useState("#22c55e");

  // ===== templates / sizes =====
  const [templateId, setTemplateId] = useState("web");

  // ===== left panel sections =====
  const [activeSection, setActiveSection] = useState("qr"); // text | qr | bg | tpl | export

  // ===== print preparation =====
  const [exportDpi, setExportDpi] = useState(300);
  const [export300, setExport300] = useState(true);
  const [cropMarks, setCropMarks] = useState(false);  const [showSafeZone, setShowSafeZone] = useState(false);


  const [mode, setMode] = useState("qr+text"); // qr+text | qr-only

  // positions and sizes are normalized (0..1) so they work for any resolution
  const [qrPosition, setQrPosition] = useState({ x: 0.75, y: 0.5 });
  const [qrScale, setQrScale] = useState(0.85); // 1 = 100%

  // QR logo (center)
  const [qrLogoDataUrl, setQrLogoDataUrl] = useState(null);
  const [qrLogoEnabled, setQrLogoEnabled] = useState(false);
  const [qrLogoScale, setQrLogoScale] = useState(0.22); // relative to QR size

  const [textPosition, setTextPosition] = useState({ x: 0.08, y: 0.28 });

  // text appearance
  const FONT_OPTIONS = [
    { id: "system", label: "System", css: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial' },
    { id: "serif", label: "Serif", css: 'ui-serif, Georgia, Cambria, "Times New Roman", Times' },
    { id: "mono", label: "Monospace", css: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace' },
    { id: "rounded", label: "Rounded", css: 'ui-rounded, "Arial Rounded MT Bold", "Trebuchet MS", Arial' },
  ];
  const [textFont, setTextFont] = useState("system");
  const [textColor, setTextColor] = useState("#0f172a");

  // text styling (applied in preview + exports)
  const [textScale, setTextScale] = useState(1); // 1 = 100%
  const [textLetterSpacing, setTextLetterSpacing] = useState(0); // px

  const [textShadowEnabled, setTextShadowEnabled] = useState(false);
  const [textShadowBlur, setTextShadowBlur] = useState(8);
  const [textShadowOffsetX, setTextShadowOffsetX] = useState(0);
  const [textShadowOffsetY, setTextShadowOffsetY] = useState(8);
  const [textShadowColor, setTextShadowColor] = useState('#000000');

  const [textStrokeEnabled, setTextStrokeEnabled] = useState(false);
  const [textStrokeWidth, setTextStrokeWidth] = useState(2);
  const [textStrokeColor, setTextStrokeColor] = useState('#000000');
  const [textStrokeBlur, setTextStrokeBlur] = useState(0);

  const [textGlowEnabled, setTextGlowEnabled] = useState(false);
  const [textGlowBlur, setTextGlowBlur] = useState(16);
  const [textGlowColor, setTextGlowColor] = useState('#22c55e');

  const template = TEMPLATE_OPTIONS.find((t) => t.id === templateId) || TEMPLATE_OPTIONS[0];
  const baseW = template.kind === "mm" ? mmToPx(template.w, exportDpi) : template.w;
  const baseH = template.kind === "mm" ? mmToPx(template.h, exportDpi) : template.h;

  // logical card size in pixels (used for preview and export)
  const cardW = baseW;
  const cardH = baseH;

  useEffect(() => {
    // auto layout on template change to avoid overlaps
    const baseQr = 420;
    const landscape = cardW >= cardH;
    const isSquare = Math.abs(cardW - cardH) < 2;

    // target QR size: in landscape take ~42% of width; otherwise ~55% of width
    const target = landscape ? Math.min(cardH * 0.78, cardW * 0.42) : Math.min(cardH * 0.48, cardW * 0.72);
    const nextScale = Math.max(0.28, Math.min(1.0, target / baseQr));

    setQrScale(nextScale);

    // place elements in safe default positions
    if (landscape) {
      setTextPosition({ x: 0.08, y: 0.28 });
      setQrPosition({ x: 0.74, y: 0.55 });
    } else if (isSquare) {
      setTextPosition({ x: 0.08, y: 0.25 });
      setQrPosition({ x: 0.70, y: 0.62 });
    } else {
      // portrait (if any)
      setTextPosition({ x: 0.08, y: 0.20 });
      setQrPosition({ x: 0.70, y: 0.60 });
    }
  }, [templateId, cardW, cardH]);




  const [showGlass, setShowGlass] = useState(false);
  const [glassScale, setGlassScale] = useState(1);
  const [showSparkles, setShowSparkles] = useState(true);

  // drag mode: what we move with the mouse
  const [dragMode, setDragMode] = useState("qr"); // 'qr' | 'text'
  const [isDragging, setIsDragging] = useState(false);

  // background (gradient or image)
  const [backgroundMode, setBackgroundMode] = useState("gradient"); // 'gradient' | 'image'
  const [backgroundImageUrl, setBackgroundImageUrl] = useState(null);

  // logo (on card)
  const [logoDataUrl, setLogoDataUrl] = useState(null);
  const [logoPosition, setLogoPosition] = useState({ x: 0.9, y: 0.18 });
  const [logoScale, setLogoScale] = useState(1);

  // QR / vCard
  const [vcard, setVcard] = useState("");
  const [qrDataUrl, setQrDataUrl] = useState(null);

  const canvasRef = useRef(null);
  const drawTokenRef = useRef(0);
  const renderTokenRef = useRef(0);

  // ---- vCard update ----
  useEffect(() => {
    setVcard(buildVCard(form));
  }, [form]);

  // ---- QR generation ----
  useEffect(() => {
    if (!vcard) return;
    let cancelled = false;
    (async () => {
      try {
        const dataUrl = await QRCode.toDataURL(vcard, {
          errorCorrectionLevel: "H",
          margin: 1,
          width: 512,
          color: {
            dark: "#020617",
            light: "#ffffff",
          },
        });
        if (!cancelled) setQrDataUrl(dataUrl);
      } catch (e) {
        console.error("QR error:", e);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [vcard]);

  // ---- renderer (used for both preview + exports) ----
  // Function declaration is hoisted, so it is safe to reference from draw/useCallback.
  async function renderToCanvas({
    targetCanvas,
    targetW,
    targetH,
    dpiScale = 1,
    includeCropMarks = false,
    includeSafeZone = false,
  }) {
    const ctx = targetCanvas.getContext("2d");
    const rtoken = ++renderTokenRef.current;
    const renderStillCurrent = () => rtoken === renderTokenRef.current;

    targetCanvas.width = targetW * dpiScale;
    targetCanvas.height = targetH * dpiScale;

    const width = targetW * dpiScale;
    const height = targetH * dpiScale;

    ctx.clearRect(0, 0, width, height);

    const drawGradient = () => {
      const grad = ctx.createLinearGradient(0, 0, width, height);
      grad.addColorStop(0, gradientFrom);
      grad.addColorStop(1, gradientTo);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    };

    if (backgroundMode === "image" && backgroundImageUrl) {
      try {
        const img = await loadImage(backgroundImageUrl);
        if (!renderStillCurrent()) return;
        const imgRatio = img.width / img.height;
        const canvasRatio = width / height;

        let dw, dh, dx, dy;
        if (imgRatio > canvasRatio) {
          dh = height;
          dw = dh * imgRatio;
          dx = (width - dw) / 2;
          dy = 0;
        } else {
          dw = width;
          dh = dw / imgRatio;
          dx = 0;
          dy = (height - dh) / 2;
        }
        ctx.drawImage(img, dx, dy, dw, dh);
      } catch {
        drawGradient();
      }
    } else {
      drawGradient();
    }

    if (showGlass) {
      ctx.save();
      const glassWidth = width * 0.8 * glassScale;
      const glassHeight = height * 0.8 * glassScale;
      const gx = (width - glassWidth) / 2;
      const gy = (height - glassHeight) / 2;

      ctx.globalAlpha = 0.24;
      ctx.fillStyle = "#020617";
      roundRect(ctx, gx, gy, glassWidth, glassHeight, 40 * dpiScale);
      ctx.fill();

      ctx.globalAlpha = 0.08;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2 * dpiScale;
      roundRect(ctx, gx, gy, glassWidth, glassHeight, 40 * dpiScale);
      ctx.stroke();
      ctx.restore();
    }

    if (showSparkles) {
      drawSparkles(ctx, width, height, dpiScale);
    }

    const qrSize = Math.min(width, height) * 0.7 * qrScale;
    const qrCanvas = document.createElement("canvas");
    await QRCode.toCanvas(qrCanvas, vcard, {
      errorCorrectionLevel: "H",
      margin: 1,
      width: Math.max(128, Math.round(qrSize)),
      color: { dark: "#020617", light: "#ffffff" },
    });
    if (!renderStillCurrent()) return;

    const qx = qrPosition.x * width - qrSize / 2;
    const qy = qrPosition.y * height - qrSize / 2;

    ctx.save();
    const cardPad = 18 * dpiScale;
    ctx.fillStyle = "#ffffff";
    roundRect(
      ctx,
      qx - cardPad,
      qy - cardPad,
      qrSize + cardPad * 2,
      qrSize + cardPad * 2,
      24 * dpiScale
    );
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(qrCanvas, qx, qy, qrSize, qrSize);
    ctx.restore();

    if (qrLogoEnabled && qrLogoDataUrl) {
      try {
        const logo = await loadImage(qrLogoDataUrl);
        if (!renderStillCurrent()) return;
        const size = qrSize * qrLogoScale;
        const lx = qx + qrSize / 2 - size / 2;
        const ly = qy + qrSize / 2 - size / 2;
        ctx.save();
        ctx.fillStyle = "#ffffff";
        roundRect(
          ctx,
          lx - 6 * dpiScale,
          ly - 6 * dpiScale,
          size + 12 * dpiScale,
          size + 12 * dpiScale,
          10 * dpiScale
        );
        ctx.fill();
        ctx.restore();
        ctx.drawImage(logo, lx, ly, size, size);
      } catch {}
    }

    if (logoDataUrl) {
      try {
        const logo = await loadImage(logoDataUrl);
        if (!renderStillCurrent()) return;
        const base = Math.min(width, height) * 0.18 * logoScale;
        const lx = logoPosition.x * width - base / 2;
        const ly = logoPosition.y * height - base / 2;
        ctx.drawImage(logo, lx, ly, base, base);
      } catch {}
    }

    if (mode === "qr+text") {
      const fontCss =
        FONT_OPTIONS.find((f) => f.id === textFont)?.css || FONT_OPTIONS[0].css;

      const basePad = 64 * dpiScale;
      const tx = Math.min(width - basePad, Math.max(basePad, textPosition.x * width));
      let ty = Math.min(height - basePad, Math.max(basePad, textPosition.y * height));

      const drawSpacedText = (t, x, y, spacingPx) => {
        if (!spacingPx) {
          ctx.fillText(t, x, y);
          return;
        }
        let cx = x;
        for (let i = 0; i < t.length; i++) {
          const ch = t[i];
          ctx.fillText(ch, cx, y);
          const mw = ctx.measureText(ch).width;
          cx += mw + spacingPx;
        }
      };

      const drawSpacedStroke = (t, x, y, spacingPx) => {
        if (!spacingPx) {
          ctx.strokeText(t, x, y);
          return;
        }
        let cx = x;
        for (let i = 0; i < t.length; i++) {
          const ch = t[i];
          ctx.strokeText(ch, cx, y);
          const mw = ctx.measureText(ch).width;
          cx += mw + spacingPx;
        }
      };

      const drawStyledLine = ({
        text,
        x,
        y,
        fontPx,
        alpha = 1,
        weight = 400,
        spacingOverride = null,
      }) => {
        // Manual letter-spacing for canvas text.
        const spacingPx = (textLetterSpacing || 0) * dpiScale;
        const sp = spacingOverride == null ? spacingPx : spacingOverride;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.textBaseline = "top";
        ctx.font = `${weight} ${fontPx}px ${fontCss}`;

        // Optional glow: draw a blurred pass behind.
        if (textGlowEnabled) {
          ctx.save();
          ctx.shadowColor = textGlowColor;
          ctx.shadowBlur = (textGlowBlur || 0) * dpiScale;
          ctx.shadowOffsetX = 0;
          ctx.shadowOffsetY = 0;
          ctx.fillStyle = textGlowColor;
          drawSpacedText(text, x, y, sp);
          ctx.restore();
        }

        // Optional shadow on main text
        if (textShadowEnabled) {
          ctx.shadowColor = textShadowColor;
          ctx.shadowBlur = (textShadowBlur || 0) * dpiScale;
          ctx.shadowOffsetX = (textShadowOffsetX || 0) * dpiScale;
          ctx.shadowOffsetY = (textShadowOffsetY || 0) * dpiScale;
        }

        // Stroke behind fill (cleaner)
        if (textStrokeEnabled) {
          ctx.save();
          ctx.strokeStyle = textStrokeColor;
          ctx.lineWidth = Math.max(1, (textStrokeWidth || 1) * dpiScale);
          if (textStrokeBlur && textStrokeBlur > 0) {
            ctx.shadowColor = textStrokeColor;
            ctx.shadowBlur = textStrokeBlur * dpiScale;
            ctx.shadowOffsetX = 0;
            ctx.shadowOffsetY = 0;
          }
          drawSpacedStroke(text, x, y, sp);
          ctx.restore();
        }

        // Fill
        ctx.fillStyle = textColor;
        drawSpacedText(text, x, y, sp);

        ctx.restore();
      };

      const s = textScale || 1;

      // Name
      drawStyledLine({
        text: `${form.firstName} ${form.lastName}`.trim(),
        x: tx,
        y: ty,
        fontPx: 44 * dpiScale * s,
        alpha: 1,
        weight: 500,
      });
      ty += 58 * dpiScale * s;

      // Subtitle
      const subtitle = [form.title, form.company].filter(Boolean).join(" · ");
      if (subtitle) {
        drawStyledLine({
          text: subtitle,
          x: tx,
          y: ty,
          fontPx: 22 * dpiScale * s,
          alpha: 0.85,
          weight: 400,
        });
        ty += 40 * dpiScale * s;
      }

      // Contact lines (icons are rendered separately so letter-spacing doesn't break emoji)
      const contactItems = [
        form.phone && { icon: "📞", value: form.phone },
        form.email && { icon: "✉️", value: form.email },
        form.website && { icon: "🌐", value: form.website },
        (form.city || form.country) && {
          icon: "📍",
          value: [form.city, form.country].filter(Boolean).join(", "),
        },
      ].filter(Boolean);

      for (const item of contactItems) {
        const fontPx = 20 * dpiScale * s;
        const weight = 400;
        const gap = 14 * dpiScale * s;

        // Measure icon width with current font
        const fontCss = (FONT_OPTIONS.find((f) => f.id === textFont)?.css) || FONT_OPTIONS[0].css;
        ctx.save();
        ctx.font = `${weight} ${fontPx}px ${fontCss}`;
        const iconW = ctx.measureText(item.icon).width;
        ctx.restore();

        // Icon: no letter spacing
        drawStyledLine({
          text: item.icon,
          x: tx,
          y: ty,
          fontPx,
          alpha: 0.85,
          weight,
          spacingOverride: 0,
        });

        // Text: keep user's letter spacing
        drawStyledLine({
          text: item.value,
          x: tx + iconW + gap,
          y: ty,
          fontPx,
          alpha: 0.85,
          weight,
        });

        ty += 30 * dpiScale * s;
      }
    }

    if (includeSafeZone) {
      const inset = Math.round(Math.min(width, height) * 0.06);
      ctx.save();
      ctx.strokeStyle = "rgba(255,255,255,0.7)";
      ctx.lineWidth = Math.max(2, 2 * dpiScale);
      ctx.setLineDash([8 * dpiScale, 8 * dpiScale]);
      ctx.strokeRect(inset, inset, width - inset * 2, height - inset * 2);
      ctx.restore();
    }

    if (includeCropMarks) {
      ctx.save();
      ctx.strokeStyle = "rgba(0,0,0,0.75)";
      ctx.lineWidth = 2 * dpiScale;
      const m = 18 * dpiScale;
      const l = 44 * dpiScale;
      ctx.beginPath();
      ctx.moveTo(m, m + l);
      ctx.lineTo(m, m);
      ctx.lineTo(m + l, m);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(width - m - l, m);
      ctx.lineTo(width - m, m);
      ctx.lineTo(width - m, m + l);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(m, height - m - l);
      ctx.lineTo(m, height - m);
      ctx.lineTo(m + l, height - m);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(width - m - l, height - m);
      ctx.lineTo(width - m, height - m);
      ctx.lineTo(width - m, height - m - l);
      ctx.stroke();
      ctx.restore();
    }
  }

  // ---- drawing (preview) ----
  const draw = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas || !vcard) return;

    const dpi = window.devicePixelRatio || 1;
    canvas.style.width = "100%";
    canvas.style.height = "auto";

    // Prevent older async draws from painting over a newer template switch.
    const token = ++drawTokenRef.current;
    const stillCurrent = () => token === drawTokenRef.current;

    await renderToCanvas({
      targetCanvas: canvas,
      targetW: cardW,
      targetH: cardH,
      dpiScale: dpi,
      includeCropMarks: false,
      includeSafeZone: showSafeZone,
    });
    if (!stillCurrent()) return;
  }, [
    qrDataUrl,
    form,
    gradientFrom,
    gradientTo,
    mode,
    qrPosition,
    qrScale,
    textPosition,
    logoDataUrl,
    backgroundMode,
    backgroundImageUrl,
    showGlass,
    showSparkles,
    textFont,
    textColor,
    textScale,
    textLetterSpacing,
    textShadowEnabled,
    textShadowBlur,
    textShadowOffsetX,
    textShadowOffsetY,
    textShadowColor,
    textStrokeEnabled,
    textStrokeWidth,
    textStrokeColor,
    textStrokeBlur,
    textGlowEnabled,
    textGlowBlur,
    textGlowColor,
    qrLogoDataUrl,
    qrLogoScale,
    logoPosition,
    logoScale,
    qrLogoEnabled,
    cardW,
    cardH,
    glassScale,
    showSafeZone,

    templateId,
    exportDpi,
    vcard,
  ]);


  useEffect(() => {
    draw();
  }, [draw]);

  // ===== handlers =====
  const handleInputChange = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const handleLogoChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => setLogoDataUrl(ev.target.result);
    reader.readAsDataURL(file);
  };

  const handleBackgroundImageChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      setBackgroundImageUrl(ev.target.result);
      setBackgroundMode("image");
    };
    reader.readAsDataURL(file);
  };


  const applyLayoutPreset = (preset) => {
    // just set convenient defaults; user can drag after that
    if (preset === "left-text") {
      setTextPosition({ x: 0.22, y: 0.24 });
      setQrPosition({ x: 0.72, y: 0.5 });
    } else {
      setTextPosition({ x: 0.56, y: 0.24 });
      setQrPosition({ x: 0.28, y: 0.5 });
    }
  };

  // drag on canvas
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const dragOffsetRef = useRef({ x: 0, y: 0 });

  const getMouse = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;

    const dpi = window.devicePixelRatio || 1;
    const width = cardW * dpi;
    const height = cardH * dpi;

    return { nx, ny, px: nx * width, py: ny * height, width, height, dpi };
  };

  const getTextBoundsPx = (ctx, dpi, width, height) => {
    const pad = 64 * dpi;
    const textX = Math.min(width - pad, Math.max(pad, textPosition.x * width));
    const textY = Math.min(height - pad, Math.max(pad, textPosition.y * height));

    const fontCss = (FONT_OPTIONS.find((f) => f.id === textFont)?.css) || FONT_OPTIONS[0].css;
    const s = textScale || 1;
    const spacing = (textLetterSpacing || 0) * dpi;

    const measureSpaced = (t) => {
      if (!t) return 0;
      const base = ctx.measureText(t).width;
      return base + Math.max(0, (t.length - 1)) * spacing;
    };

    const fullName = `${form.firstName} ${form.lastName}`.trim() || "No name";
    ctx.font = `${44 * dpi * s}px ${fontCss}`;
    const w1 = measureSpaced(fullName);

    const subtitle = [form.title, form.company].filter(Boolean).join(" · ");
    ctx.font = `${22 * dpi * s}px ${fontCss}`;
    const w2 = subtitle ? measureSpaced(subtitle) : 0;

    ctx.font = `${20 * dpi * s}px ${fontCss}`;

    const contactItems = [
      form.phone && { icon: "📞", value: form.phone },
      form.email && { icon: "✉️", value: form.email },
      form.website && { icon: "🌐", value: form.website },
      (form.city || form.country) && {
        icon: "📍",
        value: [form.city, form.country].filter(Boolean).join(", "),
      },
    ].filter(Boolean);

    const gap = 14 * dpi * s;
    const w3 = contactItems.length
      ? Math.max(
          ...contactItems.map((it) => {
            const iconW = ctx.measureText(it.icon).width;
            const textW = measureSpaced(it.value);
            return iconW + gap + textW;
          })
        )
      : 0;

    const maxW = Math.max(w1, w2, w3);

    // approximate height (matches renderToCanvas increments)
    let h = 0;
    h += 58 * dpi * s; // name block
    if (subtitle) h += 40 * dpi * s;
    h += contactItems.length * (30 * dpi * s);

    return { x: textX, y: textY, w: maxW, h };
  };

  const hitTest = (modeToTest, mouse) => {
    const { px, py, width, height, dpi } = mouse;

    if (modeToTest === "qr") {
      const size = 420 * qrScale * dpi;
      const cx = qrPosition.x * width;
      const cy = qrPosition.y * height;
      const pad = 28 * dpi;
      const left = cx - size / 2 - pad;
      const top = cy - size / 2 - pad;
      return px >= left && px <= left + size + pad * 2 && py >= top && py <= top + size + pad * 2;
    }

    if (modeToTest === "logo" && logoDataUrl) {
      const size = 180 * dpi * logoScale;
      const cx = logoPosition.x * width;
      const cy = logoPosition.y * height;
      const left = cx - size / 2;
      const top = cy - size / 2;
      return px >= left && px <= left + size && py >= top && py <= top + size;
    }

    if (modeToTest === "text" && mode !== "qr-only") {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (!ctx) return false;
      const b = getTextBoundsPx(ctx, dpi, width, height);
      const pad = 16 * dpi;
      return px >= b.x - pad && px <= b.x + b.w + pad && py >= b.y - pad && py <= b.y + b.h + pad;
    }

    return false;
  };

  const updatePositionFromMouse = (e) => {
    const mouse = getMouse(e);
    const nx = clamp01(mouse.nx + dragOffsetRef.current.x);
    const ny = clamp01(mouse.ny + dragOffsetRef.current.y);

    if (dragMode === "qr") setQrPosition({ x: nx, y: ny });
    else if (dragMode === "text") setTextPosition({ x: nx, y: ny });
    else if (dragMode === "logo") setLogoPosition({ x: nx, y: ny });
  };

  const handleCanvasMouseDown = (e) => {
    const mouse = getMouse(e);

    // Start dragging only if the pointer is over the selected element.
    if (!hitTest(dragMode, mouse)) return;

    const targetCenter =
      dragMode === "qr"
        ? { x: qrPosition.x, y: qrPosition.y }
        : dragMode === "text"
          ? { x: textPosition.x, y: textPosition.y }
          : { x: logoPosition.x, y: logoPosition.y };

    dragOffsetRef.current = {
      x: targetCenter.x - mouse.nx,
      y: targetCenter.y - mouse.ny,
    };

    setIsDragging(true);
  };

  const handleCanvasMouseUp = () => setIsDragging(false);
  const handleCanvasMouseLeave = () => setIsDragging(false);
  const handleCanvasMouseMove = (e) => {
    if (!isDragging) return;
    updatePositionFromMouse(e);
  };

  const handleDownloadPng = async () => {
    const t = TEMPLATE_OPTIONS.find((x) => x.id === templateId) || TEMPLATE_OPTIONS[0];
    const dpi = export300 ? exportDpi : 96;
    const w = t.kind === "mm" ? mmToPx(t.w, dpi) : t.w;
    const h = t.kind === "mm" ? mmToPx(t.h, dpi) : t.h;

    const exportCanvas = document.createElement("canvas");
    await renderToCanvas({
      targetCanvas: exportCanvas,
      targetW: w,
      targetH: h,
      dpiScale: 1,
      includeCropMarks: cropMarks,
      includeSafeZone: showSafeZone,
});

    const link = document.createElement("a");
    link.href = exportCanvas.toDataURL("image/png");
    link.download = `qr-business-card-${templateId}.png`;
    link.click();
  };

  const handleQrLogoChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => setQrLogoDataUrl(ev.target.result);
    reader.readAsDataURL(file);
  };

  
  const handleDownloadPdf = async () => {
    const t = TEMPLATE_OPTIONS.find((x) => x.id === templateId) || TEMPLATE_OPTIONS[0];
    const dpi = export300 ? exportDpi : 96;
    const w = t.kind === "mm" ? mmToPx(t.w, dpi) : t.w;
    const h = t.kind === "mm" ? mmToPx(t.h, dpi) : t.h;

    const exportCanvas = document.createElement("canvas");
    await renderToCanvas({
      targetCanvas: exportCanvas,
      targetW: w,
      targetH: h,
      dpiScale: 1,
      includeCropMarks: false,
      includeSafeZone: false,
});

    const imgData = exportCanvas.toDataURL("image/png");
    const ptW = (w / dpi) * 72;
    const ptH = (h / dpi) * 72;

    const pdf = new jsPDF({
      orientation: ptW >= ptH ? "landscape" : "portrait",
      unit: "pt",
      format: [ptW, ptH],
    });

    pdf.addImage(imgData, "PNG", 0, 0, ptW, ptH);
    pdf.save(`qr-business-card-${templateId}.pdf`);
  };


  // ===== JSX UI =====
  return (
    <div className="min-h-screen bg-slate-950 text-slate-50 flex flex-col">
      <header className="border-b border-slate-800 px-4 py-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="text-2xl">📇</span>
          <div>
            <div className="font-semibold">QR Business Card Studio</div>
            <div className="text-xs text-slate-400">
              Drag QR and text. Export PNG &amp; PDF.
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 flex flex-col lg:flex-row gap-4 p-4 max-w-7xl mx-auto w-full">
        
{/* LEFT COLUMN */}
<section className="w-full lg:w-[420px] space-y-4">
  {/* SECTION TABS */}
  <div className="sticky top-4 z-20">
    <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-3 space-y-2 backdrop-blur">
      <div className="grid grid-cols-2 gap-2 text-xs">
        {[
          { id: "text", label: "Text" },
          { id: "qr", label: "QR" },
          { id: "bg", label: "Background + logo" },
          { id: "tpl", label: "Templates + print" },
          { id: "export", label: "Export" },
].map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setActiveSection(s.id)}
            className={`h-9 rounded-xl border text-left px-3 ${
              activeSection === s.id
                ? "bg-sky-500 text-slate-950 border-sky-400"
                : "bg-slate-950/40 text-slate-200 border-slate-700 hover:bg-slate-900"
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>
      <p className="text-xs text-slate-500">
        Tip: choose a section, then drag items by clicking directly on them in the preview.
      </p>
    </div>
  </div>

  {/* DRAG MODE (visible in all sections except Export) */}
  {activeSection !== "export" && (
    <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 space-y-2">
      <h2 className="text-xs font-semibold text-slate-300 uppercase tracking-wide">
        Drag mode
      </h2>
      <div className="inline-flex rounded-lg bg-slate-900 border border-slate-700 overflow-hidden text-xs">
        <button
          type="button"
          onClick={() => setDragMode("qr")}
          className={`px-3 py-1.5 ${
            dragMode === "qr"
              ? "bg-emerald-500 text-slate-950"
              : "text-slate-300"
          }`}
        >
          QR
        </button>
        <button
          type="button"
          onClick={() => setDragMode("text")}
          className={`px-3 py-1.5 ${
            dragMode === "text"
              ? "bg-emerald-500 text-slate-950"
              : "text-slate-300"
          }`}
        >
          Text
        </button>
        {logoDataUrl && (
          <button
            type="button"
            onClick={() => setDragMode("logo")}
            className={`px-3 py-1.5 ${
              dragMode === "logo"
                ? "bg-emerald-500 text-slate-950"
                : "text-slate-300"
            }`}
          >
            Logo
          </button>
        )}
      </div>
      <p className="text-xs text-slate-500">
        Hold the left mouse button over the preview and drag the selected element.
      </p>
    </div>
  )}

  {/* TEXT SECTION */}
  {activeSection === "text" && (
    <>
      {/* CONTACT FORM */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 space-y-3">
        <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wide">
          Contact data
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center max-w-full overflow-hidden">
          <div>
            <label className="text-xs text-slate-400">First name</label>
            <input
              className="mt-1 w-full rounded-lg bg-slate-900 border border-slate-700 px-2 py-1 text-sm"
              value={form.firstName}
              onChange={handleInputChange("firstName")}
            />
          </div>
          <div>
            <label className="text-xs text-slate-400">Last name</label>
            <input
              className="mt-1 w-full rounded-lg bg-slate-900 border border-slate-700 px-2 py-1 text-sm"
              value={form.lastName}
              onChange={handleInputChange("lastName")}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center max-w-full overflow-hidden">
          <div>
            <label className="text-xs text-slate-400">Title</label>
            <input
              className="mt-1 w-full rounded-lg bg-slate-900 border border-slate-700 px-2 py-1 text-sm"
              value={form.title}
              onChange={handleInputChange("title")}
            />
          </div>
          <div>
            <label className="text-xs text-slate-400">Company</label>
            <input
              className="mt-1 w-full rounded-lg bg-slate-900 border border-slate-700 px-2 py-1 text-sm"
              value={form.company}
              onChange={handleInputChange("company")}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center max-w-full overflow-hidden">
          <div>
            <label className="text-xs text-slate-400">Phone</label>
            <input
              className="mt-1 w-full rounded-lg bg-slate-900 border border-slate-700 px-2 py-1 text-sm"
              value={form.phone}
              onChange={handleInputChange("phone")}
            />
          </div>
          <div>
            <label className="text-xs text-slate-400">Email</label>
            <input
              className="mt-1 w-full rounded-lg bg-slate-900 border border-slate-700 px-2 py-1 text-sm"
              value={form.email}
              onChange={handleInputChange("email")}
            />
          </div>
        </div>

        <div className="space-y-2">
          <div>
            <label className="text-xs text-slate-400">Website</label>
            <input
              className="mt-1 w-full rounded-lg bg-slate-900 border border-slate-700 px-2 py-1 text-sm"
              value={form.website}
              onChange={handleInputChange("website")}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center max-w-full overflow-hidden">
            <div>
              <label className="text-xs text-slate-400">City</label>
              <input
                className="mt-1 w-full rounded-lg bg-slate-900 border border-slate-700 px-2 py-1 text-sm"
                value={form.city}
                onChange={handleInputChange("city")}
              />
            </div>
            <div>
              <label className="text-xs text-slate-400">Country</label>
              <input
                className="mt-1 w-full rounded-lg bg-slate-900 border border-slate-700 px-2 py-1 text-sm"
                value={form.country}
                onChange={handleInputChange("country")}
              />
            </div>
          </div>
          <div>
            <label className="text-xs text-slate-400">Note</label>
            <textarea
              className="mt-1 w-full rounded-lg bg-slate-900 border border-slate-700 px-2 py-1 text-sm h-16 resize-none"
              value={form.note}
              onChange={handleInputChange("note")}
            />
          </div>
        </div>
      </div>

      {/* TEXT STYLING */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 space-y-4">
        <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wide">
          Text styling
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <div className="text-xs text-slate-400">Font</div>
            <select
              value={textFont}
              onChange={(e) => setTextFont(e.target.value)}
              className="h-10 w-full rounded-lg bg-slate-900 border border-slate-700 px-3 text-sm"
            >
              {FONT_OPTIONS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <div className="text-xs text-slate-400">Text color</div>
            <div className="flex items-center gap-3">
              <input
                type="color"
                value={textColor}
                onChange={(e) => setTextColor(e.target.value)}
                className="h-11 w-16 rounded-xl bg-slate-900 border border-slate-700 cursor-pointer p-0 overflow-hidden appearance-none"
              />
              <input
                type="text"
                value={textColor}
                onChange={(e) => setTextColor(e.target.value)}
                className="h-11 min-w-0 flex-1 rounded-lg bg-slate-900 border border-slate-700 px-3 text-sm font-mono"
              />
            </div>
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Font size</span>
            <span className="text-slate-300">{Math.round(textScale * 100)}%</span>
          </div>
          <input
            type="range"
            min={0.6}
            max={1.6}
            step={0.01}
            value={textScale}
            onChange={(e) => setTextScale(parseFloat(e.target.value))}
            className="w-full"
          />
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Spacing</span>
            <span className="text-slate-300">{Math.round(textLetterSpacing)}px</span>
          </div>
          <input
            type="range"
            min={0}
            max={8}
            step={0.1}
            value={textLetterSpacing}
            onChange={(e) => setTextLetterSpacing(parseFloat(e.target.value))}
            className="w-full"
          />
        </div>

        {/* Shadow */}
        <div className="rounded-xl border border-slate-800 bg-slate-950/20 p-3 space-y-3">
          <label className="flex items-center gap-2 text-sm text-slate-300">
            <input
              type="checkbox"
              checked={textShadowEnabled}
              onChange={(e) => setTextShadowEnabled(e.target.checked)}
            />
            Shadow
          </label>

          {textShadowEnabled && (
            <>
              <div className="space-y-3">
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>Blur</span>
                    <span className="text-slate-300">{Math.round(textShadowBlur)}px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={40}
                    step={1}
                    value={textShadowBlur}
                    onChange={(e) => setTextShadowBlur(parseInt(e.target.value, 10))}
                    className="w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="text-xs text-slate-400">Color</div>
                  <div className="flex items-center gap-3 w-full">
                    <input
                      type="color"
                      value={textShadowColor}
                      onChange={(e) => setTextShadowColor(e.target.value)}
                      className="h-10 w-14 rounded-xl bg-slate-900 border border-slate-700 cursor-pointer p-0 overflow-hidden appearance-none"
                    />
                    <input
                      type="text"
                      value={textShadowColor}
                      onChange={(e) => setTextShadowColor(e.target.value)}
                      className="h-10 min-w-0 flex-1 w-full rounded-lg bg-slate-900 border border-slate-700 px-3 text-sm font-mono"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>X</span>
                    <span className="text-slate-300">{Math.round(textShadowOffsetX)}px</span>
                  </div>
                  <input
                    type="range"
                    min={-50}
                    max={50}
                    step={1}
                    value={textShadowOffsetX}
                    onChange={(e) => setTextShadowOffsetX(parseInt(e.target.value, 10))}
                    className="w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>Y</span>
                    <span className="text-slate-300">{Math.round(textShadowOffsetY)}px</span>
                  </div>
                  <input
                    type="range"
                    min={-50}
                    max={50}
                    step={1}
                    value={textShadowOffsetY}
                    onChange={(e) => setTextShadowOffsetY(parseInt(e.target.value, 10))}
                    className="w-full"
                  />
                </div>
              </div>
            </>
          )}
        </div>

        {/* Stroke */}
        <div className="rounded-xl border border-slate-800 bg-slate-950/20 p-3 space-y-3">
          <label className="flex items-center gap-2 text-sm text-slate-300">
            <input
              type="checkbox"
              checked={textStrokeEnabled}
              onChange={(e) => setTextStrokeEnabled(e.target.checked)}
            />
            Stroke
          </label>

          {textStrokeEnabled && (
            <>
              <div className="space-y-3">
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>Width</span>
                    <span className="text-slate-300">{Math.round(textStrokeWidth)}px</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={16}
                    step={1}
                    value={textStrokeWidth}
                    onChange={(e) => setTextStrokeWidth(parseInt(e.target.value, 10))}
                    className="w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="text-xs text-slate-400">Color</div>
                  <div className="flex items-center gap-3 w-full">
                    <input
                      type="color"
                      value={textStrokeColor}
                      onChange={(e) => setTextStrokeColor(e.target.value)}
                      className="h-10 w-14 rounded-xl bg-slate-900 border border-slate-700 cursor-pointer p-0 overflow-hidden appearance-none"
                    />
                    <input
                      type="text"
                      value={textStrokeColor}
                      onChange={(e) => setTextStrokeColor(e.target.value)}
                      className="h-10 min-w-0 flex-1 w-full rounded-lg bg-slate-900 border border-slate-700 px-3 text-sm font-mono"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Blur</span>
                  <span className="text-slate-300">{Math.round(textStrokeBlur)}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={30}
                  step={1}
                  value={textStrokeBlur}
                  onChange={(e) => setTextStrokeBlur(parseInt(e.target.value, 10))}
                  className="w-full"
                />
              </div>
            </>
          )}
        </div>

        {/* Glow */}
        <div className="rounded-xl border border-slate-800 bg-slate-950/20 p-3 space-y-3">
          <label className="flex items-center gap-2 text-sm text-slate-300">
            <input
              type="checkbox"
              checked={textGlowEnabled}
              onChange={(e) => setTextGlowEnabled(e.target.checked)}
            />
            Glow
          </label>

          {textGlowEnabled && (
            <>
              <div className="space-y-3">
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>Blur</span>
                    <span className="text-slate-300">{Math.round(textGlowBlur)}px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={80}
                    step={1}
                    value={textGlowBlur}
                    onChange={(e) => setTextGlowBlur(parseInt(e.target.value, 10))}
                    className="w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="text-xs text-slate-400">Color</div>
                  <div className="flex items-center gap-3 w-full">
                    <input
                      type="color"
                      value={textGlowColor}
                      onChange={(e) => setTextGlowColor(e.target.value)}
                      className="h-10 w-14 rounded-xl bg-slate-900 border border-slate-700 cursor-pointer p-0 overflow-hidden appearance-none"
                    />
                    <input
                      type="text"
                      value={textGlowColor}
                      onChange={(e) => setTextGlowColor(e.target.value)}
                      className="h-10 min-w-0 flex-1 w-full rounded-lg bg-slate-900 border border-slate-700 px-3 text-sm font-mono"
                    />
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  )}

  {/* QR SECTION */}

  {activeSection === "qr" && (
    <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 space-y-3">
      <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wide">
        Layout & style
      </h2>

      <div className="space-y-2">
        <div className="text-xs text-slate-400">Quick layout presets</div>
        <div className="inline-flex rounded-lg bg-slate-900 border border-slate-700 overflow-hidden text-xs">
          <button
            type="button"
            onClick={() => applyLayoutPreset("left-text")}
            className="px-3 py-1.5 border-r border-slate-700 hover:bg-slate-800"
          >
            Text left, QR right
          </button>
          <button
            type="button"
            onClick={() => applyLayoutPreset("right-text")}
            className="px-3 py-1.5 hover:bg-slate-800"
          >
            QR left, text right
          </button>
        </div>
        <p className="text-xs text-slate-500">
          After applying a preset you can still drag QR and text anywhere.
        </p>
      </div>

      <div className="space-y-2">
        <div className="text-xs text-slate-400">Content mode</div>
        <div className="inline-flex rounded-lg bg-slate-900 border border-slate-700 overflow-hidden text-xs">
          <button
            type="button"
            onClick={() => setMode("qr+text")}
            className={`px-3 py-1.5 ${
              mode === "qr+text" ? "bg-sky-500 text-slate-950" : "text-slate-300"
            }`}
          >
            QR + text
          </button>
          <button
            type="button"
            onClick={() => setMode("qr-only")}
            className={`px-3 py-1.5 ${
              mode === "qr-only" ? "bg-sky-500 text-slate-950" : "text-slate-300"
            }`}
          >
            QR only
          </button>
        </div>
      </div>

      <div className="space-y-1">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>QR size</span>
          <span className="text-slate-300">{(qrScale * 100).toFixed(0)}%</span>
        </div>
        <input
          type="range"
          min={0.6}
          max={1.5}
          step={0.05}
          value={qrScale}
          onChange={(e) => setQrScale(parseFloat(e.target.value || "1"))}
          className="w-full"
        />
      </div>

      <div className="space-y-2">
        <div className="text-xs text-slate-400">QR logo (center)</div>
        <input
          type="file"
          accept="image/*"
          onChange={handleQrLogoChange}
          className="block w-full text-xs text-slate-300
                   file:mr-3 file:rounded-lg file:border-0
                   file:bg-slate-800 file:px-3 file:py-1.5
                   file:text-xs file:text-slate-200
                   hover:file:bg-slate-700"
        />
        <label className="flex items-center gap-2 text-xs text-slate-300">
          <input
            type="checkbox"
            checked={qrLogoEnabled}
            onChange={(e) => setQrLogoEnabled(e.target.checked)}
            className="accent-emerald-500"
            disabled={!qrLogoDataUrl}
          />
          Enable center logo
        </label>

        {qrLogoEnabled && qrLogoDataUrl && (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Logo size</span>
              <span className="text-slate-300">{(qrLogoScale * 100).toFixed(0)}%</span>
            </div>
            <input
              type="range"
              min={0.10}
              max={0.35}
              step={0.01}
              value={qrLogoScale}
              onChange={(e) => setQrLogoScale(parseFloat(e.target.value || "0.22"))}
              className="w-full"
            />
          </div>
        )}
      </div>
    </div>
  )}

  {/* BACKGROUND + LOGO SECTION */}
  {activeSection === "bg" && (
    <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 space-y-4">
      <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wide">
        Background + logo
      </h2>

      <div className="space-y-2">
        <div className="text-xs text-slate-400">Gradient colors</div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 text-xs">
            <span>From</span>
            <input
              type="color"
              value={gradientFrom}
              onChange={(e) => setGradientFrom(e.target.value)}
              className="h-12 w-20 rounded-xl border border-slate-700 bg-slate-900 cursor-pointer p-0 overflow-hidden appearance-none"
            />
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span>To</span>
            <input
              type="color"
              value={gradientTo}
              onChange={(e) => setGradientTo(e.target.value)}
              className="h-12 w-20 rounded-xl border border-slate-700 bg-slate-900 cursor-pointer p-0 overflow-hidden appearance-none"
            />
          </div>
        </div>
      </div>

      <div className="space-y-2 pt-2 border-t border-slate-800">
        <div className="text-xs text-slate-400">Background mode</div>
        <div className="inline-flex rounded-lg bg-slate-900 border border-slate-700 overflow-hidden text-xs">
          <button
            type="button"
            onClick={() => setBackgroundMode("gradient")}
            className={`px-3 py-1.5 ${
              backgroundMode === "gradient"
                ? "bg-emerald-500 text-slate-950"
                : "text-slate-300"
            }`}
          >
            Gradient
          </button>
          <button
            type="button"
            onClick={() => setBackgroundMode("image")}
            className={`px-3 py-1.5 ${
              backgroundMode === "image"
                ? "bg-emerald-500 text-slate-950"
                : "text-slate-300"
            }`}
          >
            Photo
          </button>
        </div>

        <div className="space-y-1">
          <div className="text-xs text-slate-400">Custom background photo</div>
          <input
            type="file"
            accept="image/*"
            onChange={handleBackgroundImageChange}
            className="block w-full text-xs text-slate-300"
          />
        </div>
      </div>

      <div className="flex items-center justify-between text-xs text-slate-400 pt-2 border-t border-slate-800">
        <label className="inline-flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={showGlass}
            onChange={(e) => setShowGlass(e.target.checked)}
          />
          <span>Glass panel</span>
        </label>
        <label className="inline-flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={showSparkles}
            onChange={(e) => setShowSparkles(e.target.checked)}
          />
          <span>Sparkles</span>
        </label>
      </div>

      {showGlass && (
        <div className="pt-2 border-t border-slate-800">
          <div className="text-xs text-slate-400 mb-1">Glass panel size</div>
          <input
            type="range"
            min={0.6}
            max={1.2}
            step={0.01}
            value={glassScale}
            onChange={(e) => setGlassScale(parseFloat(e.target.value))}
            className="w-full"
          />
          <div className="text-xs text-slate-500 mt-1">{Math.round(glassScale * 100)}%</div>
        </div>
      )}

      <div className="space-y-1 pt-2">
        <div className="text-xs text-slate-400">Logo (optional)</div>
        <input
          type="file"
          accept="image/*"
          onChange={handleLogoChange}
          className="block w-full text-xs text-slate-300"
        />

        {logoDataUrl && (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Logo size</span>
              <span className="text-slate-300">{(logoScale * 100).toFixed(0)}%</span>
            </div>
            <input
              type="range"
              min={0.3}
              max={3}
              step={0.05}
              value={logoScale}
              onChange={(e) => setLogoScale(parseFloat(e.target.value || "1"))}
              className="w-full"
            />
            <p className="text-xs text-slate-500">Tip: use Drag mode → Logo to move it.</p>
          </div>
        )}
      </div>
    </div>
  )}

  {/* TEMPLATES + PRINT SECTION */}
  {activeSection === "tpl" && (
    <>
      <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 space-y-3">
        <h3 className="text-sm font-semibold text-slate-300">Templates (real sizes)</h3>
        <div className="space-y-2">
          <div className="text-xs text-slate-400">Template</div>
          <select
            value={templateId}
            onChange={(e) => setTemplateId(e.target.value)}
            className="h-10 w-full rounded-lg bg-slate-900 border border-slate-700 px-3 text-sm"
          >
            {TEMPLATE_OPTIONS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
          <div className="text-xs text-slate-500">
            Export size: {cardW}×{cardH}px {template.kind === "mm" ? `(at ${exportDpi} DPI)` : ""}
          </div>
        </div>
      </div>

      <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 space-y-3">
        <h3 className="text-sm font-semibold text-slate-300">Print preparation</h3>

        <label className="flex items-center justify-between gap-3 text-sm">
          <span className="text-slate-300">300 DPI exports</span>
          <input
            type="checkbox"
            checked={export300}
            onChange={(e) => setExport300(e.target.checked)}
          />
        </label>

        <div className="flex items-center justify-between gap-3">
          <div className="text-sm text-slate-300">DPI</div>
          <input
            type="number"
            min={72}
            max={600}
            step={1}
            value={exportDpi}
            onChange={(e) => setExportDpi(parseInt(e.target.value || "300", 10))}
            className="h-10 w-28 rounded-lg bg-slate-900 border border-slate-700 px-3 text-sm"
          />
        </div>

        <label className="flex items-center justify-between gap-3 text-sm">
          <span className="text-slate-300">Crop marks</span>
          <input
            type="checkbox"
            checked={cropMarks}
            onChange={(e) => setCropMarks(e.target.checked)}
          />
        </label>

        <label className="flex items-center justify-between gap-3 text-sm">
          <span className="text-slate-300">Safe zone highlighting</span>
          <input
            type="checkbox"
            checked={showSafeZone}
            onChange={(e) => setShowSafeZone(e.target.checked)}
          />
        </label>
          </div>
</>
  )}

  {/* EXPORT SECTION */}
  {activeSection === "export" && (
    <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 space-y-3">
      <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wide">
        Export
      </h2>

      <button
        type="button"
        onClick={handleDownloadPng}
        className="w-full px-3 py-2 rounded-lg border border-slate-700 text-xs text-slate-200 hover:bg-slate-800 transition"
      >
        Download PNG
      </button>

      <button
        type="button"
        onClick={handleDownloadPdf}
        className="w-full px-3 py-2 rounded-lg bg-emerald-500 text-slate-950 text-xs font-semibold hover:bg-emerald-400 transition"
      >
        Download PDF
      </button>
    </div>
  )}
</section>

        {/* RIGHT COLUMN: PREVIEW */}
        <section className="flex-1 bg-slate-900/60 border border-slate-800 rounded-2xl p-4 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wide">
              Live preview
            </h2>
            <p className="text-xs text-slate-500">
              Tip: choose drag mode (QR / Text) on the left, then drag on
              the card.
            </p>
          </div>

          <div className="flex-1 flex items-center justify-center">
            <div className="w-full max-w-3xl bg-slate-950 rounded-xl overflow-hidden border border-slate-800"
                style={{ aspectRatio: `${cardW} / ${cardH}` }}>
              <canvas
                ref={canvasRef}
                className="w-full h-full cursor-move"
                onMouseDown={handleCanvasMouseDown}
                onMouseUp={handleCanvasMouseUp}
                onMouseLeave={handleCanvasMouseLeave}
                onMouseMove={handleCanvasMouseMove}
              />
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

// ==== helpers: rounded rect & sparkles ====
function roundRect(ctx, x, y, w, h, r) {
  const radius = typeof r === "number" ? r : 16;
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawSparkles(ctx, width, height, dpi) {
  ctx.save();
  ctx.fillStyle = "rgba(248,250,252,0.22)";
  for (let i = 0; i < 26; i++) {
    const x = Math.random() * width;
    const y = Math.random() * height;
    const r = (Math.random() * 2 + 0.5) * dpi;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}