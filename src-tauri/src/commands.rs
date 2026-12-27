use std::path::PathBuf;
use std::sync::Mutex;

use serde::Serialize;
use tauri::{AppHandle, Manager, State};

use crate::entry;
use crate::media;
use crate::pdf;
use crate::store::{NotebookMeta, SearchResult, Store, TodoItem};

pub struct AppState {
    pub store: Mutex<Store>,
}

#[derive(Debug, Clone, Serialize)]
pub struct EntryPayload {
    pub date: String,
    pub content: String,
    pub exists: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct EntryMeta {
    pub date: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct MediaPayload {
    pub reference: String,
    pub filename: String,
}

fn default_data_dir(app: &AppHandle) -> PathBuf {
    app.path()
        .app_data_dir()
        .unwrap_or_else(|_| PathBuf::from("."))
}

pub fn init_state(app: &AppHandle) -> std::io::Result<AppState> {
    let root = default_data_dir(app);
    let store = Store::new(root);
    store.init()?;
    Ok(AppState {
        store: Mutex::new(store),
    })
}

fn with_store<T>(
    state: &State<'_, AppState>,
    f: impl FnOnce(&Store) -> Result<T, String>,
) -> Result<T, String> {
    let store = state.store.lock().map_err(|e| e.to_string())?;
    f(&store)
}

#[tauri::command]
pub fn today_date() -> String {
    entry::today_local()
        .format(entry::DATE_FORMAT)
        .to_string()
}

#[tauri::command]
pub fn data_dir(app: AppHandle) -> String {
    default_data_dir(&app).to_string_lossy().into_owned()
}

#[tauri::command(async)]
pub fn list_todos(state: State<'_, AppState>) -> Result<Vec<TodoItem>, String> {
    with_store(&state, |s| s.list_todos().map_err(|e| e.to_string()))
}

#[tauri::command(async)]
pub fn add_todo(state: State<'_, AppState>, text: String) -> Result<TodoItem, String> {
    with_store(&state, |s| s.add_todo(&text).map_err(|e| e.to_string()))
}

#[tauri::command(async)]
pub fn delete_todo(state: State<'_, AppState>, id: String) -> Result<Vec<TodoItem>, String> {
    with_store(&state, |s| s.delete_todo(&id).map_err(|e| e.to_string()))
}

#[tauri::command(async)]
pub fn delete_completed_todos(state: State<'_, AppState>) -> Result<Vec<TodoItem>, String> {
    with_store(&state, |s| {
        s.delete_completed_todos().map_err(|e| e.to_string())
    })
}

#[tauri::command(async)]
pub fn set_todo_done(
    state: State<'_, AppState>,
    id: String,
    done: bool,
    date: Option<String>,
) -> Result<Vec<TodoItem>, String> {
    with_store(&state, |s| {
        s.set_todo_done(&id, done, date.as_deref())
            .map_err(|e| e.to_string())
    })
}

#[tauri::command]
pub fn open_external(app: AppHandle, url: String) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;
    app.opener()
        .open_url(&url, None::<&str>)
        .map_err(|e| e.to_string())
}

#[tauri::command(async)]
pub fn list_notebooks(state: State<'_, AppState>) -> Result<Vec<NotebookMeta>, String> {
    with_store(&state, |s| s.list_notebooks().map_err(|e| e.to_string()))
}

#[tauri::command(async)]
pub fn create_notebook(
    state: State<'_, AppState>,
    name: String,
    cover: String,
    emoji: Option<String>,
) -> Result<NotebookMeta, String> {
    with_store(&state, |s| {
        s.create_notebook(&name, &cover, emoji.as_deref())
            .map_err(|e| e.to_string())
    })
}

#[tauri::command(async)]
pub fn set_notebook_emoji(
    state: State<'_, AppState>,
    id: String,
    emoji: Option<String>,
) -> Result<NotebookMeta, String> {
    with_store(&state, |s| {
        s.set_notebook_emoji(&id, emoji.as_deref())
            .map_err(|e| e.to_string())
    })
}

#[tauri::command(async)]
pub fn rename_notebook(
    state: State<'_, AppState>,
    id: String,
    name: String,
) -> Result<NotebookMeta, String> {
    with_store(&state, |s| {
        s.rename_notebook(&id, &name).map_err(|e| e.to_string())
    })
}

#[tauri::command(async)]
pub fn set_notebook_cover(
    state: State<'_, AppState>,
    id: String,
    cover: String,
) -> Result<NotebookMeta, String> {
    with_store(&state, |s| {
        s.set_notebook_cover(&id, &cover).map_err(|e| e.to_string())
    })
}

#[derive(Debug, Clone, Serialize)]
pub struct BootstrapPayload {
    pub today: String,
    pub active_notebook: String,
    pub notebooks: Vec<NotebookMeta>,
    pub dates: Vec<String>,
    pub entry: EntryPayload,
}

#[tauri::command(async)]
pub fn bootstrap(
    state: State<'_, AppState>,
    last_notebook: Option<String>,
) -> Result<BootstrapPayload, String> {
    let today = entry::today_local()
        .format(entry::DATE_FORMAT)
        .to_string();
    with_store(&state, |s| {
        let notebooks = s.list_notebooks().map_err(|e| e.to_string())?;
        let active = match last_notebook {
            Some(id) if notebooks.iter().any(|n| n.id == id) => id,
            _ => notebooks
                .first()
                .map(|n| n.id.clone())
                .ok_or_else(|| "no notebooks".to_string())?,
        };
        let date = entry::parse_date(&today).map_err(|e| e.to_string())?;
        let dates = s
            .list_dates(&active)
            .map_err(|e| e.to_string())?
            .into_iter()
            .map(|d| d.format(entry::DATE_FORMAT).to_string())
            .collect();
        let content = s.read_entry(&active, &date).map_err(|e| e.to_string())?;
        Ok(BootstrapPayload {
            entry: EntryPayload {
                date: today.clone(),
                exists: content.is_some(),
                content: content.unwrap_or_default(),
            },
            today,
            active_notebook: active,
            notebooks,
            dates,
        })
    })
}

#[tauri::command(async)]
pub fn get_entry(
    state: State<'_, AppState>,
    notebook: String,
    date: String,
) -> Result<EntryPayload, String> {
    let date = entry::parse_date(&date).map_err(|e| e.to_string())?;
    with_store(&state, |s| {
        let existing = s.read_entry(&notebook, &date).map_err(|e| e.to_string())?;
        let (content, exists) = match existing {
            Some(c) => (c, true),
            None => (String::new(), false),
        };
        Ok(EntryPayload {
            date: date.format(entry::DATE_FORMAT).to_string(),
            exists,
            content,
        })
    })
}

#[tauri::command(async)]
pub fn save_entry(
    state: State<'_, AppState>,
    notebook: String,
    date: String,
    content: String,
) -> Result<EntryPayload, String> {
    let date = entry::parse_date(&date).map_err(|e| e.to_string())?;
    with_store(&state, |s| {
        s.save_entry(&notebook, &date, &content)
            .map_err(|e| e.to_string())?;
        Ok(EntryPayload {
            date: date.format(entry::DATE_FORMAT).to_string(),
            exists: true,
            content,
        })
    })
}

#[tauri::command(async)]
pub fn delete_entry(
    state: State<'_, AppState>,
    notebook: String,
    date: String,
) -> Result<bool, String> {
    let date = entry::parse_date(&date).map_err(|e| e.to_string())?;
    with_store(&state, |s| {
        s.delete_entry(&notebook, &date).map_err(|e| e.to_string())
    })
}

#[tauri::command(async)]
pub fn list_entries(
    state: State<'_, AppState>,
    notebook: String,
) -> Result<Vec<EntryMeta>, String> {
    with_store(&state, |s| {
        let dates = s.list_dates(&notebook).map_err(|e| e.to_string())?;
        Ok(dates
            .into_iter()
            .map(|d| EntryMeta {
                date: d.format(entry::DATE_FORMAT).to_string(),
            })
            .collect())
    })
}

#[tauri::command(async)]
pub fn save_media(
    state: State<'_, AppState>,
    notebook: String,
    bytes: Vec<u8>,
    ext: Option<String>,
) -> Result<MediaPayload, String> {
    with_store(&state, |s| {
        let filename = s
            .store_media(&notebook, &bytes, ext.as_deref())
            .map_err(|e| e.to_string())?;
        let reference = media::media_relative_path(&filename);
        Ok(MediaPayload { reference, filename })
    })
}

#[tauri::command(async)]
pub fn read_media(
    state: State<'_, AppState>,
    notebook: String,
    reference: String,
) -> Result<tauri::ipc::Response, String> {
    with_store(&state, |s| {
        s.read_media(&notebook, &reference)
            .map(|(data, _mime)| tauri::ipc::Response::new(data))
            .ok_or_else(|| "media not found".to_string())
    })
}

#[tauri::command(async)]
pub fn media_path(
    state: State<'_, AppState>,
    notebook: String,
    reference: String,
) -> Result<String, String> {
    with_store(&state, |s| {
        s.resolve_media(&notebook, &reference)
            .map(|p| p.to_string_lossy().into_owned())
            .ok_or_else(|| "media not found".to_string())
    })
}

#[tauri::command(async)]
pub fn search_entries(
    state: State<'_, AppState>,
    notebook: String,
    query: String,
) -> Result<Vec<SearchResult>, String> {
    with_store(&state, |s| {
        s.search_entries(&notebook, &query)
            .map_err(|e| e.to_string())
    })
}

#[tauri::command(async)]
pub fn export_entry_pdf(
    state: State<'_, AppState>,
    notebook: String,
    date: String,
    path: String,
) -> Result<(), String> {
    let date = entry::parse_date(&date).map_err(|e| e.to_string())?;
    let out_path = PathBuf::from(&path);
    with_store(&state, |s| {
        let content = s
            .read_entry(&notebook, &date)
            .map_err(|e| e.to_string())?
            .unwrap_or_default();
        if content.trim().is_empty() {
            return Err("no entry content to export".to_string());
        }
        let notebooks = s.list_notebooks().map_err(|e| e.to_string())?;
        let notebook_name = notebooks
            .iter()
            .find(|n| n.id == notebook)
            .map(|n| n.name.clone())
            .unwrap_or_else(|| notebook.clone());
        pdf::render_entry_pdf(&content, &date, &notebook_name, &out_path)
    })
}
