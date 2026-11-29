import React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { clientVerificationSchema } from "../../../../schemas/clientSetup";
import type { z } from "zod";
import { FormField, inputCls } from "../../shared/FormField";
import { FileUploadField } from "../../shared/FileUploadField";

type VerificationData = z.infer<typeof clientVerificationSchema>;

interface Props { defaultValues?: Partial<VerificationData>; onNext: (data: VerificationData) => void; }

export function ClientVerificationStep({ defaultValues, onNext }: Props) {
  const { register, handleSubmit, watch, setValue, formState: { errors } } = useForm<VerificationData>({
    resolver: zodResolver(clientVerificationSchema),
    defaultValues,
  });

  return (
    <form onSubmit={handleSubmit(onNext)} noValidate className="flex flex-col gap-5">
      <div>
        <h2 className="text-lg font-bold text-slate-800">Business verification</h2>
        <p className="text-sm text-slate-500 mt-1">
          Optional but recommended for building trust. You can skip this step.
        </p>
      </div>

      <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
        ðŸ”’ <strong>Mock:</strong> No real documents are verified in this demo.
      </div>

      <FormField label="Business registration or Tax ID" htmlFor="businessRegOrTaxId" error={errors.businessRegOrTaxId}>
        <input id="businessRegOrTaxId" type="text" {...register("businessRegOrTaxId")}
          placeholder="GSTIN, CIN, or other registration number"
          className={inputCls(!!errors.businessRegOrTaxId)} />
      </FormField>

      <FileUploadField
        id="verificationDoc"
        label="Supporting document (optional)"
        accept="doc"
        currentUrl={watch("verificationDocUrl") ?? ""}
        onChange={(url) => setValue("verificationDocUrl", url)}
        onClear={() => setValue("verificationDocUrl", "")}
        hint="Certificate of incorporation, GST certificate, etc. Max 5 MB."
      />
      <input type="hidden" {...register("verificationDocUrl")} />

      <button type="submit" id="step-submit" className="sr-only" tabIndex={-1}>Next</button>
    </form>
  );
}
