// One consistent line-icon set (Lucide) for the whole app: buildings, build-menu groups, life areas and common actions.
// Use these instead of emojis. Icons are decorative (aria-hidden) unless given a label.
import {
  Award,
  Rainbow,
  Umbrella,
  FerrisWheel,
  TowerControl,
  PersonStanding,
  Signpost,
  OctagonMinus,
  Backpack,
  BookOpen,
  Brain,
  Briefcase,
  Building,
  Building2,
  Bus,
  Castle,
  Clapperboard,
  Coffee,
  Coins,
  Construction,
  Droplets,
  Dumbbell,
  Factory,
  Flag,
  Flame,
  Frame,
  CarTaxiFront,
  Gem,
  GraduationCap,
  Hammer,
  HeartPulse,
  Home,
  Hospital,
  Hotel,
  House,
  Landmark,
  LandPlot,
  Package,
  PawPrint,
  Plane,
  School,
  Shirt,
  ShoppingBag,
  ShoppingCart,
  Siren,
  Sparkles,
  SquareParking,
  Stethoscope,
  Store,
  Tent,
  TrafficCone,
  TreePine,
  Trees,
  Trophy,
  Truck,
  Users,
  UtensilsCrossed,
  Warehouse,
  Waves,
  Flower2,
  Clock,
  Target,
  createLucideIcon,
  type LucideIcon,
  type LucideProps,
  BookMarked,
  Carrot,
  Croissant,
  Dog,
  Mail,
  Pill,
  Recycle,
  Sun,
} from "lucide-react";

// Road icons drawn in Lucide's style (24×24, 2px round strokes), seen from above, so each kind is easy to tell apart.
/** Dirt road: slightly uneven edges and a few pebbles, no markings. */
export const DirtRoadIcon = createLucideIcon("dirt-road", [
  ["path", { d: "M6 2l.6 7-.6 6 .4 7", key: "l" }],
  ["path", { d: "M18 2l-.4 6 .6 7-.6 7", key: "r" }],
  ["circle", { cx: "11", cy: "6", r: ".6", key: "p1" }],
  ["circle", { cx: "13.5", cy: "12", r: ".6", key: "p2" }],
  ["circle", { cx: "10.5", cy: "17.5", r: ".6", key: "p3" }],
]);
/** 2-lane road: straight edges and a dashed centre line. */
export const TwoLaneRoadIcon = createLucideIcon("two-lane-road", [
  ["path", { d: "M5 2v20", key: "l" }],
  ["path", { d: "M19 2v20", key: "r" }],
  ["path", { d: "M12 3v3", key: "d1" }],
  ["path", { d: "M12 10.5v3", key: "d2" }],
  ["path", { d: "M12 18v3", key: "d3" }],
]);
/** 4-lane road: wide, with a double centre line and dashed lane lines on each side. */
export const FourLaneRoadIcon = createLucideIcon("four-lane-road", [
  ["path", { d: "M2 2v20", key: "l" }],
  ["path", { d: "M22 2v20", key: "r" }],
  ["path", { d: "M10.5 2v20", key: "c1" }],
  ["path", { d: "M13.5 2v20", key: "c2" }],
  ["path", { d: "M6.25 3.5v3M6.25 10.5v3M6.25 17.5v3", key: "dl" }],
  ["path", { d: "M17.75 3.5v3M17.75 10.5v3M17.75 17.5v3", key: "dr" }],
]);
/** Basketball: a ball with the classic seams (a cross plus two curves), so it doesn't read as a volleyball. */
export const BasketballIcon = createLucideIcon("basketball", [
  ["circle", { cx: "12", cy: "12", r: "10", key: "ball" }],
  ["path", { d: "M12 2v20", key: "v" }],
  ["path", { d: "M2 12h20", key: "h" }],
  ["path", { d: "M5 4.9c3.4 3.3 3.4 10.9 0 14.2", key: "l" }],
  ["path", { d: "M19 4.9c-3.4 3.3-3.4 10.9 0 14.2", key: "r" }],
]);
/** Soccer ball: a pentagon in the middle with seams running out to the edge. */
export const SoccerIcon = createLucideIcon("soccer-ball", [
  ["circle", { cx: "12", cy: "12", r: "10", key: "ball" }],
  ["path", { d: "M12 7.5l4.3 3.1-1.6 5h-5.4l-1.6-5z", key: "pent" }],
  ["path", { d: "M12 7.5V2.5", key: "a" }],
  ["path", { d: "M16.3 10.6l4.6-1.7", key: "b" }],
  ["path", { d: "M14.7 15.6l2.9 4.1", key: "c" }],
  ["path", { d: "M9.3 15.6l-2.9 4.1", key: "d" }],
  ["path", { d: "M7.7 10.6L3.1 8.9", key: "e" }],
]);
/** Traffic light: a signal head with three lamps on a pole (Lucide has no traffic light). */
export const TrafficLightIcon = createLucideIcon("traffic-light", [
  ["rect", { x: "8", y: "2", width: "8", height: "15", rx: "2", key: "head" }],
  ["circle", { cx: "12", cy: "6", r: "1.2", key: "r" }],
  ["circle", { cx: "12", cy: "9.5", r: "1.2", key: "y" }],
  ["circle", { cx: "12", cy: "13", r: "1.2", key: "g" }],
  ["path", { d: "M12 17v5", key: "pole" }],
]);
/** Rounded lake corner: a quarter circle of water with a ripple. */
export const LakeRoundIcon = createLucideIcon("lake-round", [
  ["path", { d: "M3 3h18A18 18 0 0 1 3 21z", key: "shape" }],
  ["path", { d: "M6 9c1.3-.8 2.7-.8 4 0s2.7.8 4 0", key: "ripple" }],
]);
/** Bridge: a road deck over water. */
export const BridgeRoadIcon = createLucideIcon("bridge-road", [
  ["path", { d: "M2 10h20", key: "deck" }],
  ["path", { d: "M2 14h20", key: "deck2" }],
  ["path", { d: "M6 14v4M18 14v4", key: "piers" }],
  ["path", { d: "M2 21c2-1.3 4-1.3 6 0s4 1.3 6 0 4-1.3 6 0", key: "water" }],
]);
import type { IconName } from "@/lib/task-icons";
import { CHOICE_ICONS } from "./choice-icons";
export { CHOICE_ICONS };

const BUILDING: Record<string, LucideIcon> = {
  // Residential
  small_cottage: Tent,
  cottage: House,
  suburban: Home,
  house: Building,
  duplex: Building,
  apartments: Building2,
  luxury: Gem,
  highrise: Building2,
  // Commercial
  cafe: Coffee,
  corner_shop: Store,
  grocery: ShoppingCart,
  restaurant: UtensilsCrossed,
  clothing: Shirt,
  bank: Landmark,
  cinema: Clapperboard,
  hotel: Hotel,
  mall: ShoppingBag,
  office: Building2,
  bakery: Croissant,
  bookstore: BookMarked,
  pharmacy: Pill,
  farmers_market: Carrot,
  // Industrial
  small_factory: Factory,
  workshop: Hammer,
  factory: Factory,
  warehouse: Warehouse,
  distribution: Truck,
  recycling: Recycle,
  solar_farm: Sun,
  // Services
  city_hall: Landmark,
  police: Siren,
  fire_station: Flame,
  hospital: Hospital,
  clinic: Stethoscope,
  advocacy_center: Rainbow,
  post_office: Mail,
  // Knowledge
  school: School,
  high_school: Backpack,
  university: GraduationCap,
  library: BookOpen,
  // Recreation
  park: Trees,
  dog_park: Dog,
  court: BasketballIcon,
  garden: Flower2,
  central_park: Trees,
  community: Users,
  gym: Dumbbell,
  pool: Waves,
  stadium: Trophy,
  golf: LandPlot,
  museum: Frame,
  zoo: PawPrint,
  soccer_field: SoccerIcon,
  beach: Umbrella,
  amusement_park: FerrisWheel,
  // Transport
  gas_station: CarTaxiFront,
  bus_station: Bus,
  parking: SquareParking,
  airport: Plane,
  // Landmarks
  monument: Award,
  welcome_arch: Signpost,
  clock_tower: Clock,
  fountain: Droplets,
  founders_statue: PersonStanding,
  observation_tower: TowerControl,
  crystal_spire: Gem,
  // Roads and landscape
  dirt_road: DirtRoadIcon,
  road: TwoLaneRoadIcon,
  avenue: FourLaneRoadIcon,
  bridge: BridgeRoadIcon,
  stop_sign: OctagonMinus,
  traffic_light: TrafficLightIcon,
  tree: TreePine,
  water: Droplets,
  lake_round: LakeRoundIcon,
};

const GROUP: Record<string, LucideIcon> = {
  residential: House,
  commercial: Store,
  industrial: Factory,
  service: Landmark,
  knowledge: GraduationCap,
  recreation: Trees,
  transport: Bus,
  landmark: Flag,
  road: TwoLaneRoadIcon,
  landscape: TreePine,
};

const AREA: Record<string, LucideIcon> = {
  health: HeartPulse,
  work: Briefcase,
  knowledge: Brain,
  personal: Sparkles,
};

type IconProps = Omit<LucideProps, "ref"> & { label?: string };

function render(Icon: LucideIcon, { label, className = "size-4", strokeWidth = 2, ...rest }: IconProps) {
  return (
    <Icon
      className={`inline-block shrink-0 align-[-0.15em] ${className}`}
      strokeWidth={strokeWidth}
      aria-hidden={label ? undefined : true}
      aria-label={label}
      role={label ? "img" : undefined}
      {...rest}
    />
  );
}

/** The icon for a building type (falls back to a generic building). */
export function BuildingIcon({ id, ...props }: IconProps & { id: string }) {
  return render(BUILDING[id] ?? Castle, props);
}

/** The icon for a build-menu group. */
export function GroupIcon({ id, ...props }: IconProps & { id: string }) {
  return render(GROUP[id] ?? Building, props);
}

/** The icon for a life area (Health, Work, Knowledge, Personal). */
export function AreaIcon({ area, ...props }: IconProps & { area: string }) {
  return render(AREA[area] ?? Sparkles, props);
}

/** A task's or goal's chosen icon, or its life area's icon when none was chosen. */
export function ItemIcon({ icon, area, ...props }: Omit<IconProps, "name"> & { icon?: string | null; area?: string | null }) {
  const chosen = icon ? CHOICE_ICONS[icon as IconName] : undefined;
  return render(chosen ?? AREA[area ?? ""] ?? Target, props);
}

/** Coins: an amber coin stack. */
export function CoinIcon(props: IconProps) {
  return render(Coins, { className: "size-4 text-coin", ...props });
}

/** Bulldozer tool. */
export function BulldozeIcon(props: IconProps) {
  return render(Construction, props);
}

/** Generic package / road-cone icons used here and there. */
export const ConeIcon = (props: IconProps) => render(TrafficCone, props);
export const PackageIcon = (props: IconProps) => render(Package, props);
