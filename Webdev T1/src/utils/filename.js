export function uniqueFilename(filename, used) {
  const dot = filename.lastIndexOf(".");
  const base = dot > 0 ? filename.slice(0, dot) : filename;
  const extension = dot > 0 ? filename.slice(dot) : "";
  let candidate = filename;
  let index = 2;
  while (used.has(candidate.toLowerCase())) candidate = `${base} (${index++})${extension}`;
  used.add(candidate.toLowerCase());
  return candidate;
}
