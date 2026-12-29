import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ScanFace,
  Sparkles,
  Upload,
  UserCheck,
} from 'lucide-react';
import { useGymStore } from '../../store/GymStoreContext';
import type { MemberRecord } from '../../types/gym';
import {
  buildSimulatedThumbnail,
  computeSignatureFromElement,
  findBestFaceMatch,
  type FaceMatchResult,
} from '../../utils/faceRecognition';
import {
  deriveMembershipStatus,
  formatShortDate,
  getInitials,
} from '../../utils/helpers';
import { Avatar, Modal, StatusText } from '../ui/Primitives';

interface FaceScanModalProps {
  open: boolean;
  mode: 'checkin' | 'enroll';
  preselectedMemberId?: string;
  onClose: () => void;
  onCheckedIn?: (memberId: string) => void;
}

export function FaceScanModal({
  open,
  mode,
  preselectedMemberId,
  onClose,
  onCheckedIn,
}: FaceScanModalProps) {
  const {
    config,
    members,
    recordAttendance,
    enrollMemberFace,
    pushToast,
  } = useGymStore();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraState, setCameraState] = useState<'idle' | 'starting' | 'ready' | 'unavailable'>('idle');
  const [cameraMessage, setCameraMessage] = useState('');
  const [scanning, setScanning] = useState(false);

  const activeMembers = useMemo(
    () => members.filter((m) => m.accountStatus === 'active'),
    [members],
  );
  const enrolledMembers = useMemo(
    () => activeMembers.filter((m) => Boolean(m.faceTemplateSignature?.length)),
    [activeMembers],
  );

  const [targetEnrollMemberId, setTargetEnrollMemberId] = useState(
    preselectedMemberId ?? activeMembers[0]?.id ?? '',
  );
  const [simMemberId, setSimMemberId] = useState(
    preselectedMemberId ?? enrolledMembers[0]?.id ?? activeMembers[0]?.id ?? '',
  );
  const [matchResult, setMatchResult] = useState<FaceMatchResult | null>(null);
  const [unmatchedPreview, setUnmatchedPreview] = useState<string | null>(null);
  const [overrideReason, setOverrideReason] = useState('');
  const [duplicateConfirmPrompt, setDuplicateConfirmPrompt] = useState<string | null>(null);
  const [consentChecked, setConsentChecked] = useState(true);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraState('unavailable');
      setCameraMessage('Camera API unavailable in this browser. Upload a photo or use demo scan below.');
      return;
    }
    setCameraState('starting');
    setCameraMessage('');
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
      setCameraState('ready');
    } catch {
      setCameraState('unavailable');
      setCameraMessage(
        'Camera permission denied or no webcam detected. Upload a photo or run a simulated scan below.',
      );
    }
  }, []);

  useEffect(() => {
    if (!open) {
      stopCamera();
      setMatchResult(null);
      setUnmatchedPreview(null);
      setOverrideReason('');
      setDuplicateConfirmPrompt(null);
      setScanning(false);
      return;
    }
    setTargetEnrollMemberId(preselectedMemberId ?? activeMembers[0]?.id ?? '');
    setSimMemberId(preselectedMemberId ?? enrolledMembers[0]?.id ?? activeMembers[0]?.id ?? '');
    setMatchResult(null);
    setUnmatchedPreview(null);
    setOverrideReason('');
    setDuplicateConfirmPrompt(null);
    startCamera();
    return () => {
      stopCamera();
    };
  }, [open, preselectedMemberId, activeMembers, enrolledMembers, startCamera, stopCamera]);

  const handleCaptureElement = useCallback(
    (source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement) => {
      setScanning(true);
      setMatchResult(null);
      setUnmatchedPreview(null);
      setDuplicateConfirmPrompt(null);

      window.setTimeout(() => {
        const { signature, thumbnailDataUrl } = computeSignatureFromElement(source);

        if (mode === 'enroll') {
          if (!consentChecked) {
            pushToast('warning', 'Member consent required', 'Confirm member consent before saving face template.');
            setScanning(false);
            return;
          }
          const member = members.find((m) => m.id === targetEnrollMemberId);
          if (!member) {
            setScanning(false);
            return;
          }
          enrollMemberFace(member.id, signature, thumbnailDataUrl);
          setScanning(false);
          onClose();
          return;
        }

        // Check-in match mode
        const match = findBestFaceMatch(signature, activeMembers, 0.55);
        if (match) {
          setMatchResult(match);
        } else {
          setUnmatchedPreview(thumbnailDataUrl);
        }
        setScanning(false);
      }, 450);
    },
    [
      mode,
      consentChecked,
      members,
      targetEnrollMemberId,
      activeMembers,
      enrollMemberFace,
      onClose,
      pushToast,
    ],
  );

  const handleCaptureWebcam = () => {
    if (videoRef.current && cameraState === 'ready') {
      handleCaptureElement(videoRef.current);
    }
  };

  const handleUploadFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        handleCaptureElement(img);
      };
      if (typeof reader.result === 'string') {
        img.src = reader.result;
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSimulatedScan = () => {
    const targetId = mode === 'enroll' ? targetEnrollMemberId : simMemberId;
    const member = members.find((m) => m.id === targetId);
    if (!member) return;

    setScanning(true);
    setMatchResult(null);
    setUnmatchedPreview(null);
    setDuplicateConfirmPrompt(null);

    window.setTimeout(() => {
      if (mode === 'enroll') {
        if (!consentChecked) {
          pushToast('warning', 'Member consent required', 'Confirm member consent before saving face template.');
          setScanning(false);
          return;
        }
        const sim = buildSimulatedThumbnail(getInitials(member.fullName));
        enrollMemberFace(member.id, sim.signature, sim.thumbnailDataUrl);
        setScanning(false);
        onClose();
        return;
      }

      setMatchResult({
        member,
        similarity: 0.94,
        matchPercent: 97,
      });
      setScanning(false);
    }, 550);
  };

  const matchedMember: MemberRecord | null = matchResult?.member ?? null;
  const matchedStatus = matchedMember
    ? deriveMembershipStatus(matchedMember, config.expiryWarningDays, undefined, config.timezone)
    : 'expired';
  const isRestricted =
    matchedStatus === 'expired' ||
    matchedStatus === 'paused' ||
    matchedStatus === 'upcoming' ||
    matchedStatus === 'cancelled';

  const handleConfirmCheckIn = (allowDuplicate = false) => {
    if (!matchedMember) return;
    const res = recordAttendance({
      memberId: matchedMember.id,
      accessPoint: 'Face Scanner',
      overrideReason: isRestricted ? overrideReason : undefined,
      allowDuplicateConfirm: allowDuplicate,
    });
    if (res.duplicateWarning) {
      setDuplicateConfirmPrompt(res.message);
      return;
    }
    if (res.requiresOverride) {
      pushToast('warning', 'Override reason required', res.message);
      return;
    }
    if (res.ok) {
      onCheckedIn?.(matchedMember.id);
      onClose();
    }
  };

  const targetEnrollMember = members.find((m) => m.id === targetEnrollMemberId);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={mode === 'enroll' ? 'Enroll Member Face ID' : 'Face Scan Check-In'}
      subtitle={
        mode === 'enroll'
          ? 'Capture a face template on this device with explicit member consent.'
          : 'Match a member face to mark attendance at Shambhu Health Club.'
      }
      maxWidth="max-w-2xl"
    >
      <div className="space-y-5">
        {mode === 'enroll' && (
          <div className="rounded-lg bg-[#12131a] border border-[#3c4a42]/30 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] text-[#86948a]">Enrolling Member</p>
              <select
                aria-label="Member to enroll face"
                value={targetEnrollMemberId}
                onChange={(e) => setTargetEnrollMemberId(e.target.value)}
                disabled={Boolean(preselectedMemberId)}
                className="mt-1 w-full sm:w-auto rounded-lg bg-[#1a1b22] border border-[#3c4a42]/45 px-3 py-1.5 text-xs text-[#e3e1ec] disabled:opacity-75"
              >
                {activeMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fullName} ({m.id})
                  </option>
                ))}
              </select>
            </div>
            {targetEnrollMember?.faceEnrolledAt && (
              <span className="text-[11px] text-amber-300">
                Re-enrolling will replace the existing template
              </span>
            )}
          </div>
        )}

        {/* Camera viewport */}
        <div className="relative rounded-xl bg-[#0d0e15] border border-[#3c4a42]/45 overflow-hidden aspect-[4/3] max-h-[300px] w-full flex items-center justify-center">
          <video
            ref={videoRef}
            playsInline
            muted
            className={`w-full h-full object-cover scale-x-[-1] ${cameraState === 'ready' ? 'block' : 'hidden'}`}
          />

          {cameraState !== 'ready' && (
            <div className="px-6 text-center space-y-2.5">
              <div className="w-12 h-12 rounded-full bg-[#1a1b22] border border-[#3c4a42]/45 flex items-center justify-center mx-auto text-[#4edea3]">
                {cameraState === 'starting' ? (
                  <Camera className="w-5 h-5" />
                ) : (
                  <ScanFace className="w-6 h-6" />
                )}
              </div>
              <p className="text-xs font-medium text-[#e3e1ec]">
                {cameraState === 'starting'
                  ? 'Starting webcam...'
                  : 'Camera unavailable'}
              </p>
              {cameraMessage && (
                <p className="text-[11px] text-[#86948a] max-w-sm mx-auto">{cameraMessage}</p>
              )}
            </div>
          )}

          {/* Emerald target corner guide overlay */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div
              className={`w-44 h-48 sm:w-52 sm:h-56 relative transition-colors ${
                scanning ? 'opacity-100' : 'opacity-80'
              }`}
            >
              <span className="absolute top-0 left-0 w-7 h-7 border-t-2 border-l-2 border-[#4edea3] rounded-tl-xl" />
              <span className="absolute top-0 right-0 w-7 h-7 border-t-2 border-r-2 border-[#4edea3] rounded-tr-xl" />
              <span className="absolute bottom-0 left-0 w-7 h-7 border-b-2 border-l-2 border-[#4edea3] rounded-bl-xl" />
              <span className="absolute bottom-0 right-0 w-7 h-7 border-b-2 border-r-2 border-[#4edea3] rounded-br-xl" />
              {scanning && (
                <div className="absolute inset-x-2 top-1/2 h-0.5 bg-[#4edea3]/90 shadow-[0_0_12px_#4edea3]" />
              )}
            </div>
          </div>

          <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-[11px]">
            <span className="px-2.5 py-1 rounded-md bg-[#12131a]/85 border border-[#3c4a42]/45 text-[#bbcabf]">
              {scanning
                ? 'Analyzing face template...'
                : cameraState === 'ready'
                  ? 'Align face inside frame'
                  : 'Use Photo Upload or Demo Scan'}
            </span>
            {mode === 'checkin' && (
              <span className="px-2.5 py-1 rounded-md bg-[#12131a]/85 border border-[#3c4a42]/45 text-[#4edea3] font-mono tabular-nums">
                {enrolledMembers.length} enrolled
              </span>
            )}
          </div>
        </div>

        {/* Consent checkbox in enroll mode */}
        {mode === 'enroll' && (
          <label className="flex items-start gap-2.5 text-xs text-[#bbcabf] cursor-pointer">
            <input
              type="checkbox"
              checked={consentChecked}
              onChange={(e) => setConsentChecked(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-[#3c4a42] bg-[#12131a] text-[#10b981]"
            />
            <span>
              Member gave explicit consent to store a local face template strictly for attendance check-in. Template can be removed anytime.
            </span>
          </label>
        )}

        {/* Primary Capture & Upload actions */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={cameraState !== 'ready' || scanning}
            onClick={handleCaptureWebcam}
            className="flex-1 min-w-[160px] py-2.5 px-4 rounded-lg bg-[#10b981] text-[#002e1d] text-xs font-semibold hover:bg-[#4edea3] transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-40"
          >
            <Camera className="w-4 h-4" />
            {mode === 'enroll' ? 'Capture & Enroll' : 'Capture & Match'}
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleUploadFile}
            className="hidden"
          />
          <button
            type="button"
            disabled={scanning}
            onClick={() => fileInputRef.current?.click()}
            className="py-2.5 px-4 rounded-lg bg-[#292931] text-[#e3e1ec] text-xs font-medium hover:bg-[#33343c] transition-colors inline-flex items-center gap-2 disabled:opacity-40"
          >
            <Upload className="w-4 h-4" />
            Upload Photo
          </button>
        </div>

        {/* Demo / fallback scan strip */}
        <div className="rounded-lg bg-[#12131a] border border-[#3c4a42]/25 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-[#bbcabf] min-w-0">
            <Sparkles className="w-4 h-4 text-[#7bd0ff] shrink-0" />
            <span className="truncate">No webcam? Simulate scan:</span>
          </div>
          <div className="flex items-center gap-2">
            {mode === 'checkin' && (
              <select
                aria-label="Member for simulated face scan"
                value={simMemberId}
                onChange={(e) => setSimMemberId(e.target.value)}
                className="rounded-lg bg-[#1a1b22] border border-[#3c4a42]/45 px-2.5 py-1.5 text-xs text-[#e3e1ec] max-w-[190px]"
              >
                {activeMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fullName}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              disabled={scanning}
              onClick={handleSimulatedScan}
              className="px-3 py-1.5 rounded-lg bg-[#292931] text-[#7bd0ff] text-xs font-semibold hover:bg-[#33343c] whitespace-nowrap disabled:opacity-40"
            >
              {mode === 'enroll' ? 'Simulate Enroll' : 'Simulate Match'}
            </button>
          </div>
        </div>

        {/* Unmatched notice */}
        {mode === 'checkin' && unmatchedPreview && !matchedMember && (
          <div className="rounded-xl bg-amber-500/10 border border-amber-400/30 p-4 flex items-center gap-3.5 text-xs text-amber-200">
            <img
              src={unmatchedPreview}
              alt="Scanned face preview"
              className="w-12 h-12 rounded-lg object-cover border border-amber-400/40 shrink-0"
            />
            <div className="space-y-0.5">
              <p className="font-semibold">No matching face template found</p>
              <p className="text-[11px] text-amber-200/80">
                Enroll the member&apos;s face from their profile first, improve lighting, or use Manual Lookup.
              </p>
            </div>
          </div>
        )}

        {/* Match result card */}
        {mode === 'checkin' && matchedMember && (
          <div className="rounded-xl bg-[#12131a] border border-[#4edea3]/40 p-4 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3.5">
                {matchedMember.faceThumbnailDataUrl ? (
                  <img
                    src={matchedMember.faceThumbnailDataUrl}
                    alt={matchedMember.fullName}
                    className="w-12 h-12 rounded-lg object-cover border border-[#4edea3]/50 shrink-0"
                  />
                ) : (
                  <Avatar name={matchedMember.fullName} size="lg" />
                )}
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-sm font-semibold text-[#e3e1ec]">
                      {matchedMember.fullName}
                    </p>
                    <StatusText status={matchedStatus} />
                  </div>
                  <p className="text-[11px] text-[#86948a] font-mono tabular-nums mt-0.5">
                    {matchedMember.id} · {matchedMember.planNameSnapshot} · Ends{' '}
                    {formatShortDate(matchedMember.endDate)}
                  </p>
                </div>
              </div>
              <div className="text-left sm:text-right shrink-0">
                <p className="text-[11px] text-[#86948a]">Face Match</p>
                <p className="text-lg font-mono tabular-nums font-semibold text-[#4edea3]">
                  {matchResult?.matchPercent ?? 0}%
                </p>
              </div>
            </div>

            {isRestricted && (
              <div className="rounded-lg bg-amber-500/10 border border-amber-400/30 p-3 space-y-2">
                <div className="flex items-start gap-2 text-xs text-amber-200">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <p>
                    Membership is <strong>{matchedStatus}</strong>. Enter an audited override reason to check in.
                  </p>
                </div>
                <textarea
                  rows={2}
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  placeholder="Required override reason..."
                  className="w-full rounded-lg bg-[#1a1b22] border border-[#3c4a42]/45 px-3 py-1.5 text-xs text-[#e3e1ec]"
                />
              </div>
            )}

            {duplicateConfirmPrompt && (
              <div className="rounded-lg bg-amber-500/10 border border-amber-400/30 p-3 text-xs text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span>{duplicateConfirmPrompt}</span>
                <button
                  type="button"
                  onClick={() => handleConfirmCheckIn(true)}
                  className="px-3 py-1.5 rounded-lg bg-[#10b981] text-[#002e1d] font-semibold whitespace-nowrap"
                >
                  Confirm Second Visit
                </button>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setMatchResult(null);
                  setDuplicateConfirmPrompt(null);
                }}
                className="px-3.5 py-2 rounded-lg bg-[#292931] text-xs text-[#e3e1ec]"
              >
                Scan Again
              </button>
              <button
                type="button"
                onClick={() => handleConfirmCheckIn(false)}
                className="px-4 py-2 rounded-lg bg-[#10b981] text-[#002e1d] text-xs font-semibold hover:bg-[#4edea3] inline-flex items-center gap-1.5"
              >
                {duplicateConfirmPrompt ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    Mark Attendance
                  </>
                ) : (
                  <>
                    <UserCheck className="w-4 h-4" />
                    Mark Attendance
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        <p className="text-[11px] text-[#86948a]">
          Processing stays local in your browser. Attendance records preserve actor, timestamp, cooldown guards, and override audits.
        </p>
      </div>
    </Modal>
  );
}
