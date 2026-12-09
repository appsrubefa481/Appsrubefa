import {
  Bot, BookOpen, CalendarDays, ChartColumn, ClipboardCheck, CreditCard, FileText, GraduationCap, House, Layers, Link2,
  Megaphone, PencilLine, Receipt, Settings, ShieldCheck, Star, TrendingUp, User, Users, Wallet, type LucideIcon,
} from 'lucide-react';
import type { IconName } from '@/config/navigation';

const MAP: Record<IconName, LucideIcon> = {
  home: House, users: Users, user: User, graduation: GraduationCap, calendar: CalendarDays, clipboard: ClipboardCheck,
  wallet: Wallet, receipt: Receipt, card: CreditCard, book: BookOpen, megaphone: Megaphone, chart: ChartColumn,
  shield: ShieldCheck, bot: Bot, star: Star, trend: TrendingUp, link: Link2, layers: Layers, file: FileText,
  settings: Settings, pencil: PencilLine,
};

export function Icon({ name, className }: { name: IconName; className?: string }) {
  const C = MAP[name];
  return <C className={className ?? 'h-5 w-5'} aria-hidden="true" />;
}
