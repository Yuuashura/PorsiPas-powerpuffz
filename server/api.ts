import express from "express";
import type { Pool } from "pg";
import { mountAccountSettings } from "./access/account-settings";
import { mountEmailChange } from "./access/email-change";
import { mountAccounts } from "./access/accounts";
import { mountPasswordReset } from "./access/password-reset";
import { mountRegistration } from "./access/registration";
import { refuseCrossSiteWrites, requireBakery, requireSession } from "./access/sessions";
import { operationMode } from "./session-context";
import { mountSignIn } from "./access/sign-in";
import { countSignInFailures } from "./access/sign-in-failures";
import { mountActivityLog } from "./activity/activity-log";
import { recordChanges } from "./activity/change-log";
import { mountBakeryProfile } from "./bakery-profile";
import { mountProductPhotos } from "./catalog";
import { handleApiError } from "./http";
import { mountInventoryRoutes } from "./inventory-routes";
import type { SendMail } from "./mailer";
import { mountAnnouncements, mountSite, mountSiteAdmin } from "./site";
import { mountPlanningFlow } from "./planning-flow/routes";
import { mountProductRemoval } from "./product-removal";
import { mountShiftFlow } from "./shift-flow/routes";

/** The activity history finds a route by its exact address, so another spelling of that address must not reach the route. */
const exactRouter = () => express.Router({ caseSensitive: true, strict: true });

export function createApi(pool: Pool, sendMail: SendMail) {
  const api = exactRouter();
  const signInFailures = countSignInFailures();
  api.use("/catalog", express.json({ limit: "800kb" }));
  api.use(express.json({ limit: "64kb" }));

  api.use(refuseCrossSiteWrites);
  mountSite(api, pool);
  mountSignIn(api, pool, sendMail, signInFailures);
  mountRegistration(api, pool, sendMail);
  mountPasswordReset(api, pool, sendMail, signInFailures);
  api.use(requireSession(pool));
  mountAccounts(api, pool, sendMail);
  mountSiteAdmin(api, pool);
  api.use(requireBakery);
  mountAnnouncements(api, pool);
  mountAccountSettings(api, pool, signInFailures);
  mountEmailChange(api, pool, sendMail);
  mountActivityLog(api, pool);
  api.use(recordChanges(pool));
  mountBakeryProfile(api, pool);
  mountInventoryRoutes(api, pool);
  mountProductRemoval(api, pool);
  mountProductPhotos(api, pool);

  const planning = exactRouter();
  const shift = exactRouter();
  mountPlanningFlow(planning, pool);
  mountShiftFlow(shift, pool);
  api.use((request, response, next) => (operationMode(response) === "planning" ? planning : shift)(request, response, next));

  api.use((_request, response) => {
    response.status(404).json({ message: "Halaman API tidak ditemukan." });
  });
  api.use(handleApiError);
  return api;
}
