import type { FindingType } from "./types";

/** `meaning` describes the group, `one` describes a single finding. */
export const TYPE_INFO: Record<FindingType, { name: string; meaning: string; one: string }> = {
  direct: { name: "Direct", meaning: "One statement denies the other.", one: "One statement denies the other." },
  inferential: { name: "Inferential", meaning: "Each is fine alone, but they clash when put together.", one: "Each is fine alone, but they clash when put together." },
  false_positive: { name: "Set aside", meaning: "These look like conflicts, but both statements can be true.", one: "Looks like a conflict, but both statements can be true." },
};
