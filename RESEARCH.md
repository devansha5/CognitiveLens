# CognitiveLens: design and research notes

## Core idea

Can changes in controlled task demand be described with timing, accuracy, and coarse input patterns? Rather than infer the user's mental state from an opaque score, CognitiveLens makes the observed data visible.

The interactive preview and example analysis are demonstrations only. The application records real measurements only when a participant starts and completes an experiment after consent. The example session is explicitly fictional and never added to the session database.

## Sources and how they shaped the project

- NASA Task Load Index (TLX): https://www.nasa.gov/human-systems-integration-division/nasa-task-load-index-tlx/
  NASA's instrument distinguishes six dimensions of workload. CognitiveLens uses six simplified post-task questions inspired by those dimensions, not the official weighted TLX instrument. The ratings are recorded separately from behavioral performance.

- Stillman, P. E., Shen, X., & Ferguson, M. J. (2018). How Mouse-tracking Can Advance Social Cognitive Theory. Trends in Cognitive Sciences, 22(6), 531–543. https://pubmed.ncbi.nlm.nih.gov/29731415/
  Mouse tracking can reveal decision dynamics under controlled conditions. CognitiveLens uses coarse pointer-density summaries, not raw trajectories or claims about subconscious processes.

- Maldonado, M., Dunbar, E., & Chemla, E. (2019). Mouse tracking as a window into decision making. Behavior Research Methods, 51, 1085–1101. https://pubmed.ncbi.nlm.nih.gov/30756261/
  Spatial movement measures can add information beyond response time. The next research phase could use explicitly consented, task-specific trajectories; the present prototype preserves only aggregate path distance and density bins.

- jsPsych: https://www.jspsych.org/
  Browser-based behavioral experiments demonstrate the value of defined stimuli, trial timelines and event data. CognitiveLens implements its own lightweight trial engine.

- PsyToolkit experiment library: https://psytoolkit.org/experiment-library/
  A useful reference for runnable cognitive tasks and research documentation. CognitiveLens is an original interface and original simplified implementations.

## Study and evaluation plan

1. Pilot all six tasks across devices and repeat sessions. Verify stimulus timing, keyboard and pointer accessibility, balanced conditions, and missing-data handling.
2. Counterbalance block order, collect task-specific baseline measures, and define an appropriate validated workload instrument and consent process before collecting research data from others.
3. Evaluate trial-level effects and uncertainty (e.g. median correct response time and accuracy, paired condition differences), not solely a combined index.
4. Train a workload label prediction model only after enough consented data exist. Split by participant rather than random individual trials, establish a simple baseline, compare regression/classification alternatives against held-out participants, and report the outcome honestly.
5. Evaluate predictive usefulness and limitations across tasks, devices, and input methods. Data collected from one person's sessions does not justify generalized inferences.

## Technical differentiation

Original trial engine, local data schema, consent-gated behavioral telemetry, normalized pointer density maps, post-task ratings, trial-by-trial visualization, reproducible exports, and automated validation of trial generation and persisted records.

No trained model or performance accuracy is claimed. The descriptive 0–100 demand-change index is explicitly heuristic.

## Real data and the Data Lab

CognitiveLens includes the complete 131-row participant-pair snapshot from Daniel Lakens' [Stroop Dataset](https://github.com/Lakens/Stroop), MIT licensed (license in `references/lakens-license.txt`). The repository describes students in a psychology course self-timing congruent and incongruent blocks; both columns measure whole-block seconds. The data in `references/lakens-stroop.csv` were transcribed programmatically from the public repository's CSV presentation, with contiguous participant IDs 1–131 checked. The application calculates all data summaries from the included rows.

Use this data as a demonstration of paired analysis and participant-level variation, not as a benchmark for a person's local reaction times. Local data have a different protocol, units, trial structure, hardware, and participant population. In the Data Lab, public data and local measurements are separate source tabs; neither is merged with fictional example results. The local dataset supports independent filtering and export. An independent CSV analysis found 127/131 participants had longer incongruent block times, with a mean paired difference of 7.903 seconds (rounded).

The reference Data Lab also computes Cohen's paired standardized difference (mean paired difference / sample SD of paired differences) and a 95% percentile-bootstrap interval from 2,000 seeded resamples of the participant pairs. All calculations use the currently filtered study rows, with a fixed seed so the interval is reproducible. The sample design and protocol constrain generalization; these estimates do not establish a clinical threshold or validate CognitiveLens's workload heuristic.

## Predictive-model stage

See MODEL_CARD.md. The published-data regression training and evaluation use fully separate year cohorts, with ordinary least squares compared against two pre-specified baselines. Published block completion times are the target, not cognitive workload. The local study instead aims to model self-reported mental demand and separates participants, not individual trials, when evaluating. It requires anonymous codes, explicitly reviewed post-task ratings and adequate labeled sessions. No actual local held-out performance is reported before a qualifying study.

Related research resources reviewed for potential future workload data:
- Tufts HCI Lab, fNIRS to Mental Workload Dataset: https://tufts-hci-lab.github.io/code_and_datasets/fNIRS2MW.html — includes task accuracy and self-report, along with physiological sensor measures; sensor modality/protocol differ.
- Response time and eye tracking datasets for activities demanding varying cognitive load: https://pmc.ncbi.nlm.nih.gov/articles/PMC7578673/ — includes controlled n-back demands, simulated driving-related response-time data, eye tracking and workload questionnaires. Those data are not merged into CognitiveLens's local study.
