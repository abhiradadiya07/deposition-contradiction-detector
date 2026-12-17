import { CLEAR_GAP_MINUTES, MAX_SCORE, POINTS } from "@/lib/score";
import { ALLOWANCE } from "@/lib/time";

/** Reads the same tables the score is calculated from, so it can't go out of date. */
export function ScoringGuide() {
  const { subject, room, wording } = POINTS;
  const rows: [string, [number, string][]][] = [
    [
      "Same subject",
      [
        [subject.same_point_same_time, "same point, same time"],
        [subject.same_point_time_unclear, "same point, unclear when"],
        [subject.linked_only, "linked only by a person or place"],
      ],
    ],
    [
      "Room for both to be true",
      [
        [room.none, `none, or times ${CLEAR_GAP_MINUTES / 60} hours or more apart`],
        [room.little, "only with an unlikely explanation, or times closer than that"],
        [room.some, "a plausible explanation exists"],
      ],
    ],
    [
      "Firm wording",
      [
        [wording.bothFirm, "neither statement is hedged"],
        [wording.oneHedged, "one is hedged, such as “I think”"],
        [wording.bothHedged, "both are hedged"],
      ],
    ],
  ];
  return (
    <details className="guide">
      <summary>How confidence is scored</summary>
      <p>
        Confidence is how sure the app is that two statements really conflict. It doesn’t measure how much the conflict
        matters. Claude describes the statements, and fixed rules turn that into points.
      </p>
      {rows.map(([name, levels]) => (
        <div key={name}>
          <h3>{name}</h3>
          <ul>
            {levels.map(([points, meaning]) => (
              <li key={meaning}>
                <b>{points}</b> {meaning}
              </li>
            ))}
          </ul>
        </div>
      ))}
      <p>
        Times get some leeway before they count as a conflict: {ALLOWANCE.exact} minutes for an exact time,{" "}
        {ALLOWANCE.plain} for “at 8” and {ALLOWANCE.vague} for “around 8”. Scores stop at {MAX_SCORE}.
      </p>
    </details>
  );
}
