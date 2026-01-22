-- Add full_text_content field to store all text from business cards
ALTER TABLE public.business_cards 
ADD COLUMN full_text_content text;