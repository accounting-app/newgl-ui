// QuickBooks' status text for something still owed: "Due in 28 days",
// "Due today", "Overdue 3 days". Both dates are YYYY-MM-DD.
export function dueStatus(dueDate: string, today: string): { label: string; overdue: boolean } {
  const days = Math.round((Date.parse(dueDate) - Date.parse(today)) / 86_400_000);
  if (Number.isNaN(days)) return { label: "--", overdue: false };
  const unit = Math.abs(days) === 1 ? "day" : "days";
  if (days === 0) return { label: "Due today", overdue: false };
  if (days > 0) return { label: `Due in ${days} ${unit}`, overdue: false };
  return { label: `Overdue ${-days} ${unit}`, overdue: true };
}
