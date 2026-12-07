import { useState, useRef, useEffect } from "react";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { Input } from "@/shared/ui/input";
import { Textarea } from "@/shared/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import {
  Camera,
  Mic,
  Send,
  Video,
  X,
  Loader2,
  Calendar,
  User,
  Car,
  Clock,
  DollarSign,
  Edit,
  FileText,
  Download,
} from "lucide-react";
import {
  Bar,
  BarChart as RechartsBarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart as RechartsPieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { supabase } from "@/shared/api/supabase/client";
import { getActiveNiche } from "@/niches";
import { useToast } from "@/shared/ui/use-toast";
import {
  AppointmentDataTracker,
  AppointmentData,
} from "@/core/ai/components/AppointmentDataTracker";
import { cn } from "@/shared/lib/utils";
import { captureChartAsImage, exportToPDF } from "@/core/reports/lib/reportExport";

interface AnalyticsChart {
  title: string;
  type?: "bar" | "pie";
  data: Array<{ name: string; value: number }>;
}

interface AgentPdfReport {
  title: string;
  subtitle: string;
  metrics: Array<{ label: string; value: string }>;
  paymentBreakdown?: Array<{ method: string; amount: number; count: number }>;
  additionalData?: Array<{ headers: string[]; rows: string[][] }>;
  filename?: string;
}

type SpeechRecognitionConstructor = new () => SpeechRecognition;

interface SpeechRecognition extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface SpeechRecognitionEvent {
  resultIndex: number;
  results: SpeechRecognitionResultList;
}

interface SpeechRecognitionErrorEvent {
  error: string;
}

interface SpeechWindow extends Window {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
}

interface Message {
  role: "user" | "assistant";
  content: string;
  image?: string;
  showAppointmentOptions?: boolean;
  charts?: AnalyticsChart[];
  pdfReport?: AgentPdfReport;
  pdfDownloadUrl?: string;
  pdfFilename?: string;
}

type UnknownRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is UnknownRecord =>
  !!value && typeof value === "object" && !Array.isArray(value);

const findEmbeddedAgentJson = (
  text: string,
): { parsed: UnknownRecord; raw: string } | null => {
  for (
    let start = text.indexOf("{");
    start !== -1;
    start = text.indexOf("{", start + 1)
  ) {
    let depth = 0;
    let inString = false;
    let escaped = false;

    for (let i = start; i < text.length; i++) {
      const char = text[i];

      if (inString) {
        if (escaped) escaped = false;
        else if (char === "\\") escaped = true;
        else if (char === '"') inString = false;
        continue;
      }

      if (char === '"') {
        inString = true;
      } else if (char === "{") {
        depth += 1;
      } else if (char === "}") {
        depth -= 1;
        if (depth === 0) {
          const raw = text.slice(start, i + 1);
          try {
            const parsed = JSON.parse(raw);
            if (
              isRecord(parsed) &&
              ("pdfReport" in parsed ||
                "charts" in parsed ||
                "content" in parsed)
            ) {
              return { parsed, raw };
            }
          } catch {
            break;
          }
        }
      }
    }
  }
  return null;
};

const normalizeCharts = (value: unknown): AnalyticsChart[] | undefined => {
  if (!Array.isArray(value)) return undefined;
  const charts = value
    .map((item) => {
      if (!isRecord(item)) return null;
      const data = Array.isArray(item.data)
        ? (item.data
            .map((row) => {
              if (!isRecord(row)) return null;
              const value = Number(row.value ?? 0);
              return Number.isFinite(value)
                ? { name: String(row.name ?? row.label ?? "Item"), value }
                : null;
            })
            .filter(Boolean) as Array<{ name: string; value: number }>)
        : [];
      return data.length
        ? {
            title: String(item.title ?? "Analytics"),
            type: item.type === "pie" ? "pie" : "bar",
            data,
          }
        : null;
    })
    .filter(Boolean) as AnalyticsChart[];
  return charts.length ? charts : undefined;
};

const normalizePdfReport = (value: unknown): AgentPdfReport | undefined => {
  if (!isRecord(value)) return undefined;
  return {
    title: String(value.title ?? "Business Report"),
    subtitle: String(value.subtitle ?? "Generated by AI Agent"),
    filename: value.filename ? String(value.filename) : undefined,
    metrics: Array.isArray(value.metrics)
      ? value.metrics.map((item) => {
          const metric = isRecord(item) ? item : {};
          return {
            label: String(metric.label ?? "Metric"),
            value: String(metric.value ?? "-"),
          };
        })
      : [],
    paymentBreakdown: Array.isArray(value.paymentBreakdown)
      ? value.paymentBreakdown.map((item) => {
          const payment = isRecord(item) ? item : {};
          return {
            method: String(payment.method ?? "Unknown"),
            amount: Number(payment.amount ?? 0),
            count: Number(payment.count ?? 0),
          };
        })
      : undefined,
    additionalData: Array.isArray(value.additionalData)
      ? value.additionalData.map((item) => {
          const section = isRecord(item) ? item : {};
          return {
            headers: Array.isArray(section.headers)
              ? section.headers.map((header) => String(header ?? ""))
              : [],
            rows: Array.isArray(section.rows)
              ? section.rows.map((row) =>
                  Array.isArray(row)
                    ? row.map((cell) => String(cell ?? ""))
                    : [],
                )
              : [],
          };
        })
      : undefined,
  };
};

const normalizeAgentResponse = (
  data: unknown,
): Pick<Message, "content" | "charts" | "pdfReport"> => {
  const root = isRecord(data) ? data : {};
  const nested = isRecord(root.message) ? root.message : root;
  let content = String(
    nested.content ??
      root.content ??
      "I apologize, but I couldn't process that request.",
  );
  let charts = normalizeCharts(nested.charts ?? root.charts);
  let pdfReport = normalizePdfReport(nested.pdfReport ?? root.pdfReport);

  const trimmed = content
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```$/i, "")
    .trim();
  let parsedFromContent: { parsed: UnknownRecord; raw: string } | null = null;

  try {
    const parsed = JSON.parse(trimmed);
    if (isRecord(parsed)) parsedFromContent = { parsed, raw: content };
  } catch {
    parsedFromContent = findEmbeddedAgentJson(content);
  }

  if (parsedFromContent) {
    const parsed = parsedFromContent.parsed;
    charts = charts ?? normalizeCharts(parsed.charts);
    pdfReport = pdfReport ?? normalizePdfReport(parsed.pdfReport);
    content =
      typeof parsed.content === "string"
        ? parsed.content
        : content.replace(parsedFromContent.raw, "").trim();
  }

  return {
    content: content.trim() || "Your report is ready.",
    charts,
    pdfReport,
  };
};

const isPdfRequest = (text: string): boolean =>
  /\b(pdf|download|export)\b/i.test(text);

export default function AIAgentPage() {
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content:
        "Hello! I'm your AI assistant for the detailing business. I can help you with:\n\n• Answering questions about detailing services\n• Analyzing your business data\n• Creating appointments using camera (show me the car!)\n\nHow can I help you today?",
    },
  ]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isCameraOpen, setCameraOpen] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [appointmentData, setAppointmentData] = useState<AppointmentData>({});
  const [showTracker, setShowTracker] = useState(false);
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);

  const isAppointmentComplete = !!(
    appointmentData.customerName &&
    appointmentData.customerPhone &&
    appointmentData.carMake &&
    appointmentData.carModel &&
    appointmentData.licensePlate &&
    appointmentData.service &&
    appointmentData.date &&
    appointmentData.time
  );
  const [interimTranscript, setInterimTranscript] = useState("");
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const finalTranscriptRef = useRef("");

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const { toast } = useToast();

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    return () => {
      messages.forEach((message) => {
        if (message.pdfDownloadUrl) URL.revokeObjectURL(message.pdfDownloadUrl);
      });
    };
  }, [messages]);

  const isCreateAppointmentIntent = (text: string): boolean => {
    const t = text.toLowerCase().trim();
    if (!t) return false;
    // Treat questions as Q&A, not appointment creation
    const questionStarters =
      /^(how|what|when|where|who|why|which|show|list|tell|give|do|does|did|is|are|was|were|can you (show|tell|list|give|find))\b/;
    if (questionStarters.test(t)) return false;
    if (t.includes("?")) return false;
    const createPatterns = [
      /\b(create|make|add|new|book|schedule|set\s?up)\b[^.?!]*\b(appointment|booking|visit)\b/,
      /\bbook (me|us|a|an)\b/,
      /\bi (want|need|would like) to (book|schedule|create|make|add)\b/,
    ];
    return createPatterns.some((p) => p.test(t));
  };

  const isQuestionOrDataLookup = (text: string): boolean => {
    const t = text.toLowerCase().trim();
    if (!t) return false;
    const questionStarters =
      /^(how|what|when|where|who|why|which|show|list|tell|give|find|search|analyze|analyse|calculate|compare|do|does|did|is|are|was|were|can|could|would|should)\b/;
    const dataWords =
      /\b(client|clients|customer|customers|vehicle|vehicles|car|cars|bmw|audi|mercedes|revenue|profit|profitable|payment|payments|service|services|appointment|appointments|staff|salary|warehouse|inventory|stock|report|analytics|chart|pdf)\b/;
    return t.includes("?") || questionStarters.test(t) || dataWords.test(t);
  };

  const extractAppointmentData = (conversation: Message[]): AppointmentData => {
    const allText = conversation.map((m) => m.content.toLowerCase()).join(" ");
    const data: AppointmentData = {};

    // Extract date (simple pattern matching)
    const datePatterns = [
      /(\d{1,2})\/(\d{1,2})\/(\d{4})/,
      /(\d{4})-(\d{1,2})-(\d{1,2})/,
      /(monday|tuesday|wednesday|thursday|friday|saturday|sunday)/i,
      /(today|tomorrow)/i,
    ];
    for (const pattern of datePatterns) {
      const match = allText.match(pattern);
      if (match) data.date = match[0];
    }

    // Extract time
    const timePattern = /(\d{1,2}):?(\d{2})?\s?(am|pm)?/i;
    const timeMatch = allText.match(timePattern);
    if (timeMatch) data.time = timeMatch[0];

    // Extract car make/model
    const carBrands = [
      "toyota",
      "honda",
      "ford",
      "bmw",
      "mercedes",
      "audi",
      "tesla",
      "chevrolet",
      "nissan",
      "volkswagen",
    ];
    for (const brand of carBrands) {
      if (allText.includes(brand)) {
        data.carMake = brand.charAt(0).toUpperCase() + brand.slice(1);
        break;
      }
    }

    // Extract license plate (simple pattern)
    const platePattern = /\b[A-Z0-9]{2,3}[-\s]?[A-Z0-9]{3,4}\b/i;
    const plateMatch = allText.match(platePattern);
    if (plateMatch) data.licensePlate = plateMatch[0];

    // Extract customer name (look for "my name is" or "i'm")
    const namePattern =
      /(?:my name is|i'm|i am)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/i;
    const nameMatch = allText.match(namePattern);
    if (nameMatch) data.customerName = nameMatch[1];

    // Extract phone
    const phonePattern =
      /(\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/;
    const phoneMatch = allText.match(phonePattern);
    if (phoneMatch) data.customerPhone = phoneMatch[0];

    // Extract service type
    const services = [
      "wash",
      "detailing",
      "polish",
      "wax",
      "interior",
      "ceramic",
      "coating",
    ];
    for (const service of services) {
      if (allText.includes(service)) {
        data.service = service.charAt(0).toUpperCase() + service.slice(1);
        break;
      }
    }

    // Extract price
    const pricePattern = /\$?\d+(?:\.\d{2})?/;
    const priceMatch = allText.match(pricePattern);
    if (
      priceMatch &&
      (allText.includes("price") ||
        allText.includes("cost") ||
        allText.includes("$"))
    ) {
      data.price = priceMatch[0];
    }

    return data;
  };

  const safeFilename = (value: string) =>
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "ai-report";

  const handleDownloadPdf = async (
    report: AgentPdfReport,
    charts?: AnalyticsChart[],
    messageIndex?: number,
  ) => {
    try {
      const chartImages = charts?.length
        ? ((
            await Promise.all(
              charts.map(async (chart, index) => {
                const dataUrl = await captureChartAsImage(
                  `ai-chart-${messageIndex ?? messages.length - 1}-${index}`,
                );
                return dataUrl ? { title: chart.title, dataUrl } : null;
              }),
            )
          ).filter(Boolean) as Array<{ title: string; dataUrl: string }>)
        : [];

      const filename = report.filename
        ? safeFilename(report.filename)
        : safeFilename(report.title);
      const pdfBlob = exportToPDF(
        { ...report, chartImages },
        filename,
      );
      const pdfDownloadUrl = URL.createObjectURL(pdfBlob);

      setMessages((prev) =>
        prev.map((message, index) =>
          index === messageIndex
            ? { ...message, pdfDownloadUrl, pdfFilename: `${filename}.pdf` }
            : message,
        ),
      );
      toast({
        title: "PDF report ready",
        description: "If your browser blocked the download, use the link in chat.",
      });
    } catch (err) {
      console.error("PDF download failed:", err);
      toast({
        title: "Could not download PDF",
        description: err instanceof Error ? err.message : "Unknown error",
        variant: "destructive",
      });
    }
  };

  const renderChart = (chart: AnalyticsChart, chartId: string) => {
    const chartType = chart.type || "bar";
    const palette = [
      "hsl(var(--chart-2))",
      "hsl(var(--primary))",
      "hsl(var(--chart-3))",
      "hsl(var(--chart-4))",
      "hsl(var(--accent))",
    ];

    return (
      <div
        id={chartId}
        className="mt-4 rounded-lg border border-border bg-card p-4"
      >
        <h4 className="mb-3 text-sm font-semibold text-foreground">
          {chart.title}
        </h4>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            {chartType === "pie" ? (
              <RechartsPieChart>
                <Tooltip
                  contentStyle={{
                    background: "hsl(var(--card))",
                    border: "1px solid hsl(var(--border))",
                    color: "hsl(var(--foreground))",
                  }}
                />
                <Pie
                  data={chart.data}
                  dataKey="value"
                  nameKey="name"
                  outerRadius={88}
                  label
                >
                  {chart.data.map((_, index) => (
                    <Cell
                      key={`cell-${index}`}
                      fill={palette[index % palette.length]}
                    />
                  ))}
                </Pie>
              </RechartsPieChart>
            ) : (
              <RechartsBarChart
                data={chart.data}
                margin={{ top: 8, right: 8, left: 0, bottom: 24 }}
              >
                <CartesianGrid
                  stroke="hsl(var(--border))"
                  strokeDasharray="3 3"
                />
                <XAxis
                  dataKey="name"
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={12}
                  angle={-20}
                  textAnchor="end"
                  height={60}
                />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
                <Tooltip
                  contentStyle={{
                    background: "hsl(var(--card))",
                    border: "1px solid hsl(var(--border))",
                    color: "hsl(var(--foreground))",
                  }}
                />
                <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                  {chart.data.map((_, index) => (
                    <Cell
                      key={`bar-${index}`}
                      fill={palette[index % palette.length]}
                    />
                  ))}
                </Bar>
              </RechartsBarChart>
            )}
          </ResponsiveContainer>
        </div>
      </div>
    );
  };

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        streamRef.current = stream;
        setCameraOpen(true);
      }
    } catch (error) {
      toast({
        title: "Camera Error",
        description: "Could not access camera",
        variant: "destructive",
      });
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
    setCapturedImage(null);
  };

  const captureImage = () => {
    if (videoRef.current && canvasRef.current) {
      const canvas = canvasRef.current;
      const video = videoRef.current;
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(video, 0, 0);
        const imageData = canvas.toDataURL("image/jpeg", 0.8);
        setCapturedImage(imageData);
        stopCamera();
      }
    }
  };

  const startRecording = () => {
    try {
      const speechWindow = window as SpeechWindow;
      const SpeechRecognition =
        speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;

      if (!SpeechRecognition) {
        toast({
          title: "Not Supported",
          description:
            "Speech recognition is not supported in your browser. Try Chrome.",
          variant: "destructive",
        });
        return;
      }

      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = "en-US";
      recognition.maxAlternatives = 3; // Get multiple alternatives for better accuracy

      recognition.onstart = () => {
        setIsRecording(true);
        finalTranscriptRef.current = "";
        setInterimTranscript("");
      };

      recognition.onresult = (event: SpeechRecognitionEvent) => {
        let interim = "";

        // Process all results from the last result index
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const transcript = result[0].transcript;

          if (result.isFinal) {
            // Add final result to our accumulated final transcript
            finalTranscriptRef.current += transcript + " ";
            // Update input with accumulated final results
            setInput(finalTranscriptRef.current.trim());
            setInterimTranscript(""); // Clear interim when we get final
          } else {
            // Show interim results as preview
            interim += transcript;
          }
        }

        // Only update interim if we have one and no new finals
        if (interim && !event.results[event.results.length - 1].isFinal) {
          setInterimTranscript(interim);
        }
      };

      recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
        console.error("Speech recognition error:", event.error);
        setIsRecording(false);
        setInterimTranscript("");
        toast({
          title: "Error",
          description: `Speech recognition error: ${event.error}`,
          variant: "destructive",
        });
      };

      recognition.onend = () => {
        setIsRecording(false);
        setInterimTranscript("");
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (error) {
      console.error("Error starting speech recognition:", error);
      toast({
        title: "Microphone Error",
        description: "Could not start speech recognition",
        variant: "destructive",
      });
    }
  };

  const stopRecording = () => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      setIsRecording(false);
      setInterimTranscript("");
    }
  };

  const handleSaveClick = () => {
    if (
      !appointmentData.date ||
      !appointmentData.time ||
      !appointmentData.customerName
    ) {
      toast({
        title: "Missing Information",
        description: "Please provide at least date, time, and customer name",
        variant: "destructive",
      });
      return;
    }
    setShowConfirmDialog(true);
  };

  const handleAppointmentOptionSelect = (
    option: "manual" | "audio" | "photo",
  ) => {
    setShowTracker(true);
    setAppointmentData({});

    let message = "";
    switch (option) {
      case "manual":
        message =
          "Great! I've opened the appointment tracker above. Click on any field to enter the details.";
        break;
      case "audio":
        message =
          "Perfect! Use the microphone button below to record your audio with all the appointment details.";
        break;
      case "photo":
        message =
          "Excellent! Use the camera button below to take a photo of the vehicle, and I'll help extract the details.";
        break;
    }

    setMessages((prev) => [
      ...prev,
      {
        role: "assistant",
        content: message,
      },
    ]);
  };

  const saveAppointmentToCalendar = async () => {
    try {
      setShowConfirmDialog(false);

      // Find or create client
      let clientId: number;
      const { data: existingClient } = await supabase
        .from("clients")
        .select("id")
        .eq("name", appointmentData.customerName)
        .maybeSingle();

      if (existingClient) {
        clientId = existingClient.id;
      } else {
        const { data: newClient, error: clientError } = await supabase
          .from("clients")
          .insert({
            name: appointmentData.customerName,
            phone: appointmentData.customerPhone || null,
          })
          .select()
          .single();

        if (clientError) throw clientError;
        clientId = newClient.id;
      }

      // Find or create vehicle if we have car info
      let vehicleId: number | null = null;
      if (appointmentData.carMake && appointmentData.licensePlate) {
        const { data: existingVehicle } = await supabase
          .from("vehicles")
          .select("id")
          .eq("license_plate", appointmentData.licensePlate)
          .maybeSingle();

        if (existingVehicle) {
          vehicleId = existingVehicle.id;
        } else {
          const { data: newVehicle, error: vehicleError } = await supabase
            .from("vehicles")
            .insert({
              owner_id: clientId,
              brand: appointmentData.carMake,
              model: appointmentData.carModel || "Unknown",
              license_plate: appointmentData.licensePlate,
            })
            .select()
            .single();

          if (vehicleError) throw vehicleError;
          vehicleId = newVehicle.id;
        }
      }

      // Create appointment - combine date and time properly
      const dateTimeStr = `${appointmentData.date}T${appointmentData.time || "12:00"}`;
      const scheduledDate = new Date(dateTimeStr);

      // Validate date
      if (isNaN(scheduledDate.getTime())) {
        throw new Error("Invalid date or time format");
      }

      const { error: appointmentError } = await supabase
        .from("appointments")
        .insert({
          client_id: clientId,
          vehicle_id: vehicleId,
          scheduled_date: scheduledDate.toISOString(),
          start_time: scheduledDate.toISOString(),
          service_type: appointmentData.service || "General Service",
          estimated_cost: appointmentData.price
            ? parseFloat(appointmentData.price.replace(/[^0-9.]/g, ""))
            : null,
          status: "scheduled",
        });

      if (appointmentError) throw appointmentError;

      toast({
        title: "Success!",
        description: "Appointment saved to calendar",
      });

      // Reset appointment data
      setAppointmentData({});
      setShowTracker(false);
    } catch (error) {
      console.error("Error saving appointment:", error);
      toast({
        title: "Error",
        description: "Failed to save appointment",
        variant: "destructive",
      });
    }
  };

  const sendMessage = async () => {
    if (!input.trim() && !capturedImage) return;

    const userMessage: Message = {
      role: "user",
      content: input || "I'm showing you an image of a car",
      image: capturedImage || undefined,
    };

    setMessages((prev) => [...prev, userMessage]);
    const userInput = input;
    const shouldCloseAppointmentTracker =
      showTracker &&
      isQuestionOrDataLookup(userInput) &&
      !isCreateAppointmentIntent(userInput);
    if (shouldCloseAppointmentTracker) {
      setShowTracker(false);
      setAppointmentData({});
    }
    setInput("");
    setIsLoading(true);

    try {
      // Only show appointment creation flow on an explicit create intent
      if (isCreateAppointmentIntent(userInput)) {
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content:
              "Great! I can help you create a new appointment. Please choose how you would like to proceed:",
            showAppointmentOptions: true,
          },
        ]);
        setCapturedImage(null);
        setIsLoading(false);
        return;
      }

      console.log("Sending message to AI agent...");

      const { data, error } = await supabase.functions.invoke("ai-agent", {
        body: {
          messages: [
            ...messages.map((m) => ({ role: m.role, content: m.content })),
            {
              role: "user",
              content: userInput || "I'm showing you an image of a car",
            },
          ],
          image: capturedImage,
          context: getActiveNiche().aiContext,
        },
      });

      console.log("AI agent response:", data);
      console.log("AI agent error:", error);

      if (error) {
        console.error("Supabase function error:", error);
        throw new Error(error.message || "Failed to call AI agent");
      }

      if (data?.error) {
        console.error("AI agent returned error:", data.error);
        throw new Error(data.error);
      }

      const { content, charts, pdfReport } = normalizeAgentResponse(data);
      const shouldAutoDownloadPdf = !!pdfReport && isPdfRequest(userInput);

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: shouldAutoDownloadPdf
            ? `${content}\n\nYour PDF report is ready. Download should start automatically.`
            : content,
          charts,
          pdfReport,
        },
      ]);
      setCapturedImage(null);

      if (shouldAutoDownloadPdf) {
        window.setTimeout(
          () => handleDownloadPdf(pdfReport, charts, messages.length + 1),
          250,
        );
      }

      // Only extract appointment data when the appointment tracker is already active
      if (showTracker && !shouldCloseAppointmentTracker) {
        const newAppointmentData = extractAppointmentData([
          ...messages,
          userMessage,
          { role: "assistant", content },
        ]);
        setAppointmentData(newAppointmentData);
      }
    } catch (error) {
      console.error("Error calling AI agent:", error);

      let errorMessage = "Failed to get response from AI agent";
      if (error instanceof Error) {
        errorMessage = error.message;
      }

      toast({
        title: "Error",
        description: errorMessage,
        variant: "destructive",
      });

      // Remove the user message since the request failed
      setMessages((prev) => prev.slice(0, -1));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="container mx-auto px-6 py-8 h-[calc(100vh-8rem)] flex flex-col">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-foreground">
          AI Detailing Assistant
        </h1>
        <p className="text-muted-foreground">
          Your smart helper for appointments, analysis, and questions
        </p>
      </div>

      <Card className="flex-1 flex flex-col">
        <CardContent className="flex-1 flex flex-col p-6">
          {/* Messages */}
          <div className="flex-1 overflow-y-auto space-y-4 mb-4">
            {messages.map((message, index) => (
              <div key={index}>
                <div
                  className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[80%] rounded-lg p-4 ${
                      message.role === "user"
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-foreground"
                    }`}
                  >
                    {message.image && (
                      <img
                        src={message.image}
                        alt="Captured"
                        className="mb-2 rounded-lg max-w-full h-auto"
                      />
                    )}
                    <p className="whitespace-pre-wrap">{message.content}</p>
                    {message.charts?.map((chart, chartIndex) => (
                      <div key={`${index}-${chartIndex}`}>
                        {renderChart(chart, `ai-chart-${index}-${chartIndex}`)}
                      </div>
                    ))}
                    {message.pdfReport && (
                      <div className="mt-4 flex flex-wrap items-center gap-2">
                        <Button
                          onClick={() =>
                            handleDownloadPdf(
                              message.pdfReport!,
                              message.charts,
                              index,
                            )
                          }
                          variant="outline"
                          className="gap-2"
                        >
                          <Download className="h-4 w-4" />
                          Generate PDF
                        </Button>
                        {message.pdfDownloadUrl && (
                          <Button asChild variant="secondary" className="gap-2">
                            <a
                              href={message.pdfDownloadUrl}
                              download={message.pdfFilename || "ai-report.pdf"}
                            >
                              <FileText className="h-4 w-4" />
                              Open saved PDF
                            </a>
                          </Button>
                        )}
                      </div>
                    )}

                    {/* Show appointment option buttons */}
                    {message.showAppointmentOptions && (
                      <div className="mt-4 space-y-2">
                        <Button
                          onClick={() =>
                            handleAppointmentOptionSelect("manual")
                          }
                          variant="outline"
                          className="w-full justify-start gap-3 h-auto py-3"
                        >
                          <Edit className="h-5 w-5" />
                          <div className="text-left">
                            <div className="font-semibold">
                              Manually fill in all details
                            </div>
                            <div className="text-xs text-muted-foreground">
                              Click on each field to enter information
                            </div>
                          </div>
                        </Button>
                        <Button
                          onClick={() => handleAppointmentOptionSelect("audio")}
                          variant="outline"
                          className="w-full justify-start gap-3 h-auto py-3"
                        >
                          <Mic className="h-5 w-5" />
                          <div className="text-left">
                            <div className="font-semibold">Record an audio</div>
                            <div className="text-xs text-muted-foreground">
                              Tell me all the appointment details
                            </div>
                          </div>
                        </Button>
                        <Button
                          onClick={() => handleAppointmentOptionSelect("photo")}
                          variant="outline"
                          className="w-full justify-start gap-3 h-auto py-3"
                        >
                          <Camera className="h-5 w-5" />
                          <div className="text-left">
                            <div className="font-semibold">
                              Take a photo of the car
                            </div>
                            <div className="text-xs text-muted-foreground">
                              Capture the vehicle and I'll extract details
                            </div>
                          </div>
                        </Button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Show appointment tracker after assistant's message if tracker is active */}
                {showTracker &&
                  message.role === "assistant" &&
                  index === messages.length - 1 && (
                    <div className="mt-4 max-w-[80%]">
                      <AppointmentDataTracker
                        data={appointmentData}
                        visible={showTracker}
                        onDataUpdate={setAppointmentData}
                        isComplete={isAppointmentComplete}
                      />
                      <Button
                        onClick={handleSaveClick}
                        className={cn(
                          "mt-2 w-full transition-all duration-300",
                          isAppointmentComplete
                            ? "bg-[hsl(var(--chart-2))] hover:bg-[hsl(var(--chart-2))]/90 text-primary-foreground"
                            : "bg-muted text-muted-foreground cursor-not-allowed",
                        )}
                        disabled={!isAppointmentComplete}
                      >
                        <Calendar className="mr-2 h-4 w-4" />
                        Save to Calendar
                      </Button>
                    </div>
                  )}
              </div>
            ))}
            {isLoading && (
              <div className="flex justify-start">
                <div className="bg-muted text-foreground rounded-lg p-4">
                  <Loader2 className="h-5 w-5 animate-spin" />
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Camera Preview */}
          {isCameraOpen && (
            <div className="mb-4 relative">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                className="w-full rounded-lg"
              />
              <div className="absolute bottom-4 left-1/2 transform -translate-x-1/2 flex gap-2">
                <Button onClick={captureImage} size="lg">
                  <Camera className="h-5 w-5 mr-2" />
                  Capture
                </Button>
                <Button onClick={stopCamera} variant="destructive" size="lg">
                  <X className="h-5 w-5" />
                </Button>
              </div>
            </div>
          )}

          {/* Captured Image Preview */}
          {capturedImage && (
            <div className="mb-4 relative">
              <img
                src={capturedImage}
                alt="Captured"
                className="w-full rounded-lg"
              />
              <Button
                onClick={() => setCapturedImage(null)}
                variant="destructive"
                size="sm"
                className="absolute top-2 right-2"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          )}

          {/* Input Area */}
          <div className="flex gap-2">
            <Button
              onClick={isCameraOpen ? stopCamera : startCamera}
              variant="outline"
              size="icon"
              disabled={isLoading || !!capturedImage}
            >
              <Camera className="h-5 w-5" />
            </Button>

            <Button
              onClick={isRecording ? stopRecording : startRecording}
              variant={isRecording ? "destructive" : "outline"}
              size="icon"
              disabled={isLoading}
            >
              <Mic className="h-5 w-5" />
            </Button>

            <div className="flex-1 relative">
              <Input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyPress={(e) =>
                  e.key === "Enter" && !e.shiftKey && sendMessage()
                }
                placeholder="Ask a question or describe what you need..."
                disabled={isLoading}
                className="w-full"
              />
              {interimTranscript && (
                <div className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground/50 pointer-events-none text-sm">
                  {interimTranscript}
                </div>
              )}
            </div>

            <Button
              onClick={sendMessage}
              disabled={isLoading || (!input.trim() && !capturedImage)}
            >
              <Send className="h-5 w-5" />
            </Button>
          </div>

          {/* Hidden canvas for image capture */}
          <canvas ref={canvasRef} className="hidden" />
        </CardContent>
      </Card>

      {/* Confirmation Dialog */}
      <Dialog open={showConfirmDialog} onOpenChange={setShowConfirmDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Confirm Appointment Details</DialogTitle>
            <DialogDescription>
              Please review the appointment details before saving to calendar.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            {appointmentData.customerName && (
              <div className="flex items-start gap-3">
                <User className="h-5 w-5 text-muted-foreground mt-0.5" />
                <div>
                  <p className="text-sm font-medium">Customer</p>
                  <p className="text-sm text-muted-foreground">
                    {appointmentData.customerName}
                  </p>
                  {appointmentData.customerPhone && (
                    <p className="text-sm text-muted-foreground">
                      {appointmentData.customerPhone}
                    </p>
                  )}
                </div>
              </div>
            )}

            {(appointmentData.date || appointmentData.time) && (
              <div className="flex items-start gap-3">
                <Calendar className="h-5 w-5 text-muted-foreground mt-0.5" />
                <div>
                  <p className="text-sm font-medium">Date & Time</p>
                  <p className="text-sm text-muted-foreground">
                    {appointmentData.date}{" "}
                    {appointmentData.time && `at ${appointmentData.time}`}
                  </p>
                </div>
              </div>
            )}

            {(appointmentData.carMake || appointmentData.licensePlate) && (
              <div className="flex items-start gap-3">
                <Car className="h-5 w-5 text-muted-foreground mt-0.5" />
                <div>
                  <p className="text-sm font-medium">Vehicle</p>
                  {appointmentData.carMake && (
                    <p className="text-sm text-muted-foreground">
                      {appointmentData.carMake} {appointmentData.carModel}
                    </p>
                  )}
                  {appointmentData.licensePlate && (
                    <p className="text-sm text-muted-foreground">
                      {appointmentData.licensePlate}
                    </p>
                  )}
                </div>
              </div>
            )}

            {appointmentData.service && (
              <div className="flex items-start gap-3">
                <Clock className="h-5 w-5 text-muted-foreground mt-0.5" />
                <div>
                  <p className="text-sm font-medium">Service</p>
                  <p className="text-sm text-muted-foreground">
                    {appointmentData.service}
                  </p>
                </div>
              </div>
            )}

            {appointmentData.price && (
              <div className="flex items-start gap-3">
                <DollarSign className="h-5 w-5 text-muted-foreground mt-0.5" />
                <div>
                  <p className="text-sm font-medium">Price</p>
                  <p className="text-sm text-muted-foreground">
                    {appointmentData.price}
                  </p>
                </div>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowConfirmDialog(false)}
            >
              Cancel
            </Button>
            <Button onClick={saveAppointmentToCalendar}>Confirm & Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
