# DARCE-REWORK-03: site-wide copy, figure and rendering pass, review round 1

Date: 2026-12-25. Subject: `feature/darce-rework-03` at `995acc434680d4a08f9604976f1bb9b35e73d0dc`, compared with `main` at `ad4967b`. Two independent reviewers read the branch. Both asked for a revision. This page records what they found and what the repair changes.

## Findings that block the merge

| Place | Finding | Decision |
| --- | --- | --- |
| Visual Search Workbench, four pages | The old text says that the app uses UMAP, and the new text says "in the style of UMAP". The pages give no evidence for the change. | The source of the app has its own shorter method, so the new wording stays. The design study will describe that method. One wrong statement about the weight of near neighbors goes. |
| PhotoShelter | The $9.2M of annual recurring revenue and the estimate of 30% read as stronger claims than in the old text. | The old limits come back: "associated with", and an estimate of the later work only. |
| The Cost of Remembering | The text describes a planned trial as if it had run. | Each step of the trial moves to the future tense. |

## Smaller findings

- Several articles open with a question that they answer at once. The question becomes a statement.
- The cube stands still on a tablet that is wider than 768 px, because only the window width selects the scroll input.
- The style sheet for formulas may arrive after the article. The two reviewers disagree, so a browser test decides.
- A list of images in the old format stops the tests that do not write the list again.
- Some terms on the home page and in the case studies have no explanation, or one thing has two names.

## Kept as it is

- The privacy page does not change in this pass.
- A reviewer asked for sources for six details in the case studies. Each one was checked against its source, and they stay.
