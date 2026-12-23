export type ScheduleRow = { n: number; date: string; payment: number; interest: number; principal: number; balance: number };

const addMonths = (iso: string, months: number) => {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  const t = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  t.setUTCDate(Math.min(d, last));
  return t.toISOString().slice(0, 10);
};

/** Monthly payment that pays a loan off in `months` at `annualRate` percent. */
export function monthlyPayment(principal: number, annualRate: number, months: number): number {
  const r = annualRate / 1200;
  if (months <= 0) return 0;
  if (r === 0) return Math.round((principal / months) * 100) / 100;
  return Math.round(((principal * r) / (1 - Math.pow(1 + r, -months))) * 100) / 100;
}

// RIGHTTOOL #232 Business Debt Schedule Manager
/** RightTool's Business Debt Schedule: month by month interest, principal and balance. The last payment clears the balance. */
export function debtSchedule(principal: number, annualRate: number, months: number, firstDate: string, payment = monthlyPayment(principal, annualRate, months)): ScheduleRow[] {
  const rows: ScheduleRow[] = [];
  let balance = Math.round(principal * 100);
  const r = annualRate / 1200;
  for (let n = 1; n <= months && balance > 0; n++) {
    const interest = Math.round(balance * r);
    let pay = Math.round(payment * 100);
    if (n === months || pay >= balance + interest) pay = balance + interest;
    const principalPart = pay - interest;
    balance -= principalPart;
    rows.push({ n, date: addMonths(firstDate, n - 1), payment: pay / 100, interest: interest / 100, principal: principalPart / 100, balance: balance / 100 });
  }
  return rows;
}
