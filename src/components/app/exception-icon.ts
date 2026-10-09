import { PackageX, Stamp, TrafficCone, Wrench, type LucideIcon } from "lucide-react";
import type { ExceptionType } from "@/server/dto";

export const EXCEPTION_ICON: Record<ExceptionType, LucideIcon> = {
  breakdown: Wrench,
  traffic: TrafficCone,
  customs_hold: Stamp,
  failed_collection: PackageX,
};
