-- Add per-image OCR columns to store text and structured data for each side
ALTER TABLE public.business_card_images
  ADD COLUMN IF NOT EXISTS ocr_text TEXT,
  ADD COLUMN IF NOT EXISTS ocr_json JSONB;