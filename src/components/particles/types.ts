/**
 * Particle engine contracts. Type-only and three-free: React components, page code and the director import
 * these without loading WebGL. Full documentation: ./README.md. Art direction: docs/LIQUID_AURORA.md (section 8).
 */

/**
 * Formations (targets the simulated particles are pulled toward). All are procedural except `symbol`, `site`,
 * `layers` and `text`, which are sampled on the CPU into a data texture once per particle count.
 *
 * - `waves`     silk of fine threads in 3 sheets, undulating like aurora curtains (idle hero)
 * - `streams`   seven braided ribbons flowing through space, joined by thin bridges
 * - `fracture`  a digital surface (grid of threads) split into offset plates along a fault, hairline cracks
 * - `orbit`     inclined rings around a bright core, an armillary instrument
 * - `lattice`   a spherified cubic lattice: the hidden geometry (also revealed locally under the pointer)
 * - `symbol`    the Nullora mark (ring + aurora ribbon), from `sampleSymbol`
 * - `site`      a website: points on the boxes, text lines and media of a DOM element (or a generic layout)
 * - `layers`    the same website separated into floating planes (content, links, media, frame)
 * - `graph`     the scan's diagnostic lattice: real pages as nodes joined by streams (addNode / addLink)
 * - `timeline`  a monitoring river with daily nodes
 * - `fragments` evidence fragments: floating card outlines with content lines
 * - `text`      glyph points of a short string (characters emerging from the field)
 * - `scatter`   a soft deep cloud (entry, drain)
 */
export type FormationName =
  | 'waves' | 'streams' | 'fracture' | 'orbit' | 'lattice' | 'symbol' | 'site' | 'layers'
  | 'graph' | 'timeline' | 'fragments' | 'text' | 'scatter';

export const FORMATIONS: readonly FormationName[] = [
  'waves', 'streams', 'fracture', 'orbit', 'lattice', 'symbol', 'site', 'layers', 'graph', 'timeline', 'fragments', 'text', 'scatter',
];

/** GLSL ids (keep in sync with shaders.ts). */
export const FORMATION_ID: Record<FormationName, number> = {
  waves: 0, streams: 1, fracture: 2, orbit: 3, lattice: 4, symbol: 5, site: 6, layers: 7, graph: 8, timeline: 9, fragments: 10, text: 11, scatter: 12,
};

/** Formations whose targets come from a CPU-built data texture. */
export const DATA_FORMATIONS: ReadonlySet<FormationName> = new Set<FormationName>(['symbol', 'site', 'layers', 'text']);

/** How the per-particle delay of a morph is ordered: random (organic), a left-to-right sweep, or from the centre out. */
export type MorphOrder = 'random' | 'sweep' | 'radial';

export interface FormationOptions {
  /** Morph duration in seconds (default 2.4). 0 = jump (still springs into place). */
  duration?: number;
  /** 0..1: how staggered particles leave (default 0.55). */
  spread?: number;
  order?: MorphOrder;
  /** Placement inside the anchor in world units (the anchor's height spans -1..1). Default [0, 0]. */
  offset?: [number, number];
  /** Scale of the formation (default 1; `symbol`/`text` fit the anchor by default). */
  scale?: number;
  /** `site`/`layers`: the element whose boxes, text lines and media become the formation. Omit for a generic page. */
  element?: Element | null;
  /** `layers`: separation 0..1 (default 1). Scrub it with setLayerSeparation for scroll scenes. */
  separation?: number;
  /** `text`: the string (render brand text from BRAND.name). */
  text?: string;
  /** `text`: CSS font weight (default 560). */
  weight?: number;
}

export type Severity = 'critical' | 'high' | 'medium' | 'low';
export type Certainty = 'confirmed' | 'suspected';

/** A region in viewport CSS px, an element (tracked live) or a graph node. */
export type Region = { x: number; y: number; width: number; height: number } | Element | { node: string };

export interface GraphNodeInput {
  /** Stable id (default: the URL). */
  id?: string;
  /** Real page URL (shown by page code as a text label; never rendered as HTML). */
  url?: string;
  /** Parent node id. Default: the node with the longest matching URL path prefix, else the root. */
  parent?: string | null;
  /** Visual weight 0.5..2 (default 1). */
  weight?: number;
}

export interface GraphNodeView {
  id: string;
  url: string | null;
  parent: string | null;
  /** Viewport CSS px of the node centre (updated every rendered frame), and whether it is on screen. */
  x: number;
  y: number;
  visible: boolean;
  severity: Severity | null;
  certainty: Certainty | null;
}

/** Live numbers for QA (lab, styleguide). */
export interface ParticleStats {
  count: number;
  textureSize: [number, number];
  precision: 'float' | 'half' | 'none';
  /** Smoothed JS ms per frame of this layer (update + render submission). */
  jsMs: number;
  /** Draw calls this layer issued last frame (sim + colour + glow). */
  calls: number;
  /** Points drawn last frame (colour + glow passes). */
  points: number;
  from: FormationName;
  to: FormationName;
  morph: number;
  tier: string;
  /** Data textures built so far and the last build time (ms). */
  dataBuilds: number;
  lastBuildMs: number;
}
