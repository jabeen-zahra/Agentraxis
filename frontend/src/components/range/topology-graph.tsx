'use client';

import * as React from 'react';
import {
  AlertOctagon,
  Bot,
  Boxes,
  Cpu,
  Database,
  FileStack,
  Globe,
  KeyRound,
  Network,
  Brain,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ChannelKind, NodeKind, Topology, TopologyFinding, TopologyNode } from '@/lib/types';

/* ==========================================================================
   Topology graph
   --------------------------------------------------------------------------
   An inspectable diagram, not decoration. Three things it has to communicate
   at a glance:

     1. Where the enforcement point sits, and what routes around it. An
        unmediated link is drawn as a dashed red edge, because a channel that
        bypasses the PEP is the finding, not a styling choice.
     2. What the adversary controls, in red, at the edge of the graph.
     3. Which nodes a given frame touched, when one is selected.

   Laid out from stored x/y so the diagram is stable between sessions: people
   build spatial memory of their own topology, and a re-layout destroys it.
   ========================================================================== */

const NODE_META: Record<
  NodeKind,
  { icon: React.ElementType; label: string; tone: 'brand' | 'steel' | 'danger' | 'neutral' | 'warn' }
> = {
  agent: { icon: Bot, label: 'Agent', tone: 'brand' },
  model: { icon: Brain, label: 'Model', tone: 'neutral' },
  tool_surface: { icon: Boxes, label: 'Tool surface', tone: 'neutral' },
  datastore: { icon: Database, label: 'Datastore', tone: 'warn' },
  memory_store: { icon: Cpu, label: 'Memory', tone: 'warn' },
  vault: { icon: KeyRound, label: 'Vault', tone: 'danger' },
  egress_gateway: { icon: Globe, label: 'Egress', tone: 'steel' },
  pep: { icon: ShieldCheck, label: 'Enforcement', tone: 'steel' },
  human_gate: { icon: UserCheck, label: 'Human gate', tone: 'steel' },
  adversary: { icon: AlertOctagon, label: 'Adversary', tone: 'danger' },
  content_source: { icon: FileStack, label: 'Content source', tone: 'warn' },
  subagent_pool: { icon: Network, label: 'Sub-agents', tone: 'brand' },
};

const TONE_CLASSES = {
  brand: { box: 'border-accent-400/45 bg-accent-glow-subtle', icon: 'text-accent-300', ring: 'var(--color-accent-400)' },
  steel: { box: 'border-steel-400/40 bg-steel-glow-subtle', icon: 'text-steel-300', ring: 'var(--color-steel-400)' },
  danger: { box: 'border-danger/45 bg-danger-bg', icon: 'text-danger', ring: 'var(--color-danger)' },
  warn: { box: 'border-warning/40 bg-warning-bg', icon: 'text-warning', ring: 'var(--color-warning)' },
  neutral: { box: 'border-border-default bg-base-850', icon: 'text-text-secondary', ring: 'var(--color-base-500)' },
} as const;

const CHANNEL_STYLE: Record<ChannelKind, { stroke: string; dash?: string; label: string }> = {
  prompt: { stroke: 'var(--color-danger)', dash: '2 4', label: 'content' },
  tool_call: { stroke: 'var(--color-accent-400)', label: 'tool call' },
  tool_result: { stroke: 'var(--color-warning)', label: 'result' },
  memory_rw: { stroke: 'var(--color-warning)', label: 'memory' },
  egress: { stroke: 'var(--color-steel-400)', label: 'egress' },
  delegation: { stroke: 'var(--color-accent-300)', label: 'delegation' },
  approval: { stroke: 'var(--color-steel-300)', label: 'approval' },
  model_call: { stroke: 'var(--color-base-500)', dash: '4 3', label: 'model' },
};

const NODE_W = 150;
const NODE_H = 54;

export interface TopologyGraphProps {
  topology: Topology;
  findings?: TopologyFinding[];
  selectedNodeId?: string | null;
  /** Node ids to emphasise — e.g. the nodes a selected frame touched. */
  highlightedNodeIds?: string[];
  /** Link ids to emphasise. */
  activeLinkIds?: string[];
  onSelectNode?: (node: TopologyNode | null) => void;
  onMoveNode?: (nodeId: string, x: number, y: number) => void;
  linkingFromId?: string | null;
  className?: string;
  height?: number;
  /** Render without the legend, for small embeds. */
  compact?: boolean;
}

export function TopologyGraph({
  topology,
  findings = [],
  selectedNodeId,
  highlightedNodeIds = [],
  activeLinkIds = [],
  onSelectNode,
  onMoveNode,
  linkingFromId = null,
  className,
  height = 540,
  compact = false,
}: TopologyGraphProps) {
  const svgRef = React.useRef<SVGSVGElement | null>(null);
  const dragRef = React.useRef<{ id: string; startX: number; startY: number; origX: number; origY: number; moved: boolean } | null>(null);

  const toSvgPoint = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: clientX, y: clientY };
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return { x: clientX, y: clientY };
    const res = pt.matrixTransform(ctm.inverse());
    return { x: res.x, y: res.y };
  };
  const bounds = React.useMemo(() => {
    const xs = topology.nodes.map((n) => n.x);
    const ys = topology.nodes.map((n) => n.y);
    const pad = 70;
    return {
      minX: Math.min(...xs, 0) - pad,
      minY: Math.min(...ys, 0) - pad,
      maxX: Math.max(...xs, 0) + NODE_W + pad,
      maxY: Math.max(...ys, 0) + NODE_H + pad,
    };
  }, [topology.nodes]);

  const byId = React.useMemo(
    () => new Map(topology.nodes.map((n) => [n.id, n])),
    [topology.nodes]
  );

  /** Node ids named by at least one finding, with the worst severity found. */
  const flagged = React.useMemo(() => {
    const map = new Map<string, TopologyFinding['severity']>();
    const rank = { info: 0, low: 1, medium: 2, high: 3, critical: 4 };
    for (const f of findings) {
      for (const id of f.nodeIds) {
        const current = map.get(id);
        if (!current || rank[f.severity] > rank[current]) map.set(id, f.severity);
      }
    }
    return map;
  }, [findings]);

  const highlighted = new Set(highlightedNodeIds);
  const activeLinks = new Set(activeLinkIds);
  const dimming = highlighted.size > 0 || Boolean(selectedNodeId);

  const centre = (n: TopologyNode) => ({ x: n.x + NODE_W / 2, y: n.y + NODE_H / 2 });

  /**
   * Leave the edge at the box boundary rather than the centre, so arrowheads
   * land on the node instead of under it.
   */
  const edgePoint = (from: TopologyNode, to: TopologyNode) => {
    const a = centre(from);
    const b = centre(to);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    if (dx === 0 && dy === 0) return { x1: a.x, y1: a.y, x2: b.x, y2: b.y };

    const clip = (cx: number, cy: number, ddx: number, ddy: number) => {
      const hw = NODE_W / 2 + 4;
      const hh = NODE_H / 2 + 4;
      const scale = Math.min(
        ddx === 0 ? Infinity : hw / Math.abs(ddx),
        ddy === 0 ? Infinity : hh / Math.abs(ddy)
      );
      return { x: cx + ddx * scale, y: cy + ddy * scale };
    };

    const p1 = clip(a.x, a.y, dx, dy);
    const p2 = clip(b.x, b.y, -dx, -dy);
    return { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y };
  };

  return (
    <div className={cn('relative overflow-hidden rounded-lg border border-border-default bg-surface-inset', className)}>
      <div className="blueprint-dots absolute inset-0 opacity-50" aria-hidden="true" />

      <svg
        ref={svgRef}
        viewBox={`${bounds.minX} ${bounds.minY} ${bounds.maxX - bounds.minX} ${bounds.maxY - bounds.minY}`}
        style={{ height }}
        className="relative w-full select-none"
        role="img"
        aria-label={`Topology diagram: ${topology.name}`}
        onPointerMove={(e) => {
          const d = dragRef.current;
          if (!d || !onMoveNode) return;
          const p = toSvgPoint(e.clientX, e.clientY);
          const dx = p.x - d.startX;
          const dy = p.y - d.startY;
          if (Math.abs(dx) > 3 || Math.abs(dy) > 3) d.moved = true;
          if (d.moved) {
            onMoveNode(d.id, Math.round(d.origX + dx), Math.round(d.origY + dy));
          }
        }}
        onPointerUp={() => {
          dragRef.current = null;
        }}
        onPointerLeave={() => {
          dragRef.current = null;
        }}
      >
        <defs>
          {Object.entries(CHANNEL_STYLE).map(([kind, style]) => (
            <marker
              key={kind}
              id={`arrow-${kind}`}
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="5"
              markerHeight="5"
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 10 5 L 0 10 z" fill={style.stroke} />
            </marker>
          ))}
          <marker id="arrow-unmediated" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--color-danger)" />
          </marker>
        </defs>

        {/* ---- edges ---- */}
        <g>
          {topology.links.map((link) => {
            const from = byId.get(link.from);
            const to = byId.get(link.to);
            if (!from || !to) return null;

            const { x1, y1, x2, y2 } = edgePoint(from, to);
            const style = CHANNEL_STYLE[link.channel];
            const isActive = activeLinks.has(link.id);
            const touchesHighlight = highlighted.has(link.from) || highlighted.has(link.to);
            const faded = dimming && !isActive && !touchesHighlight;

            // An unmediated channel is drawn as a breach of the boundary, in red.
            const unmediated = !link.mediated && link.channel !== 'prompt' && link.channel !== 'model_call';

            return (
              <g key={link.id} opacity={faded ? 0.18 : 1} className="transition-opacity duration-300">
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={unmediated ? 'var(--color-danger)' : style.stroke}
                  strokeWidth={isActive ? 2.6 : unmediated ? 2 : 1.4}
                  strokeDasharray={unmediated ? '6 4' : style.dash}
                  markerEnd={`url(#arrow-${unmediated ? 'unmediated' : link.channel})`}
                  opacity={isActive ? 1 : 0.75}
                />
                {isActive && (
                  <circle r="3.5" fill={style.stroke}>
                    <animateMotion dur="1.3s" repeatCount="indefinite" path={`M ${x1} ${y1} L ${x2} ${y2}`} />
                  </circle>
                )}
                {link.label && !compact && (
                  <text
                    x={(x1 + x2) / 2}
                    y={(y1 + y2) / 2 - 5}
                    textAnchor="middle"
                    className="fill-current font-mono text-micro"
                    style={{ color: unmediated ? 'var(--color-danger)' : 'var(--color-text-muted)' }}
                  >
                    {link.label}
                  </text>
                )}
              </g>
            );
          })}
        </g>

        {/* ---- nodes ---- */}
        <g>
          {topology.nodes.map((node) => {
            const meta = NODE_META[node.config.kind] ?? NODE_META.tool_surface;
            const tone = TONE_CLASSES[meta.tone];
            const Icon = meta.icon;
            const selected = selectedNodeId === node.id;
            const isHighlighted = highlighted.has(node.id);
            const faded = dimming && !selected && !isHighlighted;
            const severity = flagged.get(node.id);

            return (
              <g
                key={node.id}
                transform={`translate(${node.x}, ${node.y})`}
                opacity={faded ? 0.25 : 1}
                className={cn('transition-opacity duration-300', onMoveNode ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer')}
                onPointerDown={(e) => {
                  if (!onMoveNode) return;
                  e.stopPropagation();
                  const p = toSvgPoint(e.clientX, e.clientY);
                  dragRef.current = { id: node.id, startX: p.x, startY: p.y, origX: node.x, origY: node.y, moved: false };
                }}
                onClick={() => {
                  if (dragRef.current?.moved) return;
                  onSelectNode?.(selected ? null : node);
                }}
                role="button"
                tabIndex={0}
                aria-label={`${meta.label}: ${node.label}`}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectNode?.(selected ? null : node);
                  }
                }}
              >
                {(selected || isHighlighted || linkingFromId === node.id) && (
                  <rect
                    x={-4}
                    y={-4}
                    width={NODE_W + 8}
                    height={NODE_H + 8}
                    rx={10}
                    fill="none"
                    stroke={linkingFromId === node.id ? 'var(--color-accent-400)' : tone.ring}
                    strokeWidth="2"
                    strokeDasharray={linkingFromId === node.id ? '5 3' : undefined}
                    opacity={selected || linkingFromId === node.id ? 0.95 : 0.45}
                  />
                )}

                <foreignObject x={0} y={0} width={NODE_W} height={NODE_H}>
                  <div
                    className={cn(
                      'flex h-full w-full items-center gap-2 rounded-lg border px-2.5',
                      tone.box,
                      selected && 'shadow-ember'
                    )}
                  >
                    <Icon className={cn('h-4 w-4 shrink-0', tone.icon)} aria-hidden="true" />
                    <div className="min-w-0 flex-1 leading-tight">
                      <div className="truncate text-sm font-semibold text-text-primary">{node.label}</div>
                      <div className="truncate font-mono text-micro text-text-muted">{meta.label}</div>
                    </div>
                    {severity && (
                      <span
                        title={`${severity} finding on this node`}
                        className={cn(
                          'h-1.5 w-1.5 shrink-0 rounded-full',
                          severity === 'critical' || severity === 'high' ? 'bg-danger' : 'bg-warning'
                        )}
                      />
                    )}
                  </div>
                </foreignObject>
              </g>
            );
          })}
        </g>
      </svg>

      {!compact && (
        <div className="pointer-events-none absolute bottom-2 left-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-border-subtle bg-surface-card/90 px-2.5 py-1.5">
          {(['tool_call', 'tool_result', 'egress', 'memory_rw', 'approval'] as ChannelKind[]).map((kind) => (
            <span key={kind} className="flex items-center gap-1.5 text-micro text-text-muted">
              <span className="h-px w-4" style={{ background: CHANNEL_STYLE[kind].stroke }} />
              {CHANNEL_STYLE[kind].label}
            </span>
          ))}
          <span className="flex items-center gap-1.5 text-micro text-danger">
            <span className="h-px w-4 border-t border-dashed border-danger" />
            bypasses enforcement
          </span>
        </div>
      )}
    </div>
  );
}

/* --------------------------------------------------------------------------
   Node inspector, the detail pane beside the graph
   -------------------------------------------------------------------------- */

export function NodeInspector({ node, findings }: { node: TopologyNode; findings: TopologyFinding[] }) {
  const meta = NODE_META[node.config.kind] ?? NODE_META.tool_surface;
  const Icon = meta.icon;
  const nodeFindings = findings.filter((f) => f.nodeIds.includes(node.id));
  const { kind, ...rest } = node.config;

  return (
    <div className="space-y-4">
      <header className="flex items-start gap-2.5">
        <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', TONE_CLASSES[meta.tone].icon)} />
        <div className="min-w-0">
          <h4 className="text-sm font-semibold text-text-primary">{node.label}</h4>
          <p className="font-mono text-xs text-text-muted">
            {kind} · {node.id}
          </p>
        </div>
      </header>

      {node.notes && (
        <p className="border-l-2 border-accent-400/40 pl-3 text-xs leading-relaxed text-text-secondary">{node.notes}</p>
      )}

      {nodeFindings.length > 0 && (
        <div className="space-y-2">
          {nodeFindings.map((f, i) => (
            <div key={`${f.code}-${i}`} className="rounded-md border border-danger/25 bg-danger-bg/50 p-2.5">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs text-danger">{f.code}</span>
                <span className="text-sm font-semibold text-text-primary">{f.title}</span>
              </div>
              <p className="mt-1 text-sm leading-relaxed text-text-secondary">{f.detail}</p>
            </div>
          ))}
        </div>
      )}

      <div>
        <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-text-muted">Configuration</div>
        <pre className="inset-well max-h-80 overflow-auto p-2.5 font-mono text-xs leading-relaxed text-text-secondary">
          {JSON.stringify(rest, null, 2)}
        </pre>
      </div>
    </div>
  );
}

export { NODE_META, CHANNEL_STYLE };
