import sqlMigrationRaw from '../../supabase/migrations/001_init_it_ops_log.sql?raw';
import sqlAssetsMigrationRaw from '../../supabase/migrations/002_assets_module.sql?raw';
import sqlRealtimeMigrationRaw from '../../supabase/migrations/003_realtime_and_hardening.sql?raw';
import sqlMasterDataMigrationRaw from '../../supabase/migrations/004_master_data_categories_divisions.sql?raw';
import sqlUsernameAuthMigrationRaw from '../../supabase/migrations/005_username_auth_and_password_reset.sql?raw';
import sqlSettingsAuditMigrationRaw from '../../supabase/migrations/006_app_settings_and_audit_logs.sql?raw';

export const SUPABASE_SQL_MIGRATION = sqlMigrationRaw;
export const SUPABASE_ASSETS_SQL_MIGRATION = sqlAssetsMigrationRaw;
export const SUPABASE_REALTIME_HARDENING_SQL_MIGRATION = sqlRealtimeMigrationRaw;
export const SUPABASE_MASTER_DATA_SQL_MIGRATION = sqlMasterDataMigrationRaw;
export const SUPABASE_USERNAME_AUTH_SQL_MIGRATION = sqlUsernameAuthMigrationRaw;
export const SUPABASE_SETTINGS_AUDIT_SQL_MIGRATION = sqlSettingsAuditMigrationRaw;
