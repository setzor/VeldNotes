use std::time::Instant;

pub struct Timer {
    enabled: bool,
    last: Option<Instant>,
    parts: Vec<(&'static str, f64)>,
}

impl Timer {
    pub fn start() -> Self {
        Timer::new(std::env::var_os("VELDNOTES_PERF").is_some())
    }

    pub fn new(enabled: bool) -> Self {
        Timer {
            enabled,
            last: enabled.then(Instant::now),
            parts: Vec::new(),
        }
    }

    pub fn split(&mut self, label: &'static str) {
        if let Some(last) = self.last {
            self.parts.push((label, last.elapsed().as_secs_f64() * 1000.0));
            self.last = Some(Instant::now());
        }
    }

    pub fn finish(self, label: &str) {
        if !self.enabled {
            return;
        }
        eprintln!("{}", self.line(label));
    }

    fn line(&self, label: &str) -> String {
        let total: f64 = self.parts.iter().fold(0.0, |acc, (_, ms)| acc + ms);
        let detail: String = self
            .parts
            .iter()
            .map(|(name, ms)| format!(" {name}={ms:.2}"))
            .collect();
        format!("veldnotes.perf {label} total_ms={total:.2}{detail}")
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::thread::sleep;
    use std::time::Duration;

    #[test]
    fn disabled_timer_reports_nothing() {
        let timer = Timer::new(false);
        assert!(timer.line("save_entry") == "veldnotes.perf save_entry total_ms=0.00");
        assert!(timer.last.is_none());
    }

    #[test]
    fn line_sums_phases_and_lists_them_in_order() {
        let mut timer = Timer::new(true);
        sleep(Duration::from_millis(2));
        timer.split("manifest");
        sleep(Duration::from_millis(2));
        timer.split("write");
        let line = timer.line("save_entry");
        assert!(line.starts_with("veldnotes.perf save_entry total_ms="), "{line}");
        assert!(line.contains(" manifest="), "{line}");
        assert!(line.contains(" write="), "{line}");
        assert!(line.find("manifest=") < line.find("write="), "{line}");
        let total: f64 = line
            .split("total_ms=")
            .nth(1)
            .and_then(|rest| rest.split(' ').next())
            .and_then(|value| value.parse().ok())
            .expect("total_ms is parseable");
        assert!(total >= 3.0, "{line}");
    }

    #[test]
    fn split_without_enabled_timer_accumulates_nothing() {
        let mut timer = Timer::new(false);
        timer.split("manifest");
        timer.split("fsync");
        assert!(timer.parts.is_empty());
    }
}
