# GitHub App Integration Guide

## 1. Create a Least-Privilege GitHub App
In GitHub Settings -> Developer settings -> GitHub Apps -> New GitHub App:
- **Repository permissions**:
  - `Contents`: Read-only
  - `Metadata`: Read-only
- **Webhook**:
  - Active: Checked
  - URL: `https://<your-api-domain>/api/v1/github/webhooks`
  - Secret: Set a strong random string matching `GITHUB_WEBHOOK_SECRET`
- **Subscribe to events**: `Repository`, `Push`, `Installation`

## 2. Configure DevVault Environment
Set `GITHUB_APP_ID`, `GITHUB_APP_SLUG`, `GITHUB_PRIVATE_KEY`, and `GITHUB_WEBHOOK_SECRET` on the backend API service.

## 3. Safe Usage Guarantees
- Private repositories are never imported without explicit user selection or opt-in.
- Imported repositories always initialize as `Draft` projects.
- Manual edits to project fields are recorded in `manual_overrides` and never overwritten by sync.
- Repository files are parsed statically with bounded size limits and zero code execution.
