import React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { portfolioSchema, portfolioItemSchema } from "../../../../schemas/freelancerSetup";
import type { z } from "zod";
import { FormField, inputCls } from "../../shared/FormField";

type PortfolioData = z.infer<typeof portfolioSchema>;
type PortfolioFormInput = z.input<typeof portfolioSchema>;
type PortfolioItem = z.infer<typeof portfolioItemSchema>;

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

interface Props {
  defaultValues?: Partial<PortfolioData>;
  onNext: (data: PortfolioData) => void;
}

export function PortfolioStep({ defaultValues, onNext }: Props) {
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<PortfolioFormInput, unknown, PortfolioData>({
    resolver: zodResolver(portfolioSchema),
    defaultValues: {
      projects: [],
      githubUrl: "",
      behanceUrl: "",
      ...defaultValues,
    },
  });

  const projects = watch("projects") ?? [];

  function addProject() {
    setValue("projects", [
      ...projects,
      { id: uid(), title: "", link: "", description: "" },
    ]);
  }

  function removeProject(id: string) {
    setValue("projects", projects.filter((p) => p.id !== id));
  }

  function updateProject<K extends keyof PortfolioItem>(
    id: string,
    field: K,
    value: PortfolioItem[K]
  ) {
    setValue(
      "projects",
      projects.map((p) => (p.id === id ? { ...p, [field]: value } : p))
    );
  }

  const projectErrors = (errors.projects as any) ?? [];

  return (
    <form onSubmit={handleSubmit(onNext)} noValidate className="flex flex-col gap-5">
      <div>
        <h2 className="text-lg font-bold text-slate-800">Portfolio</h2>
        <p className="text-sm text-slate-500 mt-1">
          Showcase your best work. This step is optional â€” you can skip it.
        </p>
      </div>

      {/* Projects */}
      <div className="flex flex-col gap-3">
        {projects.map((p, idx) => (
          <div key={p.id} className="rounded-lg border border-slate-200 bg-slate-50 p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-700">Project {idx + 1}</span>
              <button
                type="button"
                onClick={() => removeProject(p.id)}
                className="text-sm text-red-500 hover:text-red-700 focus:outline-none focus:ring-2 focus:ring-red-400 rounded"
              >
                Remove
              </button>
            </div>
            <FormField label="Project title" htmlFor={`title-${p.id}`} required
              error={projectErrors[idx]?.title}>
              <input
                id={`title-${p.id}`}
                type="text"
                value={p.title}
                onChange={(e) => updateProject(p.id, "title", e.target.value)}
                placeholder="e.g. E-commerce Platform"
                className={inputCls(!!projectErrors[idx]?.title)}
              />
            </FormField>
            <FormField label="Project link" htmlFor={`link-${p.id}`}
              error={projectErrors[idx]?.link}>
              <input
                id={`link-${p.id}`}
                type="url"
                value={p.link ?? ""}
                onChange={(e) => updateProject(p.id, "link", e.target.value)}
                placeholder="https://â€¦"
                className={inputCls(!!projectErrors[idx]?.link)}
              />
            </FormField>
            <FormField label="Description" htmlFor={`desc-${p.id}`}
              hint={`${(p.description ?? "").length}/300`}>
              <textarea
                id={`desc-${p.id}`}
                value={p.description ?? ""}
                onChange={(e) => updateProject(p.id, "description", e.target.value)}
                rows={2}
                maxLength={300}
                placeholder="Briefly describe the projectâ€¦"
                className={`${inputCls()} resize-none`}
              />
            </FormField>
          </div>
        ))}

        <button
          type="button"
          onClick={addProject}
          className="rounded-lg border border-dashed border-blue-400 px-4 py-3 text-sm font-medium text-blue-600 hover:bg-blue-50 transition text-center focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          + Add a project
        </button>
      </div>

      <hr className="border-slate-200" />

      <FormField label="GitHub profile URL" htmlFor="githubUrl" error={errors.githubUrl}>
        <input
          id="githubUrl"
          type="url"
          {...register("githubUrl")}
          placeholder="https://github.com/username"
          className={inputCls(!!errors.githubUrl)}
        />
      </FormField>

      <FormField label="Behance / Dribbble URL" htmlFor="behanceUrl" error={errors.behanceUrl}>
        <input
          id="behanceUrl"
          type="url"
          {...register("behanceUrl")}
          placeholder="https://behance.net/username"
          className={inputCls(!!errors.behanceUrl)}
        />
      </FormField>

      <button type="submit" id="step-submit" className="sr-only" tabIndex={-1}>Next</button>
    </form>
  );
}
