import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_APP_URL || "https://notescan.app"
  ),
  title: {
    default: "NoteScan — Your Notes, Typed",
    template: "%s | NoteScan",
  },
  description:
    "Upload photos of handwritten notes and get clean, editable .docx and .pdf documents in seconds. AI-powered transcription for students.",
  keywords: [
    "handwriting to text",
    "handwritten notes OCR",
    "note scanner",
    "AI transcription",
    "convert notes to docx",
    "student notes app",
    "handwriting recognition",
    "scan notes to text",
    "notes to document",
    "PDF transcription",
  ],
  icons: {
    icon: "/favicon.svg",
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    siteName: "NoteScan",
    title: "NoteScan — Your Notes, Typed",
    description:
      "Upload photos of handwritten notes and get clean, editable .docx and .pdf documents in seconds.",
    images: [
      {
        url: "/api/og",
        width: 1200,
        height: 630,
        alt: "NoteScan — AI-powered handwritten notes to documents",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "NoteScan — Your Notes, Typed",
    description:
      "Upload photos of handwritten notes and get clean, editable .docx and .pdf documents in seconds.",
    images: [
      {
        url: "/api/og",
        width: 1200,
        height: 630,
        alt: "NoteScan — AI-powered handwritten notes to documents",
      },
    ],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
};

export const viewport: Viewport = {
  themeColor: "#5a199b",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
