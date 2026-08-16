import { UploadNotesForm } from "@/components/upload-notes-form";

export default function UploadPage() {
  return (
    <div className="mx-auto max-w-2xl">
      <h1
        className="typography-display-small mb-6 text-on-surface"
        style={{ letterSpacing: "-0.015rem" }}
      >
        Upload Notes
      </h1>
      <UploadNotesForm />
    </div>
  );
}
