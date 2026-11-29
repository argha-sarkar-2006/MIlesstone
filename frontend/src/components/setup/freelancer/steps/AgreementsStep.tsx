import React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { agreementsSchema } from "../../../../schemas/freelancerSetup";
import type { z } from "zod";

type AgreementsData = z.infer<typeof agreementsSchema>;

interface Props {
  defaultValues?: Partial<AgreementsData>;
  onNext: (data: AgreementsData) => void;
}

interface CheckProps {
  id: string;
  label: React.ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  error?: string;
}

function AgreementCheck({ id, label, checked, onChange, error }: CheckProps) {
  return (
    <div>
      <label
        htmlFor={id}
        className={`flex items-start gap-3 cursor-pointer rounded-lg border-2 p-4 transition
          ${checked ? "border-green-500 bg-green-50" : error ? "border-red-300 bg-red-50" : "border-slate-200 hover:border-slate-300"}`}
      >
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-2 focus:ring-blue-500"
        />
        <span className="text-sm text-slate-700">{label}</span>
        {checked && <span className="ml-auto text-green-600 text-sm">âœ“</span>}
      </label>
      {error && <p className="text-xs text-red-600 mt-1 pl-1">{error}</p>}
    </div>
  );
}

export function AgreementsStep({ defaultValues, onNext }: Props) {
  const {
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<AgreementsData>({
    resolver: zodResolver(agreementsSchema),
    defaultValues,
  });

  const terms = watch("termsAccepted");
  const conduct = watch("conductAccepted");
  const escrow = watch("escrowAccepted");

  return (
    <form onSubmit={handleSubmit(onNext)} noValidate className="flex flex-col gap-5">
      <div>
        <h2 className="text-lg font-bold text-slate-800">Agreements</h2>
        <p className="text-sm text-slate-500 mt-1">
          Please read and accept all three agreements to continue.
        </p>
      </div>

      <AgreementCheck
        id="termsAccepted"
        checked={!!terms}
        onChange={(v) => setValue("termsAccepted", v as true, { shouldValidate: true })}
        error={errors.termsAccepted?.message}
        label={
          <span>
            I agree to the{" "}
            <a href="#" className="text-blue-600 underline">Terms of Service</a>
            {" "}and{" "}
            <a href="#" className="text-blue-600 underline">Privacy Policy</a>.
          </span>
        }
      />

      <AgreementCheck
        id="conductAccepted"
        checked={!!conduct}
        onChange={(v) => setValue("conductAccepted", v as true, { shouldValidate: true })}
        error={errors.conductAccepted?.message}
        label={
          <span>
            I agree to the{" "}
            <a href="#" className="text-blue-600 underline">Code of Conduct</a>.
            {" "}I will treat all parties with professionalism and respect.
          </span>
        }
      />

      <AgreementCheck
        id="escrowAccepted"
        checked={!!escrow}
        onChange={(v) => setValue("escrowAccepted", v as true, { shouldValidate: true })}
        error={errors.escrowAccepted?.message}
        label={
          <span>
            I agree to the{" "}
            <a href="#" className="text-blue-600 underline">Escrow Policy</a>.
            {" "}I understand that payments are held in escrow until milestones are approved.
          </span>
        }
      />

      <button type="submit" id="step-submit" className="sr-only" tabIndex={-1}>Next</button>
    </form>
  );
}
