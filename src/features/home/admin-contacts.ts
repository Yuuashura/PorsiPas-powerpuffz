type AdminContact = { label: string; value: string; href: string };

export function adminContacts({ whatsapp = "", email = "" }: { whatsapp?: string; email?: string }): AdminContact[] {
  const contacts: AdminContact[] = [];
  // wa.me only accepts the international form, while people usually write 08…
  const whatsappNumber = whatsapp.replace(/\D/g, "").replace(/^0/, "62");
  if (whatsappNumber) contacts.push({ label: "WhatsApp", value: whatsapp.trim(), href: `https://wa.me/${whatsappNumber}` });
  const address = email.trim();
  if (address) contacts.push({ label: "Email", value: address, href: `mailto:${address}` });
  return contacts;
}
