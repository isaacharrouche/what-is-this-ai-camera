import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  Camera, 
  RotateCw, 
  Sparkles, 
  AlertCircle, 
  Loader2, 
  HelpCircle,
  X,
  CheckCircle2,
  Image as ImageIcon
} from "lucide-react";

export default function App() {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [permissionState, setPermissionState] = useState<"prompt" | "granted" | "denied" | "loading">("loading");
  const [availableCameras, setAvailableCameras] = useState<MediaDeviceInfo[]>([]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Detect and list available camera devices
  const checkMediaDevices = async () => {
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
        return;
      }
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoDevices = devices.filter(device => device.kind === "videoinput");
      setAvailableCameras(videoDevices);
    } catch (e) {
      console.warn("Could not enumerate camera devices:", e);
    }
  };

  // Turn on/request the camera
  const startCamera = async (mode: "environment" | "user" = facingMode) => {
    setError(null);
    setPermissionState("loading");
    
    // Safety stop existing tracks before opening new ones
    stopCamera();

    try {
      const constraints: MediaStreamConstraints = {
        video: {
          facingMode: mode === "environment" ? { ideal: "environment" } : "user",
          width: { ideal: 1280 },
          height: { ideal: 720 }
        },
        audio: false
      };

      const mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = mediaStream;
      setStream(mediaStream);
      setPermissionState("granted");

      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
      }

      // Check available cameras to offer switcher UI if > 1 exist
      await checkMediaDevices();
    } catch (err: any) {
      console.error("Camera permissions / hardware error:", err);
      setPermissionState("denied");
      
      if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
        setError("Camera permission was denied. Please grant camera permissions using your browser's site settings to use this application.");
      } else if (err.name === "NotFoundError" || err.name === "DevicesNotFoundError") {
        setError("No video capture devices were detected on this environment. Ensure your camera is plugged in or active.");
      } else {
        setError(`Camera connection error: ${err.message || err}`);
      }
    }
  };

  // Safely turn off the camera stream
  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setStream(null);
  };

  // Switch between Rear and Front cameras
  const toggleFacingMode = () => {
    const nextMode = facingMode === "environment" ? "user" : "environment";
    setFacingMode(nextMode);
    startCamera(nextMode);
  };

  // Start initialization
  useEffect(() => {
    if (!capturedImage) {
      startCamera();
    }
    return () => {
      stopCamera();
    };
  }, [capturedImage]);

  // Handle Capture button click
  const takePhoto = () => {
    const video = videoRef.current;
    if (!video || !stream) return;

    try {
      const canvas = document.createElement("canvas");
      // Use natural resolution of the camera stream to get a crisp image
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 480;

      const ctx = canvas.getContext("2d");
      if (ctx) {
        // Correct mirror image for selfie/front camera
        if (facingMode === "user") {
          ctx.translate(canvas.width, 0);
          ctx.scale(-1, 1);
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        
        const dataUrl = canvas.toDataURL("image/jpeg", 0.9);
        setCapturedImage(dataUrl);
        // We can stop camera stream to save CPU while reviewing/analyzing
        stopCamera();
      }
    } catch (e: any) {
      console.error("Failed to capture image:", e);
      setError(`Failed to snapshot current camera frame: ${e.message || e}`);
    }
  };

  // Send snapshot to backend proxy for Gemini analysis
  const analyzePhoto = async () => {
    if (!capturedImage) return;

    setIsAnalyzing(true);
    setError(null);
    setAnalysisResult(null);

    try {
      // Split off metadata prefix to supply raw base64 data to our Express /api/analyze endpoint
      const parts = capturedImage.split(",");
      const rawBase64 = parts[1];
      const mimeTypeMatch = parts[0].match(/data:(.*?);/);
      const mimeType = mimeTypeMatch ? mimeTypeMatch[1] : "image/jpeg";

      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          image: rawBase64,
          mimeType: mimeType
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Server-side analysis error.");
      }

      setAnalysisResult(data.description);
    } catch (err: any) {
      console.error("Analysis Exception:", err);
      setError(err.message || "Could not complete photo analysis. Please try again.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  // Reset screen back to Live camera feed
  const retakePhoto = () => {
    setCapturedImage(null);
    setAnalysisResult(null);
    setError(null);
    startCamera(facingMode);
  };

  return (
    <div id="what-is-this-app" className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-indigo-600 selection:text-white">
      {/* Upper Navigation Header bar */}
      <header className="border-b border-indigo-950 bg-slate-900/40 backdrop-blur-md sticky top-0 z-50 px-4 py-3.5">
        <div className="max-w-md mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            <h1 className="font-display font-bold text-xl tracking-wide bg-gradient-to-r from-white via-indigo-200 to-indigo-400 bg-clip-text text-transparent">
              What Is This?
            </h1>
          </div>
          
          <div className="flex items-center gap-1.5 bg-slate-800/80 px-2.5 py-1 rounded-full text-xs font-semibold text-indigo-300 border border-indigo-900/50">
            <Sparkles className="h-3 w-3 text-indigo-400" />
            Gemini AI
          </div>
        </div>
      </header>

      {/* Main Container tailored as an elegant mockup viewport */}
      <main className="flex-1 max-w-md w-full mx-auto p-4 flex flex-col justify-between gap-6 pb-8">
        
        {/* Banner guidance or current status info */}
        <div className="text-center space-y-1">
          <p className="text-xs font-medium text-slate-400">
            {!capturedImage 
              ? "Position your object inside the viewfinder and capture." 
              : isAnalyzing 
                ? "Sending visual bytes to Gemini AI..." 
                : analysisResult 
                  ? "Analysis Complete" 
                  : "Review your photo before sending for identification."
            }
          </p>
        </div>

        {/* The Viewfinder/Viewport Panel */}
        <div className="relative w-full aspect-square md:aspect-[4/5] bg-slate-900 rounded-3xl border border-indigo-950 shadow-2xl overflow-hidden flex flex-col items-center justify-center group">
          
          {/* Animated retro scanning laser - only visible during live streaming */}
          {!capturedImage && stream && (
            <div className="absolute top-0 inset-x-0 h-0.5 bg-indigo-500/80 shadow-[0_0_12px_#6366f1] animate-[scan_3s_ease-in-out_infinite] z-20 pointer-events-none" />
          )}

          {/* Style rule for our vertical scanner laser animation */}
          <style>{`
            @keyframes scan {
              0% { top: 4%; opacity: 0; }
              5% { opacity: 0.8; }
              95% { opacity: 0.8; }
              100% { top: 96%; opacity: 0; }
            }
          `}</style>

          {/* Active Error view fallback inside screen panel */}
          {error && !isAnalyzing && (
            <div className="absolute inset-0 bg-slate-950/95 flex flex-col items-center justify-center p-6 text-center z-30 animate-fade-in">
              <div className="p-3 bg-red-950/40 rounded-full border border-red-500/30 text-red-400 mb-3">
                <AlertCircle className="h-8 w-8" />
              </div>
              <p className="font-semibold text-red-400 text-sm mb-4">{error}</p>
              
              {!capturedImage && (
                <button
                  onClick={() => startCamera(facingMode)}
                  className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 font-medium text-xs rounded-full border border-indigo-400/20 shadow-lg active:scale-95 transition"
                >
                  Retry Connecting Camera
                </button>
              )}
            </div>
          )}

          {/* Status Loading prompt while camera permissions initiate */}
          {permissionState === "loading" && !capturedImage && !error && (
            <div className="absolute inset-0 bg-slate-900 flex flex-col items-center justify-center p-6 text-center z-10">
              <Loader2 className="h-10 w-10 text-indigo-500 animate-spin mb-3" />
              <p className="text-slate-400 text-sm font-medium">Requesting camera context...</p>
            </div>
          )}

          {/* Guide prompt if permissions were blocked */}
          {permissionState === "denied" && !error && (
            <div className="absolute inset-0 bg-slate-950 flex flex-col items-center justify-center p-6 text-center z-20">
              <HelpCircle className="h-10 w-10 text-amber-500 mb-3" />
              <p className="font-semibold text-slate-200 text-sm mb-2">Camera Permissions Required</p>
              <p className="text-slate-400 text-xs max-w-xs mb-4 leading-relaxed">
                This app uses the rear-facing camera to take snapshots of items. Please click "Allow" on the browser popup or head to site preferences.
              </p>
              <button
                onClick={() => startCamera(facingMode)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-semibold rounded-lg border border-slate-700 transition"
              >
                Trigger Permission Dialog
              </button>
            </div>
          )}

          {/* View Mode One: Video Feed */}
          <div className={`w-full h-full ${capturedImage ? "hidden" : "block"}`}>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover"
            />
            
            {/* Viewfinder Bounding Reticle overlay */}
            <div className="absolute inset-0 pointer-events-none flex items-center justify-center z-10">
              <div className="w-56 h-56 md:w-64 md:h-64 border-2 border-dashed border-white/25 rounded-3xl relative">
                <span className="absolute -top-1 -left-1 w-6 h-6 border-t-4 border-l-4 border-indigo-400 rounded-tl-xl" />
                <span className="absolute -top-1 -right-1 w-6 h-6 border-t-4 border-r-4 border-indigo-400 rounded-tr-xl" />
                <span className="absolute -bottom-1 -left-1 w-6 h-6 border-b-4 border-l-4 border-indigo-400 rounded-bl-xl" />
                <span className="absolute -bottom-1 -right-1 w-6 h-6 border-b-4 border-r-4 border-indigo-400 rounded-br-xl" />
                <div className="absolute inset-0 bg-indigo-500/5 animate-pulse rounded-3xl" />
              </div>
            </div>

            {/* Float Controller Overlay: Swapper/Camera switcher */}
            {availableCameras.length > 1 && (
              <button
                onClick={toggleFacingMode}
                className="absolute top-4 right-4 bg-slate-950/70 hover:bg-slate-900 border border-slate-800/80 text-white p-2.5 rounded-full backdrop-blur-md active:scale-90 transition z-20"
                title="Switch camera"
              >
                <RotateCw className="h-4.5 w-4.5" />
              </button>
            )}

            {/* Rear-camera confirmation badge */}
            <div className="absolute bottom-4 left-4 bg-slate-950/70 text-slate-300 font-semibold text-[10px] uppercase tracking-wider px-2.5 py-1 rounded-full border border-slate-800/50 backdrop-blur-md z-10">
              {facingMode === "environment" ? "Rear Lens Active" : "Front Lens Active"}
            </div>
          </div>

          {/* View Mode Two: Frozen Captured Image display */}
          {capturedImage && (
            <div className="absolute inset-0 w-full h-full bg-slate-950">
              <img
                src={capturedImage}
                alt="Captured Snapshot for Identification"
                className="w-full h-full object-cover"
              />

              {/* Loader Skeleton overlay when calling Gemini API */}
              <AnimatePresence>
                {isAnalyzing && (
                  <motion.div 
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="absolute inset-0 bg-slate-950/75 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center z-30"
                  >
                    <div className="relative mb-4 flex items-center justify-center">
                      <div className="h-14 w-14 rounded-full border-4 border-indigo-500/20 border-t-indigo-500 animate-spin" />
                      <Sparkles className="h-6 w-6 text-indigo-400 absolute animate-pulse" />
                    </div>
                    
                    <motion.div
                      initial={{ y: 5 }}
                      animate={{ y: 0 }}
                      className="space-y-1.5"
                    >
                      <p className="font-semibold text-slate-100 text-sm">Uploading photo...</p>
                      <p className="text-xs text-indigo-300/80 font-medium">Gemini is finding features and materials...</p>
                    </motion.div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
        </div>

        {/* Dynamic bottom output section for results or instructions */}
        <div className="space-y-4">
          <AnimatePresence mode="wait">
            {analysisResult && (
              <motion.div
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.3 }}
                className="bg-indigo-950/30 border border-indigo-900/40 rounded-2xl p-4.5 space-y-2.5 shadow-xl backdrop-blur"
              >
                <div className="flex items-center gap-2 text-indigo-300 font-display font-semibold text-xs tracking-wider uppercase">
                  <CheckCircle2 className="h-4 w-4 text-indigo-400" />
                  Gemini Identified:
                </div>
                <p className="text-sm text-slate-100 leading-relaxed font-normal">
                  {analysisResult}
                </p>
              </motion.div>
            )}
            
            {!analysisResult && !isAnalyzing && !capturedImage && (
              <div className="h-10 text-center flex items-center justify-center text-slate-500 text-xs bg-slate-900/30 rounded-xl border border-dashed border-slate-900 px-3">
                Tap the shutter below to lock in a detail
              </div>
            )}
          </AnimatePresence>

          {/* Action Controllers */}
          <div className="flex flex-col gap-3">
            <AnimatePresence mode="wait">
              {/* Scene One: Stream is running, Shutter is ready to take a photo */}
              {!capturedImage && (
                <motion.div
                  key="shutter-controls"
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  className="flex items-center justify-center py-2"
                >
                  <button
                    onClick={takePhoto}
                    disabled={permissionState !== "granted"}
                    className="h-18 w-18 rounded-full border-4 border-slate-800 bg-white hover:bg-slate-100 shadow-2xl flex items-center justify-center active:scale-90 disabled:opacity-40 disabled:pointer-events-none transition duration-150 relative group"
                    title="Capture image"
                  >
                    <div className="h-12 w-12 rounded-full border border-slate-300 bg-white group-hover:scale-105 active:scale-95 transition" />
                    <Camera className="h-5 w-5 text-slate-800 absolute pointer-events-none" />
                  </button>
                </motion.div>
              )}

              {/* Scene Two: Review screens with options to retake or submit */}
              {capturedImage && (
                <motion.div
                  key="review-controls"
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="w-full flex gap-3"
                >
                  <button
                    onClick={retakePhoto}
                    disabled={isAnalyzing}
                    className="flex-1 py-3 px-4 bg-slate-900 hover:bg-slate-800 border border-slate-800 font-semibold text-xs text-slate-300 rounded-xl active:scale-95 disabled:opacity-50 transition flex items-center justify-center gap-1.5"
                  >
                    <X className="h-3.5 w-3.5" />
                    {analysisResult ? "Scan Another" : "Retake Photo"}
                  </button>

                  {!analysisResult && (
                    <button
                      onClick={analyzePhoto}
                      disabled={isAnalyzing}
                      className="flex-1 py-3 px-4 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-semibold text-xs rounded-xl shadow-lg shadow-indigo-600/10 active:scale-95 disabled:opacity-50 transition flex items-center justify-center gap-1.5"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-indigo-200" />
                      Analyze Photo
                    </button>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </main>

      {/* Footer copyright notice */}
      <footer className="py-4 border-t border-indigo-950/40 bg-slate-950 text-center">
        <p className="text-[10px] text-slate-600 font-mono">
          "What Is This?" &copy; 2026 &bull; Secured with Server-Side Gemini API Proxies
        </p>
      </footer>
    </div>
  );
}
