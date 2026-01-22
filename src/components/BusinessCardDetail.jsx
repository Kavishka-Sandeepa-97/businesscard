import { useState, useEffect } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button.jsx";
import { Input } from "@/components/ui/input.jsx";
import { Label } from "@/components/ui/label.jsx";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { X, Save, Trash2, Edit2, Mail, Phone, Smartphone, PhoneCall, Building2, Globe, MapPin, MessageSquare, Share2, Calendar } from "lucide-react";
import { format } from "date-fns";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export const BusinessCardDetail = ({ card, open, onClose }) => {
  const [isEditing, setIsEditing] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [formData, setFormData] = useState(card);
  const queryClient = useQueryClient();

  const [images, setImages] = useState([]);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);

  useEffect(() => {
    const loadImages = async () => {
      if (!card?.id) return;
      
      console.log("Loading images for card:", card.id);
      
      // Fetch all images for this card
      const { data: imageData, error } = await supabase
        .from("business_card_images")
        .select("*")
        .eq("business_card_id", card.id)
        .order("image_order", { ascending: true });

      console.log("Image data:", imageData, "Error:", error);

      if (error) {
        console.error("Error loading images:", error);
        // Fallback to old image_path if there's an error
        if (card.image_path) {
          const { data: signedData } = await supabase.storage
            .from("business-cards")
            .createSignedUrl(card.image_path, 3600);
          setImages([{ id: "legacy", url: signedData?.signedUrl || "", path: card.image_path }]);
        }
        return;
      }

      if (!imageData || imageData.length === 0) {
        console.log("No images found, using legacy image_path");
        // Fallback to old image_path if no images in new table
        if (card.image_path) {
          const { data: signedData } = await supabase.storage
            .from("business-cards")
            .createSignedUrl(card.image_path, 3600);
          setImages([{ id: "legacy", url: signedData?.signedUrl || "", path: card.image_path }]);
        }
        return;
      }

      console.log(`Found ${imageData.length} images, getting signed URLs...`);

      // Get signed URLs for all images
      const imagesWithUrls = await Promise.all(
        imageData.map(async (img) => {
          const { data: signedData } = await supabase.storage
            .from("business-cards")
            .createSignedUrl(img.image_path, 3600);
          return {
            id: img.id,
            url: signedData?.signedUrl || "",
            path: img.image_path,
            ocr_text: img.ocr_text ?? null,
            ocr_json: img.ocr_json ?? null,
          };
        })
      );

      console.log("Loaded images with URLs:", imagesWithUrls);
      setImages(imagesWithUrls);
      setCurrentImageIndex(0);
    };
    
    if (open) {
      loadImages();
    }
  }, [card?.id, card?.image_path, open]);

  const updateMutation = useMutation({
    mutationFn: async (data) => {
      const { error } = await supabase
        .from("business_cards")
        .update(data)
        .eq("id", card.id);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["business-cards"] });
      toast.success("Business card updated successfully");
      setIsEditing(false);
    },
    onError: () => {
      toast.error("Failed to update business card");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      // Delete all images from storage
      const imagePaths = images.map(img => img.path);
      if (imagePaths.length > 0) {
        const { error: storageError } = await supabase.storage
          .from("business-cards")
          .remove(imagePaths);
        
        if (storageError) throw storageError;
      }

      // Delete from database (cascade will delete image records)
      const { error: dbError } = await supabase
        .from("business_cards")
        .delete()
        .eq("id", card.id);
      
      if (dbError) throw dbError;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["business-cards"] });
      toast.success("Business card deleted successfully");
      onClose();
    },
    onError: () => {
      toast.error("Failed to delete business card");
    },
  });

  const handleSave = () => {
    updateMutation.mutate({
      full_name: formData.full_name,
      company: formData.company,
      job_title: formData.job_title,
      email: formData.email,
      phone: formData.phone,
      website: formData.website,
      address: formData.address,
      // New detailed fields
      address_line1: formData.address_line1,
      address_line2: formData.address_line2,
      address_line3: formData.address_line3,
      city: formData.city,
      country: formData.country,
      mobile_number: formData.mobile_number,
      fixed_line_number: formData.fixed_line_number,
      whatsapp_number: formData.whatsapp_number,
      viber_number: formData.viber_number,
      notes: formData.notes,
    });
  };

  const handleDelete = () => {
    if (confirm("Are you sure you want to delete this business card?")) {
      deleteMutation.mutate();
    }
  };

  const handleShareWhatsApp = () => {
    const message = `*${card.full_name || "Business Card"}*\n\n` +
      `${card.job_title ? `${card.job_title}\n` : ""}` +
      `${card.company ? `${card.company}\n` : ""}` +
      `${card.mobile_number ? `📱 ${card.mobile_number}\n` : ""}` +
      `${card.fixed_line_number ? `☎️ ${card.fixed_line_number}\n` : ""}` +
      `${card.email ? `📧 ${card.email}\n` : ""}` +
      `${card.website ? `🌐 ${card.website}\n` : ""}` +
      `${card.address ? `📍 ${card.address}\n` : ""}`;

    const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;
    window.open(whatsappUrl, "_blank");
  };

  const handleShareSMS = () => {
    const message = `Business Card:\n\nName: ${card.full_name || 'N/A'}\nCompany: ${card.company || 'N/A'}\nTitle: ${card.job_title || 'N/A'}\nEmail: ${card.email || 'N/A'}\nPhone: ${card.phone || 'N/A'}\nWebsite: ${card.website || 'N/A'}`;
    window.location.href = `sms:?body=${encodeURIComponent(message)}`;
  };

  const handleShareEmail = () => {
    const subject = `Business Card - ${card.full_name || 'Contact'}`;
    const body = `Business Card Information:\n\nName: ${card.full_name || 'N/A'}\nCompany: ${card.company || 'N/A'}\nTitle: ${card.job_title || 'N/A'}\nEmail: ${card.email || 'N/A'}\nPhone: ${card.phone || 'N/A'}\nWebsite: ${card.website || 'N/A'}\nAddress: ${card.address || 'N/A'}`;
    window.location.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className={`max-w-4xl ${showDetails ? "max-h-[95vh]" : "max-h-[80vh]"} overflow-y-auto`}>
        <DialogHeader>
          <div className="flex items-center justify-between">
            <DialogTitle>Business Card Details</DialogTitle>
            <div className="flex gap-2">
              {!isEditing ? (
                <>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="outline"
                        size="icon"
                        title="Share"
                      >
                        <Share2 className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={handleShareWhatsApp}>
                        <Share2 className="h-4 w-4 mr-2" />
                        WhatsApp
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={handleShareSMS}>
                        <MessageSquare className="h-4 w-4 mr-2" />
                        SMS
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={handleShareEmail}>
                        <Mail className="h-4 w-4 mr-2" />
                        Email
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => setIsEditing(true)}
                  >
                    <Edit2 className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={handleDelete}
                    disabled={deleteMutation.isPending}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => {
                      setIsEditing(false);
                      setFormData(card);
                    }}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                  <Button
                    size="icon"
                    onClick={handleSave}
                    disabled={updateMutation.isPending}
                  >
                    <Save className="h-4 w-4" />
                  </Button>
                </>
              )}
            </div>
          </div>
        </DialogHeader>

        <div className="grid md:grid-cols-2 gap-6 mt-4">
          <div className="space-y-3">
            <img
              src={images[currentImageIndex]?.url || "/placeholder.svg"}
              alt={`${card.full_name || "Business card"} - Image ${currentImageIndex + 1}`}
              className="w-full rounded-lg shadow-card cursor-pointer"
              onClick={() => {
                if (images.length > 1) {
                  setCurrentImageIndex((prev) => (prev + 1) % images.length);
                }
              }}
              onError={(e) => {
                e.currentTarget.src = "/placeholder.svg";
              }}
            />
            
            {images.length > 1 && (
              <div className="flex items-center justify-center gap-2">
                {images.map((_, idx) => (
                  <button
                    key={idx}
                    onClick={() => setCurrentImageIndex(idx)}
                    className={`h-8 w-8 rounded-full flex items-center justify-center text-sm transition-colors ${
                      idx === currentImageIndex 
                        ? "bg-primary text-primary-foreground" 
                        : "bg-muted text-muted-foreground hover:bg-muted/80"
                    }`}
                    aria-label={`View side ${idx + 1}`}
                  >
                    {idx + 1}
                  </button>
                ))}
              </div>
            )}
          </div>

          {isEditing ? (
            <div className="space-y-4">
              <div>
                <Label htmlFor="full_name">Full Name</Label>
                <Input
                  id="full_name"
                  value={formData.full_name || ""}
                  onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                  disabled={!isEditing}
                />
              </div>

              <div>
                <Label htmlFor="job_title">Designation</Label>
                <Input
                  id="job_title"
                  value={formData.job_title || ""}
                  onChange={(e) => setFormData({ ...formData, job_title: e.target.value })}
                  disabled={!isEditing}
                />
              </div>

              <div>
                <Label htmlFor="company">Company</Label>
                <Input
                  id="company"
                  value={formData.company || ""}
                  onChange={(e) => setFormData({ ...formData, company: e.target.value })}
                  disabled={!isEditing}
                />
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="mobile_number">Mobile Number</Label>
                  <Input
                    id="mobile_number"
                    value={formData.mobile_number || ""}
                    onChange={(e) => setFormData({ ...formData, mobile_number: e.target.value })}
                    disabled={!isEditing}
                  />
                </div>
                <div>
                  <Label htmlFor="fixed_line_number">Fixed Line</Label>
                  <Input
                    id="fixed_line_number"
                    value={formData.fixed_line_number || ""}
                    onChange={(e) => setFormData({ ...formData, fixed_line_number: e.target.value })}
                    disabled={!isEditing}
                  />
                </div>
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="whatsapp_number">WhatsApp</Label>
                  <Input
                    id="whatsapp_number"
                    value={formData.whatsapp_number || ""}
                    onChange={(e) => setFormData({ ...formData, whatsapp_number: e.target.value })}
                    disabled={!isEditing}
                  />
                </div>
                <div>
                  <Label htmlFor="viber_number">Viber</Label>
                  <Input
                    id="viber_number"
                    value={formData.viber_number || ""}
                    onChange={(e) => setFormData({ ...formData, viber_number: e.target.value })}
                    disabled={!isEditing}
                  />
                </div>
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    value={formData.email || ""}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    disabled={!isEditing}
                  />
                </div>
                <div>
                  <Label htmlFor="website">Website</Label>
                  <Input
                    id="website"
                    value={formData.website || ""}
                    onChange={(e) => setFormData({ ...formData, website: e.target.value })}
                    disabled={!isEditing}
                  />
                </div>
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="address_line1">Address Line 1</Label>
                  <Input
                    id="address_line1"
                    value={formData.address_line1 || ""}
                    onChange={(e) => setFormData({ ...formData, address_line1: e.target.value })}
                    disabled={!isEditing}
                  />
                </div>
                <div>
                  <Label htmlFor="address_line2">Address Line 2</Label>
                  <Input
                    id="address_line2"
                    value={formData.address_line2 || ""}
                    onChange={(e) => setFormData({ ...formData, address_line2: e.target.value })}
                    disabled={!isEditing}
                  />
                </div>
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="address_line3">Address Line 3</Label>
                  <Input
                    id="address_line3"
                    value={formData.address_line3 || ""}
                    onChange={(e) => setFormData({ ...formData, address_line3: e.target.value })}
                    disabled={!isEditing}
                  />
                </div>
                <div>
                  <Label htmlFor="city">City</Label>
                  <Input
                    id="city"
                    value={formData.city || ""}
                    onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                    disabled={!isEditing}
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="country">Country</Label>
                <Input
                  id="country"
                  value={formData.country || ""}
                  onChange={(e) => setFormData({ ...formData, country: e.target.value })}
                  disabled={!isEditing}
                />
              </div>

              <div>
                <Label htmlFor="address">Address (Combined)</Label>
                <Input
                  id="address"
                  value={formData.address || ""}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  disabled={!isEditing}
                />
              </div>

              <div>
                <Label htmlFor="notes">Notes</Label>
                <Textarea
                  id="notes"
                  value={formData.notes || ""}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  disabled={!isEditing}
                  rows={3}
                />
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              <section className="space-y-2">
                <h3 className="text-2xl font-bold">{card.full_name || "Unnamed"}</h3>
                {card.job_title && (
                  <p className="text-muted-foreground">{card.job_title}</p>
                )}
                {card.company && (
                  <p className="text-lg font-semibold">{card.company}</p>
                )}
              </section>

              {/* Full card text toggle moved to bottom */}

              <section className="space-y-2">
                <div className="grid md:grid-cols-2 gap-3">
                  {card.mobile_number && (
                    <div className="flex items-center gap-2"><Smartphone className="h-4 w-4" /><span>{card.mobile_number}</span></div>
                  )}
                  {card.fixed_line_number && (
                    <div className="flex items-center gap-2"><PhoneCall className="h-4 w-4" /><span>{card.fixed_line_number}</span></div>
                  )}
                  {card.email && (
                    <div className="flex items-center gap-2"><Mail className="h-4 w-4" /><span>{card.email}</span></div>
                  )}
                  {card.website && (
                    <div className="flex items-center gap-2"><Globe className="h-4 w-4" /><a className="underline" href={card.website} target="_blank" rel="noreferrer">{card.website}</a></div>
                  )}
                  {card.whatsapp_number && (
                    <div className="flex items-center gap-2"><MessageSquare className="h-4 w-4" /><span>WhatsApp: {card.whatsapp_number}</span></div>
                  )}
                  {card.viber_number && (
                    <div className="flex items-center gap-2"><MessageSquare className="h-4 w-4" /><span>Viber: {card.viber_number}</span></div>
                  )}
                </div>
              </section>

              <section className="space-y-1">
                <div className="flex items-start gap-2">
                  <MapPin className="h-4 w-4 mt-1" />
                  <div className="space-y-0.5">
                    {[card.address_line1, card.address_line2, card.address_line3]
                      .filter(Boolean)
                      .map((line, idx) => (
                        <p key={idx}>{line}</p>
                      ))}
                    <p className="text-muted-foreground">
                      {[card.city, card.country].filter(Boolean).join(", ")}
                    </p>
                  </div>
                </div>
              </section>

              {card.notes && (
                <section>
                  <p className="text-sm text-muted-foreground whitespace-pre-wrap">{card.notes}</p>
                </section>
              )}
              
              {card.created_at && (
                <section className="pt-3 border-t">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Calendar className="h-4 w-4" />
                    <span>Scanned: {format(new Date(card.created_at), "MMM d, yyyy h:mm a")}</span>
                  </div>
                </section>
              )}
            </div>
          )}
        </div>

        {!isEditing && showDetails && (
          <section className="mt-4 space-y-2">
            <h4 className="text-sm font-medium">OCR data — Side {currentImageIndex + 1}</h4>
            <Textarea
              value={images[currentImageIndex]?.ocr_text || card.full_text_content || "No OCR data available for this card."}
              readOnly
              rows={10}
              className="font-mono text-sm"
            />
          </section>
        )}

        {!isEditing && (
          <div className="sticky bottom-0 mt-4 -mx-6 px-6 py-3 bg-background/80 supports-[backdrop-filter]:bg-background/60 backdrop-blur border-t flex justify-center">
            <Button variant="secondary" onClick={() => setShowDetails(!showDetails)}>
              {showDetails ? "Hide OCR data" : "OCR data"}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};