import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button.jsx";
import { Camera, LogOut, User } from "lucide-react";
import { CameraCapture } from "@/components/CameraCapture.jsx";
import { BusinessCardGrid } from "@/components/BusinessCardGrid.jsx";
import { BusinessCardDetail } from "@/components/BusinessCardDetail.jsx";
import { toast } from "sonner";

const Index = () => {
  const [showCamera, setShowCamera] = useState(false);
  const [selectedCard, setSelectedCard] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingProgress, setProcessingProgress] = useState({ current: 0, total: 0 });
  const [user, setUser] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    checkUser();
  }, []);

  const checkUser = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      navigate("/auth");
    } else {
      setUser(user);
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate("/auth");
  };

  const processCard = async (blob, cardNumber, totalCards) => {
    try {
      if (cardNumber !== undefined && totalCards !== undefined) {
        setProcessingProgress({ current: cardNumber, total: totalCards });
      }
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      // Upload image to storage
      const fileName = `${user.id}/${Date.now()}.jpg`;
      const { error: uploadError } = await supabase.storage
        .from("business-cards")
        .upload(fileName, blob, {
          contentType: "image/jpeg",
        });

      if (uploadError) throw uploadError;

      // Process image with AI using the file path
      const { data: processData, error: processError } = await supabase.functions.invoke(
        "process-business-card",
        {
          body: { imagePath: fileName },
        }
      );

      if (processError) throw processError;

      if (!processData || !processData.success) {
        console.error("AI processing failed:", processData);
        throw new Error(processData?.error || "Failed to process image");
      }

      console.log("AI extraction successful:", processData.data);

      // Save to database
      const { error: dbError } = await supabase.from("business_cards").insert({
        user_id: user.id,
        image_path: fileName,
        full_name: processData.data.full_name,
        company: processData.data.company,
        job_title: processData.data.job_title,
        email: processData.data.email,
        phone: processData.data.phone,
        website: processData.data.website,
        address: processData.data.address,
        // New detailed fields
        address_line1: processData.data.address_line1,
        address_line2: processData.data.address_line2,
        address_line3: processData.data.address_line3,
        city: processData.data.city,
        country: processData.data.country,
        mobile_number: processData.data.mobile_number,
        fixed_line_number: processData.data.fixed_line_number,
        whatsapp_number: processData.data.whatsapp_number,
        viber_number: processData.data.viber_number,
        full_text_content: processData.data.full_text_content,
        raw_ocr_data: processData.data,
      });

      if (dbError) throw dbError;

      console.log("Business card saved successfully");
      
      if (totalCards && totalCards > 1) {
        toast.success(`Card ${cardNumber} of ${totalCards} processed`);
      } else {
        toast.success("Business card scanned and saved successfully!");
      }
    } catch (error) {
      console.error("Error processing business card:", error);
      
      // Provide more specific error messages
      let errorMessage = "Failed to process business card";
      if (error.message?.includes("signed URL")) {
        errorMessage = "Failed to access the image. Please try again.";
      } else if (error.message?.includes("AI processing")) {
        errorMessage = "AI could not read the business card. Please ensure the image is clear.";
      } else if (error.message) {
        errorMessage = error.message;
      }
      
      toast.error(errorMessage);
      throw error;
    }
  };

  const handleCapture = async (blob) => {
    setShowCamera(false);
    setIsProcessing(true);
    try {
      await processCard(blob);
      window.location.reload();
    } catch (error) {
      // Error already handled in processCard
    } finally {
      setIsProcessing(false);
    }
  };

  const handleMultiSideCapture = async (blobs) => {
    setShowCamera(false);
    setIsProcessing(true);
    
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      // 1) Upload all images
      const imagePaths = [];
      for (let i = 0; i < blobs.length; i++) {
        const fileName = `${user.id}/${Date.now()}_side${i + 1}.jpg`;
        const { error: uploadError } = await supabase.storage
          .from("business-cards")
          .upload(fileName, blobs[i], { contentType: "image/jpeg" });
        if (uploadError) throw uploadError;
        imagePaths.push(fileName);
      }

      // 2) Process ALL images with AI in parallel
      const processResponses = await Promise.all(
        imagePaths.map((path) =>
          supabase.functions.invoke("process-business-card", { body: { imagePath: path } })
        )
      );

      const extracted = processResponses.map((res, idx) => {
        if (res.error || !res.data?.success) {
          console.warn("AI processing failed for", imagePaths[idx], res.error || res.data);
          return null;
        }
        return { ...(res.data.data), image_path: imagePaths[idx], side: idx + 1 };
      }).filter(Boolean);

      if (extracted.length === 0) {
        throw new Error("Failed to process any card sides");
      }

      // 3) Build combined fields (use first non-null value only, don't combine duplicates)
      const pickFirst = (...vals) => vals.find(v => v && String(v).trim().length) || null;
      const combinedFullText = extracted
        .map((e, i) => `— Side ${i + 1} —\n${e.full_text_content || ""}`)
        .join("\n\n");

      const combined = {
        full_name: pickFirst(...extracted.map(e => e.full_name)),
        company: pickFirst(...extracted.map(e => e.company)),
        job_title: pickFirst(...extracted.map(e => e.job_title)),
        email: pickFirst(...extracted.map(e => e.email)),
        phone: pickFirst(...extracted.map(e => e.phone)),
        website: pickFirst(...extracted.map(e => e.website)),
        address: pickFirst(...extracted.map(e => e.address)),
        address_line1: pickFirst(...extracted.map(e => e.address_line1)),
        address_line2: pickFirst(...extracted.map(e => e.address_line2)),
        address_line3: pickFirst(...extracted.map(e => e.address_line3)),
        city: pickFirst(...extracted.map(e => e.city)),
        country: pickFirst(...extracted.map(e => e.country)),
        mobile_number: pickFirst(...extracted.map(e => e.mobile_number)),
        fixed_line_number: pickFirst(...extracted.map(e => e.fixed_line_number)),
        whatsapp_number: pickFirst(...extracted.map(e => e.whatsapp_number)),
        viber_number: pickFirst(...extracted.map(e => e.viber_number)),
        full_text_content: combinedFullText,
        raw_ocr_data: extracted, // store per-side structured outputs
      };

      // 4) Save card
      const { data: cardData, error: dbError } = await supabase
        .from("business_cards")
        .insert({
          user_id: user.id,
          image_path: imagePaths[0], // legacy / cover image
          ...combined,
        })
        .select()
        .single();

      if (dbError || !cardData) throw dbError || new Error("Failed to create card");

      // 5) Save all images with per-side OCR
      const imageInserts = imagePaths.map((path, index) => {
        const sideData = extracted.find((e) => e.image_path === path);
        return {
          business_card_id: cardData.id,
          image_path: path,
          image_order: index,
          ocr_text: sideData?.full_text_content || null,
          ocr_json: sideData || null,
        };
      });

      const { error: imagesError } = await supabase
        .from("business_card_images")
        .insert(imageInserts);
      if (imagesError) throw imagesError;

      toast.success("Business card with multiple sides saved successfully!");
      window.location.reload();
    } catch (error) {
      console.error("Error processing multi-side card:", error);
      toast.error(error.message || "Failed to process business card");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleBatchCapture = async (blobs) => {
    setShowCamera(false);
    setIsProcessing(true);
    
    let successCount = 0;
    const totalCards = blobs.length;
    
    for (let i = 0; i < blobs.length; i++) {
      try {
        await processCard(blobs[i], i + 1, totalCards);
        successCount++;
      } catch (error) {
        console.error(`Failed to process card ${i + 1}:`, error);
      }
    }
    
    setIsProcessing(false);
    
    if (successCount === totalCards) {
      toast.success(`All ${totalCards} cards processed successfully!`);
    } else if (successCount > 0) {
      toast.warning(`Processed ${successCount} of ${totalCards} cards`);
    } else {
      toast.error("Failed to process any cards");
    }
    
    window.location.reload();
  };

  if (isProcessing) {
    const { current, total } = processingProgress;
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center space-y-4">
          <div className="w-16 h-16 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-lg font-medium">
            {total > 0 ? `Processing card ${current} of ${total}...` : "Processing business card..."}
          </p>
          <p className="text-sm text-muted-foreground">
            Extracting information using AI
          </p>
          {total > 0 && (
            <div className="w-64 mx-auto bg-muted rounded-full h-2">
              <div 
                className="bg-primary h-2 rounded-full transition-all duration-300"
                style={{ width: `${(current / total) * 100}%` }}
              />
            </div>
          )}
        </div>
      </div>
    );
  }

  if (showCamera) {
    return (
      <CameraCapture
        onCapture={handleCapture}
        onBatchCapture={handleBatchCapture}
        onMultiSideCapture={handleMultiSideCapture}
        onClose={() => setShowCamera(false)}
      />
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-40 w-full border-b border-border bg-card/50 backdrop-blur-lg">
        <div className="container mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-gradient-to-br from-primary to-primary-glow flex items-center justify-center">
              <Camera className="h-6 w-6 text-primary-foreground" />
            </div>
            <h1 className="text-xl font-bold">CardScan Pro</h1>
          </div>

          <div className="flex items-center gap-2">
            <div className="hidden sm:flex items-center gap-2 mr-2">
              <User className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm text-muted-foreground">
                {user?.email}
              </span>
            </div>
            <Button variant="ghost" size="icon" onClick={handleLogout}>
              <LogOut className="h-5 w-5" />
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-8">
        <div className="mb-8">
          <h2 className="text-3xl font-bold mb-2">Your Business Cards</h2>
          <p className="text-muted-foreground">
            Scan and organize your business card collection
          </p>
        </div>

        <BusinessCardGrid onCardClick={setSelectedCard} />

        {/* Floating Action Button */}
        <Button
          size="lg"
          onClick={() => setShowCamera(true)}
          className="fixed bottom-6 right-6 h-16 w-16 rounded-full shadow-elevated bg-gradient-to-br from-primary to-primary-glow hover:from-primary-dark hover:to-primary"
        >
          <Camera className="h-8 w-8" />
        </Button>
      </main>

      {/* Detail Modal */}
      {selectedCard && (
        <BusinessCardDetail
          card={selectedCard}
          open={!!selectedCard}
          onClose={() => setSelectedCard(null)}
        />
      )}
    </div>
  );
};

export default Index;