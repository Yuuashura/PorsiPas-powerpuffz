/** The topic of the guide that belongs to a page. The forms behind a list, such as /produk/tambah and /produk/ROTI, have a topic of their own. */
export function guideAnchor(pathname: string) {
  const [, page, form] = pathname.split("/");
  return form ? `${page}-tambah` : page || "dasbor";
}
