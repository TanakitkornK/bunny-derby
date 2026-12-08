// raceEngine.js — Fair random winner picker, 5s/10s race physics, larger rabbit renderer & anti-overlap labels

(function (global) {
  'use strict';

  const CANDIDATE_PALETTE = [
    '#ff4d6d', // Berry Coral
    '#2ec4b6', // Teal Mint
    '#ff9f1c', // Tangerine
    '#6c5ce7', // Royal Violet
    '#00a8e8', // Ocean Blue
    '#f72585', // Magenta Pop
    '#43aa8b', // Emerald
    '#e6a800', // Sunflower Gold
    '#e76f51', // Terracotta
    '#3a86ff', // Cobalt
    '#8338ec', // Electric Purple
    '#fb5607', // Blaze Orange
    '#06b889', // Mint Spark
    '#ef476f', // Raspberry
    '#118ab2', // Cerulean
    '#9b5de5', // Orchid
    '#f15bb5', // Bubblegum
    '#0096c7', // Sky Cyan
    '#d62828', // Crimson
    '#52b788'  // Meadow Sage
  ];

  function secureRandom() {
    if (window.crypto && window.crypto.getRandomValues) {
      const buf = new Uint32Array(1);
      window.crypto.getRandomValues(buf);
      return buf[0] / 4294967296;
    }
    return Math.random();
  }

  function secureRandomInt(maxExclusive) {
    if (maxExclusive <= 1) return 0;
    if (window.crypto && window.crypto.getRandomValues) {
      const maxUint = 0xffffffff;
      const limit = maxUint - (maxUint % maxExclusive);
      const buf = new Uint32Array(1);
      let val;
      do {
        window.crypto.getRandomValues(buf);
        val = buf[0];
      } while (val >= limit);
      return val % maxExclusive;
    }
    return Math.floor(Math.random() * maxExclusive);
  }

  function randRange(min, max) {
    return min + secureRandom() * (max - min);
  }

  function smoothstep(edge0, edge1, x) {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  }

  function pickArchetype(count) {
    if (count <= 1) {
      return {
        id: 'solo',
        label: 'Victory Lap!',
        tagline: 'Cruised cleanly across the finish line!'
      };
    }

    const r = secureRandom();
    if (r < 0.28) {
      return {
        id: 'photo_finish',
        label: 'Photo Finish',
        tagline: 'Edged out the pack in a nail-biting photo finish!'
      };
    } else if (r < 0.54) {
      return {
        id: 'comeback',
        label: 'Turbo Comeback',
        tagline: 'Unleashed a massive late surge to overtake the leaders!'
      };
    } else if (r < 0.74) {
      return {
        id: 'lead_changes',
        label: 'Wild Overtakes',
        tagline: 'Conquered a thrilling rollercoaster of lead changes!'
      };
    } else if (r < 0.90) {
      return {
        id: 'runaway',
        label: 'Dominant Lead',
        tagline: 'Blasted out of the gate and led almost wire-to-wire!'
      };
    } else {
      return {
        id: 'late_stumble',
        label: 'Last-Second Steal',
        tagline: 'Stole the crown right on the final straightaway!'
      };
    }
  }

  /**
   * Build a smooth, strictly monotonic progress LUT U[0..STEPS] and velocity LUT V[0..STEPS].
   * Longer 10s races get richer speed waves so overtakes keep unfolding across every curve!
   */
  function buildRacerTrajectory(role, targetEndU, steps, isLongRace) {
    const bumps = [];
    const numBumps = isLongRace ? (5 + secureRandomInt(3)) : (3 + secureRandomInt(2));
    for (let b = 0; b < numBumps; b++) {
      bumps.push({
        center: randRange(0.10, 0.93),
        width: isLongRace ? randRange(0.06, 0.14) : randRange(0.08, 0.19),
        amp: randRange(-0.32, 0.40)
      });
    }

    const vRaw = new Float64Array(steps + 1);
    const uRaw = new Float64Array(steps + 1);

    for (let i = 0; i <= steps; i++) {
      const tau = i / steps;
      const launch = 0.08 + 0.92 * smoothstep(0.0, isLongRace ? 0.055 : 0.085, tau);

      let env = 1.0;
      switch (role) {
        case 'winner_photo':
          env = 0.92 + 0.18 * Math.sin(tau * Math.PI * (isLongRace ? 3.2 : 2.2)) + 0.28 * smoothstep(0.72, 1.0, tau);
          break;
        case 'rival_photo':
          env = 1.05 + 0.18 * Math.cos(tau * Math.PI * (isLongRace ? 3.0 : 2.1)) - 0.14 * smoothstep(0.84, 1.0, tau);
          break;
        case 'winner_comeback':
          env = 0.66 + 0.24 * smoothstep(0.25, 0.55, tau) + 1.18 * smoothstep(0.58, 0.96, tau);
          break;
        case 'early_rabbit':
          env = 1.48 - 0.74 * smoothstep(0.32, 0.88, tau);
          break;
        case 'mid_surger':
          env = 0.82 + 0.68 * Math.exp(-Math.pow((tau - 0.52) / 0.19, 2)) - 0.24 * smoothstep(0.76, 1.0, tau);
          break;
        case 'winner_lead_changes':
          env = 0.95 + 0.44 * Math.exp(-Math.pow((tau - 0.30) / 0.13, 2))
            - 0.26 * Math.exp(-Math.pow((tau - 0.54) / 0.12, 2))
            + 0.66 * smoothstep(0.68, 0.97, tau);
          break;
        case 'winner_runaway':
          env = 1.42 * (1 - 0.22 * smoothstep(0.55, 1.0, tau));
          break;
        case 'winner_steal':
          env = 0.86 + 0.16 * Math.sin(tau * Math.PI * 1.8) + 0.98 * smoothstep(0.76, 0.98, tau);
          break;
        case 'stumble_leader':
          env = 1.38 - 0.98 * smoothstep(0.72, 0.98, tau);
          break;
        case 'pack':
        default:
          env = 0.9 + 0.30 * Math.sin(tau * Math.PI * randRange(1.6, 3.2) + randRange(0, 3));
          break;
      }

      let bumpSum = 0;
      for (let b = 0; b < bumps.length; b++) {
        const bp = bumps[b];
        const d = (tau - bp.center) / bp.width;
        bumpSum += bp.amp * Math.exp(-d * d);
      }

      const speed = launch * Math.max(0.28, env + bumpSum);
      vRaw[i] = speed;
    }

    uRaw[0] = 0;
    const dt = 1 / steps;
    for (let i = 1; i <= steps; i++) {
      uRaw[i] = uRaw[i - 1] + 0.5 * (vRaw[i - 1] + vRaw[i]) * dt;
    }

    const total = uRaw[steps] || 1;
    const scale = targetEndU / total;
    for (let i = 0; i <= steps; i++) {
      uRaw[i] *= scale;
      vRaw[i] *= scale;
    }

    return { uLut: uRaw, vLut: vRaw, steps };
  }

  function assignStagingSlots(candidates, usableWidth) {
    const n = candidates.length;
    if (n === 0) return [];
    if (n === 1) return [{ laneOffset: 0, startUOffset: 0 }];

    const maxSpread = usableWidth * 0.84;
    const slots = [];

    if (n <= 8) {
      for (let i = 0; i < n; i++) {
        const frac = i / (n - 1);
        const laneOffset = -maxSpread / 2 + frac * maxSpread;
        slots.push({ laneOffset, startUOffset: 0 });
      }
      return slots;
    }

    const lanes = 7;
    for (let i = 0; i < n; i++) {
      const row = Math.floor(i / lanes);
      const col = i % lanes;
      const rowJitter = (row % 2 === 1) ? 0.45 : 0;
      const frac = Math.min(1, (col + rowJitter) / (lanes - 0.5));
      const laneOffset = -maxSpread / 2 + frac * maxSpread;
      const startUOffset = -Math.min(0.011, row * 0.0032);
      slots.push({ laneOffset, startUOffset });
    }
    return slots;
  }

  /**
   * Create a fair race plan with configurable duration (default 10s, or 5s).
   */
  function createRacePlan(candidates, track, targetDurationSec = 10) {
    const n = candidates.length;
    const winnerIdx = secureRandomInt(n);
    const archetype = pickArchetype(n);
    const isLongRace = targetDurationSec >= 8;

    let duration;
    if (n === 1) {
      duration = isLongRace ? 7.5 : 4.2;
    } else if (isLongRace) {
      duration = randRange(9.75, 10.30);
    } else {
      duration = randRange(4.85, 5.20);
    }

    const coastDuration = 0.72;
    const steps = isLongRace ? 420 : 260;

    const slots = assignStagingSlots(candidates, track.innerUsableWidth);
    const nonWinnerIndices = [];
    for (let i = 0; i < n; i++) {
      if (i !== winnerIdx) nonWinnerIndices.push(i);
    }
    for (let i = nonWinnerIndices.length - 1; i > 0; i--) {
      const j = secureRandomInt(i + 1);
      const tmp = nonWinnerIndices[i];
      nonWinnerIndices[i] = nonWinnerIndices[j];
      nonWinnerIndices[j] = tmp;
    }

    const racers = candidates.map((cand, idx) => {
      const isWinner = idx === winnerIdx;
      const rankAmongLosers = isWinner ? -1 : nonWinnerIndices.indexOf(idx);

      let role = 'pack';
      let targetEndU = randRange(0.76, 0.93);

      if (isWinner) {
        targetEndU = 1.0;
        if (archetype.id === 'photo_finish') role = 'winner_photo';
        else if (archetype.id === 'comeback') role = 'winner_comeback';
        else if (archetype.id === 'lead_changes') role = 'winner_lead_changes';
        else if (archetype.id === 'runaway') role = 'winner_runaway';
        else if (archetype.id === 'late_stumble') role = 'winner_steal';
        else role = 'winner_runaway';
      } else {
        if (archetype.id === 'photo_finish') {
          if (rankAmongLosers === 0) {
            role = 'rival_photo';
            targetEndU = randRange(0.974, 0.988);
          } else if (rankAmongLosers === 1) {
            role = 'early_rabbit';
            targetEndU = randRange(0.945, 0.972);
          } else {
            role = rankAmongLosers % 2 === 0 ? 'mid_surger' : 'pack';
            targetEndU = randRange(0.82, 0.945);
          }
        } else if (archetype.id === 'comeback') {
          if (rankAmongLosers === 0) {
            role = 'early_rabbit';
            targetEndU = randRange(0.94, 0.972);
          } else if (rankAmongLosers === 1) {
            role = 'mid_surger';
            targetEndU = randRange(0.90, 0.955);
          } else {
            role = 'pack';
            targetEndU = randRange(0.78, 0.92);
          }
        } else if (archetype.id === 'lead_changes') {
          if (rankAmongLosers === 0) {
            role = 'early_rabbit';
            targetEndU = randRange(0.93, 0.968);
          } else if (rankAmongLosers === 1) {
            role = 'mid_surger';
            targetEndU = randRange(0.95, 0.978);
          } else {
            role = 'pack';
            targetEndU = randRange(0.80, 0.93);
          }
        } else if (archetype.id === 'runaway') {
          role = rankAmongLosers === 0 ? 'mid_surger' : 'pack';
          targetEndU = rankAmongLosers === 0
            ? randRange(0.84, 0.90)
            : randRange(0.68, 0.85);
        } else if (archetype.id === 'late_stumble') {
          if (rankAmongLosers === 0) {
            role = 'stumble_leader';
            targetEndU = randRange(0.955, 0.978);
          } else {
            role = rankAmongLosers === 1 ? 'mid_surger' : 'pack';
            targetEndU = randRange(0.78, 0.93);
          }
        }
      }

      const startU = slots[idx].startUOffset;
      const traj = buildRacerTrajectory(role, targetEndU - startU, steps, isLongRace);
      const endSpeed = traj.vLut[steps];

      return {
        candidate: cand,
        index: idx,
        isWinner,
        baseLaneOffset: slots[idx].laneOffset,
        laneOffset: slots[idx].laneOffset,
        startU,
        u: startU,
        speed: 0,
        traj,
        endSpeed,
        hopPhase: randRange(0, Math.PI * 2),
        wigglePhase: randRange(0, Math.PI * 2),
        wiggleFreq: isLongRace ? randRange(1.4, 2.6) : randRange(2.2, 3.8),
        wiggleAmp: n <= 6 ? randRange(3.0, 6.2) : randRange(1.5, 3.2),
        facing: 1,
        surging: false,
        x: 0,
        y: 0,
        tx: 0,
        ty: 1,
        hopHeight: 0,
        dustCooldown: randRange(0.05, 0.2),
        labelX: null,
        labelY: null
      };
    });

    return {
      winnerIdx,
      winner: candidates[winnerIdx],
      archetype,
      duration,
      targetDurationSec,
      coastDuration,
      racers,
      elapsed: 0,
      finished: false,
      ribbonBroken: false,
      ribbonBreakTime: 0
    };
  }

  function sampleRacerAtTime(racer, t, duration) {
    if (t <= 0) {
      return { u: racer.startU, v: 0 };
    }

    const { uLut, vLut, steps } = racer.traj;
    if (t <= duration) {
      const tau = t / duration;
      const fIdx = tau * steps;
      const i0 = Math.min(steps - 1, Math.floor(fIdx));
      const frac = fIdx - i0;
      const u = racer.startU + uLut[i0] + (uLut[i0 + 1] - uLut[i0]) * frac;
      const v = vLut[i0] + (vLut[i0 + 1] - vLut[i0]) * frac;
      return { u, v };
    }

    const extraT = t - duration;
    const decelWindow = 0.68;
    const clamped = Math.min(extraT, decelWindow);
    const endU = racer.startU + uLut[steps];
    const coastDist = (racer.endSpeed / duration) * (clamped - (clamped * clamped) / (2 * decelWindow));
    const curV = racer.endSpeed * Math.max(0, 1 - clamped / decelWindow);
    const maxApronU = 1.026;
    return {
      u: Math.min(maxApronU, endU + coastDist),
      v: endU + coastDist >= maxApronU ? 0 : curV
    };
  }

  function createIdleRacers(candidates, track) {
    const slots = assignStagingSlots(candidates, track.innerUsableWidth);
    return candidates.map((cand, idx) => {
      const pos = track.getPosition(slots[idx].startUOffset, slots[idx].laneOffset);
      return {
        candidate: cand,
        index: idx,
        isWinner: false,
        baseLaneOffset: slots[idx].laneOffset,
        laneOffset: slots[idx].laneOffset,
        startU: slots[idx].startUOffset,
        u: slots[idx].startUOffset,
        speed: 0,
        hopPhase: (idx * 1.15) % (Math.PI * 2),
        facing: 1,
        surging: false,
        x: pos.x,
        y: pos.y,
        tx: pos.tx,
        ty: pos.ty,
        hopHeight: 0,
        labelX: null,
        labelY: null
      };
    });
  }

  // ==================== PARTICLE & CONFETTI SYSTEM ====================

  function createParticleSystem() {
    return { dust: [], confetti: [] };
  }

  function emitDust(particles, x, y, tx, ty, isTurbo, color) {
    const count = isTurbo ? 2 : 1;
    for (let i = 0; i < count; i++) {
      particles.dust.push({
        x: x - tx * 10 + randRange(-4, 4),
        y: y - ty * 10 + randRange(-3, 3),
        vx: -tx * randRange(18, 42) + randRange(-14, 14),
        vy: -ty * randRange(18, 42) + randRange(-18, -4),
        radius: isTurbo ? randRange(4.5, 8) : randRange(3, 5.5),
        life: 0,
        maxLife: isTurbo ? randRange(0.32, 0.5) : randRange(0.24, 0.38),
        color: isTurbo ? color : 'rgba(255, 252, 240, 0.85)',
        isTurbo
      });
    }
  }

  function emitFinishConfetti(particles, x, y, winnerColor) {
    const colors = [winnerColor, '#ff4d6d', '#f9c74f', '#2ec4b6', '#3a86ff', '#ffffff', '#ff9f1c'];
    for (let i = 0; i < 105; i++) {
      const angle = randRange(-Math.PI * 0.95, -Math.PI * 0.05) + randRange(-0.4, 0.4);
      const speed = randRange(130, 400);
      particles.confetti.push({
        x: x + randRange(-50, 50),
        y: y + randRange(-18, 12),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - randRange(45, 130),
        w: randRange(7, 12),
        h: randRange(4.5, 7.5),
        rot: randRange(0, Math.PI * 2),
        vRot: randRange(-10, 10),
        color: colors[secureRandomInt(colors.length)],
        life: 0,
        maxLife: randRange(1.6, 2.9)
      });
    }
  }

  function updateParticles(particles, dt) {
    for (let i = particles.dust.length - 1; i >= 0; i--) {
      const p = particles.dust[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        particles.dust.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.93;
      p.vy *= 0.93;
    }

    for (let i = particles.confetti.length - 1; i >= 0; i--) {
      const c = particles.confetti[i];
      c.life += dt;
      if (c.life >= c.maxLife) {
        particles.confetti.splice(i, 1);
        continue;
      }
      c.vy += 420 * dt;
      c.vx *= 0.985;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.rot += c.vRot * dt;
    }
  }

  function drawDustParticles(ctx, particles) {
    for (let i = 0; i < particles.dust.length; i++) {
      const p = particles.dust[i];
      const alpha = (1 - p.life / p.maxLife) * (p.isTurbo ? 0.72 : 0.55);
      const r = p.radius * (1 + (p.life / p.maxLife) * 0.7);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawConfettiParticles(ctx, particles) {
    for (let i = 0; i < particles.confetti.length; i++) {
      const c = particles.confetti[i];
      const alpha = Math.min(1, (1 - c.life / c.maxLife) * 1.6);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      ctx.restore();
    }
  }

  // ==================== CUTE 2.5D RABBIT RENDERER ====================

  function drawRabbit(ctx, racer, scale = 1.18, isHighlightedWinner = false) {
    const { x, y, hopHeight, facing, hopPhase, speed, surging, candidate } = racer;
    const jersey = candidate.color;
    const s = scale;

    ctx.save();
    ctx.translate(x, y);

    // Ground shadow
    const shadowScale = Math.max(0.55, 1 - hopHeight / 38);
    ctx.fillStyle = `rgba(25, 20, 15, ${0.28 * shadowScale})`;
    ctx.beginPath();
    ctx.ellipse(0, 3 * s, 13 * s * shadowScale, 5.5 * s * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    if (isHighlightedWinner) {
      ctx.strokeStyle = '#ffd43b';
      ctx.lineWidth = 3.2 * s;
      ctx.beginPath();
      ctx.ellipse(0, 3 * s, 18 * s, 8.5 * s, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.translate(0, -hopHeight * s);

    if (surging && speed > 0.35) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
      ctx.lineWidth = 2 * s;
      ctx.lineCap = 'round';
      const dirX = -racer.tx;
      const dirY = -racer.ty;
      for (const off of [-6, 0, 6]) {
        const px = dirX * 14 * s + (-dirY) * off * s;
        const py = dirY * 14 * s + dirX * off * s - 8 * s;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + dirX * 13 * s, py + dirY * 13 * s);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.scale(facing * s, s);

    const hopSin = Math.sin(hopPhase);
    const lean = speed > 0.05 ? 0.12 + Math.max(0, hopSin) * 0.1 : 0;
    ctx.rotate(lean);

    const stretchX = speed > 0.05 ? 1 + hopSin * 0.09 : 1;
    const stretchY = speed > 0.05 ? 1 - hopSin * 0.08 : 1;
    ctx.scale(stretchX, stretchY);

    // Back ear
    const earSwing = speed > 0.05
      ? -0.35 - Math.min(0.45, speed * 0.25) + Math.sin(hopPhase - 0.7) * 0.16
      : Math.sin(hopPhase) * 0.08;
    ctx.save();
    ctx.translate(5, -18);
    ctx.rotate(earSwing - 0.18);
    ctx.fillStyle = '#ece6db';
    ctx.strokeStyle = '#3a322d';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, -7, 3.2, 8.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Cotton tail
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#3a322d';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(-11.5, -6, 4.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Back leg
    const legKick = speed > 0.05 ? Math.sin(hopPhase) * 0.55 : 0;
    ctx.save();
    ctx.translate(-5, -2);
    ctx.rotate(legKick);
    ctx.fillStyle = '#f8f4ec';
    ctx.strokeStyle = '#3a322d';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(-2, 2.5, 5.5, 3, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Main body
    ctx.fillStyle = '#fffdf8';
    ctx.strokeStyle = '#3a322d';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.ellipse(-1.5, -7.5, 10.5, 7.8, -0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Colored Racing Jersey
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(-1.5, -7.5, 10.1, 7.4, -0.08, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = jersey;
    ctx.fillRect(-10, -15, 14, 16);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.fillRect(-4.5, -15, 3.2, 16);
    ctx.restore();

    ctx.strokeStyle = '#3a322d';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(-1.5, -7.5, 10.5, 7.8, -0.08, 0, Math.PI * 2);
    ctx.stroke();

    // Front paw
    ctx.save();
    ctx.translate(6.5, -2.5);
    ctx.rotate(-legKick * 0.8);
    ctx.fillStyle = '#fffdf8';
    ctx.strokeStyle = '#3a322d';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(2, 1.5, 4.2, 2.6, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Head
    ctx.fillStyle = '#fffdf8';
    ctx.strokeStyle = '#3a322d';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.arc(7.5, -13.5, 7.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Scarf
    ctx.strokeStyle = jersey;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(1.5, -10.5);
    ctx.quadraticCurveTo(5.5, -7.5, 9.5, -9);
    ctx.stroke();

    // Front ear
    ctx.save();
    ctx.translate(3.2, -18.5);
    ctx.rotate(earSwing);
    ctx.fillStyle = '#fffdf8';
    ctx.strokeStyle = '#3a322d';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, -7.8, 3.5, 8.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffb3c1';
    ctx.beginPath();
    ctx.ellipse(0.3, -7.5, 1.7, 5.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Eye & nose
    ctx.fillStyle = '#241e1b';
    ctx.beginPath();
    ctx.arc(10.2, -14.8, 1.75, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(10.8, -15.4, 0.65, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 128, 150, 0.45)';
    ctx.beginPath();
    ctx.ellipse(9.5, -11.8, 2.2, 1.3, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ff6b8b';
    ctx.beginPath();
    ctx.arc(14.5, -13.3, 1.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // ==================== HUGE ANTI-OVERLAP NAME LABELS ====================

  /**
   * Compute crisp, extra-large (~4x bigger!) non-overlapping positions for ALL candidate name pills,
   * smoothly damped across frames, with clear color-coded connector stems!
   */
  function drawAllRabbitLabels(ctx, racers, track, dt, options) {
    const { isIdle, isRacing, currentLeaderId, finishedWinnerId } = options;
    const n = racers.length;
    if (n === 0) return;

    // Extra-large, super-legible sizing scaled cleanly by candidate count
    const baseFont = n <= 8 ? 32 : n <= 14 ? 25 : 20;
    const pillH = n <= 8 ? 48 : n <= 14 ? 38 : 31;
    const dotR = n <= 8 ? 8.5 : n <= 14 ? 7 : 5.5;
    const padX = n <= 8 ? 15 : n <= 14 ? 12 : 10;

    // Sort by progress ascending so leader/frontrunners are drawn last (always on top)
    const ordered = racers.slice().sort((a, b) => a.u - b.u);

    ctx.save();

    // 1. Measure each huge pill
    const boxes = ordered.map((racer, orderIdx) => {
      const isWin = Boolean(finishedWinnerId && racer.candidate.id === finishedWinnerId);
      const isLeader = Boolean(isRacing && currentLeaderId && racer.candidate.id === currentLeaderId);
      const fontSize = isWin ? baseFont + 6 : baseFont;
      ctx.font = `800 ${fontSize}px "Fredoka", "Nunito", "Segoe UI", system-ui, sans-serif`;

      const rawName = racer.candidate.name;
      const maxChars = n <= 8 ? 16 : 14;
      const displayName = rawName.length > maxChars ? rawName.slice(0, maxChars - 1) + '…' : rawName;
      const textW = ctx.measureText(displayName).width;
      const w = Math.ceil(textW + padX * 2 + dotR * 2 + 12);
      const h = isWin ? pillH + 8 : pillH;

      const headX = racer.x;
      const headY = racer.y - racer.hopHeight - 44;

      return {
        racer,
        displayName,
        fontSize,
        w,
        h,
        headX,
        headY,
        cx: headX,
        cy: headY - h * 0.65,
        isWin,
        isLeader,
        orderIdx
      };
    });

    // When idle behind the start gate, fan the huge labels neatly into crisp columns
    // immediately to the right of the start chute with zero overlapping lines!
    if (isIdle) {
      const maxPerCol = n <= 8 ? 8 : n <= 16 ? 8 : 10;
      const colCount = Math.ceil(n / maxPerCol);
      const colWidths = new Array(colCount).fill(0);

      boxes.forEach((b) => {
        const visualIdx = (n - 1) - b.racer.index;
        const col = Math.floor(visualIdx / maxPerCol);
        if (b.w > colWidths[col]) colWidths[col] = b.w;
      });

      const colStarts = [];
      let curX = 210;
      for (let c = 0; c < colCount; c++) {
        colStarts.push(curX);
        curX += colWidths[c] + 18;
      }

      const stepY = Math.min(pillH + 10, Math.max(pillH + 4, (track.height - 64) / Math.min(n, maxPerCol)));
      boxes.forEach((b) => {
        const visualIdx = (n - 1) - b.racer.index;
        const col = Math.floor(visualIdx / maxPerCol);
        const row = visualIdx % maxPerCol;
        b.cx = colStarts[col] + b.w / 2;
        b.cy = 36 + row * stepY;
      });
    }

    // 2. Iterative 2D box collision relaxation so giant pills NEVER overlap each other!
    const marginX = 10;
    const marginY = 10;
    const padGap = 7;
    const iterations = isIdle ? 4 : 12;

    for (let iter = 0; iter < iterations; iter++) {
      for (let i = 0; i < boxes.length; i++) {
        const a = boxes[i];
        for (let j = i + 1; j < boxes.length; j++) {
          const b = boxes[j];
          const dx = b.cx - a.cx;
          const dy = b.cy - a.cy;
          const overlapX = (a.w + b.w) / 2 + padGap - Math.abs(dx);
          const overlapY = (a.h + b.h) / 2 + padGap - Math.abs(dy);

          if (overlapX > 0 && overlapY > 0) {
            if (overlapY <= overlapX * 0.9) {
              const pushY = (overlapY / 2) + 0.6;
              const signY = dy >= 0 ? 1 : -1;
              a.cy -= signY * pushY;
              b.cy += signY * pushY;
            } else {
              const pushX = (overlapX / 2) + 0.6;
              const signX = dx >= 0 ? 1 : -1;
              a.cx -= signX * pushX;
              b.cx += signX * pushX;
            }
          }
        }
      }

      for (let i = 0; i < boxes.length; i++) {
        const b = boxes[i];
        b.cx = Math.max(marginX + b.w / 2, Math.min(track.width - marginX - b.w / 2, b.cx));
        b.cy = Math.max(marginY + b.h / 2, Math.min(track.height - marginY - b.h / 2, b.cy));
      }
    }

    // 3. Smooth damping so labels glide silkily without jitter during overtakes
    const smooth = Math.min(1, dt * 14);
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (b.racer.labelX === null || b.racer.labelY === null) {
        b.racer.labelX = b.cx;
        b.racer.labelY = b.cy;
      } else {
        b.racer.labelX += (b.cx - b.racer.labelX) * smooth;
        b.racer.labelY += (b.cy - b.racer.labelY) * smooth;
      }
      b.drawX = b.racer.labelX;
      b.drawY = b.racer.labelY;
    }

    // 4. First pass: crisp color-coded pointer lines from pills down to their rabbit
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      const dist = Math.hypot(b.drawX - b.headX, b.drawY - b.headY);
      if (dist > 26) {
        const anchorX = b.drawX > b.headX + b.w * 0.35
          ? b.drawX - b.w / 2 + 6
          : b.drawX < b.headX - b.w * 0.35
            ? b.drawX + b.w / 2 - 6
            : b.drawX;
        const anchorY = b.drawY + (b.drawY < b.headY ? b.h / 2 - 3 : -b.h / 2 + 3);

        ctx.save();
        // White halo under pointer line so it reads cleanly over dark or colorful track
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(anchorX, anchorY);
        ctx.lineTo(b.headX, b.headY + 6);
        ctx.stroke();

        ctx.strokeStyle = b.racer.candidate.color;
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(anchorX, anchorY);
        ctx.lineTo(b.headX, b.headY + 6);
        ctx.stroke();

        ctx.fillStyle = b.racer.candidate.color;
        ctx.beginPath();
        ctx.arc(b.headX, b.headY + 6, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // 5. Second pass: draw huge, super-readable high-contrast name pills!
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      const px = b.drawX - b.w / 2;
      const py = b.drawY - b.h / 2;

      // Grounded drop shadow
      ctx.fillStyle = 'rgba(18, 14, 10, 0.28)';
      global.TrackModule.roundRectPath(ctx, px, py + 4, b.w, b.h, b.h / 2);
      ctx.fill();

      // Bright crisp pill background
      ctx.fillStyle = b.isWin ? '#fff3b0' : 'rgba(255, 255, 255, 0.98)';
      global.TrackModule.roundRectPath(ctx, px, py, b.w, b.h, b.h / 2);
      ctx.fill();

      // Thick bold colored border
      ctx.strokeStyle = b.isWin ? '#f59f00' : b.racer.candidate.color;
      ctx.lineWidth = b.isWin ? 4.5 : b.isLeader ? 4 : 3.2;
      ctx.stroke();

      // Vivid color swatch circle
      ctx.fillStyle = b.racer.candidate.color;
      ctx.beginPath();
      ctx.arc(px + padX + dotR, b.drawY, dotR, 0, Math.PI * 2);
      ctx.fill();

      // Giant bold candidate name
      ctx.font = `800 ${b.fontSize}px "Fredoka", "Nunito", "Segoe UI", system-ui, sans-serif`;
      ctx.fillStyle = '#15120f';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillText(b.displayName, px + padX + dotR * 2 + 10, b.drawY + 1);
    }

    ctx.restore();
  }

  function drawWinnerPortrait(canvas, candidate, timeSec = 0) {
    if (!canvas || !candidate) return;
    const dpr = window.devicePixelRatio || 1;
    const cssW = 128;
    const cssH = 104;
    if (canvas.width !== cssW * dpr || canvas.height !== cssH * dpr) {
      canvas.width = cssW * dpr;
      canvas.height = cssH * dpr;
    }
    const ctx = canvas.getContext('2d');
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssW, cssH);

    const grad = ctx.createRadialGradient(cssW / 2, cssH * 0.56, 8, cssW / 2, cssH * 0.56, 52);
    grad.addColorStop(0, 'rgba(255, 224, 102, 0.65)');
    grad.addColorStop(0.65, 'rgba(255, 224, 102, 0.18)');
    grad.addColorStop(1, 'rgba(255, 224, 102, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, cssW, cssH);

    const bounce = Math.abs(Math.sin(timeSec * 6.5)) * 7;
    const dummyRacer = {
      x: cssW / 2 - 4,
      y: cssH * 0.80,
      hopHeight: bounce,
      facing: 1,
      hopPhase: timeSec * 6.5,
      speed: 0.4,
      surging: false,
      tx: 1,
      ty: 0,
      candidate
    };
    drawRabbit(ctx, dummyRacer, 2.25, true);
    ctx.restore();
  }

  global.RaceEngine = {
    CANDIDATE_PALETTE,
    secureRandomInt,
    createRacePlan,
    createIdleRacers,
    sampleRacerAtTime,
    createParticleSystem,
    emitDust,
    emitFinishConfetti,
    updateParticles,
    drawDustParticles,
    drawConfettiParticles,
    drawRabbit,
    drawAllRabbitLabels,
    drawWinnerPortrait
  };
})(window);
