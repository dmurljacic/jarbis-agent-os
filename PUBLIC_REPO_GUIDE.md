# Public Repo Guide

This public repository contains the Jarbis application code, UI, simulations, agent foundations, tests, and example configuration files that are safe to share publicly.

## Intentionally Excluded
- Real environment files such as `.env` and `.env.local`
- Secrets, credentials, tokens, and local auth files
- Local runtime data under `data/`
- Logs, backups, caches, and build artifacts
- PocketBase local runtime data
- Personal inbox links, local integrations, and other machine-specific files

## Safe Local Development
1. Copy `.env.example` to your own local `.env` or `ui/.env.local` as needed.
2. Use demo or local-only credentials.
3. Do not commit populated env files, generated runtime state, or local backups.
4. Start the backend and UI locally using your own configuration.

## Integrations
Personal/private integrations such as Google Calendar, YNAB, Plaid, email, notifications, and other connected services are not shipped with live credentials in this public repo. You must supply your own local configuration to use them.

## Notes
This repo is intended to show the architecture, agent system, planning tools, and local-first workflows without exposing private personal data.
