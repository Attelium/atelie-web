/** Texto que a planilha leria como fórmula (ex.: um cliente chamado "=SOMA(…)"). Valores negativos continuam números. */
const looksLikeFormula = (s: string) => /^[=+\-@\t\r]/.test(s) && !/^-?\d[\d.,]*%?$/.test(s);

/** Baixa um CSV que abre direto no Excel em português (separador ";" e BOM UTF-8). */
export function downloadCsv(filename: string, rows: (string | number | null | undefined)[][]) {
  const cell = (v: string | number | null | undefined) => {
    const s = v === null || v === undefined ? "" : typeof v === "number" ? String(v).replace(".", ",") : looksLikeFormula(v) ? `'${v}` : v;
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const text = "\uFEFF" + rows.map((r) => r.map(cell).join(";")).join("\r\n");
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** Centavos → "1234,56" (número para planilha, sem "R$"). */
export const centsCell = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");
