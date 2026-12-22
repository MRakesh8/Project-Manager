export const TENANT_SCOPED_TABLES = [
  'workspace_members',
  'projects',
  'project_technologies',
  'project_integrations',
  'project_infrastructure',
  'project_links',
  'project_media',
  'project_notes',
  'project_tags',
  'project_custom_fields',
  'github_integrations',
  'github_installations',
  'github_repositories',
  'github_sync_jobs',
  'github_webhook_events',
  'portfolio_integrations',
  'portfolio_verifications',
  'portfolio_publication_records',
  'audit_logs',
  'notifications',
  'background_job_records',
] as const;

export function buildAppRoleSetupSql(): string {
  return `
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'devvault_app') THEN
    CREATE ROLE devvault_app NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE;
  END IF;
END
$$;
GRANT USAGE ON SCHEMA public TO devvault_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO devvault_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO devvault_app;
`.trim();
}

export function buildRlsPoliciesSql(): string {
  const statements = TENANT_SCOPED_TABLES.map((table) => {
    const policyName = `${table}_tenant_isolation`;
    return `
ALTER TABLE "${table}" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "${table}" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "${policyName}" ON "${table}";
CREATE POLICY "${policyName}" ON "${table}"
  USING ("workspace_id" = NULLIF(current_setting('app.current_workspace_id', true), '')::uuid)
  WITH CHECK ("workspace_id" = NULLIF(current_setting('app.current_workspace_id', true), '')::uuid);
`.trim();
  });

  return statements.join('\n\n');
}
