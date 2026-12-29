import { lazy, Suspense, useEffect } from "react";
import { Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import type { Session } from "../shared/workspace";
import { useToast } from "./components/action-toast";
import { PageState } from "./components/page-state";
import { ForgotPasswordPage, PasswordResetPage } from "./features/access/password-reset-pages";
import { RegistrationCodePage, RegistrationPage } from "./features/access/registration-pages";
import { SignInPage } from "./features/access/sign-in-page";
import { HomePage } from "./features/home/home-page";
import { useApiData } from "./lib/api";

// Visitors who only read the home page or sign in do not download the workspaces.
const PlanningWorkspace = lazy(async () => ({ default: (await import("./features/planning-flow/planning-workspace")).PlanningWorkspace }));
const ShiftWorkspace = lazy(async () => ({ default: (await import("./features/shift-flow/shift-workspace")).ShiftWorkspace }));
const SuperadminPage = lazy(async () => ({ default: (await import("./features/superadmin/superadmin-page")).SuperadminPage }));

const accessPaths = ["/masuk", "/daftar", "/daftar/kode", "/lupa-kata-sandi", "/lupa-kata-sandi/kode"];

function WholePageState(state: { error: string; retry: () => void }) {
  return <main className="planning-theme session-check"><PageState {...state} /></main>;
}

/** An undefined session has not been checked yet. The home page explains the product, so it does not wait for the database. */
function SignedOutPages({ session, error, reload }: { session: null | undefined; error: string; reload: () => void }) {
  if (error) {
    return (
      <Routes>
        <Route path="/" element={<HomePage notice={<PageState error={error} retry={reload} />} />} />
        <Route path="*" element={<WholePageState error={error} retry={reload} />} />
      </Routes>
    );
  }
  if (session === undefined) return <WholePageState error="" retry={reload} />;
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/daftar" element={<RegistrationPage />} />
      <Route path="/daftar/kode" element={<RegistrationCodePage onSignedIn={reload} />} />
      <Route path="/lupa-kata-sandi" element={<ForgotPasswordPage />} />
      <Route path="/lupa-kata-sandi/kode" element={<PasswordResetPage />} />
      <Route path="*" element={<SignInPage onSignedIn={reload} />} />
    </Routes>
  );
}

export function App() {
  const { data: session, error, reload: reloadSession, setData: setSession } = useApiData<Session | null>("/api/session");
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const showToast = useToast();
  useEffect(() => {
    window.addEventListener("porsipas-session-expired", reloadSession);
    return () => window.removeEventListener("porsipas-session-expired", reloadSession);
  }, [reloadSession]);

  function handleLogout() {
    setSession(null);
    reloadSession();
    showToast("success", "Kamu sudah keluar dari PorsiPas.");
    navigate("/masuk", { replace: true });
  }

  if (!session) return <SignedOutPages session={session} error={error} reload={reloadSession} />;
  if (error) return <WholePageState error={error} retry={reloadSession} />;
  const superadmin = session.role === "superadmin";
  if (accessPaths.includes(pathname) || (superadmin && pathname !== "/")) return <Navigate to="/" replace />;
  const Workspace = !superadmin && session.operationMode === "planning" ? PlanningWorkspace : ShiftWorkspace;
  return (
    <Suspense fallback={<WholePageState error="" retry={reloadSession} />}>
      {superadmin ? <SuperadminPage email={session.email} onLogout={handleLogout} />
        : <Workspace key={session.bakeryId} workspace={session} onSessionChange={reloadSession} onLogout={handleLogout} />}
    </Suspense>
  );
}
