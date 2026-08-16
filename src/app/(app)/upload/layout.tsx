import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Upload Notes",
  description:
    "Upload photos of your handwritten notes for AI transcription.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function UploadLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
