function table(captionText, headings) {
  const node = document.createElement("table");
  node.className = "metadata-table";
  const caption = document.createElement("caption");
  caption.textContent = captionText;
  node.append(caption);
  const head = document.createElement("thead");
  const row = document.createElement("tr");
  for (const label of headings) {
    const cell = document.createElement("th");
    cell.scope = "col";
    cell.textContent = label;
    row.append(cell);
  }
  head.append(row);
  node.append(head);
  return node;
}

function wrapTable(tableNode) {
  const wrap = document.createElement("div");
  wrap.className = "metadata-table-wrap";
  wrap.append(tableNode);
  return wrap;
}

function createMetadataGroup(group) {
  const tableNode = table(group.label, ["Field", "Value"]);
  const body = document.createElement("tbody");
  for (const [key, value] of Object.entries(group.fields)) {
    const row = document.createElement("tr");
    const name = document.createElement("th");
    name.scope = "row";
    name.textContent = key;
    const content = document.createElement("td");
    content.textContent = typeof value === "string" ? value : JSON.stringify(value);
    row.append(name, content);
    body.append(row);
  }
  tableNode.append(body);
  return wrapTable(tableNode);
}

function createComparison(comparison) {
  const tableNode = table("Output comparison", ["Result", "Fields"]);
  const body = document.createElement("tbody");
  for (const [label, values] of Object.entries(comparison)) {
    const row = document.createElement("tr");
    const name = document.createElement("th");
    name.scope = "row";
    name.textContent = label;
    const fields = document.createElement("td");
    fields.textContent = values.length ? values.join(", ") : "none";
    row.append(name, fields);
    body.append(row);
  }
  tableNode.append(body);
  return wrapTable(tableNode);
}

export function createImageMetadataReport(item) {
  const report = document.createElement("details");
  report.className = "metadata-report";
  const summary = document.createElement("summary");
  summary.textContent = item.metadataStatus === "inspecting" ? "Inspecting metadata…" :
    item.metadataStatus === "inspection-error" ? "Metadata inspection failed" :
    item.metadataStatus === "inspection-warning" ? "Metadata inspection incomplete" :
    item.metadata?.status === "found" ? "Original metadata found" :
    item.metadataStatus === "inspected" ? "No readable metadata found" : "Metadata pending";
  report.append(summary);
  if (item.metadataError) {
    const error = document.createElement("p");
    error.textContent = item.metadataError;
    report.append(error);
  }
  for (const warning of item.metadata?.warnings ?? []) {
    const node = document.createElement("p");
    node.className = "image-card-error";
    node.textContent = warning;
    report.append(node);
  }
  for (const group of Object.values(item.metadata?.groups ?? {})) {
    report.append(createMetadataGroup(group));
  }
  if (item.sanitizeResult?.comparison) {
    report.append(createComparison(item.sanitizeResult.comparison));
  }
  return report;
}
