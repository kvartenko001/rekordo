import { useEffect, useRef, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/shared/ui/input-otp";
import { REGEXP_ONLY_DIGITS } from "input-otp";
import { FileText, Lock, Plus, Trash2, Upload, FileIcon, Download } from "lucide-react";
import { supabase } from "@/shared/api/supabase/client";
import { orgFilePath, signedUrl } from "@/shared/api/org";
import { useToast } from "@/shared/hooks/use-toast";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/shared/ui/dialog";
import { cn } from "@/shared/lib/utils";

interface StaffDocument {
  id: number;
  staff_id: number;
  name: string;
  document_type: string | null;
  file_url: string;
  file_path: string | null;
  mime_type: string | null;
  file_size: number | null;
  created_at: string;
}

interface Props {
  staffId: number;
}

const KEYS = {
  enabled: "staffDocsPinEnabled",
  type: "staffDocsPinType",
  code: "staffDocsPinCode",
  unlocked: "staffDocsUnlocked",
};

async function hashPin(pin: string): Promise<string> {
  const buf = new TextEncoder().encode(pin);
  const hash = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

const DOC_TYPES = ["Passport", "Working Contract", "ID Card", "NDA", "Other Agreement", "Other"];

export function StaffDocumentsSection({ staffId }: Props) {
  const [documents, setDocuments] = useState<StaffDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [unlocked, setUnlocked] = useState(false);
  const [pinDialogOpen, setPinDialogOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<"view" | null>(null);
  const [pinInput, setPinInput] = useState("");
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [docName, setDocName] = useState("");
  const [docType, setDocType] = useState("Passport");
  const fileRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const pinType = (localStorage.getItem(KEYS.type) as "4" | "6") || "4";
  const storedPin = localStorage.getItem(KEYS.code);
  const pinRequired = true;

  useEffect(() => {
    // Always require unlock when opening the employee card
    setUnlocked(!pinRequired);
  }, [pinRequired, staffId]);

  useEffect(() => {
    fetchDocs();
  }, [staffId]);

  useEffect(() => {
    if (pinInput.length === parseInt(pinType)) {
      validatePin();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pinInput, pinType]);

  const fetchDocs = async () => {
    setLoading(true);
    const { data, error } = await (supabase as any)
      .from("staff_documents")
      .select("*")
      .eq("staff_id", staffId)
      .order("created_at", { ascending: false });
    if (!error) {
      // Private bucket: swap stored paths for short-lived signed URLs
      const withUrls = await Promise.all(
        ((data || []) as StaffDocument[]).map(async (doc) => ({
          ...doc,
          file_url: (doc.file_path && (await signedUrl("staff-documents", doc.file_path))) || doc.file_url,
        })),
      );
      setDocuments(withUrls);
    }
    setLoading(false);
  };

  const validatePin = async () => {
    const hashed = await hashPin(pinInput);
    if (hashed === storedPin) {
      setUnlocked(true);
      setPinDialogOpen(false);
      setPinInput("");
      toast({ title: "Documents unlocked" });
    } else {
      setPinInput("");
      toast({ title: "Incorrect PIN", variant: "destructive" });
    }
  };

  const requestUnlock = () => {
    if (!storedPin) {
      toast({
        title: "PIN not configured",
        description: "Set a Staff Security PIN in Settings → Staff Security first.",
        variant: "destructive",
      });
      return;
    }
    setPendingAction("view");
    setPinInput("");
    setPinDialogOpen(true);
  };

  const handleUpload = async () => {
    const file = fileRef.current?.files?.[0];
    if (!file) {
      toast({ title: "Select a file", variant: "destructive" });
      return;
    }
    if (!docName.trim()) {
      toast({ title: "Enter a document name", variant: "destructive" });
      return;
    }
    setUploading(true);
    try {
      const ext = file.name.split(".").pop();
      const path = await orgFilePath(`staff-${staffId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`);
      const { error: upErr } = await supabase.storage
        .from("staff-documents")
        .upload(path, file, { contentType: file.type, upsert: false });
      if (upErr) throw upErr;
      const { error: insErr } = await (supabase as any).from("staff_documents").insert({
        staff_id: staffId,
        name: docName.trim(),
        document_type: docType,
        file_url: path, // private bucket: shown through a signed URL
        file_path: path,
        mime_type: file.type,
        file_size: file.size,
      });
      if (insErr) throw insErr;
      toast({ title: "Document uploaded" });
      setUploadOpen(false);
      setDocName("");
      setDocType("Passport");
      if (fileRef.current) fileRef.current.value = "";
      fetchDocs();
    } catch (e: any) {
      toast({ title: "Upload failed", description: e.message, variant: "destructive" });
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (doc: StaffDocument) => {
    if (!unlocked) {
      requestUnlock();
      return;
    }
    if (!confirm(`Delete "${doc.name}"?`)) return;
    if (doc.file_path) {
      await supabase.storage.from("staff-documents").remove([doc.file_path]);
    }
    await (supabase as any).from("staff_documents").delete().eq("id", doc.id);
    fetchDocs();
  };

  const isImage = (mime: string | null) => mime?.startsWith("image/");

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <CardTitle className="flex items-center gap-2">
          <FileText className="h-5 w-5" />
          Employee Documents
          {!unlocked && pinRequired && (
            <span className="ml-2 inline-flex items-center gap-1 text-xs font-normal text-muted-foreground">
              <Lock className="h-3 w-3" /> Locked
            </span>
          )}
        </CardTitle>
        <div className="flex gap-2">
          {!unlocked && pinRequired && (
            <Button size="sm" variant="outline" onClick={requestUnlock}>
              <Lock className="h-4 w-4 mr-2" />
              Unlock
            </Button>
          )}
          <Button size="sm" onClick={() => setUploadOpen(true)}>
            <Plus className="h-4 w-4 mr-2" />
            Add
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <p className="text-sm text-muted-foreground">Loading documents...</p>
        ) : documents.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No documents yet. Upload passports, contracts and other employee documents here.
          </p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
            {documents.map((doc) => {
              const locked = !unlocked && pinRequired;
              return (
                <div
                  key={doc.id}
                  className="group relative rounded-lg border bg-muted/30 overflow-hidden"
                >
                  <div className="aspect-square relative bg-muted flex items-center justify-center">
                    {isImage(doc.mime_type) ? (
                      <img
                        src={doc.file_url}
                        alt={doc.name}
                        className={cn(
                          "h-full w-full object-cover transition-all",
                          locked && "blur-xl scale-110"
                        )}
                      />
                    ) : (
                      <FileIcon
                        className={cn(
                          "h-16 w-16 text-muted-foreground transition-all",
                          locked && "blur-md opacity-50"
                        )}
                      />
                    )}
                    {locked && (
                      <button
                        type="button"
                        onClick={requestUnlock}
                        className="absolute inset-0 flex flex-col items-center justify-center bg-background/40 backdrop-blur-sm hover:bg-background/60 transition-colors"
                      >
                        <div className="bg-primary/10 p-3 rounded-full">
                          <Lock className="h-6 w-6 text-primary" />
                        </div>
                        <span className="mt-2 text-xs font-medium">Tap to unlock</span>
                      </button>
                    )}
                  </div>
                  <div className="p-2 space-y-1">
                    <p className={cn("text-sm font-medium truncate", locked && "blur-sm select-none")}>
                      {doc.name}
                    </p>
                    <p className="text-xs text-muted-foreground truncate">
                      {doc.document_type || "Document"}
                    </p>
                    {!locked && (
                      <div className="flex gap-1 pt-1">
                        <Button asChild size="sm" variant="outline" className="flex-1 h-7 px-2">
                          <a href={doc.file_url} target="_blank" rel="noreferrer">
                            <Download className="h-3 w-3 mr-1" />
                            <span className="text-xs">Open</span>
                          </a>
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 w-7 p-0 text-destructive hover:text-destructive"
                          onClick={() => handleDelete(doc)}
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>

      {/* PIN dialog */}
      <Dialog open={pinDialogOpen} onOpenChange={setPinDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Lock className="h-5 w-5 text-primary" />
              Enter Staff PIN
            </DialogTitle>
            <DialogDescription>
              Enter your {pinType}-digit PIN to unlock employee documents.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col items-center gap-4 py-4">
            <p className="text-sm text-muted-foreground text-center">
              Enter your {pinType}-digit Staff Security PIN to view documents.
            </p>
            <InputOTP
              maxLength={parseInt(pinType)}
              value={pinInput}
              onChange={setPinInput}
              pattern={REGEXP_ONLY_DIGITS}
              autoFocus
            >
              <InputOTPGroup>
                {Array.from({ length: parseInt(pinType) }).map((_, i) => (
                  <InputOTPSlot key={i} index={i} className="w-12 h-12 text-xl" />
                ))}
              </InputOTPGroup>
            </InputOTP>
          </div>
        </DialogContent>
      </Dialog>

      {/* Upload dialog */}
      <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Upload Document</DialogTitle>
            <DialogDescription>
              Add a passport, contract, or other document for this employee.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Document Name</Label>
              <Input
                placeholder="e.g. Passport - John Doe"
                value={docName}
                onChange={(e) => setDocName(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Type</Label>
              <select
                className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
                value={docType}
                onChange={(e) => setDocType(e.target.value)}
              >
                {DOC_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label>File</Label>
              <Input ref={fileRef} type="file" accept="image/*,.pdf,.doc,.docx" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setUploadOpen(false)} disabled={uploading}>
              Cancel
            </Button>
            <Button onClick={handleUpload} disabled={uploading}>
              <Upload className="h-4 w-4 mr-2" />
              {uploading ? "Uploading..." : "Upload"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
