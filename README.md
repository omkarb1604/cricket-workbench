# Cricket Workbench

[Open the natural-language query console](https://omkarb1604.github.io/cricket-workbench/) · [Read the system architecture](https://omkarb1604.github.io/cricket-workbench/workflow.html)

A cricket question needs a population, a denominator, and sometimes a conversation about which player the analyst means. The private workbench uses a React client, FastAPI, a model-driven tool loop, a semantic catalog and DuckDB over SQLite. The public console demonstrates the interaction using a deterministic language parser and a real in-memory SQLite database.

## Three-minute walkthrough

1. Open the console. Virat Kohli’s synthetic strike rate is already grouped by season.
2. In the conversation thread, click **How does that change in the death overs?** The same player and grouping carry forward. Compare the death-over rate with the all-phase rate and inspect the difference in runs per 100 balls.
3. Inspect the SQL bindings for the phase and player. Try the surname “Kohli” alone in the opening question to see identity clarification.
4. Click **Audit speed coverage**. The mean uses recorded speeds. Tracked counts alongside total balls expose the changing denominator.

Use the sidebar to start another question, the composer for a follow-up, and **Reset conversation** to return to the opening turn. The header links to the architecture decisions.

## Public data and execution

Virat Kohli is a real name used with synthetic numbers. Arun Kohli is fictional. The deterministic fixture has 2,880 fictional legal deliveries sampled across 24 fictional match IDs in three seasons. Rows represent sampled events, not complete innings. The score data contains no extras. Tracking deliberately includes missing readings.

The parser supports strike rate, boundary share and average speed. Group by batter, phase, season or club. Add a named player, club, phase, season or minimum ball threshold. Follow-ups beginning with “only”, “now”, “and” or “what about” inherit the last successful plan. Unsupported wording prompts clarification. SQL is compiled from a small public catalog and bound parameters. The result table and interpretation come from the executed rows.

Serve the directory with a static HTTP server and open index.html. The browser loads an integrity-pinned SQL.js runtime from jsDelivr. All query execution and session state stay in the tab.
