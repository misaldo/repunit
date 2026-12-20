import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const deleteMyAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: ready, error: readinessError } = await (supabaseAdmin as any).rpc("account_deletion_ready");
    if (readinessError || !ready) return { deleted: false, reason: "database_update" } as const;
    const { data: ownedCrews, error: crewError } = await supabaseAdmin.from("crews")
      .select("id").eq("owner_id", context.userId).limit(1);
    if (crewError) return { deleted: false, reason: "unavailable" } as const;
    if (ownedCrews?.length) return { deleted: false, reason: "crew_owner" } as const;
    const { data: sharedPhotos, error: photoError } = await supabaseAdmin.from("crews")
      .select("id").like("logo_url", `%/${context.userId}/%`).limit(1);
    if (photoError) return { deleted: false, reason: "unavailable" } as const;
    if (sharedPhotos?.length) return { deleted: false, reason: "shared_photo" } as const;

    for (const bucket of ["avatars", "lift-videos"]) {
      const storage = supabaseAdmin.storage.from(bucket);
      const paths: string[] = [];
      const folders = [context.userId];
      while (folders.length) {
        const folder = folders.pop()!;
        for (let offset = 0; ; offset += 100) {
          const { data: entries, error: listError } = await storage.list(folder, { limit: 100, offset });
          if (listError) return { deleted: false, reason: "storage" } as const;
          for (const entry of entries ?? []) {
            const path = `${folder}/${entry.name}`;
            if (entry.id) paths.push(path);
            else folders.push(path);
          }
          if ((entries?.length ?? 0) < 100) break;
        }
      }
      for (let offset = 0; offset < paths.length; offset += 100) {
        const { error: removeError } = await storage.remove(paths.slice(offset, offset + 100));
        if (removeError) return { deleted: false, reason: "storage" } as const;
      }
    }
    const { error } = await supabaseAdmin.auth.admin.deleteUser(context.userId);
    if (error) return { deleted: false, reason: "database" } as const;
    return { deleted: true } as const;
  });
