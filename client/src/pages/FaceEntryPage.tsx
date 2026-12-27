import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import * as faceapi from '@vladmandic/face-api';
import {
  Camera,
  CameraOff,
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  ScanFace,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { Badge, Button, Card, LoadingScreen, PageHeader, Select, statusTone } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import { formatDateTime, relativeTime } from '../lib/format';
import type { GateLog, GateRequest } from '../types';

interface ResidentFaceInfo {
  id: string;
  fullName: string;
  rollNumber: string;
  roomNumber: string;
  faceEnrolled: boolean;
  faceEnrolledAt: string | null;
  faceSnapshot: string | null;
}

interface VerifyResponse {
  verified: boolean;
  requiresSecurityApproval?: boolean;
  confidence?: number;
  reason?: string;
  message?: string;
  student?: {
    fullName: string;
    rollNumber: string;
    roomNumber: string;
    phone: string;
    faceSnapshot?: string | null;
  };
}

let modelsPromise: Promise<void> | null = null;
function loadFaceModels(): Promise<void> {
  if (!modelsPromise) {
    modelsPromise = Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri('/models'),
      faceapi.nets.faceLandmark68Net.loadFromUri('/models'),
      faceapi.nets.faceRecognitionNet.loadFromUri('/models'),
    ]).then(() => undefined);
  }
  return modelsPromise;
}

function captureThumbnail(video: HTMLVideoElement): string | null {
  try {
    const canvas = document.createElement('canvas');
    const size = 180;
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const vw = video.videoWidth || 320;
    const vh = video.videoHeight || 240;
    const side = Math.min(vw, vh);
    ctx.drawImage(video, (vw - side) / 2, (vh - side) / 2, side, side, 0, 0, size, size);
    return canvas.toDataURL('image/jpeg', 0.72);
  } catch {
    return null;
  }
}

export default function FaceEntryPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [loading, setLoading] = useState(true);
  const [modelsReady, setModelsReady] = useState(false);
  const [modelError, setModelError] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [liveFaceDetected, setLiveFaceDetected] = useState(false);
  const [scanning, setScanning] = useState(false);

  // Student state
  const [faceEnrolled, setFaceEnrolled] = useState(false);
  const [faceEnrolledAt, setFaceEnrolledAt] = useState<string | null>(null);
  const [faceSnapshot, setFaceSnapshot] = useState<string | null>(null);
  const [myRequests, setMyRequests] = useState<GateRequest[]>([]);

  // Staff state (Warden / Admin / Guard)
  const [gateLogs, setGateLogs] = useState<GateLog[]>([]);
  const [pendingRequests, setPendingRequests] = useState<GateRequest[]>([]);
  const [residents, setResidents] = useState<ResidentFaceInfo[]>([]);
  const [enrolledCount, setEnrolledCount] = useState(0);
  const [enrollTargetId, setEnrollTargetId] = useState('');
  const [wardenMode, setWardenMode] = useState<'ENROLL' | 'SCAN'>('ENROLL');

  // Shared gate action
  const [gateAction, setGateAction] = useState<'ENTRY' | 'EXIT'>('EXIT');
  const [gateName, setGateName] = useState('Main Gate');
  const [verifyResult, setVerifyResult] = useState<VerifyResponse | null>(null);
  const [decidingId, setDecidingId] = useState<string | null>(null);

  const isStudent = user?.role === 'STUDENT';
  const isWardenOrAdmin = Boolean(user && ['WARDEN', 'SUPER_ADMIN'].includes(user.role));
  const isGuard = user?.role === 'SECURITY_GUARD';

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) track.stop();
      streamRef.current = null;
    }
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraActive(false);
  }, []);

  const startCamera = useCallback(async () => {
    setCameraError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setCameraActive(true);
    } catch {
      setCameraError('Camera access blocked or unavailable. Please allow camera permission in your browser.');
    }
  }, []);

  const loadData = useCallback(async () => {
    try {
      if (isStudent) {
        const res = await apiRequest<{
          faceEnrolled: boolean;
          faceEnrolledAt: string | null;
          faceSnapshot: string | null;
          requests: GateRequest[];
        }>('/api/face/status');
        setFaceEnrolled(res.faceEnrolled);
        setFaceEnrolledAt(res.faceEnrolledAt);
        setFaceSnapshot(res.faceSnapshot);
        setMyRequests(res.requests ?? []);
      } else {
        const res = await apiRequest<{
          logs: GateLog[];
          pendingRequests: GateRequest[];
          residents: ResidentFaceInfo[];
          enrolledCount: number;
        }>('/api/face/gate-logs');
        setGateLogs(res.logs);
        setPendingRequests(res.pendingRequests ?? []);
        setResidents(res.residents);
        setEnrolledCount(res.enrolledCount);
        setEnrollTargetId((prev) => prev || res.residents[0]?.id || '');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load Face Entry data', 'error');
    } finally {
      setLoading(false);
    }
  }, [isStudent, showToast]);

  useEffect(() => {
    void loadData();
    loadFaceModels()
      .then(() => setModelsReady(true))
      .catch(() => setModelError('Could not load local Face Recognition models.'));
    // Refresh pending gate queue softly every 6 seconds
    const poll = window.setInterval(() => {
      void loadData();
    }, 6000);
    return () => {
      window.clearInterval(poll);
      stopCamera();
    };
  }, [loadData, stopCamera]);

  // Live face framing detector
  useEffect(() => {
    if (!cameraActive || !modelsReady) {
      setLiveFaceDetected(false);
      return;
    }
    let cancelled = false;
    const timer = window.setInterval(async () => {
      if (cancelled || scanning) return;
      const video = videoRef.current;
      if (!video || video.readyState < 2) return;
      try {
        const hit = await faceapi.detectSingleFace(
          video,
          new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.35 })
        );
        if (!cancelled) setLiveFaceDetected(Boolean(hit));
      } catch {
        // Ignore transient read error
      }
    }, 650);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [cameraActive, modelsReady, scanning]);

  const detectLiveDescriptor = async (): Promise<{ descriptor: number[]; snapshot: string | null } | null> => {
    const video = videoRef.current;
    if (!video || !cameraActive) {
      showToast('Turn on the camera first.', 'error');
      return null;
    }
    if (!modelsReady) {
      showToast('Face AI is still loading…', 'info');
      return null;
    }
    const detection = await faceapi
      .detectSingleFace(video, new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.5 }))
      .withFaceLandmarks()
      .withFaceDescriptor();
    if (!detection) return null;
    return { descriptor: Array.from(detection.descriptor), snapshot: captureThumbnail(video) };
  };

  // WARDEN / ADMIN: Enroll student face
  const handleWardenEnroll = async () => {
    if (!enrollTargetId) return;
    setScanning(true);
    try {
      const captured = await detectLiveDescriptor();
      if (!captured) {
        showToast('No face detected! Ask the student to look straight at the camera.', 'error');
        return;
      }
      const res = await apiRequest<{ message: string }>('/api/face/enroll', {
        method: 'POST',
        body: JSON.stringify({
          studentId: enrollTargetId,
          descriptor: captured.descriptor,
          snapshot: captured.snapshot,
        }),
      });
      showToast(res.message, 'success');
      void loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Enrollment failed', 'error');
    } finally {
      setScanning(false);
    }
  };

  const handleWardenRemove = async (studentId: string) => {
    try {
      const res = await apiRequest<{ message: string }>(`/api/face/enroll/${studentId}`, { method: 'DELETE' });
      showToast(res.message, 'info');
      void loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not remove Face ID', 'error');
    }
  };

  // STUDENT: Scan face for instant AUTO-ALLOW Entry / Exit
  const handleStudentRequest = async () => {
    setScanning(true);
    setVerifyResult(null);
    try {
      const captured = await detectLiveDescriptor();
      if (!captured) {
        setVerifyResult({
          verified: false,
          reason: 'No face detected. Position your face inside the frame and try again.',
        });
        showToast('No face detected!', 'error');
        return;
      }
      const res = await apiRequest<{ verified: boolean; confidence: number; message: string }>('/api/face/request', {
        method: 'POST',
        body: JSON.stringify({
          descriptor: captured.descriptor,
          action: gateAction,
          gateName,
          snapshot: captured.snapshot,
        }),
      });
      setVerifyResult({ verified: true, confidence: res.confidence, message: res.message });
      showToast(res.message, 'success');
      void loadData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Face did not match. Access denied.';
      setVerifyResult({ verified: false, reason: msg });
      showToast('Face not recognized — Entry Denied!', 'error');
      void loadData();
    } finally {
      setScanning(false);
    }
  };

  // SECURITY GUARD / WARDEN / ADMIN: Allow or Deny student request
  const handleDecision = async (reqItem: GateRequest, decision: 'ALLOWED' | 'DENIED') => {
    setDecidingId(reqItem.id);
    try {
      await apiRequest(`/api/face/requests/${reqItem.id}/decision`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      showToast(
        decision === 'ALLOWED'
          ? `ALLOWED ${reqItem.action} for ${reqItem.studentName} — logged in Attendance.`
          : `DENIED ${reqItem.action} for ${reqItem.studentName}.`,
        decision === 'ALLOWED' ? 'success' : 'error'
      );
      void loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not record decision', 'error');
    } finally {
      setDecidingId(null);
    }
  };

  // GUARD direct gate camera verification fallback
  const handleDirectGateScan = async () => {
    setScanning(true);
    setVerifyResult(null);
    try {
      const captured = await detectLiveDescriptor();
      if (!captured) {
        setVerifyResult({ verified: false, reason: 'No face detected. Entry cannot be granted.' });
        return;
      }
      const res = await apiRequest<VerifyResponse>('/api/face/verify', {
        method: 'POST',
        body: JSON.stringify({ descriptor: captured.descriptor, action: gateAction, gateName }),
      });
      setVerifyResult(res);
      showToast(
        res.requiresSecurityApproval
          ? res.message || `Face verified — sent to Security Guard for ${gateAction} permission!`
          : `Face matched — ${gateAction} allowed for ${res.student?.fullName}!`,
        res.requiresSecurityApproval ? 'info' : 'success'
      );
      void loadData();
    } catch (err) {
      setVerifyResult({ verified: false, reason: err instanceof Error ? err.message : 'Entry denied.' });
      showToast('ENTRY DENIED — Face not recognized!', 'error');
      void loadData();
    } finally {
      setScanning(false);
    }
  };

  if (loading) return <LoadingScreen />;

  const scannerBox = (
    <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border-2 border-[#ded0bb] bg-espresso-950 shadow-lg shadow-bronze-900/10">
      <video
        ref={videoRef}
        playsInline
        muted
        className={`h-full w-full object-cover -scale-x-100 ${cameraActive ? 'opacity-100' : 'opacity-0'}`}
      />
      {!cameraActive && (
        <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center text-[#f5efe6]">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10">
            <ScanFace className="h-7 w-7 text-[#e7a855]" />
          </div>
          <p className="text-sm font-semibold">Camera is paused</p>
          <p className="mt-1 max-w-xs text-xs text-[#f5efe6]/75">Turn on camera for live face recognition.</p>
          <Button
            onClick={() => void startCamera()}
            size="sm"
            className="mt-4 !bg-[#f5efe6] !bg-none !text-[#1f1b16] hover:!bg-[#ebe1d2]"
          >
            <Camera className="h-4 w-4" /> Start Camera
          </Button>
        </div>
      )}
      {cameraActive && (
        <>
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="relative h-56 w-48 sm:h-60 sm:w-52">
              <div className={`absolute left-0 top-0 h-7 w-7 rounded-tl-xl border-l-3 border-t-3 transition-colors ${liveFaceDetected ? 'border-emerald-400' : 'border-[#234b5a]/50'}`} />
              <div className={`absolute right-0 top-0 h-7 w-7 rounded-tr-xl border-r-3 border-t-3 transition-colors ${liveFaceDetected ? 'border-emerald-400' : 'border-[#234b5a]/50'}`} />
              <div className={`absolute bottom-0 left-0 h-7 w-7 rounded-bl-xl border-b-3 border-l-3 transition-colors ${liveFaceDetected ? 'border-emerald-400' : 'border-[#234b5a]/50'}`} />
              <div className={`absolute bottom-0 right-0 h-7 w-7 rounded-br-xl border-b-3 border-r-3 transition-colors ${liveFaceDetected ? 'border-emerald-400' : 'border-[#234b5a]/50'}`} />
              {scanning && (
                <div className="animate-scan-line absolute left-2 right-2 h-0.5 rounded-full bg-emerald-300 shadow-[0_0_12px_rgba(110,231,183,0.9)]" />
              )}
            </div>
          </div>
          <div className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-[#14110e]/80 px-3 py-1 text-[11px] font-medium text-[#f5efe6] backdrop-blur-xs">
            <span className={`h-2 w-2 rounded-full ${!modelsReady ? 'animate-pulse-soft bg-amber-400' : liveFaceDetected ? 'bg-emerald-400' : 'animate-pulse-soft bg-bronze-300'}`} />
            {!modelsReady ? 'Loading Face AI…' : liveFaceDetected ? 'Face Detected — Ready!' : 'Position face in frame'}
          </div>
          <button
            onClick={stopCamera}
            className="absolute right-3 top-3 rounded-full bg-[#14110e]/75 p-2 text-[#f5efe6] backdrop-blur-xs transition hover:bg-rose-600 cursor-pointer"
            title="Stop camera"
          >
            <CameraOff className="h-3.5 w-3.5" />
          </button>
        </>
      )}
    </div>
  );

  // ========== 1. STUDENT VIEW — ONLY Entry / Exit Scan Request (NO Registration!) ==========
  if (isStudent) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Face Entry & Exit"
          description="Only the Warden registers Face ID. Scan your face — if recognized, Entry/Exit is auto-allowed instantly!"
          actions={
            <Link to="/app/attendance">
              <Button variant="outline" size="sm">View My Attendance</Button>
            </Link>
          }
        />

        {(modelError || cameraError) && (
          <Card className="border-rose-200 bg-rose-50 p-4 text-xs text-rose-800">
            {modelError || cameraError}
          </Card>
        )}

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Student Status Card */}
          <Card className="p-6 lg:col-span-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#1f1b16]">Your Face ID Status</h2>
              <Badge tone={faceEnrolled ? 'emerald' : 'amber'}>
                {faceEnrolled ? 'Registered by Warden' : 'Pending Warden'}
              </Badge>
            </div>
            <div className="mt-6 flex flex-col items-center text-center">
              {faceSnapshot ? (
                <img
                  src={faceSnapshot}
                  alt={user?.fullName}
                  className="h-28 w-28 rounded-2xl border-2 border-[#ded0bb] object-cover shadow-md"
                />
              ) : (
                <div className="flex h-28 w-28 items-center justify-center rounded-2xl border-2 border-dashed border-[#ded0bb] bg-[#f5efe6] text-[#234b5a]">
                  <ScanFace className="h-10 w-10" />
                </div>
              )}
              <p className="mt-4 text-base font-semibold text-[#1f1b16]">{user?.fullName}</p>
              <p className="text-xs text-[#706253]">{user?.rollNumber} · Room {user?.roomNumber ?? '—'}</p>

              {faceEnrolled ? (
                <div className="mt-4 w-full rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
                  <div className="flex items-center justify-center gap-1.5 font-semibold">
                    <ShieldCheck className="h-4 w-4" /> Face ID Active
                  </div>
                  <p className="mt-1 text-[11px] text-emerald-800">
                    Registered by Warden {faceEnrolledAt ? `· ${formatDateTime(faceEnrolledAt)}` : ''}
                  </p>
                </div>
              ) : (
                <div className="mt-4 w-full rounded-xl border border-[#e7a855]/50 bg-[#e7a855]/15 p-3 text-xs text-[#6e4714]">
                  <div className="flex items-center justify-center gap-1.5 font-semibold">
                    <Clock className="h-4 w-4" /> Warden Registration Required
                  </div>
                  <p className="mt-1 text-[11px]">
                    Students cannot register their own face. Visit the Warden office to enroll your Face ID.
                  </p>
                </div>
              )}
            </div>

            {verifyResult && (
              <div
                className={`animate-scale-in mt-5 rounded-xl border p-3.5 text-xs ${
                  verifyResult.verified
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-rose-200 bg-rose-50 text-rose-800'
                }`}
              >
                <p className="font-bold">
                  {verifyResult.verified
                    ? `ACCESS GRANTED (${verifyResult.confidence}% match) — Ja Sakte Ho!`
                    : 'ACCESS DENIED — Face Not Recognized'}
                </p>
                <p className="mt-1">{verifyResult.message || verifyResult.reason}</p>
              </div>
            )}
          </Card>

          {/* Student Entry / Exit Scan */}
          <Card className="p-6 lg:col-span-7">
            <h2 className="text-sm font-semibold text-[#1f1b16]">Scan Face for Instant Entry / Exit</h2>
            <p className="mt-0.5 text-xs text-[#706253]">
              Recognized faces are auto-allowed immediately and recorded in your Attendance.
            </p>

            <div className="mt-4">{scannerBox}</div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <Select label="I want to" value={gateAction} onChange={(e) => setGateAction(e.target.value as 'ENTRY' | 'EXIT')}>
                <option value="EXIT">Exit Hostel</option>
                <option value="ENTRY">Enter Hostel</option>
              </Select>
              <Select label="Gate" value={gateName} onChange={(e) => setGateName(e.target.value)}>
                <option value="Main Gate">Main Gate</option>
                <option value="North Gate">North Gate</option>
                <option value="Library Side Gate">Library Side Gate</option>
              </Select>
            </div>

            <Button
              onClick={() => void handleStudentRequest()}
              loading={scanning}
              disabled={!faceEnrolled || !cameraActive || !modelsReady}
              size="lg"
              className="mt-4 w-full"
            >
              <ScanFace className="h-4 w-4" /> Scan My Face &amp; Request {gateAction}
            </Button>
          </Card>
        </div>

        {/* Student Request Status History */}
        <Card className="overflow-hidden">
          <div className="border-b border-[#efe9df] px-6 py-4">
            <h2 className="text-sm font-semibold text-[#1f1b16]">Your Gate Requests &amp; Security Decisions</h2>
          </div>
          {myRequests.length === 0 ? (
            <p className="px-6 py-8 text-center text-xs text-[#938574]">No gate requests submitted yet.</p>
          ) : (
            <div className="divide-y divide-[#efe9df]">
              {myRequests.map((r) => (
                <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-6 py-3.5 text-xs">
                  <div>
                    <p className="font-semibold text-[#1f1b16]">
                      {r.action} · {r.gateName} <span className="font-normal text-[#938574]">({r.matchScore}% face match)</span>
                    </p>
                    <p className="text-[11px] text-[#706253]">
                      {relativeTime(r.createdAt)}
                      {r.decidedByName ? ` · Decided by ${r.decidedByName}` : ' · Waiting for Security Guard…'}
                    </p>
                  </div>
                  <Badge tone={r.status === 'ALLOWED' ? 'emerald' : r.status === 'DENIED' ? 'rose' : 'amber'}>
                    {r.status === 'PENDING' ? 'Waiting Security' : r.status}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    );
  }

  // ========== 2. WARDEN / SUPER ADMIN VIEW — Register Student Face ID ==========
  // ========== 3. SECURITY GUARD VIEW — Allow / Deny Pending Student Requests ==========
  return (
    <div className="space-y-6">
      <PageHeader
        title={isGuard ? 'Security Gate Scanner' : 'Warden Face ID & Entry/Exit'}
        description={
          isGuard
            ? 'Recognized faces are auto-allowed immediately. Unrecognized faces are strictly blocked and logged.'
            : 'Only the Warden registers Face IDs. Recognized faces are auto-allowed for Entry / Exit and logged in Attendance.'
        }
        actions={
          <Link to="/app/attendance">
            <Button variant="outline" size="sm">View Full Attendance</Button>
          </Link>
        }
      />

      {(modelError || cameraError) && (
        <Card className="border-rose-200 bg-rose-50 p-4 text-xs text-rose-800">
          {modelError || cameraError}
        </Card>
      )}

      {pendingRequests.length > 0 && (
        <Card className="overflow-hidden border-[#ded0bb]">
          <div className="flex items-center justify-between border-b border-[#e1d7c8] bg-[#f5efe6]/80 px-6 py-4">
            <h2 className="text-sm font-semibold text-[#1f1b16]">Pending Requests (Legacy Queue)</h2>
            <Badge tone="amber">{pendingRequests.length} Waiting</Badge>
          </div>
          <div className="divide-y divide-[#efe9df]">
            {pendingRequests.map((reqItem) => (
              <div key={reqItem.id} className="flex flex-col justify-between gap-4 px-6 py-4 sm:flex-row sm:items-center">
                <div className="flex items-center gap-3">
                  {reqItem.liveSnapshot || reqItem.enrolledSnapshot ? (
                    <img
                      src={reqItem.liveSnapshot || reqItem.enrolledSnapshot || ''}
                      alt={reqItem.studentName}
                      className="h-14 w-14 rounded-xl border-2 border-[#ded0bb] object-cover shadow-xs"
                    />
                  ) : (
                    <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-cream-200 text-[#234b5a]">
                      <UserCheck className="h-6 w-6" />
                    </div>
                  )}
                  <div className="space-y-0.5 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-[#1f1b16]">{reqItem.studentName}</p>
                      <Badge tone={reqItem.action === 'ENTRY' ? 'emerald' : 'indigo'}>{reqItem.action}</Badge>
                      <Badge tone="emerald">{reqItem.matchScore}% Face Match</Badge>
                    </div>
                    <p className="text-[#564a3e]">
                      {reqItem.rollNumber} · Room {reqItem.roomNumber} · {reqItem.gateName}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Button
                    size="sm"
                    loading={decidingId === reqItem.id}
                    onClick={() => void handleDecision(reqItem, 'ALLOWED')}
                    className="!bg-emerald-600 !bg-none hover:!bg-emerald-700"
                  >
                    <Check className="h-4 w-4" /> Allow {reqItem.action}
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    loading={decidingId === reqItem.id}
                    onClick={() => void handleDecision(reqItem, 'DENIED')}
                  >
                    <X className="h-4 w-4" /> Deny
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Camera Section: Warden ENROLLS / Guard verifies direct walk-up */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="p-6 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#1f1b16]">
                {isWardenOrAdmin
                  ? wardenMode === 'ENROLL'
                    ? 'Warden Face Enrollment Camera'
                    : 'Warden Entry / Exit Face Scanner'
                  : 'Direct Gate Camera (Walk-up Backup)'}
              </h2>
              <p className="text-xs text-[#706253]">
                {enrolledCount} of {residents.length} students registered by Warden
              </p>
            </div>
            {!modelsReady && (
              <Badge tone="indigo">
                <Loader2 className="h-3 w-3 animate-spin" /> Loading Face AI
              </Badge>
            )}
          </div>

          {isWardenOrAdmin && (
            <div className="mt-4 inline-flex rounded-xl border border-[#e1d7c8] bg-[#f5efe6]/80 p-1">
              <button
                type="button"
                onClick={() => {
                  setWardenMode('ENROLL');
                  setVerifyResult(null);
                }}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] cursor-pointer ${
                  wardenMode === 'ENROLL'
                    ? 'bg-[#234b5a] text-[#fcfaf6] ring-1 ring-inset ring-[#234b5a]/25 shadow-xs'
                    : 'text-[#234b5a] hover:bg-[#fffdf9]'
                }`}
              >
                Register Student Face
              </button>
              <button
                type="button"
                onClick={() => {
                  setWardenMode('SCAN');
                  setVerifyResult(null);
                }}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] cursor-pointer ${
                  wardenMode === 'SCAN'
                    ? 'bg-[#234b5a] text-[#fcfaf6] ring-1 ring-inset ring-[#234b5a]/25 shadow-xs'
                    : 'text-[#234b5a] hover:bg-[#fffdf9]'
                }`}
              >
                Scan Entry / Exit
              </button>
            </div>
          )}

          <div className="mt-4">{scannerBox}</div>

          {isWardenOrAdmin && wardenMode === 'ENROLL' ? (
            <div className="mt-4 space-y-3">
              <Select
                label="Select Student to Register / Update Face ID"
                value={enrollTargetId}
                onChange={(e) => setEnrollTargetId(e.target.value)}
              >
                {residents.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.fullName} ({r.rollNumber}) — {r.faceEnrolled ? 'Registered' : 'Not Registered'}
                  </option>
                ))}
              </Select>
              <Button
                size="lg"
                className="w-full"
                loading={scanning}
                disabled={!cameraActive || !modelsReady}
                onClick={() => void handleWardenEnroll()}
              >
                <ScanFace className="h-4 w-4" /> Register Student Face ID
              </Button>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <Select label="Gate Action" value={gateAction} onChange={(e) => setGateAction(e.target.value as 'ENTRY' | 'EXIT')}>
                  <option value="ENTRY">Allow Entry</option>
                  <option value="EXIT">Allow Exit</option>
                </Select>
                <Select label="Gate" value={gateName} onChange={(e) => setGateName(e.target.value)}>
                  <option value="Main Gate">Main Gate</option>
                  <option value="North Gate">North Gate</option>
                  <option value="Library Side Gate">Library Side Gate</option>
                </Select>
              </div>
              <Button
                size="lg"
                className="w-full"
                loading={scanning}
                disabled={!cameraActive || !modelsReady}
                onClick={() => void handleDirectGateScan()}
              >
                <ScanFace className="h-4 w-4" /> Scan Face &amp; Verify {gateAction}
              </Button>
            </div>
          )}
        </Card>

        {/* Right Info Panel */}
        <Card className="p-6 lg:col-span-5">
          <h2 className="text-sm font-semibold text-[#1f1b16]">
            {isWardenOrAdmin && wardenMode === 'ENROLL' ? 'Role Permissions Summary' : 'Face Scan Result'}
          </h2>
          {isWardenOrAdmin && wardenMode === 'ENROLL' ? (
            <div className="mt-4 space-y-3 text-xs text-[#564a3e]">
              <div className="rounded-xl border border-[#e1d7c8] bg-[#f5efe6]/80 p-3.5">
                <p className="font-semibold text-[#1f1b16]">1. Warden Registers Face</p>
                <p className="mt-1">Only Warden / Super Admin can register, update, or remove a student’s Face ID.</p>
              </div>
              <div className="rounded-xl border border-[#e1d7c8] bg-[#f5efe6]/80 p-3.5">
                <p className="font-semibold text-[#1f1b16]">2. Auto-Allow on Face Match</p>
                <p className="mt-1">When a registered face matches, Entry / Exit is instantly auto-allowed &amp; logged in Attendance.</p>
              </div>
              <div className="rounded-xl border border-[#e1d7c8] bg-[#f5efe6]/80 p-3.5">
                <p className="font-semibold text-[#1f1b16]">3. Unrecognized Faces Blocked</p>
                <p className="mt-1">Any unrecognized or unregistered face is strictly denied and alerted in Security logs.</p>
              </div>
            </div>
          ) : !verifyResult ? (
            <div className="mt-4 rounded-2xl border border-dashed border-[#ded0bb] bg-[#f5efe6]/40 px-4 py-10 text-center">
              <ScanFace className="mx-auto h-9 w-9 text-[#234b5a]/70" />
              <p className="mt-2.5 text-xs font-semibold text-[#1f1b16]">Ready for gate check</p>
              <p className="mt-1 text-[11px] text-[#706253]">Approve student requests above or scan directly at the gate.</p>
            </div>
          ) : verifyResult.verified && verifyResult.student ? (
            <div
              className={`animate-scale-in mt-4 space-y-3 rounded-2xl border p-4 ${
                verifyResult.requiresSecurityApproval
                  ? 'border-[#e7a855]/50 bg-[#e7a855]/15'
                  : 'border-emerald-200 bg-emerald-50'
              }`}
            >
              <div
                className={`flex items-center justify-between ${
                  verifyResult.requiresSecurityApproval ? 'text-[#6e4714]' : 'text-emerald-800'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 text-sm font-bold">
                  {verifyResult.requiresSecurityApproval ? (
                    <>
                      <Clock className="h-5 w-5" /> WAITING SECURITY PERMISSION
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-5 w-5" /> VERIFIED &amp; ALLOWED
                    </>
                  )}
                </span>
                <Badge tone={verifyResult.requiresSecurityApproval ? 'amber' : 'emerald'}>
                  {verifyResult.confidence}%
                </Badge>
              </div>
              <p className="text-xs font-semibold text-[#1f1b16]">
                {verifyResult.student.fullName} ({verifyResult.student.rollNumber}) · Room {verifyResult.student.roomNumber}
              </p>
              {verifyResult.requiresSecurityApproval && (
                <p className="text-xs text-[#42382f]">
                  {verifyResult.message || 'Security Guard must click Allow Entry/Exit before the student can pass.'}
                </p>
              )}
            </div>
          ) : (
            <div className="animate-scale-in mt-4 space-y-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-rose-800">
              <div className="flex items-center gap-1.5 text-sm font-bold">
                <ShieldAlert className="h-5 w-5" /> ENTRY DENIED
              </div>
              <p className="text-xs">{verifyResult.reason}</p>
            </div>
          )}
        </Card>
      </div>

      {/* Resident Face ID Status */}
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#efe9df] px-6 py-4">
          <h2 className="text-sm font-semibold text-[#1f1b16]">Resident Face ID Registry</h2>
          <Badge tone={enrolledCount > 0 ? 'emerald' : 'amber'}>
            {enrolledCount} / {residents.length} Registered
          </Badge>
        </div>
        <div className="grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-3">
          {residents.map((r) => (
            <div key={r.id} className="flex items-center justify-between gap-2 rounded-xl border border-[#efe9df] bg-[#f5efe6]/60 px-3.5 py-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                {r.faceSnapshot ? (
                  <img src={r.faceSnapshot} alt={r.fullName} className="h-9 w-9 rounded-full border border-[#ded0bb] object-cover" />
                ) : (
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#ebe1d2] text-xs font-semibold text-[#1f1b16]">
                    {r.fullName.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[#1f1b16]">{r.fullName}</p>
                  <p className="text-[11px] text-[#706253]">{r.rollNumber} · {r.roomNumber}</p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <Badge tone={r.faceEnrolled ? 'emerald' : 'rose'}>
                  {r.faceEnrolled ? 'Active' : 'Pending'}
                </Badge>
                {isWardenOrAdmin && r.faceEnrolled && (
                  <button
                    onClick={() => void handleWardenRemove(r.id)}
                    title="Remove Face ID"
                    className="rounded-lg p-1 text-[#938574] transition hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Recent Gate Activity */}
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#efe9df] px-6 py-4">
          <h2 className="text-sm font-semibold text-[#1f1b16]">Recent Gate Activity</h2>
          <Link to="/app/attendance" className="text-xs font-medium text-[#234b5a] hover:underline">
            View Full Attendance →
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#f5efe6]/80 text-[#706253]">
              <tr>
                <th className="px-6 py-3 font-medium">Resident</th>
                <th className="px-4 py-3 font-medium">Gate</th>
                <th className="px-4 py-3 font-medium">Action</th>
                <th className="px-4 py-3 font-medium">Match</th>
                <th className="px-4 py-3 font-medium">Details</th>
                <th className="px-6 py-3 font-medium">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#efe9df]">
              {gateLogs.slice(0, 8).map((log) => (
                <tr key={log.id}>
                  <td className="px-6 py-3.5">
                    <p className="font-semibold text-[#1f1b16]">{log.studentName}</p>
                    <p className="text-[11px] text-[#938574]">{log.rollNumber} · Room {log.roomNumber}</p>
                  </td>
                  <td className="px-4 py-3.5 text-[#564a3e]">{log.gateName}</td>
                  <td className="px-4 py-3.5">
                    <Badge tone={statusTone(log.action)}>
                      {log.action === 'FLAGGED' ? 'DENIED' : log.action}
                    </Badge>
                  </td>
                  <td className="px-4 py-3.5 font-medium text-[#42382f]">
                    {typeof log.matchScore === 'number' ? `${log.matchScore}%` : '—'}
                  </td>
                  <td className="px-4 py-3.5 text-[#564a3e]">{log.reason}</td>
                  <td className="px-6 py-3.5 text-[#938574]">{formatDateTime(log.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
