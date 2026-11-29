import React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { clientPreferencesSchema } from "../../../../schemas/clientSetup";
import type { z } from "zod";
import { FormField, inputCls } from "../../shared/FormField";

type PreferencesData = z.infer<typeof clientPreferencesSchema>;

interface Props { defaultValues?: Partial<PreferencesData>; onNext: (data: PreferencesData) => void; }

function RadioGroup<T extends string>({
  name, options, value, onChange, error,
}: { name: string; options: { value: T; label: string; desc?: string }[]; value?: T; onChange: (v: T) => void; error?: string }) {
  return (
    <div>
      <div className="flex flex-col gap-2" role="radiogroup" aria-label={name}>
        {options.map((opt) => (
          <label key={opt.value} className={`cursor-pointer rounded-lg border-2 p-3 flex items-center gap-3 transition
            ${value === opt.value ? "border-blue-600 bg-blue-50" : "border-slate-200 hover:border-slate-300"}`}>
            <input type="radio" value={opt.value} checked={value === opt.value}
              onChange={() => onChange(opt.value)} className="sr-only" />
            <div>
              <div className="text-sm font-medium text-slate-800">{opt.label}</div>
              {opt.desc && <div className="text-xs text-slate-500">{opt.desc}</div>}
            </div>
            {value === opt.value && <span className="ml-auto text-blue-600">âœ“</span>}
          </label>
        ))}
      </div>
      {error && <p className="text-xs text-red-600 mt-1">{error}</p>}
    </div>
  );
}

export function ClientPreferencesStep({ defaultValues, onNext }: Props) {
  const { handleSubmit, watch, setValue, formState: { errors } } = useForm<PreferencesData>({
    resolver: zodResolver(clientPreferencesSchema),
    defaultValues,
  });

  return (
    <form onSubmit={handleSubmit(onNext)} noValidate className="flex flex-col gap-6">
      <div>
        <h2 className="text-lg font-bold text-slate-800">Hiring preferences</h2>
        <p className="text-sm text-slate-500 mt-1">Help us match you with the right freelancers.</p>
      </div>

      <FormField label="Typical project budget" htmlFor="budget" required error={errors.typicalBudgetRange}>
        <RadioGroup
          name="Budget range"
          options={[
            { value: "UNDER_500", label: "Under â‚¹500", desc: "Small tasks" },
            { value: "500_2000", label: "â‚¹500 â€“ â‚¹2,000", desc: "Short projects" },
            { value: "2000_10000", label: "â‚¹2,000 â€“ â‚¹10,000", desc: "Medium projects" },
            { value: "10000_PLUS", label: "â‚¹10,000+", desc: "Large or ongoing projects" },
          ]}
          value={watch("typicalBudgetRange")}
          onChange={(v) => setValue("typicalBudgetRange", v, { shouldValidate: true })}
          error={errors.typicalBudgetRange?.message}
        />
      </FormField>

      <FormField label="Hiring urgency" htmlFor="urgency" required error={errors.hiringUrgency}>
        <RadioGroup
          name="Hiring urgency"
          options={[
            { value: "IMMEDIATELY", label: "Immediately" },
            { value: "WITHIN_WEEK", label: "Within a week" },
            { value: "WITHIN_MONTH", label: "Within a month" },
            { value: "FLEXIBLE", label: "Flexible" },
          ]}
          value={watch("hiringUrgency")}
          onChange={(v) => setValue("hiringUrgency", v, { shouldValidate: true })}
          error={errors.hiringUrgency?.message}
        />
      </FormField>

      <FormField label="Preferred freelancer experience" htmlFor="level" required error={errors.preferredFreelancerLevel}>
        <RadioGroup
          name="Preferred level"
          options={[
            { value: "ENTRY", label: "Entry level", desc: "Cost-effective for simpler tasks" },
            { value: "INTERMEDIATE", label: "Intermediate", desc: "Good balance of skill and cost" },
            { value: "EXPERT", label: "Expert", desc: "Best for complex work" },
            { value: "ANY", label: "Any level", desc: "Open to all" },
          ]}
          value={watch("preferredFreelancerLevel")}
          onChange={(v) => setValue("preferredFreelancerLevel", v, { shouldValidate: true })}
          error={errors.preferredFreelancerLevel?.message}
        />
      </FormField>

      <FormField label="Communication style" htmlFor="commStyle" required error={errors.communicationStyle}>
        <RadioGroup
          name="Communication style"
          options={[
            { value: "ASYNC", label: "Async", desc: "Email and messages, flexible timing" },
            { value: "SYNC", label: "Sync", desc: "Regular video or voice calls" },
            { value: "MIXED", label: "Mixed", desc: "A bit of both" },
          ]}
          value={watch("communicationStyle")}
          onChange={(v) => setValue("communicationStyle", v, { shouldValidate: true })}
          error={errors.communicationStyle?.message}
        />
      </FormField>

      <button type="submit" id="step-submit" className="sr-only" tabIndex={-1}>Next</button>
    </form>
  );
}
