/// <reference types="node" />
// Kontroller för butikslogotyperna (brief 118), körs av db:verify.
// - Filerna är beskurna till sin synliga form (ingen tom luft).
// - Den optiska ytan (bredd × höjd) på butikskortet hamnar inom några procent
//   av målet, eller begränsas av rutan; samma storlek i ljust och mörkt läge,
//   mörka plattan tätt runt logotypen (brief 119, 121).
// - Regel 4: enfärgade ljusa ritas mörka, flerfärgade ljusa blir namn.
// - Storage har samma (beskurna) filer som repot.
import './lib/node-hooks';
import { readFileSync } from 'node:fs';
import type { Client } from 'pg';
import { RETAILER_LOGOS } from '../data/logos';
import { logoAspect, logoSize, plateTarget, prepareLogo } from '../lib/logoLayout';
import { logo, offerRow, overlay } from '../theme';
import { visibleBox } from './crop-logos';

type Report = (ok: boolean, label: string, detail?: string) => void;

/** Tillåten avvikelse från målytan. */
const AREA_TOLERANCE = 0.05;

export async function checkLogos(pg: Client, report: Report) {
  const files = Object.entries(RETAILER_LOGOS).map(([slug, file]) => ({ slug, svg: readFileSync(file as unknown as string, 'utf8') }));

  const uncropped: string[] = [];
  for (const f of files) {
    const box = await visibleBox(f.svg);
    const vb = /viewBox="([-\d.\s]+)"/.exec(f.svg)![1].trim().split(/\s+/).map(Number);
    if ([box.x, box.y, box.width, box.height].some((v, i) => Math.abs(v - vb[i]) > 0.1)) uncropped.push(f.slug);
  }
  report(uncropped.length === 0, `${files.length} logotyper är beskurna till sin synliga form`, uncropped.join(', '));

  // Butikskortet (brief 119): målytan ska vara densamma som på plattan 112 × 40 i brief 118.
  const area = plateTarget(offerRow.logoWidth, offerRow.logoHeight, 0, 0, logo.plateArea).area;
  const brief118 = plateTarget(112, 40, logo.platePaddingX, logo.platePaddingY, logo.plateArea).area;
  report(Math.abs(area - brief118) < 0.5, `butikskortets målyta ${Math.round(area)} px² är densamma som i brief 118 (${Math.round(brief118)} px²)`);
  // Brief 121: logotypen har samma storlek i båda lägena (rutan logoWidth × logoHeight);
  // i mörkt läge sluter plattan tätt kring den: bredd logotyp + 2 × platePaddingX,
  // höjd fast plateHeight = logoHeight + 2 × platePaddingY.
  const inner = { width: offerRow.logoWidth, height: offerRow.logoHeight };
  report(
    offerRow.plateHeight === offerRow.logoHeight + 2 * offerRow.platePaddingY,
    `mörka plattans höjd ${offerRow.plateHeight} = rutans ${offerRow.logoHeight} + 2 × ${offerRow.platePaddingY}`,
  );
  const off: string[] = [];
  const lines: string[] = [];
  for (const f of files) {
    const size = logoSize(logoAspect(f.svg)!, inner, area);
    const a = size.width * size.height;
    const limited = size.width >= inner.width - 0.01 || size.height >= inner.height - 0.01;
    const dev = a / area - 1;
    const plateW = size.width + 2 * offerRow.platePaddingX;
    lines.push(
      `${f.slug} ${Math.round(size.width)}×${Math.round(size.height)} i båda lägena, platta ${Math.round(plateW)}×${offerRow.plateHeight} (${dev >= 0 ? '+' : ''}${Math.round(dev * 100)} %${limited && Math.abs(dev) > AREA_TOLERANCE ? ', begränsad' : ''})`,
    );
    if (Math.abs(dev) > AREA_TOLERANCE && !limited) off.push(f.slug);
  }
  report(off.length === 0, `optisk yta i rutan ${inner.width} × ${inner.height}, samma i ljust och mörkt: inom ${AREA_TOLERANCE * 100} % av målet ${Math.round(area)} px² eller begränsad av rutan`, lines.join('; '));

  const ink = overlay.logoPlateInk;
  const modes = files.map((f) => `${f.slug}:${prepareLogo(f.svg, ink).mode}`).join(' ');
  const wantInk = ['brand-filippa-k', 'store-nordic-nest', 'store-royal-design'];
  const inkOk = files.every((f) => (prepareLogo(f.svg, ink).mode === 'ink') === wantInk.includes(f.slug));
  report(inkOk, 'regel 4: de vita logotyperna ritas mörka, övriga som de är', modes);
  const cases =
    prepareLogo('<svg><path fill="#E1081E"/></svg>', ink).mode === 'asis' &&
    prepareLogo('<svg><path d="M0 0"/></svg>', ink).mode === 'asis' &&
    prepareLogo('<svg><path fill="#FFF"/><path fill="#FFF"/></svg>', ink).mode === 'ink' &&
    prepareLogo('<svg><path fill="#FFF"/><path fill="#EEEEEE"/></svg>', ink).mode === 'name' &&
    prepareLogo('<svg><path fill="white"/></svg>', ink).xml.includes(ink);
  report(cases, 'regel 4: färg och standardsvart som de är, enfärgat ljust mörkt, flerfärgat ljust som namn');

  const stored = (await pg.query<{ slug: string; logo_url: string }>(`select slug, logo_url from public.organizations where logo_url is not null`)).rows;
  const stale: string[] = [];
  for (const f of files) {
    const url = stored.find((s) => s.slug === f.slug)?.logo_url;
    if (!url) continue;
    const remote = await (await fetch(`${url}?v=${Date.now()}`)).text();
    if (remote.trim() !== f.svg.trim()) stale.push(f.slug);
  }
  report(stale.length === 0, 'Storage har de beskurna filerna (npx tsx scripts/crop-logos.ts --upload)', stale.join(', '));
}
