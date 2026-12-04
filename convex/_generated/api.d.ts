/* eslint-disable */
import type { ApiFromModules, FilterApi, FunctionReference } from "convex/server";
import type * as admin from "../admin.js";
import type * as kb from "../kb.js";
import type * as lessons from "../lessons.js";
import type * as lib from "../lib.js";
import type * as teach from "../teach.js";
declare const fullApi: ApiFromModules<{ admin: typeof admin; kb: typeof kb; lessons: typeof lessons; lib: typeof lib; teach: typeof teach; }>;
export declare const api: FilterApi<typeof fullApi, FunctionReference<any, "public">>;
export declare const internal: FilterApi<typeof fullApi, FunctionReference<any, "internal">>;
