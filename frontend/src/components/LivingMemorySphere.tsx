import { useEffect, useId, useRef, useState } from "react";

export type SphereState = "idle" | "thinking" | "generating" | "completed" | "error";

export interface LivingMemorySphereProps {
  /** Maps directly to real chatbot request/response states */
  state?: SphereState;
  /** Diameter in pixels (default 56px for compact inline chat placement) */
  size?: number;
  /** Show subtle editorial status caption beside or below the sphere */
  showLabel?: boolean;
  /** Optional custom status text override */
  labelOverride?: string;
  /** Layout orientation when label is shown */
  orientation?: "horizontal" | "vertical";
  className?: string;
}

const STATE_LABELS: Record<SphereState, string> = {
  idle: "Ready",
  thinking: "Thinking",
  generating: "Composing response",
  completed: "Memory recalled",
  error: "Recall interrupted",
};

/**
 * ECHO — Living Memory Sphere
 * Minimalist Jarvis-inspired translucent intelligence core built with layered SVG + GPU-composited CSS.
 * Respects prefers-reduced-motion, pauses animations when off-screen, and adds zero heavy 3D bundles.
 */
export function LivingMemorySphere({
  state = "idle",
  size = 56,
  showLabel = true,
  labelOverride,
  orientation = "horizontal",
  className = "",
}: LivingMemorySphereProps) {
  const uid = useId().replace(/:/g, "");
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [isVisible, setIsVisible] = useState(true);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          setIsVisible(entry.isIntersecting);
        }
      },
      { threshold: 0.05 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const labelText = labelOverride ?? STATE_LABELS[state];
  const isActive = state === "thinking" || state === "generating";
  const isError = state === "error";

  const coreGradId = `echo-core-${uid}`;
  const innerSheenId = `echo-sheen-${uid}`;
  const rimGradId = `echo-rim-${uid}`;
  const orbitGradId = `echo-orbit-${uid}`;
  const ambientGlowId = `echo-glow-${uid}`;

  return (
    <div
      ref={containerRef}
      data-state={state}
      data-paused={!isVisible ? "true" : "false"}
      role="status"
      aria-live="polite"
      aria-label={`Echo AI status: ${labelText}`}
      className={`echo-sphere-wrapper inline-flex ${
        orientation === "vertical" ? "flex-col items-center gap-2" : "items-center gap-3"
      } select-none ${className}`}
    >
      {/* Visual Sphere Container */}
      <div
        className="echo-sphere-stage relative flex items-center justify-center shrink-0"
        style={{ width: size, height: size }}
      >
        {/* Restrained Outer Atmospheric Glow */}
        <div
          aria-hidden="true"
          className="echo-sphere-atmosphere absolute inset-0 rounded-full pointer-events-none"
        />

        {/* Layered Translucent SVG Architecture */}
        <svg
          viewBox="0 0 120 120"
          width={size}
          height={size}
          className="echo-sphere-svg relative z-10 overflow-visible"
          aria-hidden="true"
        >
          <defs>
            {/* Ambient radial halo */}
            <radialGradient id={ambientGlowId} cx="50%" cy="50%" r="50%">
              {isError ? (
                <>
                  <stop offset="0%" stopColor="#590907" stopOpacity="0.34" />
                  <stop offset="65%" stopColor="#E8D2B5" stopOpacity="0.18" />
                  <stop offset="100%" stopColor="#F7F3EC" stopOpacity="0" />
                </>
              ) : (
                <>
                  <stop offset="0%" stopColor="#E8D2B5" stopOpacity="0.68" />
                  <stop offset="52%" stopColor="#590907" stopOpacity="0.16" />
                  <stop offset="100%" stopColor="#F7F3EC" stopOpacity="0" />
                </>
              )}
            </radialGradient>

            {/* Translucent Central Core Gradient */}
            <radialGradient id={coreGradId} cx="42%" cy="38%" r="58%">
              {isError ? (
                <>
                  <stop offset="0%" stopColor="#F7F3EC" stopOpacity="0.95" />
                  <stop offset="42%" stopColor="#E8D2B5" stopOpacity="0.72" />
                  <stop offset="80%" stopColor="#590907" stopOpacity="0.58" />
                  <stop offset="100%" stopColor="#590907" stopOpacity="0.72" />
                </>
              ) : (
                <>
                  <stop offset="0%" stopColor="#F7F3EC" stopOpacity="0.98" />
                  <stop offset="38%" stopColor="#E8D2B5" stopOpacity="0.88" />
                  <stop offset="74%" stopColor="#A5A79B" stopOpacity="0.62" />
                  <stop offset="100%" stopColor="#590907" stopOpacity="0.48" />
                </>
              )}
            </radialGradient>

            {/* Fine Internal Light Gradient for 3D Depth */}
            <linearGradient id={innerSheenId} x1="18%" y1="15%" x2="84%" y2="85%">
              <stop offset="0%" stopColor="#F7F3EC" stopOpacity="0.85" />
              <stop offset="45%" stopColor="#E8D2B5" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#590907" stopOpacity={isError ? "0.48" : "0.28"} />
            </linearGradient>

            {/* High-Contrast Rim Stroke Gradient */}
            <linearGradient id={rimGradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#590907" stopOpacity={isError ? "0.85" : "0.62"} />
              <stop offset="50%" stopColor="#292522" stopOpacity="0.58" />
              <stop offset="100%" stopColor="#590907" stopOpacity={isError ? "0.9" : "0.75"} />
            </linearGradient>

            {/* High-Contrast Curved Orbital Gradient */}
            <linearGradient id={orbitGradId} x1="0%" y1="50%" x2="100%" y2="50%">
              <stop offset="0%" stopColor="#827A70" stopOpacity="0.38" />
              <stop offset="50%" stopColor="#590907" stopOpacity={isError ? "0.85" : "0.72"} />
              <stop offset="100%" stopColor="#292522" stopOpacity="0.65" />
            </linearGradient>
          </defs>

          {/* Layer 5: Restrained Outer Atmospheric Diffusion */}
          <circle cx="60" cy="60" r="56" fill={`url(#${ambientGlowId})`} />

          {/* Layer 2a: Outer Concentric Spherical Wireframe */}
          <g className="echo-orbit-outer" style={{ transformOrigin: "60px 60px" }}>
            <circle
              cx="60"
              cy="60"
              r="47"
              fill="none"
              stroke={`url(#${rimGradId})`}
              strokeWidth="1.2"
              strokeDasharray="18 6 4 6"
              opacity="0.92"
            />
            {/* Subtle Tilted Orbital Meridian 1 */}
            <ellipse
              cx="60"
              cy="60"
              rx="46"
              ry="17"
              transform="rotate(-24 60 60)"
              fill="none"
              stroke={`url(#${orbitGradId})`}
              strokeWidth="1.25"
              opacity="0.9"
            />
          </g>

          {/* Layer 2b & 3: Counter-Rotating Inner Wireframe & Curved Orbital */}
          <g className="echo-orbit-inner" style={{ transformOrigin: "60px 60px" }}>
            <circle
              cx="60"
              cy="60"
              r="38"
              fill="none"
              stroke="#827A70"
              strokeWidth="1.05"
              strokeDasharray="2 5"
              opacity="0.88"
            />
            {/* Subtle Tilted Orbital Meridian 2 */}
            <ellipse
              cx="60"
              cy="60"
              rx="39"
              ry="13.5"
              transform="rotate(32 60 60)"
              fill="none"
              stroke={isError ? "#590907" : "#292522"}
              strokeWidth="1.15"
              strokeDasharray="48 16"
              opacity={isError ? "0.8" : "0.72"}
            />
          </g>

          {/* Layer 1 & 6: Translucent Central Core with Internal Light Depth */}
          <g className="echo-core-body" style={{ transformOrigin: "60px 60px" }}>
            <circle
              cx="60"
              cy="60"
              r="29"
              fill={`url(#${coreGradId})`}
              stroke={`url(#${rimGradId})`}
              strokeWidth="1.35"
            />
            {/* Internal Light Diffusion Arc */}
            <circle
              cx="60"
              cy="60"
              r="28.5"
              fill={`url(#${innerSheenId})`}
            />
            {/* Inner Concentric Containment Ring */}
            <circle
              cx="60"
              cy="60"
              r="20.5"
              fill="none"
              stroke="#590907"
              strokeWidth="0.9"
              opacity="0.48"
            />
            {/* Luminous Nucleus */}
            <circle
              cx="60"
              cy="60"
              r="9.5"
              fill="#590907"
              opacity={isError ? "0.58" : "0.42"}
              className="echo-core-nucleus"
              style={{ transformOrigin: "60px 60px" }}
            />
            <circle
              cx="57.5"
              cy="57.5"
              r="3.6"
              fill="#F7F3EC"
              opacity="0.95"
            />
          </g>

          {/* Layer 4: Minimal Softly Glowing Particles (5 restrained nodes) */}
          <g className="echo-particles-group" style={{ transformOrigin: "60px 60px" }}>
            <circle
              cx="45"
              cy="47"
              r="1.75"
              fill="#590907"
              opacity="0.88"
              className="echo-particle echo-particle-1"
            />
            <circle
              cx="75"
              cy="51"
              r="1.6"
              fill="#292522"
              opacity="0.85"
              className="echo-particle echo-particle-2"
            />
            <circle
              cx="67"
              cy="73"
              r="1.65"
              fill="#590907"
              opacity="0.8"
              className="echo-particle echo-particle-3"
            />
            <circle
              cx="48"
              cy="69"
              r="1.4"
              fill="#827A70"
              opacity="0.9"
              className="echo-particle echo-particle-4"
            />
            <circle
              cx="62"
              cy="41"
              r="1.5"
              fill="#590907"
              opacity="0.85"
              className="echo-particle echo-particle-5"
            />
          </g>
        </svg>
      </div>

      {/* Editorial State Label */}
      {showLabel && (
        <div
          className={`flex flex-col ${
            orientation === "vertical" ? "items-center text-center" : "items-start"
          }`}
        >
          <div className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 rounded-full transition-colors duration-300 ${
                isError
                  ? "bg-[#590907]"
                  : isActive
                  ? "bg-[#590907] echo-status-dot"
                  : "bg-[#A5A79B]"
              }`}
            />
            <span
              className={`text-xs font-medium tracking-tight transition-colors duration-300 ${
                isError
                  ? "text-[#590907]"
                  : isActive
                  ? "text-[#292522]"
                  : "text-[#827A70]"
              }`}
            >
              {labelText}
            </span>
          </div>
          {isActive && (
            <span className="text-[11px] text-[#827A70] leading-tight mt-0.5">
              {state === "generating"
                ? "Synthesizing verified citations…"
                : "Searching organizational memory…"}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
