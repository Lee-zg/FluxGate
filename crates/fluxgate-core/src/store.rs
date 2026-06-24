use chrono::{DateTime, Utc};
use directories::ProjectDirs;
use rusqlite::{params, Connection, OptionalExtension};
use std::{fs, path::PathBuf, str::FromStr};

use crate::{
    crypto::{decrypt_secret, encrypt_secret, generate_salt},
    models::{
        mask_secret, validate_api_key, validate_base_url, validate_key_name,
        validate_master_password, validate_project_name, DecryptedSecret, ManagedApp, Project,
        SecretKeyInput, SecretKeyRecord, SecretKeyUpdateInput,
    },
    FluxGateError, Result,
};

const APP_QUALIFIER: &str = "dev";
const APP_ORGANIZATION: &str = "FluxGate";
const APP_NAME: &str = "FluxGate";
const MASTER_SALT_KEY: &str = "master_salt";
const ENCRYPTION_ENABLED_KEY: &str = "encryption_enabled";
const DEFAULT_KEY_PRIORITY: i64 = 100;
const DEFAULT_KEY_WEIGHT: i64 = 1;

pub fn default_database_path() -> Result<PathBuf> {
    let project_dirs = ProjectDirs::from(APP_QUALIFIER, APP_ORGANIZATION, APP_NAME)
        .ok_or_else(|| FluxGateError::DirectoryUnavailable("无法定位用户数据目录".to_string()))?;

    Ok(project_dirs.data_local_dir().join("fluxgate.sqlite"))
}

pub struct SqliteSecretStore {
    conn: Connection,
    pub db_path: PathBuf,
}

impl SqliteSecretStore {
    pub fn open_default() -> Result<Self> {
        Self::open(default_database_path()?)
    }

    pub fn open(db_path: PathBuf) -> Result<Self> {
        if let Some(parent) = db_path.parent() {
            fs::create_dir_all(parent)?;
        }

        let conn = Connection::open(&db_path)?;
        conn.pragma_update(None, "foreign_keys", "ON")?;
        let store = Self { conn, db_path };
        store.migrate()?;
        Ok(store)
    }

    pub fn list_projects(&self) -> Result<Vec<Project>> {
        let mut statement = self.conn.prepare(
            "SELECT id, name, created_at, updated_at FROM projects ORDER BY lower(name) ASC",
        )?;
        let rows = statement.query_map([], project_from_row)?;

        collect_rows(rows)
    }

    pub fn create_project(&self, name: &str) -> Result<Project> {
        let project_name = validate_project_name(name)?;
        let now = Utc::now();
        self.conn.execute(
            "INSERT INTO projects (name, created_at, updated_at)
             VALUES (?1, ?2, ?3)
             ON CONFLICT(name) DO UPDATE SET updated_at = excluded.updated_at",
            params![&project_name, now.to_rfc3339(), now.to_rfc3339()],
        )?;

        self.find_project(&project_name)?
            .ok_or_else(|| FluxGateError::ProjectNotFound(project_name))
    }

    pub fn list_keys(&self, project_name: &str, app: ManagedApp) -> Result<Vec<SecretKeyRecord>> {
        let project_name = validate_project_name(project_name)?;
        let Some(project) = self.find_project(&project_name)? else {
            return Ok(Vec::new());
        };

        let mut statement = self.conn.prepare(
            "SELECT
                k.id, k.project_id, p.name, k.app, k.name, k.key_preview, k.base_url,
                k.enabled, k.priority, k.weight, k.current, k.created_at, k.updated_at
             FROM secret_keys k
             INNER JOIN projects p ON p.id = k.project_id
             WHERE k.project_id = ?1 AND k.app = ?2
             ORDER BY k.current DESC, k.priority ASC, lower(k.name) ASC",
        )?;
        let rows = statement.query_map(params![project.id, app.as_str()], |row| {
            secret_record_from_row(row)
        })?;

        collect_rows(rows)
    }

    pub fn add_key(&self, input: SecretKeyInput) -> Result<SecretKeyRecord> {
        validate_master_password(&input.master_password)?;
        let project_name = validate_project_name(&input.project_name)?;
        let key_name = validate_key_name(&input.name)?;
        let api_key = validate_api_key(&input.api_key)?;
        let base_url = validate_base_url(&input.base_url)?;
        let priority = normalize_positive(input.priority, DEFAULT_KEY_PRIORITY);
        let weight = normalize_positive(input.weight, DEFAULT_KEY_WEIGHT);

        let project = self.create_project(&project_name)?;
        if self
            .find_key_id(project.id, input.app, &key_name)?
            .is_some()
        {
            return Err(FluxGateError::DuplicateKey(key_name));
        }

        let salt = self.get_or_create_master_salt()?;
        let encrypted = encrypt_secret(&input.master_password, &api_key, &salt)?;
        let now = Utc::now();

        self.conn.execute(
            "INSERT INTO secret_keys (
                project_id, app, name, key_preview, base_url, enabled, priority, weight,
                current, encrypted_key, nonce, created_at, updated_at
             )
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 0, ?9, ?10, ?11, ?12)",
            params![
                project.id,
                input.app.as_str(),
                &key_name,
                mask_secret(&api_key),
                &base_url,
                bool_to_i64(input.enabled),
                priority,
                weight,
                &encrypted.ciphertext,
                &encrypted.nonce,
                now.to_rfc3339(),
                now.to_rfc3339()
            ],
        )?;

        self.find_key_record(project.id, input.app, &key_name)?
            .ok_or_else(|| FluxGateError::KeyNotFound(key_name))
    }

    pub fn update_key(&self, input: SecretKeyUpdateInput) -> Result<SecretKeyRecord> {
        validate_master_password(&input.master_password)?;
        let project_name = validate_project_name(&input.project_name)?;
        let original_name = validate_key_name(&input.original_name)?;
        let key_name = validate_key_name(&input.name)?;
        let base_url = validate_base_url(&input.base_url)?;
        let priority = normalize_positive(input.priority, DEFAULT_KEY_PRIORITY);
        let weight = normalize_positive(input.weight, DEFAULT_KEY_WEIGHT);
        let project = self
            .find_project(&project_name)?
            .ok_or_else(|| FluxGateError::ProjectNotFound(project_name.clone()))?;
        let key_id = self
            .find_key_id(project.id, input.app, &original_name)?
            .ok_or_else(|| FluxGateError::KeyNotFound(original_name.clone()))?;

        if key_name != original_name
            && self
                .find_key_id(project.id, input.app, &key_name)?
                .is_some()
        {
            return Err(FluxGateError::DuplicateKey(key_name));
        }

        let now = Utc::now().to_rfc3339();
        if let Some(next_api_key) = input.api_key {
            let api_key = validate_api_key(&next_api_key)?;
            let salt = self.get_or_create_master_salt()?;
            let encrypted = encrypt_secret(&input.master_password, &api_key, &salt)?;
            self.conn.execute(
                "UPDATE secret_keys
                 SET name = ?2, key_preview = ?3, base_url = ?4, enabled = ?5,
                     priority = ?6, weight = ?7, encrypted_key = ?8, nonce = ?9, updated_at = ?10
                 WHERE id = ?1",
                params![
                    key_id,
                    &key_name,
                    mask_secret(&api_key),
                    &base_url,
                    bool_to_i64(input.enabled),
                    priority,
                    weight,
                    &encrypted.ciphertext,
                    &encrypted.nonce,
                    &now
                ],
            )?;
        } else {
            self.conn.execute(
                "UPDATE secret_keys
                 SET name = ?2, base_url = ?3, enabled = ?4,
                     priority = ?5, weight = ?6, updated_at = ?7
                 WHERE id = ?1",
                params![
                    key_id,
                    &key_name,
                    &base_url,
                    bool_to_i64(input.enabled),
                    priority,
                    weight,
                    &now
                ],
            )?;
        }

        self.find_key_record(project.id, input.app, &key_name)?
            .ok_or_else(|| FluxGateError::KeyNotFound(key_name))
    }

    pub fn decrypt_key(
        &self,
        project_name: &str,
        app: ManagedApp,
        key_name: &str,
        master_password: &str,
    ) -> Result<DecryptedSecret> {
        validate_master_password(master_password)?;
        let project_name = validate_project_name(project_name)?;
        let key_name = validate_key_name(key_name)?;
        let project = self
            .find_project(&project_name)?
            .ok_or_else(|| FluxGateError::ProjectNotFound(project_name.clone()))?;
        let salt = self
            .get_master_salt()?
            .ok_or(FluxGateError::DecryptionFailed)?;

        let row = self
            .conn
            .query_row(
                "SELECT id, base_url, encrypted_key, nonce
                 FROM secret_keys
                 WHERE project_id = ?1 AND app = ?2 AND name = ?3 AND enabled = 1",
                params![project.id, app.as_str(), key_name],
                |row| {
                    Ok((
                        row.get::<_, i64>(0)?,
                        row.get::<_, String>(1)?,
                        row.get::<_, Vec<u8>>(2)?,
                        row.get::<_, Vec<u8>>(3)?,
                    ))
                },
            )
            .optional()?
            .ok_or_else(|| FluxGateError::KeyNotFound(key_name.clone()))?;

        let api_key = decrypt_secret(master_password, &row.2, &row.3, &salt)?;
        Ok(DecryptedSecret {
            id: row.0,
            project_name,
            app,
            name: key_name,
            api_key,
            base_url: row.1,
        })
    }

    pub fn mark_current(&self, key_id: i64, project_name: &str, app: ManagedApp) -> Result<()> {
        let project_name = validate_project_name(project_name)?;
        let project = self
            .find_project(&project_name)?
            .ok_or_else(|| FluxGateError::ProjectNotFound(project_name.clone()))?;
        let now = Utc::now().to_rfc3339();
        let transaction = self.conn.unchecked_transaction()?;

        transaction.execute(
            "UPDATE secret_keys
             SET current = 0, updated_at = ?3
             WHERE project_id = ?1 AND app = ?2",
            params![project.id, app.as_str(), &now],
        )?;
        let changed = transaction.execute(
            "UPDATE secret_keys
             SET current = 1, updated_at = ?2
             WHERE id = ?1 AND project_id = ?3 AND app = ?4",
            params![key_id, &now, project.id, app.as_str()],
        )?;
        if changed == 0 {
            return Err(FluxGateError::KeyNotFound(key_id.to_string()));
        }

        transaction.commit()?;
        Ok(())
    }

    pub fn encryption_enabled(&self) -> Result<bool> {
        Ok(self
            .get_app_state(ENCRYPTION_ENABLED_KEY)?
            .map(|value| value == b"1")
            .unwrap_or(false))
    }

    pub fn set_encryption_enabled(&self, enabled: bool) -> Result<()> {
        self.set_app_state(ENCRYPTION_ENABLED_KEY, if enabled { b"1" } else { b"0" })
    }

    fn migrate(&self) -> Result<()> {
        self.conn.execute_batch(
            "
            CREATE TABLE IF NOT EXISTS app_state (
              key TEXT PRIMARY KEY,
              value BLOB NOT NULL
            );

            CREATE TABLE IF NOT EXISTS projects (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              name TEXT NOT NULL UNIQUE,
              created_at TEXT NOT NULL,
              updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS secret_keys (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              project_id INTEGER NOT NULL,
              app TEXT NOT NULL,
              name TEXT NOT NULL,
              key_preview TEXT NOT NULL,
              base_url TEXT NOT NULL,
              enabled INTEGER NOT NULL DEFAULT 1,
              priority INTEGER NOT NULL DEFAULT 100,
              weight INTEGER NOT NULL DEFAULT 1,
              current INTEGER NOT NULL DEFAULT 0,
              encrypted_key BLOB NOT NULL,
              nonce BLOB NOT NULL,
              created_at TEXT NOT NULL,
              updated_at TEXT NOT NULL,
              UNIQUE(project_id, app, name),
              FOREIGN KEY(project_id) REFERENCES projects(id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_secret_keys_project_app
              ON secret_keys(project_id, app, current, priority);
            ",
        )?;

        Ok(())
    }

    fn get_or_create_master_salt(&self) -> Result<Vec<u8>> {
        if let Some(salt) = self.get_master_salt()? {
            return Ok(salt);
        }

        let salt = generate_salt().to_vec();
        self.conn.execute(
            "INSERT INTO app_state (key, value) VALUES (?1, ?2)",
            params![MASTER_SALT_KEY, salt],
        )?;
        Ok(salt)
    }

    fn get_master_salt(&self) -> Result<Option<Vec<u8>>> {
        Ok(self
            .conn
            .query_row(
                "SELECT value FROM app_state WHERE key = ?1",
                params![MASTER_SALT_KEY],
                |row| row.get::<_, Vec<u8>>(0),
            )
            .optional()?)
    }

    fn get_app_state(&self, key: &str) -> Result<Option<Vec<u8>>> {
        Ok(self
            .conn
            .query_row(
                "SELECT value FROM app_state WHERE key = ?1",
                params![key],
                |row| row.get::<_, Vec<u8>>(0),
            )
            .optional()?)
    }

    fn set_app_state(&self, key: &str, value: &[u8]) -> Result<()> {
        self.conn.execute(
            "INSERT INTO app_state (key, value)
             VALUES (?1, ?2)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            params![key, value],
        )?;
        Ok(())
    }

    fn find_project(&self, name: &str) -> Result<Option<Project>> {
        let project = self
            .conn
            .query_row(
                "SELECT id, name, created_at, updated_at FROM projects WHERE name = ?1",
                params![name],
                project_from_row,
            )
            .optional()?;

        Ok(project)
    }

    fn find_key_id(&self, project_id: i64, app: ManagedApp, key_name: &str) -> Result<Option<i64>> {
        Ok(self
            .conn
            .query_row(
                "SELECT id FROM secret_keys WHERE project_id = ?1 AND app = ?2 AND name = ?3",
                params![project_id, app.as_str(), key_name],
                |row| row.get::<_, i64>(0),
            )
            .optional()?)
    }

    fn find_key_record(
        &self,
        project_id: i64,
        app: ManagedApp,
        key_name: &str,
    ) -> Result<Option<SecretKeyRecord>> {
        Ok(self
            .conn
            .query_row(
                "SELECT
                    k.id, k.project_id, p.name, k.app, k.name, k.key_preview, k.base_url,
                    k.enabled, k.priority, k.weight, k.current, k.created_at, k.updated_at
                 FROM secret_keys k
                 INNER JOIN projects p ON p.id = k.project_id
                 WHERE k.project_id = ?1 AND k.app = ?2 AND k.name = ?3",
                params![project_id, app.as_str(), key_name],
                secret_record_from_row,
            )
            .optional()?)
    }
}

fn project_from_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<Project> {
    Ok(Project {
        id: row.get(0)?,
        name: row.get(1)?,
        created_at: parse_datetime(row.get::<_, String>(2)?),
        updated_at: parse_datetime(row.get::<_, String>(3)?),
    })
}

fn secret_record_from_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<SecretKeyRecord> {
    let app_value: String = row.get(3)?;
    Ok(SecretKeyRecord {
        id: row.get(0)?,
        project_id: row.get(1)?,
        project_name: row.get(2)?,
        app: ManagedApp::from_str(&app_value).map_err(|error| {
            rusqlite::Error::FromSqlConversionFailure(
                3,
                rusqlite::types::Type::Text,
                Box::new(error),
            )
        })?,
        name: row.get(4)?,
        masked_key: row.get(5)?,
        base_url: row.get(6)?,
        enabled: row.get::<_, i64>(7)? == 1,
        priority: row.get(8)?,
        weight: row.get(9)?,
        current: row.get::<_, i64>(10)? == 1,
        created_at: parse_datetime(row.get::<_, String>(11)?),
        updated_at: parse_datetime(row.get::<_, String>(12)?),
    })
}

fn parse_datetime(value: String) -> DateTime<Utc> {
    DateTime::parse_from_rfc3339(&value)
        .map(|datetime| datetime.with_timezone(&Utc))
        .unwrap_or_else(|_| Utc::now())
}

fn bool_to_i64(value: bool) -> i64 {
    if value {
        1
    } else {
        0
    }
}

fn normalize_positive(value: i64, default_value: i64) -> i64 {
    if value > 0 {
        value
    } else {
        default_value
    }
}

fn collect_rows<T, F>(rows: rusqlite::MappedRows<'_, F>) -> Result<Vec<T>>
where
    F: FnMut(&rusqlite::Row<'_>) -> rusqlite::Result<T>,
{
    let mut values = Vec::new();
    for row in rows {
        values.push(row?);
    }
    Ok(values)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn open_temp_store() -> SqliteSecretStore {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("fluxgate.sqlite");
        let store = SqliteSecretStore::open(path).unwrap();
        std::mem::forget(dir);
        store
    }

    #[test]
    fn add_and_list_key_with_masked_preview() {
        let store = open_temp_store();

        store
            .add_key(SecretKeyInput {
                project_name: "demo".to_string(),
                app: ManagedApp::Codex,
                name: "main".to_string(),
                api_key: "sk-test-secret-value".to_string(),
                base_url: "https://api.openai.com/v1".to_string(),
                master_password: "password-123".to_string(),
                enabled: true,
                priority: 1,
                weight: 1,
            })
            .unwrap();

        let keys = store.list_keys("demo", ManagedApp::Codex).unwrap();
        assert_eq!(keys.len(), 1);
        assert_ne!(keys[0].masked_key, "sk-test-secret-value");
    }

    #[test]
    fn duplicate_key_name_is_rejected() {
        let store = open_temp_store();
        let input = SecretKeyInput {
            project_name: "demo".to_string(),
            app: ManagedApp::Codex,
            name: "main".to_string(),
            api_key: "sk-test-secret-value".to_string(),
            base_url: "https://api.openai.com/v1".to_string(),
            master_password: "password-123".to_string(),
            enabled: true,
            priority: 1,
            weight: 1,
        };

        store.add_key(input.clone()).unwrap();
        let result = store.add_key(input);
        assert!(matches!(result, Err(FluxGateError::DuplicateKey(_))));
    }
}
