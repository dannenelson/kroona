// Regelverket för butikslogotyper (brief 118). Rena funktioner, så att samma
// regler gäller överallt (platta och cirkel) och går att kontrollera i Node.
// 1. En ljus platta (`overlay.logoPlateLight`), ingen kant, ingen mörk platta.
// 2–3. Filen är beskuren till sin synliga form (scripts/crop-logos.ts; i Fas 1
//    portalen). Logotypen skalas till samma optiska yta (bredd × höjd) som de
//    andra, inom innerrutan: breda begränsas av bredden, kvadratiska av höjden.
// 4. En enfärgad ljus logotyp ritas i plattans mörka färg; flerfärgade ljusa
//    visas som namn i text. Ingen annan omfärgning.
// 5. Utan logotyp: namnet i text (BrandLogo).

export type LogoBox = { width: number; height: number };

/** Logotypens proportion ur filens viewBox (bredd / höjd), eller undefined. */
export function logoAspect(xml: string): number | undefined {
  const m = /viewBox\s*=\s*"([-\d.\s,]+)"/.exec(xml);
  if (!m) return undefined;
  const [, , w, h] = m[1].trim().split(/[\s,]+/).map(Number);
  return w > 0 && h > 0 ? w / h : undefined;
}

/**
 * Storleken som ger målytan `area` (px²) för proportionen `aspect`, inom
 * innerrutan `inner`. Blir den för bred eller för hög krymps den proportionellt.
 */
export function logoSize(aspect: number, inner: LogoBox, area: number): LogoBox {
  let width = Math.sqrt(area * aspect);
  let height = width / aspect;
  const k = Math.min(1, inner.width / width, inner.height / height);
  width *= k;
  height *= k;
  return { width, height };
}

/** Plattans innerruta och målyta. */
export function plateTarget(width: number, height: number, padX: number, padY: number, areaShare: number) {
  const inner = { width: width - 2 * padX, height: height - 2 * padY };
  return { inner, area: inner.width * inner.height * areaShare };
}

/** Cirkelns innerruta (en kvadrat med `inset` luft per sida) och målyta. */
export function circleTarget(diameter: number, inset: number, areaShare: number) {
  const side = diameter * (1 - 2 * inset);
  return { inner: { width: side, height: side }, area: side * side * areaShare };
}

const NAMED: Record<string, string> = { white: '#ffffff', black: '#000000' };

/** Relativ luminans 0–1 för en färg (#rgb, #rrggbb, white, black), eller undefined. */
function luminance(color: string): number | undefined {
  let c = NAMED[color] ?? color;
  if (/^#[0-9a-f]{3}$/.test(c)) c = `#${c[1]}${c[1]}${c[2]}${c[2]}${c[3]}${c[3]}`;
  if (!/^#[0-9a-f]{6}$/.test(c)) return undefined;
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(c.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Ljus nog att försvinna på den ljusa plattan. */
export const LIGHT_LUMINANCE = 0.7;

export type PreparedLogo = { mode: 'asis' | 'ink' | 'name'; xml: string };

/**
 * Regel 4: en logotyp i en enda färg som är ljus ritas i `ink` (plattans mörka
 * färg); flerfärgade logotyper där alla färger är ljusa visas som namn. Övriga
 * ritas som de är.
 */
export function prepareLogo(xml: string, ink: string): PreparedLogo {
  const pattern = /((?:fill|stroke)\s*[=:]\s*"?\s*)([#a-zA-Z0-9]+)/g;
  const colors = [...new Set([...xml.matchAll(pattern)].map((m) => m[2].toLowerCase()))].filter(
    (c) => c !== 'none' && c !== 'currentcolor' && c !== 'transparent',
  );
  const light = colors.map((c) => (luminance(c) ?? 0) >= LIGHT_LUMINANCE);
  if (colors.length === 0 || !light.every(Boolean)) return { mode: 'asis', xml };
  if (colors.length > 1) return { mode: 'name', xml };
  const only = colors[0];
  return {
    mode: 'ink',
    xml: xml.replace(pattern, (whole, prefix: string, value: string) => (value.toLowerCase() === only ? `${prefix}${ink}` : whole)),
  };
}
