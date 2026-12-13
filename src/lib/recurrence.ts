import type { Frequency, RecurringRule } from "./api/bills";

/** Mesma regra da API: dia 29–31 cai no último dia dos meses curtos. Datas "AAAA-MM-DD". */
export function nthOccurrence(startDate: string, frequency: Frequency, n: number) {
  const [y, m, d] = startDate.split("-").map(Number);
  const total = y * 12 + (m - 1) + n * (frequency === "yearly" ? 12 : 1);
  const year = Math.floor(total / 12);
  const month = (total % 12) + 1;
  const last = new Date(year, month, 0).getDate();
  return `${year}-${String(month).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}

/** Quantas ocorrências já venceram até `today` (inclusive) e qual é a próxima. */
export function ruleProgress(rule: Pick<RecurringRule, "startDate" | "frequency" | "installments" | "endDate">, today: string) {
  let elapsed = 0;
  let next: string | null = null;
  for (let n = 0; n < 1200; n++) {
    if (rule.installments && n >= rule.installments) break;
    const date = nthOccurrence(rule.startDate, rule.frequency, n);
    if (rule.endDate && date > rule.endDate) break;
    if (date <= today) elapsed++;
    else {
      next = date;
      break;
    }
  }
  const lastDate = rule.installments ? nthOccurrence(rule.startDate, rule.frequency, rule.installments - 1) : rule.endDate;
  return { elapsed, next, lastDate, finished: next === null };
}

export const FREQUENCY_LABEL: Record<Frequency, string> = { monthly: "Mensal", yearly: "Anual" };
