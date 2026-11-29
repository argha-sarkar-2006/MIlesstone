import React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { pricingSchema } from "../../../../schemas/freelancerSetup";
import type { z } from "zod";
import { FormField, inputCls } from "../../shared/FormField";

type PricingData = z.infer<typeof pricingSchema>;
type PricingFormInput = z.input<typeof pricingSchema>;

const TIMEZONES = [
  "Asia/Kolkata","Asia/Dhaka","Asia/Karachi","Asia/Dubai","Asia/Singapore",
  "Asia/Tokyo","Asia/Seoul","Australia/Sydney","Europe/London","Europe/Paris",
  "Europe/Berlin","America/New_York","America/Chicago","America/Denver",
  "America/Los_Angeles","America/Sao_Paulo","Pacific/Auckland",
];

interface Props {
  defaultValues?: Partial<PricingData>;
  onNext: (data: PricingData) => void;
}

export function PricingStep({ defaultValues, onNext }: Props) {
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<PricingFormInput, unknown, PricingData>({
    resolver: zodResolver(pricingSchema),
    defaultValues: { rateType: "HOURLY", ...defaultValues },
  });

  const rateType = watch("rateType");

  return (
    <form onSubmit={handleSubmit(onNext)} noValidate className="flex flex-col gap-5">
      <div>
        <h2 className="text-lg font-bold text-slate-800">Pricing & Availability</h2>
        <p className="text-sm text-slate-500 mt-1">Set your rates and when you're available to work.</p>
      </div>

      <FormField label="Rate type" htmlFor="rateType" required error={errors.rateType}>
        <div className="flex gap-3">
          {(["HOURLY", "FIXED"] as const).map((type) => (
            <label
              key={type}
              className={`flex-1 cursor-pointer rounded-lg border-2 p-3 text-center text-sm font-medium transition
                ${rateType === type
                  ? "border-blue-600 bg-blue-50 text-blue-700"
                  : "border-slate-200 hover:border-slate-300 text-slate-600"}`}
            >
              <input
                type="radio"
                value={type}
                {...register("rateType")}
                className="sr-only"
              />
              {type === "HOURLY" ? "â± Hourly rate" : "ðŸ“¦ Fixed price"}
            </label>
          ))}
        </div>
      </FormField>

      <FormField
        label={rateType === "HOURLY" ? "Hourly rate (â‚¹)" : "Fixed project rate (â‚¹)"}
        htmlFor="rateAmount"
        required
        error={errors.rateAmount}
      >
        <div className="relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">â‚¹</span>
          <input
            id="rateAmount"
            type="number"
            {...register("rateAmount")}
            placeholder="0.00"
            min={0}
            step={0.01}
            className={`${inputCls(!!errors.rateAmount)} pl-7`}
          />
        </div>
      </FormField>

      {rateType === "HOURLY" && (
        <FormField label="Weekly availability (hours)" htmlFor="weeklyHours" error={errors.weeklyHours}>
          <input
            id="weeklyHours"
            type="number"
            {...register("weeklyHours")}
            placeholder="e.g. 40"
            min={1}
            max={80}
            className={inputCls(!!errors.weeklyHours)}
          />
        </FormField>
      )}

      <FormField label="Available from" htmlFor="startDate" error={errors.startDate}>
        <input
          id="startDate"
          type="date"
          {...register("startDate")}
          min={new Date().toISOString().split("T")[0]}
          className={inputCls(!!errors.startDate)}
        />
      </FormField>

      <FormField label="Timezone" htmlFor="timezone" required error={errors.timezone}>
        <select id="timezone" {...register("timezone")} className={inputCls(!!errors.timezone)}>
          <option value="">Select timezoneâ€¦</option>
          {TIMEZONES.map((tz) => (
            <option key={tz} value={tz}>{tz}</option>
          ))}
        </select>
      </FormField>

      <button type="submit" id="step-submit" className="sr-only" tabIndex={-1}>Next</button>
    </form>
  );
}
