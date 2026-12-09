import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/shared/ui/input-otp";
import { REGEXP_ONLY_DIGITS } from "input-otp";
import { FileText, Lock, LockOpen, Plus, Trash2, Upload, ExternalLink } from "lucide-react";
import { supabase } from "@/shared/api/supabase/client";
import { orgFilePath, signedUrl } from "@/shared/api/org";
import { useMembership } from "@/shared/api/organization";
import { useToast } from "@/shared/hooks/use-toast";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/shared/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/shared/ui/alert-dialog";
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

const KEYS = { type: "staffDocsPinType", code: "staffDocsPinCode" };

async function hashPin(pin: string): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(pin));
  return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** The four documents every studio keeps, as on the landing; anything else goes under "Other". */
const SLOTS = [
  { key: "passport", match: ["passport"] },
  { key: "id", match: ["id card", "id"] },
  { key: "permit", match: ["work permit", "permit"] },
  { key: "contract", match: ["working contract", "contract"] },
] as const;
const OTHER_TYPES = ["nda", "agreement", "other"] as const;
type DocType = (typeof SLOTS)[number]["key"] | (typeof OTHER_TYPES)[number];

const typeOf = (d: StaffDocument): DocType => {
  const v = (d.document_type || "").toLowerCase();
  const slot = SLOTS.find((s) => (s.match as readonly string[]).includes(v));
  if (slot) return slot.key;
  if (v === "nda") return "nda";
  if (v.includes("agreement")) return "agreement";
  return "other";
};

/**
 * Staff documents: blurred under a lock for everyone. Only the owner can unlock them,
 * with the PIN from Settings → Staff security. They lock again when the card closes.
 */
export function StaffDocumentsSection({ staffId }: { staffId: number }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { toast } = useToast();
  const membership = useMembership();
  const isOwner = membership.data?.role === "owner";
  const [documents, setDocuments] = useState<StaffDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [unlocked, setUnlocked] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [uploadType, setUploadType] = useState<DocType | null>(null);
  const [uploading, setUploading] = useState(false);
  const [docName, setDocName] = useState("");
  const [toDelete, setToDelete] = useState<StaffDocument | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const pinType = (localStorage.getItem(KEYS.type) as "4" | "6") || "4";
  const storedPin = localStorage.getItem(KEYS.code);

  useEffect(() => { setUnlocked(false); fetchDocs(); }, [staffId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (pinInput.length === parseInt(pinType)) validatePin();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pinInput, pinType]);

  const fetchDocs = async () => {
    setLoading(true);
    const { data, error } = await (supabase as any)
      .from("staff_documents").select("*").eq("staff_id", staffId).order("created_at", { ascending: false });
    if (!error) {
      // Private bucket: swap stored paths for short-lived signed URLs
      const withUrls = await Promise.all(((data || []) as StaffDocument[]).map(async (doc) => ({
        ...doc,
        file_url: (doc.file_path && (await signedUrl("staff-documents", doc.file_path))) || doc.file_url,
      })));
      setDocuments(withUrls);
    }
    setLoading(false);
  };

  const validatePin = async () => {
    if ((await hashPin(pinInput)) === storedPin) {
      setUnlocked(true); setPinOpen(false); setPinInput("");
      toast({ title: t("docs.unlocked") });
    } else {
      setPinInput("");
      toast({ title: t("docs.wrongPin"), variant: "destructive" });
    }
  };

  const requestUnlock = () => {
    if (!isOwner) { toast({ title: t("docs.ownerOnly") }); return; }
    if (!storedPin) {
      toast({ title: t("docs.noPin"), description: t("docs.noPinHint"), variant: "destructive" });
      navigate("/settings?section=staff-security");
      return;
    }
    setPinInput(""); setPinOpen(true);
  };

  const startUpload = (type: DocType) => {
    if (!unlocked) { requestUnlock(); return; }
    setDocName(""); setUploadType(type);
  };

  const handleUpload = async () => {
    const file = fileRef.current?.files?.[0];
    if (!file || !uploadType) { toast({ title: t("docs.chooseFile"), variant: "destructive" }); return; }
    setUploading(true);
    try {
      const ext = file.name.split(".").pop();
      const path = await orgFilePath(`staff-${staffId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`);
      const { error: upErr } = await supabase.storage.from("staff-documents").upload(path, file, { contentType: file.type, upsert: false });
      if (upErr) throw upErr;
      const storedType = { passport: "Passport", id: "ID Card", permit: "Work Permit", contract: "Working Contract", nda: "NDA", agreement: "Other Agreement", other: "Other" }[uploadType];
      const { error: insErr } = await (supabase as any).from("staff_documents").insert({
        staff_id: staffId, name: docName.trim() || t(`docs.type.${uploadType}`), document_type: storedType,
        file_url: path, file_path: path, mime_type: file.type, file_size: file.size,
      });
      if (insErr) throw insErr;
      toast({ title: t("docs.uploaded") });
      setUploadType(null);
      fetchDocs();
    } catch (e: any) {
      toast({ title: t("docs.uploadFailed"), description: e.message, variant: "destructive" });
    } finally {
      setUploading(false);
    }
  };

  const confirmDelete = async () => {
    const doc = toDelete; setToDelete(null);
    if (!doc) return;
    if (doc.file_path) await supabase.storage.from("staff-documents").remove([doc.file_path]);
    await (supabase as any).from("staff_documents").delete().eq("id", doc.id);
    fetchDocs();
  };

  const locked = !unlocked;
  const others = documents.filter((d) => !SLOTS.some((s) => s.key === typeOf(d)));

  return (
    <section className="rounded-xl border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold"><FileText className="h-4 w-4" />{t("staffCard.tabDocuments")}</h3>
        <div className="flex items-center gap-2">
          <span className="flex items-center gap-1.5 text-[11.5px] text-accent">
            {locked ? <Lock className="h-3.5 w-3.5" /> : <LockOpen className="h-3.5 w-3.5" />}
            {locked ? t("docs.ownerOnlyBadge") : t("docs.openUntilClose")}
          </span>
          {locked ? (
            isOwner && <Button size="sm" variant="outline" className="h-8 gap-1.5 border-accent/50" onClick={requestUnlock}><LockOpen className="h-3.5 w-3.5" />{t("docs.unlock")}</Button>
          ) : (
            <Button size="sm" variant="ghost" className="h-8 gap-1.5" onClick={() => setUnlocked(false)}><Lock className="h-3.5 w-3.5" />{t("docs.lock")}</Button>
          )}
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {SLOTS.map((slot) => {
          const doc = documents.find((d) => typeOf(d) === slot.key);
          return <DocTile key={slot.key} label={t(`docs.type.${slot.key}`)} doc={doc} locked={locked} loading={loading}
            onOpen={() => (locked ? requestUnlock() : doc ? window.open(doc.file_url, "_blank", "noopener") : startUpload(slot.key))}
            onDelete={doc && !locked ? () => setToDelete(doc) : undefined} />;
        })}
      </div>

      {(others.length > 0 || !locked) && (
        <div className="mt-3 space-y-1.5">
          {others.map((d) => (
            <div key={d.id} className="flex items-center gap-3 rounded-lg border px-3 py-2 text-sm">
              <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
              <span className={cn("min-w-0 flex-1 truncate", locked && "select-none blur-[5px]")}>{d.name}</span>
              <span className="text-xs text-muted-foreground">{t(`docs.type.${typeOf(d)}`)}</span>
              {locked ? <Lock className="h-3.5 w-3.5 text-accent" /> : (
                <>
                  <a href={d.file_url} target="_blank" rel="noreferrer" className="text-muted-foreground hover:text-foreground"><ExternalLink className="h-4 w-4" /></a>
                  <button type="button" onClick={() => setToDelete(d)} className="text-muted-foreground hover:text-destructive"><Trash2 className="h-4 w-4" /></button>
                </>
              )}
            </div>
          ))}
          {!locked && (
            <Button size="sm" variant="outline" className="w-full gap-1.5" onClick={() => startUpload("other")}><Plus className="h-4 w-4" />{t("docs.addOther")}</Button>
          )}
        </div>
      )}

      <Dialog open={pinOpen} onOpenChange={setPinOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Lock className="h-5 w-5 text-accent" />{t("docs.pinTitle")}</DialogTitle>
            <DialogDescription>{t("docs.pinText", { n: pinType })}</DialogDescription>
          </DialogHeader>
          <div className="flex justify-center py-4">
            <InputOTP maxLength={parseInt(pinType)} value={pinInput} onChange={setPinInput} pattern={REGEXP_ONLY_DIGITS} autoFocus>
              <InputOTPGroup>
                {Array.from({ length: parseInt(pinType) }).map((_, i) => <InputOTPSlot key={i} index={i} className="h-12 w-12 text-xl" />)}
              </InputOTPGroup>
            </InputOTP>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!uploadType} onOpenChange={(o) => !o && setUploadType(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{uploadType ? t(`docs.type.${uploadType}`) : ""}</DialogTitle>
            <DialogDescription>{t("docs.uploadText")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            {uploadType && !SLOTS.some((s) => s.key === uploadType) && (
              <div className="space-y-2">
                <Label>{t("docs.type.label")}</Label>
                <div className="flex flex-wrap gap-1.5">
                  {OTHER_TYPES.map((k) => (
                    <button key={k} type="button" onClick={() => setUploadType(k)}
                      className={cn("rounded-full border px-3 py-1 text-xs font-medium", uploadType === k && "border-accent bg-accent text-accent-foreground")}>
                      {t(`docs.type.${k}`)}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="space-y-2">
              <Label>{t("docs.name")}</Label>
              <Input placeholder={uploadType ? t(`docs.type.${uploadType}`) : ""} value={docName} onChange={(e) => setDocName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>{t("docs.file")}</Label>
              <Input ref={fileRef} type="file" accept="image/*,.pdf,.doc,.docx" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setUploadType(null)} disabled={uploading}>{t("common.cancel", { defaultValue: "Cancel" })}</Button>
            <Button onClick={handleUpload} disabled={uploading} className="gap-1.5"><Upload className="h-4 w-4" />{uploading ? t("docs.uploading") : t("docs.upload")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("docs.deleteTitle", { name: toDelete?.name ?? "" })}</AlertDialogTitle>
            <AlertDialogDescription>{t("docs.deleteText")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel", { defaultValue: "Cancel" })}</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">{t("docs.delete")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

/** A document card: a blurred page with a lock while locked, the real file once unlocked, "+ add" when empty. */
function DocTile({ label, doc, locked, loading, onOpen, onDelete }: {
  label: string; doc?: StaffDocument; locked: boolean; loading: boolean; onOpen: () => void; onDelete?: () => void;
}) {
  const { t } = useTranslation();
  const img = doc?.mime_type?.startsWith("image/");
  return (
    <div className="group relative">
      <button type="button" onClick={onOpen}
        className={cn("relative block aspect-[4/3] w-full overflow-hidden rounded-[10px] border bg-[#1d1d22] text-left transition-colors hover:border-accent/50",
          !doc && !locked && "border-dashed")}>
        {doc && img && !locked ? (
          <img src={doc.file_url} alt={doc.name} className="h-full w-full object-cover" />
        ) : doc || locked ? (
          <div className={cn("absolute inset-0 flex flex-col gap-[5px] p-2.5", locked && "opacity-80 blur-[3px]")}>
            {doc && img && locked ? <img src={doc.file_url} alt="" className="absolute inset-0 h-full w-full scale-110 object-cover blur-md" /> : (
              <>
                <i className="block h-[5px] w-3/5 rounded bg-[#8a8a92]" /><i className="block h-[5px] w-[85%] rounded bg-[#5b5b63]" />
                <i className="block h-[5px] w-[70%] rounded bg-[#5b5b63]" /><i className="block h-[5px] w-2/5 rounded bg-[#5b5b63]" />
                <b className="absolute bottom-[22px] right-[9px] aspect-[3/4] w-[22%] rounded bg-[#6b6b73]" />
              </>
            )}
          </div>
        ) : (
          <span className="absolute inset-0 grid place-items-center text-muted-foreground"><Plus className="h-5 w-5" /></span>
        )}
        {locked && (
          <span className="absolute left-1/2 top-[42%] grid h-7 w-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-accent/50 bg-[rgb(9_9_11/.75)] text-accent">
            <Lock className="h-3.5 w-3.5" />
          </span>
        )}
        {!locked && doc && !img && (
          <span className="absolute inset-0 grid place-items-center"><FileText className="h-7 w-7 text-muted-foreground" /></span>
        )}
      </button>
      <div className="mt-1.5 flex items-center justify-between gap-1">
        <small className="truncate text-xs font-medium">{label}</small>
        <span className={cn("text-[10.5px]", doc ? "text-accent" : "text-muted-foreground")}>
          {loading ? "" : doc ? t("docs.onFile") : t("docs.missing")}
        </span>
      </div>
      {onDelete && (
        <button type="button" onClick={onDelete} title={t("docs.delete")}
          className="absolute right-1.5 top-1.5 hidden h-6 w-6 place-items-center rounded-full bg-background/80 text-muted-foreground hover:text-destructive group-hover:grid">
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}
