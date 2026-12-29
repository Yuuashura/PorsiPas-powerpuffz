import { useState } from "react";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "../../../shared/accounts";
import { newPasswordProblem } from "../../../shared/field-rules";
import { TextField } from "../../components/form-field";

const requirePassword = (value: string) => value ? "" : "Kata sandi wajib diisi.";

/** A new password follows the storage rules. An existing one only has to be filled in, because the server checks it. */
export function PasswordField({ label, isNew = false }: { label: string; isNew?: boolean }) {
  const [visible, setVisible] = useState(false);
  const actionLabel = visible ? "Sembunyikan" : "Tampilkan";
  return (
    <TextField label={label} name="password" type={visible ? "text" : "password"} required maxLength={PASSWORD_MAX_LENGTH}
      rule={isNew ? newPasswordProblem : requirePassword} autoComplete={isNew ? "new-password" : "current-password"}
      autoCapitalize="none" spellCheck={false} hint={isNew ? `Minimal ${PASSWORD_MIN_LENGTH} karakter.` : undefined}
      action={<button type="button" aria-label={`${actionLabel} kata sandi`} onClick={() => setVisible(!visible)}>{actionLabel}</button>} />
  );
}
