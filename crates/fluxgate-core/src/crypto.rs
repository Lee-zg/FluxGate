use aes_gcm::{
    aead::{Aead, KeyInit},
    Aes256Gcm, Nonce,
};
use argon2::Argon2;
use rand::{rngs::OsRng, RngCore};

use crate::{FluxGateError, Result};

pub const MASTER_SALT_LEN: usize = 16;
const KEY_LEN: usize = 32;
const NONCE_LEN: usize = 12;

#[derive(Clone, Debug)]
pub struct EncryptedSecret {
    pub ciphertext: Vec<u8>,
    pub nonce: Vec<u8>,
}

pub fn generate_salt() -> [u8; MASTER_SALT_LEN] {
    let mut salt = [0u8; MASTER_SALT_LEN];
    OsRng.fill_bytes(&mut salt);
    salt
}

pub fn encrypt_secret(
    master_password: &str,
    plaintext: &str,
    salt: &[u8],
) -> Result<EncryptedSecret> {
    let cipher = build_cipher(master_password, salt)?;
    let mut nonce = [0u8; NONCE_LEN];
    OsRng.fill_bytes(&mut nonce);

    let ciphertext = cipher
        .encrypt(Nonce::from_slice(&nonce), plaintext.as_bytes())
        .map_err(|_| FluxGateError::EncryptionFailed)?;

    Ok(EncryptedSecret {
        ciphertext,
        nonce: nonce.to_vec(),
    })
}

pub fn decrypt_secret(
    master_password: &str,
    ciphertext: &[u8],
    nonce: &[u8],
    salt: &[u8],
) -> Result<String> {
    if nonce.len() != NONCE_LEN {
        return Err(FluxGateError::DecryptionFailed);
    }

    let cipher = build_cipher(master_password, salt)?;
    let plaintext = cipher
        .decrypt(Nonce::from_slice(nonce), ciphertext)
        .map_err(|_| FluxGateError::DecryptionFailed)?;

    String::from_utf8(plaintext).map_err(|_| FluxGateError::DecryptionFailed)
}

fn build_cipher(master_password: &str, salt: &[u8]) -> Result<Aes256Gcm> {
    if salt.len() != MASTER_SALT_LEN {
        return Err(FluxGateError::EncryptionFailed);
    }

    let mut key = [0u8; KEY_LEN];
    // 主密码只用于派生内存密钥，不会写入数据库或日志。
    Argon2::default()
        .hash_password_into(master_password.as_bytes(), salt, &mut key)
        .map_err(|_| FluxGateError::EncryptionFailed)?;

    Aes256Gcm::new_from_slice(&key).map_err(|_| FluxGateError::EncryptionFailed)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn encrypt_and_decrypt_secret() {
        let salt = generate_salt();
        let encrypted = encrypt_secret("password-123", "sk-test-value", &salt).unwrap();
        let decrypted = decrypt_secret(
            "password-123",
            &encrypted.ciphertext,
            &encrypted.nonce,
            &salt,
        )
        .unwrap();

        assert_eq!(decrypted, "sk-test-value");
    }

    #[test]
    fn decrypt_fails_with_wrong_password() {
        let salt = generate_salt();
        let encrypted = encrypt_secret("password-123", "sk-test-value", &salt).unwrap();
        let result = decrypt_secret(
            "password-456",
            &encrypted.ciphertext,
            &encrypted.nonce,
            &salt,
        );

        assert!(matches!(result, Err(FluxGateError::DecryptionFailed)));
    }
}
