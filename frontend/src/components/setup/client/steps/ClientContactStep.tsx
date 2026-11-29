import React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { clientContactSchema } from "../../../../schemas/clientSetup";
import type { z } from "zod";
import { FormField, inputCls } from "../../shared/FormField";

type ContactData = z.infer<typeof clientContactSchema>;

const TIMEZONES = [
  "Asia/Kolkata","Asia/Dhaka","Asia/Dubai","Asia/Singapore","Asia/Tokyo",
  "Europe/London","Europe/Paris","America/New_York","America/Los_Angeles","America/Sao_Paulo",
];

interface Props { defaultValues?: Partial<ContactData>; onNext: (data: ContactData) => void; }

export function ClientContactStep({ defaultValues, onNext }: Props) {
  const { register, handleSubmit, formState: { errors } } = useForm<ContactData>({
    resolver: zodResolver(clientContactSchema),
    defaultValues,
  });

  return (
    <form onSubmit={handleSubmit(onNext)} noValidate className="flex flex-col gap-5">
      <div>
        <h2 className="text-lg font-bold text-slate-800">Contact information</h2>
        <p className="text-sm text-slate-500 mt-1">How should freelancers reach you?</p>
      </div>

      <FormField label="Contact email" htmlFor="contactEmail" required error={errors.contactEmail}>
        <input id="contactEmail" type="email" {...register("contactEmail")}
          placeholder="you@company.com" className={inputCls(!!errors.contactEmail)} autoComplete="email" />
      </FormField>

      <FormField label="Phone number" htmlFor="contactPhone" error={errors.contactPhone}>
        <input id="contactPhone" type="tel" {...register("contactPhone")}
          placeholder="+91 98765 43210" className={inputCls(!!errors.contactPhone)} autoComplete="tel" />
      </FormField>

      <FormField label="Location" htmlFor="location" required error={errors.location}>
        <input id="location" type="text" {...register("location")}
          placeholder="City, Country" className={inputCls(!!errors.location)} />
      </FormField>

      <FormField label="Timezone" htmlFor="timezone" required error={errors.timezone}>
        <select id="timezone" {...register("timezone")} className={inputCls(!!errors.timezone)}>
          <option value="">Select timezoneâ€¦</option>
          {TIMEZONES.map((tz) => <option key={tz} value={tz}>{tz}</option>)}
        </select>
      </FormField>

      <button type="submit" id="step-submit" className="sr-only" tabIndex={-1}>Next</button>
    </form>
  );
}
