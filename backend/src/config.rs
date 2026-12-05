use std::env;
use std::path::PathBuf;

#[derive(Clone, Debug)]
pub struct Config {
    pub database_url: String,
    pub bind_addr: String,
    pub jwt_secret: String,
    pub media_dir: PathBuf,
    pub apple_client_id: Option<String>,
    pub google_client_id: Option<String>,
}

impl Config {
    pub fn from_env() -> Result<Self, String> {
        let database_url = env::var("DATABASE_URL")
            .map_err(|_| "DATABASE_URL must be set".to_string())?;
        let bind_addr = env::var("BIND_ADDR").unwrap_or_else(|_| "0.0.0.0:3000".to_string());
        let jwt_secret = env::var("JWT_SECRET")
            .map_err(|_| "JWT_SECRET must be set".to_string())?;
        if jwt_secret.len() < 32 {
            return Err("JWT_SECRET must be at least 32 characters long".to_string());
        }
        let media_dir = PathBuf::from(
            env::var("MEDIA_DIR").unwrap_or_else(|_| "./media_data".to_string()),
        );
        let apple_client_id = env::var("APPLE_CLIENT_ID")
            .ok()
            .filter(|v| !v.trim().is_empty());
        let google_client_id = env::var("GOOGLE_CLIENT_ID")
            .ok()
            .filter(|v| !v.trim().is_empty());

        Ok(Self {
            database_url,
            bind_addr,
            jwt_secret,
            media_dir,
            apple_client_id,
            google_client_id,
        })
    }
}
