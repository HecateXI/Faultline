/**
 * Faultline icon set. One grid, one stroke, one voice:
 * - 24 x 24 viewBox, live area 3-21 (1.5 px padding inside the 2 px safe zone for square caps).
 * - 1.5 stroke, square caps, mitre joins, straight segments and 45-degree angles; arcs only where an
 *   object is round. At size 16 the stroke renders at exactly 1 px.
 * - Monochrome (currentColor). Colour comes from the parent text colour, never from the icon.
 * - The fault motif (an offset, a break) appears only where it carries meaning: broken link, business
 *   information that disagrees, fracture (finding).
 * Server-safe (no hooks). Decorative by default (aria-hidden); pass `title` to make an icon meaningful.
 * Lucide may remain for incidental chrome inside the app only; these icons are the visual identity.
 */
import type { ReactNode, SVGProps } from 'react';
import type { Category, Evidence, Severity } from '@/engine/types';
import { cn } from '@/lib/cn';

export type IconProps = Omit<SVGProps<SVGSVGElement>, 'children'> & { size?: number; title?: string };
export type IconComponent = ((props: IconProps) => ReactNode) & { displayName?: string };

function make(name: string, body: ReactNode): IconComponent {
  const C = ({ size = 16, title, className, strokeWidth = 1.5, ...rest }: IconProps) => (
    <svg
      width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth}
      strokeLinecap="square" strokeLinejoin="miter" focusable="false"
      aria-hidden={title ? undefined : true} role={title ? 'img' : undefined}
      className={cn('shrink-0', className)} {...rest}
    >
      {title ? <title>{title}</title> : null}
      {body}
    </svg>
  );
  C.displayName = name;
  return C;
}

/* ---------------------------------------------------------------- categories (the eight questions) */

/** Availability: can people get in at all? An open door. */
export const IconAvailability = make('IconAvailability', <>
  <path d="M6 21V3h12v18" /><path d="M3 21h18" /><path d="M6 3l7 2.2v14.6L6 21" /><path d="M10.5 12v1" />
</>);
/** Links & buttons: does everything lead somewhere? A chain link, broken. */
export const IconLinks = make('IconLinks', <>
  <path d="M8.5 11.5 6 14a2.83 2.83 0 0 0 4 4l2.5-2.5" /><path d="M15.5 12.5 18 10a2.83 2.83 0 0 0-4-4l-2.5 2.5" />
  <path d="M8 3.5v2" /><path d="M3.5 8h2" /><path d="M16 18.5v2" /><path d="M18.5 16h2" />
</>);
/** Customer journeys: can a customer reach you? A route from a start node to a destination. */
export const IconJourneys = make('IconJourneys', <>
  <path d="M3.5 16.5h3v3h-3z" /><path d="M6.5 18H10a3 3 0 0 0 3-3V9a3 3 0 0 1 3-3h1.5" /><path d="M17.5 4h3v4h-3z" />
</>);
/** Mobile experience: a phone. */
export const IconMobile = make('IconMobile', <>
  <path d="M7 3h10v18H7z" /><path d="M11 18h2" />
</>);
/** Speed: a gauge. */
export const IconSpeed = make('IconSpeed', <>
  <path d="M4.5 18A8 8 0 1 1 19.5 18" /><path d="M12 14.5l4-4.5" /><path d="M12 6.5v1.5" /><path d="M6.4 9.1l1 .9" /><path d="M17.6 9.1l-1 .9" />
</>);
/** Business information: two pages that disagree (the second line slipped). */
export const IconConsistency = make('IconConsistency', <>
  <path d="M3 4h7.5v16H3z" /><path d="M13.5 4H21v16h-7.5z" />
  <path d="M5.5 8.5h2.5" /><path d="M16 8.5h2.5" /><path d="M5.5 12.5h2.5" /><path d="M16 15h2.5" />
</>);
/** Accessibility: a person, arms open. */
export const IconAccessibility = make('IconAccessibility', <>
  <path d="M11 4h2v2h-2z" /><path d="M5 9l7 1.5L19 9" /><path d="M12 10.5V14" /><path d="M12 14l-3 6.5" /><path d="M12 14l3 6.5" />
</>);
/** Errors: a window with something visibly failing. */
export const IconErrors = make('IconErrors', <>
  <path d="M3 4h18v16H3z" /><path d="M3 8h18" /><path d="M9.5 11.5l5 5" /><path d="M14.5 11.5l-5 5" />
</>);

/* ---------------------------------------------------------------- evidence kinds */

/** Screenshot with a highlighted region. */
export const IconScreenshot = make('IconScreenshot', <>
  <path d="M3 8V4h4" /><path d="M17 4h4v4" /><path d="M21 16v4h-4" /><path d="M7 20H3v-4" /><path d="M8 9h8v6H8z" />
</>);
/** Quoted text taken from the page. */
export const IconQuote = make('IconQuote', <>
  <path d="M5 4v16" /><path d="M9 7.5h10" /><path d="M9 12h10" /><path d="M9 16.5h6" />
</>);
/** HTTP request and response. */
export const IconHttp = make('IconHttp', <>
  <path d="M4 8.5h14" /><path d="M15 5.5l3 3-3 3" /><path d="M20 15.5H6" /><path d="M9 12.5l-3 3 3 3" />
</>);
/** Browser console message. */
export const IconConsole = make('IconConsole', <>
  <path d="M3 4h18v16H3z" /><path d="M7 9.5l3 2.5-3 2.5" /><path d="M12.5 15h4.5" />
</>);
/** An element on the page (selector). */
export const IconElement = make('IconElement', <>
  <path d="M3 3h13v13H3z" strokeDasharray="2 2" /><path d="M11 11l9 3.2-3.8 1.4L14.8 20z" />
</>);
/** Comparison: the same fact stated differently. */
export const IconComparison = make('IconComparison', <>
  <path d="M4 9h16" /><path d="M4 15h16" /><path d="M15 5L9 19" />
</>);
/** A measurement. */
export const IconMetric = make('IconMetric', <>
  <path d="M3 8h18v8H3z" /><path d="M6.5 8v3" /><path d="M10 8v4.5" /><path d="M13.5 8v3" /><path d="M17 8v4.5" />
</>);

/* ---------------------------------------------------------------- devices */

export const IconPhone = IconMobile;
export const IconDesktop = make('IconDesktop', <>
  <path d="M3 4h18v12H3z" /><path d="M12 16v4" /><path d="M8.5 20h7" />
</>);

/* ---------------------------------------------------------------- certainty and status */

/** Confirmed: observed and evidenced. Solid core. */
export const IconConfirmed = make('IconConfirmed', <>
  <circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3.5" fill="currentColor" stroke="none" />
</>);
/** Suspected: a strong signal that needs a human look. Dashed ring, hollow core. */
export const IconSuspected = make('IconSuspected', <>
  <circle cx="12" cy="12" r="8" strokeDasharray="3.1 2.2" strokeLinecap="butt" /><circle cx="12" cy="12" r="3" />
</>);
/** Not tested: no data. Never a pass, never a fail. */
export const IconUntested = make('IconUntested', <>
  <circle cx="12" cy="12" r="8" strokeDasharray="1.6 2.6" strokeLinecap="butt" /><path d="M9 12h6" />
</>);
export const IconCheck = make('IconCheck', <path d="M5 12.5l4.5 4.5L19 7.5" />);
export const IconPass = IconCheck;
/** A fracture: a finding. */
export const IconFracture = make('IconFracture', <>
  <path d="M3 3h18v18H3z" /><path d="M13.5 3l-3 6.5 3.5 3-3.5 8.5" />
</>);
export const IconWarning = make('IconWarning', <>
  <path d="M12 3.5l9 16H3z" /><path d="M12 10v4" /><path d="M12 16.75v.5" />
</>);
export const IconInfo = make('IconInfo', <>
  <circle cx="12" cy="12" r="8.5" /><path d="M12 11v5.5" /><path d="M12 7.75v.5" />
</>);

/* ---------------------------------------------------------------- product actions */

/** Scan: a beam crossing a frame. */
export const IconScan = make('IconScan', <>
  <path d="M3 8V4h4" /><path d="M17 4h4v4" /><path d="M21 16v4h-4" /><path d="M7 20H3v-4" /><path d="M3 12h18" />
</>);
/** Monitor: a seismograph trace that keeps running. */
export const IconMonitor = make('IconMonitor', <>
  <path d="M3 13h4.5L9 8l2.5 9 2-6 1 2H21" />
</>);
/** History: counter-clockwise clock. */
export const IconHistory = make('IconHistory', <>
  <path d="M4 12a8 8 0 1 0 2.34-5.66" /><path d="M6.3 2.8v3.6h3.6" /><path d="M12 8v4.25l3 2" />
</>);
/** Re-scan / refresh: clockwise. */
export const IconRescan = make('IconRescan', <>
  <path d="M20 12a8 8 0 1 1-2.34-5.66" /><path d="M17.7 2.8v3.6h-3.6" />
</>);
export const IconShare = make('IconShare', <>
  <path d="M12 15V3.5" /><path d="M7.5 8L12 3.5 16.5 8" /><path d="M4 13v7h16v-7" />
</>);
export const IconExport = make('IconExport', <>
  <path d="M12 3.5V15" /><path d="M7.5 10.5L12 15l4.5-4.5" /><path d="M4 13v7h16v-7" />
</>);
export const IconExternal = make('IconExternal', <>
  <path d="M10 4H4v16h16v-6" /><path d="M14 4h6v6" /><path d="M20 4l-9 9" />
</>);
/** Settings: two sliders (precise, not a cog). */
export const IconSettings = make('IconSettings', <>
  <path d="M4 7h9" /><path d="M18 7h2" /><path d="M15.5 4.5v5" /><path d="M4 17h2" /><path d="M11 17h9" /><path d="M8.5 14.5v5" />
</>);
export const IconPage = make('IconPage', <>
  <path d="M5 3h9l5 5v13H5z" /><path d="M14 3v5h5" />
</>);
export const IconGlobe = make('IconGlobe', <>
  <circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17" /><path d="M12 3.5c2.4 2.4 3.5 5.2 3.5 8.5s-1.1 6.1-3.5 8.5c-2.4-2.4-3.5-5.2-3.5-8.5s1.1-6.1 3.5-8.5z" />
</>);
export const IconBell = make('IconBell', <>
  <path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z" /><path d="M10 21h4" />
</>);
export const IconLock = make('IconLock', <>
  <path d="M5 11h14v9H5z" /><path d="M8 11V8a4 4 0 0 1 8 0v3" />
</>);
export const IconCalendar = make('IconCalendar', <>
  <path d="M4 5h16v15H4z" /><path d="M4 9.5h16" /><path d="M8.5 3v4" /><path d="M15.5 3v4" />
</>);
export const IconCopy = make('IconCopy', <>
  <path d="M8 8h12v12H8z" /><path d="M16 8V4H4v12h4" />
</>);
export const IconSearch = make('IconSearch', <>
  <circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5 20 20" />
</>);
export const IconFilter = make('IconFilter', <>
  <path d="M4 6h16" /><path d="M7 12h10" /><path d="M10 18h4" />
</>);

/* ---------------------------------------------------------------- chrome */

export const IconArrowRight = make('IconArrowRight', <><path d="M4 12h15.5" /><path d="M14 6.5l5.5 5.5-5.5 5.5" /></>);
export const IconArrowUpRight = make('IconArrowUpRight', <><path d="M7 17L17 7" /><path d="M8 7h9v9" /></>);
export const IconChevronDown = make('IconChevronDown', <path d="M6 9.5l6 6 6-6" />);
export const IconChevronRight = make('IconChevronRight', <path d="M9.5 6l6 6-6 6" />);
export const IconClose = make('IconClose', <><path d="M6 6l12 12" /><path d="M18 6L6 18" /></>);
export const IconPlus = make('IconPlus', <><path d="M12 5v14" /><path d="M5 12h14" /></>);
export const IconMenu = make('IconMenu', <><path d="M4 9h16" /><path d="M4 15h16" /></>);
export const IconSun = make('IconSun', <>
  <circle cx="12" cy="12" r="3.75" />
  <path d="M12 3v1.5" /><path d="M12 19.5V21" /><path d="M3 12h1.5" /><path d="M19.5 12H21" />
  <path d="M5.6 5.6l1.1 1.1" /><path d="M17.3 17.3l1.1 1.1" /><path d="M5.6 18.4l1.1-1.1" /><path d="M17.3 6.7l1.1-1.1" />
</>);
export const IconMoon = make('IconMoon', <path d="M19.5 14.5A7.5 7.5 0 1 1 9.5 4.5a6 6 0 0 0 10 10z" />);

/* ---------------------------------------------------------------- severity */

const SEV_LEVEL: Record<Severity, number> = { low: 1, medium: 2, high: 3, critical: 4 };
/**
 * Severity as amplitude: 1-4 bars of rising height, like a seismograph reading. Readable without colour.
 * Filled bars use currentColor; empty bars use currentColor at 22 % opacity.
 */
export function IconSeverity({ severity, size = 16, className, title }: { severity: Severity; size?: number; className?: string; title?: string }) {
  const level = SEV_LEVEL[severity];
  const bars = [{ x: 3.5, h: 6 }, { x: 8.5, h: 10 }, { x: 13.5, h: 14 }, { x: 18.5, h: 18 }];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" focusable="false" aria-hidden={title ? undefined : true} role={title ? 'img' : undefined} className={cn('shrink-0', className)}>
      {title ? <title>{title}</title> : null}
      {bars.map((b, i) => <rect key={i} x={b.x} y={21 - b.h} width="3" height={b.h} opacity={i < level ? 1 : 0.22} />)}
    </svg>
  );
}

/* ---------------------------------------------------------------- lookups */

export const CATEGORY_ICON: Record<Category, IconComponent> = {
  availability: IconAvailability, navigation: IconLinks, journeys: IconJourneys, mobile: IconMobile,
  performance: IconSpeed, consistency: IconConsistency, accessibility: IconAccessibility, errors: IconErrors,
};
export const EVIDENCE_ICON: Record<Evidence['kind'], IconComponent> = {
  screenshot: IconScreenshot, text: IconQuote, http: IconHttp, console: IconConsole, element: IconElement, comparison: IconComparison, metric: IconMetric,
};

/** Every icon, for the style guide and audits. */
export const ALL_ICONS: Record<string, IconComponent> = {
  IconAvailability, IconLinks, IconJourneys, IconMobile, IconSpeed, IconConsistency, IconAccessibility, IconErrors,
  IconScreenshot, IconQuote, IconHttp, IconConsole, IconElement, IconComparison, IconMetric,
  IconDesktop, IconConfirmed, IconSuspected, IconUntested, IconCheck, IconFracture, IconWarning, IconInfo,
  IconScan, IconMonitor, IconHistory, IconRescan, IconShare, IconExport, IconExternal, IconSettings, IconPage, IconGlobe,
  IconBell, IconLock, IconCalendar, IconCopy, IconSearch, IconFilter,
  IconArrowRight, IconArrowUpRight, IconChevronDown, IconChevronRight, IconClose, IconPlus, IconMenu, IconSun, IconMoon,
};
