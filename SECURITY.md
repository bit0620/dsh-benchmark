# Security policy

## Supported versions

The `main` branch and the latest tagged result are supported. This repository is a private benchmark harness, not a published package.

## Reporting a vulnerability

Use GitHub's private vulnerability reporting: open the repository's **Security** tab and choose **Report a vulnerability**. Do not open a public issue with exploit details, credentials, or a working payload.

## Scope

- A task's `command` checks and setup commands run on the host with your permissions. Treat a contributed suite or fixture as code: review `setup`, `command`, and `files` before running an untrusted task.
- Raw transcripts under `results/runs/` are gitignored because they can contain machine-specific paths and model output. Do not commit them; submit only `results.json` and `leaderboard.md`.
- Do not put credentials, tokens, personal paths, or private data into fixtures, task prompts, results, or issues. Redact logs before sharing.
- A malicious task can execute arbitrary commands; maintainers review new tasks for this reason.