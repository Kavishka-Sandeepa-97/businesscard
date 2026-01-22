import { useState, useRef, useEffect } from "react";
import { Camera, X, FlipHorizontal, Zap, ZapOff, Check } from "lucide-react";
import { Button } from "@/components/ui/button.jsx";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";

export const CameraCapture = ({ onCapture, onBatchCapture, onMultiSideCapture, onClose }) => {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const guideRef = useRef(null);
  const [stream, setStream] = useState(null);
  const [facingMode, setFacingMode] = useState("environment");
  const [flashEnabled, setFlashEnabled] = useState(false);
  const [captureMode, setCaptureMode] = useState("multi-side");
  const [capturedCards, setCapturedCards] = useState([]);

  useEffect(() => {
    startCamera();
    return () => {
      stopCamera();
    };
  }, [facingMode]);

  const startCamera = async () => {
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode,
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
      });
      
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
      }
      setStream(mediaStream);
    } catch (error) {
      toast.error("Could not access camera. Please check permissions.");
      console.error("Camera error:", error);
    }
  };

  const stopCamera = () => {
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
    }
  };

  const captureImage = async () => {
    if (!videoRef.current || !canvasRef.current) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;
    const context = canvas.getContext("2d");

    if (!context) return;

    // Apply flash effect
    if (flashEnabled && stream) {
      const track = stream.getVideoTracks()[0];
      const capabilities = track.getCapabilities();
      
      if (capabilities.torch) {
        await track.applyConstraints({
          advanced: [{ torch: true }],
        });
        
        setTimeout(async () => {
          await track.applyConstraints({
            advanced: [{ torch: false }],
          });
        }, 100);
      }
    }

    // Compute crop from on-screen guide frame relative to video with object-cover
    const guideEl = guideRef.current;
    const videoRect = video.getBoundingClientRect();
    const guideRect = guideEl?.getBoundingClientRect();

    // Defaults to full video if guide is missing
    let srcX = 0, srcY = 0, srcW = video.videoWidth, srcH = video.videoHeight;

    if (guideRect) {
      // object-cover scaling
      const scale = Math.max(videoRect.width / video.videoWidth, videoRect.height / video.videoHeight);
      const contentW = video.videoWidth * scale;
      const contentH = video.videoHeight * scale;
      const offsetX = (contentW - videoRect.width) / 2;
      const offsetY = (contentH - videoRect.height) / 2;

      // Guide position inside the video element (CSS pixels)
      const relX = guideRect.left - videoRect.left;
      const relY = guideRect.top - videoRect.top;

      // Map to source video pixels
      srcX = (relX + offsetX) / scale;
      srcY = (relY + offsetY) / scale;
      srcW = guideRect.width / scale;
      srcH = guideRect.height / scale;

      // Clamp to bounds
      const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
      srcX = clamp(srcX, 0, video.videoWidth - 1);
      srcY = clamp(srcY, 0, video.videoHeight - 1);
      srcW = clamp(srcW, 1, video.videoWidth - srcX);
      srcH = clamp(srcH, 1, video.videoHeight - srcY);
    }

    // Output at high resolution keeping the same aspect as the guide
    const outputWidth = 1600;
    const outputHeight = Math.round(outputWidth * (srcH / srcW));
    canvas.width = outputWidth;
    canvas.height = outputHeight;

    // Draw cropped area
    context.drawImage(
      video,
      srcX, srcY, srcW, srcH,
      0, 0, outputWidth, outputHeight
    );

    // Optimize image quality
    canvas.toBlob(
      (blob) => {
        if (blob) {
          if (captureMode === "single") {
            onCapture(blob);
            stopCamera();
          } else if (captureMode === "multi-side") {
            // Multi-side mode: max 2 images (front and back)
            const newCards = [...capturedCards, blob];
            setCapturedCards(newCards);
            const side = newCards.length === 1 ? "front" : "back";
            toast.success(`Card ${side} captured`);
            
            if (newCards.length === 2 && onMultiSideCapture) {
              // Automatically finish after 2 sides
              setTimeout(() => {
                onMultiSideCapture(newCards);
                stopCamera();
              }, 500);
            }
          } else {
            // Batch mode: add to collection
            setCapturedCards(prev => [...prev, blob]);
            toast.success(`Card ${capturedCards.length + 1} captured`);
          }
        }
      },
      "image/jpeg",
      0.95
    );
  };

  const toggleCamera = () => {
    setFacingMode((prev) => (prev === "user" ? "environment" : "user"));
  };

  const finishCapture = () => {
    if (capturedCards.length === 0) {
      toast.error("No cards captured yet");
      return;
    }
    
    if (captureMode === "multi-side" && onMultiSideCapture) {
      onMultiSideCapture(capturedCards);
    } else if (captureMode === "batch" && onBatchCapture) {
      onBatchCapture(capturedCards);
    }
    stopCamera();
  };

  const handleClose = () => {
    if ((captureMode === "batch" || captureMode === "multi-side") && capturedCards.length > 0) {
      if (confirm(`You have ${capturedCards.length} captured image(s). Discard them?`)) {
        onClose();
      }
    } else {
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-background">
      <div className="relative h-full w-full">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="h-full w-full object-cover"
        />
        
        <canvas ref={canvasRef} className="hidden" />

        {/* Controls Overlay */}
        <div className="absolute inset-0 flex flex-col">
          {/* Top Bar */}
          <div className="flex flex-col gap-2 p-4 bg-gradient-to-b from-background/90 to-transparent">
            <div className="flex items-center justify-between">
              <Button
                variant="ghost"
                size="icon"
                onClick={handleClose}
                className="text-foreground hover:bg-background/50"
              >
                <X className="h-6 w-6" />
              </Button>
              
              <div className="flex gap-2">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setFlashEnabled(!flashEnabled)}
                  className="text-foreground hover:bg-background/50"
                >
                  {flashEnabled ? (
                    <Zap className="h-6 w-6" />
                  ) : (
                    <ZapOff className="h-6 w-6" />
                  )}
                </Button>
                
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={toggleCamera}
                  className="text-foreground hover:bg-background/50"
                >
                  <FlipHorizontal className="h-6 w-6" />
                </Button>
              </div>
            </div>

            {/* Capture Mode Selector - Full Width */}
            <div className="flex gap-2 bg-background/70 backdrop-blur-sm rounded-lg p-1.5 w-full">
              <Button
                variant={captureMode === "multi-side" ? "default" : "ghost"}
                size="sm"
                onClick={() => setCaptureMode("multi-side")}
                className="text-xs flex-1"
                disabled={capturedCards.length > 0}
              >
                Both Sides
              </Button>
              <Button
                variant={captureMode === "single" ? "default" : "ghost"}
                size="sm"
                onClick={() => setCaptureMode("single")}
                className="text-xs flex-1"
                disabled={capturedCards.length > 0}
              >
                Single
              </Button>
              <Button
                variant={captureMode === "batch" ? "default" : "ghost"}
                size="sm"
                onClick={() => setCaptureMode("batch")}
                className="text-xs flex-1"
                disabled={capturedCards.length > 0}
              >
                Batch
              </Button>
            </div>
          </div>

          {/* Center Guide */}
          <div className="flex-1 flex items-center justify-center p-8">
            <div className="w-full max-w-md aspect-[1.586/1] border-2 border-primary/50 rounded-lg shadow-[0_0_20px_rgba(var(--primary),0.3)]" ref={guideRef} />
          </div>

          {/* Bottom Bar */}
          <div className="p-8 bg-gradient-to-t from-background/80 to-transparent">
            {/* Counter and Done Button for multi-side and batch modes */}
            {(captureMode === "multi-side" || captureMode === "batch") && capturedCards.length > 0 && (
              <div className="flex items-center justify-center gap-4 mb-4">
                <Badge className="bg-primary text-primary-foreground px-4 py-2">
                  {captureMode === "multi-side" 
                    ? `${capturedCards.length}/2 sides captured`
                    : `${capturedCards.length} card${capturedCards.length !== 1 ? 's' : ''} captured`
                  }
                </Badge>
                {captureMode === "batch" && (
                  <Button
                    size="lg"
                    onClick={finishCapture}
                    className="bg-green-600 hover:bg-green-700"
                  >
                    <Check className="h-5 w-5 mr-2" />
                    Done
                  </Button>
                )}
              </div>
            )}

            <div className="flex items-center justify-center">
              <Button
                size="lg"
                onClick={captureImage}
                className="h-20 w-20 rounded-full bg-primary hover:bg-primary-dark transition-all duration-300 shadow-elevated"
                disabled={captureMode === "multi-side" && capturedCards.length >= 2}
              >
                <Camera className="h-10 w-10" />
              </Button>
            </div>
            <p className="text-center text-sm text-muted-foreground mt-4">
              {captureMode === "multi-side"
                ? capturedCards.length === 0 
                  ? "Capture front side"
                  : capturedCards.length === 1
                  ? "Flip card and capture back side"
                  : "Processing both sides..."
                : captureMode === "single" 
                ? "Position the business card within the frame"
                : `Capture card ${capturedCards.length + 1} - Tap camera when ready`
              }
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};