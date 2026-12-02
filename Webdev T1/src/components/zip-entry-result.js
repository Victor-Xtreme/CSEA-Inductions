function createTable(metadata) {
  const table = document.createElement("table");
  table.className = "metadata-table";
  const caption = document.createElement("caption");
  caption.textContent = "Metadata comparison";
  table.append(caption);

  const headings = document.createElement("thead");
  const headerRow = document.createElement("tr");
  for (const label of ["Result", "Fields"]) {
    const cell = document.createElement("th");
    cell.scope = "col";
    cell.textContent = label;
    headerRow.append(cell);
  }
  headings.append(headerRow);
  table.append(headings);

  const body = document.createElement("tbody");
  const categories = {
    Discovered: metadata.discovered,
    Removed: metadata.removed,
    Preserved: metadata.preserved,
    Changed: metadata.changed,
    Remaining: metadata.remaining,
  };
  for (const [label, fields] of Object.entries(categories)) {
    const row = document.createElement("tr");
    const heading = document.createElement("th");
    heading.scope = "row";
    heading.textContent = label;
    const value = document.createElement("td");
    value.textContent = fields.length ? fields.join(", ") : "none";
    row.append(heading, value);
    body.append(row);
  }
  table.append(body);
  return table;
}

export function createZipEntryResult(entry) {
  const section = document.createElement("section");
  section.className = "zip-result";
  const heading = document.createElement("p");
  heading.className = "zip-result-heading";
  heading.textContent = `${entry.path}: ${entry.status}${entry.message ? ` — ${entry.message}` : ""}`;
  section.append(heading);

  if (entry.removed?.length) {
    const removed = document.createElement("p");
    removed.textContent = `Removed chunks: ${entry.removed.join(", ")}`;
    section.append(removed);
  }
  if (entry.metadata) {
    const wrap = document.createElement("div");
    wrap.className = "metadata-table-wrap";
    wrap.append(createTable(entry.metadata));
    section.append(wrap);
  }
  for (const warning of entry.warnings ?? []) {
    const warningNode = document.createElement("p");
    warningNode.className = "image-card-error";
    warningNode.textContent = warning;
    section.append(warningNode);
  }
  return section;
}
