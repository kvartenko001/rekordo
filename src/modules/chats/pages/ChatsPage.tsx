import { useTranslation } from "react-i18next";
import { useState } from "react";
import { MessageSquare, Instagram, Facebook, MessageCircle, Smartphone, Search, Send } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { ScrollArea } from "@/shared/ui/scroll-area";
import { Separator } from "@/shared/ui/separator";
import { useToast } from "@/shared/hooks/use-toast";

interface ChatChannel {
  id: string;
  name: string;
  icon: React.ElementType;
  connected: boolean;
  unreadCount: number;
}

interface Message {
  id: string;
  text: string;
  sender: "customer" | "business";
  timestamp: string;
}

interface Conversation {
  id: string;
  customerName: string;
  lastMessage: string;
  lastMessageTime: string;
  channel: string;
  unread: boolean;
  messages: Message[];
}

export default function ChatsPage() {
  const { t } = useTranslation();
  const { toast } = useToast();
  const [selectedConversation, setSelectedConversation] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  const chatChannels: ChatChannel[] = [
    { id: "all", name: "All Messages", icon: MessageSquare, connected: true, unreadCount: 5 },
    { id: "whatsapp", name: "WhatsApp", icon: MessageCircle, connected: false, unreadCount: 0 },
    { id: "instagram", name: "Instagram", icon: Instagram, connected: false, unreadCount: 0 },
    { id: "facebook", name: "Facebook", icon: Facebook, connected: false, unreadCount: 0 },
    { id: "telegram", name: "Telegram", icon: MessageSquare, connected: false, unreadCount: 0 },
    { id: "viber", name: "Viber", icon: Smartphone, connected: false, unreadCount: 0 },
  ];

  const conversations: Conversation[] = [
    {
      id: "1",
      customerName: "John Smith",
      lastMessage: "When will my car be ready?",
      lastMessageTime: "10:30 AM",
      channel: "whatsapp",
      unread: true,
      messages: [
        { id: "1", text: "Hi! I dropped off my BMW this morning for the full detailing package", sender: "customer", timestamp: "9:00 AM" },
        { id: "2", text: "Hello John! Yes, we have your vehicle. We're starting the process now.", sender: "business", timestamp: "9:15 AM" },
        { id: "3", text: "Great! How long will it take approximately?", sender: "customer", timestamp: "9:20 AM" },
        { id: "4", text: "The full package takes about 4-5 hours. Should be ready by 2 PM.", sender: "business", timestamp: "9:25 AM" },
        { id: "5", text: "When will my car be ready?", sender: "customer", timestamp: "10:30 AM" },
      ],
    },
    {
      id: "2",
      customerName: "Maria Garcia",
      lastMessage: "Thank you for the service!",
      lastMessageTime: "Yesterday",
      channel: "instagram",
      unread: false,
      messages: [
        { id: "1", text: "Hi! I saw your Instagram page and I'm interested in ceramic coating", sender: "customer", timestamp: "Yesterday 10:00 AM" },
        { id: "2", text: "Hello Maria! Thanks for reaching out. We offer premium ceramic coating starting at $800.", sender: "business", timestamp: "Yesterday 10:15 AM" },
        { id: "3", text: "That sounds good. How long does the coating last?", sender: "customer", timestamp: "Yesterday 10:20 AM" },
        { id: "4", text: "Our ceramic coating lasts 2-5 years depending on the package. We also include a warranty!", sender: "business", timestamp: "Yesterday 10:30 AM" },
        { id: "5", text: "Perfect! I'd like to book an appointment for next week", sender: "customer", timestamp: "Yesterday 11:00 AM" },
        { id: "6", text: "Great! I've scheduled you for Tuesday at 9 AM. See you then!", sender: "business", timestamp: "Yesterday 11:15 AM" },
        { id: "7", text: "Thank you for the service!", sender: "customer", timestamp: "Yesterday 3:00 PM" },
      ],
    },
    {
      id: "3",
      customerName: "Alex Johnson",
      lastMessage: "Can I schedule for tomorrow?",
      lastMessageTime: "2 days ago",
      channel: "facebook",
      unread: true,
      messages: [
        { id: "1", text: "Hello, do you have availability this week?", sender: "customer", timestamp: "2 days ago 2:00 PM" },
        { id: "2", text: "Hi Alex! Yes, we have slots available. What service are you interested in?", sender: "business", timestamp: "2 days ago 2:10 PM" },
        { id: "3", text: "I need interior deep cleaning for my SUV", sender: "customer", timestamp: "2 days ago 2:15 PM" },
        { id: "4", text: "Can I schedule for tomorrow?", sender: "customer", timestamp: "2 days ago 2:30 PM" },
      ],
    },
    {
      id: "4",
      customerName: "Sarah Williams",
      lastMessage: "Is the paint correction worth it?",
      lastMessageTime: "3 days ago",
      channel: "whatsapp",
      unread: false,
      messages: [
        { id: "1", text: "I have some scratches on my car door. Can you help?", sender: "customer", timestamp: "3 days ago 11:00 AM" },
        { id: "2", text: "Hello Sarah! Yes, we can help with that. We offer paint correction services.", sender: "business", timestamp: "3 days ago 11:10 AM" },
        { id: "3", text: "How much would that cost?", sender: "customer", timestamp: "3 days ago 11:15 AM" },
        { id: "4", text: "Paint correction starts at $300 depending on the severity. We can assess it for free.", sender: "business", timestamp: "3 days ago 11:20 AM" },
        { id: "5", text: "Is the paint correction worth it?", sender: "customer", timestamp: "3 days ago 11:30 AM" },
        { id: "6", text: "Absolutely! It will restore your car's finish and remove those scratches completely.", sender: "business", timestamp: "3 days ago 11:35 AM" },
      ],
    },
    {
      id: "5",
      customerName: "Michael Chen",
      lastMessage: "Just dropped off the keys at reception",
      lastMessageTime: "Today 8:45 AM",
      channel: "telegram",
      unread: false,
      messages: [
        { id: "1", text: "Good morning! I'm on my way for my 9 AM appointment", sender: "customer", timestamp: "8:30 AM" },
        { id: "2", text: "Good morning Michael! We're ready for you. See you soon!", sender: "business", timestamp: "8:35 AM" },
        { id: "3", text: "Just dropped off the keys at reception", sender: "customer", timestamp: "8:45 AM" },
        { id: "4", text: "Perfect! We'll take good care of your Mercedes. Updates coming soon!", sender: "business", timestamp: "8:50 AM" },
      ],
    },
    {
      id: "6",
      customerName: "Emma Davis",
      lastMessage: "Can you send me some photos?",
      lastMessageTime: "Today 9:15 AM",
      channel: "instagram",
      unread: true,
      messages: [
        { id: "1", text: "Hi! My car has been there for 2 hours now. Any updates?", sender: "customer", timestamp: "9:00 AM" },
        { id: "2", text: "Hello Emma! Yes, we're about 60% done with the exterior detailing. Looking great!", sender: "business", timestamp: "9:05 AM" },
        { id: "3", text: "That's awesome! I'm excited to see it", sender: "customer", timestamp: "9:10 AM" },
        { id: "4", text: "Can you send me some photos?", sender: "customer", timestamp: "9:15 AM" },
      ],
    },
    {
      id: "7",
      customerName: "David Martinez",
      lastMessage: "What's included in the premium package?",
      lastMessageTime: "Today 7:30 AM",
      channel: "whatsapp",
      unread: true,
      messages: [
        { id: "1", text: "Hi, I'm looking to get a full detail for my Audi", sender: "customer", timestamp: "7:00 AM" },
        { id: "2", text: "Good morning David! We have several packages available. What are you looking for?", sender: "business", timestamp: "7:10 AM" },
        { id: "3", text: "Something comprehensive, both interior and exterior", sender: "customer", timestamp: "7:15 AM" },
        { id: "4", text: "I'd recommend our Premium Package. It includes everything!", sender: "business", timestamp: "7:20 AM" },
        { id: "5", text: "What's included in the premium package?", sender: "customer", timestamp: "7:30 AM" },
      ],
    },
    {
      id: "8",
      customerName: "Lisa Anderson",
      lastMessage: "The car looks amazing! Worth every penny",
      lastMessageTime: "Yesterday 5:00 PM",
      channel: "facebook",
      unread: false,
      messages: [
        { id: "1", text: "Hi! I'd like to book a ceramic coating for my new Tesla", sender: "customer", timestamp: "Last week" },
        { id: "2", text: "Congratulations on the new Tesla! We'd love to protect it with our ceramic coating.", sender: "business", timestamp: "Last week" },
        { id: "3", text: "How much for the 5-year package?", sender: "customer", timestamp: "Last week" },
        { id: "4", text: "$1,200 for the 5-year premium ceramic coating with warranty.", sender: "business", timestamp: "Last week" },
        { id: "5", text: "Booked! See you Saturday morning", sender: "customer", timestamp: "6 days ago" },
        { id: "6", text: "The car looks amazing! Worth every penny", sender: "customer", timestamp: "Yesterday 5:00 PM" },
      ],
    },
    {
      id: "9",
      customerName: "Robert Taylor",
      lastMessage: "Do you offer mobile detailing?",
      lastMessageTime: "Today 6:45 AM",
      channel: "viber",
      unread: true,
      messages: [
        { id: "1", text: "Hello, I saw you on social media", sender: "customer", timestamp: "6:30 AM" },
        { id: "2", text: "Hi Robert! Thanks for reaching out. How can we help you today?", sender: "business", timestamp: "6:35 AM" },
        { id: "3", text: "I have a very busy schedule and can't come to your location", sender: "customer", timestamp: "6:40 AM" },
        { id: "4", text: "Do you offer mobile detailing?", sender: "customer", timestamp: "6:45 AM" },
      ],
    },
    {
      id: "10",
      customerName: "Jennifer White",
      lastMessage: "Perfect! I'll be there at 10",
      lastMessageTime: "Today 9:00 AM",
      channel: "whatsapp",
      unread: false,
      messages: [
        { id: "1", text: "Good morning! I need to reschedule my appointment from today to tomorrow", sender: "customer", timestamp: "8:30 AM" },
        { id: "2", text: "Good morning Jennifer! No problem. We have a slot at 10 AM tomorrow. Does that work?", sender: "business", timestamp: "8:40 AM" },
        { id: "3", text: "Yes, that's perfect! Thank you", sender: "customer", timestamp: "8:45 AM" },
        { id: "4", text: "Great! See you tomorrow at 10 AM. We'll send you a reminder.", sender: "business", timestamp: "8:50 AM" },
        { id: "5", text: "Perfect! I'll be there at 10", sender: "customer", timestamp: "9:00 AM" },
      ],
    },
    {
      id: "11",
      customerName: "Thomas Brown",
      lastMessage: "How long will the headlight restoration take?",
      lastMessageTime: "2 hours ago",
      channel: "telegram",
      unread: true,
      messages: [
        { id: "1", text: "My headlights are very foggy. Can you fix that?", sender: "customer", timestamp: "3 hours ago" },
        { id: "2", text: "Hello Thomas! Yes, we offer headlight restoration service. It will make them crystal clear!", sender: "business", timestamp: "3 hours ago" },
        { id: "3", text: "Great! What's the price?", sender: "customer", timestamp: "2.5 hours ago" },
        { id: "4", text: "$150 for both headlights. Includes UV protection coating.", sender: "business", timestamp: "2.5 hours ago" },
        { id: "5", text: "How long will the headlight restoration take?", sender: "customer", timestamp: "2 hours ago" },
      ],
    },
    {
      id: "12",
      customerName: "Jessica Moore",
      lastMessage: "Can I add engine bay cleaning to my service?",
      lastMessageTime: "Yesterday 2:30 PM",
      channel: "instagram",
      unread: false,
      messages: [
        { id: "1", text: "Hi! I have an appointment tomorrow for interior detailing", sender: "customer", timestamp: "Yesterday 1:00 PM" },
        { id: "2", text: "Hello Jessica! Yes, we have you scheduled for 11 AM tomorrow.", sender: "business", timestamp: "Yesterday 1:15 PM" },
        { id: "3", text: "I was wondering if I could add more services", sender: "customer", timestamp: "Yesterday 2:00 PM" },
        { id: "4", text: "Of course! What would you like to add?", sender: "business", timestamp: "Yesterday 2:15 PM" },
        { id: "5", text: "Can I add engine bay cleaning to my service?", sender: "customer", timestamp: "Yesterday 2:30 PM" },
        { id: "6", text: "Absolutely! Engine bay cleaning is $100. I'll add it to your appointment.", sender: "business", timestamp: "Yesterday 2:35 PM" },
      ],
    },
    {
      id: "13",
      customerName: "Daniel Wilson",
      lastMessage: "Thanks! Booking now",
      lastMessageTime: "4 days ago",
      channel: "facebook",
      unread: false,
      messages: [
        { id: "1", text: "Do you guys do pet hair removal? My car is full of dog hair", sender: "customer", timestamp: "4 days ago 10:00 AM" },
        { id: "2", text: "Hi Daniel! Yes, we specialize in pet hair removal. It's included in our interior detail.", sender: "business", timestamp: "4 days ago 10:15 AM" },
        { id: "3", text: "That's a relief! How much for a full interior detail?", sender: "customer", timestamp: "4 days ago 10:30 AM" },
        { id: "4", text: "$180 for a complete interior detail with pet hair removal. Takes about 3 hours.", sender: "business", timestamp: "4 days ago 10:45 AM" },
        { id: "5", text: "Thanks! Booking now", sender: "customer", timestamp: "4 days ago 11:00 AM" },
      ],
    },
    {
      id: "14",
      customerName: "Amanda Harris",
      lastMessage: "Wow! Those before/after photos are impressive",
      lastMessageTime: "5 days ago",
      channel: "instagram",
      unread: false,
      messages: [
        { id: "1", text: "I just saw your post about paint correction. My car needs that!", sender: "customer", timestamp: "5 days ago 3:00 PM" },
        { id: "2", text: "Hello Amanda! Thanks for following us! Paint correction can really transform your vehicle.", sender: "business", timestamp: "5 days ago 3:15 PM" },
        { id: "3", text: "My black car has swirl marks all over it", sender: "customer", timestamp: "5 days ago 3:30 PM" },
        { id: "4", text: "Black cars show swirls the most! We have a 2-stage correction that would be perfect.", sender: "business", timestamp: "5 days ago 3:45 PM" },
        { id: "5", text: "Wow! Those before/after photos are impressive", sender: "customer", timestamp: "5 days ago 4:00 PM" },
      ],
    },
    {
      id: "15",
      customerName: "Christopher Lee",
      lastMessage: "I'll take the full package!",
      lastMessageTime: "1 week ago",
      channel: "whatsapp",
      unread: false,
      messages: [
        { id: "1", text: "Hi, I need my car detailed before I sell it", sender: "customer", timestamp: "1 week ago 9:00 AM" },
        { id: "2", text: "Hello Christopher! A detail can definitely help with resale value. What vehicle is it?", sender: "business", timestamp: "1 week ago 9:15 AM" },
        { id: "3", text: "2019 Honda Accord. It's in decent shape but needs a good cleaning", sender: "customer", timestamp: "1 week ago 9:30 AM" },
        { id: "4", text: "Perfect! Our Full Detail package would be ideal. $250 for complete interior/exterior.", sender: "business", timestamp: "1 week ago 9:45 AM" },
        { id: "5", text: "Does that include wax and tire shine?", sender: "customer", timestamp: "1 week ago 10:00 AM" },
        { id: "6", text: "Yes! Includes wash, clay bar, wax, interior vacuum, leather treatment, and tire dressing.", sender: "business", timestamp: "1 week ago 10:10 AM" },
        { id: "7", text: "I'll take the full package!", sender: "customer", timestamp: "1 week ago 10:20 AM" },
      ],
    },
  ];

  const handleSendMessage = () => {
    if (!message.trim()) return;

    toast({
      title: "Message Sent",
      description: "Your message has been sent successfully.",
    });
    setMessage("");
  };

  const handleConnectChannel = (channelName: string) => {
    toast({
      title: "Connect Account",
      description: `Please connect your ${channelName} account in Settings > Integrations first.`,
    });
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] p-4 sm:p-6 space-y-4 sm:space-y-6 pb-20 lg:pb-6">
      <div className="flex items-center gap-3">
        <MessageSquare className="h-6 w-6 sm:h-8 sm:w-8 text-primary flex-shrink-0" />
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground">{t("pages.chats.title")}</h1>
          <p className="text-sm sm:text-base text-muted-foreground">{t("pages.chats.subtitle")}</p>
        </div>
      </div>

      {/* Channel Filters */}
      <div className="flex gap-2 overflow-x-auto pb-2 -mx-4 px-4 sm:mx-0 sm:px-0">
        {chatChannels.map((channel) => {
          const Icon = channel.icon;
          return (
            <Button
              key={channel.id}
              variant={channel.connected ? "default" : "outline"}
              size="sm"
              className="flex items-center gap-2 whitespace-nowrap flex-shrink-0 text-xs sm:text-sm"
              onClick={() => !channel.connected && channel.id !== "all" && handleConnectChannel(channel.name)}
            >
              <Icon className="h-4 w-4" />
              <span className="hidden sm:inline">{channel.name}</span>
              <span className="sm:hidden">{channel.name.split(' ')[0]}</span>
              {channel.unreadCount > 0 && (
                <Badge variant="secondary" className="ml-1 h-5 px-1.5 text-xs">
                  {channel.unreadCount}
                </Badge>
              )}
            </Button>
          );
        })}
      </div>

      {/* Main Chat Area */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
        {/* Conversations List */}
        <Card className="col-span-1">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Conversations</CardTitle>
            <div className="relative mt-2">
              <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Search conversations..." className="pl-8" />
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <ScrollArea className="h-64 sm:h-[calc(100vh-24rem)]">
              {conversations.length === 0 ? (
                <div className="p-6 text-center text-sm text-muted-foreground">
                  No conversations yet. Connect your channels to start chatting with customers.
                </div>
              ) : (
                conversations.map((conv) => (
                  <div key={conv.id}>
                    <button
                      onClick={() => setSelectedConversation(conv.id)}
                      className={`w-full text-left p-4 hover:bg-accent/50 transition-colors ${
                        selectedConversation === conv.id ? "bg-accent" : ""
                      }`}
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <p className={`text-sm font-medium ${conv.unread ? "font-semibold" : ""}`}>
                              {conv.customerName}
                            </p>
                            {conv.unread && (
                              <div className="h-2 w-2 rounded-full bg-primary" />
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground truncate mt-1">
                            {conv.lastMessage}
                          </p>
                        </div>
                        <span className="text-xs text-muted-foreground whitespace-nowrap ml-2">
                          {conv.lastMessageTime}
                        </span>
                      </div>
                    </button>
                    <Separator />
                  </div>
                ))
              )}
            </ScrollArea>
          </CardContent>
        </Card>

        {/* Chat Window */}
        <Card className="col-span-1 md:col-span-2">
          {selectedConversation ? (
            <>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">
                    {conversations.find((c) => c.id === selectedConversation)?.customerName}
                  </CardTitle>
                  <Badge variant="outline">
                    {conversations.find((c) => c.id === selectedConversation)?.channel}
                  </Badge>
                </div>
              </CardHeader>
              <Separator />
              <CardContent className="flex flex-col h-[calc(100%-5rem)]">
                <ScrollArea className="flex-1 p-4">
                  <div className="space-y-4">
                    {conversations
                      .find((c) => c.id === selectedConversation)
                      ?.messages.map((msg) => (
                        <div
                          key={msg.id}
                          className={`flex ${msg.sender === "business" ? "justify-end" : "justify-start"}`}
                        >
                          <div
                            className={`rounded-lg p-3 max-w-[70%] ${
                              msg.sender === "business"
                                ? "bg-primary text-primary-foreground"
                                : "bg-muted"
                            }`}
                          >
                            <p className="text-sm">{msg.text}</p>
                            <span className="text-xs opacity-70 mt-1 block">
                              {msg.timestamp}
                            </span>
                          </div>
                        </div>
                      ))}
                  </div>
                </ScrollArea>
                <Separator className="my-4" />
                <div className="flex gap-2">
                  <Input
                    placeholder="Type your message..."
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    onKeyPress={(e) => e.key === "Enter" && handleSendMessage()}
                  />
                  <Button onClick={handleSendMessage} size="icon">
                    <Send className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </>
          ) : (
            <CardContent className="flex items-center justify-center h-full">
              <div className="text-center text-muted-foreground">
                <MessageSquare className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>Select a conversation to start chatting</p>
              </div>
            </CardContent>
          )}
        </Card>
      </div>

      {/* Info Banner */}
      <Card className="bg-primary/5 border-primary/20 hidden sm:block">
        <CardContent className="p-3 sm:p-4">
          <p className="text-xs sm:text-sm text-muted-foreground">
            <span className="font-semibold text-foreground">Connect your channels:</span> Go to Settings → Integrations 
            to connect WhatsApp, Instagram, Facebook, Telegram, or Viber and start receiving customer messages.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
