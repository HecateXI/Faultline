/**
 * SVG filter markup for the refraction tier (used as `backdrop-filter: ... url(#id)`, Chromium only).
 *
 * Chain (user-space px, sRGB so the map values are read linearly):
 *   feImage(map g) -> feDisplacementMap(SourceGraphic)                     = refracted backdrop (green)
 *   feImage(map r/b) -> feDisplacementMap -> keep one channel each         = dispersion (rim only)
 *   arithmetic sum of the three channels                                   = refracted colour
 *   feImage(height) -> blur -> feSpecularLighting(distant key light) -> masked by the shape
 *   arithmetic add of the specular glint                                   = lit glass
 * Blur, saturation and brightness stay CSS functions BEFORE the url() in the backdrop-filter list, so the
 * glint is never blurred.
 */
import type { RefractionMaps } from './maps';

export interface FilterLook {
  /** Specular glint on the curved rim (needs maps.heightHref). */
  lighting: boolean;
  /** Key light azimuth (deg, SVG convention: 0 = from +x, clockwise because y points down). 225 = top left. */
  azimuth: number;
  /** Key light elevation (deg). Low (12-18) keeps the flat top dark and lights only the rim. */
  elevation: number;
  /** Glint colour and strength. */
  lightColor: string;
  specular: number;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
const num = (v: number) => (Math.round(v * 1000) / 1000).toString();

export function filterMarkup(id: string, maps: RefractionMaps, look: FilterLook): string {
  const { width: W, height: H } = maps;
  const img = (href: string, result: string) =>
    `<feImage href="${esc(href)}" x="0" y="0" width="${W}" height="${H}" preserveAspectRatio="none" result="${result}"/>`;
  const dispersion = maps.r.href !== maps.g.href;
  let body = '';
  if (dispersion) {
    body += img(maps.r.href, 'mr') + img(maps.g.href, 'mg') + img(maps.b.href, 'mb');
    body += `<feDisplacementMap in="SourceGraphic" in2="mr" scale="${num(maps.r.scale)}" xChannelSelector="R" yChannelSelector="G" result="dr"/>`;
    body += `<feDisplacementMap in="SourceGraphic" in2="mg" scale="${num(maps.g.scale)}" xChannelSelector="R" yChannelSelector="G" result="dg"/>`;
    body += `<feDisplacementMap in="SourceGraphic" in2="mb" scale="${num(maps.b.scale)}" xChannelSelector="R" yChannelSelector="G" result="db"/>`;
    body += `<feColorMatrix in="dr" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="cr"/>`;
    body += `<feColorMatrix in="dg" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="cg"/>`;
    body += `<feColorMatrix in="db" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="cb"/>`;
    body += `<feComposite in="cr" in2="cg" operator="arithmetic" k2="1" k3="1" result="crg"/>`;
    body += `<feComposite in="crg" in2="cb" operator="arithmetic" k2="1" k3="1" result="refr"/>`;
  } else {
    body += img(maps.g.href, 'mg');
    body += `<feDisplacementMap in="SourceGraphic" in2="mg" scale="${num(maps.g.scale)}" xChannelSelector="R" yChannelSelector="G" result="refr"/>`;
  }
  if (look.lighting && maps.heightHref) {
    body += img(maps.heightHref, 'hm');
    body += `<feGaussianBlur in="hm" stdDeviation="1.1" result="hmb"/>`;
    body += `<feSpecularLighting in="hmb" surfaceScale="${num(Math.max(3, maps.bezel * 0.5))}" specularConstant="1.05" specularExponent="18" lighting-color="${esc(look.lightColor)}" result="spec">`
      + `<feDistantLight data-lg-light azimuth="${num(look.azimuth)}" elevation="${num(look.elevation)}"/></feSpecularLighting>`;
    body += `<feComposite in="spec" in2="hm" operator="in" result="glint"/>`;
    body += `<feComposite in="refr" in2="glint" operator="arithmetic" k2="1" k3="${num(look.specular)}"/>`;
  }
  return `<filter id="${id}" x="0" y="0" width="${W}" height="${H}" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" color-interpolation-filters="sRGB">${body}</filter>`;
}
