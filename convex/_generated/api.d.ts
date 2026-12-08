import type { ApiFromModules } from "convex/server";
import type * as http from "../http.js";
import type * as loans from "../loans.js";
import type * as notifications from "../notifications.js";
import type * as tools from "../tools.js";
import type * as users from "../users.js";

declare const fullApi: ApiFromModules<{
  http: typeof http;
  loans: typeof loans;
  notifications: typeof notifications;
  tools: typeof tools;
  users: typeof users;
}>;

export declare const api: typeof fullApi;
export declare const internal: typeof fullApi;
