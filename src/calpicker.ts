const MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export interface CalPickerHooks {
  getViewedMonth: () => string;
  onPick: (month: string) => void;
  onJumpToday: () => void;
}

let hooks: CalPickerHooks | null = null;
let popEl: HTMLDivElement | null = null;
let yearLabelEl: HTMLElement | null = null;
let gridEl: HTMLDivElement | null = null;
let pickerYear = 0;

function parseYear(month: string): number {
  return Number(month.slice(0, 4)) || new Date().getFullYear();
}

export function installCalPicker(h: CalPickerHooks): void {
  hooks = h;

  popEl = document.createElement("div");
  popEl.id = "cal-picker";
  popEl.hidden = true;
  popEl.innerHTML = `
    <div id="cal-picker-head">
      <button id="cal-picker-prev-year" type="button" title="Previous year">&#8249;</button>
      <span id="cal-picker-year"></span>
      <button id="cal-picker-next-year" type="button" title="Next year">&#8250;</button>
      <button id="cal-picker-today" type="button" title="Jump to today">Today</button>
    </div>
    <div id="cal-picker-grid"></div>
  `;
  document.body.appendChild(popEl);

  yearLabelEl = popEl.querySelector("#cal-picker-year");
  gridEl = popEl.querySelector("#cal-picker-grid");

  popEl.querySelector("#cal-picker-prev-year")?.addEventListener("click", () => {
    pickerYear -= 1;
    renderPicker();
  });
  popEl.querySelector("#cal-picker-next-year")?.addEventListener("click", () => {
    pickerYear += 1;
    renderPicker();
  });
  popEl.querySelector("#cal-picker-today")?.addEventListener("click", () => {
    hooks?.onJumpToday();
    closeCalPicker();
  });

  document.addEventListener("mousedown", (event) => {
    if (popEl && !popEl.hidden) {
      const target = event.target as HTMLElement;
      if (!popEl.contains(target) && target.id !== "cal-title") {
        closeCalPicker();
      }
    }
  });
}

function renderPicker(): void {
  if (!yearLabelEl || !gridEl || !popEl) return;
  yearLabelEl.textContent = String(pickerYear);
  gridEl.textContent = "";
  const viewed = hooks?.getViewedMonth() ?? "";
  for (let m = 0; m < 12; m++) {
    const month = `${pickerYear}-${String(m + 1).padStart(2, "0")}`;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "cal-picker-month";
    b.textContent = MONTH_SHORT[m];
    if (month === viewed) b.classList.add("active");
    b.addEventListener("click", () => {
      hooks?.onPick(month);
      closeCalPicker();
    });
    gridEl.appendChild(b);
  }
}

export function toggleCalPicker(anchor: HTMLElement): void {
  if (!popEl) return;
  if (!popEl.hidden) {
    closeCalPicker();
    return;
  }
  pickerYear = parseYear(hooks?.getViewedMonth() ?? "");
  const rect = anchor.getBoundingClientRect();
  popEl.style.left = `${Math.max(8, rect.left)}px`;
  popEl.style.top = `${rect.bottom + 6}px`;
  renderPicker();
  popEl.hidden = false;
}

export function closeCalPicker(): void {
  if (popEl) popEl.hidden = true;
}

export function isCalPickerOpen(): boolean {
  return !!popEl && !popEl.hidden;
}
