import { getStatusLabel } from '@/utils/format';

const CORE = { x: 280, y: 210 };

const NODES = [
  { x: 430, y: 112, incident: true },
  { x: 132, y: 104 },
  { x: 84, y: 214 },
  { x: 126, y: 326 },
  { x: 232, y: 358 },
  { x: 352, y: 344 },
  { x: 444, y: 270 },
  { x: 476, y: 184 },
  { x: 332, y: 68 },
  { x: 190, y: 52 },
];

const OUTER_LINKS = [
  [1, 2],
  [3, 4],
  [5, 6],
  [7, 8],
  [9, 1],
];

const STAGE_COLORS = {
  reported: 'var(--network-incident-amber)',
  investigating: 'var(--primary)',
  monitoring: 'var(--cyan)',
  resolved: 'var(--network-incident-green)',
};

export default function NetworkSvgFallback({ stage, loading = false }) {
  const incidentColor = STAGE_COLORS[stage] ?? STAGE_COLORS.reported;
  const stageLabel = getStatusLabel(stage);

  return (
    <div className="flex h-full w-full items-center justify-center">
      <svg
        viewBox="0 0 560 420"
        className="h-full w-full"
        role="img"
        aria-label={`Illustration of a service network with one incident node in the ${stageLabel} stage${
          loading ? ' (static fallback while the interactive view loads)' : ''
        }`}
      >
        <title>{`IncidentFlow service network illustration — ${stageLabel}`}</title>

        <g opacity="0.9">
          {NODES.map((node, index) => (
            <g key={`core-link-${index}`}>
              <line
                x1={CORE.x}
                y1={CORE.y}
                x2={node.x}
                y2={node.y}
                stroke={node.incident ? incidentColor : 'var(--cyan)'}
                strokeWidth="1"
                opacity={node.incident ? 0.34 : 0.2}
              />
              <line
                x1={CORE.x}
                y1={CORE.y}
                x2={node.x}
                y2={node.y}
                stroke={node.incident ? incidentColor : 'var(--cyan)'}
                strokeWidth="1.4"
                strokeLinecap="round"
                opacity={node.incident ? 0.85 : 0.55}
                className="network-signal-path"
                style={{ animationDelay: `${index * -0.45}s` }}
              />
            </g>
          ))}

          {OUTER_LINKS.map(([startIndex, endIndex]) => {
            const start = NODES[startIndex];
            const end = NODES[endIndex];
            const controlX = (start.x + end.x) / 2;
            const controlY = (start.y + end.y) / 2 - 24;
            return (
              <path
                key={`outer-link-${startIndex}-${endIndex}`}
                d={`M ${start.x} ${start.y} Q ${controlX} ${controlY} ${end.x} ${end.y}`}
                fill="none"
                stroke="var(--primary)"
                strokeWidth="1"
                opacity="0.25"
              />
            );
          })}
        </g>

        {/* Faceted core */}
        <g>
          <polygon
            points="280,142 328,170 328,250 280,278 232,250 232,170"
            fill="var(--primary)"
            opacity="0.94"
          />
          <polygon points="280,142 328,170 280,210 232,170" fill="var(--cyan)" opacity="0.16" />
          <polygon
            points="280,210 328,170 328,250 280,278"
            fill="var(--background)"
            opacity="0.28"
          />
          <polygon
            points="232,210 280,210 280,278 232,250"
            fill="var(--background)"
            opacity="0.16"
          />
          <g
            fill="none"
            stroke="var(--cyan)"
            strokeWidth="1.1"
            strokeLinejoin="round"
            opacity="0.8"
          >
            <polygon points="280,142 328,170 328,250 280,278 232,250 232,170" />
            <path d="M280 142 L280 210 L328 170 M280 210 L232 170 M280 210 L280 278 M232 250 L280 210 L328 250" />
          </g>
          <circle cx="280" cy="210" r="5" fill="var(--cyan)" opacity="0.9" />
        </g>

        {NODES.map((node, index) => {
          const color = node.incident ? incidentColor : 'var(--cyan)';
          const radius = node.incident ? 20 : 13;
          return (
            <g key={`node-${index}`}>
              {node.incident ? (
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={radius + 13}
                  fill="none"
                  stroke={color}
                  strokeWidth="1.2"
                  opacity="0.45"
                  className="network-incident-pulse"
                />
              ) : null}
              <circle
                cx={node.x}
                cy={node.y}
                r={radius}
                fill="var(--surface)"
                stroke={color}
                strokeWidth={node.incident ? 2 : 1.2}
                opacity={node.incident ? 1 : 0.78}
              />
              <polygon
                points={`${node.x},${node.y - radius * 0.48} ${node.x + radius * 0.48},${node.y} ${node.x},${node.y + radius * 0.48} ${node.x - radius * 0.48},${node.y}`}
                fill={color}
                opacity={node.incident ? 0.95 : 0.72}
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}
