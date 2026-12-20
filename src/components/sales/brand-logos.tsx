/** The card and wallet marks QuickBooks shows next to "Online payments", drawn in markup. */
export function BrandLogos({ small = false }: { small?: boolean }) {
  const h = small ? "h-6" : "h-8";
  const text = small ? "text-[17px]" : "text-[22px]";
  return (
    <div className={`flex flex-wrap items-center ${small ? "justify-center gap-x-3 gap-y-3" : "gap-x-3"}`} aria-label="Accepted payment methods">
      <span className={`flex ${h} items-center rounded border border-[#6b6c72] bg-white px-1.5 text-[13px] font-semibold text-black`}> Pay</span>
      <span className={`${text} font-black italic tracking-tight text-[#1434cb]`}>VISA</span>
      <span className="relative flex h-6 w-9 items-center"><span className="absolute left-0 h-6 w-6 rounded-full bg-[#eb001b]" /><span className="absolute left-3 h-6 w-6 rounded-full bg-[#f79e1b] opacity-90" /></span>
      <span className="rounded border border-[#f58220] bg-white px-1 text-[8px] font-bold tracking-tight text-[#231f20]">DISCOVER</span>
      <span className={`flex ${h} w-10 items-center justify-center bg-[#2e77bc] text-[9px] font-extrabold leading-[9px] text-white`}>AM<br />EX</span>
      <span className={`${small ? "text-base" : "text-xl"} font-extrabold italic`}><span className="text-[#003087]">Pay</span><span className="text-[#009cde]">Pal</span></span>
      <span className={`${small ? "text-base" : "text-xl"} font-extrabold italic text-[#3d95ce]`}>venmo</span>
      <span className={`${small ? "rounded border border-[#c9ccd1] px-1 text-[10px]" : "text-xl"} font-bold tracking-tight text-[#4a4af4]`}>affirm</span>
    </div>
  );
}

