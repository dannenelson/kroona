/// <reference types="node" />
// Startbilden (brief 146): ordbilden ur assets/logos/kroona.svg (utan ™, som
// KroonaLogo) som PNG med transparent bakgrund, en per läge:
// - assets/splash-logo-light.png: mörk logga (ink900) för ljust läge
// - assets/splash-logo-dark.png: ljus logga (paper50) för mörkt läge
// expo-splash-screen visar bilden 160 pt bred (app.json); filen är 960 px bred,
// så att den är skarp även på @3x.
//
// Kör: npx tsx scripts/make-splash.ts
import { readFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { darkColors, lightColors } from '../theme/colors';

const root = path.resolve(__dirname, '..');
// Filens viewBox är 1440 × 238; ordbilden slutar vid x ca 1378, ™ ligger till höger.
const VIEW_WIDTH_NO_TM = 1378;
const VIEW_HEIGHT = 238;
const WIDTH = 960;

const svg = readFileSync(path.join(root, 'assets/logos/kroona.svg'), 'utf8').replace(
  /viewBox="0 0 1440 238"/,
  `viewBox="0 0 ${VIEW_WIDTH_NO_TM} ${VIEW_HEIGHT}" width="${VIEW_WIDTH_NO_TM}" height="${VIEW_HEIGHT}"`,
);
if (!svg.includes(`viewBox="0 0 ${VIEW_WIDTH_NO_TM}`)) throw new Error('kroona.svg har en annan viewBox än väntat');

async function make(file: string, color: string) {
  const colored = svg.replaceAll('currentColor', color);
  await sharp(Buffer.from(colored), { density: (72 * WIDTH) / VIEW_WIDTH_NO_TM })
    .resize({ width: WIDTH })
    .png()
    .toFile(path.join(root, 'assets', file));
  console.log(`✅ assets/${file} (${color})`);
}

(async () => {
  // Textfärgen i varje läge: ink900 i ljust, paper50 i mörkt.
  await make('splash-logo-light.png', lightColors.textPrimary);
  await make('splash-logo-dark.png', darkColors.textPrimary);
})();
