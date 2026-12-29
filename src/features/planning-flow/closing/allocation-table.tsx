import { closingActions, type ClosingChoice, type ClosingData, type ClosingRow } from "../../../../shared/closing";
import { MAX_RECORDED_UNIT_COUNT } from "../../../../shared/counts";
import { SelectField } from "../../../components/form-field";
import { ProductIdentity } from "../../../components/product-identity";
import { QuantityInput } from "../../../components/quantity-field";
import { formatNumber } from "../../../lib/format";
import type { ClosingDraft } from "./closing-draft";

type ChangeChoice = (productCode: string, choice: ClosingChoice) => void;

function AllocationRow({ row, closed, attempted, onChange }: {
  row: ClosingRow;
  closed: boolean;
  attempted: boolean;
  onChange: ChangeChoice;
}) {
  const { product, remainingUnits, allocation, targetCode, unallocatedUnits, needsTarget } = row;
  const helpId = `remaining-${product.code}`;

  return (
    <tr role="row">
      <th scope="row" role="rowheader"><ProductIdentity product={product} /></th>
      <td className="closing-remaining" id={helpId} role="cell">
        <span className="closing-mobile-label">Sisa tercatat </span>{formatNumber(remainingUnits)} roti
        {unallocatedUnits > 0 && <small className={attempted ? "allocation-error" : undefined}>
          Belum dipilah {formatNumber(unallocatedUnits)} roti</small>}
        {unallocatedUnits < 0 && <small className="allocation-error">Kelebihan {formatNumber(-unallocatedUnits)} roti</small>}
        {!closed && needsTarget && <small className="allocation-error">Pilih tujuan olahan</small>}
      </td>
      {closingActions.map(({ key, label }) => (
        <td key={key} role="cell">
          <span className="closing-mobile-label">{label}</span>
          {closed ? formatNumber(allocation[key]) : (
            <QuantityInput
              aria-label={`${label} ${product.name}`} aria-describedby={helpId}
              aria-invalid={unallocatedUnits < 0 || (attempted && unallocatedUnits > 0) ? true : undefined}
              data-incomplete={unallocatedUnits !== 0}
              max={Math.min(remainingUnits, MAX_RECORDED_UNIT_COUNT)}
              value={allocation[key] || ""} placeholder="0"
              onChange={(event) => onChange(product.code, {
                allocation: { ...allocation, [key]: event.currentTarget.valueAsNumber || 0 }, targetCode,
              })}
            />
          )}
        </td>
      ))}
    </tr>
  );
}

function ProcessingTargets({ rows, targets, closed, onChange }: {
  rows: ClosingRow[];
  targets: ClosingData["targets"];
  closed: boolean;
  onChange: ChangeChoice;
}) {
  const isOpen = rows.some(({ allocation }) => allocation.processed > 0);

  return (
    <section className="allocation-targets" data-open={isOpen} inert={!isOpen} aria-labelledby="processing-targets-title">
      <div className="allocation-targets__body">
        <h3 id="processing-targets-title">Tujuan olahan</h3>
        <div className="allocation-targets__fields">
          {rows.map(({ product, allocation, targetCode }) => {
            const active = allocation.processed > 0;
            const label = `${product.name} · ${formatNumber(allocation.processed)} roti`;
            return closed ? (
              <div key={product.code} className="allocation-target" data-active={active}>
                <strong>{label}</strong>
                <p>{targets.find(({ code }) => code === targetCode)?.name ?? targetCode}</p>
              </div>
            ) : (
              <div key={product.code} className="allocation-target" data-active={active} inert={!active}>
                <SelectField label={label} aria-label={`Tujuan olahan ${product.name}`}
                  value={targetCode ?? ""} required={active} disabled={!active}
                  onChange={(event) => onChange(product.code, { allocation, targetCode: event.target.value || null })}>
                  <option value="">Pilih produk</option>
                  {targets.map(({ code, name, unit }) => <option key={code} value={code}>{name} ({unit})</option>)}
                </SelectField>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function AllocationTable({ draft, day, attempted, onChange }: {
  draft: ClosingDraft;
  day: ClosingData;
  attempted: boolean;
  onChange: ChangeChoice;
}) {
  const { rows, remainingUnits, units } = draft;
  if (remainingUnits === 0) return <p className="muted">Tidak ada sisa roti yang perlu dipilah.</p>;

  return (
    <>
      <table className="allocation-table" role="table" aria-labelledby="closing-allocation-title">
        <thead role="rowgroup">
          <tr role="row">
            <th scope="col">Produk</th><th scope="col">Sisa tercatat</th>
            {closingActions.map(({ key, label }) => <th key={key} scope="col">{label}</th>)}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.map((row) => (
            <AllocationRow key={row.product.code} row={row} closed={day.closed} attempted={attempted} onChange={onChange} />
          ))}
        </tbody>
        <tfoot role="rowgroup">
          <tr role="row">
            <th scope="row" role="rowheader">Total</th>
            <td role="cell"><span className="closing-mobile-label">Sisa tercatat</span>{formatNumber(remainingUnits)} roti</td>
            {closingActions.map(({ key, label }) => (
              <td key={key} role="cell"><span className="closing-mobile-label">{label}</span>{formatNumber(units[key])}</td>
            ))}
          </tr>
        </tfoot>
      </table>
      <ProcessingTargets rows={rows} targets={day.targets} closed={day.closed} onChange={onChange} />
    </>
  );
}
