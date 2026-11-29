import React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { clientBasicsSchema } from "../../../../schemas/clientSetup";
import type { z } from "zod";
import { FormField, inputCls } from "../../shared/FormField";
import { FileUploadField } from "../../shared/FileUploadField";

type BasicsData = z.infer<typeof clientBasicsSchema>;

const INDUSTRIES = [
  "Technology","Finance & Banking","Healthcare","Education","E-commerce","Media & Entertainment",
  "Real Estate","Legal","Manufacturing","Logistics","Agriculture","Non-profit","Other",
];

interface Props {
  defaultValues?: Partial<BasicsData>;
  onNext: (data: BasicsData) => void;
}

export function ClientBasicsStep({ defaultValues, onNext }: Props) {
  const { register, handleSubmit, watch, setValue, formState: { errors } } = useForm<BasicsData>({
    resolver: zodResolver(clientBasicsSchema),
    defaultValues: { companySize: undefined, ...defaultValues },
  });

  const logoUrl = watch("logoUrl") ?? "";

  return (
    <form onSubmit={handleSubmit(onNext)} noValidate className="flex flex-col gap-5">
      <div>
        <h2 className="text-lg font-bold text-slate-800">About your business</h2>
        <p className="text-sm text-slate-500 mt-1">Help freelancers know who they'll be working with.</p>
      </div>

      <FileUploadField
        id="logo"
        label="Company logo"
        accept="image"
        currentUrl={logoUrl}
        onChange={(url) => setValue("logoUrl", url)}
        hint="JPG or PNG, max 5 MB"
      />
      <input type="hidden" {...register("logoUrl")} />

      <FormField label="Name or company name" htmlFor="companyOrName" required error={errors.companyOrName}>
        <input id="companyOrName" type="text" {...register("companyOrName")}
          placeholder="Your name or company" className={inputCls(!!errors.companyOrName)} />
      </FormField>

      <FormField label="Industry" htmlFor="industry" required error={errors.industry}>
        <select id="industry" {...register("industry")} className={inputCls(!!errors.industry)}>
          <option value="">Select industryâ€¦</option>
          {INDUSTRIES.map((i) => <option key={i} value={i}>{i}</option>)}
        </select>
      </FormField>

      <FormField label="Company size" htmlFor="companySize" required error={errors.companySize}>
        <div className="flex flex-wrap gap-2" role="radiogroup">
          {(["SOLO","2_10","11_50","51_200","200_PLUS"] as const).map((size) => {
            const labels: Record<string, string> = {
              SOLO: "Just me", "2_10": "2â€“10", "11_50": "11â€“50", "51_200": "51â€“200", "200_PLUS": "200+",
            };
            return (
              <label key={size} className={`cursor-pointer rounded-lg border-2 px-4 py-2 text-sm font-medium transition
                ${watch("companySize") === size ? "border-blue-600 bg-blue-50 text-blue-700" : "border-slate-200 hover:border-slate-300 text-slate-600"}`}>
                <input type="radio" value={size} {...register("companySize")} className="sr-only" />
                {labels[size]}
              </label>
            );
          })}
        </div>
        {errors.companySize && <p className="text-xs text-red-600 mt-1">{errors.companySize.message}</p>}
      </FormField>

      <FormField label="Website" htmlFor="website" error={errors.website}>
        <input id="website" type="url" {...register("website")}
          placeholder="https://yourcompany.com" className={inputCls(!!errors.website)} />
      </FormField>

      <button type="submit" id="step-submit" className="sr-only" tabIndex={-1}>Next</button>
    </form>
  );
}
