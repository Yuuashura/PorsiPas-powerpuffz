import { EMAIL_MAX_LENGTH, USERNAME_MAX_LENGTH } from "../../../shared/accounts";
import { emailProblem, usernameProblem } from "../../../shared/field-rules";
import { TextField } from "../../components/form-field";

export function EmailField({ label = "Email", refusal, autoComplete = "email" }: { label?: string; refusal?: string; autoComplete?: string }) {
  return <TextField label={label} name="email" type="email" required rule={emailProblem} refusal={refusal}
    maxLength={EMAIL_MAX_LENGTH} autoComplete={autoComplete} />;
}

export function UsernameField({ label = "Username", refusal, hint }: { label?: string; refusal?: string; hint?: string }) {
  return <TextField label={label} name="username" required rule={usernameProblem} refusal={refusal} hint={hint}
    maxLength={USERNAME_MAX_LENGTH} autoComplete="username" autoCapitalize="none" spellCheck={false} />;
}
