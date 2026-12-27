import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { catalogCode, normalizeCatalogCode, productKinds, type PlanningProductInput, type ProductInput } from "../../../shared/catalog";
import type { Product } from "../../../shared/contracts";
import { useConfirmAction } from "../../components/action-confirmation";
import { useToast } from "../../components/action-toast";
import { ProductPhoto } from "../../components/product-photo";
import { preparePhoto } from "../../lib/prepare-photo";
import { useJsonAction } from "../../lib/use-json-action";

type PhotoDraft = { data?: string; processing: boolean };

function PhotoField({ product, kind, photo, change }: {
  product?: Product; kind: Product["kind"]; photo: PhotoDraft; change: (photo: PhotoDraft) => void;
}) {
  const showToast = useToast();

  async function selectPhoto(file?: File) {
    if (!file) return;
    change({ ...photo, processing: true });
    try {
      change({ data: await preparePhoto(file), processing: false });
    } catch (failure) {
      change(photo);
      showToast("error", failure instanceof Error ? failure.message : "Foto belum dapat dibaca.");
    }
  }

  return <>
    <ProductPhoto product={{
      name: product?.name ?? "Foto produk baru", code: product?.code ?? "", kind, variety: "",
      photoIndex: product?.photoIndex ?? null, photoData: photo.data ?? product?.photoData,
    }} />
    <label className="stacked-field">{product ? "Ganti foto (JPG atau PNG)" : "Pilih foto (JPG atau PNG)"}
      <input type="file" accept="image/jpeg,image/png" disabled={photo.processing}
        onChange={(event) => void selectPhoto(event.target.files?.[0])} />
    </label>
  </>;
}

type IdentityProps = {
  product?: Product;
  kind: Product["kind"];
  setKind: (kind: Product["kind"]) => void;
  planning: boolean;
};

function ProductKindField({ product, kind, setKind, planning }: IdentityProps) {
  const isProcessed = product?.kind === "Olahan";
  const allowedKinds = planning && !product ? productKinds
    : productKinds.filter(value => isProcessed === (value === "Olahan"));
  return <label className="stacked-field">{planning ? "Jenis produk" : "Jenis roti"}
    <select value={kind} onChange={(event) => {
      const selected = allowedKinds.find(value => value === event.target.value);
      if (selected) setKind(selected);
    }}>
      {allowedKinds.map(value => <option key={value}>{value}</option>)}
    </select>
  </label>;
}

function ProductIdentityFields({ product, kind, setKind, planning, children }: IdentityProps & { children: ReactNode }) {
  const name = <label className="stacked-field">Nama produk
    <input name="name" required maxLength={80} defaultValue={product?.name} />
  </label>;
  const code = <label className="stacked-field">Kode produk
    <input name="code" required readOnly={Boolean(product)} pattern={catalogCode.source}
      maxLength={20} defaultValue={product?.code} placeholder="UNY-PDN" />
  </label>;
  const variety = <label className="stacked-field">{planning ? "Varian rasa atau isian (opsional)" : "Varian"}
    <input name="variety" maxLength={100} defaultValue={product?.variety} placeholder={planning ? "Misalnya isi cokelat" : undefined} />
  </label>;
  const kindField = <ProductKindField product={product} kind={kind} setKind={setKind} planning={planning} />;
  if (!planning) return (
    <section className="panel operation-editor">
      <h2>{product ? "Identitas produk" : "Foto dan identitas produk"}</h2>
      {children}{name}{variety}
      <div className="stage-counts">{kindField}{code}</div>
    </section>
  );
  return (
    <section className="panel operation-editor">
      <h2>Identitas produk</h2>
      <div className="product-form-photo">{children}</div>
      <div className="stage-counts">{name}{code}</div>
      <div className="stage-counts">{kindField}{variety}</div>
    </section>
  );
}

type EditorProps = IdentityProps & {
  onSaved: () => void;
  description: string;
  children?: ReactNode;
  disabled?: boolean;
} & (
  | { planning: true; configure: (identity: ProductInput, fields: FormData) => PlanningProductInput }
  | { planning: false; configure?: never }
);

function productRequest(product: Product | undefined, code: string, planning: boolean) {
  if (product) return { path: `/api/catalog/${product.code}`, method: "PUT", destination: "/produk", action: "diperbarui" };
  return { path: "/api/catalog", method: "POST", destination: planning ? `/produk/${code}` : "/produk", action: "ditambahkan" };
}

export function ProductEditor({ onSaved, description, disabled, configure, children, ...identity }: EditorProps) {
  const { product, kind, planning } = identity;
  const navigate = useNavigate();
  const confirm = useConfirmAction();
  const { send, sending } = useJsonAction();
  const showToast = useToast();
  const [photo, setPhoto] = useState<PhotoDraft>({ processing: false });
  const blocked = sending || photo.processing || disabled;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (blocked) return;
    const fields = new FormData(event.currentTarget);
    const code = product?.code ?? normalizeCatalogCode(fields.get("code"));
    const details = {
      code, name: String(fields.get("name")), variety: String(fields.get("variety")), kind, photoData: photo.data,
    };
    const input = configure ? configure(details, fields) : details;
    if (product && !await confirm({
      title: `Simpan perubahan ${product.name}?`, description, confirmLabel: "Simpan perubahan",
    })) return;
    const { path, method, destination, action } = productRequest(product, code, planning);
    if (!await send<{ code: string }>(path, input, method)) return;
    onSaved();
    showToast("success", `${input.name} ${action}.`);
    navigate(destination);
  }

  return (
    <form className="operation-flow" onSubmit={submit}>
      <div className={planning ? "two-column-layout product-setup-layout" : "product-editor"}>
        <ProductIdentityFields {...identity}>
          <PhotoField product={product} kind={kind} photo={photo} change={setPhoto} />
        </ProductIdentityFields>
        {children}
      </div>
      <div className="closing-footer operation-footer">
        <Link className="button button--outline" to="/produk">Kembali ke katalog</Link>
        <button className="button button--primary" type="submit" disabled={blocked}>
          {sending ? "Menyimpan…" : "Simpan produk"}
        </button>
      </div>
    </form>
  );
}
