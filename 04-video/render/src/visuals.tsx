import React from "react";
import {AbsoluteFill, interpolate, interpolateColors, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {CountUp, PopText, SAFE, clamp} from "./fx";
import {EMOJI_FONT, FONT} from "./fonts";
import type {ListItem, Visual} from "./types";

// What a visual needs to know about its scene: when its words land, and whether it is the opening shot.
export type Ctx = {
  first: boolean;
  dur: number;
  lineEnd: number;
  wordAt: (word?: string, fallback?: number) => number;
  accent: string;
};

const STAGE_TOP = 220;
const STAGE_BOTTOM = 1190;

// The stage keeps every visual inside the safe zones and above the captions.
const Stage: React.FC<{children: React.ReactNode; gap?: number}> = ({children, gap = 48}) => (
  <div
    style={{
      position: "absolute",
      left: SAFE.left,
      right: SAFE.right,
      top: STAGE_TOP,
      height: STAGE_BOTTOM - STAGE_TOP,
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      gap,
    }}
  >
    {children}
  </div>
);

// A spring entrance that is already finished on the opening shot, so frame 0 shows the thing.
const useEnter = (ctx: Ctx, delay = 0) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  if (ctx.first && delay <= 0) return 1;
  return spring({frame: frame - delay, fps, config: {damping: 13, stiffness: 170, mass: 0.7}});
};

const Label: React.FC<{text?: string; ctx: Ctx; delay?: number}> = ({text, ctx, delay = 6}) => {
  if (!text) return null;
  return (
    <PopText
      text={text}
      fontFamily={FONT}
      fontSize={54}
      delay={ctx.first ? -1 : delay}
      style={{
        padding: "18px 38px",
        borderRadius: 999,
        background: "rgba(255,255,255,0.12)",
        boxShadow: "inset 0 0 0 2px rgba(255,255,255,0.22), 0 18px 40px rgba(0,0,0,0.35)",
        backdropFilter: "blur(10px)",
        maxWidth: "100%",
        textAlign: "center",
      }}
    />
  );
};

/* ------------------------------------------------------------ emoji */

const EmojiVisual: React.FC<{v: Extract<Visual, {kind: "emoji"}>; ctx: Ctx}> = ({v, ctx}) => {
  const frame = useCurrentFrame();
  const e = useEnter(ctx);
  const bob = Math.sin(frame / 14) * 10;
  return (
    <Stage>
      <div
        style={{
          fontFamily: EMOJI_FONT,
          fontSize: 420,
          lineHeight: 1,
          translate: `0px ${bob + (1 - e) * 120}px`,
          scale: String(0.6 + 0.4 * e),
          opacity: Math.min(1, e * 1.5),
          filter: "drop-shadow(0 30px 50px rgba(0,0,0,0.45))",
        }}
      >
        {v.emoji}
      </div>
      <Label text={v.label} ctx={ctx} />
    </Stage>
  );
};

/* ------------------------------------------------------------ objects */

const levelColor = (level: number) =>
  level < 20 ? "#FF453A" : level < 50 ? interpolateColors(level, [20, 50], ["#FF9F0A", "#FFD60A"]) : "#32D74B";

const useLevel = (from: number, to: number, ctx: Ctx, word?: string) => {
  const frame = useCurrentFrame();
  const at = ctx.wordAt(word, ctx.first ? 0 : 6);
  return interpolate(frame, [at, at + 18], [from, to], {...clamp, easing: (x) => 1 - Math.pow(1 - x, 3)});
};

export const BatteryGlyph: React.FC<{level: number; width: number; showText?: boolean}> = ({level, width, showText = true}) => {
  const h = width * 0.48;
  const border = width * 0.028;
  const color = levelColor(level);
  return (
    <div style={{display: "flex", alignItems: "center"}}>
      <div
        style={{
          width,
          height: h,
          borderRadius: h * 0.22,
          boxShadow: `inset 0 0 0 ${border}px rgba(255,255,255,0.92)`,
          padding: border * 2,
          position: "relative",
        }}
      >
        <div
          style={{
            width: `${Math.max(0, Math.min(100, level))}%`,
            height: "100%",
            borderRadius: h * 0.12,
            background: `linear-gradient(180deg, ${color}, ${interpolateColors(0.35, [0, 1], [color, "#000000"])})`,
            boxShadow: `0 0 ${width * 0.08}px ${color}66`,
          }}
        />
        {showText ? (
          <div
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontFamily: FONT,
              fontWeight: 900,
              fontSize: h * 0.46,
              color: "#fff",
              letterSpacing: "-0.03em",
              fontVariantNumeric: "tabular-nums",
              textShadow: "0 4px 18px rgba(0,0,0,0.6)",
            }}
          >
            {Math.round(level)}%
          </div>
        ) : null}
      </div>
      <div style={{width: width * 0.045, height: h * 0.34, marginLeft: border, borderRadius: `0 ${h * 0.08}px ${h * 0.08}px 0`, background: "rgba(255,255,255,0.92)"}} />
    </div>
  );
};

const Thermometer: React.FC<{level: number}> = ({level}) => {
  const tubeH = 560;
  const color = interpolateColors(level, [0, 50, 100], ["#7FD8FF", "#FFD60A", "#FF6B3D"]);
  return (
    <div style={{position: "relative", width: 230, height: tubeH + 170, display: "flex", flexDirection: "column", alignItems: "center"}}>
      <div style={{width: 96, height: tubeH, borderRadius: 48, background: "rgba(255,255,255,0.14)", boxShadow: "inset 0 0 0 8px rgba(255,255,255,0.9)", position: "relative", overflow: "hidden"}}>
        <div style={{position: "absolute", left: 22, right: 22, bottom: 0, height: `${8 + level * 0.92}%`, borderRadius: 30, background: color, boxShadow: `0 0 30px ${color}`}} />
      </div>
      {[0.2, 0.4, 0.6, 0.8].map((p) => (
        <div key={p} style={{position: "absolute", left: 172, top: tubeH * (1 - p), width: 44, height: 8, borderRadius: 4, background: "rgba(255,255,255,0.6)"}} />
      ))}
      <div style={{width: 190, height: 190, borderRadius: 190, marginTop: -40, background: color, boxShadow: `inset 0 0 0 8px rgba(255,255,255,0.9), 0 0 60px ${color}aa`}} />
    </div>
  );
};

const ObjectVisual: React.FC<{v: Extract<Visual, {kind: "object"}>; ctx: Ctx}> = ({v, ctx}) => {
  const e = useEnter(ctx);
  const from = v.from ?? 50;
  const level = useLevel(from, v.to ?? from, ctx, v.at_word);
  return (
    <Stage>
      <div style={{scale: String(0.7 + 0.3 * e), opacity: Math.min(1, e * 1.5), translate: `0px ${(1 - e) * 80}px`}}>
        {v.name === "battery" ? <BatteryGlyph level={level} width={640} /> : <Thermometer level={level} />}
      </div>
      <Label text={v.label} ctx={ctx} />
    </Stage>
  );
};

/* ------------------------------------------------------------ number */

const NumberVisual: React.FC<{v: Extract<Visual, {kind: "number"}>; ctx: Ctx}> = ({v, ctx}) => {
  const e = useEnter(ctx);
  const at = ctx.wordAt(v.at_word, ctx.first ? 0 : 4);
  return (
    <Stage gap={30}>
      <div style={{scale: String(0.75 + 0.25 * e), opacity: Math.min(1, e * 1.5)}}>
        <CountUp from={v.from ?? 0} to={v.to} prefix={v.prefix} suffix={v.suffix} decimals={v.decimals} fontFamily={FONT} fontSize={260} color={ctx.accent} at={at} />
      </div>
      <Label text={v.label} ctx={ctx} delay={at + 8} />
    </Stage>
  );
};

/* ------------------------------------------------------------ list */

const itemOf = (item: ListItem) => (typeof item === "string" ? {text: item} : item);

const ListVisual: React.FC<{v: Extract<Visual, {kind: "list"}>; ctx: Ctx}> = ({v, ctx}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const items = v.items.map(itemOf);
  const span = Math.max(1, ctx.lineEnd * 0.8 - 4);
  return (
    <Stage gap={26}>
      {v.title ? (
        <div style={{fontFamily: FONT, fontWeight: 700, fontSize: 46, letterSpacing: "0.06em", textTransform: "uppercase", color: "rgba(255,255,255,0.6)"}}>{v.title}</div>
      ) : null}
      {items.map((it, i) => {
        const even = 4 + (span * i) / Math.max(1, items.length);
        const at = ctx.first && i === 0 ? -99 : ctx.wordAt(it.at_word, even);
        const p = spring({frame: frame - at, fps, config: {damping: 14, stiffness: 190, mass: 0.6}});
        const lit = frame >= at;
        return (
          <div
            key={i}
            style={{
              width: "100%",
              display: "flex",
              alignItems: "center",
              gap: 30,
              padding: "28px 36px",
              borderRadius: 36,
              background: lit ? "rgba(255,255,255,0.13)" : "rgba(255,255,255,0.05)",
              boxShadow: `inset 0 0 0 2px rgba(255,255,255,${lit ? 0.24 : 0.08}), 0 20px 44px rgba(0,0,0,0.3)`,
              opacity: interpolate(p, [0, 1], [0, 1], clamp),
              translate: `${(1 - p) * 70}px 0px`,
            }}
          >
            {it.icon ? <span style={{fontFamily: EMOJI_FONT, fontSize: 84, lineHeight: 1}}>{it.icon}</span> : null}
            <span style={{fontFamily: FONT, fontWeight: 800, fontSize: 60, lineHeight: 1.1, letterSpacing: "-0.02em", color: "#fff"}}>{it.text}</span>
          </div>
        );
      })}
    </Stage>
  );
};

/* ------------------------------------------------------------ phone ui */

const PHONE_W = 470;
const PHONE_H = 940;

// The status bar keeps clear of the camera cutout in the middle, as a real phone does.
const StatusBar: React.FC<{time: string; level: number}> = ({time, level}) => (
  <div style={{display: "flex", justifyContent: "space-between", alignItems: "center", padding: "26px 44px 0", fontFamily: FONT, fontWeight: 700, fontSize: 26, color: "#fff"}}>
    <span>{time}</span>
    <BatteryGlyph level={level} width={50} showText={false} />
  </div>
);

const LockButtons: React.FC = () => (
  <div style={{position: "absolute", left: 44, right: 44, bottom: 44, display: "flex", justifyContent: "space-between"}}>
    {["\u{1F526}", "\u{1F4F7}"].map((icon) => (
      <div key={icon} style={{width: 84, height: 84, borderRadius: 84, background: "rgba(255,255,255,0.18)", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: EMOJI_FONT, fontSize: 38}}>
        {icon}
      </div>
    ))}
  </div>
);

const LockScreen: React.FC<{v: Extract<Visual, {kind: "ui"}>; ctx: Ctx}> = ({v, ctx}) => {
  const frame = useCurrentFrame();
  const start = v.battery ?? 50;
  const level = useLevel(start, v.battery_to ?? start, ctx);
  const offAt = v.off_at_word ? ctx.wordAt(v.off_at_word, 1e9) : 1e9;
  // a short flicker before the screen dies reads as a real shutdown, not a cut
  const flicker = frame >= offAt && frame < offAt + 4 ? (frame - offAt) % 2 : 0;
  const off = interpolate(frame, [offAt + 3, offAt + 7], [0, 1], clamp);
  const time = v.time ?? "9:41";
  return (
    <AbsoluteFill style={{background: "linear-gradient(160deg, #3b5f86 0%, #1b2c45 55%, #0c1424 100%)"}}>
      <div style={{position: "absolute", inset: 0, opacity: 1 - 0.6 * flicker}}>
        <StatusBar time={time} level={level} />
        <div style={{textAlign: "center", marginTop: 70, fontFamily: FONT, color: "#fff"}}>
          <div style={{fontSize: 30, fontWeight: 600, opacity: 0.85}}>{v.title ?? "Tuesday, 14 January"}</div>
          <div style={{fontSize: 150, fontWeight: 300, letterSpacing: "-0.04em", lineHeight: 1.05}}>{time}</div>
        </div>
        <div
          style={{
            margin: "90px 36px 0",
            padding: "34px 30px",
            borderRadius: 40,
            background: "rgba(255,255,255,0.16)",
            boxShadow: "inset 0 0 0 1.5px rgba(255,255,255,0.25)",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 20,
          }}
        >
          <BatteryGlyph level={level} width={250} showText={false} />
          <div style={{fontFamily: FONT, fontWeight: 900, fontSize: 110, color: "#fff", letterSpacing: "-0.04em", lineHeight: 1, fontVariantNumeric: "tabular-nums"}}>
            {Math.round(level)}%
          </div>
        </div>
        <LockButtons />
      </div>
      {off > 0 ? (
        <AbsoluteFill style={{background: "#000", opacity: off, alignItems: "center", justifyContent: "center"}}>
          <div style={{opacity: interpolate(frame, [offAt + 10, offAt + 16], [0, 0.85], clamp)}}>
            <div style={{boxShadow: "inset 0 0 0 6px #FF453A", width: 150, height: 74, borderRadius: 18}} />
          </div>
        </AbsoluteFill>
      ) : null}
    </AbsoluteFill>
  );
};

const AlertScreen: React.FC<{v: Extract<Visual, {kind: "ui"}>; ctx: Ctx}> = ({v, ctx}) => {
  const e = useEnter(ctx, ctx.first ? 0 : 4);
  return (
    <AbsoluteFill style={{background: "linear-gradient(160deg, #2a3546 0%, #11161f 100%)", alignItems: "center", justifyContent: "center"}}>
      <StatusBar time={v.time ?? "9:41"} level={v.battery ?? 50} />
      <div style={{position: "absolute", inset: 0, background: "rgba(0,0,0,0.35)"}} />
      <div
        style={{
          width: 380,
          borderRadius: 34,
          background: "rgba(245,245,247,0.96)",
          overflow: "hidden",
          fontFamily: FONT,
          textAlign: "center",
          scale: String(0.8 + 0.2 * e),
          opacity: Math.min(1, e * 1.4),
        }}
      >
        <div style={{padding: "34px 30px 28px"}}>
          <div style={{fontSize: 34, fontWeight: 800, color: "#111"}}>{v.title}</div>
          {v.body ? <div style={{marginTop: 12, fontSize: 27, fontWeight: 600, color: "#3a3a3c", lineHeight: 1.25}}>{v.body}</div> : null}
        </div>
        <div style={{borderTop: "1.5px solid rgba(0,0,0,0.12)", padding: "22px 0", fontSize: 32, fontWeight: 700, color: "#0A84FF"}}>OK</div>
      </div>
    </AbsoluteFill>
  );
};

const ChatScreen: React.FC<{v: Extract<Visual, {kind: "ui"}>; ctx: Ctx}> = ({v, ctx}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const msgs = v.messages ?? [];
  const span = Math.max(1, ctx.lineEnd * 0.8);
  return (
    <AbsoluteFill style={{background: "#0b0b0d"}}>
      <StatusBar time={v.time ?? "9:41"} level={v.battery ?? 50} />
      <div style={{display: "flex", flexDirection: "column", gap: 18, padding: "60px 26px 0"}}>
        {msgs.map((m, i) => {
          const at = ctx.first && i === 0 ? -99 : (span * i) / Math.max(1, msgs.length);
          const p = spring({frame: frame - at, fps, config: {damping: 14, stiffness: 200, mass: 0.5}});
          return (
            <div
              key={i}
              style={{
                alignSelf: m.from === "me" ? "flex-end" : "flex-start",
                maxWidth: "80%",
                padding: "18px 24px",
                borderRadius: 30,
                background: m.from === "me" ? "#0A84FF" : "#2c2c2e",
                color: "#fff",
                fontFamily: FONT,
                fontWeight: 600,
                fontSize: 28,
                lineHeight: 1.3,
                opacity: Math.min(1, p * 1.4),
                translate: `0px ${(1 - p) * 30}px`,
              }}
            >
              {m.text}
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

const PhoneVisual: React.FC<{v: Extract<Visual, {kind: "ui"}>; ctx: Ctx}> = ({v, ctx}) => {
  const e = useEnter(ctx);
  const scale = v.label ? 0.82 : 0.98;
  return (
    <Stage gap={34}>
      <div
        style={{
          width: PHONE_W * scale,
          height: PHONE_H * scale,
          translate: `0px ${(1 - e) * 140}px`,
          opacity: Math.min(1, e * 1.5),
          rotate: `${(1 - e) * -6}deg`,
        }}
      >
        <div
          style={{
            width: PHONE_W,
            height: PHONE_H,
            scale: String(scale),
            transformOrigin: "0 0",
            borderRadius: 74,
            padding: 16,
            background: "linear-gradient(145deg, #3a3a3e, #121214)",
            boxShadow: "0 50px 90px rgba(0,0,0,0.55), inset 0 0 0 3px rgba(255,255,255,0.12)",
          }}
        >
          <div style={{position: "relative", width: "100%", height: "100%", borderRadius: 60, overflow: "hidden"}}>
            {v.screen === "alert" ? <AlertScreen v={v} ctx={ctx} /> : v.screen === "chat" ? <ChatScreen v={v} ctx={ctx} /> : <LockScreen v={v} ctx={ctx} />}
            <div style={{position: "absolute", top: 16, left: "50%", width: 130, height: 38, marginLeft: -65, borderRadius: 20, background: "#000"}} />
          </div>
        </div>
      </div>
      <Label text={v.label} ctx={ctx} />
    </Stage>
  );
};

export const VisualView: React.FC<{v: Visual; ctx: Ctx}> = ({v, ctx}) => {
  switch (v.kind) {
    case "emoji":
      return <EmojiVisual v={v} ctx={ctx} />;
    case "object":
      return <ObjectVisual v={v} ctx={ctx} />;
    case "number":
      return <NumberVisual v={v} ctx={ctx} />;
    case "list":
      return <ListVisual v={v} ctx={ctx} />;
    case "ui":
      return <PhoneVisual v={v} ctx={ctx} />;
    default:
      return null;
  }
};
