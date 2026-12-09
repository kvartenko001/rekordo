import { useTranslation } from "react-i18next";
import { useEffect, useState } from "react";
import { Building2, MapPin, Phone, Globe } from "lucide-react";
import { useMembership } from "@/shared/api/organization";
import { useOrgSection, useSaveOrgSection } from "@/shared/api/orgSettings";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Textarea } from "@/shared/ui/textarea";
import { Label } from "@/shared/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { useToast } from "@/shared/hooks/use-toast";

const TYPES = ["Detailing studio", "Car wash", "Wrap and PPF studio", "Tuning workshop", "Mobile detailer", "Window tint studio"];
const COUNTRIES = ["Austria", "Germany", "Netherlands", "Switzerland", "Belgium", "Poland", "Czechia", "Ukraine", "United Kingdom", "Other"];
const MESSENGERS = ["WhatsApp", "Telegram", "Signal", "Viber", "Instagram"];

export interface Business {
  type: string; country: string; city: string; address: string; phone: string; messenger: string; messenger_handle: string;
  email: string; website: string; instagram: string; tiktok: string; about: string; founded: string; languages: string;
}
const EMPTY: Business = {
  type: "", country: "", city: "", address: "", phone: "", messenger: "", messenger_handle: "",
  email: "", website: "", instagram: "", tiktok: "", about: "", founded: "", languages: "",
};

/** The studio's public details: used on booking pages, invoices and the Rekordo Map listing. */
export default function BusinessDetailsSettings() {
  const { t } = useTranslation();
  const { toast } = useToast();
  const { data: me } = useMembership();
  const isOwner = me?.role === "owner";
  const { data: saved, loading } = useOrgSection<Business>("business", EMPTY);
  const save = useSaveOrgSection();
  const [name, setName] = useState("");
  const [f, setF] = useState<Business>(EMPTY);

  useEffect(() => {
    if (!loading) { setF(saved); setName(me?.org.name ?? ""); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, me?.org.name, JSON.stringify(saved)]);

  const set = (k: keyof Business) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const pick = (k: keyof Business) => (v: string) => setF({ ...f, [k]: v });
  const emailOk = !f.email || /^\S+@\S+\.\S+$/.test(f.email);
  const ok = name.trim().length > 1 && emailOk;
  const filled = [name, f.type, f.city, f.address, f.phone, f.email].filter((x) => x.trim()).length;

  const submit = () =>
    save.mutate({ key: "business", value: f, columns: { name: name.trim() } }, {
      onSuccess: () => toast({ title: t("biz.saved") }),
      onError: (e) => toast({ title: t("acc.saveFailed"), description: (e as Error).message, variant: "destructive" }),
    });

  const field = (k: keyof Business, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div className="space-y-1">
      <Label htmlFor={`bd-${k}`}>{label}</Label>
      <Input id={`bd-${k}`} value={f[k]} onChange={set(k)} disabled={!isOwner} {...props} />
    </div>
  );
  const select = (k: keyof Business, label: string, opts: string[]) => (
    <div className="space-y-1">
      <Label>{label}</Label>
      <Select value={f[k] || undefined} onValueChange={pick(k)} disabled={!isOwner}>
        <SelectTrigger><SelectValue placeholder={t("biz.choose")} /></SelectTrigger>
        <SelectContent>{opts.map((o) => <SelectItem key={o} value={o}>{t(`biz.opt.${o}`, { defaultValue: o })}</SelectItem>)}</SelectContent>
      </Select>
    </div>
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Building2 className="h-5 w-5" />{t("biz.title")}</CardTitle>
        <CardDescription>{t("biz.sub", { filled })}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-8">
        <section className="space-y-4">
          <div className="grid-cols-1 grid gap-4 sm:grid-cols-2">
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="bd-name">{t("biz.name")}</Label>
              <Input id="bd-name" value={name} onChange={(e) => setName(e.target.value)} disabled={!isOwner} />
            </div>
            {select("type", t("biz.type"), TYPES)}
            {field("founded", t("biz.founded"), { type: "date" })}
          </div>
          <div className="space-y-1">
            <Label htmlFor="bd-about">{t("biz.about")}</Label>
            <Textarea id="bd-about" rows={3} value={f.about} onChange={set("about")} disabled={!isOwner}
              placeholder={t("biz.aboutPh")} />
          </div>
        </section>

        <section className="space-y-4">
          <h4 className="flex items-center gap-2 font-medium"><MapPin className="h-4 w-4" />{t("biz.location")}</h4>
          <div className="grid-cols-1 grid gap-4 sm:grid-cols-2">
            {select("country", t("biz.country"), COUNTRIES)}
            {field("city", t("biz.city"))}
            <div className="sm:col-span-2">{field("address", t("biz.address"))}</div>
          </div>
        </section>

        <section className="space-y-4">
          <h4 className="flex items-center gap-2 font-medium"><Phone className="h-4 w-4" />{t("biz.contact")}</h4>
          <div className="grid-cols-1 grid gap-4 sm:grid-cols-2">
            {field("phone", t("biz.phone"), { type: "tel" })}
            {field("email", "Email", { type: "email" })}
            {select("messenger", t("biz.messenger"), MESSENGERS)}
            {field("messenger_handle", t("biz.handle"))}
            {field("languages", t("biz.langs"), { placeholder: t("biz.langsPh") })}
          </div>
        </section>

        <section className="space-y-4">
          <h4 className="flex items-center gap-2 font-medium"><Globe className="h-4 w-4" />{t("biz.online")}</h4>
          <div className="grid-cols-1 grid gap-4 sm:grid-cols-3">
            {field("website", t("biz.website"), { placeholder: "https://" })}
            {field("instagram", "Instagram", { placeholder: "@studio" })}
            {field("tiktok", "TikTok", { placeholder: "@studio" })}
          </div>
        </section>

        {!emailOk && <p className="text-sm text-destructive">{t("biz.checkEmail")}</p>}
        {isOwner
          ? <Button onClick={submit} disabled={!ok || save.isPending} className="w-full sm:w-auto">{save.isPending ? t("acc.saving") : t("biz.save")}</Button>
          : <p className="text-sm text-muted-foreground">{t("biz.ownerOnly")}</p>}
      </CardContent>
    </Card>
  );
}
