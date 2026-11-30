export function b64ToBuf(b64: string): ArrayBuffer {
  const bin = atob(b64);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u.buffer;
}
export async function bufToB64(buf: ArrayBuffer | Blob): Promise<string> {
  const blob = buf instanceof Blob ? buf : new Blob([buf]);
  const url: string = await new Promise((res) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.readAsDataURL(blob);
  });
  return url.slice(url.indexOf(',') + 1);
}
