import type { NextConfig } from "next";

// Static export only: no server code, no secrets. The local server in Tamily-back serves out/.
const config: NextConfig = {
  output: "export",
  images: { unoptimized: true },
};
export default config;
