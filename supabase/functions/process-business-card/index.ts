import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { imagePath } = await req.json();
    
    if (!imagePath) {
      throw new Error("Image path is required");
    }

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    
    if (!LOVABLE_API_KEY) {
      throw new Error("LOVABLE_API_KEY is not configured");
    }
    
    if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
      throw new Error("Supabase credentials not configured");
    }

    console.log("Processing image path:", imagePath);

    // Create Supabase client with service role to generate signed URL
    const supabase = createClient(
      SUPABASE_URL,
      SUPABASE_SERVICE_ROLE_KEY
    );

    console.log("Generating signed URL for image...");
    
    // Generate a signed URL that's valid for 60 seconds
    const { data: signedData, error: signedError } = await supabase.storage
      .from("business-cards")
      .createSignedUrl(imagePath, 60);

    if (signedError || !signedData) {
      console.error("Failed to generate signed URL:", signedError);
      throw new Error(`Failed to generate signed URL: ${signedError?.message || 'Unknown error'}`);
    }

    const imageUrl = signedData.signedUrl;
    console.log("Signed URL generated successfully");
    console.log("Processing business card with Lovable AI...");

    // Call Lovable AI with vision capabilities
    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          {
            role: "system",
            content: `You are an expert at extracting information from business cards.
Extract all relevant information and return it as a JSON object with these fields:
- full_name (string)
- company (string)
- job_title (string)  // designation
- email (string)
- phone (string)
- website (string)
- address (string)
- address_line1 (string)
- address_line2 (string)
- address_line3 (string)
- city (string)
- country (string)
- mobile_number (string)
- fixed_line_number (string)
- whatsapp_number (string)
- viber_number (string)
- full_text_content (string)  // ALL text visible on the card, verbatim

Rules:
- Return ONLY the JSON object, no additional text
- If a field is not found, use null
- Split addresses into the line fields when possible (and also provide the combined address)
- Recognize synonyms: designation=job_title; mobile/cell=mobile_number; landline/fixed line=fixed_line_number; WhatsApp=whatsapp_number; Viber=viber_number
- For full_text_content: Extract ALL visible text from the card exactly as it appears, including logos, taglines, and any other text`,
          },
          {
            role: "user",
            content: [
              {
                type: "text",
                text: "Extract all information from this business card image:",
              },
              {
                type: "image_url",
                image_url: {
                  url: imageUrl,
                },
              },
            ],
          },
        ],
        temperature: 0.1,
        max_tokens: 1000,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("Lovable AI error:", response.status, errorText);
      throw new Error(`AI processing failed: ${response.status}`);
    }

    const aiData = await response.json();
    const extractedText = aiData.choices?.[0]?.message?.content;

    if (!extractedText) {
      throw new Error("No content extracted from AI response");
    }

    console.log("Extracted text:", extractedText);

    // Parse the JSON response
    let extractedData;
    try {
      // Remove markdown code blocks if present
      const cleanText = extractedText.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
      extractedData = JSON.parse(cleanText);
    } catch (e) {
      console.error("Failed to parse AI response as JSON:", e);
      throw new Error("Failed to parse extracted data");
    }

    return new Response(
      JSON.stringify({
        success: true,
        data: extractedData,
      }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (error) {
    console.error("Error in process-business-card function:", error);
    return new Response(
      JSON.stringify({
        success: false,
        error: error instanceof Error ? error.message : "Unknown error",
      }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});