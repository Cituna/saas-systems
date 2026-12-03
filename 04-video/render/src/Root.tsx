import React from "react";
import {Composition, type CalculateMetadataFunction} from "remotion";
import {Short, TAIL_S} from "./Short";
import type {ShortProps} from "./types";

const FPS = 30;

// Studio preview without a voice: two scenes on estimated word times. `video.py render` passes real props.
const preview: ShortProps = {
  storyboard: {
    style: {accent: "#FFD84D"},
    scenes: [
      {line: "Your phone said forty percent.", visual: {kind: "ui", screen: "lock", battery: 40}, fx: "push", bg: "cold"},
      {line: "Then it died.", visual: {kind: "object", name: "battery", from: 40, to: 0, at_word: "died"}, fx: "shake", fx_word: "died", bg: "danger"},
    ],
  },
  timeline: {
    duration: 3.2,
    audio: "",
    lines: [
      {i: 0, text: "Your phone said forty percent.", start: 0.06, end: 1.8, words: ["Your", "phone", "said", "forty", "percent."].map((text, k) => ({text, start: 0.06 + k * 0.34, end: 0.4 + k * 0.34}))},
      {i: 1, text: "Then it died.", start: 2.1, end: 3.2, words: ["Then", "it", "died."].map((text, k) => ({text, start: 2.1 + k * 0.36, end: 2.46 + k * 0.36}))},
    ],
  },
};

const metadata: CalculateMetadataFunction<ShortProps> = ({props}) => ({
  durationInFrames: Math.max(1, Math.ceil((props.timeline.duration + TAIL_S) * FPS)),
});

export const RemotionRoot: React.FC = () => (
  <Composition
    id="Short"
    component={Short}
    width={1080}
    height={1920}
    fps={FPS}
    durationInFrames={120}
    defaultProps={preview}
    calculateMetadata={metadata}
  />
);
