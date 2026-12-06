import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Check, MapPin, RefreshCw, ShieldAlert, X } from 'lucide-react';
import { Lang } from '../types/rpboy';
import { translations } from '../i18n/translations';

export interface CapturedSelfiePayload {
  dataUrl: string;
  capturedAtMs: number;
  lat: number | null;
  lng: number | null;
  accuracy: number | null;
}

interface LiveSelfieModalProps {
  open: boolean;
  title: string;
  requireGps: boolean;
  lang: Lang;
  submitting: boolean;
  externalError?: string | null;
  onClose: () => void;
  onSubmit: (payload: CapturedSelfiePayload) => Promise<void> | void;
}

export const LiveSelfieModal: React.FC<LiveSelfieModalProps> = ({
  open,
  title,
  requireGps,
  lang,
  submitting,
  externalError,
  onClose,
  onSubmit,
}) => {
  const t = translations[lang];
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'locating' | 'ready' | 'error'>('idle');
  const [coords, setCoords] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  const startFrontCamera = useCallback(async () => {
    setCameraError(null);
    stopCamera();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'user' },
          width: { ideal: 720 },
          height: { ideal: 960 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
    } catch {
      setCameraError(t.cameraPermissionDenied);
    }
  }, [stopCamera, t.cameraPermissionDenied]);

  const fetchGpsFix = useCallback(() => {
    if (!requireGps) return;
    if (!('geolocation' in navigator)) {
      setGpsStatus('error');
      setGpsError('Geolocation unavailable on this device.');
      return;
    }
    setGpsStatus('locating');
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy || 0),
        });
        setGpsStatus('ready');
      },
      (err) => {
        setGpsStatus('error');
        setGpsError(err.message || 'Location permission denied.');
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  }, [requireGps]);

  useEffect(() => {
    if (!open) {
      stopCamera();
      setCapturedUrl(null);
      setCameraError(null);
      setGpsError(null);
      setCoords(null);
      setGpsStatus('idle');
      return;
    }

    void startFrontCamera();
    if (requireGps) {
      fetchGpsFix();
    }

    return () => {
      stopCamera();
    };
  }, [open, requireGps, startFrontCamera, fetchGpsFix, stopCamera]);

  if (!open) return null;

  const handleCapture = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) return;

    const targetWidth = 640;
    const scale = targetWidth / video.videoWidth;
    const targetHeight = Math.round(video.videoHeight * scale);

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Mirror horizontally to match front-camera natural preview
    ctx.translate(targetWidth, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, targetWidth, targetHeight);
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    // Timestamp watermark on capture for clear auditability
    const stamp = new Date().toLocaleString();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.fillRect(0, targetHeight - 36, targetWidth, 36);
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 14px sans-serif';
    ctx.fillText(`RP BOY LIVE · ${stamp}`, 14, targetHeight - 13);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    setCapturedUrl(dataUrl);
    stopCamera();
  };

  const handleRetake = () => {
    setCapturedUrl(null);
    void startFrontCamera();
  };

  const handleConfirm = () => {
    if (!capturedUrl) return;
    if (requireGps && !coords) {
      fetchGpsFix();
      return;
    }
    void onSubmit({
      dataUrl: capturedUrl,
      capturedAtMs: Date.now(),
      lat: coords?.lat ?? null,
      lng: coords?.lng ?? null,
      accuracy: coords?.accuracy ?? null,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/75 p-0 sm:p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl overflow-hidden max-h-[94vh] flex flex-col">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">{title}</h3>
            <p className="text-xs text-red-600 font-medium mt-0.5">{t.cameraLiveOnly}</p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label={t.cancel}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 disabled:opacity-40"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          <div className="relative aspect-[3/4] w-full overflow-hidden rounded-2xl bg-slate-900 flex items-center justify-center">
            {cameraError ? (
              <div className="p-6 text-center text-white space-y-3">
                <ShieldAlert className="h-10 w-10 text-red-400 mx-auto" />
                <p className="text-sm text-slate-200">{cameraError}</p>
                <button
                  type="button"
                  onClick={() => void startFrontCamera()}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white"
                >
                  <RefreshCw className="h-4 w-4" />
                  Retry Camera
                </button>
              </div>
            ) : capturedUrl ? (
              <img
                src={capturedUrl}
                alt="Captured live selfie"
                className="h-full w-full object-cover"
              />
            ) : (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="h-full w-full object-cover -scale-x-100"
              />
            )}
          </div>

          <p className="text-xs text-slate-600 text-center">{t.cameraInstruction}</p>

          {requireGps && (
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
              <div className="flex items-center gap-2 text-slate-700 min-w-0">
                <MapPin className="h-4 w-4 text-red-600 shrink-0" />
                {gpsStatus === 'ready' && coords ? (
                  <span className="font-mono truncate">
                    {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)} · ±{coords.accuracy}m
                  </span>
                ) : gpsStatus === 'error' ? (
                  <span className="text-red-600 truncate">{gpsError}</span>
                ) : (
                  <span>{t.gpsRequiredBeforeDuty}</span>
                )}
              </div>
              {gpsStatus !== 'ready' && (
                <button
                  type="button"
                  onClick={fetchGpsFix}
                  className="ml-2 font-semibold text-red-600 hover:text-red-700 whitespace-nowrap"
                >
                  Refresh GPS
                </button>
              )}
            </div>
          )}

          {externalError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {externalError}
            </div>
          )}
        </div>

        <div className="border-t border-slate-100 p-4 bg-white pb-safe">
          {!capturedUrl ? (
            <button
              type="button"
              disabled={Boolean(cameraError) || submitting}
              onClick={handleCapture}
              className="w-full min-h-[52px] rounded-2xl bg-red-600 text-white font-bold text-base flex items-center justify-center gap-2.5 shadow-lg shadow-red-600/20 hover:bg-red-700 active:scale-[0.99] transition-all disabled:opacity-40"
            >
              <Camera className="h-5 w-5" />
              <span>{t.takePhoto}</span>
            </button>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={submitting}
                onClick={handleRetake}
                className="min-h-[48px] rounded-2xl border border-slate-200 bg-white text-slate-700 font-semibold text-sm flex items-center justify-center gap-2 hover:bg-slate-50 disabled:opacity-40"
              >
                <RefreshCw className="h-4 w-4" />
                <span>{t.retake}</span>
              </button>
              <button
                type="button"
                disabled={submitting || (requireGps && !coords)}
                onClick={handleConfirm}
                className="min-h-[48px] rounded-2xl bg-red-600 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-md shadow-red-600/20 hover:bg-red-700 disabled:opacity-50"
              >
                <Check className="h-4 w-4" />
                <span>{submitting ? t.submitting : t.confirmSubmit}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
