// track.js — Full-screen 16:9 (1280x720) edge-to-edge Corrida Mágica curved S-track

(function (global) {
  'use strict';

  const LOGICAL_WIDTH = 1280;
  const LOGICAL_HEIGHT = 720;
  const TRACK_WIDTH = 152;        // Extra-wide molded lanes for huge rabbits & readability
  const INNER_USABLE_WIDTH = 124; // Wide usable lane spread inside curbs

  const TRACK_THEMES = {
    green: {
      name: 'Retro Green',
      swatch: '#57a832',
      surfaceTop: '#6ec442',
      surfaceMid: '#56ad2e',
      surfaceDark: '#3f8a20',
      laneGroove: 'rgba(22, 65, 10, 0.28)',
      laneHighlight: 'rgba(205, 255, 160, 0.26)',
      wallOuter: '#f5e7c9',
      wallOuterDark: '#d8c49e',
      wallExtrudeTop: '#e7d4b0',
      wallExtrudeBottom: '#c9b288',
      curbRim: '#83d653',
      curbShadow: '#2f6d16',
      stripeColor: 'rgba(255, 252, 240, 0.84)',
      gateBody: '#f8eed8',
      gateTrim: '#cbb48a',
      gateKnob: '#e85d4a',
      groundBgTop: '#f6efe0',
      groundBgBottom: '#ebe1cc',
      islandColor: '#efe2c7',
      islandShadow: 'rgba(130, 105, 65, 0.22)'
    },
    red: {
      name: 'Classic Red',
      swatch: '#e02f2f',
      surfaceTop: '#ef3f38',
      surfaceMid: '#d92622',
      surfaceDark: '#aa1716',
      laneGroove: 'rgba(95, 5, 5, 0.30)',
      laneHighlight: 'rgba(255, 185, 175, 0.24)',
      wallOuter: '#b81a18',
      wallOuterDark: '#87100f',
      wallExtrudeTop: '#a61716',
      wallExtrudeBottom: '#780e0d',
      curbRim: '#ff665c',
      curbShadow: '#730a0a',
      stripeColor: 'rgba(255, 255, 255, 0.90)',
      gateBody: '#f8ead0',
      gateTrim: '#c7b089',
      gateKnob: '#f2b705',
      groundBgTop: '#f6f0e6',
      groundBgBottom: '#eae0d0',
      islandColor: '#c92320',
      islandShadow: 'rgba(85, 12, 12, 0.28)'
    },
    sky: {
      name: 'Sunny Sky',
      swatch: '#2f8fe6',
      surfaceTop: '#4aa6f5',
      surfaceMid: '#2d8be0',
      surfaceDark: '#1c6ab5',
      laneGroove: 'rgba(10, 42, 85, 0.25)',
      laneHighlight: 'rgba(200, 236, 255, 0.28)',
      wallOuter: '#fff7e8',
      wallOuterDark: '#ddd0b7',
      wallExtrudeTop: '#efe3cb',
      wallExtrudeBottom: '#cfc0a3',
      curbRim: '#78c3ff',
      curbShadow: '#16528c',
      stripeColor: 'rgba(255, 255, 255, 0.88)',
      gateBody: '#fff3da',
      gateTrim: '#d0bc96',
      gateKnob: '#ff6b57',
      groundBgTop: '#f2f6fb',
      groundBgBottom: '#e2ebf5',
      islandColor: '#f5ecda',
      islandShadow: 'rgba(70, 95, 125, 0.18)'
    }
  };

  /**
   * Edge-to-edge C1-continuous serpentine centerline in 1280x720 (exact 16:9):
   * 1. Left start chute down: (108, 30) -> (108, 468)
   * 2. Bottom-left 90° curve: center (240, 468), R=132, π -> π/2
   * 3. Bottom straight right: (240, 600) -> (868, 600)
   * 4. Lower-right 180° hairpin: center (868, 476), R=124, π/2 -> -π/2
   * 5. Middle reverse straight left: (868, 352) -> (412, 352)
   * 6. Upper-left 180° hairpin: center (412, 228), R=124, π/2 -> 3π/2
   * 7. Upper straight right: (412, 104) -> (1040, 104)
   * 8. Top-right 90° curve: center (1040, 236), R=132, -π/2 -> 0
   * 9. Final right chute down: (1172, 236) -> (1172, 678)
   */
  function buildTrackGeometry() {
    const segments = [
      { type: 'line', x0: 108, y0: 30, x1: 108, y1: 468 },
      { type: 'arc', cx: 240, cy: 468, r: 132, a0: Math.PI, a1: Math.PI / 2 },
      { type: 'line', x0: 240, y0: 600, x1: 868, y1: 600 },
      { type: 'arc', cx: 868, cy: 476, r: 124, a0: Math.PI / 2, a1: -Math.PI / 2 },
      { type: 'line', x0: 868, y0: 352, x1: 412, y1: 352 },
      { type: 'arc', cx: 412, cy: 228, r: 124, a0: Math.PI / 2, a1: (3 * Math.PI) / 2 },
      { type: 'line', x0: 412, y0: 104, x1: 1040, y1: 104 },
      { type: 'arc', cx: 1040, cy: 236, r: 132, a0: -Math.PI / 2, a1: 0 },
      { type: 'line', x0: 1172, y0: 236, x1: 1172, y1: 678 }
    ];

    const samples = [];
    let cumLen = 0;

    segments.forEach((seg, segIdx) => {
      const segLen = seg.type === 'line'
        ? Math.hypot(seg.x1 - seg.x0, seg.y1 - seg.y0)
        : Math.abs(seg.a1 - seg.a0) * seg.r;

      const steps = Math.max(20, Math.ceil(segLen / 4));
      const startStep = segIdx === 0 ? 0 : 1;

      for (let i = startStep; i <= steps; i++) {
        const t = i / steps;
        let x, y, tx, ty;

        if (seg.type === 'line') {
          x = seg.x0 + (seg.x1 - seg.x0) * t;
          y = seg.y0 + (seg.y1 - seg.y0) * t;
          tx = (seg.x1 - seg.x0) / segLen;
          ty = (seg.y1 - seg.y0) / segLen;
        } else {
          const angle = seg.a0 + (seg.a1 - seg.a0) * t;
          x = seg.cx + Math.cos(angle) * seg.r;
          y = seg.cy + Math.sin(angle) * seg.r;
          const dir = seg.a1 >= seg.a0 ? 1 : -1;
          tx = -Math.sin(angle) * dir;
          ty = Math.cos(angle) * dir;
        }

        if (samples.length > 0) {
          const prev = samples[samples.length - 1];
          cumLen += Math.hypot(x - prev.x, y - prev.y);
        }

        const nx = -ty;
        const ny = tx;
        samples.push({ x, y, tx, ty, nx, ny, s: cumLen });
      }
    });

    const totalLen = cumLen;
    // Start staging behind start gate: y = 84 -> s = 54
    // Start gate bar: y = 132 -> s = 102
    // Finish line: y = 606 -> 72px before end of track apron (y = 678)
    const startStagedS = 54;
    const startGateS = 102;
    const finishLineS = totalLen - 72;
    const raceSpanS = finishLineS - startStagedS;

    function sampleAtS(targetS) {
      const clampedS = Math.max(0, Math.min(totalLen, targetS));
      let lo = 0;
      let hi = samples.length - 1;
      while (lo < hi - 1) {
        const mid = (lo + hi) >> 1;
        if (samples[mid].s <= clampedS) lo = mid;
        else hi = mid;
      }
      const a = samples[lo];
      const b = samples[hi];
      const span = b.s - a.s || 1;
      const f = (clampedS - a.s) / span;
      const x = a.x + (b.x - a.x) * f;
      const y = a.y + (b.y - a.y) * f;
      let tx = a.tx + (b.tx - a.tx) * f;
      let ty = a.ty + (b.ty - a.ty) * f;
      const mag = Math.hypot(tx, ty) || 1;
      tx /= mag;
      ty /= mag;
      return { x, y, tx, ty, nx: -ty, ny: tx, s: clampedS };
    }

    function getPosition(u, laneOffsetPx) {
      const targetS = startStagedS + u * raceSpanS;
      const pt = sampleAtS(targetS);
      return {
        x: pt.x + pt.nx * laneOffsetPx,
        y: pt.y + pt.ny * laneOffsetPx,
        tx: pt.tx,
        ty: pt.ty,
        nx: pt.nx,
        ny: pt.ny,
        s: pt.s
      };
    }

    function getOffsetPolyline(offsetPx, stride = 2) {
      const pts = [];
      for (let i = 0; i < samples.length; i += stride) {
        const p = samples[i];
        pts.push({ x: p.x + p.nx * offsetPx, y: p.y + p.ny * offsetPx });
      }
      const last = samples[samples.length - 1];
      pts.push({ x: last.x + last.nx * offsetPx, y: last.y + last.ny * offsetPx });
      return pts;
    }

    const stripePositionsS = [];
    const numStripes = 17;
    for (let i = 1; i <= numStripes; i++) {
      const frac = i / (numStripes + 1);
      const s = startGateS + 75 + frac * (finishLineS - startGateS - 135);
      stripePositionsS.push(sampleAtS(s));
    }

    return {
      width: LOGICAL_WIDTH,
      height: LOGICAL_HEIGHT,
      trackWidth: TRACK_WIDTH,
      innerUsableWidth: INNER_USABLE_WIDTH,
      samples,
      totalLen,
      startStagedS,
      startGateS,
      finishLineS,
      raceSpanS,
      sampleAtS,
      getPosition,
      getOffsetPolyline,
      stripePositionsS,
      startGatePt: sampleAtS(startGateS),
      finishLinePt: sampleAtS(finishLineS)
    };
  }

  function tracePolyline(ctx, pts) {
    if (!pts.length) return;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x, pts[i].y);
    }
  }

  function traceCenterline(ctx, samples, dy = 0) {
    ctx.beginPath();
    ctx.moveTo(samples[0].x, samples[0].y + dy);
    for (let i = 1; i < samples.length; i += 2) {
      ctx.lineTo(samples[i].x, samples[i].y + dy);
    }
    const last = samples[samples.length - 1];
    ctx.lineTo(last.x, last.y + dy);
  }

  function drawTrackBase(ctx, track, themeKey) {
    const theme = TRACK_THEMES[themeKey] || TRACK_THEMES.green;
    const W = track.width;
    const H = track.height;
    const tw = track.trackWidth;

    ctx.save();

    // 1. Sunlit tabletop background
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, theme.groundBgTop);
    bgGrad.addColorStop(1, theme.groundBgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    const radial = ctx.createRadialGradient(W * 0.5, H * 0.48, 100, W * 0.5, H * 0.5, W * 0.65);
    radial.addColorStop(0, 'rgba(255, 255, 255, 0.42)');
    radial.addColorStop(1, 'rgba(0, 0, 0, 0.04)');
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, W, H);

    // Molded base plate spanning edge-to-edge
    ctx.save();
    ctx.fillStyle = theme.islandShadow;
    roundRectPath(ctx, 12, 18, W - 24, H - 22, 46);
    ctx.fill();
    ctx.fillStyle = theme.islandColor;
    roundRectPath(ctx, 12, 10, W - 24, H - 24, 46);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();

    ctx.lineJoin = 'round';
    ctx.lineCap = 'butt';

    // 2. Ground drop shadow
    ctx.save();
    ctx.strokeStyle = 'rgba(30, 22, 12, 0.22)';
    ctx.lineWidth = tw + 26;
    ctx.shadowColor = 'rgba(30, 22, 12, 0.20)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 12;
    traceCenterline(ctx, track.samples, 18);
    ctx.stroke();
    ctx.restore();

    // 3. 3D Extruded plastic side skirt
    const extrudeDepth = 18;
    for (let d = extrudeDepth; d >= 2; d -= 2) {
      const ratio = d / extrudeDepth;
      ctx.strokeStyle = ratio > 0.5 ? theme.wallExtrudeBottom : theme.wallExtrudeTop;
      ctx.lineWidth = tw + 20;
      traceCenterline(ctx, track.samples, d);
      ctx.stroke();
    }

    // 4. Outer molded wall lip
    ctx.strokeStyle = theme.wallOuterDark;
    ctx.lineWidth = tw + 20;
    traceCenterline(ctx, track.samples, 2);
    ctx.stroke();

    ctx.strokeStyle = theme.wallOuter;
    ctx.lineWidth = tw + 18;
    traceCenterline(ctx, track.samples, 0);
    ctx.stroke();

    // 5. Recessed inner wall shadow
    ctx.strokeStyle = theme.curbShadow;
    ctx.lineWidth = tw + 4;
    traceCenterline(ctx, track.samples, 0);
    ctx.stroke();

    // 6. Main track surface
    ctx.strokeStyle = theme.surfaceDark;
    ctx.lineWidth = tw;
    traceCenterline(ctx, track.samples, 0);
    ctx.stroke();

    ctx.strokeStyle = theme.surfaceMid;
    ctx.lineWidth = tw - 6;
    traceCenterline(ctx, track.samples, 0);
    ctx.stroke();

    ctx.strokeStyle = theme.surfaceTop;
    ctx.lineWidth = tw - 26;
    traceCenterline(ctx, track.samples, 0);
    ctx.stroke();

    // 7. Molded parallel lane grooves
    const numVisualLanes = 6;
    const laneStep = track.innerUsableWidth / numVisualLanes;
    for (let i = 0; i <= numVisualLanes; i++) {
      const offset = -track.innerUsableWidth / 2 + i * laneStep;
      const pts = track.getOffsetPolyline(offset, 2);

      ctx.strokeStyle = theme.laneHighlight;
      ctx.lineWidth = 2.6;
      tracePolyline(ctx, pts.map((p) => ({ x: p.x, y: p.y - 1.3 })));
      ctx.stroke();

      ctx.strokeStyle = theme.laneGroove;
      ctx.lineWidth = i === 0 || i === numVisualLanes ? 2.8 : 1.9;
      tracePolyline(ctx, pts);
      ctx.stroke();
    }

    // 8. White checkpoint stripes across the track
    ctx.save();
    track.stripePositionsS.forEach((pt) => {
      const half = (tw - 10) / 2;
      ctx.beginPath();
      ctx.moveTo(pt.x - pt.nx * half, pt.y - pt.ny * half);
      ctx.lineTo(pt.x + pt.nx * half, pt.y + pt.ny * half);
      ctx.strokeStyle = theme.stripeColor;
      ctx.lineWidth = 8.5;
      ctx.setLineDash([12, 6]);
      ctx.stroke();
    });
    ctx.setLineDash([]);
    ctx.restore();

    // 9. Start cap & finish apron
    drawEndCap(ctx, track.samples[0], tw + 18, theme.wallOuter, theme.wallOuterDark, -1);
    drawFinishApron(ctx, track.samples[track.samples.length - 1], tw, theme);

    // 10. Checkered Finish Line
    drawCheckeredFinishLine(ctx, track.finishLinePt, tw - 4);

    // 11. Subtle direction chevrons
    drawDirectionChevron(ctx, 108, 305, Math.PI / 2);
    drawDirectionChevron(ctx, 560, 600, 0);
    drawDirectionChevron(ctx, 640, 352, Math.PI);
    drawDirectionChevron(ctx, 730, 104, 0);
    drawDirectionChevron(ctx, 1172, 425, Math.PI / 2);

    ctx.restore();
  }

  function drawEndCap(ctx, pt, width, fillColor, strokeColor, dirSign) {
    ctx.save();
    ctx.translate(pt.x, pt.y);
    ctx.rotate(Math.atan2(pt.ty, pt.tx));
    ctx.fillStyle = fillColor;
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 3;
    roundRectPath(ctx, dirSign * 14, -width / 2, 16, width, 6);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawFinishApron(ctx, pt, width, theme) {
    ctx.save();
    ctx.translate(pt.x, pt.y);
    ctx.rotate(Math.atan2(pt.ty, pt.tx));
    ctx.beginPath();
    ctx.moveTo(-2, -width / 2 - 9);
    ctx.lineTo(15, -width / 2 + 8);
    ctx.lineTo(15, width / 2 - 8);
    ctx.lineTo(-2, width / 2 + 9);
    ctx.closePath();
    ctx.fillStyle = theme.wallOuter;
    ctx.fill();
    ctx.strokeStyle = theme.wallOuterDark;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  function drawCheckeredFinishLine(ctx, pt, width) {
    ctx.save();
    ctx.translate(pt.x, pt.y);
    ctx.rotate(Math.atan2(pt.ty, pt.tx));

    const rows = 2;
    const cols = 14;
    const cellW = 9.5;
    const cellH = width / cols;
    const totalW = rows * cellW;

    ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
    ctx.fillRect(-totalW / 2 + 2, -width / 2, totalW, width);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#ffffff' : '#1e2229';
        ctx.fillRect(-totalW / 2 + r * cellW, -width / 2 + c * cellH, cellW + 0.4, cellH + 0.4);
      }
    }

    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.lineWidth = 1;
    ctx.strokeRect(-totalW / 2, -width / 2, totalW, width);
    ctx.restore();
  }

  function drawDirectionChevron(ctx, x, y, angle) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const offset of [-12, 8]) {
      ctx.beginPath();
      ctx.moveTo(offset - 10, -16);
      ctx.lineTo(offset + 6, 0);
      ctx.lineTo(offset - 10, 16);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawStartGate(ctx, track, themeKey, gateOpenProgress) {
    const theme = TRACK_THEMES[themeKey] || TRACK_THEMES.green;
    const pt = track.startGatePt;
    const halfW = track.trackWidth / 2 + 12;

    ctx.save();
    ctx.translate(pt.x, pt.y);

    const drawPost = (px) => {
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath();
      ctx.ellipse(px, 5, 11, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = theme.gateBody;
      ctx.strokeStyle = theme.gateTrim;
      ctx.lineWidth = 2.6;
      roundRectPath(ctx, px - 9, -19, 18, 23, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = theme.gateKnob;
      ctx.beginPath();
      ctx.arc(px, -19, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.arc(px - 2, -21, 2.5, 0, Math.PI * 2);
      ctx.fill();
    };

    const lift = easeOutBack(Math.min(1, gateOpenProgress)) * 34;
    const barAlpha = 1 - Math.max(0, (gateOpenProgress - 0.65) / 0.35) * 0.45;

    ctx.fillStyle = `rgba(0, 0, 0, ${0.22 * (1 - gateOpenProgress * 0.7)})`;
    roundRectPath(ctx, -halfW + 6, 2, (halfW - 6) * 2, 8, 3);
    ctx.fill();

    ctx.save();
    ctx.globalAlpha = barAlpha;
    ctx.translate(0, -lift);

    ctx.fillStyle = theme.gateBody;
    ctx.strokeStyle = theme.gateTrim;
    ctx.lineWidth = 2.5;
    roundRectPath(ctx, -halfW + 4, -10, (halfW - 4) * 2, 16, 6);
    ctx.fill();
    ctx.stroke();

    ctx.save();
    roundRectPath(ctx, -halfW + 4, -10, (halfW - 4) * 2, 16, 6);
    ctx.clip();
    ctx.fillStyle = theme.gateKnob;
    for (let x = -halfW; x < halfW; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, -10);
      ctx.lineTo(x + 10, -10);
      ctx.lineTo(x + 4, 6);
      ctx.lineTo(x - 6, 6);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    ctx.restore();

    drawPost(-halfW);
    drawPost(halfW);
    ctx.restore();
  }

  function drawFinishBanner(ctx, track, ribbonBreakProgress, timeSec) {
    const pt = track.finishLinePt;
    const halfW = track.trackWidth / 2 + 12;

    ctx.save();
    ctx.translate(pt.x, pt.y);

    if (ribbonBreakProgress <= 0.001) {
      const wave = Math.sin(timeSec * 4.5) * 2.2;
      ctx.strokeStyle = 'rgba(0,0,0,0.16)';
      ctx.lineWidth = 7.5;
      ctx.beginPath();
      ctx.moveTo(-halfW, 4);
      ctx.quadraticCurveTo(0, 4 + wave, halfW, 4);
      ctx.stroke();

      ctx.strokeStyle = '#ff3b4e';
      ctx.lineWidth = 7.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-halfW, -15);
      ctx.quadraticCurveTo(0, -15 + wave, halfW, -15);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-halfW + 4, -16.5);
      ctx.quadraticCurveTo(0, -16.5 + wave, halfW - 4, -16.5);
      ctx.stroke();
    } else {
      const p = Math.min(1, ribbonBreakProgress);
      const flutter = Math.sin(timeSec * 22) * 9 * (1 - p * 0.4);
      const droop = p * 30;
      const spread = p * 26;

      ctx.strokeStyle = '#ff3b4e';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';

      ctx.beginPath();
      ctx.moveTo(-halfW, -15);
      ctx.quadraticCurveTo(-halfW * 0.5, -7 + droop * 0.6 + flutter, -spread - 8, -4 + droop - flutter * 0.5);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(halfW, -15);
      ctx.quadraticCurveTo(halfW * 0.5, -7 + droop * 0.6 - flutter, spread + 8, -4 + droop + flutter * 0.5);
      ctx.stroke();
    }

    for (const side of [-1, 1]) {
      const px = side * halfW;
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      ctx.beginPath();
      ctx.ellipse(px, 4, 9, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#384152';
      ctx.lineWidth = 2.2;
      roundRectPath(ctx, px - 4.5, -42, 9, 44, 3);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f5b82e';
      ctx.beginPath();
      ctx.arc(px, -44, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const wave = Math.sin(timeSec * 6 + side) * 2.5;
      ctx.fillStyle = '#ff4d5a';
      ctx.beginPath();
      ctx.moveTo(px + side * 4.5, -39);
      ctx.lineTo(px + side * 27, -31 + wave);
      ctx.lineTo(px + side * 4.5, -23);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const radius = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function easeOutBack(x) {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
  }

  global.TrackModule = {
    TRACK_THEMES,
    buildTrackGeometry,
    drawTrackBase,
    drawStartGate,
    drawFinishBanner,
    roundRectPath
  };
})(window);
