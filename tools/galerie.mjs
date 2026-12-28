// A page that plays every monster and spell on demand, outside the game: node tools/galerie.mjs
// It draws them with the game's own code, and writes tools/out/galerie.html (not published).
import './ts-resolve.mjs'
await import('./galerie.ts')
