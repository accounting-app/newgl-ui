// QBO's solid money bar on list screens (Vendors, Customers).
export function formatTileMoney(value: number): string {
  return value.toLocaleString("en-US", { style: "currency", currency: "USD" });
}

const TONES = {
  warning: "bg-orange-600 text-white",
  neutral: "bg-[var(--color-container-background-secondary)] text-[var(--color-text-global)]",
  positive: "bg-green-700 text-white"
};

export function MoneyTile({ value, label, tone }: { value: number; label: string; tone: keyof typeof TONES }) {
  return (
    <div className={`px-3 py-2.5 ${TONES[tone]}`}>
      <p className="text-xl font-semibold leading-7">{formatTileMoney(value)}</p>
      <p className="text-xs uppercase">{label}</p>
    </div>
  );
}
