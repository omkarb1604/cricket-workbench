// Canned response objects shaped EXACTLY like the future real API contract, so the
// eventual React components (frontend/src/components/ResultView/*) can be built
// against the same shape with no redesign -- only real-data wiring.
//
// Contract shape:
// {
//   type: "result" | "disambiguation",
//   question: string,
//   // type === "result":
//   sql: string,
//   result_table: { columns: string[], rows: any[][] },
//   visualization: { chart_type: "bar"|"line"|"scatter"|"stat_tile"|"table_only",
//                     data: {...}, chosen_by: "rule"|"llm", override_reason?: string },
//   narrative: string,
//   confidence: {
//     syntactic: { status: "pass"|"fail", detail: string },
//     semantic:  { status: "high"|"medium"|"low", detail: string },
//     data:      { status: "complete"|"partial"|"unvalidated", detail: string },
//     ambiguity: { status: "clear"|"ambiguous" }
//   },
//   execution_trace: { attempts: [{sql, success, error, row_count}], tool_calls: [...] }
//   // type === "disambiguation":
//   entity_type: "player"|"venue"|"team",
//   mode: "pick_one" | "merge_confirm",
//   candidates: [{label, sublabel, value}],
//   resolves_to_fixture: string  // which fixture to show after a candidate is picked
// }

const FIXTURES = {
  clean: {
    type: "result",
    question: "Show me the top 10 batsmen by runs in the last 2 IPL seasons",
    sql: "SELECT striker, SUM(runs_off_bat) AS total_runs\nFROM deliveries\nWHERE competition = 'IPL' AND season_year IN (2024, 2025)\nGROUP BY striker\nORDER BY total_runs DESC\nLIMIT 10",
    result_table: {
      columns: ["Rank", "Player", "Runs"],
      rows: [
        [1, "V Kohli", 1047], [2, "SA Yadav", 982], [3, "SS Iyer", 918],
        [4, "RD Gaikwad", 861], [5, "F du Plessis", 804], [6, "Shubman Gill", 792],
        [7, "TM Head", 745], [8, "JC Buttler", 731], [9, "N Pooran", 706],
        [10, "RG Sharma", 689],
      ],
    },
    visualization: {
      chart_type: "bar",
      chosen_by: "rule",
      data: { labels: ["Kohli", "SA Yadav", "Iyer", "Gaikwad", "du Plessis", "Gill", "Head", "Buttler", "Pooran", "Rohit"],
              values: [1047, 982, 918, 861, 804, 792, 745, 731, 706, 689] },
    },
    narrative: "V Kohli leads all batters with 1,047 runs across IPL 2024–2025, narrowly ahead of SA Yadav.",
    confidence: {
      syntactic: { status: "pass", detail: "Query executed on first attempt." },
      semantic: { status: "high", detail: "Straightforward count aggregate, no ambiguous superlative to threshold." },
      data: { status: "complete", detail: "IPL season_year coverage is complete for 2024–2025 in this dataset." },
      ambiguity: { status: "clear" },
    },
    execution_trace: {
      attempts: [{ sql: "SELECT striker, SUM(runs_off_bat)...", success: true, row_count: 10 }],
      tool_calls: ["execute_sql"],
    },
  },

  ambiguous_player: {
    type: "disambiguation",
    question: "How many runs has Kohli scored in T20Is?",
    entity_type: "player",
    mode: "pick_one",
    candidates: [
      { label: "V Kohli", sublabel: "Right-hand bat · 458 IPL & International T20 innings in this dataset", value: "V Kohli" },
      { label: "T Kohli", sublabel: "Right-hand bat · 3 innings in this dataset", value: "T Kohli" },
    ],
    resolves_to_fixture: "clean",
  },

  ambiguous_venue: {
    type: "disambiguation",
    question: "What's the average first-innings score at M Chinnaswamy Stadium?",
    entity_type: "venue",
    mode: "merge_confirm",
    note: "These look like the same physical venue, renamed when the city's official name changed — not two different grounds.",
    candidates: [
      { label: "M Chinnaswamy Stadium, Bangalore", sublabel: "71 matches in this dataset", value: "M Chinnaswamy Stadium, Bangalore" },
      { label: "M Chinnaswamy Stadium, Bengaluru", sublabel: "34 matches in this dataset", value: "M Chinnaswamy Stadium, Bengaluru" },
    ],
    merge_option_label: "Include both (same venue, renamed)",
    resolves_to_fixture: "clean",
  },

  fuzzy_vocab_confirm: {
    type: "disambiguation",
    question: "How did Hardik Pandya's strike rate change vs right arm medium-fast bowling?",
    entity_type: "vocabulary",
    mode: "pick_one",
    note: "“Right arm medium-fast” isn't an exact match in our bowling-style vocabulary — did you mean:",
    candidates: [
      { label: "Right Arm Fast Medium", sublabel: "Closest match · pace bowling category", value: "Right Arm Fast Medium" },
      { label: "Right Arm Off Spin", sublabel: "Spin bowling category", value: "Right Arm Off Spin" },
    ],
    resolves_to_fixture: "clean",
  },

  low_semantic: {
    type: "result",
    question: "Who has the best strike rate against pace bowling in the death overs since 2022?",
    sql: "SELECT striker, SUM(runs_off_bat)*100.0/SUM(ball_faced) AS strike_rate\nFROM deliveries\nWHERE season_year >= 2022 AND over >= 16\n  AND bowler_bowling_type IN ('Right Arm Fast Medium','Left Arm Fast Medium')\nGROUP BY striker\nORDER BY strike_rate DESC\nLIMIT 1",
    result_table: {
      columns: ["Player", "Strike Rate", "Balls Faced"],
      rows: [["DJ Willey", "300.00", 4]],
    },
    visualization: { chart_type: "stat_tile", chosen_by: "rule", data: { label: "Highest strike rate", value: "300.00", sublabel: "DJ Willey · 4 balls faced" } },
    narrative: "DJ Willey has the highest raw strike rate (300.00) vs pace in the death overs since 2022 — but on only 4 balls faced.",
    confidence: {
      syntactic: { status: "pass", detail: "Query executed on first attempt." },
      semantic: { status: "low", detail: "“Best strike rate” was computed with no minimum balls-faced threshold — the top result is a tiny sample that may not reflect the intent of the question." },
      data: { status: "complete", detail: "Death-overs and pace-bowling filters both resolve cleanly for T20 data." },
      ambiguity: { status: "clear" },
    },
    execution_trace: { attempts: [{ sql: "SELECT striker...", success: true, row_count: 1 }], tool_calls: ["execute_sql"] },
    caveat: { field: "semantic", message: "No minimum balls-faced threshold was applied — this result may be a small-sample outlier. Consider asking for a minimum of 30+ balls faced." },
  },

  low_data: {
    type: "result",
    question: "What's the death overs economy rate in the 2023 ODI World Cup?",
    sql: "SELECT bowler, SUM(runs_off_bat+extras)*6.0/SUM(legal_delivery) AS economy\nFROM deliveries\nWHERE over >= 16 AND competition = 'International T20'\nGROUP BY bowler\nORDER BY economy ASC\nLIMIT 10",
    result_table: {
      columns: ["Bowler", "Economy"],
      rows: [["JJ Bumrah", "6.12"], ["T Boult", "6.84"], ["MA Starc", "7.02"]],
    },
    visualization: { chart_type: "bar", chosen_by: "rule", data: { labels: ["Bumrah", "Boult", "Starc"], values: [6.12, 6.84, 7.02] } },
    narrative: "Showing T20 death-overs economy figures — this dataset has no ODI World Cup data, so the ODI-specific request could not be honored directly.",
    confidence: {
      syntactic: { status: "pass", detail: "Query executed on first attempt." },
      semantic: { status: "high", detail: "Economy-rate calculation and death-overs filter are both applied correctly for the data that does exist." },
      data: { status: "unvalidated", detail: "“Death overs” (over ≥ 16) is only a defined concept for 20-over cricket in this semantic layer; there is no ODI World Cup data in this dataset at all, and no tournament-identifying column to isolate a World Cup even within T20 data." },
      ambiguity: { status: "clear" },
    },
    execution_trace: { attempts: [{ sql: "SELECT bowler...", success: true, row_count: 3 }], tool_calls: ["execute_sql"] },
    caveat: { field: "data", message: "“Death overs” is only defined for T20 cricket in this semantic layer, and this dataset has no ODI or World-Cup-specific data at all — treat this result as illustrative, not authoritative." },
  },

  chart_override: {
    type: "result",
    question: "Is there correlation between first 10-ball SR and overall SR? Test significance.",
    sql: "SELECT striker,\n  SUM(runs_off_bat) FILTER (WHERE ball_seq <= 10) * 100.0 / COUNT(*) FILTER (WHERE ball_seq <= 10) AS first_10_sr,\n  SUM(runs_off_bat) * 100.0 / SUM(ball_faced) AS overall_sr\nFROM (...windowed ball sequence...) GROUP BY striker HAVING COUNT(*) >= 30",
    result_table: {
      columns: ["Player", "First-10-Ball SR", "Overall SR"],
      rows: [["SA Yadav", "142.0", "158.3"], ["V Kohli", "118.4", "131.2"], ["JC Buttler", "151.2", "149.8"], ["RG Sharma", "133.9", "140.1"]],
    },
    visualization: {
      chart_type: "scatter",
      chosen_by: "llm",
      override_reason: "The question explicitly asks about correlation between two numeric variables — a scatter plot shows the relationship directly, which a bar/line chart (the shape-based default for a 2-metric-per-entity table) would not.",
      data: { x_label: "First-10-Ball SR", y_label: "Overall SR",
              points: [[142.0,158.3],[118.4,131.2],[151.2,149.8],[133.9,140.1],[126.5,135.0],[160.1,155.4]] },
    },
    narrative: "Pearson r = 0.81 (p = 0.024, n = 34) — a statistically significant positive correlation between a batter's first-10-ball strike rate and their overall strike rate.",
    confidence: {
      syntactic: { status: "pass", detail: "Query and stats computation both executed on first attempt." },
      semantic: { status: "high", detail: "Correlation + significance test matches the question's explicit statistical ask." },
      data: { status: "complete", detail: "Sufficient sample size (n=34 qualifying batters) for a meaningful correlation test." },
      ambiguity: { status: "clear" },
    },
    execution_trace: {
      attempts: [{ sql: "SELECT striker, first_10_sr, overall_sr...", success: true, row_count: 34 }],
      tool_calls: ["execute_sql", "run_stats_test(pearson_correlation)"],
    },
  },

  retry_exhausted: {
    type: "result",
    question: "asdkjalksdj show me something",
    sql: null,
    result_table: null,
    visualization: null,
    narrative: "I wasn't able to turn this into a valid query after 3 attempts — the question doesn't map onto a recognizable cricket-analytics request. Could you rephrase with a specific player, team, metric, or time period?",
    confidence: {
      syntactic: { status: "fail", detail: "All 3 attempts failed to produce valid, executable SQL." },
      semantic: { status: "low", detail: "No clear metric or entity could be extracted from the question." },
      data: { status: "unvalidated", detail: "N/A — no query executed." },
      ambiguity: { status: "ambiguous" },
    },
    execution_trace: {
      attempts: [
        { sql: "SELECT * FROM deliveries WHERE something = 'x'", success: false, error: "Binder Error: column \"something\" does not exist" },
        { sql: "SELECT * FROM deliveries LIMIT 10", success: false, error: "Did not address the question intent (self-flagged)" },
        { sql: "-- no further attempt made", success: false, error: "Attempts exhausted (3/3)" },
      ],
      tool_calls: ["execute_sql", "execute_sql", "execute_sql"],
    },
  },

  followup_1: {
    type: "result",
    question: "Compare SKY for India vs MI, last 12m vs previous 24m, show dismissals before 10 balls, spin%, pace%, strike rates, create chart",
    sql: "-- multi-part comparison query against deliveries, split by team + time window\nSELECT team_context, time_window, dismissals_before_10, spin_pct, pace_pct, strike_rate\nFROM (...)",
    result_table: {
      columns: ["Context", "Window", "Dismissals <10 balls", "Spin %", "Pace %", "Strike Rate"],
      rows: [
        ["India", "Last 12m", 3, "38%", "62%", "168.4"],
        ["India", "Prev 24m", 7, "41%", "59%", "152.1"],
        ["MI", "Last 12m", 2, "35%", "65%", "171.2"],
        ["MI", "Prev 24m", 5, "44%", "56%", "149.8"],
      ],
    },
    visualization: {
      chart_type: "bar", chosen_by: "llm",
      override_reason: "Question explicitly requested “create chart” — grouped bar chosen to compare 4 context/window combinations side by side.",
      data: { labels: ["India · L12m", "India · Prev24m", "MI · L12m", "MI · Prev24m"], values: [168.4, 152.1, 171.2, 149.8] },
    },
    narrative: "SKY's strike rate is higher in the last 12 months for both India (168.4) and MI (171.2) compared to the prior 24-month window, with fewer early dismissals in both contexts.",
    confidence: {
      syntactic: { status: "pass", detail: "Query executed on first attempt." },
      semantic: { status: "high", detail: "All requested breakdowns (team, time window, dismissal timing, bowling type split) are present." },
      data: { status: "complete", detail: "Sufficient innings in both time windows for both team contexts." },
      ambiguity: { status: "clear" },
    },
    execution_trace: { attempts: [{ sql: "SELECT team_context...", success: true, row_count: 4 }], tool_calls: ["search_entity(SKY)", "execute_sql"] },
    resolved_entity: { label: "SKY", value: "SA Yadav" },
  },

  followup_2: {
    type: "result",
    question: "How would SKY's average change if we exclude innings where he faced <10 balls?",
    sql: "SELECT\n  SUM(runs_off_bat) * 1.0 / NULLIF(COUNT(*) FILTER (WHERE player_dismissed = striker), 0) AS adjusted_average\nFROM deliveries\nWHERE striker = 'SA Yadav'\n  AND (match_id, innings) NOT IN (\n    SELECT match_id, innings FROM deliveries\n    WHERE striker = 'SA Yadav'\n    GROUP BY match_id, innings HAVING SUM(ball_faced) < 10\n  )",
    result_table: {
      columns: ["Metric", "Including short innings", "Excluding <10-ball innings"],
      rows: [["Batting average", "38.2", "44.7"]],
    },
    visualization: { chart_type: "stat_tile", chosen_by: "rule", data: { label: "Adjusted average", value: "44.7", sublabel: "vs 38.2 including short innings" } },
    narrative: "Excluding innings where SKY (SA Yadav) faced fewer than 10 balls raises his batting average from 38.2 to 44.7.",
    confidence: {
      syntactic: { status: "pass", detail: "Query executed on first attempt." },
      semantic: { status: "high", detail: "Directly answers the stated exclusion condition using the previously-resolved player." },
      data: { status: "complete", detail: "Sufficient innings remain after exclusion for a meaningful average." },
      ambiguity: { status: "clear" },
    },
    execution_trace: {
      attempts: [{ sql: "SELECT adjusted_average...", success: true, row_count: 1 }],
      tool_calls: ["execute_sql"],
      note: "Reused ‘SKY’ → ‘SA Yadav’ resolution from the prior turn in this session — no re-disambiguation needed.",
    },
    resolved_entity: { label: "SKY", value: "SA Yadav" },
  },
};

const SUGGESTED_QUESTIONS = [
  "Show me the top 10 batsmen by runs in the last 2 IPL seasons",
  "How many runs has Kohli scored in T20Is?",
  "What's the average first-innings score at M Chinnaswamy Stadium?",
  "How did Hardik Pandya's strike rate change vs right arm medium-fast bowling?",
  "Who has the best strike rate against pace bowling in the death overs since 2022?",
  "What's the death overs economy rate in the 2023 ODI World Cup?",
  "Is there correlation between first 10-ball SR and overall SR? Test significance.",
  "Compare SKY for India vs MI, last 12m vs previous 24m, show dismissals before 10 balls, spin%, pace%, strike rates, create chart",
];
