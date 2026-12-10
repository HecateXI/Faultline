import type { CSSProperties, ReactNode } from 'react';
import type { Viewport } from '@/engine/types';
import { cn } from '@/lib/cn';
import { EXAMPLE, NATIVE, PROBLEM_BY_ID, type LayerId, type PageId, type ProblemId } from './example';
import s from './mini-site.module.css';

/**
 * A living miniature of the fictional Northquay Physio website, at the scanner's real viewport sizes
 * (desktop 1366×800, phone 390×844). Pure markup, server- and client-safe. Decorative: always aria-hidden;
 * the meaning is in the surrounding text.
 *
 * Everything is positioned in native CSS px × --u, so the problem rectangles in example.ts match exactly.
 * The site is split into depth layers (page, embed, controls, overlay) that the story pulls apart in 3D.
 */
export interface MiniSiteProps {
  viewport: Viewport;
  page?: PageId;
  /** First-time visitor: the cookie banner is showing (the owner accepted it long ago). */
  visitor?: boolean;
  /** Problems shown in their corrected state ("Preview the fix"). */
  fixed?: readonly ProblemId[];
  /** Phone menu open (needed to see the menu link). */
  menuOpen?: boolean;
  /** Browser status bubble for the hovered menu link (desktop). */
  linkStatus?: boolean;
  /** Outline these problem regions (critical, or pass when fixed). */
  spots?: readonly ProblemId[];
  spotClassName?: string;
  /** Extra content drawn inside each outlined region (the story's fracture marks). */
  spotChildren?: (id: ProblemId) => ReactNode;
  /** Show the part of the overflowing table that sits beyond the phone's screen edge. */
  ghost?: boolean;
  /** Corner radius in native px (phones). */
  radius?: number;
  className?: string;
  style?: CSSProperties;
}

const u = (n: number) => `calc(var(--u) * ${n})`;
const box = (x: number, y: number, w?: number, h?: number): CSSProperties => ({
  left: u(x), top: u(y), ...(w !== undefined ? { width: u(w) } : {}), ...(h !== undefined ? { height: u(h) } : {}),
});
function T({ x, y, w, size, lh, className, children, style }: { x: number; y: number; w?: number; size: number; lh?: number; className?: string; children: ReactNode; style?: CSSProperties }) {
  return <div className={cn(s.abs, className)} style={{ ...box(x, y, w), fontSize: u(size), lineHeight: lh, ...style }}>{children}</div>;
}
function B({ x, y, w, h, className, children, style }: { x: number; y: number; w: number; h: number; className?: string; children?: ReactNode; style?: CSSProperties }) {
  return <div className={cn(s.abs, className)} style={{ ...box(x, y, w, h), ...style }}>{children}</div>;
}

export function MiniSite({ viewport, page = 'home', visitor = false, fixed = [], menuOpen = false, linkStatus = false, spots = [], spotClassName, spotChildren, ghost = false, radius = 0, className, style }: MiniSiteProps) {
  const n = NATIVE[viewport];
  const isFixed = (id: ProblemId) => fixed.includes(id);
  const ctx: Ctx = { viewport, page, visitor, isFixed, menuOpen, linkStatus };
  const spotsByLayer = (layer: LayerId) => spots
    .map((id) => ({ id, spot: PROBLEM_BY_ID[id].spots[viewport] }))
    .filter((x) => x.spot && x.spot.page === page && x.spot.layer === layer)
    .map(({ id, spot }) => {
      const r = spot!.rect;
      // The overflowing table is outlined only up to the screen edge here; the ghost shows the rest.
      const w = id === 'overflow' ? Math.min(r.w, n.w - r.x - 2) : r.w;
      return (
        <B key={id} x={r.x} y={r.y} w={isFixed(id) && id === 'overflow' ? 350 : w} h={r.h} style={{ zIndex: 5 }}>
          <span data-spot={id} className={cn(s.spot, isFixed(id) && s.spotPass, spotClassName)} />
          {spotChildren?.(id)}
        </B>
      );
    });
  const rad = radius ? u(radius) : undefined;
  const layer = (id: LayerId, content: ReactNode, clip = true) => (
    <div data-layer={id} className={cn(s.layer, clip && s.clip, id === 'page' && s.pageLayer)} style={{ borderRadius: rad }}>
      {content}
      {spotsByLayer(id)}
    </div>
  );
  const overflowGhost = ghost && viewport === 'mobile' && page === 'home' && !isFixed('overflow');
  return (
    <div aria-hidden="true" className={cn(s.root, className)} style={{ aspectRatio: `${n.w} / ${n.h}`, ...style }}>
      <div className={s.layers} style={{ ['--nw' as string]: n.w, borderRadius: rad }}>
        {page === 'notfound' ? layer('page', <NotFound viewport={viewport} />) : (
          <>
            {layer('page', <PageContent {...ctx} />)}
            {layer('embed', <EmbedContent {...ctx} />)}
            {layer('controls', <Controls {...ctx} />)}
            {layer('overlay', <Overlay {...ctx} />)}
          </>
        )}
        {overflowGhost && (
          <div data-layer="ghost" className={s.layer}>
            <B x={n.w} y={372} w={100} h={176} className={s.ghost} />
          </div>
        )}
      </div>
    </div>
  );
}

interface Ctx { viewport: Viewport; page: PageId; visitor: boolean; isFixed: (id: ProblemId) => boolean; menuOpen: boolean; linkStatus: boolean }

/* ------------------------------------------------------------------ shared pieces */

function LogoBlock({ viewport }: { viewport: Viewport }) {
  const d = viewport === 'desktop';
  return (
    <>
      <B x={d ? 64 : 20} y={d ? 30 : 21} w={d ? 24 : 20} h={d ? 24 : 20} style={{ background: 'var(--nq-accent)' }} />
      <B x={d ? 72 : 27} y={d ? 38 : 28} w={d ? 16 : 13} h={d ? 16 : 13} style={{ background: 'var(--nq-green)' }} />
      <T x={d ? 100 : 48} y={d ? 28 : 19} size={d ? 26 : 22} className={s.brand}>{d ? 'Northquay Physio' : 'Northquay'}</T>
    </>
  );
}

function Header({ viewport }: { viewport: Viewport }) {
  const d = viewport === 'desktop';
  return (
    <>
      <B x={0} y={0} w={NATIVE[viewport].w} h={d ? 84 : 64} className={s.hairB} />
      <LogoBlock viewport={viewport} />
    </>
  );
}

/** Abstract artwork of the fictional brand (its "hero image"): a sun over moving strata. */
function HeroArt() {
  return (
    <svg viewBox="0 0 542 504" preserveAspectRatio="none" className="absolute inset-0 size-full">
      <rect width="542" height="504" fill="var(--nq-green)" />
      <circle cx="372" cy="190" r="112" fill="var(--nq-accent)" />
      <g fill="none" stroke="var(--nq-bg)" strokeWidth="14" strokeLinecap="round">
        <path d="M-20 330 C 90 280, 170 380, 280 330 S 470 280, 570 320" opacity="0.95" />
        <path d="M-20 380 C 90 330, 170 430, 280 380 S 470 330, 570 370" opacity="0.6" />
        <path d="M-20 430 C 90 380, 170 480, 280 430 S 470 380, 570 420" opacity="0.32" />
      </g>
      <path d="M120 96 l 0 120" stroke="var(--nq-bg)" strokeWidth="6" />
      <circle cx="120" cy="80" r="16" fill="var(--nq-bg)" />
      <path d="M120 130 l -46 40 M120 130 l 52 -26 M120 216 l -34 64 M120 216 l 44 58" stroke="var(--nq-bg)" strokeWidth="6" strokeLinecap="round" />
    </svg>
  );
}

function MapArt() {
  return (
    <svg viewBox="0 0 600 440" preserveAspectRatio="none" className="absolute inset-0 size-full">
      <rect width="600" height="440" fill="#e9e4d6" />
      <path d="M0 300 L600 250 L600 440 L0 440Z" fill="#c9dbe0" />
      <g stroke="#fffdf9" strokeWidth="14" fill="none">
        <path d="M-10 120 L610 90" /><path d="M180 -10 L240 450" /><path d="M420 -10 L380 300" />
      </g>
      <g stroke="#fffdf9" strokeWidth="6" fill="none"><path d="M-10 210 L610 180" /><path d="M90 -10 L120 300" /></g>
      <path d="M300 130 c-26 0 -42 20 -42 40 c0 30 42 70 42 70 s42 -40 42 -70 c0 -20 -16 -40 -42 -40z" fill="var(--nq-accent)" />
      <circle cx="300" cy="170" r="13" fill="#fffdf9" />
    </svg>
  );
}

/* ------------------------------------------------------------------ pages */

function PageContent(c: Ctx) {
  if (c.viewport === 'desktop') {
    if (c.page === 'prices') return <DesktopPrices />;
    if (c.page === 'contact') return <DesktopContact />;
    return <DesktopHome {...c} />;
  }
  if (c.page === 'prices') return <PhonePrices />;
  if (c.page === 'contact') return <PhoneContact />;
  return <PhoneHome {...c} />;
}

function DesktopHome(c: Ctx) {
  const price = c.isFixed('price') ? '€65' : '€55';
  return (
    <>
      <Header viewport="desktop" />
      <T x={64} y={136} size={13} className={s.eyebrow}>Physiotherapy · Harbour district</T>
      <T x={64} y={166} w={660} size={112} className={s.brand}>Move freely again.</T>
      <T x={64} y={394} w={560} size={19} lh={1.45} className={s.muted}>Sports injuries, back pain and recovery after surgery. Appointments usually within the same week.</T>
      <T x={64} y={487} w={400} size={18} className={s.semi}>First appointment from {price}</T>
      <T x={316} y={567} size={16} className={s.semi} style={{ textDecoration: 'underline', textUnderlineOffset: '0.2em' }}>Call the front desk</T>
      <B x={760} y={116} w={542} h={504}><HeroArt /></B>
      <B x={64} y={652} w={1238} h={1} className={s.hairT} />
      {[
        ['Opening hours', 'Mon–Fri 08:00–20:00 · Sat 09:00–13:00'],
        ['Find us', 'Harbourside 12, Northquay'],
        ['Appointments', 'Usually within the same week'],
      ].map(([k, v], i) => (
        <div key={k}>
          <T x={64 + i * 420} y={676} size={12} className={s.eyebrow} style={{ color: 'var(--nq-ink-2)' }}>{k}</T>
          <T x={64 + i * 420} y={700} w={380} size={16} className={s.semi}>{v}</T>
        </div>
      ))}
    </>
  );
}

function DesktopPrices() {
  const rows: Array<[string, string]> = [['Initial assessment (45 min)', '€65'], ['Follow-up (30 min)', '€48'], ['Sports massage (45 min)', '€52'], ['Home visit', 'On request']];
  return (
    <>
      <Header viewport="desktop" />
      <T x={64} y={128} size={96} className={s.brand}>Prices</T>
      <T x={64} y={236} w={700} size={18} className={s.muted}>Every appointment is with a chartered physiotherapist.</T>
      {rows.map(([k, v], i) => (
        <div key={k}>
          <B x={64} y={300 + i * 64} w={760} h={64} className={s.hairB} />
          <T x={64} y={321 + i * 64} size={20} className={s.semi}>{k}</T>
          <T x={724} y={321 + i * 64} w={100} size={20} className={s.semi} style={{ textAlign: 'right' }}>{v}</T>
        </div>
      ))}
      <B x={900} y={300} w={402} h={190} className={s.card} />
      <T x={928} y={328} w={350} size={13} className={s.eyebrow}>Cancellations</T>
      <T x={928} y={356} w={350} size={17} lh={1.45}>Please give 24 hours&apos; notice so someone else can take your place.</T>
    </>
  );
}

function DesktopContact() {
  return (
    <>
      <Header viewport="desktop" />
      <T x={64} y={128} size={96} className={s.brand}>Contact</T>
      <T x={64} y={254} size={13} className={s.eyebrow}>Address</T>
      <T x={64} y={280} w={560} size={22} lh={1.4} className={s.semi}>Harbourside 12<br />Northquay</T>
      <T x={64} y={378} size={13} className={s.eyebrow}>Opening hours</T>
      <T x={64} y={404} w={560} size={18} lh={1.55}>Mon–Fri 08:00–20:00<br />Saturday 09:00–13:00<br />Sunday closed</T>
      <T x={64} y={528} w={520} size={16} className={s.muted}>Book online, or call the front desk during opening hours.</T>
      <T x={700} y={118} size={13} className={s.eyebrow}>Find us</T>
    </>
  );
}

function PhoneHome(c: Ctx) {
  const price = c.isFixed('price') ? '€65' : '€55';
  const fixedTable = c.isFixed('overflow');
  const rows: Array<[string, string, string]> = [['Mon–Fri', '08:00–20:00', 'Walk-in 17:00–19:00'], ['Saturday', '09:00–13:00', 'Appointments only'], ['Sunday', 'Closed', 'Phone line only']];
  return (
    <>
      <Header viewport="mobile" />
      <T x={20} y={88} size={11} className={s.eyebrow}>Physiotherapy · Harbour district</T>
      <T x={20} y={110} w={350} size={58} className={s.brand}>Move freely again.</T>
      <T x={20} y={232} w={340} size={15} lh={1.45} className={s.muted}>Sports injuries, back pain and recovery after surgery. Same-week appointments.</T>
      <T x={20} y={321} w={350} size={15} className={s.semi}>First appointment from {price}</T>
      {fixedTable ? (
        <B x={20} y={372} w={350} h={176} className={s.table}>
          <T x={14} y={12} size={12} className={s.eyebrow} style={{ color: 'var(--nq-ink-2)' }}>Opening hours</T>
          {rows.map(([d, h, w], i) => (
            <div key={d}>
              <T x={14} y={40 + i * 44} size={14} className={s.semi}>{d}</T>
              <T x={128} y={40 + i * 44} size={14}>{h}</T>
              <T x={128} y={60 + i * 44} size={12} className={s.muted}>{w}</T>
            </div>
          ))}
        </B>
      ) : (
        <B x={20} y={372} w={470} h={176} className={s.table}>
          <T x={14} y={12} size={12} className={s.eyebrow} style={{ color: 'var(--nq-ink-2)' }}>Opening hours</T>
          {rows.map(([d, h, w], i) => (
            <div key={d}>
              <B x={0} y={38 + i * 44} w={470} h={1} className={s.hairT} />
              <T x={14} y={51 + i * 44} size={14} className={cn(s.semi, s.cell)}>{d}</T>
              <T x={124} y={51 + i * 44} size={14} className={s.cell}>{h}</T>
              <T x={264} y={51 + i * 44} size={14} className={cn(s.cell, s.muted)}>{w}</T>
            </div>
          ))}
        </B>
      )}
      <T x={20} y={574} size={11} className={s.eyebrow} style={{ color: 'var(--nq-ink-2)' }}>Treatments</T>
      {['Back & neck', 'Sports injury'].map((t, i) => (
        <B key={t} x={20 + i * 181} y={598} w={169} h={150} className={s.card}>
          <B x={14} y={16} w={28} h={28} style={{ background: i ? 'var(--nq-green)' : 'var(--nq-accent)', borderRadius: '50%' }} />
          <T x={14} y={104} w={140} size={17} className={s.semi}>{t}</T>
        </B>
      ))}
    </>
  );
}

function PhonePrices() {
  const rows: Array<[string, string]> = [['Initial assessment', '€65'], ['Follow-up', '€48'], ['Sports massage', '€52']];
  return (
    <>
      <Header viewport="mobile" />
      <T x={20} y={96} size={58} className={s.brand}>Prices</T>
      {rows.map(([k, v], i) => (
        <div key={k}>
          <B x={20} y={190 + i * 60} w={350} h={60} className={s.hairB} />
          <T x={20} y={208 + i * 60} size={16} className={s.semi}>{k}</T>
          <T x={290} y={208 + i * 60} w={80} size={16} className={s.semi} style={{ textAlign: 'right' }}>{v}</T>
        </div>
      ))}
    </>
  );
}

function PhoneContact() {
  return (
    <>
      <Header viewport="mobile" />
      <T x={20} y={96} size={58} className={s.brand}>Contact</T>
      <T x={20} y={176} size={11} className={s.eyebrow}>Address</T>
      <T x={20} y={196} w={350} size={18} lh={1.4} className={s.semi}>Harbourside 12<br />Northquay</T>
      <T x={20} y={272} w={350} size={15} lh={1.55}>Mon–Fri 08:00–20:00<br />Saturday 09:00–13:00</T>
      <T x={20} y={380} size={11} className={s.eyebrow}>Find us</T>
    </>
  );
}

function NotFound({ viewport }: { viewport: Viewport }) {
  const d = viewport === 'desktop';
  return (
    <div className={cn('absolute inset-0', s.plain)}>
      <T x={d ? 16 : 12} y={d ? 20 : 16} size={d ? 32 : 28} style={{ fontWeight: 700 }}>Not Found</T>
      <T x={d ? 16 : 12} y={d ? 74 : 64} w={d ? 900 : 360} size={16} lh={1.4}>The requested URL was not found on this server.</T>
      <B x={d ? 16 : 12} y={d ? 116 : 130} w={d ? 1334 : 366} h={1} style={{ background: '#999' }} />
      <T x={d ? 16 : 12} y={d ? 128 : 142} w={d ? 900 : 360} size={15} style={{ fontStyle: 'italic' }}>Server at {EXAMPLE.host} Port 443</T>
    </div>
  );
}

/* ------------------------------------------------------------------ layers above the page */

function EmbedContent(c: Ctx) {
  if (c.page !== 'contact') return null;
  const r = c.viewport === 'desktop' ? { x: 700, y: 150, w: 602, h: 440 } : { x: 20, y: 404, w: 350, h: 250 };
  return <B {...r} className={c.isFixed('map') ? undefined : s.mapEmpty}>{c.isFixed('map') && <MapArt />}</B>;
}

function Controls(c: Ctx) {
  if (c.viewport === 'desktop') {
    return (
      <>
        <T x={618} y={30} size={16} className={s.navLink}>Treatments &amp; prices</T>
        <T x={856} y={30} size={16} className={s.navLink}>Our team</T>
        <T x={970} y={30} size={16} className={s.navLink}>Contact</T>
        <B x={1158} y={20} w={144} h={44} className={s.btn} style={{ fontSize: u(16) }}>Book now</B>
        {c.page === 'home' && <B x={64} y={548} w={226} h={60} className={s.btn} style={{ fontSize: u(20) }}>Book now</B>}
        {c.linkStatus && (
          <B x={0} y={774} w={360} h={26} className={s.status} style={{ fontSize: u(12), paddingLeft: u(8) }}>
            {EXAMPLE.host}{c.isFixed('link') ? '/prices' : '/treatments'}
          </B>
        )}
      </>
    );
  }
  return (
    <>
      <B x={334} y={14} w={40} h={36}>
        {[0, 1, 2].map((i) => <B key={i} x={8} y={9 + i * 8} w={24} h={2.5} style={{ background: 'var(--nq-ink)' }} />)}
      </B>
      <B x={12} y={772} w={366} h={56} className={s.btn} style={{ fontSize: u(19) }}>Book now</B>
    </>
  );
}

function Overlay(c: Ctx) {
  const parts: ReactNode[] = [];
  if (c.viewport === 'mobile' && c.menuOpen) {
    parts.push(
      <B key="menu" x={0} y={64} w={390} h={780} className={s.menuPanel}>
        {[c.isFixed('link') ? 'Treatments & prices' : 'Treatments & prices', 'Our team', 'Contact', 'Book now'].map((t, i) => (
          <div key={t}>
            <B x={20} y={76 + i * 64} w={350} h={1} className={s.hairB} />
            <T x={20} y={36 + i * 64} size={24} className={s.brand} style={i === 3 ? { color: 'var(--nq-accent)' } : undefined}>{t}</T>
          </div>
        ))}
        <T x={20} y={300} w={350} size={13} className={s.muted}>{c.isFixed('link') ? `${EXAMPLE.host}/prices` : `${EXAMPLE.host}/treatments`}</T>
      </B>,
    );
  }
  if (c.visitor && c.page === 'home') {
    if (c.viewport === 'mobile') {
      parts.push(c.isFixed('cookie') ? (
        <B key="cookie" x={0} y={672} w={390} h={92} className={s.sheet}>
          <T x={20} y={16} w={196} size={13} lh={1.35}>We use cookies to run this site and to count visits.</T>
          <B x={226} y={20} w={72} h={40} className={cn(s.btn, s.btnGreen)} style={{ fontSize: u(13) }}>Accept</B>
          <B x={306} y={20} w={68} h={40} className={cn(s.btn, s.btnOutline)} style={{ fontSize: u(13) }}>Settings</B>
        </B>
      ) : (
        <B key="cookie" x={0} y={540} w={390} h={304} className={s.sheet}>
          <T x={20} y={24} w={350} size={19} className={s.semi}>We value your privacy</T>
          <T x={20} y={58} w={350} size={14} lh={1.45} className={s.muted}>We use cookies to run this site, remember your choices and count visits. You can change your mind at any time.</T>
          <B x={20} y={150} w={170} h={50} className={cn(s.btn, s.btnGreen)} style={{ fontSize: u(15) }}>Accept all</B>
          <B x={200} y={150} w={170} h={50} className={cn(s.btn, s.btnOutline)} style={{ fontSize: u(15) }}>Settings</B>
          <T x={20} y={222} w={350} size={13} className={s.muted} style={{ textDecoration: 'underline' }}>Read our cookie policy</T>
        </B>
      ));
    } else {
      parts.push(
        <B key="cookie" x={24} y={688} w={470} h={92} className={s.sheetDesk}>
          <T x={20} y={18} w={250} size={14} lh={1.4}>We use cookies to run this site and to count visits.</T>
          <B x={282} y={24} w={92} h={44} className={cn(s.btn, s.btnGreen)} style={{ fontSize: u(14) }}>Accept</B>
          <B x={382} y={24} w={70} h={44} className={cn(s.btn, s.btnOutline)} style={{ fontSize: u(14) }}>Settings</B>
        </B>,
      );
    }
  }
  return <>{parts}</>;
}
