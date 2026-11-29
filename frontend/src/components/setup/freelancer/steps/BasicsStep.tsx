import React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { basicsSchema } from "../../../../schemas/freelancerSetup";
import type { z } from "zod";
import { FormField, inputCls } from "../../shared/FormField";
import { FileUploadField } from "../../shared/FileUploadField";
import { TagMultiSelect } from "../../shared/TagMultiSelect";

type BasicsData = z.infer<typeof basicsSchema>;

const LANGUAGES = [
  "English","Hindi","Bengali","Tamil","Telugu","Marathi","Gujarati","Kannada",
  "Odia","Punjabi","Malayalam","Urdu","Spanish","French","German","Portuguese",
  "Arabic","Chinese","Japanese","Korean",
];

interface Props {
  defaultValues?: Partial<BasicsData>;
  onNext: (data: BasicsData) => void;
}

export function BasicsStep({ defaultValues, onNext }: Props) {
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<BasicsData>({
    resolver: zodResolver(basicsSchema),
    defaultValues: { languages: [], ...defaultValues },
  });

  const bio = watch("bio") ?? "";
  const languages = watch("languages") ?? [];
  const photoUrl = watch("photoUrl") ?? "";

  return (
    <form onSubmit={handleSubmit(onNext)} noValidate id="step-form" className="flex flex-col gap-5">
      <div>
        <h2 className="text-lg font-bold text-slate-800">Your basics</h2>
        <p className="text-sm text-slate-500 mt-1">Help clients know who you are.</p>
      </div>

      <FileUploadField
        id="photo"
        label="Profile photo"
        accept="image"
        currentUrl={photoUrl}
        onChange={(url) => setValue("photoUrl", url)}
        hint="JPG or PNG, max 5 MB"
      />

      <FormField label="Full name" htmlFor="fullName" required error={errors.fullName}>
        <input
          id="fullName"
          type="text"
          {...register("fullName")}
          placeholder="Your full name"
          className={inputCls(!!errors.fullName)}
          autoComplete="name"
        />
      </FormField>

      <FormField label="Professional headline" htmlFor="headline" required error={errors.headline}
        hint="e.g. 'Full-stack developer specialising in React & Node.js'">
        <input
          id="headline"
          type="text"
          {...register("headline")}
          placeholder="Your headline"
          maxLength={100}
          className={inputCls(!!errors.headline)}
        />
      </FormField>

      <FormField label="Bio" htmlFor="bio" error={errors.bio}
        hint={`${bio.length}/500 characters`}>
        <textarea
          id="bio"
          {...register("bio")}
          rows={4}
          maxLength={500}
          placeholder="Tell clients about yourselfâ€¦"
          className={`${inputCls(!!errors.bio)} resize-none`}
        />
      </FormField>

      <FormField label="Location" htmlFor="location" required error={errors.location}>
        <input
          id="location"
          type="text"
          {...register("location")}
          placeholder="City, Country"
          className={inputCls(!!errors.location)}
        />
      </FormField>

      <FormField label="Languages" htmlFor="languages" required error={errors.languages as any}>
        <TagMultiSelect
          id="languages"
          options={LANGUAGES}
          selected={languages}
          onChange={(vals) => setValue("languages", vals, { shouldValidate: true })}
          placeholder="Select languagesâ€¦"
          error={(errors.languages as any)?.message}
        />
      </FormField>

      <input type="hidden" {...register("photoUrl")} />

      {/* Submit is triggered by WizardShell's onNext calling handleSubmit */}
      <button type="submit" id="step-submit" className="sr-only" tabIndex={-1}>
        Next
      </button>
    </form>
  );
}
