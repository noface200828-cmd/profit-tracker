"use server";

import { revalidatePath } from "next/cache";
import { isTrackStatus, setProductStatus } from "@/lib/server/products";

/** Marca un producto como corriendo ("active") o muerto ("killed") desde la app. */
export async function setProductStatusAction(id: string, status: string) {
  if (!id || !isTrackStatus(status)) return { ok: false, error: "Datos no válidos." };
  const n = await setProductStatus(id, status);
  if (n === 0) return { ok: false, error: "No se ha encontrado el producto." };
  revalidatePath("/productos");
  revalidatePath("/productos/detalle");
  return { ok: true };
}
