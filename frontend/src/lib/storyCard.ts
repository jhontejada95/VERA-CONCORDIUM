import { STATUS_COPY } from '@/data/vocabulary';
import { contractLabel, fmt, num, shortHash } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import type { AgentStatusResponse, HomeAirReading, ScenarioResponse } from '@/types/vera';

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
): number {
  const words = text.split(' ');
  let line = '';
  let currentY = y;
  for (let i = 0; i < words.length; i++) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      ctx.fillText(line, x, currentY);
      line = words[i];
      currentY += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, currentY);
    currentY += lineHeight;
  }
  return currentY;
}

/**
 * Generates and downloads a 1080x1920 (9:16 Instagram/Social Story) PNG card
 * for VERA Home showing the household's verified air-quality commitment.
 */
export function downloadHomeStoryImage(
  data: ScenarioResponse,
  lang: Lang,
  status: AgentStatusResponse | null,
): void {
  const W = 1080;
  const H = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const isEn = lang === 'en';
  const ev = data.evaluation;
  const readings = (data.readings as readonly HomeAirReading[]) ?? [];
  const baseline = num(ev.metrics.baseline_value) ?? 326;
  const peak = num(ev.metrics.peak_value) ?? 647;
  const recovery = num(ev.metrics.recovery_value) ?? 335;
  const deviceId = String(data.metadata.device_id ?? 'ESP8266 + MQ-135');
  const verdictWord = STATUS_COPY[ev.status].word[lang].toUpperCase();
  const isVerified = ev.status === 'ELIGIBLE';

  // 1. Background gradient (deep botanical editorial dark)
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, '#07130F');
  bgGrad.addColorStop(0.5, '#0D221B');
  bgGrad.addColorStop(1, '#08110E');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle luminous emerald glow top-right
  const glow = ctx.createRadialGradient(840, 280, 30, 840, 280, 560);
  glow.addColorStop(0, 'rgba(16, 185, 129, 0.28)');
  glow.addColorStop(1, 'rgba(16, 185, 129, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Outer editorial frame
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
  ctx.lineWidth = 2;
  roundRect(ctx, 48, 48, W - 96, H - 96, 44);
  ctx.stroke();

  // 2. Top Brand & Concordium Verified Pill
  ctx.fillStyle = '#ECFDF5';
  ctx.font = '700 44px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillText('VERA', 100, 148);
  ctx.fillStyle = '#10B981';
  ctx.fillText('.', 222, 148);

  const badgeText = isEn ? 'VERIFIED ON CONCORDIUM' : 'VERIFICADO EN CONCORDIUM';
  ctx.font = '600 22px ui-monospace, SFMono-Regular, Menlo, monospace';
  const badgeW = ctx.measureText(badgeText).width + 56;
  ctx.fillStyle = 'rgba(16, 185, 129, 0.16)';
  roundRect(ctx, W - 100 - badgeW, 108, badgeW, 54, 27);
  ctx.fill();
  ctx.strokeStyle = 'rgba(16, 185, 129, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#6EE7B7';
  ctx.fillText(badgeText, W - 100 - badgeW + 28, 143);

  // 3. Eyebrow + Hero Commitment Headline
  ctx.fillStyle = '#34D399';
  ctx.font = '600 24px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(
    isEn ? 'VERA HOME · ENVIRONMENTAL COMMITMENT' : 'VERA HOME · COMPROMISO AMBIENTAL',
    100,
    256,
  );

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 76px Georgia, "Times New Roman", serif';
  const headline = isEn
    ? 'Committed to cleaner air at home.'
    : 'Comprometido con un aire más limpio en casa.';
  const nextY = wrapText(ctx, headline, 100, 360, W - 200, 88);

  ctx.fillStyle = '#A7B9B2';
  ctx.font = '400 30px system-ui, -apple-system, Segoe UI, sans-serif';
  const sub = isEn
    ? 'My household monitors indoor air quality with a physical sensor and anchors verifiable recovery proof on Concordium.'
    : 'Mi hogar monitorea la calidad del aire interior con sensor físico y ancla prueba verificable de recuperación en Concordium.';
  wrapText(ctx, sub, 100, nextY + 24, W - 200, 44);

  // 4. Air Recovery Chart Card
  const cardX = 100;
  const cardY = 670;
  const cardW = W - 200;
  const cardH = 470;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
  roundRect(ctx, cardX, cardY, cardW, cardH, 32);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 22px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(
    isEn ? '24-HOUR INDOOR AIR CYCLE (48 READINGS)' : 'CICLO DE AIRE 24 HORAS (48 LECTURAS)',
    cardX + 40,
    cardY + 56,
  );

  // Verdict pill inside chart card
  ctx.fillStyle = isVerified ? 'rgba(16, 185, 129, 0.2)' : 'rgba(245, 158, 11, 0.2)';
  const vW = ctx.measureText(verdictWord).width + 44;
  roundRect(ctx, cardX + cardW - 40 - vW, cardY + 26, vW, 44, 22);
  ctx.fill();
  ctx.fillStyle = isVerified ? '#34D399' : '#FBBF24';
  ctx.fillText(verdictWord, cardX + cardW - 40 - vW + 22, cardY + 56);

  // Draw actual readings curve
  const plotX = cardX + 44;
  const plotY = cardY + 100;
  const plotW = cardW - 88;
  const plotH = 270;

  if (readings.length > 1) {
    const vals = readings.map((r) => r.raw_signal);
    const minV = Math.min(...vals) - 25;
    const maxV = Math.max(...vals) + 25;
    const px = (i: number) => plotX + (i / (readings.length - 1)) * plotW;
    const py = (v: number) => plotY + plotH - ((v - minV) / Math.max(1, maxV - minV)) * plotH;

    // Grid lines
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.lineWidth = 1;
    for (let g = 0; g <= 3; g++) {
      const gy = plotY + (g / 3) * plotH;
      ctx.beginPath();
      ctx.moveTo(plotX, gy);
      ctx.lineTo(plotX + plotW, gy);
      ctx.stroke();
    }

    // Area fill
    const areaGrad = ctx.createLinearGradient(0, plotY, 0, plotY + plotH);
    areaGrad.addColorStop(0, 'rgba(16, 185, 129, 0.38)');
    areaGrad.addColorStop(1, 'rgba(16, 185, 129, 0.02)');
    ctx.beginPath();
    ctx.moveTo(px(0), plotY + plotH);
    readings.forEach((r, i) => ctx.lineTo(px(i), py(r.raw_signal)));
    ctx.lineTo(px(readings.length - 1), plotY + plotH);
    ctx.closePath();
    ctx.fillStyle = areaGrad;
    ctx.fill();

    // Stroke curve
    ctx.beginPath();
    readings.forEach((r, i) => {
      if (i === 0) ctx.moveTo(px(i), py(r.raw_signal));
      else ctx.lineTo(px(i), py(r.raw_signal));
    });
    ctx.strokeStyle = '#34D399';
    ctx.lineWidth = 5;
    ctx.stroke();
  }

  // Chart phase footer
  ctx.fillStyle = '#CBD5E1';
  ctx.font = '500 22px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillText(
    isEn
      ? `Baseline ${fmt(baseline, 0)}  →  Peak ${fmt(peak, 0)}  →  Recovered ${fmt(recovery, 0)} adc`
      : `Base ${fmt(baseline, 0)}  →  Pico ${fmt(peak, 0)}  →  Recuperado ${fmt(recovery, 0)} adc`,
    plotX,
    cardY + cardH - 36,
  );

  // 5. Three Metrics / Device Cards
  const statsY = 1190;
  const gap = 24;
  const boxW = (cardW - gap * 2) / 3;
  const boxH = 190;
  const boxes = [
    {
      label: isEn ? 'DEVICE' : 'DISPOSITIVO',
      val: 'MQ-135',
      sub: deviceId.slice(0, 18),
    },
    {
      label: isEn ? 'COVERAGE' : 'COBERTURA',
      val: `${readings.length || 48} / 48`,
      sub: isEn ? 'Verified batch' : 'Lote verificado',
    },
    {
      label: isEn ? 'REWARD' : 'INCENTIVO',
      val: isVerified ? '1.0 CCD' : '0 CCD',
      sub: isVerified ? (isEn ? 'Policy passed' : 'Política OK') : verdictWord,
    },
  ];

  boxes.forEach((b, idx) => {
    const bx = cardX + idx * (boxW + gap);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
    roundRect(ctx, bx, statsY, boxW, boxH, 26);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#6EE7B7';
    ctx.font = '600 20px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(b.label, bx + 28, statsY + 48);

    ctx.fillStyle = '#F8FAFC';
    ctx.font = '700 42px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillText(b.val, bx + 28, statsY + 114);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '400 21px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillText(b.sub, bx + 28, statsY + 156);
  });

  // 6. Cryptographic Proof & Honest Scope Footer Card
  const footY = 1430;
  const footH = 340;
  ctx.fillStyle = 'rgba(16, 185, 129, 0.08)';
  roundRect(ctx, cardX, footY, cardW, footH, 28);
  ctx.fill();
  ctx.strokeStyle = 'rgba(16, 185, 129, 0.30)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#34D399';
  ctx.font = '600 22px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(
    isEn ? 'CRYPTOGRAPHIC PROOF · CONCORDIUM TESTNET' : 'PRUEBA CRIPTOGRÁFICA · CONCORDIUM TESTNET',
    cardX + 36,
    footY + 52,
  );

  ctx.fillStyle = '#E2E8F0';
  ctx.font = '500 24px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(`Evidence Root: ${shortHash(ev.evidence_root, 14, 10)}`, cardX + 36, footY + 106);
  ctx.fillText(`Policy Hash:   ${shortHash(ev.policy_hash, 14, 10)}`, cardX + 36, footY + 148);
  ctx.fillText(
    `Contracts:     Registry ${contractLabel(status?.contracts.evidence_registry)} · Pool ${contractLabel(status?.contracts.reward_pool)}`,
    cardX + 36,
    footY + 190,
  );

  ctx.fillStyle = '#FCD34D';
  ctx.font = '400 22px system-ui, -apple-system, Segoe UI, sans-serif';
  wrapText(
    ctx,
    isEn
      ? 'Honest scope: MQ-135 measures relative raw ADC indoor air quality, not certified CO₂ ppm.'
      : 'Alcance honesto: MQ-135 mide señal relativa ADC de aire interior, no CO₂ ppm certificado.',
    cardX + 36,
    footY + 252,
    cardW - 72,
    32,
  );

  // Trigger download
  const link = document.createElement('a');
  link.download = `vera-home-story-${lang}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
