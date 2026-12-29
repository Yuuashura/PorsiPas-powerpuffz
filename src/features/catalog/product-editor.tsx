import { useId, useState, type FormEvent, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { normalizeCatalogCode, productKinds, type PlanningProductInput, type ProductInput } from "../../../shared/catalog";
import type { Product } from "../../../shared/contracts";
import { productCodeProblem, productNameProblem, varietyProblem } from "../../../shared/field-rules";
import { useConfirmAction } from "../../components/action-confirmation";
import { useToast } from "../../components/action-toast";
import { FieldFrame, SelectField, TextField } from "../../components/form-field";
import { ProductPhoto } from "../../components/product-photo";
import { preparePhoto } from "../../lib/prepare-photo";
import { useJsonAction } from "../../lib/use-json-action";
import { DeleteProductButton } from "./delete-product-button";

type PhotoDraft = { data?: string; processing: boolean };

function photoPreview(product: Product | undefined, kind: Product["kind"], photo: PhotoDraft): Product {
  return {
    name: product?.name ?? "Foto produk baru", code: product?.code ?? "", kind, variety: "",
    photoIndex: product?.photoIndex ?? null, photoData: photo.data ?? product?.photoData,
  };
}

function PhotoField({ product, kind, photo, change }: {
  product?: Product; kind: Product["kind"]; photo: PhotoDraft; change: (photo: PhotoDraft) => void;
}) {
  const id = useId();
  const [problem, setProblem] = useState("");

  async function selectPhoto(input: HTMLInputElement) {
    const file = input.files?.[0];
    if (!file) return;
    setProblem("");
    change({ ...photo, processing: true });
    try {
      change({ data: await preparePhoto(file), processing: false });
    } catch (failure) {
      change(photo);
      // The browser keeps showing the refused file name until the field is cleared.
      input.value = "";
      setProblem(failure instanceof Error ? failure.message : "Foto belum dapat dibaca.");
    }
  }

  return <>
    <ProductPhoto product={photoPreview(product, kind, photo)} />
    <FieldFrame id={id} problem={problem} label={product ? "Ganti foto (JPG atau PNG, maksimal 10 MB)" : "Pilih foto (JPG atau PNG, maksimal 10 MB)"}>
      <input id={id} type="file" accept="image/jpeg,image/png" disabled={photo.processing}
        aria-invalid={problem ? true : undefined} aria-describedby={problem ? `${id}-problem` : undefined}
        onChange={(event) => void selectPhoto(event.target)} />
    </FieldFrame>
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
  return <SelectField label={planning ? "Jenis produk" : "Jenis roti"} value={kind} required onChange={(event) => {
    const selected = allowedKinds.find(value => value === event.target.value);
    if (selected) setKind(selected);
  }}>
    {allowedKinds.map(value => <option key={value}>{value}</option>)}
  </SelectField>;
}

function ProductIdentityFields({ product, kind, setKind, planning, children }: IdentityProps & { children: ReactNode }) {
  const name = <TextField label="Nama produk" name="name" required rule={productNameProblem} maxLength={80} defaultValue={product?.name} />;
  const code = <TextField label="Kode produk" name="code" required rule={product ? undefined : productCodeProblem}
    readOnly={Boolean(product)} maxLength={20} defaultValue={product?.code} placeholder="UNY-PDN" autoCapitalize="characters"
    hint={product ? undefined : "Huruf, angka, atau tanda hubung, tanpa spasi."} />;
  const variety = <TextField label={planning ? "Varian rasa atau isian (opsional)" : "Varian (opsional)"} name="variety"
    rule={varietyProblem} maxLength={100} defaultValue={product?.variety} placeholder="Misalnya isi cokelat" />;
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
} & (
  | { planning: true; configure: (identity: ProductInput, fields: FormData) => PlanningProductInput }
  | { planning: false; configure?: never }
);

function productRequest(product: Product | undefined, code: string, planning: boolean) {
  if (product) return { path: `/api/catalog/${product.code}`, method: "PUT", destination: "/produk", action: "diperbarui" };
  return { path: "/api/catalog", method: "POST", destination: planning ? `/produk/${code}` : "/produk", action: "ditambahkan" };
}

export function ProductEditor({ onSaved, description, configure, children, ...identity }: EditorProps) {
  const { product, kind, planning } = identity;
  const navigate = useNavigate();
  const confirm = useConfirmAction();
  const { send, sending } = useJsonAction();
  const showToast = useToast();
  const [photo, setPhoto] = useState<PhotoDraft>({ processing: false });
  const blocked = sending || photo.processing;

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
        {product && <DeleteProductButton product={product} onDeleted={onSaved} />}
        <button className="button button--primary" type="submit" disabled={blocked}>
          {sending ? "Menyimpan…" : "Simpan produk"}
        </button>
      </div>
    </form>
  );
}
