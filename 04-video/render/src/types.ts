// The two files the Python CLI hands to the composition as props.
// storyboard.json is written by Claude; timeline.json is written by `video.py voice`.

export type Word = {text: string; start: number; end: number};

export type Line = {i: number; text: string; start: number; end: number; words: Word[]};

export type Timeline = {
  duration: number;
  audio: string;
  lines: Line[];
};

export type ListItem = string | {text: string; icon?: string; at_word?: string};

export type Visual =
  | {kind: "emoji"; emoji: string; label?: string}
  | {kind: "object"; name: "battery" | "thermometer"; from?: number; to?: number; at_word?: string; label?: string}
  | {kind: "number"; from?: number; to: number; prefix?: string; suffix?: string; decimals?: number; at_word?: string; label?: string}
  | {kind: "list"; title?: string; items: ListItem[]}
  | {
      kind: "ui";
      screen: "lock" | "alert" | "chat";
      battery?: number;
      battery_to?: number;
      off_at_word?: string;
      time?: string;
      title?: string;
      body?: string;
      messages?: {from: "me" | "them"; text: string}[];
      label?: string;
    };

export type Fx = "push" | "punch" | "snap" | "shake" | "whip" | "flash" | "pullout" | "none";

export type Background = "dark" | "cold" | "warm" | "danger" | "calm";

export type Scene = {
  line: string;
  visual: Visual;
  fx?: Fx;
  fx_word?: string;
  bg?: Background;
};

export type Storyboard = {
  style?: {accent?: string; captions?: "karaoke" | "premium"};
  scenes: Scene[];
};

export type ShortProps = {
  storyboard: Storyboard;
  timeline: Timeline;
};
