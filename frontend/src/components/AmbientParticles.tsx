import { useEffect, useRef } from "react";

type IconKind = "gmail" | "docs" | "python" | "sql" | "teams" | "meet";

interface FloatingIcon3D {
  kind: IconKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  phase: number;
  tiltPhase: number;
  baseScale: number;
}

interface LightParticle3D {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  radius: number;
  phase: number;
  color: [number, number, number];
}

const ICON_KINDS: IconKind[] = ["gmail", "docs", "python", "sql", "teams", "meet"];

const LIGHT_PARTICLE_COLORS: [number, number, number][] = [
  [184, 126, 54],  // Warm Gold
  [89, 9, 7],      // Deep Burgundy
  [165, 167, 155], // Muted Sage
  [212, 168, 114], // Soft Cream
];

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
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

function drawFloatingBadge(
  ctx: CanvasRenderingContext2D,
  kind: IconKind,
  sx: number,
  sy: number,
  size: number,
  rotation: number,
  alpha: number,
  depthNorm: number
) {
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(rotation);
  ctx.globalAlpha = alpha;

  const half = size * 0.5;
  const r = size * 0.24;

  // Soft 3D drop shadow + warm glass tile
  ctx.shadowColor = `rgba(41, 37, 34, ${(0.14 + depthNorm * 0.12).toFixed(3)})`;
  ctx.shadowBlur = size * 0.36;
  ctx.shadowOffsetY = size * 0.12;

  const tileGrad = ctx.createLinearGradient(-half, -half, half, half);
  tileGrad.addColorStop(0, "rgba(255, 253, 249, 0.94)");
  tileGrad.addColorStop(1, "rgba(244, 236, 224, 0.86)");

  drawRoundedRect(ctx, -half, -half, size, size, r);
  ctx.fillStyle = tileGrad;
  ctx.fill();

  // Clear shadow for crisp inner border & glyph
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  ctx.lineWidth = Math.max(0.8, size * 0.028);
  ctx.strokeStyle = "rgba(212, 197, 180, 0.85)";
  ctx.stroke();

  // Subtle top specular highlight for 3D glass feel
  ctx.beginPath();
  ctx.moveTo(-half + r, -half + 1);
  ctx.lineTo(half - r, -half + 1);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
  ctx.lineWidth = Math.max(0.7, size * 0.025);
  ctx.stroke();

  const u = size * 0.28; // inner icon half-extent

  if (kind === "gmail") {
    // Envelope body + M fold
    drawRoundedRect(ctx, -u, -u * 0.72, u * 2, u * 1.44, u * 0.18);
    ctx.fillStyle = "#FCF9F4";
    ctx.fill();
    ctx.lineWidth = Math.max(1, size * 0.032);
    ctx.strokeStyle = "#B91C1C";
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-u * 0.92, -u * 0.62);
    ctx.lineTo(0, u * 0.16);
    ctx.lineTo(u * 0.92, -u * 0.62);
    ctx.strokeStyle = "#DC2626";
    ctx.lineWidth = Math.max(1.2, size * 0.048);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke();
  } else if (kind === "docs") {
    // Document sheet with folded corner + lines
    drawRoundedRect(ctx, -u * 0.78, -u * 0.96, u * 1.56, u * 1.92, u * 0.18);
    ctx.fillStyle = "#2563EB";
    ctx.fill();

    ctx.strokeStyle = "#FCF9F4";
    ctx.lineWidth = Math.max(1, size * 0.042);
    ctx.lineCap = "round";
    for (let row = -1; row <= 1; row++) {
      const ly = row * u * 0.42;
      const lw = row === 1 ? u * 0.35 : u * 0.48;
      ctx.beginPath();
      ctx.moveTo(-u * 0.48, ly);
      ctx.lineTo(lw, ly);
      ctx.stroke();
    }
  } else if (kind === "python") {
    // Interlocking Python-inspired dual blocks + label
    drawRoundedRect(ctx, -u * 0.78, -u * 0.78, u * 1.1, u * 0.95, u * 0.28);
    ctx.fillStyle = "#2B5B84";
    ctx.fill();
    drawRoundedRect(ctx, -u * 0.32, -u * 0.17, u * 1.1, u * 0.95, u * 0.28);
    ctx.fillStyle = "#EAB308";
    ctx.fill();

    ctx.fillStyle = "#FCF9F4";
    ctx.beginPath();
    ctx.arc(-u * 0.44, -u * 0.44, Math.max(1, size * 0.032), 0, Math.PI * 2);
    ctx.arc(u * 0.44, u * 0.44, Math.max(1, size * 0.032), 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === "sql") {
    // Database cylinder + SQL badge
    ctx.fillStyle = "#590907";
    ctx.strokeStyle = "#590907";
    ctx.lineWidth = Math.max(1, size * 0.035);

    ctx.beginPath();
    ctx.ellipse(0, -u * 0.56, u * 0.72, u * 0.26, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#8B1E1B";
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-u * 0.72, -u * 0.56);
    ctx.lineTo(-u * 0.72, u * 0.48);
    ctx.ellipse(0, u * 0.48, u * 0.72, u * 0.26, 0, Math.PI, 0, true);
    ctx.lineTo(u * 0.72, -u * 0.56);
    ctx.fillStyle = "#590907";
    ctx.fill();

    ctx.fillStyle = "#FCF9F4";
    ctx.font = `700 ${Math.max(7, Math.round(size * 0.21))}px Inter, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("SQL", 0, u * 0.16);
  } else if (kind === "teams") {
    // Microsoft Teams purple-indigo T tile
    drawRoundedRect(ctx, -u * 0.84, -u * 0.84, u * 1.68, u * 1.68, u * 0.24);
    ctx.fillStyle = "#4F46E5";
    ctx.fill();

    ctx.fillStyle = "#FCF9F4";
    ctx.font = `700 ${Math.max(9, Math.round(size * 0.34))}px Inter, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("T", 0, size * 0.02);
  } else if (kind === "meet") {
    // Google Meet emerald camera silhouette
    drawRoundedRect(ctx, -u * 0.92, -u * 0.58, u * 1.28, u * 1.16, u * 0.22);
    ctx.fillStyle = "#0F766E";
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(u * 0.42, -u * 0.22);
    ctx.lineTo(u * 0.95, -u * 0.54);
    ctx.lineTo(u * 0.95, u * 0.54);
    ctx.lineTo(u * 0.42, u * 0.22);
    ctx.closePath();
    ctx.fillStyle = "#14B8A6";
    ctx.fill();
  }

  ctx.restore();
}

export function AmbientParticles({ density = 22 }: { density?: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    const maxDepth = 920;
    const focalLength = 540;
    const iconCount = width < 640 ? Math.max(10, Math.floor(density * 0.55)) : density;
    const particleCount = width < 640 ? 22 : 38;

    const icons: FloatingIcon3D[] = Array.from({ length: iconCount }, (_, i) => ({
      kind: ICON_KINDS[i % ICON_KINDS.length],
      x: (Math.random() - 0.5) * width * 1.45,
      y: (Math.random() - 0.5) * height * 1.45,
      z: (i / iconCount) * maxDepth + 60,
      vx: (Math.random() - 0.5) * 0.28,
      vy: (Math.random() - 0.5) * 0.28,
      vz: -(0.35 + Math.random() * 0.45),
      phase: Math.random() * Math.PI * 2,
      tiltPhase: Math.random() * Math.PI * 2,
      baseScale: 34 + (i % 3) * 6,
    }));

    const lightParticles: LightParticle3D[] = Array.from({ length: particleCount }, (_, i) => ({
      x: (Math.random() - 0.5) * width * 1.5,
      y: (Math.random() - 0.5) * height * 1.5,
      z: Math.random() * maxDepth + 40,
      vx: (Math.random() - 0.5) * 0.36,
      vy: (Math.random() - 0.5) * 0.36,
      vz: -(0.45 + Math.random() * 0.55),
      radius: 1.5 + (i % 3) * 0.75,
      phase: Math.random() * Math.PI * 2,
      color: LIGHT_PARTICLE_COLORS[i % LIGHT_PARTICLE_COLORS.length],
    }));

    let targetTiltX = 0;
    let targetTiltY = 0;
    let tiltX = 0;
    let tiltY = 0;

    const onMouseMove = (e: MouseEvent) => {
      const nx = (e.clientX / Math.max(1, width) - 0.5) * 2;
      const ny = (e.clientY / Math.max(1, height) - 0.5) * 2;
      targetTiltY = nx * 0.16;
      targetTiltX = -ny * 0.11;
    };

    if (!reducedMotion) {
      window.addEventListener("mousemove", onMouseMove, { passive: true });
    }

    let time = 0;

    const drawFrame = () => {
      ctx.clearRect(0, 0, width, height);

      if (!reducedMotion) {
        time += 0.009;
        tiltX += (targetTiltX - tiltX) * 0.045;
        tiltY += (targetTiltY - tiltY) * 0.045;
      }

      const cx = width * 0.5;
      const cy = height * 0.5;

      const rotY = Math.sin(time * 0.35) * 0.13 + tiltY;
      const rotX = Math.cos(time * 0.28) * 0.08 + tiltX;
      const cosY = Math.cos(rotY);
      const sinY = Math.sin(rotY);
      const cosX = Math.cos(rotX);
      const sinX = Math.sin(rotX);

      type RenderItem =
        | {
            type: "particle";
            sx: number;
            sy: number;
            depthNorm: number;
            r: number;
            color: [number, number, number];
            alpha: number;
          }
        | {
            type: "icon";
            kind: IconKind;
            sx: number;
            sy: number;
            depthNorm: number;
            size: number;
            rotation: number;
            alpha: number;
          };

      const renderList: RenderItem[] = [];

      for (let i = 0; i < lightParticles.length; i++) {
        const p = lightParticles[i];
        if (!reducedMotion) {
          p.x += p.vx + Math.sin(time + p.phase) * 0.14;
          p.y += p.vy + Math.cos(time * 0.9 + p.phase) * 0.14;
          p.z += p.vz;

          if (p.z < 40) {
            p.z = maxDepth;
            p.x = (Math.random() - 0.5) * width * 1.5;
            p.y = (Math.random() - 0.5) * height * 1.5;
          }
        }

        const zc = p.z - maxDepth * 0.5;
        const rx = p.x * cosY - zc * sinY;
        const rz1 = p.x * sinY + zc * cosY;
        const ry = p.y * cosX - rz1 * sinX;
        const rz = p.y * sinX + rz1 * cosX + maxDepth * 0.5;
        if (rz <= 20) continue;

        const scale = focalLength / (focalLength + rz);
        const sx = cx + rx * scale;
        const sy = cy + ry * scale;
        if (sx < -40 || sx > width + 40 || sy < -40 || sy > height + 40) continue;

        const depthNorm = Math.max(0, Math.min(1, 1 - rz / maxDepth));
        renderList.push({
          type: "particle",
          sx,
          sy,
          depthNorm,
          r: Math.max(0.8, p.radius * scale * 1.9),
          color: p.color,
          alpha: 0.22 + depthNorm * 0.45,
        });
      }

      for (let i = 0; i < icons.length; i++) {
        const ic = icons[i];
        if (!reducedMotion) {
          ic.x += ic.vx + Math.sin(time * 0.8 + ic.phase) * 0.18;
          ic.y += ic.vy + Math.cos(time * 0.7 + ic.phase) * 0.18;
          ic.z += ic.vz;

          if (ic.z < 50) {
            ic.z = maxDepth;
            ic.x = (Math.random() - 0.5) * width * 1.45;
            ic.y = (Math.random() - 0.5) * height * 1.45;
          }
        }

        const zc = ic.z - maxDepth * 0.5;
        const rx = ic.x * cosY - zc * sinY;
        const rz1 = ic.x * sinY + zc * cosY;
        const ry = ic.y * cosX - rz1 * sinX;
        const rz = ic.y * sinX + rz1 * cosX + maxDepth * 0.5;
        if (rz <= 30) continue;

        const scale = focalLength / (focalLength + rz);
        const sx = cx + rx * scale;
        const sy = cy + ry * scale;
        if (sx < -80 || sx > width + 80 || sy < -80 || sy > height + 80) continue;

        const depthNorm = Math.max(0, Math.min(1, 1 - rz / maxDepth));
        const size = Math.max(18, ic.baseScale * scale * 1.38);
        const rotation = Math.sin(time * 0.7 + ic.tiltPhase) * 0.16;
        const alpha = 0.22 + depthNorm * 0.54;

        renderList.push({
          type: "icon",
          kind: ic.kind,
          sx,
          sy,
          depthNorm,
          size,
          rotation,
          alpha,
        });
      }

      // Far-to-near painter's algorithm for true 3D depth
      renderList.sort((a, b) => a.depthNorm - b.depthNorm);

      // Balanced signal-transfer links (up to 2 nearest neighbors per icon, capped at 12)
      const iconItems = renderList.filter(
        (item): item is Extract<RenderItem, { type: "icon" }> => item.type === "icon"
      );
      const maxLinkDist = width < 640 ? 210 : 285;
      const connectedPairs = new Set<string>();
      const maxTotalLinks = 12;
      let linkCount = 0;

      for (let i = 0; i < iconItems.length && linkCount < maxTotalLinks; i++) {
        const a = iconItems[i];
        const neighbors: { idx: number; dist: number }[] = [];

        for (let j = 0; j < iconItems.length; j++) {
          if (i === j) continue;
          const b = iconItems[j];
          const d = Math.hypot(b.sx - a.sx, b.sy - a.sy);
          if (d < maxLinkDist) {
            neighbors.push({ idx: j, dist: d });
          }
        }

        neighbors.sort((u, v) => u.dist - v.dist);
        for (let n = 0; n < Math.min(2, neighbors.length) && linkCount < maxTotalLinks; n++) {
          const { idx: targetIdx, dist: nearestDist } = neighbors[n];
          const pairKey = i < targetIdx ? `${i}-${targetIdx}` : `${targetIdx}-${i}`;
          if (connectedPairs.has(pairKey)) continue;
          connectedPairs.add(pairKey);
          linkCount++;

          const b = iconItems[targetIdx];
          const dx = b.sx - a.sx;
          const dy = b.sy - a.sy;
          const distFactor = 1 - nearestDist / maxLinkDist;
          const depthFactor = (a.depthNorm + b.depthNorm) * 0.5;
          const lineAlpha = distFactor * (0.11 + depthFactor * 0.17);

          // Minimal faint signal track
          ctx.save();
          ctx.setLineDash([4, 6]);
          ctx.beginPath();
          ctx.moveTo(a.sx, a.sy);
          ctx.lineTo(b.sx, b.sy);
          ctx.strokeStyle = `rgba(89, 9, 7, ${lineAlpha.toFixed(3)})`;
          ctx.lineWidth = 0.75 + depthFactor * 0.45;
          ctx.stroke();
          ctx.restore();

          // Traveling signal packet (tapered streak + glowing head)
          if (!reducedMotion) {
            const t = (time * 0.65 + i * 0.37 + n * 0.23) % 1;
            const tailT = Math.max(0, t - 0.14);
            const hx = a.sx + dx * t;
            const hy = a.sy + dy * t;
            const tx = a.sx + dx * tailT;
            const ty = a.sy + dy * tailT;

            const streakGrad = ctx.createLinearGradient(tx, ty, hx, hy);
            streakGrad.addColorStop(0, "rgba(184, 126, 54, 0)");
            streakGrad.addColorStop(0.6, `rgba(184, 126, 54, ${(0.35 + depthFactor * 0.35).toFixed(3)})`);
            streakGrad.addColorStop(1, `rgba(89, 9, 7, ${(0.55 + depthFactor * 0.35).toFixed(3)})`);

            ctx.beginPath();
            ctx.moveTo(tx, ty);
            ctx.lineTo(hx, hy);
            ctx.strokeStyle = streakGrad;
            ctx.lineWidth = 1.6 + depthFactor * 1.1;
            ctx.lineCap = "round";
            ctx.stroke();

            const pulseR = 2.4 + depthFactor * 1.8;
            const pulseGlow = ctx.createRadialGradient(hx, hy, 0, hx, hy, pulseR * 3);
            pulseGlow.addColorStop(0, "rgba(255, 250, 240, 0.92)");
            pulseGlow.addColorStop(0.45, `rgba(184, 126, 54, ${(0.45 + depthFactor * 0.35).toFixed(3)})`);
            pulseGlow.addColorStop(1, "rgba(184, 126, 54, 0)");

            ctx.beginPath();
            ctx.arc(hx, hy, pulseR * 3, 0, Math.PI * 2);
            ctx.fillStyle = pulseGlow;
            ctx.fill();
          }
        }
      }

      for (let i = 0; i < renderList.length; i++) {
        const item = renderList[i];
        if (item.type === "particle") {
          const [r, g, b] = item.color;
          if (item.depthNorm > 0.45) {
            const halo = ctx.createRadialGradient(
              item.sx,
              item.sy,
              0,
              item.sx,
              item.sy,
              item.r * 3.8
            );
            halo.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${(item.alpha * 0.5).toFixed(3)})`);
            halo.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
            ctx.beginPath();
            ctx.arc(item.sx, item.sy, item.r * 3.8, 0, Math.PI * 2);
            ctx.fillStyle = halo;
            ctx.fill();
          }
          ctx.beginPath();
          ctx.arc(item.sx, item.sy, item.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${item.alpha.toFixed(3)})`;
          ctx.fill();
        } else {
          drawFloatingBadge(
            ctx,
            item.kind,
            item.sx,
            item.sy,
            item.size,
            item.rotation,
            item.alpha,
            item.depthNorm
          );
        }
      }
    };

    drawFrame();
    if (reducedMotion) {
      window.addEventListener("resize", resize);
      return () => window.removeEventListener("resize", resize);
    }

    let rafId = 0;
    const tick = () => {
      if (!document.hidden) {
        drawFrame();
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);

    window.addEventListener("resize", resize);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("mousemove", onMouseMove);
    };
  }, [density]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0"
    />
  );
}
