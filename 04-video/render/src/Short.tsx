import React from "react";
import {AbsoluteFill, Html5Audio, Sequence, random, staticFile, useCurrentFrame, useVideoConfig} from "remotion";
import {Flash, Grain, KaraokeCaption, PremiumCaption, ProgressBar, PullOut, Punch, PushIn, Shake, SnapPunch, WhipIn, type TimedWord} from "./fx";
import {FONT, loadFonts} from "./fonts";
import type {Background, Fx, Line, Scene, ShortProps} from "./types";
import {VisualView, type Ctx} from "./visuals";

loadFonts();

// The cut lands two frames before the line's first word, so the picture leads the voice.
const CUT_LEAD_S = 2 / 30;
// Hold after the last word: the ending is the story's last beat, not a pause.
export const TAIL_S = 0.6;

const norm = (w: string) => w.toLowerCase().replace(/[^a-z0-9%']/g, "");

/* ------------------------------------------------------------ background */

const BG: Record<Background, [string, string, string]> = {
  dark: ["#232838", "#0b0d12", "rgba(120,140,255,0.16)"],
  cold: ["#16416b", "#06111f", "rgba(127,216,255,0.22)"],
  warm: ["#5a2a10", "#140904", "rgba(255,150,60,0.30)"],
  danger: ["#5c1018", "#12040a", "rgba(255,69,58,0.25)"],
  calm: ["#124032", "#05120d", "rgba(50,215,75,0.18)"],
};

const Snow: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{pointerEvents: "none"}}>
      {Array.from({length: 70}, (_, i) => {
        const size = 4 + random(`s${i}`) * 10;
        const speed = 1.2 + random(`v${i}`) * 2.8;
        const x = random(`x${i}`) * 1080 + Math.sin((frame + i * 13) / 24) * 18;
        const y = ((random(`y${i}`) * 2100 + frame * speed) % 2100) - 90;
        return (
          <div
            key={i}
            style={{position: "absolute", left: x, top: y, width: size, height: size, borderRadius: size, background: "#fff", opacity: 0.25 + random(`o${i}`) * 0.5, filter: size > 10 ? "blur(1.5px)" : undefined}}
          />
        );
      })}
    </AbsoluteFill>
  );
};

const Backdrop: React.FC<{bg: Background}> = ({bg}) => {
  const frame = useCurrentFrame();
  const [top, bottom, glow] = BG[bg] ?? BG.dark;
  const drift = Math.sin(frame / 40) * 4;
  return (
    <AbsoluteFill style={{background: `linear-gradient(180deg, ${top} 0%, ${bottom} 100%)`}}>
      <AbsoluteFill style={{background: `radial-gradient(circle at 50% ${38 + drift}%, ${glow} 0%, transparent 58%)`}} />
      {bg === "cold" ? <Snow /> : null}
    </AbsoluteFill>
  );
};

/* ------------------------------------------------------------ fx */

const WithFx: React.FC<{fx: Fx; index: number; dur: number; at: number; children: React.ReactNode}> = ({fx, index, dur, at, children}) => {
  switch (fx) {
    case "punch":
      return (
        <Punch rung={index % 2 ? 2 : 1}>
          <PushIn durationInFrames={dur} to={1.04}>{children}</PushIn>
        </Punch>
      );
    case "snap":
      return <SnapPunch at={at}>{children}</SnapPunch>;
    case "shake":
      return (
        <Shake at={at} durationInFrames={10}>
          <PushIn durationInFrames={dur}>{children}</PushIn>
        </Shake>
      );
    case "whip":
      return <WhipIn direction={index % 2 ? "right" : "left"}>{children}</WhipIn>;
    case "flash":
      return (
        <>
          <PushIn durationInFrames={dur}>{children}</PushIn>
          <Flash />
        </>
      );
    case "pullout":
      return <PullOut>{children}</PullOut>;
    case "none":
      return <AbsoluteFill>{children}</AbsoluteFill>;
    case "push":
    default:
      return <PushIn durationInFrames={dur}>{children}</PushIn>;
  }
};

/* ------------------------------------------------------------ captions */

type Chunk = {words: TimedWord[]; start: number; end: number};

// Two or three words at a time, broken at punctuation, so a caption is read in one glance.
const chunkLines = (lines: Line[], total: number): Chunk[] => {
  const chunks: Chunk[] = [];
  for (const line of lines) {
    let cur: TimedWord[] = [];
    const flush = () => {
      if (cur.length) chunks.push({words: cur, start: cur[0].start, end: 0});
      cur = [];
    };
    for (const w of line.words) {
      const chars = cur.reduce((n, x) => n + x.text.length + 1, 0) + w.text.length;
      if (cur.length >= 3 || (cur.length && chars > 16)) flush();
      cur.push(w);
      if (/[,.;:!?]$/.test(w.text)) flush();
    }
    flush();
  }
  // a chunk stays up until the next one starts, but a long pause after a line goes quiet
  chunks.forEach((c, i) => {
    const nextStart = chunks[i + 1]?.start ?? total;
    c.end = Math.min(nextStart, c.words[c.words.length - 1].end + 0.5);
  });
  return chunks;
};

const Captions: React.FC<{lines: Line[]; total: number; accent: string; mode: "karaoke" | "premium"}> = ({lines, total, accent, mode}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const chunks = React.useMemo(() => chunkLines(lines, total), [lines, total]);
  const chunk = chunks.find((c) => t >= c.start && t < c.end);
  if (!chunk) return null;
  return mode === "premium" ? (
    <PremiumCaption words={chunk.words} fontFamily={FONT} underline={accent} />
  ) : (
    <KaraokeCaption words={chunk.words} fontFamily={FONT} accent={accent} />
  );
};

/* ------------------------------------------------------------ the short */

const SceneView: React.FC<{scene: Scene; index: number; dur: number; line: Line | undefined; startS: number; accent: string}> = ({
  scene,
  index,
  dur,
  line,
  startS,
  accent,
}) => {
  const {fps} = useVideoConfig();
  const words = line?.words ?? [];
  const wordAt = (word?: string, fallback = 0) => {
    if (!word) return fallback;
    const target = norm(word);
    const hit = words.find((w) => norm(w.text) === target) ?? words.find((w) => norm(w.text).startsWith(target));
    return hit ? Math.round((hit.start - startS) * fps) : fallback;
  };
  const lineEnd = line ? Math.round((line.end - startS) * fps) : dur;
  const ctx: Ctx = {first: index === 0, dur, lineEnd, wordAt, accent};
  const fx = scene.fx ?? "push";
  const at = wordAt(scene.fx_word, fx === "snap" || fx === "shake" ? Math.min(8, dur - 1) : 0);
  return (
    <AbsoluteFill>
      <Backdrop bg={scene.bg ?? "dark"} />
      <WithFx fx={fx} index={index} dur={dur} at={at}>
        <VisualView v={scene.visual} ctx={ctx} />
      </WithFx>
    </AbsoluteFill>
  );
};

export const Short: React.FC<ShortProps> = ({storyboard, timeline}) => {
  const {fps, durationInFrames} = useVideoConfig();
  const accent = storyboard.style?.accent ?? "#FFD84D";
  const scenes = storyboard.scenes;
  const lines = timeline.lines;
  const total = durationInFrames / fps;

  const starts = scenes.map((_, i) => (i === 0 ? 0 : Math.max(0, (lines[i]?.start ?? (total * i) / scenes.length) - CUT_LEAD_S)));
  const startFrames = starts.map((s) => Math.round(s * fps));

  return (
    <AbsoluteFill style={{background: "#0b0d12", fontFamily: FONT}}>
      {scenes.map((scene, i) => {
        const from = startFrames[i];
        const to = i + 1 < scenes.length ? startFrames[i + 1] : durationInFrames;
        const dur = Math.max(1, to - from);
        return (
          <Sequence key={i} from={from} durationInFrames={dur} name={`scene ${i + 1}`}>
            <SceneView scene={scene} index={i} dur={dur} line={lines[i]} startS={starts[i]} accent={accent} />
          </Sequence>
        );
      })}
      <Captions lines={lines} total={total} accent={accent} mode={storyboard.style?.captions ?? "karaoke"} />
      <ProgressBar color={accent} />
      <Grain />
      {timeline.audio ? <Html5Audio src={staticFile(timeline.audio)} /> : null}
    </AbsoluteFill>
  );
};
