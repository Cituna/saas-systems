import {Config} from "@remotion/cli/config";

// JPEG frames encode faster than PNG and the composition has no transparency.
Config.setVideoImageFormat("jpeg");
Config.setOverwriteOutput(true);
