import type { RefinementStatus } from "./type";

export const refinementMethods = { auto: "Auto", manual: "Manual", hybrid: "Hybrid" };

export function refinementLabel({ refine_method, refine_version }: RefinementStatus): string {
  return [refine_method && refinementMethods[refine_method], refine_version].filter(Boolean).join(" · ");
}

// Only copy refinement fields. Other properties of the response may refer to
// the editor request rather than the video list or summary row.
export function refinementFields(status: RefinementStatus): RefinementStatus {
  return {
    is_refined: status.is_refined,
    refined_at: status.refined_at ?? null,
    refine_version: status.refine_version ?? null,
    refine_method: status.refine_method ?? null,
  };
}
