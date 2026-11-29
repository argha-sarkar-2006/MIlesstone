import React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { clientPaymentSchema } from "../../../../schemas/clientSetup";
import type { z } from "zod";
import { FormField, inputCls } from "../../shared/FormField";

type PaymentData = z.infer<typeof clientPaymentSchema>;

const PAYMENT_OPTIONS = [
  { id: "CARD" as const, icon: "ðŸ’³", label: "Credit / Debit Card", placeholder: "Card ending inâ€¦" },
  { id: "BANK" as const, icon: "ðŸ¦", label: "Bank Transfer", placeholder: "Account number, IFSCâ€¦" },
  { id: "WALLET" as const, icon: "ðŸ‘›", label: "Digital Wallet (UPI, etc.)", placeholder: "UPI ID or wallet IDâ€¦" },
];

interface Props { defaultValues?: Partial<PaymentData>; onNext: (data: PaymentData) => void; }

export function ClientPaymentStep({ defaultValues, onNext }: Props) {
  const { register, handleSubmit, watch, formState: { errors } } = useForm<PaymentData>({
    resolver: zodResolver(clientPaymentSchema),
    defaultValues,
  });

  const selectedMethod = watch("paymentMethod");
  const selectedOpt = PAYMENT_OPTIONS.find((o) => o.id === selectedMethod);

  return (
    <form onSubmit={handleSubmit(onNext)} noValidate className="flex flex-col gap-5">
      <div>
        <h2 className="text-lg font-bold text-slate-800">Payment method</h2>
        <p className="text-sm text-slate-500 mt-1">Choose how you'll fund escrow for projects.</p>
      </div>

      <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700">
        ðŸ’¡ <strong>Mock:</strong> No real payment info is collected in this demo.
      </div>

      <div className="flex flex-col gap-2" role="radiogroup" aria-label="Payment method">
        {PAYMENT_OPTIONS.map((opt) => (
          <label key={opt.id} className={`cursor-pointer rounded-lg border-2 p-4 flex items-center gap-3 transition
            ${selectedMethod === opt.id ? "border-blue-600 bg-blue-50" : "border-slate-200 hover:border-slate-300"}`}>
            <input type="radio" value={opt.id} {...register("paymentMethod")} className="sr-only" />
            <span className="text-2xl">{opt.icon}</span>
            <div className="flex-1">
              <div className="text-sm font-semibold text-slate-800">{opt.label}</div>
            </div>
            {selectedMethod === opt.id && <span className="text-blue-600 text-lg">âœ“</span>}
          </label>
        ))}
      </div>
      {errors.paymentMethod && <p className="text-xs text-red-600">{errors.paymentMethod.message}</p>}

      {selectedOpt && (
        <FormField label={`Your ${selectedOpt.label} details`} htmlFor="paymentDetails">
          <input id="paymentDetails" type="text" {...register("paymentDetails")}
            placeholder={selectedOpt.placeholder} className={inputCls()} />
        </FormField>
      )}

      <button type="submit" id="step-submit" className="sr-only" tabIndex={-1}>Next</button>
    </form>
  );
}
