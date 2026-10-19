import {
  Home, ShoppingBasket, Bus, Plug, HeartPulse, GraduationCap, Users, Send, ShieldCheck, Clapperboard, ShoppingBag, Repeat, HandHeart, Briefcase, Percent, CircleEllipsis,
  Wallet, Store, Laptop, BadgePercent, Gift, TrendingUp, Building2, Landmark, PartyPopper, PiggyBank, Umbrella, Plane, Car, Heart, Rocket, Target, Coins, Gem, Banknote, CreditCard, Smartphone, Building, Bitcoin, BarChart3, LineChart, Hammer, Sprout, Globe, BookOpen, Baby, Shield, Star, type LucideProps,
} from 'lucide-react';
import type { ComponentType } from 'react';

const MAP: Record<string, ComponentType<LucideProps>> = {
  Home, ShoppingBasket, Bus, Plug, HeartPulse, GraduationCap, Users, Send, ShieldCheck, Clapperboard, ShoppingBag, Repeat, HandHeart, Briefcase, Percent, CircleEllipsis,
  Wallet, Store, Laptop, BadgePercent, Gift, TrendingUp, Building2, Landmark, PartyPopper, PiggyBank, Umbrella, Plane, Car, Heart, Rocket, Target, Coins, Gem, Banknote, CreditCard, Smartphone, Building, Bitcoin, BarChart3, LineChart, Hammer, Sprout, Globe, BookOpen, Baby, Shield, Star,
};
export const ICON_NAMES = Object.keys(MAP);

export function Icon({ name, ...props }: { name: string } & LucideProps) {
  const C = MAP[name] ?? CircleEllipsis;
  return <C aria-hidden="true" {...props} />;
}
