import React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { payoutSchema } from "../../../../schemas/freelancerSetup";
import type { z } from "zod";
import { FormField, inputCls } from "../../shared/FormField";

type PayoutData = z.infer<typeof payoutSchema>;

interface Props {
  defaultValues?: Partial<PayoutData>;
  onNext: (data: PayoutData) => void;
}

const PAYOUT_OPTIONS = [
  {
    id: "UPI",
    icon: "ðŸ“±",
    label: "UPI",
    desc: "Instant transfers via UPI ID",
    placeholder: "yourname@upi",
  },
  {
    id: "BANK",
    icon: "ðŸ¦",
    label: "Bank Transfer",
    desc: "Direct bank account transfer",
    placeholder: "Account number, IFSCâ€¦",
  },
  {
    id: "PAYPAL",
    icon: "ðŸŒ",
    label: "PayPal",
    desc: "International payments via PayPal",
    placeholder: "PayPal email",
  },
] as const;

export function PayoutStep({ defaultValues, onNext }: Props) {
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<PayoutData>({
    resolver: zodResolver(payoutSchema),
    defaultValues,
  });

  const selectedMethod = watch("payoutMethod");

  const selectedOption = PAYOUT_OPTIONS.find((o) => o.id === selectedMethod);

  return (
    <form onSubmit={handleSubmit(onNext)} noValidate className="flex flex-col gap-5">
      <div>
        <h2 className="text-lg font-bold text-slate-800">Payout method</h2>
        <p className="text-sm text-slate-500 mt-1">Choose how you want to receive payments.</p>
      </div>

      <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700">
        ðŸ’¡ <strong>Mock:</strong> No real payment info is collected in this demo. In production, this connects to a secure payment gateway.
      </div>

      <div className="flex flex-col gap-2" role="radiogroup" aria-label="Payout method">
        {PAYOUT_OPTIONS.map((opt) => (
          <label
            key={opt.id}
            className={`cursor-pointer rounded-lg border-2 p-4 flex items-center gap-3 transition
              ${selectedMethod === opt.id
                ? "border-blue-600 bg-blue-50"
                : "border-slate-200 hover:border-slate-300"}`}
          >
            <input
              type="radio"
              value={opt.id}
              {...register("payoutMethod")}
              className="sr-only"
            />
            <span className="text-2xl">{opt.icon}</span>
            <div className="flex-1">
              <div className="text-sm font-semibold text-slate-800">{opt.label}</div>
              <div className="text-xs text-slate-500">{opt.desc}</div>
            </div>
            {selectedMethod === opt.id && (
              <span className="text-blue-600 text-lg">âœ“</span>
            )}
          </label>
        ))}
      </div>

      {errors.payoutMethod && (
        <p className="text-xs text-red-600">{errors.payoutMethod.message}</p>
      )}

      {selectedOption && (
        <FormField
          label={`Your ${selectedOption.label} details`}
          htmlFor="payoutDetails"
          hint="This is stored securely and never shown to clients."
        >
          <input
            id="payoutDetails"
            type="text"
            {...register("payoutDetails")}
            placeholder={selectedOption.placeholder}
            className={inputCls()}
          />
        </FormField>
      )}

      <button type="submit" id="step-submit" className="sr-only" tabIndex={-1}>Next</button>
    </form>
  );
}
