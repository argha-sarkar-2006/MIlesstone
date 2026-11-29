import React from "react";
import type { MilestoneData } from "../../../schemas/projectSetup";
import { inputCls } from "./FormField";

interface MilestoneTableProps {
  milestones: MilestoneData[];
  totalBudget: number;
  onChange: (milestones: MilestoneData[]) => void;
  error?: string;
  readOnly?: boolean;
}

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

export function MilestoneTable({
  milestones,
  totalBudget,
  onChange,
  error,
  readOnly,
}: MilestoneTableProps) {
  const sum = milestones.reduce((acc, m) => acc + (Number(m.amount) || 0), 0);
  const remaining = totalBudget - sum;
  const balanced = Math.abs(remaining) < 0.01;

  function addRow() {
    onChange([
      ...milestones,
      { id: uid(), name: "", deliverable: "", amount: 0, dueDate: "" },
    ]);
  }

  function removeRow(id: string) {
    onChange(milestones.filter((m) => m.id !== id));
  }

  function update<K extends keyof MilestoneData>(
    id: string,
    field: K,
    value: MilestoneData[K]
  ) {
    onChange(milestones.map((m) => (m.id === id ? { ...m, [field]: value } : m)));
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Budget tracker */}
      <div
        className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium
          ${balanced ? "bg-green-50 text-green-700" : "bg-amber-50 text-amber-700"}`}
      >
        <span>Milestone total: <strong>₹{sum.toFixed(2)}</strong></span>
        <span>
          {balanced ? (
            "✓ Matches budget"
          ) : (
            `${remaining > 0 ? "−" : "+"} ₹${Math.abs(remaining).toFixed(2)} remaining`
          )}
        </span>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="min-w-full text-sm">
          <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase tracking-wide">
            <tr>
              <th className="px-3 py-2 text-left">Milestone</th>
              <th className="px-3 py-2 text-left">Deliverable</th>
              <th className="px-3 py-2 text-right w-28">Amount (₹)</th>
              <th className="px-3 py-2 text-left w-36">Due Date</th>
              {!readOnly && <th className="w-10" />}
            </tr>
          </thead>
          <tbody>
            {milestones.length === 0 && (
              <tr>
                <td colSpan={5} className="px-3 py-6 text-center text-slate-400">
                  No milestones yet. Click "Add Milestone" below.
                </td>
              </tr>
            )}
            {milestones.map((m, idx) => (
              <tr key={m.id} className="border-t border-slate-100">
                <td className="px-2 py-2">
                  {readOnly ? (
                    <span className="text-slate-800">{m.name}</span>
                  ) : (
                    <input
                      type="text"
                      value={m.name}
                      onChange={(e) => update(m.id, "name", e.target.value)}
                      placeholder={`Milestone ${idx + 1}`}
                      className={inputCls()}
                      aria-label={`Milestone ${idx + 1} name`}
                    />
                  )}
                </td>
                <td className="px-2 py-2">
                  {readOnly ? (
                    <span className="text-slate-600">{m.deliverable}</span>
                  ) : (
                    <input
                      type="text"
                      value={m.deliverable}
                      onChange={(e) => update(m.id, "deliverable", e.target.value)}
                      placeholder="What will be delivered"
                      className={inputCls()}
                      aria-label={`Milestone ${idx + 1} deliverable`}
                    />
                  )}
                </td>
                <td className="px-2 py-2">
                  {readOnly ? (
                    <span className="text-slate-800 font-medium tabular">₹{Number(m.amount).toFixed(2)}</span>
                  ) : (
                    <input
                      type="number"
                      value={m.amount || ""}
                      onChange={(e) => update(m.id, "amount", Number(e.target.value))}
                      placeholder="0.00"
                      min={0}
                      step={0.01}
                      className={`${inputCls()} text-right tabular`}
                      aria-label={`Milestone ${idx + 1} amount`}
                    />
                  )}
                </td>
                <td className="px-2 py-2">
                  {readOnly ? (
                    <span className="text-slate-600">{m.dueDate ? new Date(m.dueDate).toLocaleDateString() : "—"}</span>
                  ) : (
                    <input
                      type="date"
                      value={m.dueDate}
                      onChange={(e) => update(m.id, "dueDate", e.target.value)}
                      className={inputCls()}
                      aria-label={`Milestone ${idx + 1} due date`}
                    />
                  )}
                </td>
                {!readOnly && (
                  <td className="px-2 py-2 text-center">
                    <button
                      type="button"
                      onClick={() => removeRow(m.id)}
                      className="text-red-400 hover:text-red-600 text-lg leading-none focus:outline-none focus:ring-2 focus:ring-red-400 rounded"
                      aria-label={`Remove milestone ${idx + 1}`}
                    >
                      ×
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {!readOnly && (
        <button
          type="button"
          onClick={addRow}
          className="self-start rounded-lg border border-dashed border-blue-400 px-4 py-2 text-sm font-medium text-blue-600 hover:bg-blue-50 transition focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          + Add Milestone
        </button>
      )}

      {error && (
        <p role="alert" className="text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
