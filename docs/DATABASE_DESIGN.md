# DevVault — Database Design & ER Diagram

**Engine:** Neon PostgreSQL 16+  
**ORM:** Drizzle ORM  
**Isolation:** `workspace_id` foreign keys + PostgreSQL Row-Level Security (RLS)

---

## 1. Entity-Relationship Diagram

```mermaid
erDiagram
    users ||--o{ oauth_accounts : has
    users ||--o{ sessions : owns
    users ||--o{ workspace_members : belongs_to
    workspaces ||--o{ workspace_members : has
    workspaces ||--o{ projects : owns
    workspaces ||--o{ github_integrations : configures
    workspaces ||--o{ portfolio_integrations : configures
    workspaces ||--o{ audit_logs : records
    workspaces ||--o{ notifications : delivers

    projects ||--o{ project_technologies : uses
    projects ||--o{ project_integrations : connects
    projects ||--o{ project_infrastructure : runs_on
    projects ||--o{ project_links : references
    projects ||--o{ project_media : displays
    projects ||--o{ project_notes : documents
    projects ||--o{ project_tags : tagged_with
    projects ||--o{ project_custom_fields : extends
    projects ||--o{ portfolio_publication_records : published_to

    github_integrations ||--o{ github_installations : links
    github_installations ||--o{ github_repositories : discovers
    github_repositories ||--o| projects : drafts
    github_installations ||--o{ github_sync_jobs : schedules
    github_installations ||--o{ github_webhook_events : receives

    portfolio_integrations ||--o{ portfolio_verifications : verifies
    portfolio_integrations ||--o{ portfolio_publication_records : tracks
```

---

## 2. Table Inventory & Key Constraints

### Identity & Workspace Domain
1. **`users`**: `id` (UUID PK), `email` (unique), `display_name`, `avatar_url`, `is_active`, `last_login_at`, `created_at`, `updated_at`.
2. **`oauth_accounts`**: `id` (UUID PK), `user_id` (FK -> `users`), `provider` (`google`), `provider_account_id` (Google `sub`, unique per provider), `email`, `email_verified`, `created_at`, `updated_at`.
3. **`sessions`**: `id` (UUID PK), `user_id` (FK -> `users`), `token_hash` (unique SHA-256), `expires_at`, `revoked_at`, `ip_address`, `user_agent`, `created_at`, `updated_at`.
4. **`workspaces`**: `id` (UUID PK), `name`, `slug` (unique), `owner_user_id` (FK -> `users`), `description`, `created_at`, `updated_at`.
5. **`workspace_members`**: `id` (UUID PK), `workspace_id` (FK -> `workspaces`), `user_id` (FK -> `users`), `role` (`owner`, `admin`, `manager`, `developer`, `viewer`), `created_at`, `updated_at`. Unique `(workspace_id, user_id)`.

### Projects Domain (All tenant-scoped via `workspace_id`)
6. **`projects`**: `id` (UUID PK), `workspace_id` (FK), `name`, `slug`, `short_description`, `detailed_description`, `category`, `logo_url`, `dev_status` (`planning`, `in_development`, `completed`, `maintenance`, `on_hold`), `pub_status` (`draft`, `published`, `hidden`), `import_source` (`manual`, `github`), `github_repo_id` (nullable FK -> `github_repositories`), `manual_overrides` (JSONB list of manually edited fields protected from sync overwrite), `archived_at`, `created_by`, `created_at`, `updated_at`. Unique `(workspace_id, slug)`.
7. **`project_technologies`**: `id`, `workspace_id`, `project_id`, `name`, `category`, `version`, `website_url`, `docs_url`, `description`, `notes`, `source` (`manual` | `github_sync`), `sort_order`, `created_at`, `updated_at`.
8. **`project_integrations`**: `id`, `workspace_id`, `project_id`, `name`, `category`, `provider`, `environment_label`, `version`, `website_url`, `docs_url`, `description`, `notes`, `has_secret_ref` (boolean), `encrypted_secret_payload` (nullable AES-256-GCM ciphertext, excluded from default/public queries), `sort_order`, `created_at`, `updated_at`.
9. **`project_infrastructure`**: `id`, `workspace_id`, `project_id`, `layer` (`frontend`, `backend`, `database`, `hosting`, `storage`, `cdn`, `domain`, `monitoring`, `cicd`, `documentation`, `other`), `provider`, `service_name`, `deployment_url`, `service_reference`, `environment_label`, `notes`, `sort_order`, `created_at`, `updated_at`.
10. **`project_links`**: `id`, `workspace_id`, `project_id`, `label`, `url`, `link_type`, `is_public`, `sort_order`, `created_at`, `updated_at`.
11. **`project_media`**: `id`, `workspace_id`, `project_id`, `media_type` (`logo`, `thumbnail`, `screenshot`), `url`, `alt_text`, `is_public`, `sort_order`, `created_at`, `updated_at`.
12. **`project_notes`**: `id`, `workspace_id`, `project_id`, `title`, `content_markdown`, `is_pinned`, `created_by`, `created_at`, `updated_at` (strictly private, never returned in public APIs).
13. **`project_tags`**: `id`, `workspace_id`, `project_id`, `tag`, `created_at`, `updated_at`. Unique `(project_id, tag)`.
14. **`project_custom_fields`**: `id`, `workspace_id`, `project_id`, `field_key`, `field_value`, `field_type`, `is_public`, `sort_order`, `created_at`, `updated_at`.

### GitHub Domain
15. **`github_integrations`**: `id`, `workspace_id`, `github_user_id`, `github_login`, `status` (`connected`, `disconnected`, `error`), `created_at`, `updated_at`.
16. **`github_installations`**: `id`, `workspace_id`, `integration_id`, `installation_id` (unique bigint), `account_login`, `account_type`, `permissions_snapshot` (JSONB), `suspended_at`, `created_at`, `updated_at`.
17. **`github_repositories`**: `id`, `workspace_id`, `installation_id`, `github_repo_id` (bigint), `owner_login`, `name`, `full_name`, `html_url`, `visibility`, `default_branch`, `description`, `is_archived`, `is_deleted_upstream`, `readme_url`, `detected_stack` (JSONB), `sync_status` (`pending`, `synced`, `failed`, `archived_upstream`), `last_synced_at`, `last_sync_error`, `created_at`, `updated_at`. Unique `(workspace_id, github_repo_id)`.
18. **`github_sync_jobs`**: `id`, `workspace_id`, `installation_id`, `repository_id`, `trigger_type` (`initial`, `manual`, `webhook`, `reconciliation`), `status` (`queued`, `running`, `succeeded`, `failed`), `attempts`, `error_message`, `started_at`, `completed_at`, `created_at`, `updated_at`.
19. **`github_webhook_events`**: `id`, `workspace_id`, `installation_id`, `delivery_id` (unique for idempotency), `event_type`, `action`, `payload_summary` (JSONB), `status` (`received`, `processed`, `ignored`, `failed`), `processed_at`, `created_at`, `updated_at`.

### Portfolio Domain
20. **`portfolio_integrations`**: `id`, `workspace_id`, `public_id` (unique URL-safe slug/UUID for public API), `name`, `adapter_key` (e.g., `rakesh-static-portfolio`, `generic-json-v1`), `site_url`, `is_enabled`, `config` (JSONB), `created_at`, `updated_at`.
21. **`portfolio_verifications`**: `id`, `workspace_id`, `portfolio_integration_id`, `domain`, `method` (`file`, `meta_tag`, `dns_txt`), `verification_token`, `status` (`pending`, `verified`, `failed`), `verified_at`, `last_checked_at`, `failure_reason`, `created_at`, `updated_at`.
22. **`portfolio_publication_records`**: `id`, `workspace_id`, `portfolio_integration_id`, `project_id`, `is_published`, `display_order`, `published_snapshot` (JSONB), `published_at`, `unpublished_at`, `created_at`, `updated_at`. Unique `(portfolio_integration_id, project_id)`.

### Platform Operations Domain
23. **`audit_logs`**: `id`, `workspace_id`, `actor_user_id`, `action`, `resource_type`, `resource_id`, `metadata` (JSONB, secret-redacted), `ip_address`, `created_at`.
24. **`notifications`**: `id`, `workspace_id`, `user_id`, `type`, `title`, `message`, `is_read`, `resource_link`, `created_at`, `updated_at`.
25. **`background_job_records`**: `id`, `workspace_id`, `queue_name`, `job_id`, `job_name`, `status`, `attempts`, `payload_summary` (JSONB), `last_error`, `created_at`, `updated_at`.

---

## 3. Row-Level Security (RLS) Strategy

All 20 tenant-owned tables (`projects` through `background_job_records` plus `workspace_members` for member visibility) enable PostgreSQL RLS (`ALTER TABLE ... ENABLE ROW LEVEL SECURITY; ALTER TABLE ... FORCE ROW LEVEL SECURITY;` for non-superuser app role):

- Policy predicate: `workspace_id = NULLIF(current_setting('app.current_workspace_id', true), '')::uuid`
- Public portfolio reads use dedicated read-only service queries filtered by verified `portfolio_integrations.public_id` and `is_published = true` & `pub_status = 'published'`, executing under a constrained transaction setting `app.current_workspace_id` derived strictly from the `public_id` lookup, and projecting ONLY explicit public columns.
