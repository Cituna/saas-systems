import React from "react";
import {AbsoluteFill, Easing, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import safeZones from "./safe-zones.json";

// Motion primitives for a 1080x1920, 30 fps vertical video.
// Frame counts are our house defaults, tuned by eye on our own renders, not platform rules.

const EASE_OUT_EXPO = Easing.bezier(0.16, 1, 0.3, 1);
const EASE_OUT_QUAD = Easing.bezier(0, 0.55, 0.45, 1);
const EASE_OUT_CUBIC = Easing.bezier(0.33, 1, 0.68, 1);
const SNAPPY = Easing.bezier(0.22, 1, 0.36, 1);
const EASE_IN_OUT_SINE = Easing.bezier(0.37, 0, 0.63, 1);
export const clamp = {extrapolateLeft: "clamp", extrapolateRight: "clamp"} as const;

// One mask for everything that places text, so captions and labels never sit under platform buttons.
export const SAFE = safeZones;

// One accent per video reads as designed; several read as a template.
export const ACCENT = {yellow: "#F7C204", green: "#02FB23", red: "#FF3B30", ice: "#7FD8FF"};

/* ------------------------------------------------------------ camera moves */

// A hard scale change on the cut, no animation. Never put two shots in a row on the same rung.
// The origin sits at 38% height, the eye line of a vertical frame, not its centre.
export const Punch: React.FC<{children: React.ReactNode; rung?: 0 | 1 | 2 | 3; origin?: string}> = ({
  children,
  rung = 0,
  origin = "50% 38%",
}) => {
  const scales = [1.0, 1.08, 1.16, 1.24];
  return <AbsoluteFill style={{scale: String(scales[rung]), transformOrigin: origin}}>{children}</AbsoluteFill>;
};

// A 5-frame snap for one word that matters.
export const SnapPunch: React.FC<{children: React.ReactNode; at?: number; to?: number; origin?: string}> = ({
  children,
  at = 0,
  to = 1.14,
  origin = "50% 38%",
}) => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill
      style={{transformOrigin: origin, scale: String(interpolate(frame, [at, at + 5], [1, to], {...clamp, easing: EASE_OUT_EXPO}))}}
    >
      {children}
    </AbsoluteFill>
  );
};

// A slow push across the shot. Linear reads mechanical, so it eases in and out.
export const PushIn: React.FC<{children: React.ReactNode; to?: number; durationInFrames: number; origin?: string}> = ({
  children,
  to = 1.06,
  durationInFrames,
  origin = "50% 38%",
}) => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill
      style={{
        transformOrigin: origin,
        scale: String(interpolate(frame, [0, durationInFrames], [1, to], {...clamp, easing: EASE_IN_OUT_SINE})),
      }}
    >
      {children}
    </AbsoluteFill>
  );
};

// A 12-frame pull-out reveal.
export const PullOut: React.FC<{children: React.ReactNode; from?: number}> = ({children, from = 1.35}) => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill
      style={{transformOrigin: "50% 38%", scale: String(interpolate(frame, [0, 12], [from, 1], {...clamp, easing: SNAPPY}))}}
    >
      {children}
    </AbsoluteFill>
  );
};

// Impact shake: about 18 px at 14 Hz with an exponential decay.
// Each axis has its own phase, or the frame wobbles diagonally.
export const Shake: React.FC<{children: React.ReactNode; at?: number; durationInFrames?: number; amplitude?: number}> = ({
  children,
  at = 0,
  durationInFrames = 8,
  amplitude = 18,
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = (frame - at) / fps;
  const decay = frame < at ? 0 : Math.exp((-4.5 * (frame - at)) / durationInFrames);
  const A = amplitude * decay;
  const x = Math.sin(t * 2 * Math.PI * 14) * A;
  const y = Math.cos(t * 2 * Math.PI * 14 + 0.9) * A * 0.75;
  const rot = Math.sin(t * 2 * Math.PI * 14 + 2.4) * 1.2 * decay;
  return (
    <AbsoluteFill style={{translate: `${x}px ${y}px`, rotate: `${rot}deg`, scale: String(1 + 0.03 * decay)}}>{children}</AbsoluteFill>
  );
};

/* ------------------------------------------------------------ transitions */

// CSS blur() is the same in every direction, so a motion blur is stacked offset copies instead.
const DirectionalBlur: React.FC<{children: React.ReactNode; px: number; samples?: number}> = ({children, px, samples = 8}) => {
  if (px < 0.5) return <AbsoluteFill>{children}</AbsoluteFill>;
  return (
    <AbsoluteFill>
      {Array.from({length: samples}, (_, i) => (
        <AbsoluteFill key={i} style={{translate: `${(i / (samples - 1) - 0.5) * px}px 0px`, opacity: 1 / samples}}>
          {children}
        </AbsoluteFill>
      ))}
    </AbsoluteFill>
  );
};

// The incoming half of a whip pan: 4 frames, the blur peaks on the cut.
export const WhipIn: React.FC<{children: React.ReactNode; direction?: "left" | "right"}> = ({children, direction = "left"}) => {
  const frame = useCurrentFrame();
  const dir = direction === "left" ? 1 : -1;
  const p = interpolate(frame, [0, 4], [1, 0], {...clamp, easing: EASE_OUT_QUAD});
  return (
    <AbsoluteFill style={{translate: `${dir * p * 115}% 0px`, scale: String(1 + p * 0.06)}}>
      <DirectionalBlur px={p * 110}>{children}</DirectionalBlur>
    </AbsoluteFill>
  );
};

// A 4-frame flash on the head of the incoming shot: into a shot it reads as impact, out of one as a mistake.
export const Flash: React.FC<{at?: number; color?: string}> = ({at = 0, color = "#ffffff"}) => {
  const frame = useCurrentFrame();
  const o = interpolate(frame, [at, at + 1, at + 2, at + 3], [0.85, 0.5, 0.2, 0], {...clamp, easing: EASE_OUT_CUBIC});
  return o > 0.005 ? <AbsoluteFill style={{backgroundColor: color, opacity: o, pointerEvents: "none"}} /> : null;
};

/* ------------------------------------------------------------ looks */

// Fine moving grain and a soft vignette, so flat graphics do not look like a slide.
export const Grain: React.FC<{opacity?: number; vignette?: number}> = ({opacity = 0.06, vignette = 0.28}) => {
  const frame = useCurrentFrame();
  const step = Math.floor(frame / 2);
  return (
    <>
      <AbsoluteFill
        style={{
          opacity,
          mixBlendMode: "overlay",
          pointerEvents: "none",
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23n)'/%3E%3C/svg%3E\")",
          backgroundPosition: `${(step * 41) % 160}px ${(step * 67) % 160}px`,
        }}
      />
      <AbsoluteFill
        style={{background: `radial-gradient(ellipse at 50% 42%, transparent 55%, rgba(0,0,0,${vignette}) 100%)`, pointerEvents: "none"}}
      />
    </>
  );
};

/* ------------------------------------------------------------ text */

export type TimedWord = {text: string; start: number; end: number};

const captionBase = (fontFamily: string, fontSize: number): React.CSSProperties => ({
  position: "absolute",
  left: SAFE.left,
  right: SAFE.right,
  top: SAFE.captionTop,
  display: "flex",
  flexWrap: "wrap",
  // wide enough that the spoken word can pop to 1.1x without touching its neighbours
  gap: `0 ${Math.round(fontSize * 0.36)}px`,
  justifyContent: "center",
  textAlign: "center",
  fontFamily,
  fontWeight: 900,
  fontSize,
  lineHeight: 1.08,
  letterSpacing: "-0.01em",
  textTransform: "uppercase",
  color: "#fff",
  WebkitTextStroke: "10px #000",
  paintOrder: "stroke fill",
  textShadow: "0 6px 16px rgba(0,0,0,0.55)",
});

// Word-timed captions, because most people watch muted. A few words at a time; the spoken word lights up.
export const KaraokeCaption: React.FC<{words: TimedWord[]; fontFamily: string; accent?: string; fontSize?: number}> = ({
  words,
  fontFamily,
  accent = ACCENT.yellow,
  fontSize = 84,
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  return (
    <div style={captionBase(fontFamily, fontSize)}>
      {words.map((w, i) => {
        const active = t >= w.start && t < w.end;
        const sp = active ? spring({frame: frame - Math.round(w.start * fps), fps, config: {damping: 14, stiffness: 300, mass: 0.5}}) : 0;
        return (
          <span key={i} style={{display: "inline-block", color: active ? accent : "#fff", scale: String(1 + 0.1 * Math.sin(sp * Math.PI))}}>
            {w.text}
          </span>
        );
      })}
    </div>
  );
};

// The quieter register: no stroke, a feathered scrim carries legibility, and words fill in one way as they are said.
export const PREMIUM = {ground: "#0E0E10", ink: "#F2EFE9", inkDim: "rgba(242,239,233,0.5)"} as const;

export const PremiumCaption: React.FC<{words: TimedWord[]; fontFamily: string; fontSize?: number; underline?: string}> = ({
  words,
  fontFamily,
  fontSize = 64,
  underline,
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const feather = 90;
  return (
    <>
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: SAFE.captionTop - 40 - feather,
          height: 240 + feather * 2,
          background: `linear-gradient(180deg, rgba(14,14,16,0) 0%, rgba(14,14,16,0.5) 30%, rgba(14,14,16,0.5) 70%, rgba(14,14,16,0) 100%)`,
          pointerEvents: "none",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: SAFE.left,
          right: SAFE.right,
          top: SAFE.captionTop,
          display: "flex",
          flexWrap: "wrap",
          gap: "10px 16px",
          justifyContent: "center",
          textAlign: "center",
          fontFamily,
          fontWeight: 600,
          fontSize,
          lineHeight: 1.18,
          letterSpacing: "-0.015em",
          color: PREMIUM.ink,
        }}
      >
        {words.map((w, i) => {
          const spoken = t >= w.start;
          const active = spoken && t < w.end;
          const local = frame - Math.round(w.start * fps);
          return (
            <span key={i} style={{position: "relative", display: "inline-block"}}>
              <span
                style={{
                  display: "inline-block",
                  fontWeight: spoken ? 700 : 600,
                  color: spoken ? PREMIUM.ink : PREMIUM.inkDim,
                  scale: spoken ? String(interpolate(local, [0, 4], [1, 1.05], clamp)) : "1",
                  transformOrigin: "50% 100%",
                }}
              >
                {w.text}
              </span>
              {underline && active ? (
                <span
                  style={{
                    position: "absolute",
                    left: 0,
                    right: 0,
                    bottom: -10,
                    height: 4,
                    background: underline,
                    clipPath: `inset(0 ${100 - interpolate(local, [0, 6], [0, 100], clamp)}% 0 0)`,
                  }}
                />
              ) : null}
            </span>
          );
        })}
      </div>
    </>
  );
};

// The default entrance for a label or callout: a spring pop that settles in about half a second.
export const PopText: React.FC<{text: string; fontFamily: string; fontSize?: number; delay?: number; style?: React.CSSProperties}> = ({
  text,
  fontFamily,
  fontSize = 52,
  delay = 0,
  style,
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const s = delay < 0 ? 1 : spring({frame: frame - delay, fps, config: {damping: 12, stiffness: 200, mass: 0.6}});
  return (
    <div
      style={{
        fontFamily,
        fontWeight: 800,
        fontSize,
        lineHeight: 1.1,
        letterSpacing: "-0.02em",
        color: "#fff",
        scale: String(interpolate(s, [0, 1], [0.7, 1])),
        opacity: delay < 0 ? 1 : interpolate(frame - delay, [0, 3], [0, 1], clamp),
        ...style,
      }}
    >
      {text}
    </div>
  );
};

// A number that counts to its value, then pops once on the settle frame.
export const CountUp: React.FC<{
  from?: number;
  to: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  fontFamily: string;
  fontSize?: number;
  color?: string;
  at?: number;
  durationInFrames?: number;
}> = ({from = 0, to, prefix = "", suffix = "", decimals = 0, fontFamily, fontSize = 300, color = ACCENT.yellow, at = 0, durationInFrames = 24}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const v = interpolate(frame, [at, at + durationInFrames], [from, to], {...clamp, easing: EASE_OUT_EXPO});
  const settle = spring({frame: frame - at - durationInFrames, fps, config: {damping: 14, stiffness: 320}});
  const pop = frame >= at + durationInFrames ? 1 + 0.08 * Math.sin(settle * Math.PI) : 1;
  return (
    <div
      style={{
        fontFamily,
        fontWeight: 900,
        fontSize,
        lineHeight: 1,
        color,
        fontVariantNumeric: "tabular-nums",
        letterSpacing: "-0.04em",
        textShadow: "0 14px 40px rgba(0,0,0,0.45)",
        scale: String(pop),
      }}
    >
      {prefix}
      {v.toLocaleString("en-US", {minimumFractionDigits: decimals, maximumFractionDigits: decimals})}
      {suffix}
    </div>
  );
};

// A bar that fills across the whole video: a quiet promise that it ends soon.
export const ProgressBar: React.FC<{color?: string}> = ({color = ACCENT.yellow}) => {
  const frame = useCurrentFrame();
  const {durationInFrames} = useVideoConfig();
  return (
    <div style={{position: "absolute", top: 0, left: 0, right: 0, height: 10, background: "rgba(255,255,255,0.18)"}}>
      <div style={{height: "100%", background: color, width: `${interpolate(frame, [0, durationInFrames - 1], [0, 100], clamp)}%`}} />
    </div>
  );
};
