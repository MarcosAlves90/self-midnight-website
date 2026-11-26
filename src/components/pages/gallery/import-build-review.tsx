import type { ImportedRuleNotice } from "@/lib/character-exchange/import-build-report";

const severityLabels = {
  error: "Erro de construção",
  warning: "Aviso",
  "not-evaluable": "Não avaliável",
};

export function ImportBuildReview({
  notices,
}: {
  notices: readonly ImportedRuleNotice[];
}) {
  const mechanical = notices.filter(
    (notice) => notice.category === "mechanical",
  );
  const gm = notices.filter((notice) => notice.category === "gm");
  const renderNotices = (items: readonly ImportedRuleNotice[]) => (
    <ul className="list-disc space-y-1 pl-5 break-words">
      {items.map((item, index) => (
        <li key={index}>
          <strong>{severityLabels[item.severity]}:</strong> {item.message}{" "}
          <code>
            {item.path} ({item.code})
          </code>
        </li>
      ))}
    </ul>
  );
  return (
    <section
      className="space-y-2 rounded-md border border-border p-3 text-sm"
      aria-label="Regras das fichas"
    >
      <h3 className="font-medium">Regras das fichas</h3>
      {mechanical.length ? (
        renderNotices(mechanical)
      ) : (
        <p>Nenhum problema de construção nas regras verificadas.</p>
      )}
      <h4 className="font-medium">Revisão do mestre</h4>
      <p>
        Este relatório não corrige o arquivo nem concede aprovação narrativa. O
        mestre decide exceções e adequação à campanha.
      </p>
      {gm.length > 0 && renderNotices(gm)}
    </section>
  );
}
