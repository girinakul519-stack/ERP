import React, { useEffect, useMemo, useRef } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { MapPin, Navigation, ShieldCheck } from 'lucide-react';
import { EmployeeProfile, Lang, LONG_STAY_RADIUS_M, RoutePoint } from '../types/rpboy';
import { translations } from '../i18n/translations';

const MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
const DEFAULT_CENTER = { lat: 22.5726, lng: 88.3639 };

interface PolylineLike {
  setOptions: (opts: { strokeColor?: string }) => void;
  setPath: (path: Array<{ lat: number; lng: number }>) => void;
  setMap: (map: unknown) => void;
}

interface CircleLike {
  setCenter: (center: { lat: number; lng: number }) => void;
  setMap: (map: unknown) => void;
}

function RouteOverlays({
  points,
  routeColor,
  liveLat,
  liveLng,
  isOnDuty,
}: {
  points: RoutePoint[];
  routeColor: string;
  liveLat: number | null;
  liveLng: number | null;
  isOnDuty: boolean;
}) {
  const map = useMap();
  const mapsLib = useMapsLibrary('maps');
  const polylineRef = useRef<PolylineLike | null>(null);
  const circleRef = useRef<CircleLike | null>(null);

  useEffect(() => {
    if (!map || !mapsLib) return;

    if (!polylineRef.current) {
      polylineRef.current = new mapsLib.Polyline({
        map,
        strokeColor: routeColor,
        strokeOpacity: 0.92,
        strokeWeight: 5,
      }) as unknown as PolylineLike;
    }

    const path = points.map((p) => ({ lat: p.lat, lng: p.lng }));
    polylineRef.current.setOptions({ strokeColor: routeColor });
    polylineRef.current.setPath(path);

    if (liveLat !== null && liveLng !== null && isOnDuty) {
      if (!circleRef.current) {
        circleRef.current = new mapsLib.Circle({
          map,
          radius: LONG_STAY_RADIUS_M,
          strokeColor: '#DC2626',
          strokeOpacity: 0.7,
          strokeWeight: 1.5,
          fillColor: '#DC2626',
          fillOpacity: 0.12,
        }) as unknown as CircleLike;
      }
      circleRef.current.setCenter({ lat: liveLat, lng: liveLng });
      circleRef.current.setMap(map);
    } else if (circleRef.current) {
      circleRef.current.setMap(null);
    }
  }, [map, mapsLib, points, routeColor, liveLat, liveLng, isOnDuty]);

  useEffect(() => {
    return () => {
      polylineRef.current?.setMap(null);
      circleRef.current?.setMap(null);
    };
  }, []);

  // Auto-pan to latest position
  useEffect(() => {
    if (!map) return;
    if (liveLat !== null && liveLng !== null) {
      map.panTo({ lat: liveLat, lng: liveLng });
    } else if (points.length > 0) {
      const last = points[points.length - 1];
      map.panTo({ lat: last.lat, lng: last.lng });
    }
  }, [map, liveLat, liveLng, points.length]);

  return null;
}

interface LiveRouteMapProps {
  employee: EmployeeProfile;
  routePoints: RoutePoint[];
  liveLat: number | null;
  liveLng: number | null;
  liveAccuracy: number | null;
  liveAddress: string;
  lang: Lang;
}

export const LiveRouteMap: React.FC<LiveRouteMapProps> = ({
  employee,
  routePoints,
  liveLat,
  liveLng,
  liveAccuracy,
  liveAddress,
  lang,
}) => {
  const t = translations[lang];
  const isOnDuty = employee.dutyStatus === 'On Duty';

  const center = useMemo(() => {
    if (liveLat !== null && liveLng !== null) return { lat: liveLat, lng: liveLng };
    if (routePoints.length > 0) {
      const last = routePoints[routePoints.length - 1];
      return { lat: last.lat, lng: last.lng };
    }
    if (employee.lastLocation) {
      return { lat: employee.lastLocation.lat, lng: employee.lastLocation.lng };
    }
    return DEFAULT_CENTER;
  }, [liveLat, liveLng, routePoints, employee.lastLocation]);

  const startPoint = routePoints[0] ?? null;

  return (
    <div className="space-y-4">
      <div className="rounded-3xl bg-white border border-slate-200 p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">{t.liveRouteTitle}</h2>
            <div className="flex items-center gap-2 text-xs text-slate-500 mt-1">
              <ShieldCheck className="h-3.5 w-3.5 text-red-600" />
              <span>{t.routeOnlySelf}</span>
            </div>
          </div>
          <div className="flex items-center gap-4 text-xs">
            <div className="flex items-center gap-2">
              <span
                className="h-3.5 w-3.5 rounded-full border border-slate-200 inline-block"
                style={{ backgroundColor: employee.routeColor }}
              />
              <span className="font-semibold text-slate-700">{t.routeColorLabel}:</span>
              <span className="font-mono text-slate-900">{employee.routeColor}</span>
            </div>
            <div className="text-slate-600">
              <span className="font-semibold">{t.routePointsCount}: </span>
              <span className="font-mono font-bold text-slate-900">{routePoints.length}</span>
            </div>
          </div>
        </div>

        <div className="h-[340px] sm:h-[420px] lg:h-[480px] w-full rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 relative">
          {!MAPS_API_KEY ? (
            <div className="h-full w-full flex flex-col items-center justify-center p-6 text-center text-slate-600">
              <MapPin className="h-10 w-10 text-red-500 mb-2" />
              <p className="text-sm font-semibold text-slate-900">Google Maps API Key Not Loaded</p>
              <p className="text-xs mt-1 max-w-sm">
                Configure <code>VITE_GOOGLE_MAPS_API_KEY</code> in AI Studio Secrets to render interactive map tiles.
              </p>
            </div>
          ) : (
            <APIProvider
              apiKey={MAPS_API_KEY}
              language={lang === 'bn' ? 'bn' : 'en'}
              region="IN"
              libraries={['marker']}
            >
              <GoogleMap
                defaultCenter={center}
                defaultZoom={15}
                mapId="DEMO_MAP_ID"
                gestureHandling="greedy"
                internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                style={{ width: '100%', height: '100%' }}
              >
                <RouteOverlays
                  points={routePoints}
                  routeColor={employee.routeColor}
                  liveLat={liveLat}
                  liveLng={liveLng}
                  isOnDuty={isOnDuty}
                />

                {startPoint && (
                  <AdvancedMarker position={{ lat: startPoint.lat, lng: startPoint.lng }}>
                    <Pin background="#0F172A" borderColor="#FFFFFF" glyphColor="#FFFFFF" />
                  </AdvancedMarker>
                )}

                {liveLat !== null && liveLng !== null && (
                  <AdvancedMarker position={{ lat: liveLat, lng: liveLng }}>
                    <Pin
                      background={employee.routeColor}
                      borderColor="#FFFFFF"
                      glyphColor="#FFFFFF"
                      scale={1.2}
                    />
                  </AdvancedMarker>
                )}
              </GoogleMap>
            </APIProvider>
          )}
        </div>

        <div className="grid sm:grid-cols-3 gap-3 text-xs bg-slate-50 rounded-2xl p-3.5 border border-slate-200">
          <div>
            <span className="text-slate-500 block">{t.currentLocation}</span>
            <span className="font-mono font-semibold text-slate-900 mt-0.5 block">
              {liveLat !== null && liveLng !== null
                ? `${liveLat.toFixed(5)}, ${liveLng.toFixed(5)}`
                : t.noRoutePoints}
            </span>
          </div>
          <div>
            <span className="text-slate-500 block">{t.gpsAccuracy}</span>
            <span className="font-mono font-semibold text-slate-900 mt-0.5 block">
              {liveAccuracy !== null ? `±${liveAccuracy} m` : '—'}
            </span>
          </div>
          <div>
            <span className="text-slate-500 block">{t.currentAddress}</span>
            <span className="font-medium text-slate-900 mt-0.5 block truncate">
              {liveAddress || (isOnDuty ? t.addressResolving : t.gpsStandby)}
            </span>
          </div>
        </div>

        {routePoints.length === 0 && !isOnDuty && (
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Navigation className="h-4 w-4 text-red-600" />
            <span>{t.noRoutePoints}</span>
          </div>
        )}
      </div>
    </div>
  );
};
