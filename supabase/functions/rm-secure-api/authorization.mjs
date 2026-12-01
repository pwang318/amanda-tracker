export const RM_PROTECTED_TABLES = Object.freeze(["amanda_activities", "rm_director_insights", "face_time_events", "powerbi_import_log"]);
export function isAllowed(role, table, method) {
  if (!RM_PROTECTED_TABLES.includes(table)) return false;
  const verb = String(method || "GET").toUpperCase();
  if (role === "director") return ["GET", "POST", "PATCH", "DELETE"].includes(verb);
  if (role !== "rm") return false;
  if (table === "amanda_activities" || table === "face_time_events") return ["GET", "POST", "PATCH", "DELETE"].includes(verb);
  if (table === "rm_director_insights") return verb === "POST";
  if (table === "powerbi_import_log") return verb === "GET";
  return false;
}
