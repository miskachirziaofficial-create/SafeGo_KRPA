import React, { useEffect, useState } from 'react';
import { Navigation, Car, Shield, Compass, MapPin, Bike } from 'lucide-react';

interface Point {
  x: number;
  y: number;
}

interface MapSimulationProps {
  status: 'idle' | 'searching' | 'negotiating' | 'accepted' | 'arriving' | 'arrived' | 'in_trip' | 'completed' | 'cancelled';
  mode: 'motor' | 'mobil';
  driverLocationProgress?: number; // 0 to 1
  driverName?: string;
  driverPlate?: string;
  pickup?: string;
  destination?: string;
}

interface Landmark {
  name: string;
  lat: number;
  lng: number;
}

const LANDMARKS: Landmark[] = [
  { name: 'Rektorat UNAIR Kampus C (Mulyorejo)', lat: -7.2684, lng: 112.7984 },
  { name: 'Galaxy Mall 3 (Dharmahusada)', lat: -7.2652, lng: 112.7842 },
  { name: 'Asrama Mahasiswa UNAIR Kampus C', lat: -7.2695, lng: 112.7995 },
  { name: 'Fakultas Kedokteran Gigi UNAIR (Kampus A)', lat: -7.2638, lng: 112.7583 },
  { name: 'Stasiun Surabaya Gubeng', lat: -7.2654, lng: 112.7519 },
  { name: 'Sentra Kuliner Mulyorejo', lat: -7.2721, lng: 112.7952 },
  { name: 'Kertajaya Indah Regency', lat: -7.2785, lng: 112.7891 },
  { name: 'Apartemen Eastcoast Mansion (Pakuwon)', lat: -7.2612, lng: 112.8065 },
  { name: 'Bandara Juanda (Surabaya)', lat: -7.3794, lng: 112.7872 }
];

const getCoordinates = (locationName: string): { lat: number; lng: number } => {
  const clean = (locationName || '').trim().toLowerCase();
  if (!clean) return { lat: -7.2684, lng: 112.7984 }; // Default to UNAIR Kampus C
  const found = LANDMARKS.find(l => l.name.toLowerCase() === clean);
  if (found) return { lat: found.lat, lng: found.lng };
  
  // Deterministic lat/lng from string hash for custom typed places
  let hash = 0;
  for (let i = 0; i < clean.length; i++) {
    hash = clean.charCodeAt(i) + ((hash << 5) - hash);
  }
  const latOffset = ((Math.abs(hash) % 100) / 4000) * (hash < 0 ? -1 : 1);
  const lngOffset = (((Math.abs(hash) >> 4) % 100) / 4000) * ((hash >> 2) % 2 === 0 ? -1 : 1);
  return { lat: -7.2684 + latOffset, lng: 112.7984 + lngOffset };
};

const getSvgCoords = (lat: number, lng: number): Point => {
  // Map longitude to X (40 to 460)
  const minLng = 112.74;
  const maxLng = 112.82;
  const x = 40 + ((lng - minLng) / (maxLng - minLng)) * 420;

  // Map latitude to Y (40 to 260)
  const minLat = -7.28;
  const maxLat = -7.25;
  const y = 260 - ((lat - minLat) / (maxLat - minLat)) * 220;

  return { 
    x: Math.max(40, Math.min(460, x)), 
    y: Math.max(40, Math.min(260, y)) 
  };
};

// Generates an elegant street-aligned route instead of a straight line
const getRoutePoints = (p1: Point, p2: Point): Point[] => {
  const points: Point[] = [];
  points.push(p1);
  
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  
  if (Math.abs(dx) > Math.abs(dy)) {
    // Street alignment option A
    points.push({ x: p1.x + dx * 0.5, y: p1.y });
    points.push({ x: p1.x + dx * 0.5, y: p2.y });
  } else {
    // Street alignment option B
    points.push({ x: p1.x, y: p1.y + dy * 0.5 });
    points.push({ x: p2.x, y: p1.y + dy * 0.5 });
  }
  
  points.push(p2);
  return points;
};

export const MapSimulation: React.FC<MapSimulationProps> = ({
  status,
  mode,
  driverLocationProgress = 0,
  driverName = '',
  driverPlate = '',
  pickup = 'Rektorat UNAIR Kampus C (Mulyorejo)',
  destination = 'Galaxy Mall 3 (Dharmahusada)'
}) => {
  // Resolve SVG coordinates for pickup and destination
  const pCoords = getSvgCoords(getCoordinates(pickup).lat, getCoordinates(pickup).lng);
  const dCoords = getSvgCoords(getCoordinates(destination).lat, getCoordinates(destination).lng);

  // Generate dynamic routes
  const tripRoute = getRoutePoints(pCoords, dCoords);
  const arrivalRoute: Point[] = [
    { x: pCoords.x - 35, y: pCoords.y - 35 },
    { x: pCoords.x - 20, y: pCoords.y - 35 },
    { x: pCoords.x - 20, y: pCoords.y },
    pCoords
  ];

  const [currentPos, setCurrentPos] = useState<Point>(pCoords);
  const [nearbyDrivers, setNearbyDrivers] = useState<Point[]>([
    { x: pCoords.x - 30, y: pCoords.y + 40 },
    { x: pCoords.x + 60, y: pCoords.y - 20 },
    { x: pCoords.x - 45, y: pCoords.y - 45 },
    { x: pCoords.x + 40, y: pCoords.y + 50 }
  ]);

  // Helper to interpolate position on a route
  const getInterpolatedPoint = (route: Point[], progress: number): Point => {
    if (route.length === 0) return { x: 0, y: 0 };
    if (route.length === 1) return route[0];
    if (progress <= 0) return route[0];
    if (progress >= 1) return route[route.length - 1];

    const totalSegments = route.length - 1;
    const segmentProgress = progress * totalSegments;
    const index = Math.floor(segmentProgress);
    const remainder = segmentProgress - index;

    if (index >= totalSegments) return route[route.length - 1];

    const pt1 = route[index];
    const pt2 = route[index + 1];

    return {
      x: pt1.x + (pt2.x - pt1.x) * remainder,
      y: pt1.y + (pt2.y - pt1.y) * remainder
    };
  };

  // Set position based on status
  useEffect(() => {
    if (status === 'arriving') {
      setCurrentPos(getInterpolatedPoint(arrivalRoute, driverLocationProgress));
    } else if (status === 'arrived' || status === 'accepted') {
      setCurrentPos(pCoords);
    } else if (status === 'in_trip') {
      setCurrentPos(getInterpolatedPoint(tripRoute, driverLocationProgress));
    } else if (status === 'completed') {
      setCurrentPos(dCoords);
    } else {
      setCurrentPos(pCoords);
    }
  }, [status, driverLocationProgress, pickup, destination]);

  // Minor drift effect for nearby drivers to look active
  useEffect(() => {
    if (status !== 'searching' && status !== 'negotiating' && status !== 'idle') return;

    const interval = setInterval(() => {
      setNearbyDrivers(prev =>
        prev.map(p => ({
          x: Math.max(30, Math.min(470, p.x + (Math.random() - 0.5) * 3)),
          y: Math.max(30, Math.min(270, p.y + (Math.random() - 0.5) * 3))
        }))
      );
    }, 1000);

    return () => clearInterval(interval);
  }, [status]);

  // Path string builder
  const getPathString = (points: Point[]) => {
    return points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  };

  return (
    <div className="relative w-full aspect-[5/3] md:aspect-[2/1] bg-[#F4F3F0] border border-slate-200 rounded-3xl overflow-hidden shadow-md" id="map_container">
      <svg className="absolute inset-0 w-full h-full" viewBox="0 0 500 300">
        {/* Styled Google Maps Base */}
        <rect width="100%" height="100%" fill="#F4F3F0" />
        
        {/* Subtle grid layer */}
        <defs>
          <pattern id="gmap-grid" width="40" height="40" patternUnits="userSpaceOnUse">
            <rect width="40" height="40" fill="none" stroke="#E0DDD6" strokeWidth="0.5" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#gmap-grid)" opacity="0.4" />

        {/* GREENERY & UNIVERSITY CAMPUSES - Google Maps Soft Greens */}
        {/* UNAIR Kampus C Campus Green Zone */}
        <rect x="240" y="90" width="140" height="95" rx="14" fill="#D2F1D2" stroke="#BCE2BC" strokeWidth="1" />
        <circle cx="310" cy="130" r="16" fill="#A4EFA4" opacity="0.3" />
        <text x="310" y="132" className="fill-emerald-800 text-[8px] font-sans font-extrabold select-none text-center" textAnchor="middle">
          UNAIR C
        </text>
        <text x="310" y="142" className="fill-emerald-600/90 text-[6px] font-sans font-bold select-none text-center" textAnchor="middle">
          Univ. Airlangga
        </text>

        {/* RS Universitas Airlangga */}
        <rect x="250" y="60" width="60" height="25" rx="5" fill="#E8F5E9" stroke="#C8E6C9" strokeWidth="1" />
        <text x="280" y="75" className="fill-emerald-700 text-[6px] font-sans font-bold select-none text-center" textAnchor="middle">
          RS UNAIR
        </text>

        {/* ITS Surabaya Green Campus */}
        <rect x="270" y="210" width="160" height="75" rx="12" fill="#D2F1D2" stroke="#BCE2BC" strokeWidth="1" />
        <text x="350" y="245" className="fill-emerald-800/80 text-[7.5px] font-sans font-extrabold select-none text-center" textAnchor="middle">
          ITS Surabaya (Kampus Sukolilo)
        </text>

        {/* Galaxy Mall Commercial Soft Peach Zone (Google Map Style for Malls) */}
        <rect x="100" y="110" width="85" height="55" rx="10" fill="#FDF2E2" stroke="#F3D5B5" strokeWidth="1" />
        <text x="142" y="138" className="fill-amber-900 text-[8px] font-sans font-extrabold select-none text-center" textAnchor="middle">
          Galaxy Mall 1-3
        </text>

        {/* Surabaya East Coast Beach / Water Area on Far Right */}
        <path d="M 450 0 C 460 100, 440 200, 470 300 L 500 300 L 500 0 Z" fill="#D2F1D2" opacity="0.3" />
        <path d="M 470 0 C 480 100, 460 200, 490 300 L 500 300 L 500 0 Z" fill="#AAD8F9" stroke="#95CAF9" strokeWidth="1" />
        <text x="488" y="150" className="fill-blue-600 text-[7px] font-extrabold select-none tracking-widest" transform="rotate(90, 488, 150)">SELAT MADURA</text>

        {/* Kalidami River / Canal */}
        <path d="M 0 170 Q 180 175 270 195 T 500 205" fill="none" stroke="#AAD8F9" strokeWidth="4.5" strokeLinecap="round" />

        {/* STREETS LAYOUT (Clean, high-contrast Google Map style roads) */}
        
        {/* MERR (Middle East Ring Road) - Major Highway (Vertical) */}
        <path d="M 210 -10 L 210 310" fill="none" stroke="#E4E3E0" strokeWidth="12" />
        <path d="M 210 -10 L 210 310" fill="none" stroke="#FFE082" strokeWidth="8" />

        {/* Jl. Mulyorejo (Horizontal) */}
        <path d="M -10 100 L 510 100" fill="none" stroke="#EAE8E4" strokeWidth="9" />
        <path d="M -10 100 L 510 100" fill="none" stroke="#FFFFFF" strokeWidth="6" />

        {/* Jl. Dharmahusada Indah (Horizontal - Connecting Galaxy Mall) */}
        <path d="M -10 200 L 210 200 L 270 200 L 270 310" fill="none" stroke="#EAE8E4" strokeWidth="9" />
        <path d="M -10 200 L 210 200 L 270 200 L 270 310" fill="none" stroke="#FFFFFF" strokeWidth="6" />

        {/* Jl. Kenjeran (Horizontal Top) */}
        <path d="M -10 40 L 510 40" fill="none" stroke="#EAE8E4" strokeWidth="9" />
        <path d="M -10 40 L 510 40" fill="none" stroke="#FFFFFF" strokeWidth="6" />

        {/* Inner Local Roads around UNAIR C */}
        <path d="M 210 100 L 380 100 L 380 200" fill="none" stroke="#EAE8E4" strokeWidth="6" opacity="0.8" />
        <path d="M 210 100 L 380 100 L 380 200" fill="none" stroke="#FFFFFF" strokeWidth="4" opacity="0.8" />

        {/* STREET LABELS */}
        <text x="204" y="240" className="fill-amber-950 text-[6.5px] font-sans font-bold tracking-widest uppercase select-none" transform="rotate(-90, 204, 240)">MERR (Jl. Ir. H. Soekarno)</text>
        <text x="45" y="94" className="fill-slate-500 text-[6.5px] font-sans font-medium tracking-wide uppercase select-none">Jl. Mulyorejo</text>
        <text x="45" y="194" className="fill-slate-500 text-[6.5px] font-sans font-medium tracking-wide uppercase select-none">Jl. Dharmahusada Indah</text>
        <text x="45" y="34" className="fill-slate-500 text-[6.5px] font-sans font-medium tracking-wide uppercase select-none">Jl. Kenjeran</text>

        {/* ROUTE POLYLINE (Vibrant Purple with elegant outer glow shadow) */}
        {(status !== 'idle' || (pickup && destination && pickup.trim() !== '' && destination.trim() !== '' && pickup.trim() !== destination.trim())) && (
          <>
            {/* Outline / Glow */}
            <path
              d={getPathString(tripRoute)}
              fill="none"
              stroke="#6B4BB5"
              strokeWidth="7"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="opacity-25"
            />
            {/* Main Purple route line */}
            <path
              d={getPathString(tripRoute)}
              fill="none"
              stroke="#6B4BB5"
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="opacity-95"
            />
          </>
        )}

        {/* Driver approach polyline */}
        {status === 'arriving' && (
          <path
            d={getPathString(arrivalRoute)}
            fill="none"
            stroke="#6B4BB5"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray="5,4"
            className="opacity-75"
          />
        )}

        {/* Active nearby drivers (using Bike and Car icons matching the selector) */}
        {(status === 'idle' || status === 'searching' || status === 'negotiating') &&
          nearbyDrivers.map((driver, index) => (
            <g key={index} transform={`translate(${driver.x}, ${driver.y})`} className="transition-all duration-1000 ease-in-out">
              {/* Pulsing ring underneath */}
              <circle cx="0" cy="0" r="12" className="fill-[#6B4BB5]/15 animate-ping" />
              {/* Icon Container using foreignObject */}
              <foreignObject x="-12" y="-12" width="24" height="24">
                <div className="w-6 h-6 rounded-full bg-white border border-[#6B4BB5] flex items-center justify-center shadow-md">
                  {mode === 'motor' ? (
                    <Bike className="w-3.5 h-3.5 text-[#6B4BB5]" />
                  ) : (
                    <Car className="w-3.5 h-3.5 text-[#6B4BB5]" />
                  )}
                </div>
              </foreignObject>
            </g>
          ))
        }

        {/* PICKUP PIN (Green Grab-style Pin) */}
        {(status !== 'idle' || (pickup && destination && pickup.trim() !== '' && destination.trim() !== '')) && (
          <g transform={`translate(${pCoords.x}, ${pCoords.y})`}>
            <circle cx="0" cy="0" r="10" className="fill-emerald-500/20 animate-pulse" />
            <circle cx="0" cy="0" r="4.5" className="fill-emerald-600 stroke-white stroke-1.5 shadow-md" />
            <g transform="translate(-15, -23)">
              <rect x="0" y="0" width="30" height="12" rx="3.5" fill="#00B14F" className="shadow-md" />
              <text x="15" y="8.5" fill="white" className="text-[6.5px] font-sans font-black select-none tracking-wider" textAnchor="middle">JEMPUT</text>
            </g>
          </g>
        )}

        {/* DESTINATION PIN (Red GMap pin) */}
        {(status !== 'idle' || (pickup && destination && pickup.trim() !== '' && destination.trim() !== '')) && (
          <g transform={`translate(${dCoords.x}, ${dCoords.y})`}>
            <circle cx="0" cy="0" r="10" className="fill-rose-500/20 animate-pulse" />
            <circle cx="0" cy="0" r="4.5" className="fill-rose-600 stroke-white stroke-1.5 shadow-md" />
            <g transform="translate(-15, -23)">
              <rect x="0" y="0" width="30" height="12" rx="3.5" fill="#EF4444" className="shadow-md" />
              <text x="15" y="8.5" fill="white" className="text-[6.5px] font-sans font-black select-none tracking-wider" textAnchor="middle">TUJUAN</text>
            </g>
          </g>
        )}

        {/* DRIVER CAR / MOTOR VEHICLE */}
        {(status === 'arriving' || status === 'arrived' || status === 'accepted' || status === 'in_trip' || status === 'completed') && (
          <g transform={`translate(${currentPos.x}, ${currentPos.y})`} className="transition-all duration-300 ease-out">
            <circle cx="0" cy="0" r="16" className="fill-[#6B4BB5]/20 animate-pulse" />
            <foreignObject x="-14" y="-14" width="28" height="28">
              <div className="w-7 h-7 rounded-full bg-[#6B4BB5] text-white flex items-center justify-center shadow-lg border border-white relative">
                {mode === 'motor' ? (
                  <Bike className="w-4.5 h-4.5 text-white" />
                ) : (
                  <Car className="w-4.5 h-4.5 text-white" />
                )}
                {/* Micro Safe Shield */}
                <div className="absolute -top-1.5 -right-1.5 bg-amber-500 text-white rounded-full p-0.5 border border-white shadow-sm flex items-center justify-center w-4 h-4">
                  <Shield className="w-2.5 h-2.5 fill-white text-white stroke-white" />
                </div>
              </div>
            </foreignObject>
          </g>
        )}
      </svg>

      {/* Real-time HUD Status overlay */}
      {(status === 'arriving' || status === 'in_trip' || status === 'arrived') && (
        <div className="absolute bottom-3 left-3 right-3 bg-white/95 backdrop-blur-sm border border-slate-100 rounded-2xl p-2.5 flex items-center justify-between shadow-lg animate-in slide-in-from-bottom-2 duration-300" id="map_hud">
          <div className="flex items-center gap-2.5">
            <div className="bg-[#6B4BB5]/10 p-2 rounded-xl">
              {mode === 'motor' ? (
                <Bike className="w-4 h-4 text-[#6B4BB5] animate-bounce" />
              ) : (
                <Car className="w-4 h-4 text-[#6B4BB5] animate-bounce" />
              )}
            </div>
            <div>
              <p className="text-[9px] uppercase font-bold tracking-wider text-slate-400 leading-none">
                {status === 'arriving' ? 'Penjemputan' : status === 'arrived' ? 'Tiba di Lokasi!' : 'Menuju Tujuan'}
              </p>
              <h4 className="text-xs font-bold text-slate-800 font-display mt-1">
                {driverName || 'Mitra SafeGo'} • <span className="text-[#6B4BB5]">{driverPlate || 'L 1234 SGo'}</span>
              </h4>
            </div>
          </div>
          <div className="text-right shrink-0">
            <span className="inline-flex items-center gap-1 text-[9px] font-bold bg-amber-50 text-amber-700 px-2 py-0.5 rounded-full border border-amber-100">
              <Shield className="w-2.5 h-2.5 fill-amber-500 text-amber-500" />
              Protected
            </span>
          </div>
        </div>
      )}

      {/* Searching radar tag */}
      {(status === 'searching' || status === 'negotiating') && (
        <div className="absolute top-3 right-3 bg-[#6B4BB5]/90 backdrop-blur-sm text-white px-3 py-1.5 rounded-full flex items-center gap-2 shadow-lg animate-pulse">
          <span className="w-2 h-2 rounded-full bg-white animate-ping"></span>
          <p className="text-[9px] font-bold tracking-wider font-mono">
            MENCARI DRIVER SURABAYA...
          </p>
        </div>
      )}
    </div>
  );
};
