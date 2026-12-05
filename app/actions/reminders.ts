"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "../../lib/supabase/server";
export async function saveReminder(form: FormData) {
 const db=await createClient(); const title=String(form.get("title") ?? "").trim();
 const time=String(form.get("time") ?? ""); const timezone=String(form.get("timezone") ?? "");
 if(!title || title.length>500 || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(time)) redirect("/?reminderError=Invalid%20reminder");
 const {error}=await db.rpc("save_reminder",{p_title:title,p_local_time:time,p_timezone:timezone,p_topic:form.get("topic") || null,p_card:form.get("card") || null});
 if(error) redirect("/?reminderError=Could%20not%20save%20reminder"); revalidatePath("/");
}
export async function updateReminder(form: FormData) {
 const db=await createClient(); const id=String(form.get("id")); const operation=form.get("operation");
 if(!["complete","snooze"].includes(String(operation))) return;
 const {error}=await db.from("reminders").update(operation==="complete" ? {status:"completed",completed_at:new Date().toISOString()} : {scheduled_at:new Date(Date.now()+3600000).toISOString(),status:"pending",completed_at:null}).eq("id",id);
 if(error) redirect("/?reminderError=Could%20not%20update%20reminder"); revalidatePath("/");
}
