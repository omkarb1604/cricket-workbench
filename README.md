# Cricket Workbench

A browser-based portfolio prototype exploring match scoring, auction spend and delivery tracking. Choose a guided question and club to see a computed answer, chart and supporting values. Every observation in this edition was invented for the demo.

## Run the demo

Open `index.html` directly. To host on GitHub Pages, put this directory’s contents in a repository root and select the branch and root folder in Settings → Pages. No install, credentials or build step is required.

## Two-minute interview walkthrough

1. Open the scoring question. Harbour XI scored 44 runs over six overs. Inspect the values to find the highest-scoring over.
2. Select the auction question. Two bowler purchases together cost six credits. Switch clubs and compare how spend changes across roles.
3. Select the pace question for Orchard XI. Four of six readings are available. Expand the values to check the 120.3 km/h mean (rounded to one decimal).
4. Open **Inside the analysis workflow** for the relationship between the local Cricsheet, auction and NDTV projects.

## Architecture

`sample.js` supplies fictional inputs → `analyze()` groups or summarizes them for one club → `render()` updates the answer, accessible data table and visual bars. The chart and table share the same result rows. Changing a control recomputes the result without network access. Pace bars start at zero and each chart scales to its largest visible value.

`workflow.html` explains where each kind of question fits in the original Codex-assisted workflow. The demo uses a fixed question menu. It runs independently of the original databases, production metric definitions, prompts and semantic layer.
