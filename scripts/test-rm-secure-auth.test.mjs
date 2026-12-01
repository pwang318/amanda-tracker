import test from "node:test";
import assert from "node:assert/strict";
import { isAllowed } from "../supabase/functions/rm-secure-api/authorization.mjs";

test("RM role can use activity and face-time workflows", () => {
  for (const table of ["amanda_activities", "face_time_events"]) {
    for (const method of ["GET", "POST", "PATCH", "DELETE"]) assert.equal(isAllowed("rm", table, method), true);
  }
});
test("RM role can submit but cannot read or resolve Director insights", () => {
  assert.equal(isAllowed("rm", "rm_director_insights", "POST"), true);
  for (const method of ["GET", "PATCH", "DELETE"]) assert.equal(isAllowed("rm", "rm_director_insights", method), false);
});
test("RM role can read receipts but cannot alter import history", () => {
  assert.equal(isAllowed("rm", "powerbi_import_log", "GET"), true);
  for (const method of ["POST", "PATCH", "DELETE"]) assert.equal(isAllowed("rm", "powerbi_import_log", method), false);
});
test("Director has workflow access but no endpoint can leave the protected table allowlist", () => {
  for (const table of ["amanda_activities", "rm_director_insights", "face_time_events", "powerbi_import_log"]) {
    for (const method of ["GET", "POST", "PATCH", "DELETE"]) assert.equal(isAllowed("director", table, method), true);
  }
  for (const table of ["core_loans", "agent_profiles", "core_tasks", "other"]) assert.equal(isAllowed("director", table, "GET"), false);
});
test("unknown roles and methods are denied", () => {
  assert.equal(isAllowed("anonymous", "amanda_activities", "GET"), false);
  assert.equal(isAllowed("rm", "amanda_activities", "TRUNCATE"), false);
});
