import React from "react";
import { FileUploadField } from "../../shared/FileUploadField";
import type { z } from "zod";
import type { verificationSchema } from "../../../../schemas/freelancerSetup";

type VerificationData = z.infer<typeof verificationSchema>;

interface Props {
  defaultValues?: Partial<VerificationData>;
  onNext: (data: VerificationData) => void;
}

export function VerificationStep({ defaultValues, onNext }: Props) {
  const [idUrl, setIdUrl] = React.useState(defaultValues?.verificationIdUrl ?? "");
  const [selfieUrl, setSelfieUrl] = React.useState(defaultValues?.verificationSelfieUrl ?? "");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    onNext({ verificationIdUrl: idUrl, verificationSelfieUrl: selfieUrl });
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      <div>
        <h2 className="text-lg font-bold text-slate-800">Identity verification</h2>
        <p className="text-sm text-slate-500 mt-1">
          Upload a government-issued ID and a selfie. This step is optional but
          increases trust with clients.
        </p>
      </div>

      <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
        ðŸ”’ <strong>Mock verification:</strong> Files are stored locally in this demo. In production,
        these would be sent to a secure KYC service.
      </div>

      <FileUploadField
        id="verificationId"
        label="Government-issued ID"
        accept="doc"
        currentUrl={idUrl}
        onChange={setIdUrl}
        onClear={() => setIdUrl("")}
        hint="Passport, Aadhaar, PAN card, or driving licence. Max 5 MB."
      />

      <FileUploadField
        id="verificationSelfie"
        label="Selfie holding your ID"
        accept="image"
        currentUrl={selfieUrl}
        onChange={setSelfieUrl}
        onClear={() => setSelfieUrl("")}
        hint="Clear photo showing your face and the ID document. Max 5 MB."
      />

      <button type="submit" id="step-submit" className="sr-only" tabIndex={-1}>Next</button>
    </form>
  );
}
