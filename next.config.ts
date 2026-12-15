import type { NextConfig } from "next";

// Static export only: no server code, no secrets. BASE_PATH is "/Tamily-Front" on GitHub Pages.
const config: NextConfig = {
  output: "export",
  basePath: process.env.BASE_PATH ?? "",
  images: { unoptimized: true },
};
export default config;
