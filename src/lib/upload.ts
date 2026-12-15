export type UploadText = { title: string; description: string; hashtags: string };

/** Split upload.txt (agent/publish.py compose) into its parts; the text itself is never changed. */
export function splitUploadText(text: string): UploadText | null {
  const T = "TITLE\n", D = "\n\nDESCRIPTION\n", H = "\n\nHASHTAGS\n";
  const d = text.indexOf(D);
  const h = text.lastIndexOf(H);
  if (!text.startsWith(T) || d < 0 || h < d) return null;
  return {
    title: text.slice(T.length, d),
    description: text.slice(d + D.length, h).replace(/\n+$/, ""),
    hashtags: text.slice(h + H.length).replace(/\n+$/, ""),
  };
}
