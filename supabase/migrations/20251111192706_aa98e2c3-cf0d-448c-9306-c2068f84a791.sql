-- Create business_card_images table for multiple images per card
CREATE TABLE public.business_card_images (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  business_card_id UUID NOT NULL REFERENCES public.business_cards(id) ON DELETE CASCADE,
  image_path TEXT NOT NULL,
  image_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.business_card_images ENABLE ROW LEVEL SECURITY;

-- Create RLS policies for business_card_images
CREATE POLICY "Users can view images of their own cards"
ON public.business_card_images
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.business_cards
    WHERE business_cards.id = business_card_images.business_card_id
    AND business_cards.user_id = auth.uid()
  )
);

CREATE POLICY "Users can insert images for their own cards"
ON public.business_card_images
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.business_cards
    WHERE business_cards.id = business_card_images.business_card_id
    AND business_cards.user_id = auth.uid()
  )
);

CREATE POLICY "Users can delete images of their own cards"
ON public.business_card_images
FOR DELETE
USING (
  EXISTS (
    SELECT 1 FROM public.business_cards
    WHERE business_cards.id = business_card_images.business_card_id
    AND business_cards.user_id = auth.uid()
  )
);

-- Migrate existing image_path data to the new table
INSERT INTO public.business_card_images (business_card_id, image_path, image_order)
SELECT id, image_path, 0
FROM public.business_cards
WHERE image_path IS NOT NULL;

-- Create index for better performance
CREATE INDEX idx_business_card_images_card_id ON public.business_card_images(business_card_id);
CREATE INDEX idx_business_card_images_order ON public.business_card_images(business_card_id, image_order);