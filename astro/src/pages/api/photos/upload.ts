import type { APIRoute } from "astro";
import { extensionFromFile } from "../../../lib/files";
import { ensureStorageBuckets } from "../../../lib/storage";
import { createServiceClient } from "../../../lib/supabase";

export const POST: APIRoute = async ({ request, cookies, locals, redirect }) => {
  const user = locals.user;
  if (!user) return redirect("/auth/login", 303);

  const form = await request.formData();
  const file = form.get("photo");
  const title = String(form.get("title") || "").trim();
  const caption = String(form.get("caption") || "").trim();
  const takenOn = String(form.get("taken_on") || "").trim() || null;

  if (!(file instanceof File) || file.size === 0) {
    return new Response("请选择要上传的照片。", { status: 400 });
  }

  if (!file.type.startsWith("image/")) {
    return new Response("只能上传图片文件。", { status: 400 });
  }

  const supabase = createServiceClient();
  const path = `${user.id}/${Date.now()}-${crypto.randomUUID()}.${extensionFromFile(file)}`;

  try {
    await ensureStorageBuckets();
  } catch (error) {
    const message = error instanceof Error ? error.message : "Storage 初始化失败";
    return redirect(`/admin?error=${encodeURIComponent(message)}`, 303);
  }

  const { error: uploadError } = await supabase.storage.from("photos").upload(path, file, {
    contentType: file.type,
    upsert: false,
  });

  if (uploadError) {
    return redirect(`/admin?error=${encodeURIComponent(uploadError.message)}`, 303);
  }

  const { error: insertError } = await supabase.from("photos").insert({
    owner_id: user.id,
    title: title || null,
    caption: caption || null,
    taken_on: takenOn,
    storage_path: path,
    mime_type: file.type,
  });

  if (insertError) {
    return redirect(`/admin?error=${encodeURIComponent(insertError.message)}`, 303);
  }

  return redirect("/admin?uploaded=photo", 303);
};
