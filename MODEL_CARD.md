# CognitiveLens Model Lab — model card

## Purpose

The public benchmark predicts **incongruent Stroop block completion time in seconds** from congruent block completion time. It demonstrates a complete, transparent regression/evaluation workflow; it is not a cognitive workload predictor, diagnostic tool, or person-ranking tool.

The separate local study workflow can estimate post-task, confirmed self-reported mental demand (0–10) using same-task behavioral features once enough consented participant data exists. That is a subjective rating, not validated or absolute mental workload.

## Public data and evaluation

Source: Daniel Lakens, *Stroop Dataset*, https://github.com/Lakens/Stroop, MIT-licensed repository. The included snapshot contains participant-pair block times, not single-trial times or self-report workload outcomes. See references and RESEARCH.md.

Fixed cohort split: train on 83 participants from 2013; evaluate once on 48 distinct participants from 2014. Compare three models fixed in advance: training-mean constant, baseline plus mean paired difference, and ordinary least squares. All parameters are calculated only from the training cohort.

| Model | Held-out MAE (s) | RMSE (s) | R² |
|---|---:|---:|---:|
| Training mean | 3.98 | 4.96 | -0.023 |
| Baseline + offset | 3.34 | 4.09 | 0.303 |
| Linear regression | 3.60 | 4.42 | 0.184 |

The simple paired-offset baseline has the lowest observed held-out MAE. This is an honest comparison, not a claim that linear regression improves on every baseline. Do not use the test group for tuning or model selection. Published results are device-, task- and cohort-specific; no personal inference or clinical validation is supported. The independent Python script `tools/evaluate_published.py` reproduces the browser analysis.

## Local participant study

Eligibility: one task at a time; optional random participant code per volunteer (P- + eight hexadecimal characters); confirmed ratings; at least three valid correct timed trials in both conditions. Typing is excluded since it has only a single trial per condition. Earlier ungrouped sessions remain visible but are excluded.

Training gate: minimum 24 eligible sessions, 12 distinct participant codes, a deterministic 25% participant-group holdout, at least 12 training sessions and 6 test sessions with at least 8 train and 3 test participant groups, and variation in training target. These are minimum engineering gates for exploratory evaluation, not statistical-power or clinical-validation claims.

Features: log correct lower-condition median time, log higher/lower median ratio, accuracy drop, omission fraction, log cursor distance per trial, log pointer events per trial. The outcome is the confirmed mental-demand rating; participant code is used exclusively for grouping, not as a predictor. Fit feature means and scales on training rows only; fit ridge regression (fixed penalty lambda = 2), with unpenalized intercept; clip predictions to the rating scale. Compare against training-set mean using held-out MAE, RMSE and R². Model coefficients are associations, not causal effects.

Group holdout avoids leakage from repeat sessions by the same participant, provided study codes are reused correctly. The minimum sample does not guarantee stable performance; a pilot study should define a protocol, verify consent and ethical requirements, recruit diverse participants, collect enough data and evaluate robustness and external validity. No local evaluation is displayed until the gate is met.

Local data are not transmitted externally. Do not collect names or other direct identifiers. Exported pseudonymous data should remain private unless the participants and relevant study governance permit disclosure. Data deletion is available in Results.
