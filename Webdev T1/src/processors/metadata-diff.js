function flatten(report) {
  const fields = new Map();
  for (const [group, value] of Object.entries(report?.groups ?? {})) {
    for (const [key, fieldValue] of Object.entries(value.fields ?? {})) {
      fields.set(`${group}.${key}`, JSON.stringify(fieldValue));
    }
  }
  return fields;
}

/** Compare normalized metadata by both group/tag name and serialized value. */
export function diffMetadata(original, output) {
  const before = flatten(original);
  const after = flatten(output);
  const removed = [], preserved = [], changed = [], remaining = [];
  for (const [field, value] of before) {
    if (!after.has(field)) removed.push(field);
    else if (after.get(field) === value) preserved.push(field);
    else changed.push(field);
  }
  for (const field of after.keys()) remaining.push(field);
  return { removed, preserved, changed, remaining };
}
