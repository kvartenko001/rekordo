import { Instagram, Mail, MessageCircle, MessageSquare, Send, Smartphone } from "lucide-react";
import { cn } from "@/shared/lib/utils";
import { useTranslation } from "react-i18next";
import { CHANNELS, CH_META, type Channel } from "../lib/chat";

const ICON: Record<Channel, React.ElementType> = { whatsapp: MessageCircle, instagram: Instagram, telegram: Send, app: Smartphone, sms: MessageSquare, email: Mail };

/** Round badge in the channel's colour: WhatsApp green, Instagram pink, Telegram blue, Rekordo lime… */
export function ChannelIcon({ ch, size = 20, className }: { ch: Channel; size?: number; className?: string }) {
  const Icon = ICON[ch];
  return (
    <span className={cn("inline-grid shrink-0 place-items-center rounded-full", ch === "app" ? "text-black" : "text-white", className)}
      style={{ width: size, height: size, background: ch === "instagram" ? "linear-gradient(45deg,#f58529,#dd2a7b 55%,#8134af)" : CH_META[ch].color }}>
      <Icon style={{ width: size * 0.56, height: size * 0.56 }} strokeWidth={2.4} />
    </span>
  );
}

/** Every channel as a pill: the ones this client can be reached on are bright, the others greyed out with why. */
export function ChannelPicker({ options, value, onChange }: { options: Channel[]; value: Channel; onChange: (c: Channel) => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap gap-1.5">
      {CHANNELS.map((c) => {
        const ok = options.includes(c);
        return (
          <button key={c} type="button" disabled={!ok} onClick={() => onChange(c)} title={ok ? CH_META[c].label : t(`chat.missing.${c}`)}
            className={cn("inline-flex items-center gap-1.5 rounded-full border py-1 pl-1 pr-3 text-xs transition-colors",
              !ok ? "cursor-not-allowed border-dashed opacity-35 grayscale" : value === c ? "border-foreground bg-foreground text-background" : "hover:border-foreground/40")}>
            <ChannelIcon ch={c} size={18} />{CH_META[c].label}
          </button>
        );
      })}
    </div>
  );
}
