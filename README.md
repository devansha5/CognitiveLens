# CognitiveLens

**An interactive cognitive science lab for exploring attention, memory, and mental workload.**

I built CognitiveLens to connect my computer science and cognitive science studies. I wanted to explore a question that comes up in everyday life: when a task becomes more demanding, what changes in how we respond, and does that match how difficult it feels?

Rather than assigning people a personality type or a single "brain score," CognitiveLens lets them try short experiments, see their own response patterns, and understand the science behind the tasks. The same platform includes a research workspace for analyzing published data and exploring predictive models.

## Try it

[Try the live CognitiveLens demo](https://cognitivelens.netlify.app). No account or installation is required; your guest results stay in your browser. You can also open `CognitiveLens.html` locally. The hosted demo does not offer server-side accounts or automatic email delivery.

For local persistence through a Python server:

```bash
python3 tools/ingest_research.py
python3 server.py
```

Then visit [localhost:8765](http://127.0.0.1:8765).

## What you can explore

| Challenge | What it explores |
| --- | --- |
| Color Trap | Interference and selective attention (Stroop task) |
| Memory Loop | Working memory at different levels of demand (N-back) |
| Switch It Up | The cost of changing task rules |
| Quick Draw | Simple and choice reaction time |
| Focus Mode | Typing while distracted |
| Spot It | Feature and conjunction visual search |

After each challenge, the app shows accuracy, response times, and the difference between its two conditions. The personal profile grows as more challenges are completed. Rewards reflect participation rather than performance. Detailed science results, reports, and data exports are available separately.

## The research side

The Data Lab lets users inspect actual published observations independently of the browser experiments. It includes the [Lakens Stroop dataset](https://github.com/Lakens/Stroop), which contains paired block-completion times from 131 participants. An optional longitudinal reaction-time dataset can be imported for local research; see the [research notes](RESEARCH.md) and [development guide](DEVELOPMENT.md) for attribution and data-use restrictions.

In the Model Lab, I used a held-out cohort to compare three approaches to predicting Stroop task performance: a mean baseline, a paired-offset baseline, and linear regression. The models train on 83 participants from 2013 and are evaluated on 48 participants from 2014.

| Model | Held-out MAE |
| --- | ---: |
| Mean baseline | 3.98 s |
| Paired-offset baseline | 3.34 s |
| Linear regression | 3.60 s |

The simple paired-offset approach performed best. That result matters more than choosing a complicated model just to use machine learning. This benchmark predicts published block-completion times, not an individual's mental workload. A separate local workload-modeling pipeline requires sufficient consented, labeled participant data before training.

Reproduce the benchmark:

```bash
python3 tools/evaluate_published.py
```

## How it's built

- **Frontend:** JavaScript, HTML and CSS for the experimental tasks, animated science explanations, and personal analytics; React and TypeScript for the separate research explorer.
- **Backend and data:** Python, FastAPI, SQLite for the local prototype, and a PostgreSQL schema and adapter for the full-stack version.
- **Analysis:** Statistical summaries, validated CSV ingestion, held-out model evaluation, and an optional scikit-learn pipeline.
- **Development:** Docker Compose, automated tests, and a GitHub Actions workflow.

The [development guide](DEVELOPMENT.md) covers setup, architecture, database configuration, research imports, and validation. See the [model card](MODEL_CARD.md) for modeling choices and limitations.

## Privacy and limitations

Guest access is available without registration. The prototype retains aggregate interaction measurements and does not store typed text, key identities, or raw pointer trajectories. Account data and personal session records are excluded from this repository.

These simplified experiments are for exploration, not clinical assessment or diagnosis. Browser hardware, practice, fatigue, and task design can affect measurements. The application is a local research prototype. The PostgreSQL integration, React build, optional scikit-learn pipeline, and live SMTP delivery still require end-to-end validation before public deployment.

## What's next

My next goal is to collect repeated, consented participant sessions and study whether behavioral changes relate to reported effort. I also want to validate the full-stack build and evaluate models on participants who were not included in training.
