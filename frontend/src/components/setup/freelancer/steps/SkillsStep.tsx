import React from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { skillsSchema } from "../../../../schemas/freelancerSetup";
import type { z } from "zod";
import { FormField, inputCls } from "../../shared/FormField";
import { TagMultiSelect } from "../../shared/TagMultiSelect";

type SkillsData = z.infer<typeof skillsSchema>;

const CATEGORIES = [
  "Web Development","Mobile Development","Design & Creative","Writing & Translation",
  "Marketing","Data & Analytics","DevOps & Cloud","Blockchain","AI & ML","Other",
];

const SKILLS_BY_CATEGORY: Record<string, string[]> = {
  "Web Development": ["React","Vue","Angular","Next.js","Node.js","TypeScript","GraphQL","REST APIs","PHP","Laravel","Django","Ruby on Rails"],
  "Mobile Development": ["React Native","Flutter","Swift","Kotlin","iOS","Android"],
  "Design & Creative": ["Figma","Adobe XD","Photoshop","Illustrator","UI/UX","Branding","Motion Design"],
  "Writing & Translation": ["Copywriting","Technical Writing","SEO Writing","Blog Writing","Translation","Proofreading"],
  "Marketing": ["SEO","SEM","Social Media","Email Marketing","Content Strategy","Analytics"],
  "Data & Analytics": ["Python","SQL","Tableau","Power BI","Machine Learning","Data Engineering"],
  "DevOps & Cloud": ["AWS","GCP","Azure","Docker","Kubernetes","CI/CD","Terraform"],
  "Blockchain": ["Solidity","Smart Contracts","Web3","Ethereum","DeFi","NFTs"],
  "AI & ML": ["TensorFlow","PyTorch","NLP","Computer Vision","LLM Fine-tuning"],
  "Other": [],
};

interface Props {
  defaultValues?: Partial<SkillsData>;
  onNext: (data: SkillsData) => void;
}

export function SkillsStep({ defaultValues, onNext }: Props) {
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<SkillsData>({
    resolver: zodResolver(skillsSchema),
    defaultValues: { skills: [], ...defaultValues },
  });

  const category = watch("category") ?? "";
  const skills = watch("skills") ?? [];
  const skillOptions = SKILLS_BY_CATEGORY[category] ?? [];

  return (
    <form onSubmit={handleSubmit(onNext)} noValidate id="step-form" className="flex flex-col gap-5">
      <div>
        <h2 className="text-lg font-bold text-slate-800">Your skills</h2>
        <p className="text-sm text-slate-500 mt-1">Pick your main category and select your skills.</p>
      </div>

      <FormField label="Primary category" htmlFor="category" required error={errors.category}>
        <select
          id="category"
          {...register("category")}
          className={inputCls(!!errors.category)}
          onChange={(e) => {
            setValue("category", e.target.value, { shouldValidate: true });
            setValue("skills", []);
          }}
        >
          <option value="">Select a categoryâ€¦</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </FormField>

      <FormField label="Skills" htmlFor="skills" required error={errors.skills as any}
        hint="Select from the list or type your own">
        <TagMultiSelect
          id="skills"
          options={skillOptions}
          selected={skills}
          onChange={(vals) => setValue("skills", vals, { shouldValidate: true })}
          placeholder={category ? "Select skillsâ€¦" : "Pick a category first"}
          error={(errors.skills as any)?.message}
          allowCustom
        />
      </FormField>

      <FormField label="Experience level" htmlFor="experienceLevel" required error={errors.experienceLevel}>
        <div className="flex gap-3" role="radiogroup" aria-label="Experience level">
          {(["ENTRY", "INTERMEDIATE", "EXPERT"] as const).map((level) => (
            <label
              key={level}
              className={`flex-1 cursor-pointer rounded-lg border-2 p-3 text-center text-sm font-medium transition
                ${watch("experienceLevel") === level
                  ? "border-blue-600 bg-blue-50 text-blue-700"
                  : "border-slate-200 hover:border-slate-300 text-slate-600"}`}
            >
              <input
                type="radio"
                value={level}
                {...register("experienceLevel")}
                className="sr-only"
              />
              <div className="text-lg mb-1">
                {level === "ENTRY" ? "ðŸŒ±" : level === "INTERMEDIATE" ? "ðŸŒ¿" : "ðŸŒ³"}
              </div>
              {level === "ENTRY" ? "Entry" : level === "INTERMEDIATE" ? "Intermediate" : "Expert"}
            </label>
          ))}
        </div>
        {errors.experienceLevel && (
          <p className="text-xs text-red-600 mt-1">{errors.experienceLevel.message}</p>
        )}
      </FormField>

      <button type="submit" id="step-submit" className="sr-only" tabIndex={-1}>Next</button>
    </form>
  );
}
