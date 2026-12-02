import esbuild from 'esbuild'

await esbuild.build({
  entryPoints: ['electron/main.ts'],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  outfile: 'dist-electron/main.js',
  external: ['electron', 'node-edge-tts', 'tesseract.js'],
  sourcemap: true,
  target: 'node22',
  logLevel: 'info',
})

await esbuild.build({
  entryPoints: ['electron/preload.ts'],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  outfile: 'dist-electron/preload.js',
  external: ['electron'],
  sourcemap: true,
  target: 'node22',
})
