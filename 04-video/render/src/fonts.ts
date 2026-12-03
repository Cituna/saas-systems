import {cancelRender, continueRender, delayRender} from "remotion";
import w300 from "@fontsource/inter/files/inter-latin-300-normal.woff2";
import w600 from "@fontsource/inter/files/inter-latin-600-normal.woff2";
import w700 from "@fontsource/inter/files/inter-latin-700-normal.woff2";
import w800 from "@fontsource/inter/files/inter-latin-800-normal.woff2";
import w900 from "@fontsource/inter/files/inter-latin-900-normal.woff2";

// The font ships inside node_modules, so a render needs no network and looks the same on every machine.
export const FONT = `Inter, "Helvetica Neue", Arial, sans-serif`;
export const EMOJI_FONT = `"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;

let started = false;

// Hold the first frame until the faces are loaded, or frame 0 renders in a fallback font.
export const loadFonts = () => {
  if (started || typeof FontFace === "undefined") return;
  started = true;
  // A busy machine can take a while to decode the faces in every render tab, so wait long and retry.
  const handle = delayRender("Loading Inter", {timeoutInMilliseconds: 120000, retries: 2});
  const faces: [number, string][] = [
    [300, w300],
    [600, w600],
    [700, w700],
    [800, w800],
    [900, w900],
  ];
  Promise.all(
    faces.map(([weight, url]) =>
      new FontFace("Inter", `url(${url}) format("woff2")`, {weight: String(weight)}).load().then((face) => document.fonts.add(face)),
    ),
  )
    .then(() => continueRender(handle))
    .catch((err) => cancelRender(err));
};
