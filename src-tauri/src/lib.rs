use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::{fs, io, path::{Path, PathBuf}, time::SystemTime};
use tauri::Manager;
use walkdir::WalkDir;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct SyncProfile { id: String, name: String, source: String, destination: String, exclusions: Vec<String> }
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct PreviewItem { relative_path: String, action: String, size: u64 }
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct LogEntry { at: String, profile: String, source: String, destination: String, copied: usize, updated: usize, skipped: usize, errors: usize, log_path: String }
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct SyncResult { copied: usize, updated: usize, skipped: usize, errors: Vec<String>, log_path: String }

fn app_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}
fn profiles_file(app: &tauri::AppHandle) -> Result<PathBuf, String> { Ok(app_dir(app)?.join("profiles.json")) }
fn logs_file(app: &tauri::AppHandle) -> Result<PathBuf, String> { Ok(app_dir(app)?.join("history.json")) }
fn load_json<T: for<'de> Deserialize<'de> + Default>(path: PathBuf) -> Result<T, String> {
    if !path.exists() { return Ok(T::default()); }
    let s = fs::read_to_string(path).map_err(|e| e.to_string())?;
    serde_json::from_str(&s).map_err(|e| e.to_string())
}
fn excluded(rel: &Path, exclusions: &[String]) -> bool {
    rel.components().any(|c| {
        let part = c.as_os_str().to_string_lossy();
        exclusions.iter().any(|x| !x.trim().is_empty() && part.eq_ignore_ascii_case(x.trim()))
    })
}
fn validate(profile: &SyncProfile) -> Result<(PathBuf, PathBuf), String> {
    if profile.source.trim().is_empty() || profile.destination.trim().is_empty() { return Err("Folder sumber dan tujuan wajib dipilih.".into()); }
    let src = PathBuf::from(&profile.source);
    let dst = PathBuf::from(&profile.destination);
    if !src.is_dir() { return Err("Folder sumber tidak ditemukan atau bukan direktori.".into()); }
    if src == dst { return Err("Folder sumber dan tujuan tidak boleh sama.".into()); }
    if dst.starts_with(&src) { return Err("Folder tujuan tidak boleh berada di dalam folder sumber.".into()); }
    Ok((src, dst))
}
fn scan(profile: &SyncProfile) -> Result<Vec<PreviewItem>, String> {
    let (src, dst) = validate(profile)?;
    let mut items = Vec::new();
    for entry in WalkDir::new(&src).follow_links(false).into_iter().filter_map(Result::ok) {
        if !entry.file_type().is_file() { continue; }
        let rel = entry.path().strip_prefix(&src).map_err(|e| e.to_string())?;
        if excluded(rel, &profile.exclusions) { continue; }
        let target = dst.join(rel);
        let meta = entry.metadata().map_err(|e| e.to_string())?;
        let action = if !target.exists() { Some("copy") } else {
            let target_meta = fs::metadata(&target).map_err(|e| e.to_string())?;
            let src_modified = meta.modified().unwrap_or(SystemTime::UNIX_EPOCH);
            let dst_modified = target_meta.modified().unwrap_or(SystemTime::UNIX_EPOCH);
            if !target_meta.is_file() || meta.len() != target_meta.len() || src_modified > dst_modified { Some("update") } else { None }
        };
        if let Some(action) = action {
            items.push(PreviewItem { relative_path: rel.to_string_lossy().replace('\\', "/"), action: action.into(), size: meta.len() });
        }
    }
    items.sort_by(|a,b| a.relative_path.to_lowercase().cmp(&b.relative_path.to_lowercase()));
    Ok(items)
}

#[tauri::command]
fn load_profiles(app: tauri::AppHandle) -> Result<Vec<SyncProfile>, String> { load_json(profiles_file(&app)?) }
#[tauri::command]
fn save_profiles(app: tauri::AppHandle, profiles: Vec<SyncProfile>) -> Result<(), String> {
    let path = profiles_file(&app)?;
    let data = serde_json::to_vec_pretty(&profiles).map_err(|e| e.to_string())?;
    fs::write(path, data).map_err(|e| e.to_string())
}
#[tauri::command]
fn load_logs(app: tauri::AppHandle) -> Result<Vec<LogEntry>, String> { load_json(logs_file(&app)?) }
#[tauri::command]
fn preview_sync(profile: SyncProfile) -> Result<Vec<PreviewItem>, String> { scan(&profile) }

#[tauri::command]
fn run_sync(app: tauri::AppHandle, profile: SyncProfile) -> Result<SyncResult, String> {
    let (src, dst) = validate(&profile)?;
    let plan = scan(&profile)?;
    let mut copied = 0usize; let mut updated = 0usize; let mut skipped = 0usize; let mut errors: Vec<String> = Vec::new();
    let mut log_lines = vec![format!("Folder Sync Pro - {}", Utc::now().to_rfc3339()), format!("Source: {}", src.display()), format!("Destination: {}", dst.display()), "Mode: COPY/UPDATE (no destination deletion)".into()];
    for item in plan {
        let from = src.join(&item.relative_path);
        let to = dst.join(&item.relative_path);
        let action = item.action.clone();
        let operation = (|| -> io::Result<()> {
            if let Some(parent) = to.parent() { fs::create_dir_all(parent)?; }
            fs::copy(&from, &to)?;
            Ok(())
        })();
        match operation {
            Ok(()) => { if action == "copy" { copied += 1; } else { updated += 1; } log_lines.push(format!("{} | {} | OK", action.to_uppercase(), item.relative_path)); }
            Err(e) => { errors.push(format!("{}: {}", item.relative_path, e)); log_lines.push(format!("ERROR | {} | {}", item.relative_path, e)); }
        }
    }
    let dir = app_dir(&app)?;
    let log_path = dir.join(format!("sync-{}.log", Utc::now().format("%Y%m%d-%H%M%S")));
    fs::write(&log_path, log_lines.join("\n")).map_err(|e| e.to_string())?;
    let entry = LogEntry { at: Utc::now().to_rfc3339(), profile: profile.name.clone(), source: profile.source.clone(), destination: profile.destination.clone(), copied, updated, skipped, errors: errors.len(), log_path: log_path.to_string_lossy().to_string() };
    let mut history: Vec<LogEntry> = load_json(logs_file(&app)?)?;
    history.push(entry);
    if history.len() > 200 { history.drain(0..history.len()-200); }
    fs::write(logs_file(&app)?, serde_json::to_vec_pretty(&history).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
    Ok(SyncResult { copied, updated, skipped, errors, log_path: log_path.to_string_lossy().to_string() })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![load_profiles, save_profiles, load_logs, preview_sync, run_sync])
        .run(tauri::generate_context!())
        .expect("error while running Folder Sync Pro");
}