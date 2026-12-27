import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { isOperationCount, MAX_OPERATION_UNITS, type OperationDay } from "../../../../shared/operations";
import { useToast } from "../../../components/action-toast";
import { PageState } from "../../../components/page-state";
import { ProductIdentity } from "../../../components/product-identity";
import { QuantityInput } from "../../../components/quantity-field";
import { formatNumber } from "../../../lib/format";
import { useOperationDay, useOperationWrite } from "./use-operation-day";

function MorningForm({ day, onSaved }: { day: OperationDay; onSaved: () => void }) {
  const navigate = useNavigate();
  const { save, sending } = useOperationWrite(day.businessDate);
  const showToast = useToast();
  const [values, setValues] = useState(() => Object.fromEntries(day.products.map((product) =>
    [product.code, String(product.morningConfirmed ? product.morningUnits : product.openingUnits)])));
  const confirmed = day.products.every((product) => product.morningConfirmed);
  const ready = day.products.every(({ code, openingUnits }) =>
    values[code] !== "" && isOperationCount(Number(values[code])) && Number(values[code]) <= openingUnits);
  const total = Object.values(values).reduce((sum, value) => sum + Number(value), 0);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || confirmed || day.closed || sending) return;
    const counts = day.products.map(({ code }) => ({ productCode: code, units: Number(values[code]) }));
    if (await save("morning", { counts })) {
      onSaved();
      showToast("success", `Stok pagi terkonfirmasi, ${formatNumber(total)} roti layak jual.`);
      navigate("/perkiraan");
    }
  }

  return (
    <form className="operation-flow" onSubmit={submit} aria-busy={sending}>
      <div className="notice">
        <h2>Jumlah awal berasal dari sisa yang disimpan</h2>
        <p>Periksa roti secara fisik. Isi 0 jika tidak ada yang layak jual. Selisih tidak otomatis tercatat sebagai limbah.</p>
      </div>
      <section className="panel" aria-labelledby="morning-table-title">
        <h2 id="morning-table-title">Sisa yang siap dijual</h2>
        <table className="operation-table morning-table" role="table" aria-labelledby="morning-table-title">
          <thead><tr><th scope="col">Produk</th><th scope="col">Catatan tutup</th><th scope="col">Layak jual</th><th scope="col">Status</th></tr></thead>
          <tbody role="rowgroup">
            {day.products.map((product) => (
              <tr key={product.code} role="row">
                <th scope="row" role="rowheader"><ProductIdentity product={product} /></th>
                <td role="cell"><span className="operation-mobile-label">Catatan tutup</span>{formatNumber(product.openingUnits)} roti</td>
                <td role="cell">
                  <span className="operation-mobile-label">Layak jual</span>
                  {product.morningConfirmed || day.closed ? `${formatNumber(product.morningUnits)} roti` : (
                    <QuantityInput max={Math.min(product.openingUnits, MAX_OPERATION_UNITS)}
                      aria-label={`Jumlah layak jual ${product.name}`} required disabled={sending}
                      value={values[product.code]}
                      onChange={(event) => setValues({ ...values, [product.code]: event.target.value })} />
                  )}
                </td>
                <td role="cell">
                  <span className={`stock-badge${product.morningConfirmed ? " stock-badge--ready" : ""}`}>
                    {product.morningConfirmed ? "Terkonfirmasi" : "Perlu diperiksa"}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <div className={`notice${ready ? " notice--success" : ""}`} role="status">
        <h2>Total {formatNumber(total)} roti layak jual</h2>
        <p>{confirmed ? "Stok pagi sudah dikonfirmasi." : ready ? "Stok bisa dijual setelah konfirmasi." : "Isi setiap jumlah sesuai stok yang disimpan."}</p>
      </div>
      <div className="closing-footer operation-footer">
        <Link className="button button--outline" to="/">Kembali ke dasbor</Link>
        {day.closed ? <Link className="button button--primary" to="/tutup-hari">Buka tutup hari</Link>
          : confirmed ? <Link className="button button--primary" to="/perkiraan">Buka perkiraan</Link>
            : <button className="button button--primary" type="submit" disabled={!ready || sending}>
              {sending ? "Mengonfirmasi…" : `Konfirmasi ${formatNumber(total)} roti`}
            </button>}
      </div>
    </form>
  );
}

export function MorningPage({ onSaved }: { onSaved: () => void }) {
  const { data, error, reload } = useOperationDay();
  return (
    <>
      <header className="page-heading">
        <div><h1>Periksa stok pagi</h1><p>Konfirmasi jumlah roti yang layak dijual sebelum mencatat penjualan.</p></div>
      </header>
      {error || data === undefined ? <PageState error={error} retry={reload} /> : data?.products.length ? (
        <MorningForm key={data.businessDate} day={data} onSaved={onSaved} />
      ) : <div className="state-panel operation-editor">
        <p>Tambahkan produk roti untuk mulai memeriksa stok pagi.</p>
        <Link to="/produk/tambah">Daftarkan produk</Link>
      </div>}
    </>
  );
}
