mod commands;
mod entry;
mod media;
mod pdf;
mod perf;
mod store;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_process::init())
        .setup(|app| {
            #[cfg(desktop)]
            app.handle()
                .plugin(tauri_plugin_updater::Builder::new().build())
                .map_err(std::io::Error::other)?;
            let state = commands::init_state(app.handle()).map_err(std::io::Error::other)?;
            app.manage(state);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::today_date,
            commands::data_dir,
            commands::bootstrap,
            commands::open_external,
            commands::list_todos,
            commands::add_todo,
            commands::set_todo_done,
            commands::delete_todo,
            commands::delete_completed_todos,
            commands::list_notebooks,
            commands::create_notebook,
            commands::rename_notebook,
            commands::set_notebook_cover,
            commands::set_notebook_emoji,
            commands::get_entry,
            commands::save_entry,
            commands::delete_entry,
            commands::list_entries,
            commands::save_media,
            commands::media_path,
            commands::read_media,
            commands::search_entries,
            commands::export_entry_pdf,
        ])
        .run(tauri::generate_context!())
        .expect("error while running VeldNotes");
}
