export type OpportunityStage = "LEAD" | "QUOTED" | "NEGOTIATING" | "WON" | "LOST";

export const OPPORTUNITY_STAGES: { value: OpportunityStage; label: string }[] = [
  { value: "LEAD", label: "Lead" },
  { value: "QUOTED", label: "Quoted" },
  { value: "NEGOTIATING", label: "Negotiating" },
  { value: "WON", label: "Won" },
  { value: "LOST", label: "Lost" }
];

export type Opportunity = {
  id: string;
  name: string;
  customer: string;
  value: number;
  stage: OpportunityStage;
  expectedClose: string;
  createdAt: string;
};

export const isOpen = (o: Opportunity) => o.stage !== "WON" && o.stage !== "LOST";

/** What the Customer Hub funnel shows: how many are still open and what they could bring in. */
export function pipelineSummary(list: Opportunity[]): { open: number; openValue: number; wonValue: number } {
  const open = list.filter(isOpen);
  return {
    open: open.length,
    openValue: Math.round(open.reduce((sum, o) => sum + o.value, 0) * 100) / 100,
    wonValue: Math.round(list.filter((o) => o.stage === "WON").reduce((sum, o) => sum + o.value, 0) * 100) / 100
  };
}
