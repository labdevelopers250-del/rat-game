import { CAGE_POS, CAR_POS, HOUSE_BOUNDS, NESTS, ROOMS } from '../game/houseData';
import { MapMarker } from '../game/types';

interface FloorPlanMapProps {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  markers: MapMarker[];
  expanded?: boolean;
  onClose?: () => void;
}

export function FloorPlanMap({
  playerX,
  playerZ,
  playerYaw,
  markers,
  expanded = false,
  onClose,
}: FloorPlanMapProps) {
  const width = expanded ? 560 : 210;
  const height = expanded ? 430 : 162;

  const spanX = HOUSE_BOUNDS.maxX - HOUSE_BOUNDS.minX;
  const spanZ = HOUSE_BOUNDS.maxZ - HOUSE_BOUNDS.minZ;
  const padX = 28;
  const padTop = expanded ? 56 : 20;
  const padBottom = 18;
  const innerW = width - padX * 2;
  const innerH = height - padTop - padBottom;

  const mapX = (wx: number) => padX + ((wx - HOUSE_BOUNDS.minX) / spanX) * innerW;
  const mapY = (wz: number) => padTop + ((wz - HOUSE_BOUNDS.minZ) / spanZ) * innerH;

  const px = mapX(playerX);
  const py = mapY(playerZ);
  // Player arrow points along camera forward (-sin(yaw), -cos(yaw))
  const arrowDeg = (Math.atan2(-Math.sin(playerYaw), -Math.cos(playerYaw)) * 180) / Math.PI;
  // Convert atan2(x, y) to SVG rotation where 0 deg points UP (0, -1)
  const svgRot = 180 - arrowDeg;

  const content = (
    <div
      className={`relative select-none rounded-md border-2 border-[#5c3c22] shadow-2xl ${
        expanded ? 'p-4' : 'p-1.5'
      }`}
      style={{
        background: 'linear-gradient(145deg, #f3dfa7 0%, #e4c682 65%, #d1ae68 100%)',
        color: '#2c1e12',
      }}
    >
      {/* Decorative Red & Orange Thumbtacks matching the screenshot */}
      <div
        className="absolute -left-2 -top-2 h-5 w-5 rounded-full border-2 border-[#5a1610] shadow-md"
        style={{ background: 'radial-gradient(circle at 32% 30%, #f05a46, #a9241b)' }}
      />
      <div
        className="absolute -right-2 -top-2 h-5 w-5 rounded-full border-2 border-[#6a2d08] shadow-md"
        style={{ background: 'radial-gradient(circle at 32% 30%, #f59240, #b84c0e)' }}
      />

      {expanded && onClose && (
        <button
          type="button"
          onClick={onClose}
          className="pointer-events-auto absolute right-3 top-2.5 rounded border border-[#5c3c22] bg-[#3b2414] px-2.5 py-0.5 text-xs font-bold tracking-wide text-[#f6e4bc] transition-transform hover:scale-105"
        >
          Close (Tab)
        </button>
      )}

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className={expanded ? 'h-auto w-[min(86vw,520px)]' : 'h-[146px] w-[196px]'}
        role="img"
        aria-label="House Floor Plan"
      >
        {expanded && (
          <text
            x={width / 2}
            y={30}
            textAnchor="middle"
            fill="#2c1e12"
            fontFamily="Georgia, serif"
            fontWeight="700"
            fontSize="24"
          >
            Floor plan
          </text>
        )}

        {/* Muddy Yard & Parked Car outside Entrance */}
        <g>
          <rect
            x={mapX(2.3)}
            y={mapY(-21.1)}
            width={mapX(17.2) - mapX(2.3)}
            height={mapY(-10.0) - mapY(-21.1)}
            fill="rgba(104, 72, 44, 0.34)"
            stroke="#5b432c"
            strokeDasharray={expanded ? '6 4' : '3 2'}
            strokeWidth={expanded ? 2.5 : 1.5}
          />
          {expanded && (
            <text
              x={(mapX(2.3) + mapX(17.2)) / 2}
              y={mapY(-19.2)}
              textAnchor="middle"
              fill="#462e18"
              fontSize="11"
              fontWeight="700"
            >
              Muddy Yard
            </text>
          )}
          <g transform={`translate(${mapX(CAR_POS.x)}, ${mapY(CAR_POS.z)}) rotate(${(-CAR_POS.yaw * 180) / Math.PI})`}>
            <rect
              x={expanded ? -14 : -7}
              y={expanded ? -7 : -3.5}
              width={expanded ? 28 : 14}
              height={expanded ? 14 : 7}
              rx={expanded ? 3 : 1.5}
              fill="#8a4b2c"
              stroke="#2d1a0d"
              strokeWidth={expanded ? 1.8 : 1}
            />
            {expanded && (
              <text y="3.5" textAnchor="middle" fill="#fff4d6" fontSize="8" fontWeight="800">
                CAR
              </text>
            )}
          </g>
        </g>

        {/* Rooms */}
        {ROOMS.map((r) => {
          const rx = mapX(r.x1);
          const ry = mapY(r.z1);
          const rw = mapX(r.x2) - rx;
          const rh = mapY(r.z2) - ry;
          return (
            <g key={r.id}>
              <rect
                x={rx}
                y={ry}
                width={rw}
                height={rh}
                fill={r.floorType === 'tile' ? 'rgba(130, 148, 150, 0.35)' : r.floorType === 'stone' ? 'rgba(110, 96, 80, 0.38)' : 'rgba(165, 130, 82, 0.34)'}
                stroke="#5b432c"
                strokeWidth={expanded ? 3.5 : 2}
              />
              {expanded && (
                <text
                  x={rx + rw / 2}
                  y={ry + rh / 2 + 4}
                  textAnchor="middle"
                  fill="#2c1e12"
                  fontSize="13"
                  fontWeight="700"
                >
                  {r.label}
                </text>
              )}
            </g>
          );
        })}

        {/* Nest Shortcuts */}
        {NESTS.map((n) => {
          const nx = mapX(n.x);
          const ny = mapY(n.z);
          return (
            <g key={n.id} transform={`translate(${nx}, ${ny})`}>
              <circle r={expanded ? 10 : 5} fill="#21160e" />
              <path
                d={expanded ? 'M-5 4 A5 5 0 0 1 5 4 Z' : 'M-2.5 2 A2.5 2.5 0 0 1 2.5 2 Z'}
                fill="#f3dfa7"
              />
            </g>
          );
        })}

        {/* Storage Rat Cage */}
        <g transform={`translate(${mapX(CAGE_POS.x)}, ${mapY(CAGE_POS.z)})`}>
          <circle r={expanded ? 11 : 5.5} fill="#21160e" />
          <rect
            x={expanded ? -6 : -3}
            y={expanded ? -5 : -2.5}
            width={expanded ? 12 : 6}
            height={expanded ? 10 : 5}
            fill="none"
            stroke="#f3dfa7"
            strokeWidth={expanded ? 1.6 : 1}
          />
          {expanded && (
            <>
              <line x1="-2" y1="-5" x2="-2" y2="5" stroke="#f3dfa7" strokeWidth="1.2" />
              <line x1="2" y1="-5" x2="2" y2="5" stroke="#f3dfa7" strokeWidth="1.2" />
            </>
          )}
        </g>

        {/* Active Markers (Traps, Sabotages, Rat Pings) */}
        {markers.map((m) => {
          const mx = mapX(m.x);
          const my = mapY(m.z);
          if (m.kind === 'trap-armed') {
            return (
              <g key={m.id} transform={`translate(${mx}, ${my})`}>
                <rect
                  x={expanded ? -5.5 : -3}
                  y={expanded ? -5.5 : -3}
                  width={expanded ? 11 : 6}
                  height={expanded ? 11 : 6}
                  fill="#f4b929"
                  stroke="#3b260c"
                  strokeWidth="1.4"
                  rx="2"
                />
              </g>
            );
          }
          if (m.kind === 'trap-sprung') {
            return (
              <g key={m.id} transform={`translate(${mx}, ${my})`}>
                <circle r={expanded ? 9 : 4.5} fill="#d93025" stroke="#fff7e2" strokeWidth="1.8" />
                {expanded && (
                  <text y="4" textAnchor="middle" fill="#fff7e2" fontSize="11" fontWeight="900">
                    !
                  </text>
                )}
              </g>
            );
          }
          if (m.kind === 'sabotage') {
            return (
              <g key={m.id} transform={`translate(${mx}, ${my})`}>
                <polygon
                  points={expanded ? '0,-9 8,6 -8,6' : '0,-5 4.5,3.5 -4.5,3.5'}
                  fill="#e65a24"
                  stroke="#2c170b"
                  strokeWidth="1.3"
                />
              </g>
            );
          }
          // rat-ping
          return (
            <circle
              key={m.id}
              cx={mx}
              cy={my}
              r={expanded ? 6 : 3.2}
              fill="#7c3e26"
              stroke="#fff4d6"
              strokeWidth="1.4"
            />
          );
        })}

        {/* Player Arrow */}
        <g transform={`translate(${px}, ${py}) rotate(${svgRot})`}>
          <polygon
            points={expanded ? '0,-10 7,8 0,4 -7,8' : '0,-6 4.5,5 0,2.5 -4.5,5'}
            fill="#1f6f50"
            stroke="#fff7e2"
            strokeWidth="1.8"
          />
        </g>

        {/* Legend when expanded */}
        {expanded && (
          <g transform="translate(36, 326)" fontSize="12" fontWeight="700" fill="#2c1e12">
            <g transform="translate(0, 0)">
              <circle r="8" fill="#21160e" />
              <path d="M-4 3 A4 4 0 0 1 4 3 Z" fill="#f3dfa7" />
              <text x="14" y="4">Nest</text>
            </g>
            <g transform="translate(0, 26)">
              <circle r="8" fill="#21160e" />
              <rect x="-4.5" y="-4" width="9" height="8" fill="none" stroke="#f3dfa7" strokeWidth="1.3" />
              <text x="14" y="4">Cage</text>
            </g>
            <g transform="translate(0, 52)">
              <rect x="-5" y="-5" width="10" height="10" fill="#f4b929" stroke="#3b260c" strokeWidth="1.2" rx="2" />
              <text x="14" y="4">Trap</text>
            </g>
            <g transform="translate(0, 78)">
              <polygon points="0,-6 6,4.5 -6,4.5" fill="#e65a24" stroke="#2c170b" strokeWidth="1.2" />
              <text x="14" y="4">Mess</text>
            </g>
          </g>
        )}
      </svg>
    </div>
  );

  if (expanded) {
    return (
      <div
        className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#140c07]/70 p-4"
        onClick={onClose}
      >
        <div onClick={(e) => e.stopPropagation()}>{content}</div>
      </div>
    );
  }

  return content;
}
