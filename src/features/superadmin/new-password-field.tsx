import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "../../../shared/accounts";
import { newPasswordProblem } from "../../../shared/field-rules";
import { TextField } from "../../components/form-field";

// Keep the value readable because the superadmin has to pass it on to the bakery.
export function NewPasswordField({ label }: { label: string }) {
  return <TextField label={label} name="password" required rule={newPasswordProblem} maxLength={PASSWORD_MAX_LENGTH}
    autoComplete="off" autoCapitalize="none" spellCheck={false}
    hint={`Minimal ${PASSWORD_MIN_LENGTH} karakter. Catat dan sampaikan ke pemilik bakery.`} />;
}
