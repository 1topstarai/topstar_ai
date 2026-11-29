export function Table({ rows, cols }: { rows: Record<string, any>[]; cols: string[] }) {
  if (!rows.length) return <p className="text-sm opacity-70">No records.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead><tr>{cols.map((c) => <th key={c} scope="col" className="border-b p-2 font-semibold">{c.replace(/_/g, " ")}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{cols.map((c) => <td key={c} className="border-b p-2">{typeof r[c] === "object" && r[c] !== null ? JSON.stringify(r[c]) : String(r[c] ?? "")}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}
export function Stat({ label, value }: { label: string; value: string | number | null }) {
  return <div className="rounded border p-3"><div className="text-xs uppercase opacity-60">{label.replace(/_/g, " ")}</div><div className="text-2xl font-semibold">{value ?? "n/a"}</div></div>;
}
