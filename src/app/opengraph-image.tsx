import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import { BRAND } from '@/lib/brand';

/*
 * The shared Open Graph card: Paper ground, the mark, the promise, and one hairline that breaks and slips
 * at a fault (the site's divider motif). Archivo comes from the self-hosted @fontsource package as WOFF,
 * because the image renderer does not read WOFF2. No claims or numbers on the card.
 */
export const alt = `${BRAND.name}: ${BRAND.tagline}`;
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const fontDir = join(process.cwd(), 'node_modules/@fontsource/archivo/files');
const [heavy, regular] = await Promise.all([
  readFile(join(fontDir, 'archivo-latin-800-normal.woff')),
  readFile(join(fontDir, 'archivo-latin-400-normal.woff')),
]);

const INK = '#131416';
const INK_2 = '#44464b';
const PAPER = '#f2efe9';
const LINE = '#beb7aa';
const BEAM = '#19dcea';

/* Same geometry as src/components/brand/logo.tsx; the right block has slipped along the fault. */
const LEFT = ['2.5,2 18.9,2 17.775,6.5 2.5,6.5', '2.5,11.25 16.587,11.25 15.462,15.75 2.5,15.75', '2.5,20.5 14.275,20.5 13.15,25 2.5,25'];
const RIGHT = ['21.1,2 29.5,2 29.5,6.5 19.975,6.5', '18.788,11.25 29.5,11.25 29.5,15.75 17.663,15.75', '16.475,20.5 29.5,20.5 29.5,25 15.35,25'];

/** Two lines of similar length (the renderer has no text-wrap: balance, so the last word would sit alone). */
function balance(text: string): [string, string] {
  const words = text.split(' ');
  let best: [string, string] = [text, ''];
  let worst = Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ');
    if (Math.max(a.length, b.length) < worst) { worst = Math.max(a.length, b.length); best = [a, b]; }
  }
  return best;
}

export default async function OpenGraphImage() {
  const [l1, l2] = balance(BRAND.tagline);
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: PAPER, color: INK, padding: '64px 80px', fontFamily: 'Archivo' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
          <svg width="56" height="56" viewBox="0 0 32 32" fill={INK}>
            {LEFT.map((p) => <polygon key={p} points={p} />)}
            <g transform="translate(-1.125 4.5)">{RIGHT.map((p) => <polygon key={p} points={p} />)}</g>
          </svg>
          <div style={{ fontSize: 40, fontWeight: 800, letterSpacing: '-0.03em' }}>{BRAND.name}</div>
        </div>

        <div style={{ display: 'flex', flex: 1, alignItems: 'center' }}>
          <div style={{ display: 'flex', flexDirection: 'column', fontSize: 86, fontWeight: 800, lineHeight: 1, letterSpacing: '-0.045em' }}><span>{l1}</span><span>{l2}</span></div>
        </div>

        {/* The fault: rule, crack, slipped rule, and the scanner's beam (an accent fill) standing on the break. */}
        <div style={{ display: 'flex', alignItems: 'flex-start', height: 22, position: 'relative' }}>
          <div style={{ display: 'flex', width: 700, height: 2, background: INK }} />
          <svg width="64" height="22" viewBox="0 0 64 22"><path d="M0 1 H18 L31 9 L35 7.5 L44 21 H64" fill="none" stroke={INK} strokeWidth="2" /></svg>
          <div style={{ display: 'flex', flex: 1, height: 2, marginTop: 20, background: INK }} />
          <div style={{ display: 'flex', position: 'absolute', left: 727, top: -26, width: 6, height: 72, background: BEAM, border: `1px solid ${LINE}` }} />
        </div>
        <div style={{ display: 'flex', marginTop: 30, fontSize: 28, fontWeight: 400, color: INK_2 }}>Evidence of what is broken on your website, on a phone and a desktop.</div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: 'Archivo', data: heavy, style: 'normal', weight: 800 },
        { name: 'Archivo', data: regular, style: 'normal', weight: 400 },
      ],
    },
  );
}
