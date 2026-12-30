import "server-only";
import { headers } from "next/headers";
import { validVisitor, VISITOR_HEADER } from "@/lib/visitor";

/** Bu isteği yapan tarayıcının numarası. Başlığı yalnızca proxy.ts yazar; dışarıdan gelen değer her zaman ezilir. Yoksa veri karışmasın diye hata verir. */
export async function visitorId(): Promise<string> {
  const v = (await headers()).get(VISITOR_HEADER);
  if (!validVisitor(v)) throw new Error("Ziyaretçi numarası yok.");
  return v;
}
