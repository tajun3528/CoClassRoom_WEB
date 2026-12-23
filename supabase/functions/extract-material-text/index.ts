// Extracts text from an uploaded PDF material and stores it on the
// materials row, where generate-quiz-questions can use it later.
import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";
// The package's own entry point runs a self-test that reads a missing file
// when loaded as a module; lib/pdf-parse.js is the same parser without it.
import pdfParse from "pdf-parse";

// Feeds AI prompts later (see generate-quiz-questions), not meant to hold
// a full book verbatim.
const MAX_STORED_CHARS = 20000;

export default {
  // auth: 'user' verifies the caller's JWT (or answers 401 itself) and
  // handles CORS. ctx.supabase runs as the caller, so RLS still applies:
  // only a classroom member can read the material, and only the
  // classroom's teacher can write extracted_text back.
  fetch: withSupabase({ auth: "user" }, async (req, ctx) => {
    if (req.method !== "POST") {
      return Response.json({ error: "Method not allowed" }, { status: 405 });
    }
    const client = ctx.supabase;

    let body: { materialId?: string };
    try {
      body = await req.json();
    } catch {
      return Response.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const materialId = body.materialId;
    if (!materialId) {
      return Response.json({ error: "materialId is required" }, { status: 400 });
    }

    const { data: rows, error: fetchError } = await client
      .from("materials")
      .select("id, file_key")
      .eq("id", materialId)
      .limit(1);
    if (fetchError || !rows?.length) {
      return Response.json({ error: "Material not found." }, { status: 404 });
    }
    const fileKey = rows[0].file_key as string;

    if (!fileKey.toLowerCase().endsWith(".pdf")) {
      return Response.json({ skipped: true, reason: "Only PDF extraction is supported." });
    }

    const { data: blob, error: downloadError } = await client.storage.from("materials").download(fileKey);
    if (downloadError || !blob) {
      return Response.json({ error: "Failed to download the file for extraction." }, { status: 500 });
    }

    let text: string;
    try {
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const result = await pdfParse(bytes);
      text = result.text;
    } catch (e) {
      return Response.json({ error: `Failed to parse PDF: ${e}` }, { status: 500 });
    }

    const truncated = text.length > MAX_STORED_CHARS ? text.slice(0, MAX_STORED_CHARS) : text;

    const { error: updateError } = await client
      .from("materials")
      .update({ extracted_text: truncated })
      .eq("id", materialId);
    if (updateError) {
      return Response.json(
        { error: "Failed to save extracted text — are you the classroom teacher?" },
        { status: 403 },
      );
    }

    return Response.json({ success: true, length: truncated.length });
  }),
};
