// Lucide icon by name: categories store the icon name chosen in the admin.
// Only the icons in use are bundled (the full set weighs on the app size);
// an unknown name falls back to a book.
import {
  BarChart3,
  Biohazard,
  BookOpen,
  Boxes,
  Cloud,
  Box,
  Code,
  Code2,
  Database,
  FileSpreadsheet,
  GraduationCap,
  Megaphone,
  Monitor,
  Palette,
  PenTool,
  Server,
  Settings,
  Share2,
  Shield,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Target,
  Wifi,
  type LucideIcon,
  type LucideProps,
} from 'lucide-react-native';

const ICONS: Record<string, LucideIcon> = {
  BarChart3,
  Biohazard,
  BookOpen,
  Boxes,
  Cloud,
  Box,
  Code,
  Code2,
  Database,
  FileSpreadsheet,
  GraduationCap,
  Megaphone,
  Monitor,
  Palette,
  PenTool,
  Server,
  Settings,
  Share2,
  Shield,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Target,
  Wifi,
  Codesandbox: Box, // renamed in lucide 1.x
};

export function Icon({ name, ...props }: LucideProps & { name: string | null | undefined }) {
  const Glyph = (name && ICONS[name]) || BookOpen;
  return <Glyph {...props} />;
}
