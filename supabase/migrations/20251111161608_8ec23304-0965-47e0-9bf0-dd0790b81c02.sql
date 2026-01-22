-- Create business_cards table
CREATE TABLE public.business_cards (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  image_path TEXT NOT NULL,
  full_name TEXT,
  company TEXT,
  job_title TEXT,
  email TEXT,
  phone TEXT,
  website TEXT,
  address TEXT,
  notes TEXT,
  raw_ocr_data JSONB,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable Row Level Security
ALTER TABLE public.business_cards ENABLE ROW LEVEL SECURITY;

-- Create policies for user access
CREATE POLICY "Users can view their own business cards" 
ON public.business_cards 
FOR SELECT 
USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own business cards" 
ON public.business_cards 
FOR INSERT 
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own business cards" 
ON public.business_cards 
FOR UPDATE 
USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own business cards" 
ON public.business_cards 
FOR DELETE 
USING (auth.uid() = user_id);

-- Create function to update timestamps
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

-- Create trigger for automatic timestamp updates
CREATE TRIGGER update_business_cards_updated_at
BEFORE UPDATE ON public.business_cards
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Create index for faster searches
CREATE INDEX idx_business_cards_user_id ON public.business_cards(user_id);
CREATE INDEX idx_business_cards_full_name ON public.business_cards(full_name);
CREATE INDEX idx_business_cards_company ON public.business_cards(company);

-- Create storage bucket for business card images
INSERT INTO storage.buckets (id, name, public) 
VALUES ('business-cards', 'business-cards', false);

-- Create storage policies
CREATE POLICY "Users can view their own business card images" 
ON storage.objects 
FOR SELECT 
USING (bucket_id = 'business-cards' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Users can upload their own business card images" 
ON storage.objects 
FOR INSERT 
WITH CHECK (bucket_id = 'business-cards' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Users can delete their own business card images" 
ON storage.objects 
FOR DELETE 
USING (bucket_id = 'business-cards' AND auth.uid()::text = (storage.foldername(name))[1]);