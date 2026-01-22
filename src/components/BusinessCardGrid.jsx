import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input.jsx";
import { Search, Building2, User, Mail, Phone, Grid3x3, List, MapPin, TableProperties, Calendar, Share2, MessageSquare } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button.jsx";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { format } from "date-fns";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export const BusinessCardGrid = ({ onCardClick }) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [viewMode, setViewMode] = useState("grid");
  const [letterFilter, setLetterFilter] = useState("all");
  const [searchType, setSearchType] = useState("all");

  const handleShareWhatsApp = (card, e) => {
    e.stopPropagation();
    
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

  const handleShareSMS = (card, e) => {
    e.stopPropagation();
    const message = `Business Card:\n\nName: ${card.full_name || 'N/A'}\nCompany: ${card.company || 'N/A'}\nTitle: ${card.job_title || 'N/A'}\nEmail: ${card.email || 'N/A'}\nPhone: ${card.phone || card.mobile_number || 'N/A'}\nWebsite: ${card.website || 'N/A'}`;
    window.location.href = `sms:?body=${encodeURIComponent(message)}`;
  };

  const handleShareEmail = (card, e) => {
    e.stopPropagation();
    const subject = `Business Card - ${card.full_name || 'Contact'}`;
    const body = `Business Card Information:\n\nName: ${card.full_name || 'N/A'}\nCompany: ${card.company || 'N/A'}\nTitle: ${card.job_title || 'N/A'}\nEmail: ${card.email || 'N/A'}\nPhone: ${card.phone || card.mobile_number || 'N/A'}\nWebsite: ${card.website || 'N/A'}\nAddress: ${card.address || 'N/A'}`;
    window.location.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const { data: cards, isLoading } = useQuery({
    queryKey: ["business-cards", debouncedSearch, letterFilter, searchType],
    queryFn: async () => {
      let query = supabase
        .from("business_cards")
        .select("*")
        .order("created_at", { ascending: false });

      if (debouncedSearch) {
        if (searchType === "name") {
          query = query.ilike("full_name", `%${debouncedSearch}%`);
        } else if (searchType === "company") {
          query = query.ilike("company", `%${debouncedSearch}%`);
        } else if (searchType === "email") {
          query = query.ilike("email", `%${debouncedSearch}%`);
        } else if (searchType === "phone") {
          query = query.ilike("phone", `%${debouncedSearch}%`);
        } else {
          query = query.or(
            `full_name.ilike.%${debouncedSearch}%,company.ilike.%${debouncedSearch}%,email.ilike.%${debouncedSearch}%,phone.ilike.%${debouncedSearch}%,full_text_content.ilike.%${debouncedSearch}%`
          );
        }
      }

      if (letterFilter !== "all") {
        query = query.ilike("full_name", `${letterFilter}%`);
      }

      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
  });

  const [signedUrls, setSignedUrls] = useState({});
  useEffect(() => {
    const load = async () => {
      if (!cards) return;
      const entries = await Promise.all(
        cards.map(async (c) => {
          // Try to get first image from business_card_images table
          const { data: imageData } = await supabase
            .from("business_card_images")
            .select("image_path")
            .eq("business_card_id", c.id)
            .order("image_order", { ascending: true })
            .limit(1)
            .single();

          const imagePath = imageData?.image_path || c.image_path;
          const { data } = await supabase.storage
            .from("business-cards")
            .createSignedUrl(imagePath, 3600);
          return [c.id, data?.signedUrl || ""];
        })
      );
      setSignedUrls(Object.fromEntries(entries));
    };
    load();
  }, [cards]);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[...Array(6)].map((_, i) => (
            <Card key={i} className="p-4">
              <Skeleton className="w-full aspect-[1.586/1] rounded-lg mb-4" />
              <Skeleton className="h-4 w-3/4 mb-2" />
              <Skeleton className="h-3 w-1/2" />
            </Card>
          ))}
        </div>
      </div>
    );
  }

  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

  return (
    <div className="space-y-6">
      {/* Search and Filters */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-5 w-5" />
            <Input
              type="text"
              placeholder={`Search by ${searchType === "all" ? "name, company, email, or phone" : searchType}...`}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10 h-12 bg-card border-border"
            />
          </div>
          
          <Select value={searchType} onValueChange={(value) => setSearchType(value)}>
            <SelectTrigger className="w-full sm:w-[180px] h-12 bg-card border-border">
              <SelectValue placeholder="Search by..." />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Fields</SelectItem>
              <SelectItem value="name">Name</SelectItem>
              <SelectItem value="company">Company</SelectItem>
              <SelectItem value="email">Email</SelectItem>
              <SelectItem value="phone">Phone</SelectItem>
            </SelectContent>
          </Select>

          <div className="flex gap-2">
            <Button
              variant={viewMode === "grid" ? "default" : "outline"}
              size="icon"
              onClick={() => setViewMode("grid")}
              className="h-12 w-12"
              title="Grid View"
            >
              <Grid3x3 className="h-5 w-5" />
            </Button>
            <Button
              variant={viewMode === "list" ? "default" : "outline"}
              size="icon"
              onClick={() => setViewMode("list")}
              className="h-12 w-12"
              title="List View"
            >
              <List className="h-5 w-5" />
            </Button>
            <Button
              variant={viewMode === "compact" ? "default" : "outline"}
              size="icon"
              onClick={() => setViewMode("compact")}
              className="h-12 w-12"
              title="Compact View"
            >
              <TableProperties className="h-5 w-5" />
            </Button>
          </div>
        </div>

        {/* Alphabet Filter */}
        <div className="flex flex-wrap gap-1">
          <Button
            variant={letterFilter === "all" ? "default" : "outline"}
            size="sm"
            onClick={() => setLetterFilter("all")}
            className="h-8 px-3"
          >
            All
          </Button>
          {alphabet.map((letter) => (
            <Button
              key={letter}
              variant={letterFilter === letter ? "default" : "outline"}
              size="sm"
              onClick={() => setLetterFilter(letter)}
              className="h-8 w-8 p-0"
            >
              {letter}
            </Button>
          ))}
        </div>
      </div>

      {!cards || cards.length === 0 ? (
        <div className="text-center py-16">
          <Building2 className="h-16 w-16 mx-auto text-muted-foreground mb-4" />
          <h3 className="text-lg font-semibold mb-2">No business cards yet</h3>
          <p className="text-muted-foreground">
            {searchQuery
              ? "No cards match your search"
              : "Scan your first business card to get started"}
          </p>
        </div>
      ) : viewMode === "grid" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {cards.map((card) => (
            <Card
              key={card.id}
              onClick={() => onCardClick(card)}
              className="group cursor-pointer overflow-hidden hover:shadow-elevated transition-all duration-300 bg-gradient-to-br from-card to-card/80 relative"
            >
              <DropdownMenu>
                <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                  <Button
                    variant="secondary"
                    size="icon"
                    className="absolute top-2 right-2 z-10 opacity-0 group-hover:opacity-100 transition-opacity"
                    title="Share"
                  >
                    <Share2 className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={(e) => handleShareWhatsApp(card, e)}>
                    <Share2 className="h-4 w-4 mr-2" />
                    WhatsApp
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={(e) => handleShareSMS(card, e)}>
                    <MessageSquare className="h-4 w-4 mr-2" />
                    SMS
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={(e) => handleShareEmail(card, e)}>
                    <Mail className="h-4 w-4 mr-2" />
                    Email
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              
              <div className="relative aspect-[1.586/1] overflow-hidden bg-muted">
                <img
                  src={signedUrls[card.id] || "/placeholder.svg"}
                  alt={card.full_name || "Business card"}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  onError={(e) => {
                    e.currentTarget.src = "/placeholder.svg";
                  }}
                />
              </div>
              
              <div className="p-4 space-y-2">
                {card.full_name && (
                  <div className="flex items-center gap-2">
                    <User className="h-4 w-4 text-primary" />
                    <h3 className="font-semibold text-foreground truncate">
                      {card.full_name}
                    </h3>
                  </div>
                )}
                
                {card.company && (
                  <div className="flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-muted-foreground" />
                    <p className="text-sm text-muted-foreground truncate">
                      {card.company}
                    </p>
                  </div>
                )}
                
                {card.email && (
                  <div className="flex items-center gap-2">
                    <Mail className="h-4 w-4 text-muted-foreground" />
                    <p className="text-xs text-muted-foreground truncate">
                      {card.email}
                    </p>
                  </div>
                )}
                
                {card.phone && (
                  <div className="flex items-center gap-2">
                    <Phone className="h-4 w-4 text-muted-foreground" />
                    <p className="text-xs text-muted-foreground truncate">
                      {card.phone}
                    </p>
                  </div>
                )}
              </div>
              
              <div className="px-4 pb-4">
                <div className="flex items-center gap-2 text-xs text-muted-foreground pt-2 border-t">
                  <Calendar className="h-3 w-3" />
                  <span>{format(new Date(card.created_at), "MMM d, yyyy h:mm a")}</span>
                </div>
              </div>
            </Card>
          ))}
        </div>
      ) : viewMode === "list" ? (
        <div className="space-y-2">
          {cards.map((card) => (
            <Card
              key={card.id}
              onClick={() => onCardClick(card)}
              className="group cursor-pointer hover:shadow-elevated transition-all duration-300 bg-card relative"
            >
              <DropdownMenu>
                <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                  <Button
                    variant="secondary"
                    size="icon"
                    className="absolute top-4 right-4 z-10 opacity-0 group-hover:opacity-100 transition-opacity"
                    title="Share"
                  >
                    <Share2 className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={(e) => handleShareWhatsApp(card, e)}>
                    <Share2 className="h-4 w-4 mr-2" />
                    WhatsApp
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={(e) => handleShareSMS(card, e)}>
                    <MessageSquare className="h-4 w-4 mr-2" />
                    SMS
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={(e) => handleShareEmail(card, e)}>
                    <Mail className="h-4 w-4 mr-2" />
                    Email
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              
              <div className="flex items-center gap-4 p-4">
                <div className="relative w-24 h-16 flex-shrink-0 overflow-hidden rounded-lg bg-muted">
                  <img
                    src={signedUrls[card.id] || "/placeholder.svg"}
                    alt={card.full_name || "Business card"}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    onError={(e) => {
                      e.currentTarget.src = "/placeholder.svg";
                    }}
                  />
                </div>
                
                <div className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <User className="h-4 w-4 text-primary flex-shrink-0" />
                    <span className="font-semibold text-foreground truncate">
                      {card.full_name || "—"}
                    </span>
                  </div>
                  
                  <div className="flex items-center gap-2 min-w-0">
                    <Building2 className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                    <span className="text-sm text-muted-foreground truncate">
                      {card.company || "—"}
                    </span>
                  </div>
                  
                  <div className="flex items-center gap-2 min-w-0">
                    <Mail className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                    <span className="text-sm text-muted-foreground truncate">
                      {card.email || "—"}
                    </span>
                  </div>
                  
                  <div className="flex items-center gap-2 min-w-0">
                    <Phone className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                    <span className="text-sm text-muted-foreground truncate">
                      {card.phone || "—"}
                    </span>
                  </div>
                  
                  <div className="flex items-center gap-2 min-w-0">
                    <Calendar className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                    <span className="text-xs text-muted-foreground truncate">
                      {format(new Date(card.created_at), "MMM d, yyyy h:mm a")}
                    </span>
                  </div>
                </div>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          {cards.map((card) => (
            <Card
              key={card.id}
              onClick={() => onCardClick(card)}
              className="group cursor-pointer hover:shadow-elevated transition-all duration-300 bg-card relative"
            >
              <DropdownMenu>
                <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                  <Button
                    variant="secondary"
                    size="icon"
                    className="absolute top-4 right-4 z-10 opacity-0 group-hover:opacity-100 transition-opacity"
                    title="Share"
                  >
                    <Share2 className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={(e) => handleShareWhatsApp(card, e)}>
                    <Share2 className="h-4 w-4 mr-2" />
                    WhatsApp
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={(e) => handleShareSMS(card, e)}>
                    <MessageSquare className="h-4 w-4 mr-2" />
                    SMS
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={(e) => handleShareEmail(card, e)}>
                    <Mail className="h-4 w-4 mr-2" />
                    Email
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              
              <div className="p-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                  <div className="flex flex-col gap-1 min-w-0">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <User className="h-3 w-3 flex-shrink-0" />
                      <span className="text-[10px] uppercase tracking-wide">Name</span>
                    </div>
                    <span className="font-semibold text-foreground truncate">
                      {card.full_name || "—"}
                    </span>
                  </div>
                  
                  <div className="flex flex-col gap-1 min-w-0">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Building2 className="h-3 w-3 flex-shrink-0" />
                      <span className="text-[10px] uppercase tracking-wide">Designation</span>
                    </div>
                    <span className="text-sm text-foreground truncate">
                      {card.job_title || "—"}
                    </span>
                  </div>
                  
                  <div className="flex flex-col gap-1 min-w-0">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Building2 className="h-3 w-3 flex-shrink-0" />
                      <span className="text-[10px] uppercase tracking-wide">Company</span>
                    </div>
                    <span className="text-sm text-foreground truncate">
                      {card.company || "—"}
                    </span>
                  </div>
                  
                  <div className="flex flex-col gap-1 min-w-0">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Phone className="h-3 w-3 flex-shrink-0" />
                      <span className="text-[10px] uppercase tracking-wide">Mobile</span>
                    </div>
                    <span className="text-sm text-foreground truncate">
                      {card.phone || "—"}
                    </span>
                  </div>
                  
                  <div className="flex flex-col gap-1 min-w-0">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Mail className="h-3 w-3 flex-shrink-0" />
                      <span className="text-[10px] uppercase tracking-wide">Email</span>
                    </div>
                    <span className="text-sm text-foreground truncate">
                      {card.email || "—"}
                    </span>
                  </div>
                  
                  <div className="flex flex-col gap-1 min-w-0">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Calendar className="h-3 w-3 flex-shrink-0" />
                      <span className="text-[10px] uppercase tracking-wide">Scanned</span>
                    </div>
                    <span className="text-sm text-foreground truncate">
                      {format(new Date(card.created_at), "MMM d, yyyy h:mm a")}
                    </span>
                  </div>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};