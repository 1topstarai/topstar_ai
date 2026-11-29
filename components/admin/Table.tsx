function pretty(value: string) {
  return value.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}
function Cell({ value }: { value: any }) {
  if (typeof value === "boolean") return <span className={`admin-status ${value ? "admin-status-good" : "admin-status-muted"}`}>{value ? "Yes" : "No"}</span>;
  if (typeof value === "object" && value !== null) return <span>{JSON.stringify(value)}</span>;
  const text = String(value ?? "—");
  if (/^(approved|active|paid|succeeded|completed|true)$/i.test(text)) return <span className="admin-status admin-status-good">{text}</span>;
  if (/^(rejected|failed|suspended|revoked|false)$/i.test(text)) return <span className="admin-status admin-status-alert">{text}</span>;
  if (/^(pending|processing|trialing|past_due)$/i.test(text)) return <span className="admin-status admin-status-wait">{text.replace(/_/g, " ")}</span>;
  return <span>{text}</span>;
}
export function Table({ rows, cols }: { rows: Record<string, any>[]; cols: string[] }) {
  if (!rows.length) return <div className="admin-empty"><span>Nothing here yet</span><small>Records will appear here when available.</small></div>;
  return <div className="admin-table-wrap"><table className="admin-table"><thead><tr>{cols.map((c) => <th key={c} scope="col">{pretty(c)}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i}>{cols.map((c) => <td key={c}><Cell value={r[c]} /></td>)}</tr>)}</tbody></table></div>;
}
export function Stat({ label, value }: { label: string; value: string | number | null }) {
  return <div className="admin-stat"><div className="admin-stat-label">{pretty(label)}</div><div className="admin-stat-value">{value ?? "—"}</div><div className="admin-stat-foot">Live platform data</div></div>;
}
