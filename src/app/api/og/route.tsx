import { ImageResponse } from "next/og";

export const runtime = "edge";

export async function GET() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "1200px",
          height: "630px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "center",
          background: "linear-gradient(135deg, #5a199b 0%, #661cb0 50%, #7300cc 100%)",
          fontFamily: "sans-serif",
          position: "relative",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            position: "absolute",
            top: "-120px",
            right: "-120px",
            width: "400px",
            height: "400px",
            borderRadius: "50%",
            background: "rgba(255, 255, 255, 0.06)",
          }}
        />
        <div
          style={{
            position: "absolute",
            bottom: "-80px",
            left: "-80px",
            width: "300px",
            height: "300px",
            borderRadius: "50%",
            background: "rgba(255, 255, 255, 0.04)",
          }}
        />
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "16px",
            marginBottom: "24px",
          }}
        >
          <svg width="72" height="72" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="rgba(255,255,255,0.15)" />
                <stop offset="100%" stopColor="rgba(255,255,255,0.08)" />
              </linearGradient>
            </defs>
            <rect width="512" height="512" rx="96" fill="url(#bg)" />
            <path d="M148 140h52l96 184V140h52v232h-52l-96-184v184h-52z" fill="rgba(255,255,255,0.9)" />
            <rect x="108" y="348" width="296" height="8" rx="4" fill="rgba(255,255,255,0.35)" />
          </svg>
          <div
            style={{
              fontSize: "64px",
              fontWeight: 700,
              color: "#ffffff",
              letterSpacing: "-2px",
            }}
          >
            NoteScan
          </div>
        </div>
        <div
          style={{
            fontSize: "28px",
            color: "rgba(255, 255, 255, 0.85)",
            textAlign: "center",
            maxWidth: "700px",
            lineHeight: "1.4",
          }}
        >
          Your handwritten notes, typed.
        </div>
        <div
          style={{
            position: "absolute",
            bottom: "40px",
            fontSize: "18px",
            color: "rgba(255, 255, 255, 0.5)",
          }}
        >
          notescan.app
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
    }
  );
}
