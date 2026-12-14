import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  catalogCode, MAX_PHOTO_BYTES, normalizeCatalogCode, productKinds,
  type CatalogData, type ProductInput,
} from "../../../shared/catalog";
import type { Product } from "../../../shared/contracts";
import { PageHeading } from "../../components/page-heading";
import { PageState } from "../../components/page-state";
import { ProductPhoto } from "../../components/product-photo";
import { useApiData } from "../../lib/api";
import { useJsonAction } from "../../lib/use-json-action";

async function preparePhoto(file: File) {
  if (!["image/jpeg", "image/png"].includes(file.type)) throw new Error("Pilih foto JPG atau PNG.");
  if (file.size > 10_000_000) throw new Error("Pilih foto dengan ukuran maksimal 10 MB.");
  const picture = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 960 / Math.max(picture.width, picture.height));
    canvas.width = Math.max(1, Math.round(picture.width * scale));
    canvas.height = Math.max(1, Math.round(picture.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Foto belum dapat diproses.");
    context.fillStyle = "#f2f6fe";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(picture, 0, 0, canvas.width, canvas.height);
    const url = canvas.toDataURL("image/jpeg", 0.84);
    if (url.length > MAX_PHOTO_BYTES * 4 / 3) throw new Error("Coba unggah foto dengan resolusi lebih kecil.");
    return url;
  } finally {
    picture.close();
  }
}

function ProductForm({ product, onSaved }: {
  product?: Product; onSaved: () => void;
}) {
  const navigate = useNavigate();
  const { send, sending, error } = useJsonAction();
  const [kind, setKind] = useState<Product["kind"]>(product?.kind ?? "Manis");
  const [photo, setPhoto] = useState<string>();
  const [photoError, setPhotoError] = useState("");
  const [processingPhoto, setProcessingPhoto] = useState(false);
  return (
    <form className="operation-flow" onSubmit={async (event) => {
      event.preventDefault();
      if (processingPhoto) return;
      const fields = new FormData(event.currentTarget);
      const code = product?.code ?? normalizeCatalogCode(fields.get("code"));
      const input: ProductInput = {
        code, name: String(fields.get("name")), variety: String(fields.get("variety")),
        kind, photoData: photo,
      };
      const path = product ? `/api/catalog/${product.code}` : "/api/catalog";
      if (await send<{ code: string }>(path, input, product ? "PUT" : "POST")) {
        onSaved();
        navigate("/produk");
      }
    }}>
      <div className="product-editor">
        <section className="panel operation-editor">
          <h2>{product ? "Identitas produk" : "Foto dan identitas produk"}</h2>
          <ProductPhoto product={{
            name: product?.name ?? "Foto produk baru", code: product?.code ?? "", kind, variety: "",
            photoIndex: product?.photoIndex ?? null, photoData: photo ?? product?.photoData,
          }} />
          <label className="stacked-field">{product ? "Ganti foto (JPG atau PNG)" : "Pilih foto (JPG atau PNG)"}
            <input type="file" accept="image/jpeg,image/png" disabled={processingPhoto} onChange={async (event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              setPhotoError("");
              setProcessingPhoto(true);
              try { setPhoto(await preparePhoto(file)); } catch (failure) {
                setPhotoError(failure instanceof Error ? failure.message : "Foto belum dapat dibaca.");
              } finally { setProcessingPhoto(false); }
            }} />
          </label>
          {photoError && <p className="notice notice--error" role="alert">{photoError}</p>}
          <label className="stacked-field">Nama produk<input name="name" required maxLength={80} defaultValue={product?.name} /></label>
          <label className="stacked-field">Varian<input name="variety" maxLength={100} defaultValue={product?.variety} /></label>
          <div className="stage-counts">
            <label className="stacked-field">Jenis roti
              <select value={kind} onChange={(event) => {
                const selectedKind = productKinds.find((item) => item === event.target.value);
                if (selectedKind) setKind(selectedKind);
              }}>
                {productKinds.filter((value) => Boolean(product?.kind === "Olahan") === (value === "Olahan"))
                  .map((value) => <option key={value}>{value}</option>)}
              </select>
            </label>
            <label className="stacked-field">Kode produk<input name="code" required readOnly={Boolean(product)}
              pattern={catalogCode.source} maxLength={20} defaultValue={product?.code} placeholder="UNY-PDN" /></label>
          </div>
        </section>
      </div>
      {error && <p className="notice notice--error" role="alert">{error}</p>}
      <div className="closing-footer operation-footer">
        <Link className="button button--outline" to="/produk">Kembali ke katalog</Link>
        <button className="button button--primary" type="submit" disabled={sending || processingPhoto}>
          {sending ? "Menyimpan…" : "Simpan produk"}
        </button>
      </div>
    </form>
  );
}

export function ProductPage({ onSaved }: { onSaved: () => void }) {
  const { code } = useParams();
  return <ProductDetails key={code ?? "new"} code={code} onSaved={onSaved} />;
}

function ProductDetails({ code, onSaved }: { code?: string; onSaved: () => void }) {
  const { data: catalog, error, reload } = useApiData<CatalogData>("/api/catalog");
  const product = catalog?.products.find((item) => item.code === code);
  return (
    <>
      <PageHeading title={code ? "Detail produk" : "Tambah produk"} description="Atur foto, nama, jenis, dan varian roti." />
      {error || !catalog ? <PageState error={error} retry={reload} /> : code && !product
        ? <p className="state-panel">Produk tidak ditemukan. <Link to="/produk">Buka katalog</Link></p>
        : <ProductForm product={product} onSaved={onSaved} />}
    </>
  );
}
