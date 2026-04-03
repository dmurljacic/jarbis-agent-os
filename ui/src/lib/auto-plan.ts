import type { SavedSimulationScenario } from "@/lib/simulation-planner";
import type { SimulationInputs, SimulationPreset } from "@/lib/simulation";


export type AutoPlanRequest = {
  current_savings: number;
  monthly_contribution: number;
  annual_income: number | null;
  target_amount: number;
  target_years: number;
  desired_probability: number;
  risk_preference: SimulationPreset;
  inflation_adjust_target: boolean;
  annual_contribution_growth: number;
  one_time_shocks: SimulationInputs["one_time_shocks"];
  max_affordable_monthly_contribution: number | null;
  minimum_acceptable_target_year: number | null;
  maximum_acceptable_target_year: number | null;
  simulations: number;
  seed: number | null;
};

export type AutoPlanCandidate = {
  label: string;
  preset: SimulationPreset;
  monthly_contribution: number;
  years: number;
  target_amount: number;
  projected_probability: number;
  final_p50: number;
  final_p90: number;
  score: number;
  explanation: string;
  changed_fields: string[];
};

export type FeasibilityAssessment = {
  status: "strong" | "workable" | "stretched" | "unrealistic";
  constraints_respected: boolean;
  summary: string;
  blockers: string[];
};

export type AutoPlanResponse = {
  request: AutoPlanRequest;
  recommended_plan: AutoPlanCandidate;
  alternative_plans: AutoPlanCandidate[];
  plan_summary: string;
  why_this_plan: string;
  biggest_lever: string;
  realistic_target_assessment: string;
  feasibility_assessment: FeasibilityAssessment;
  closest_achievable_plan: AutoPlanCandidate | null;
  warnings: string[];
};

export const defaultAutoPlanForm: AutoPlanRequest = {
  current_savings: 85000,
  monthly_contribution: 1800,
  annual_income: null,
  target_amount: 250000,
  target_years: 10,
  desired_probability: 0.8,
  risk_preference: "balanced",
  inflation_adjust_target: true,
  annual_contribution_growth: 0.03,
  one_time_shocks: [],
  max_affordable_monthly_contribution: null,
  minimum_acceptable_target_year: null,
  maximum_acceptable_target_year: null,
  simulations: 3000,
  seed: 42,
};

export function buildAutoPlanRequestFromSimulationInputs(inputs: SimulationInputs): AutoPlanRequest {
  return {
    current_savings: inputs.current_savings,
    monthly_contribution: inputs.monthly_contribution,
    annual_income: inputs.annual_income,
    target_amount: inputs.target_amount,
    target_years: inputs.years,
    desired_probability: 0.8,
    risk_preference: inputs.preset,
    inflation_adjust_target: inputs.inflation_adjust_target,
    annual_contribution_growth: inputs.annual_contribution_growth,
    one_time_shocks: inputs.one_time_shocks.map((shock) => ({ ...shock })),
    max_affordable_monthly_contribution: null,
    minimum_acceptable_target_year: null,
    maximum_acceptable_target_year: null,
    simulations: Math.min(Math.max(inputs.simulations, 1500), 3000),
    seed: inputs.seed,
  };
}

export function applyAutoPlanCandidateToSimulationInputs(
  currentInputs: SimulationInputs,
  request: AutoPlanRequest,
  candidate: AutoPlanCandidate,
): SimulationInputs {
  return {
    ...currentInputs,
    current_savings: request.current_savings,
    monthly_contribution: candidate.monthly_contribution,
    annual_contribution_growth: request.annual_contribution_growth,
    annual_income: request.annual_income,
    target_amount: candidate.target_amount,
    years: candidate.years,
    preset: candidate.preset,
    inflation_adjust_target: request.inflation_adjust_target,
    one_time_shocks: request.one_time_shocks.map((shock) => ({ ...shock })),
    seed: request.seed,
  };
}

export function createSavedScenarioFromAutoPlanCandidate(
  candidate: AutoPlanCandidate,
  existingCount: number,
): SavedSimulationScenario {
  const timestamp = new Date().toISOString();
  return {
    id: `${timestamp}-auto-${existingCount + 1}`,
    name: `Auto plan ${existingCount + 1}`,
    createdAt: timestamp,
    inputs: {
      preset: candidate.preset,
      years: candidate.years,
      monthly_contribution: candidate.monthly_contribution,
      target_amount: candidate.target_amount,
    },
    summary: {
      final_p50: candidate.final_p50,
      final_p90: candidate.final_p90,
      overall_probability_hit_target: candidate.projected_probability,
    },
  };
}
