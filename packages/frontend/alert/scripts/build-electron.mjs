import { build } from "esbuild";
import { fileURLToPath } from "node:url";

export function electronBuildOptions(outdir = "dist") {
  return {
    main: {
      entryPoints: ["electron/main.ts"],
      outfile: `${outdir}/main.js`,
      bundle: true,
      platform: "node",
      format: "esm",
      target: "node22",
      external: ["electron"],
      minify: false,
      sourcemap: false,
      legalComments: "none",
      logLevel: "warning",
    },
    preload: {
      entryPoints: ["electron/preload.ts"],
      outfile: `${outdir}/preload.cjs`,
      bundle: true,
      platform: "node",
      format: "cjs",
      target: "node22",
      external: ["electron"],
      minify: false,
      sourcemap: false,
      legalComments: "none",
      logLevel: "warning",
    },
  };
}

// Run directly: node scripts/build-electron.mjs
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const options = electronBuildOptions();
  await Promise.all([build(options.main), build(options.preload)]);
}
