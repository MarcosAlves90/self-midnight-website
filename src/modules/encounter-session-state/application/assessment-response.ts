import type {
  AssessmentInput,
  AssessmentReport,
} from "@/modules/advantages/domain/assessment-report";

type Identity = { assessmentId: string; targetId: string };
export type AssessmentView =
  | (Identity & {
      status: "pending";
      outcome: "success" | "failure";
      degree: number;
      comparisons: AssessmentInput["comparisons"];
    })
  | (Identity & { status: "published"; report: AssessmentReport });

export type PublishedAssessmentView = Extract<
  AssessmentView,
  { status: "published" }
>;
